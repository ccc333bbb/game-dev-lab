"""Offline smoke tests using only temporary, synthetic video and test tones."""

import json
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from gallery import MAX_BYTES, build_gallery


class TestGallery(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        self.site = self.root / "site"

    def test_refuses_existing_directory_even_if_empty(self):
        self.site.mkdir()
        with self.assertRaises(FileExistsError):
            build_gallery(self.root)
        self.assertEqual(list(self.site.iterdir()), [])

    def test_rejects_missing_files_and_symlinks_before_encoding(self):
        with self.assertRaisesRegex(ValueError, "eclipse"):
            build_gallery(self.root)
        placeholder = self.root / "unrelated.mp4"
        placeholder.touch()
        (self.root / "eclipse.mp4").symlink_to(placeholder)
        with self.assertRaisesRegex(ValueError, "eclipse"):
            build_gallery(self.root)
        self.assertFalse(self.site.exists())

    def test_no_site_on_conversion_failure(self):
        for key in ("room", "eclipse", "triptych"):
            (self.root / (key + ".mp4")).touch()
        with patch("gallery._encode", side_effect=ValueError("conversion")):
            with self.assertRaisesRegex(ValueError, "conversion"):
                build_gallery(self.root)
        self.assertFalse(self.site.exists())
        self.assertFalse(list(self.root.glob(".gallery-*")))

    @unittest.skipUnless(shutil.which("ffmpeg") and shutil.which("ffprobe"), "requires FFmpeg")
    def test_packages_only_finished_edits_and_strips_tags(self):
        def generate(name, duration, size, audio):
            args = ["ffmpeg", "-nostdin", "-v", "error", "-f", "lavfi", "-i",
                    f"testsrc2=size={size}:rate=36"]
            if audio:
                args.extend(["-f", "lavfi", "-i", "sine=frequency=440", "-c:a", "aac"])
            subprocess.run(args + [
                "-t", str(duration), "-c:v", "libx264", "-preset", "ultrafast", "-crf", "0",
                "-metadata", "title=discard-this-tag", "-metadata:s:v", "handler_name=discard-this-tag",
                str(self.root / (name + ".mp4")),
            ], check=True)

        generate("eclipse", 1, "160x256", True)
        generate("room", 1, "160x256", True)
        generate("triptych", 2, "1600x960", False)
        self.assertGreater((self.root / "triptych.mp4").stat().st_size, MAX_BYTES)
        (self.root / "unrelated.mp4").write_bytes(b"ignored")
        (self.root / "log.txt").write_text("ignored", encoding="utf-8")
        site = build_gallery(self.root)
        self.assertEqual(site, self.site.resolve())
        names = ("eclipse", "room", "triptych")
        self.assertEqual({p.name for p in site.iterdir()},
                         {"index.html"} | {key + ext for key in names for ext in (".mp4", ".jpg")})
        html = (site / "index.html").read_text(encoding="utf-8")
        self.assertNotIn("/*FILMS*/", html)
        self.assertNotIn(str(self.root), html)
        self.assertIn("半速 · 無聲", html)
        self.assertIn("原速 · 有聲", html)
        self.assertIn("00:02", html)
        for asset in site.iterdir():
            self.assertGreater(asset.stat().st_size, 0)
            self.assertLessEqual(asset.stat().st_size, MAX_BYTES)
            self.assertNotIn(b"discard-this-tag", asset.read_bytes())
        for name in names:
            self.assertEqual((site / (name + ".jpg")).read_bytes()[:2], b"\xff\xd8")
            movie = site / (name + ".mp4")
            probe = subprocess.check_output([
                "ffprobe", "-v", "error", "-show_entries", "stream=codec_name,width,height",
                "-of", "json", str(movie),
            ])
            streams = json.loads(probe)["streams"]
            self.assertEqual([s["codec_name"] for s in streams],
                             ["h264"] if name == "triptych" else ["h264", "aac"])
            self.assertLessEqual(max(streams[0]["width"], streams[0]["height"]), 1280)
            subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-xerror", "-i", str(movie),
                            "-f", "null", "-"], check=True)


if __name__ == "__main__":
    unittest.main()
