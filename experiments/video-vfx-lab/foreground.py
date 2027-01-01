"""Foreground extraction, motion-compensated edge smoothing and manual blade guides."""
import json
import math
import subprocess as sp
import sys
from bisect import bisect_right
from contextlib import contextmanager
from fractions import Fraction
from pathlib import Path

import cv2 as cv
import numpy as np

from media import info, read_video, timestamps


def green(frame):
    b, g, r = cv.split(frame.astype(np.float32))
    excess = g - np.maximum(b, r)
    return np.clip((75 - excess) * 255 / 50, 0, 255).astype(np.uint8)


class Refine:
    """Warp the preceding matte to the current frame, blending only where masks agree."""
    def __init__(self, size):
        w, h = size
        scale = min(1., 320 / max(w, h))
        self.small = round(w*scale), round(h*scale)
        self.grid = np.indices(self.small[::-1], dtype=np.float32)[::-1].transpose(1, 2, 0)
        self.prev = self.alpha = None

    def __call__(self, frame, mask):
        h, w = frame.shape[:2]
        a = cv.resize(mask, (w, h), interpolation=cv.INTER_LINEAR)
        gray = cv.resize(cv.cvtColor(frame, cv.COLOR_BGR2GRAY), self.small)
        if self.prev is not None:
            flow = cv.calcOpticalFlowFarneback(gray, self.prev, None, .5, 3, 15, 2, 5, 1.2, 0)
            warped = cv.remap(self.alpha, self.grid + flow, None, cv.INTER_LINEAR,
                              borderMode=cv.BORDER_REPLICATE)
            prior = cv.resize(warped, (w, h))
            a = np.where(cv.absdiff(a, prior) < 48, cv.addWeighted(a, .72, prior, .28, 0), a)
        self.prev, self.alpha = gray, cv.resize(a, self.small, interpolation=cv.INTER_AREA)
        return cv.GaussianBlur(a, (3, 3), .65)


@contextmanager
def mask_reader(src, mode, path=None):
    if mode == "green":
        yield green
    elif mode == "mask":
        mask_info, _ = info(path)
        source, _ = info(src)
        ref, matte = timestamps(src), timestamps(path)
        if len(matte) != len(ref) or any(abs(a-b) > .0011 for a, b in zip(ref, matte)):
            raise ValueError("Matte and prepared clip must have matching frame timestamps")
        if source["width"] * mask_info["height"] != source["height"] * mask_info["width"]:
            raise ValueError("Matte and prepared clip must have the same aspect ratio")
        with read_video(path) as capture:
            def get_mask(_):
                ok, frame = capture.read()
                if not ok:
                    raise ValueError("Matte ended early")
                return cv.cvtColor(frame, cv.COLOR_BGR2GRAY)
            yield get_mask
    elif mode == "mediapipe":
        from person import segmenter
        with segmenter(Fraction(info(src)[0]["r_frame_rate"])) as get_mask:
            yield get_mask
    elif mode == "vision":
        if sys.platform != "darwin":
            raise ValueError("Vision needs macOS. Use --mask or --green on other systems.")
        cmd = ["swift", "-module-cache-path", src.parent / ".swift-cache",
               Path(__file__).with_name("segment.swift"), src]
        with sp.Popen(cmd, stdout=sp.PIPE) as proc:
            try:
                dims = proc.stdout.readline(64).split()
                if len(dims) != 2:
                    raise RuntimeError("No Vision output. Check Swift and macOS Vision support.")
                w, h = map(int, dims)

                def get_mask(_):
                    data = proc.stdout.read(w*h)
                    if len(data) != w*h:
                        raise RuntimeError("Vision ended early")
                    return np.frombuffer(data, np.uint8).reshape(h, w)
                yield get_mask
                if proc.stdout.read(1) or proc.wait():
                    raise RuntimeError("Unexpected Vision output or nonzero exit")
            finally:
                if proc.poll() is None:
                    proc.terminate()
    else:
        raise ValueError("Unknown mask provider")


def number(x):
    return type(x) in (float, int) and math.isfinite(x)


class Cues:
    """Coordinates are normalized to the upright frame. Flags hold until the next key."""
    def __init__(self, path, size, fps, n):
        self.size = size
        data = json.loads(path.read_text()) if path else {"fps": str(fps), "tracks": [[], []]}
        if not isinstance(data, dict) or Fraction(str(data.get("fps", 0))) != fps:
            raise ValueError("Cue fps must match prepared video exactly")
        tracks = data.get("tracks")
        if not isinstance(tracks, list) or len(tracks) != 2:
            raise ValueError("Expected two track lists")
        self.channels = []
        for keys in tracks:
            if not isinstance(keys, list):
                raise ValueError("Invalid key list")
            indices = []
            for key in keys:
                if not isinstance(key, dict) or type(key.get("frame")) is not int:
                    raise ValueError("Expected a zero-based frame number")
                i = key["frame"]
                if not 0 <= i < n or (indices and i <= indices[-1]):
                    raise ValueError("Frame indices must be in bounds and increasing")
                indices.append(i)
                for field in ("guard", "tip"):
                    p = key.get(field)
                    if not isinstance(p, list) or len(p) != 2 or not all(
                            number(x) and -.5 <= x <= 1.5 for x in p):
                        raise ValueError("Expected normalized [x,y] coordinates")
                if any(type(key.get(flag, False)) is not bool
                       for flag in ("behind", "airborne", "visible")):
                    raise ValueError("Flags must be boolean")
                gain = key.get("gain", 1)
                if not number(gain) or not 0 <= gain <= 1:
                    raise ValueError("Expected gain in [0,1]")
            self.channels.append((indices, keys))

    def sample(self, frame):
        def one(frames, keys):
            if not frames or not frames[0] <= frame <= frames[-1]:
                return None
            idx = bisect_right(frames, frame) - 1
            a, b = keys[idx], keys[min(idx+1, len(keys)-1)]
            if not a.get("visible", True):
                return None
            t = (frame-a["frame"]) / max(1, b["frame"]-a["frame"])
            def point(name):
                return [(u + (v-u)*t)*dim for u, v, dim in zip(a[name], b[name], self.size)]
            return dict(guard=point("guard"), tip=point("tip"), behind=a.get("behind", False),
                        gain=a.get("gain", 1.), airborne=a.get("airborne", False))
        return [one(*c) for c in self.channels]
