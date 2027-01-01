"""Two guided blades. All history belongs to the current clip and is cleared across gaps."""
from collections import deque

import cv2 as cv
import numpy as np

from lake import Lake


def align(gray, mask, guide):
    """Fit a small transverse offset at each end of a bright or dark ridge."""
    a, b = np.array([guide["guard"], guide["tip"]], dtype=np.float32)
    dx, dy = b - a
    length = float(np.hypot(dx, dy))
    confidence = 0.
    if length > 9 and not guide["airborne"]:
        normal = np.array([-dy, dx], np.float32) / length
        radius = int(np.clip(min(gray.shape)*.018, 3, 16))
        centre = radius*2
        cols = min(200, int(length))
        t = np.linspace(.06, .94, cols, dtype=np.float32)
        points = a + (b-a)*t[:, None]
        rows = np.arange(-centre, centre+1, dtype=np.float32)
        grid = points[None, :, :] + rows[:, None, None]*normal
        strip = cv.remap(gray, grid, None, cv.INTER_LINEAR, borderMode=cv.BORDER_REPLICATE).astype(np.float32)
        contrast = np.zeros_like(strip)
        for step in [max(2, radius//3), radius]:
            left = strip - np.roll(strip, step, axis=0)
            right = strip - np.roll(strip, -step, axis=0)
            ridge = np.maximum(np.minimum(left, right), np.minimum(-left, -right))
            contrast = np.maximum(contrast, np.minimum(ridge, 110))
        if guide["behind"]:
            contrast *= 1 - cv.remap(mask, grid, None, cv.INTER_LINEAR).astype(np.float32)/255
        contrast = cv.GaussianBlur(contrast, (3, 3), .75)
        shifts = np.arange(-radius, radius+1, dtype=np.float32)
        start, end = np.meshgrid(shifts, shifts)
        offsets = np.rint(start[:, :, None]*(1-t) + end[:, :, None]*t).astype(np.int32)
        scores = contrast[centre+offsets, np.arange(cols)].mean(axis=2)
        penalty = (start**2 + end**2 + (start-end)**2) * 2.5 / radius**2
        best = np.unravel_index(np.argmax(scores - penalty), scores.shape)
        confidence = float(np.clip((scores[best] - 5)/32, 0, 1))
        a += normal*start[best]*confidence
        b += normal*end[best]*confidence
    return {**guide, "guard": a.tolist(), "tip": b.tolist(), "confidence": round(confidence, 4)}


def xy(p):
    return tuple(np.rint(p).astype(int))


def screen(base, over):
    return 255 - cv.multiply(255-base, 255-over, scale=1/255)


class Effects:
    def __init__(self, width, height, fps):
        self.size = width, height
        self.scale = max(.35, min(width, height)/540)
        self.fps = fps
        self.index = 0
        self.history = [deque(maxlen=max(2, round(fps*.145))) for _ in range(2)]
        self.lake = Lake(width, height, fps)
        self.rng = np.random.default_rng(602)
        self.sparks = [[], []]
        self.colors = [(1., .78, .14), (.08, .55, 1.)]  # BGR

    def blade(self, ch, cue, mask):
        history = self.history[ch]
        h, w = mask.shape
        scale = self.scale
        if not cue or not cue["gain"]:
            history.clear()
            self.sparks[ch].clear()
            return None
        a, b = np.asarray(cue["guard"]), np.asarray(cue["tip"])
        core = np.zeros_like(mask)
        tail = np.zeros_like(mask)
        if history and (history[0][2] != cue["behind"] or
                        np.linalg.norm(b-history[0][1]) > .5 * min(h,w)):
            history.clear()
            self.sparks[ch].clear()
        if history:
            velocity = (b-history[0][1])*self.fps
            speed = min(1., np.linalg.norm(velocity)/min(h,w))
            prev = (a, b)
            for j, (base, tip, _) in enumerate(history):
                fade = np.exp(-14*j/self.fps)*speed
                ribbon = np.int32([prev[0]*.73+prev[1]*.27, prev[1], tip, base*.73+tip*.27])
                cv.fillPoly(tail, [ribbon], int(68*fade), cv.LINE_AA)
                cv.line(tail, xy(prev[1]), xy(tip), int(195*fade), max(1, round(scale*1.6)), cv.LINE_AA)
                prev = base, tip
            if speed > .36:
                for _ in range(min(10, round(speed*95/self.fps))):
                    start = b + (a-b)*self.rng.uniform(0., .6)
                    drift = self.rng.normal(0., scale*90, 2) - velocity*.10
                    self.sparks[ch].append((start, drift, self.index, self.rng.uniform(.09, .31)))
        history.appendleft((a,b,cue["behind"]))
        keep = []
        for p,v,t,life in self.sparks[ch]:
            dt = (self.index-t)/self.fps
            if dt < life:
                point = p + dt*v + [0, 280*scale*dt*dt]
                cv.line(tail, xy(point), xy(point+.014*v), int(240*(1-dt/life)), 1, cv.LINE_AA)
                keep.append((p,v,t,life))
        self.sparks[ch] = keep
        cv.line(core, xy(a), xy(b), 255, max(1,round(2.7*scale)), cv.LINE_AA)
        cv.circle(core, xy(b), max(1, round(scale*2)), 255, -1, cv.LINE_AA)
        if cue["airborne"]:
            for direction in ([1, .22],[-.22,1]):
                extension = np.asarray(direction)*scale*10
                cv.line(core, xy(b-extension), xy(b+extension), 205, 1, cv.LINE_AA)
        # Three bloom radii. Reduce resolution for the diffuse outer halo.
        small = cv.resize(cv.add(core, tail), (max(1,w//4), max(1,h//4)), interpolation=cv.INTER_AREA)
        halo = cv.resize(cv.GaussianBlur(small, (0,0), 4.3*scale), (w,h))
        inner = cv.GaussianBlur(core, (0,0), 3*scale)
        power = (tail.astype(np.float32) + halo*4.2 + inner*3.1 + core*.6)
        rgb = power[:, :, None] * np.array(self.colors[ch], np.float32) + core[:, :, None]*.9
        rgb *= cue["gain"]
        if cue["behind"]:
            rgb *= 1-mask[:, :, None].astype(np.float32)/255
        return np.clip(rgb, 0, 255).astype(np.uint8)

    def render(self, frame, mask, cues):
        gray = cv.cvtColor(frame, cv.COLOR_BGR2GRAY)
        tracks = [align(gray, mask, cue) if cue else None for cue in cues]
        glow = np.zeros_like(frame)
        for ch, cue in enumerate(tracks):
            layer = self.blade(ch, cue, mask)
            if layer is not None:
                glow = cv.add(glow, layer)
        desaturated = cv.addWeighted(frame, .75, cv.cvtColor(gray, cv.COLOR_GRAY2BGR), .25, 0)
        dark = cv.convertScaleAbs(desaturated, alpha=.65)
        alpha = mask.astype(np.float32)/255
        room = screen(cv.blendLinear(frame, dark, alpha, 1-alpha), glow)
        lake = self.lake.render(frame, mask, glow)
        self.index += 1
        return room, lake, glow, tracks
