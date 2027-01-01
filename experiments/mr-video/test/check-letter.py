"""Diagnostic for the Ghanaian alphabet clip on dawn.svg only. No video leaves this machine."""
import json
import subprocess
import sys
from pathlib import Path


def count(folder):
    movie = folder / 'composite.webm'
    info = json.loads((folder / 'measurement.json').read_text())
    # Relative to this specific 1280x720 composition. Title lies outside the subject.
    raw = subprocess.check_output([
        'ffmpeg', '-v', 'error', '-i', movie, '-vf', 'crop=180:250:850:180,format=gray',
        '-fps_mode', 'passthrough', '-enc_time_base', '1:1000', '-f', 'rawvideo', '-',
    ])
    area = 180 * 250
    assert len(raw) and len(raw) % area == 0
    dark = [sum(p < 24 for p in raw[i:i+area]) for i in range(0, len(raw), area)]
    result = dict(frames=len(dark), suspect=sum(n > 100 for n in dark), maxDarkPixels=max(dark),
                  mediaRangeMs=[info['samples'][i]['mediaMs'] for i in [0, -1]])
    print(folder.name, result)


if __name__ == '__main__':
    for name in sys.argv[1:]:
        count(Path(name))
