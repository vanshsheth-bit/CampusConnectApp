#!/usr/bin/env python3
"""
Generate Android adaptive icon foreground and optional monochrome icon
from an existing square app icon.

What it does (heuristics tuned for your current icon):
- Loads assets/icon.png
- Removes near-black background to transparency (so only glyph remains)
- Crops away bottom portion (to remove text) – default 22%
- Scales glyph to ~70% of a 1024x1024 canvas with transparent padding
- Saves:
  - assets/adaptive-icon.png (transparent foreground)
  - assets/adaptive-icon-mono.png (optional monochrome; always produced)

You can adjust:
- CROP_BOTTOM_PERCENT: fraction to cut from bottom to remove text
- SAFE_SCALE: fraction of canvas occupied by glyph (0.66–0.72 recommended)
- BG_THRESHOLD: how dark a pixel must be to be considered background

Usage (run from project root or the CampusConnectMobile folder):
  python scripts/make_adaptive_icon.py

Requirements: Pillow (PIL), numpy
  pip install pillow numpy
"""

import os
import argparse
from pathlib import Path
from typing import Tuple

import numpy as np
from PIL import Image

# Config
INPUT_PATH = Path('assets/icon.png')
OUTPUT_FOREGROUND = Path('assets/adaptive-icon.png')
OUTPUT_MONO = Path('assets/adaptive-icon-mono.png')
CANVAS_SIZE = 1024  # 1024x1024 required by Expo docs
SAFE_SCALE = 0.70   # occupy ~70% of canvas
CROP_BOTTOM_PERCENT = 0.22  # remove bottom 22% to discard text
BG_THRESHOLD = 20  # [0..255] treat pixels near black as background


def load_rgba(path: Path) -> Image.Image:
    im = Image.open(path).convert('RGBA')
    return im


def remove_near_black_bg(im: Image.Image, threshold: int = BG_THRESHOLD) -> Image.Image:
    arr = np.array(im)
    rgb = arr[..., :3].astype(np.int16)
    alpha = arr[..., 3:4].astype(np.int16)
    # Compute brightness as max channel
    bright = np.max(rgb, axis=2)
    # Background mask: near-black and currently opaque-ish
    bg_mask = bright <= threshold
    # Set alpha to 0 for background
    alpha[bg_mask] = 0
    out = np.concatenate([rgb.astype(np.uint8), alpha.astype(np.uint8)], axis=2)
    return Image.fromarray(out, mode='RGBA')


def crop_bottom(im: Image.Image, bottom_percent: float) -> Image.Image:
    if bottom_percent <= 0:
        return im
    w, h = im.size
    cut = int(h * (1.0 - bottom_percent))
    cut = max(1, min(cut, h))
    return im.crop((0, 0, w, cut))


def bbox_from_alpha(im: Image.Image) -> Tuple[int, int, int, int]:
    alpha = np.array(im.split()[-1])
    ys, xs = np.where(alpha > 0)
    if xs.size == 0 or ys.size == 0:
        return (0, 0, im.width, im.height)
    return (int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1)


def trim_to_content(im: Image.Image) -> Image.Image:
    box = bbox_from_alpha(im)
    return im.crop(box)


def place_on_canvas(im: Image.Image, canvas_size: int, scale: float) -> Image.Image:
    canvas = Image.new('RGBA', (canvas_size, canvas_size), (0, 0, 0, 0))
    # Compute target size preserving aspect ratio
    w, h = im.size
    max_side = int(canvas_size * scale)
    if w >= h:
        target_w = max_side
        target_h = int(h * (target_w / w))
    else:
        target_h = max_side
        target_w = int(w * (target_h / h))
    im_resized = im.resize((max(1, target_w), max(1, target_h)), Image.LANCZOS)
    # Center
    x = (canvas_size - im_resized.width) // 2
    y = (canvas_size - im_resized.height) // 2
    canvas.paste(im_resized, (x, y), im_resized)
    return canvas


def to_monochrome_white(im: Image.Image) -> Image.Image:
    # Keep alpha, set RGB to white where alpha > 0
    arr = np.array(im)
    alpha = arr[..., 3]
    rgb = arr[..., :3]
    mask = alpha > 0
    rgb[mask] = [255, 255, 255]
    out = np.dstack([rgb, alpha])
    return Image.fromarray(out, mode='RGBA')


def parse_args():
    p = argparse.ArgumentParser(description='Generate Android adaptive icon foreground/mono from assets/icon.png')
    p.add_argument('--crop-bottom', type=float, default=CROP_BOTTOM_PERCENT, help='Fraction [0..1] to crop from bottom (remove text). Default: %(default)s')
    p.add_argument('--scale', type=float, default=SAFE_SCALE, help='Glyph scale fraction of canvas (0.66–0.72 recommended). Default: %(default)s')
    p.add_argument('--bg-threshold', type=int, default=BG_THRESHOLD, help='Brightness threshold [0..255] to treat as near-black background. Default: %(default)s')
    return p.parse_args()


def main():
    args = parse_args()
    root = Path(__file__).resolve().parent.parent
    in_path = (root / INPUT_PATH).resolve()
    out_fg = (root / OUTPUT_FOREGROUND).resolve()
    out_mono = (root / OUTPUT_MONO).resolve()

    if not in_path.exists():
        raise SystemExit(f"Input icon not found: {in_path}")

    print(f"Loading: {in_path}")
    im = load_rgba(in_path)

    print(f"Removing near-black background (threshold={args.bg_threshold}) → transparent…")
    im = remove_near_black_bg(im, args.bg_threshold)

    if args.crop_bottom > 0:
        print(f"Cropping bottom {int(args.crop_bottom*100)}% to remove text…")
        im = crop_bottom(im, args.crop_bottom)

    print("Trimming to content bbox…")
    im = trim_to_content(im)

    print(f"Placing on {CANVAS_SIZE}x{CANVAS_SIZE} canvas at {int(args.scale*100)}% scale…")
    fg = place_on_canvas(im, CANVAS_SIZE, args.scale)

    out_fg.parent.mkdir(parents=True, exist_ok=True)
    print(f"Saving foreground: {out_fg}")
    fg.save(out_fg)

    print("Generating monochrome (Android 13 themed icon)…")
    mono = to_monochrome_white(fg)
    print(f"Saving monochrome: {out_mono}")
    mono.save(out_mono)

    print("Done. Now set in app.json → android.adaptiveIcon.foregroundImage and optionally monochromeImage, bump versionCode, rebuild.")


if __name__ == '__main__':
    main()
