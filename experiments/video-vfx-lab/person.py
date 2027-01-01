"""Optional MediaPipe backend. Download the model explicitly, never during rendering."""
from contextlib import contextmanager
import hashlib
from pathlib import Path
from urllib.request import urlopen

import cv2 as cv
import numpy as np

URL = ("https://storage.googleapis.com/mediapipe-models/image_segmenter/"
       "selfie_segmenter_landscape/float16/1/selfie_segmenter_landscape.tflite")
SHA256 = "490e9ea734313e0de10fa0cd9e3c6133e36ea4db2b7a49bde9ef019f72796b8e"
MODEL = Path(__file__).resolve().parent / ".models" / "selfie.tflite"


def checked(data):
    if hashlib.sha256(data).hexdigest() != SHA256:
        raise ValueError("Unexpected Selfie Segmenter model checksum")
    return data


@contextmanager
def segmenter(fps):
    try:
        import mediapipe as mp
    except ImportError as e:
        raise RuntimeError("Use a clean environment with requirements-person.txt") from e
    if not MODEL.is_file():
        raise ValueError("Run python person.py to download and verify the model first")
    vision = mp.tasks.vision
    options = vision.ImageSegmenterOptions(
        base_options=mp.tasks.BaseOptions(model_asset_buffer=checked(MODEL.read_bytes())),
        running_mode=vision.RunningMode.VIDEO,
        output_category_mask=False, output_confidence_masks=True)
    with vision.ImageSegmenter.create_from_options(options) as engine:
        count = 0

        def get_mask(frame):
            nonlocal count
            image = mp.Image(image_format=mp.ImageFormat.SRGB,
                             data=cv.cvtColor(frame, cv.COLOR_BGR2RGB))
            result = engine.segment_for_video(image, round(count*1000/fps))
            count += 1
            alpha = result.confidence_masks[0].numpy_view()
            return np.clip(alpha * 255, 0, 255).astype(np.uint8)
        yield get_mask


if __name__ == "__main__":
    if MODEL.exists():
        checked(MODEL.read_bytes())
    else:
        MODEL.parent.mkdir(exist_ok=True)
        with urlopen(URL, timeout=60) as response:
            data = checked(response.read(2 * 1024 * 1024))
        with MODEL.open("xb") as file:
            file.write(data)
    print("Selfie Segmenter landscape v1 ready", SHA256)
