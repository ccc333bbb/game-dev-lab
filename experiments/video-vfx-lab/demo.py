"""Original procedural training clip. No photographs, model weights or media downloads."""
import json
import math
import subprocess as sp

import cv2 as cv
import numpy as np

from media import CLEAN, FFMPEG, writer


def draw(i, n, size):
    w, h = size
    angle = math.tau * i / n
    sway = .07 * math.sin(angle)
    # Draw at double resolution for smooth edges and subpixel motion.
    img = np.full((2*h, 2*w, 3), (45, 190, 43), np.uint8)

    def xy(x, y):
        return round(2*w*(x+sway)), round(2*h*y)

    def line(p, q, color, thick):
        cv.line(img, xy(*p), xy(*q), color, max(1, round(2*w*thick)), cv.LINE_AA)

    def poly(points, color):
        cv.fillPoly(img, [np.array([xy(*p) for p in points], np.int32)], color, cv.LINE_AA)

    ink, blue, gold = (54, 27, 22), (154, 83, 41), (90, 197, 253)
    joints = []
    for sign in (-1, 1):
        k = angle * sign + .6
        guard = (.5 + sign*(.21 + .03*math.sin(k)), .52 + .105*math.cos(k))
        rot = 1.6 + 1.5 * math.sin(k)
        tip = (guard[0] + sign*.39*math.cos(rot), guard[1] - .39*w/h*math.sin(rot))
        joints.append((guard, tip))

    def sword(guard, tip, rear=False):
        # Keep the rear prop in the key color so it does not occlude its own glow.
        line(guard, tip, (24, 128, 24) if rear else ink, .014)
        line(guard, tip, (146, 245, 138) if rear else (222, 224, 229), .007)
        x, y = guard
        line((x-.03, y), (x+.03, y), gold, .013)

    sword(*joints[0], rear=True)
    for side in (-1, 1):
        knee = (.50+side*.12, .745)
        foot = (.50+side*.18, .867)
        line((.50, .64), knee, ink, .087)
        line(knee, foot, ink, .054)
        line(foot, (foot[0]+side*.044, foot[1]), ink, .036)
    poly([(.38,.445),(.50,.40),(.62,.445),(.57,.592),(.68,.718),
          (.50,.68),(.34,.724),(.43,.592)], ink)
    poly([(.40,.45),(.56,.43),(.524,.59),(.382,.692),(.45,.585)], blue)
    line((.422,.591),(.573,.584), gold, .022)
    for side, (guard, _) in zip((-1, 1), joints):
        line((.50+side*.084,.467), guard, ink, .064)
        line((.50+side*.084,.467), guard, blue, .036)
    cv.circle(img, xy(.5,.383), int(w*.156), ink, -1, cv.LINE_AA)
    cv.circle(img, xy(.47,.335), int(w*.081), ink, -1, cv.LINE_AA)
    line((.46,.384),(.55,.38), gold, .012)
    poly([(.545,.408),(.79,.373+.024*math.sin(angle)),(.615,.435)], (61, 60, 215))
    sword(*joints[1])
    records = []
    for guard, tip in joints:
        records.append({"frame": i, "guard": [guard[0]+sway, guard[1]],
                        "tip": [tip[0]+sway, tip[1]], "behind": len(records) == 0})
    return cv.resize(img, size, interpolation=cv.INTER_AREA), records


def make_demo(run):
    size, n, fps = (360, 576), 72, 24
    tracks = [[], []]
    with writer(run / "animation.mp4", size, fps) as put:
        for i in range(n):
            frame, records = draw(i, n, size)
            put(frame)
            if i % 3 == 0 or i == n-1:
                for channel in (0, 1):
                    tracks[channel].append(records[channel])
    # Digital silence exercises AAC stream preservation without adding a soundtrack.
    sp.run([*FFMPEG, "-i", run / "animation.mp4", "-f", "lavfi", "-i",
            "anullsrc=r=48000:cl=stereo", "-t", str(n/fps), "-map", "0:v", "-map",
            "1:a", "-c:v", "copy", "-c:a", "aac", *CLEAN, run / "source.mp4"], check=True)
    (run / "cues.json").write_text(json.dumps({"fps": str(fps), "tracks": tracks}, indent=2))
