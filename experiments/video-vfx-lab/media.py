"""Local-only media IO. Keep timing rational, and copy only the first audio stream."""
import json
import subprocess as sp
from contextlib import contextmanager, ExitStack
from fractions import Fraction
from pathlib import Path

import cv2 as cv
import numpy as np

FFMPEG = ["ffmpeg", "-hide_banner", "-nostdin", "-v", "error", "-xerror", "-n"]
LOCAL = ["-protocol_whitelist", "file,pipe", "-format_whitelist", "mov,matroska,webm,avi"]
CLEAN = ["-map_metadata", "-1", "-map_chapters", "-1", "-movflags", "+faststart"]
H264 = ["-c:v", "libx264", "-threads", "3", "-crf", "15", "-preset", "fast", "-pix_fmt", "yuv420p"]


def probe(path, *args):
    if not Path(path).is_file():
        raise ValueError(f"Missing local file: {path}")
    cmd = ["ffprobe", "-v", "error", *LOCAL, "-of", "json", *args, str(Path(path).resolve())]
    return json.loads(sp.check_output(cmd))


def info(path):
    streams = probe(path, "-show_streams")["streams"]
    video = next((s for s in streams if s["codec_type"] == "video"), None)
    if not video or video["disposition"].get("attached_pic"):
        raise ValueError("Expected a video track first, without cover art")
    audio = next((s for s in streams if s["codec_type"] == "audio"), None)
    return video, audio


def prepare(src, dst, fps=None):
    """Make a display-oriented square-pixel CFR timeline before annotation or segmentation."""
    video, audio = info(src)
    rate = Fraction(fps or video["r_frame_rate"])
    if not 1 <= rate <= 120:
        raise ValueError("Choose an explicit --fps between 1 and 120")
    audio_codec = "copy" if audio and audio["codec_name"] == "aac" else "aac"
    filters = (f"fps={rate},scale=w='max(2,round(iw*sar/2)*2)':h='trunc(ih/2)*2',"
               "setsar=1,format=yuv420p")
    sp.run([*FFMPEG, *LOCAL, "-i", src, "-map", "0:v:0", "-map", "0:a:0?",
            "-vf", filters, *H264, "-c:a", audio_codec, *CLEAN, dst], check=True)
    return rate


@contextmanager
def read_video(path):
    capture = cv.VideoCapture(str(path), cv.CAP_FFMPEG)
    try:
        if not capture.isOpened():
            raise ValueError(f"Cannot decode {Path(path).name}")
        yield capture
    finally:
        capture.release()


@contextmanager
def writer(path, size, fps, audio_from=None, gray=False):
    width, height = size
    args = [*FFMPEG, "-f", "rawvideo", "-pix_fmt", "gray" if gray else "bgr24",
            "-video_size", f"{width}x{height}", "-framerate", str(fps), "-i", "pipe:0"]
    if audio_from:
        args += [*LOCAL, "-i", audio_from, "-map", "0:v:0", "-map", "1:a:0?", "-c:a", "copy"]
    else:
        args += ["-an"]
    args += ["-c:v", "ffv1", "-threads", "2"] if gray else [*H264, *CLEAN]
    with sp.Popen([*args, path], stdin=sp.PIPE) as proc:
        def write(frame):
            shape = (height, width) if gray else (height, width, 3)
            if frame.shape != shape or frame.dtype != np.uint8:
                raise ValueError(f"Expected uint8 frame of shape {shape}")
            proc.stdin.write(frame.tobytes())
        yield write
        proc.stdin.close()
        if proc.wait():
            raise RuntimeError(f"Encoder failed on {path.name}")


def timestamps(path):
    rows = probe(path, "-select_streams", "v:0", "-show_frames",
                 "-show_entries", "frame=best_effort_timestamp_time")["frames"]
    return [float(row["best_effort_timestamp_time"]) for row in rows]


def audio_hash(path):
    if not info(path)[1]:
        return None
    return sp.check_output([*FFMPEG, *LOCAL, "-i", path, "-map", "0:a:0",
                            "-c:a", "copy", "-f", "hash", "-"], text=True).strip()


def verify(run):
    source = run / "source.mp4"
    stream, _ = info(source)
    width, height = stream["width"], stream["height"]
    rate = Fraction(stream["r_frame_rate"])
    pts = timestamps(source)
    audio = audio_hash(source)
    n = len(pts)
    if n == 0:
        raise ValueError("Empty source")
    timeline = json.loads((run / "tracks.json").read_text())
    if len(timeline) != n or any(len(frame) != 2 for frame in timeline):
        raise ValueError("Track count mismatch")
    result = {"width": width, "height": height, "fps": str(rate),
              "audio": audio is not None, "frames": {}, "peak_light": 0}
    outputs = ["room", "eclipse", "light", "triptych"]
    if (run / "custom.mp4").is_file():
        outputs.append("custom")
    for name in outputs:
        path = run / (name + ".mp4")
        v, _ = info(path)
        times = timestamps(path)
        columns = 3 if name == "triptych" else 1
        if (v["width"], v["height"]) != (width * columns, height):
            raise ValueError(f"{name}: geometry mismatch")
        if len(times) != n * (2 if columns == 3 else 1):
            raise ValueError(f"{name}: wrong number of frames")
        expected = pts if columns == 1 else [i / float(rate) for i in range(2*n)]
        if any(abs(a-b) > 0.00001 for a, b in zip(times, expected)):
            raise ValueError(f"{name}: frame timestamps differ")
        if audio_hash(path) != (None if name in ("light", "triptych") else audio):
            raise ValueError(f"{name}: audio payload mismatch")
        result["frames"][name] = len(times)

    # Decode independently to detect swapped columns and half-speed duplication errors.
    with ExitStack() as stack:
        readers = [stack.enter_context(read_video(run / name)) for name in
                   ("source.mp4", "room.mp4", "eclipse.mp4", "triptych.mp4",
                    "light.mp4", "matte.mkv")]
        minima = [100.] * 3
        foreground = 0
        for _ in range(n):
            a, b, c, triple, light, mask = [reader.read()[1] for reader in readers]
            repeat = readers[3].read()[1]
            if any(x is None for x in (a, b, c, triple, repeat, light, mask)):
                raise ValueError("Truncated output")
            foreground += np.count_nonzero(mask[:, :, 0] > 128)
            result["peak_light"] = max(result["peak_light"], int(light.max()))
            for col, ref in enumerate([a, b, c]):
                for image in [triple, repeat]:
                    tile = image[:, col*width:(col+1)*width]
                    minima[col] = min(minima[col], cv.PSNR(tile, ref))
        if readers[5].read()[0]:
            raise ValueError("Extra matte frames")
        if min(minima) < 23:
            raise ValueError(f"Check comparison alignment or compression: {minima}")
        result["min_column_psnr_db"] = [round(x, 2) for x in minima]
        result["foreground_fraction"] = round(foreground / (n*width*height), 6)
        if not 0 < result["foreground_fraction"] < 1:
            raise ValueError("Mask is empty or fully opaque throughout. Check segmentation.")
    report = run / "checks.json"
    if report.is_symlink():
        raise ValueError("Refusing to write checks through a symlink")
    report.write_text(json.dumps(result, indent=2) + "\n")
    return result
