"""Video VFX Lab • offline renderer for a local clip or a generated demo."""
import argparse
from contextlib import ExitStack
from fractions import Fraction
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys

import cv2 as cv
import numpy as np

from demo import make_demo
from foreground import Cues, Refine, mask_reader
from gallery import build_gallery
from media import info, prepare, read_video, timestamps, verify, writer


def backdrop(path, size):
    bg = cv.imread(str(path), cv.IMREAD_COLOR)
    if bg is None:
        raise ValueError("Cannot decode the background image")
    w, h = size
    scale = max(w/bg.shape[1], h/bg.shape[0])
    photo = cv.resize(bg, None, fx=scale, fy=scale, interpolation=cv.INTER_LINEAR)
    x, y = (photo.shape[1]-w)//2, (photo.shape[0]-h)//2
    return photo[y:y+h, x:x+w]


def compose(frame, mask, plate, light):
    a = mask.astype(np.float32) / 255.
    composite = cv.blendLinear(frame, plate, a, 1-a)
    return 255 - cv.multiply(255-composite, 255-light, scale=1/255)


def render(run, mode, cues, matte=None, background=None):
    from effects import Effects

    src = run / "source.mp4"
    video, _ = info(src)
    width, height = size = video["width"], video["height"]
    rate = Fraction(video["r_frame_rate"])
    pts = timestamps(src)
    if min(size) < 64 or not pts:
        raise ValueError("Need a video with both sides at least 64px")
    if any(abs(t - i/float(rate)) > .00001 for i, t in enumerate(pts)):
        raise ValueError("Expected a constant frame rate. Normalize with prepare --fps.")
    keys = Cues(cues, size, rate, len(pts))
    plate = backdrop(background, size) if background else None
    refine = Refine(size)
    fx = Effects(width, height, float(rate))
    tracks = []
    with ExitStack() as stack:
        enter = stack.enter_context
        get_mask = enter(mask_reader(src, mode, matte))
        capture = enter(read_video(src))
        room = enter(writer(run / "room.mp4", size, rate, src))
        eclipse = enter(writer(run / "eclipse.mp4", size, rate, src))
        light = enter(writer(run / "light.mp4", size, rate))
        masks = enter(writer(run / "matte.mkv", size, rate, gray=True))
        compare = enter(writer(run / "triptych.mp4", (3*width, height), rate))
        if plate is not None:
            custom = enter(writer(run / "custom.mp4", size, rate, src))
        for i in range(len(pts)):
            ok, frame = capture.read()
            if not ok:
                raise ValueError(f"Source ended before frame {i}")
            mask = refine(frame, get_mask(frame))
            real, lake, glow, record = fx.render(frame, mask, keys.sample(i))
            room(real)
            eclipse(lake)
            light(glow)
            masks(mask)
            if plate is not None:
                custom(compose(frame, mask, plate, glow))
            triptych = np.hstack((frame, real, lake))
            compare(triptych)
            compare(triptych)
            tracks.append(record)
        if capture.read()[0]:
            raise ValueError("Decoder returned extra frames")
    (run / "tracks.json").write_text(json.dumps(tracks, allow_nan=False) + "\n")


def cli():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="cmd", required=True)
    for name, help_text in [("demo", "Run with original procedural footage"),
                            ("prepare", "Normalize a clip for local annotation"),
                            ("render", "Process a local clip")]:
        sub = commands.add_parser(name, help=help_text)
        sub.add_argument("--out", type=Path, required=True, help="New local directory")
        if name != "demo":
            sub.add_argument("clip", type=Path)
            sub.add_argument("--fps", help="Target CFR, e.g. 30 or 30000/1001")
        if name == "render":
            masks = sub.add_mutually_exclusive_group(required=True)
            masks.add_argument("--mediapipe", action="store_true", help="Local Selfie Segmenter")
            masks.add_argument("--green", action="store_true", help="Key out green")
            masks.add_argument("--vision", action="store_true", help="macOS person segmentation")
            masks.add_argument("--mask", type=Path, help="Synchronized grayscale matte video")
            sub.add_argument("--cues", type=Path, help="Local JSON, omit to disable blade effects")
        if name != "prepare":
            sub.add_argument("--background", type=Path, help="Also output a custom scene")
            sub.add_argument("--no-gallery", action="store_true", help="Skip compressed previews")
    for name in ("verify", "pack"):
        sub = commands.add_parser(name)
        sub.add_argument("run", type=Path, help="Completed local run")
    return parser.parse_args()


def main():
    os.umask(0o077)
    args = cli()
    cv.setNumThreads(2)
    if not all(shutil.which(tool) for tool in ("ffmpeg", "ffprobe")):
        raise ValueError("Install FFmpeg including ffprobe and libx264")
    if args.cmd in ("verify", "pack"):
        run = args.run.resolve(strict=True)
        print(json.dumps(verify(run), indent=2))
        if args.cmd == "pack":
            print(build_gallery(run))
        return
    run = args.out.resolve()
    root = Path(__file__).resolve().parent
    repo = root.parents[1] if (root.parents[1] / ".git").exists() else root
    if run.is_relative_to(repo) and not run.is_relative_to(root / "runs"):
        raise ValueError("Under this lab, choose --out runs/NEW-NAME")
    run.mkdir(parents=True, exist_ok=False)
    if args.cmd == "demo":
        make_demo(run)
        render(run, "green", run / "cues.json", background=args.background)
    else:
        rate = prepare(args.clip.resolve(strict=True), run / "source.mp4", args.fps)
        if args.cmd == "prepare":
            print(f"source.mp4   fps={rate}   frames={len(timestamps(run/'source.mp4'))}")
            print("Open annotate.html locally. Use this frame rate and the prepared source.")
            return
        mode = ("vision" if args.vision else "mediapipe" if args.mediapipe
                else "mask" if args.mask else "green")
        render(run, mode, args.cues, args.mask, args.background)
    report = verify(run)
    if args.cmd == "demo" and report["peak_light"] < 100:
        raise ValueError("Missing demo light layer")
    print(json.dumps(report, indent=2))
    if not args.no_gallery:
        print("Local preview:", build_gallery(run) / "index.html")
        print("The comparison includes source footage. Nothing was uploaded.")


if __name__ == "__main__":
    try:
        main()
    except (ValueError, OSError, RuntimeError, subprocess.CalledProcessError,
            ZeroDivisionError, cv.error) as error:
        sys.exit(f"VFX: {error}")
