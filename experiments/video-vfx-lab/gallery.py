"""Package three finished edits for local review. Never publish or copy the run directory."""

import argparse
import json
import math
import subprocess
import tempfile
from pathlib import Path

MAX_BYTES = 5 * 1024 * 1024
# The triptych is already slowed down and arranged by the renderer.
FILMS = (
    ("eclipse", "蝕光鏡湖", "看光軌越過水面，留意劍身和倒影如何一起轉動。", 0.14),
    ("room", "實景劍光", "保留拍攝現場，觀察劍光如何跟上每次揮動。", 0.40),
    ("triptych", "三欄慢放", "從左到右依序是原片、實景劍光和蝕光鏡湖。半速同步播放。", 0.69),
)


def _probe(path: Path) -> dict:
    result = subprocess.run(
        ["ffprobe", "-v", "error", "-protocol_whitelist", "file", "-f", "mov",
         "-show_entries", "stream=codec_type,width,height:stream_disposition=attached_pic:format=duration",
         "-of", "json", str(path)], capture_output=True, check=True,
    )
    data = json.loads(result.stdout)
    streams = data.get("streams", [])
    video = next((s for s in streams if s["codec_type"] == "video"
                  and not s.get("disposition", {}).get("attached_pic")), None)
    duration = float(data.get("format", {}).get("duration", "nan"))
    if video is None or not math.isfinite(duration) or duration <= 0:
        raise ValueError(f"Missing video or invalid duration in {path.name}")
    return dict(duration=duration, audio=any(s["codec_type"] == "audio" for s in streams),
                width=video["width"], height=video["height"])


def _encode(source: Path, movie: Path, poster: Path, frame_fraction: float) -> dict:
    info = _probe(source)
    # Reserve container overhead and the initial VBV buffer, then check actual bytes.
    seconds = info["duration"]
    budget = MAX_BYTES * 8 / 1000 / (seconds + 1)
    audio_kbps = min(128, max(48, int(budget / 8))) if info["audio"] else 0
    inputs = ["ffmpeg", "-nostdin", "-v", "error", "-xerror", "-protocol_whitelist", "file",
              "-f", "mov", "-i", str(source), "-map", "0:V:0", "-map", "0:a:0?",
              "-map_metadata", "-1", "-map_metadata:s", "-1", "-map_chapters", "-1"]
    for ratio, size in ((0.94, 1280), (0.78, 960), (0.60, 720)):
        rate = int(budget * ratio) - audio_kbps
        if rate < 64:
            raise ValueError(f"Trim {source.name} before building a 5 MiB preview")
        scale = (f"scale='min(iw,{size})':'min(ih,{size})':"
                 "force_original_aspect_ratio=decrease:force_divisible_by=2")
        audio = ["-c:a", "aac", "-ac", "2", "-b:a", f"{audio_kbps}k"] if audio_kbps else []
        # Only overwrite our own staging file when retrying. Re-encode to drop source metadata.
        subprocess.run(inputs + [
            "-vf", scale, "-c:v", "libx264", "-crf", "18", "-threads", "4",
            "-maxrate", f"{rate}k", "-bufsize", f"{rate}k", "-pix_fmt", "yuv420p",
            "-fps_mode", "passthrough", "-enc_time_base", "demux",
            *audio, "-movflags", "+faststart", "-bitexact", "-y", str(movie),
        ], check=True)
        if 0 < movie.stat().st_size <= MAX_BYTES:
            break
    else:
        raise ValueError(f"Cannot fit {source.name} into 5 MiB")

    output = _probe(movie)
    if info["audio"] != output["audio"] or abs(seconds - output["duration"]) > 0.25:
        raise ValueError(f"Unexpected duration or audio change in {movie.name}")
    # Seek in the packaged edition. Some very short clips have no frame after the seek.
    for seek in ((seconds * frame_fraction, 0) if seconds > 0.25 else (0,)):
        result = subprocess.run([
            "ffmpeg", "-nostdin", "-v", "error", "-ss", str(seek), "-i", str(movie),
            "-map", "0:V:0", "-frames:v", "1", "-q:v", "3", "-map_metadata", "-1",
            "-vf", "scale=out_range=full", "-pix_fmt", "yuvj420p",
            "-bitexact", "-y", str(poster),
        ], check=(seek == 0))
        if result.returncode == 0 and poster.is_file() and 0 < poster.stat().st_size <= MAX_BYTES:
            return output
    raise ValueError(f"No usable cover for {movie.name}")


def build_gallery(run_dir: Path) -> Path:
    """Return a new site/ with exactly seven files. The comparison contains original frames."""
    root = Path(run_dir).resolve(strict=True)
    site = root / "site"
    if site.exists() or site.is_symlink():
        raise FileExistsError(f"Refusing to overwrite {site}")
    for key, *_ in FILMS:
        source = root / f"{key}.mp4"
        if source.is_symlink() or not source.is_file():
            raise ValueError(f"Expected a regular file named {source.name}")

    template = Path(__file__).with_name("gallery.html").read_text(encoding="utf-8")
    with tempfile.TemporaryDirectory(prefix=".gallery-", dir=root) as folder:
        staging = Path(folder)
        films = []
        for key, title, desc, fraction in FILMS:
            movie = staging / f"{key}.mp4"
            stats = _encode(root / movie.name, movie, staging / f"{key}.jpg", fraction)
            minutes, seconds = divmod(max(1, round(stats["duration"])), 60)
            speed = "半速" if key == "triptych" else "原速"
            sound = "有聲" if stats["audio"] else "無聲"
            films.append(dict(id=key, title=title, desc=desc, duration=f"{minutes:02}:{seconds:02}",
                              meta=f"{speed} · {sound}", width=stats["width"], height=stats["height"],
                              mb=f"{movie.stat().st_size / 1_000_000:.2f}"))
        index = staging / "index.html"
        index.write_text(template.replace("/*FILMS*/[]", json.dumps(films, ensure_ascii=False)),
                         encoding="utf-8")
        if index.stat().st_size > MAX_BYTES:
            raise ValueError("Gallery template exceeds 5 MiB")
        # Exclusive creation also prevents simultaneous builders replacing one another's site.
        site.mkdir(mode=0o700)
        for asset in sorted(staging.iterdir(), key=lambda p: p == index):
            asset.rename(site / asset.name)
    return site


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("run_dir", type=Path, help="Folder with room.mp4, eclipse.mp4 and triptych.mp4")
    print(build_gallery(cli.parse_args().run_dir))
