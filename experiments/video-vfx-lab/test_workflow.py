"""Only procedural inputs. Use a temporary directory so tests cannot publish anything."""
import json
import subprocess as sp
import sys
import tempfile
import unittest
from pathlib import Path

import cv2 as cv
import numpy as np

from foreground import Cues, Refine, green
from media import audio_hash, timestamps
from person import checked
from vfx import compose


class GuidesTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.path = Path(tmp.name) / "keys.json"
        self.a = dict(frame=1, guard=[0., .25], tip=[.5, .5], behind=True)
        self.b = dict(frame=3, guard=[.4, .75], tip=[1, .25], airborne=True)

    def load(self, keys, rate=24):
        self.path.write_text(json.dumps({"tracks": [keys, []], "fps": str(rate)}))
        return Cues(self.path, (100, 200), 24, 6)

    def test_interpolate(self):
        keys = self.load([self.a, self.b])
        self.assertEqual(keys.sample(0), [None, None])
        a, b = keys.sample(2)
        self.assertIsNone(b)
        self.assertTrue(a["behind"])
        self.assertEqual(a["guard"], [20., 100.])
        self.assertEqual(a["tip"], [75., 75.])
        self.assertTrue(keys.sample(3)[0]["airborne"])
        self.assertEqual(keys.sample(4), [None, None])

    def test_visibility_and_validation(self):
        self.assertIsNone(self.load([dict(self.a, visible=False), self.b]).sample(2)[0])
        for bad in [[self.b, self.a], [self.a, self.a], [dict(self.a, frame=6)],
                    [dict(self.a, gain=2)], [dict(self.a, behind=1)],
                    [dict(self.a, tip=[0, float("nan")])]]:
            with self.assertRaises(ValueError):
                self.load(bad)
        with self.assertRaises(ValueError):
            self.load([self.a], "24000/1001")
        with self.assertRaises(ValueError):
            checked(b"not a model")

    def test_motion_mask_edges(self):
        size = (160, 96)
        refine = Refine(size)
        plate = np.full((96, 160, 3), 30, np.uint8)
        for x in (40, 90):
            img = np.full_like(plate, (20, 200, 20))
            img[10:65, x:x+30] = (70, 50, 100)
            mask = refine(img, green(img))
            out = compose(img, mask, plate, np.zeros_like(img))
            self.assertTrue(np.all(out[30, x+10] == img[30, x+10]))
            self.assertTrue(np.all(out[30, x-30] == 30))


class WorkflowTest(unittest.TestCase):
    def test_rerender_with_external_matte_and_fractional_rate(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            cli = [sys.executable, str(Path(__file__).with_name("vfx.py"))]
            raw = root / "clip.mp4"
            sp.run(["ffmpeg", "-v", "error", "-f", "lavfi", "-i",
                    "color=green:s=128x96:r=30000/1001,drawbox=x=40:y=16:w=30:h=60:c=blue:t=fill",
                    "-frames:v", "8", "-c:v", "libx264", str(raw)], check=True)
            plate = root / "bg.png"
            cv.imwrite(str(plate), np.full((70, 60, 3), (25, 40, 135), np.uint8))
            a, b = root / "first", root / "second"
            command = [*cli, "render", raw, "--no-gallery", "--green", "--out", a]
            sp.run(command, check=True, stdout=sp.PIPE)
            result = sp.run(command, capture_output=True)
            self.assertNotEqual(result.returncode, 0)
            sp.run([*cli, "render", raw, "--mask", a / "matte.mkv", "--background",
                    plate, "--no-gallery", "--out", b], check=True, stdout=sp.PIPE)
            checks = json.loads((b / "checks.json").read_text())
            self.assertEqual(checks["frames"]["triptych"], 16)
            self.assertEqual(checks["peak_light"], 0)
            self.assertEqual(checks["fps"], "30000/1001")
            self.assertIsNone(audio_hash(b / "room.mp4"))
            self.assertEqual(timestamps(b / "custom.mp4"), timestamps(raw))
            self.assertFalse((b / "site").exists())


if __name__ == "__main__":
    unittest.main()
