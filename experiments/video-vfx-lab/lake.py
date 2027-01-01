"""Self-contained procedural eclipse plate, compositing and lake reflections.

Call render once per consecutive frame, starting with frame zero. Coordinates are
scaled to the output and the bottom of the current foreground matte. No I/O.
"""
import math

import cv2 as cv
import numpy as np


def _clip(a):
    return np.clip(a, 0, 1)


def _byte(a):
    return np.clip(a, 0, 255).astype(np.uint8)


def _color(b, g, r):
    return np.array([b, g, r], np.float32)


def _noise(rng, shape, horizontal, vertical, octaves=5):
    """Octaves of continuous noise, scaled in fractions of the canvas."""
    h, w = shape
    layer = np.zeros(shape, np.float32)
    for i in range(octaves):
        cols = min(w, max(1, round(horizontal * 2**i)))
        rows = min(h, max(1, round(vertical * 2**i)))
        grid = rng.standard_normal((rows, cols), dtype=np.float32)
        layer += cv.resize(grid, (w, h), interpolation=cv.INTER_CUBIC) * .53**i
    return layer


def _screen(a, b):
    return cv.subtract(255, cv.multiply(255 - a, 255 - b, scale=1 / 255))


def _sky(rng, width, height, center):
    """An amber annulus over five progressively darker mountain ridges."""
    shape = (height, width)
    y, x = np.indices(shape, np.float32)
    scale = min(height / .48, width)
    radius = min(.117 * width, .164 * height)
    dx, dy = x - center, y - height * .289
    phi = np.arctan2(dy, dx)
    edge = np.hypot(dx, dy) - radius
    haze = (y / height) ** 1.32
    cloud = _noise(rng, shape, 5, 12)
    grain = _noise(rng, shape, 14, 27)
    nebula = np.exp(-((dy + dx * .42 + cloud * .042 * height) / (.17 * height))**2)
    sky = _color(30, 13, 8) + haze[..., None] * _color(148, 117, 60)
    sky += (nebula * _clip(.5 + .23 * grain))[..., None] * _color(35, 19, 12)
    sky += (_clip(.4 + .4 * cloud) * haze)[..., None] * _color(39, 26, 17)

    stars = np.zeros(shape, np.uint8)
    for i in range(round(width * height / 388)):
        px, py = int(rng.random() * width), int(rng.random() * height * .68)
        energy = int(rng.uniform(55, 219) * (1 - py / height))
        cv.circle(stars, (px, py), int(i % 19 == 0), energy, -1, cv.LINE_AA)
        if i % 113 == 0:
            d = max(1, round(scale / 134))
            cv.line(stars, (px - d, py), (px + d, py), energy // 2, 1, cv.LINE_AA)
            cv.line(stars, (px, py - d), (px, py + d), energy // 2, 1, cv.LINE_AA)
    sky += (stars * .8 + cv.GaussianBlur(stars, (0, 0), 1.2))[..., None] * _color(1, .96, .83)

    limb = .54 + .46 * np.cos(phi - .76)
    rays = 1 + .2 * np.sin(10 * phi + grain) + .15 * np.sin(19 * phi + cloud)
    rays += .1 * np.sin(50 * phi + .4 * grain) + .08 * np.sin(92 * phi + .7 * cloud)
    corona = np.exp(-np.abs(edge) / (radius * (.19 + .26 * limb))) * rays
    sky += (corona * (.58 + .8 * limb))[..., None] * _color(25, 73, 141)
    sky += np.exp(-np.abs(edge / radius))[..., None] * _color(15, 39, 82)
    moon = _color(24, 10, 7) + np.exp(-np.abs(edge / radius) * 4)[..., None] * _color(21, 15, 25)
    sky += (moon - sky) * _clip(.5 - edge)[..., None]
    ring = np.exp(-np.abs(edge + .2 * grain) / max(.68, radius * .022))
    glint = np.exp(-np.hypot(dx - radius * .64, dy - radius * .768) / (.128 * radius))
    sky += (ring * (1 + .3 * limb))[..., None] * _color(139, 253, 371)
    sky += glint[..., None] * _color(366, 467, 589)

    stone = _noise(rng, shape, 31, 8, 6)
    layers = [(139, 103, 57), (102, 76, 37), (73, 51, 22), (47, 32, 14), (30, 18, 9)]
    shore = np.abs(x[:1] / width - .49) * 2
    for level, color in enumerate(layers):
        heights = _noise(rng, (1, width), 5 + level, 1, 8)
        ridge = .7 + .062 * level - (.17 - .013 * level) * shore ** 1.3
        ridge += .029 * heights + .026 * np.cos(x[:1] * 14 / width + 2 * level)
        depth = y / height - ridge
        rim = np.exp(-np.abs(depth) * 34) * _clip(.45 + stone * .44 + grain * .15)
        mist = np.exp(-((depth - .087) * 21)**2) * _clip(.4 + .29 * cloud + .21 * grain)
        hills = _color(*color) + rim[..., None] * _color(28, 23, 15)
        hills += mist[..., None] * _color(32, 31, 20) + stone[..., None] * _color(4, 3, 2)
        sky += (hills - sky) * _clip(.5 + height * depth)[..., None]
    fog = _clip((y / height - .89) * 9) * _clip(.64 + .16 * grain + .12 * cloud)
    return _byte(sky + fog[..., None] * _color(58, 41, 22))


class Lake:
    """BGR uint8 frames and glow, with a single-channel uint8 foreground matte."""

    def __init__(self, width, height, fps):
        self.size = int(width), int(height)
        self.fps = float(fps)
        if min(self.size) < 2 or not math.isfinite(self.fps) or self.fps <= 0:
            raise ValueError("Lake requires positive FPS and at least 2 × 2 pixels")
        # Cap environmental simulation work; the subject and blade light stay full resolution.
        ratio = min(1., 1120 / max(self.size))
        w, h = self.w, self.h = [max(2, round(v * ratio)) for v in self.size]
        horizon = self.horizon = max(1, round(.48 * h))
        self.cx = w * (.73 if w > 1.1 * h else .5)
        rng = np.random.default_rng(7821)
        self.sky = _sky(rng, w, horizon, self.cx)
        self.mirror = cv.GaussianBlur(self.sky, (0, 0), .95)
        shape = (h - horizon, w)
        self.y, self.x = np.indices(shape, np.float32)
        self.depth = self.y / shape[0]
        self.chop = _noise(rng, shape, 14, max(2, shape[0] / 4))
        self.swells = _noise(rng, shape, 7, max(2, shape[0] / 10))
        self.clock = 0
        self.floor = None
        self.contacts = []

    def _water(self, t):
        x, y, z = self.x, self.y, self.depth
        scale = min(self.w, self.h)
        def drift(noise, dx, dy):
            return cv.remap(noise, x + dx * scale * t, y + dy * scale * t, cv.INTER_LINEAR,
                            borderMode=cv.BORDER_REFLECT_101)

        a = drift(self.chop, .004, -.003)
        b = drift(self.swells, -.003, .005)
        waves = a + .72 * b
        amplitude = scale * (.12 + z) * _clip(9 * z)
        shift = amplitude * (.006 * a + .011 * b)
        bend = amplitude * (.018 * a + .03 * b)
        sample_y = (self.horizon - 1) * (1 - z) + bend
        reflected = cv.remap(self.mirror, x + shift, sample_y, cv.INTER_LINEAR,
                             borderMode=cv.BORDER_REFLECT_101)
        water = reflected * (.72 - .38 * z)[..., None] + _color(9, 6, 2)
        water += (_clip(.5 + .4 * a + .13 * b))[..., None] * _color(17, 10, 4)
        glitter = np.exp(-((x - self.cx) / (scale * (.04 + z * .18)))**2)
        sparkle = glitter * _clip((waves - .28) * 1.6)**3 * _clip(z * 6)
        water += sparkle[..., None] * _color(48, 97, 171)
        water += (np.exp(-(z * 24)**2) * (.58 + .19 * b))[..., None] * _color(48, 35, 16)
        water *= (1 - .27 * (x / self.w * 2 - 1)**2 - .1 * z)[..., None]
        return _byte(water), shift, bend, waves

    def _contact(self, mask, t):
        # Find the lowest supported row and up to two foot-sized contact regions.
        small = cv.resize(mask, (self.w, self.h), interpolation=cv.INTER_AREA)
        rows = np.flatnonzero((small > 126).sum(axis=1) >= max(1, self.w // 180))
        self.contacts = [c for c in self.contacts if t - c[0] < 1.24]
        if not rows.size or rows[-1] < self.horizon:
            self.floor = None
            return
        end = int(rows[-1])
        damping = math.exp(-26 / self.fps)
        if self.floor is None or abs(self.floor - end) > self.h * .05:
            self.floor = end
        else:
            self.floor = self.floor * damping + end * (1 - damping)
        if self.contacts and t - self.contacts[-1][0] < .26:
            return
        strip = small[max(0, end - round(.017 * self.h)):end + 1]
        stats = cv.connectedComponentsWithStats(np.uint8(strip > 126), 8)[2][1:]
        for x, _, w, _, area in sorted(stats, key=lambda r: r[4], reverse=True)[:2]:
            if area >= max(2, self.w * self.h * .00004) and w < self.w * .45:
                self.contacts.append((t, float(x + w / 2), float(self.floor - self.horizon)))

    def _reflection(self, water, shift, bend, waves, lit, mask, light, t):
        if self.floor is not None:
            distance = self.y + self.horizon - self.floor
            strength = _clip(distance / (.014 * self.h)) * _clip(1 - distance / (.47 * self.h))
            strength *= _clip(1 - waves * .2)
            mx = (self.x + shift * .64) * (self.size[0] / self.w)
            my = (self.floor - distance * 1.08 + bend * .42) * (self.size[1] / self.h)

            def reflect(layer):
                return cv.remap(layer, mx, my, cv.INTER_LINEAR, borderMode=cv.BORDER_CONSTANT)

            subject = _byte(reflect(lit) * _color(.82, .72, .59))
            alpha = reflect(mask) * strength * (.75 / 255)
            water = cv.blendLinear(water, subject, 1 - alpha, alpha)
            glow = _byte(reflect(light) * (.7 * strength)[..., None])
            water = _screen(water, cv.GaussianBlur(glow, (7, 3), 2.1, sigmaY=.65))
        if self.contacts:
            rings = np.zeros_like(self.y, np.uint8)
            for then, x, y in self.contacts:
                age = t - then
                radius = min(self.w, self.h) * (.018 + .098 * age)
                axes = round(radius * 16), round(radius * 3.1)
                cv.ellipse(rings, (round(x * 16), round(y * 16)), axes, 0, 0, 360,
                           int(99 * (1 - age / 1.24)**1.5), 1, cv.LINE_AA, 4)
            foam = cv.remap(rings, self.x + shift * .1, self.y + bend * .085, cv.INTER_LINEAR)
            water = _screen(water, _byte(foam[..., None] * _color(1, .89, .66)))
        return water

    def render(self, frame, mask, light):
        width, height = self.size
        for arr, shape in ((frame, (height, width, 3)), (mask, (height, width)),
                           (light, (height, width, 3))):
            if arr.shape != shape or arr.dtype != np.uint8:
                raise ValueError(f"Expected uint8 shape {shape}")
        t = self.clock / self.fps
        self.clock += 1
        self._contact(mask, t)
        # Cool reflected fill and a thin amber rim along upward-facing contours.
        lit = cv.transform(frame, np.array([[.96, .04, .04, 3], [.05, .82, .07, 0],
                                            [.08, .08, .8, 0]], dtype=np.float32))
        top = cv.warpAffine(mask, np.float32([[1, 0, 0], [0, 1, max(1, .004 * height)]]), self.size)
        rim = cv.GaussianBlur(cv.subtract(mask, top), (0, 0), max(.6, .0016 * height))
        lit = _screen(lit, _byte(rim[..., None] * _color(.12, .22, .35)))
        water = self._reflection(*self._water(t), lit, mask, light, t)
        plate = cv.resize(np.vstack((self.sky, water)), self.size, interpolation=cv.INTER_LINEAR)
        alpha = mask.astype(np.float32) / 255
        return _screen(cv.blendLinear(plate, lit, 1 - alpha, alpha), light)
