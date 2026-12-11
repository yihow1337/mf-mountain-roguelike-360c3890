"""tools/compress.py -- turn the captured PNGs into the JPEGs the dossier carries.

The gate wants each screenshot at most 256 KiB, long side at most 1280 and short side at least
480 pixels. Chrome renders at exactly 1280x720, which already satisfies the sizes, so this only
re-encodes the pixels Chrome drew: it walks the JPEG quality down until the file fits and stops at
the first quality that does. Nothing is cropped, scaled, composited or retouched -- the screenshots
are the game's own frames.

    python3 -I tools/compress.py /tmp/mf-shots screenshots
"""

import sys
from pathlib import Path

from PIL import Image

LIMIT = 256 * 1024
SHOTS = [
    ("1-pass-encounter", "1-pass-encounter.jpg"),
    ("2-ordinary-beast", "2-ordinary-beast.jpg"),
    ("3-return-changed", "3-return-changed.jpg"),
    ("4-run-report", "4-run-report.jpg"),
]


def encode(source: Path, target: Path) -> None:
    image = Image.open(source).convert("RGB")
    width, height = image.size
    if max(width, height) > 1280 or min(width, height) < 480:
        raise SystemExit(f"{source}: {width}x{height} is outside the gate's 1280/480 bounds")
    for quality in (95, 92, 90, 88, 85, 82, 80, 76, 72, 68, 64, 60):
        image.save(target, "JPEG", quality=quality, optimize=True, progressive=True, subsampling=0)
        size = target.stat().st_size
        if size <= LIMIT:
            print(f"{target.name}: {width}x{height}, quality {quality}, {size} bytes")
            return
    raise SystemExit(f"{source}: will not fit under {LIMIT} bytes")


def main() -> None:
    src = Path(sys.argv[1] if len(sys.argv) > 1 else "/tmp/mf-shots")
    dst = Path(sys.argv[2] if len(sys.argv) > 2 else "screenshots")
    dst.mkdir(parents=True, exist_ok=True)
    for stem, name in SHOTS:
        png = src / f"{stem}.png"
        if not png.exists():
            raise SystemExit(f"missing capture: {png} (run tools/capture.sh first)")
        encode(png, dst / name)


if __name__ == "__main__":
    main()
