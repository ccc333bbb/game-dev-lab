import json
import unittest

import cv2 as cv
import numpy as np

from effects import Effects, align


class EffectsTest(unittest.TestCase):
    def setUp(self):
        self.frame = np.zeros((180, 240, 3), np.uint8)
        self.mask = np.zeros((180, 240), np.uint8)
        self.mask[40:150, 80:160] = 255
        self.cue = dict(guard=[20, 86], tip=[220, 86], gain=1., behind=True, airborne=False)

    def test_occlusion_and_cut(self):
        engine = Effects(240, 180, 30)
        def draw(guide):
            room, lake, light, tracks = engine.render(self.frame, self.mask, [guide, None])
            json.dumps(tracks, allow_nan=False)
            self.assertEqual(room.shape, lake.shape)
            return light
        back = draw(self.cue)
        self.assertGreater(int(back[86, 40].max()), 220)
        self.assertEqual(int(back[self.mask > 0].max()), 0)
        front = draw(dict(self.cue, behind=False, airborne=True))
        self.assertGreater(int(front[86, 120].max()), 220)
        self.assertEqual(int(draw(None).max()), 0)

    def test_ridge_adjustment(self):
        mono = np.zeros_like(self.mask)
        cv.line(mono,(20,88),(220,88),240,1)
        fit = align(mono,self.mask,dict(self.cue, behind=False))
        self.assertLess(abs(fit["tip"][1]-88),2)
        self.assertGreater(fit["confidence"], 0)

    def test_determinism_and_water_motion(self):
        def render():
            fx = Effects(240,180,24)
            return [fx.render(self.frame, self.mask, [None,None])[1] for _ in range(3)]
        shots = render()
        self.assertFalse(np.array_equal(shots[0], shots[-1]))
        self.assertTrue(np.array_equal(shots[-1], render()[-1]))
