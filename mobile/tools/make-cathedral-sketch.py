"""The landing's two cathedral assets (1.3, A1), made from the owner's picture.

    uv run --with pillow --with numpy python3 -I tools/make-cathedral-sketch.py \
        <owner-cathedral.png> <out-dir>

writes into <out-dir>:

- cathedral.jpg: the picture itself, the whole frame (850 x 1850, sky and cobbles included),
  sRGB JPEG, quality 88, no chroma subsampling (the zoom magnifies it, so its edges must hold).
- cathedral-sketch.png: the line drawing the landing shows at rest, made from the same
  picture, so the two register by construction. It is the building and its stairs only (the
  crop below: no night sky, no cobbles), drawn as ink lines: black at 64 opacities (a palette
  PNG with transparency); the app tints it with the theme's ink. 1.5 times the crop's pixels
  (1275 x 1860): more than twice the widest the landing draws it (560 pt on a tablet).

How the drawing is made (every step is plain arithmetic on the picture, reproducible):
1. The crop is median-filtered (3 px: the stone blocks' fine texture goes, edges stay) and
   enlarged twice (Lanczos) so the lines come out smooth.
2. A colour-dodge pencil sketch: the grey image divided by the inverse of its blurred
   inverse. Lines appear where the picture changes; flat stone and dark openings stay paper.
   A small constant in both terms keeps the dark, noisy openings (the belfries) from filling
   in as blots, which would glow on the dark theme's paper.
3. A tone curve keeps the drawing quiet: faint marks drop out, real edges reach full ink.
   Around the main portal the threshold is lower, so the doors and their tracery stay clear.
4. Isolated specks (nothing else nearby) are removed.
5. The night sky is keyed out (dark and blue, connected to the top edge) and gets no ink;
   the drawing fades out softly at its sides and along the foot of the stairs.
6. The result is reduced to 1.5x (supersampled), so each line is antialiased.

The landing's geometry (src/onboarding/cathedralArt.ts) uses the same numbers: the crop, the
picture's size and the doors' box; __tests__/cathedral.test.ts reads both files' sizes.
"""

import os
import sys

import numpy as np
from PIL import Image, ImageFilter

# The picture (850 x 1850) and the part of it the drawing shows: the building and its stairs.
PICTURE = (850, 1850)
CROP = (0, 250, 850, 1490)  # left, top, right, bottom (the bottom excluded)
# The main doors, measured on the picture (dark-wood columns and rows): x 384-517, y 1097-1248.
DOOR = (384, 1097, 518, 1249)
# The middle of the main portal (the doors and the carved tympanum over them).
PORTAL = (451, 1150)
WORK = 2  # the scale the lines are drawn at
OUT_W, OUT_H = 1275, 1860  # 1.5 x the crop
LEVELS = 64  # steps of ink in the delivered file

JPEG_QUALITY = 88


def blur(x: np.ndarray, sigma: float) -> np.ndarray:
    """A separable Gaussian blur (reflecting edges) on a float image."""
    r = max(1, int(round(3 * sigma)))
    k = np.exp(-0.5 * (np.arange(-r, r + 1) / sigma) ** 2).astype(np.float32)
    k /= k.sum()
    y = np.pad(x, ((0, 0), (r, r)), mode="reflect")
    rows = np.zeros_like(x)
    for i, w in enumerate(k):
        rows += w * y[:, i : i + x.shape[1]]
    y = np.pad(rows, ((r, r), (0, 0)), mode="reflect")
    out = np.zeros_like(x)
    for i, w in enumerate(k):
        out += w * y[i : i + x.shape[0], :]
    return out


def box_sum(x: np.ndarray, r: int) -> np.ndarray:
    """The sum of each (2r+1)-square neighbourhood (zero outside)."""
    p = np.pad(x, r, mode="constant")
    c = np.pad(p.cumsum(0).cumsum(1), ((1, 0), (1, 0)))
    n = 2 * r + 1
    return c[n:, n:] - c[:-n, n:] - c[n:, :-n] + c[:-n, :-n]


def luma(rgb: np.ndarray) -> np.ndarray:
    return 0.2126 * rgb[..., 0] + 0.7152 * rgb[..., 1] + 0.0722 * rgb[..., 2]


def night_sky(rgb: np.ndarray) -> np.ndarray:
    """The sky: dark, blue-leaning pixels reached from the top edge without crossing stone."""
    candidate = (luma(rgb) < 0.11) & (rgb[..., 2] >= rgb[..., 0])
    sky = np.zeros_like(candidate)
    sky[0, :] = candidate[0, :]
    while True:
        grown = sky.copy()
        grown[1:, :] |= sky[:-1, :]
        grown[:-1, :] |= sky[1:, :]
        grown[:, 1:] |= sky[:, :-1]
        grown[:, :-1] |= sky[:, 1:]
        grown &= candidate
        if (grown == sky).all():
            return sky
        sky = grown


def sketch(picture: Image.Image) -> np.ndarray:
    """The drawing's ink (0 = paper, 1 = full ink), at the working scale."""
    rgb = np.asarray(picture).astype(np.float32) / 255.0
    sky = night_sky(rgb)[CROP[1] : CROP[3], CROP[0] : CROP[2]]

    crop = picture.crop(CROP).filter(ImageFilter.MedianFilter(3))
    w, h = crop.size[0] * WORK, crop.size[1] * WORK
    big = np.asarray(crop.resize((w, h), Image.LANCZOS)).astype(np.float32) / 255.0
    grey = blur(luma(big), 0.9)

    # 2. The colour dodge, steadied in the dark (c).
    c = 0.06
    dodge = np.clip((grey + c) / np.maximum(1 - blur(1 - grey, 3) + c, 1e-3), 0, 1)
    lines = 1 - dodge

    # 3. The tone curve; a lower threshold around the main portal (the doors stay clear).
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    px, py = xx / WORK + CROP[0], yy / WORK + CROP[1]
    portal = np.exp(-((((px - PORTAL[0]) / 95) ** 2 + ((py - PORTAL[1]) / 120) ** 2) ** 2))
    low, high = 0.07 + (0.04 - 0.07) * portal, 0.32
    ink = np.clip((lines - low) / (high - low), 0, 1) ** 0.9

    # 4. Specks: a mark with almost nothing around it goes (not in the portal: its carving).
    around = box_sum(ink, 4)
    ink *= np.maximum(np.clip((around - 3.0) / 3.0, 0, 1), portal)

    # 5. No ink in the sky (eroded a little, so the building's own outline stays), and soft
    # edges: the sides and the foot of the stairs.
    sky_big = Image.fromarray((sky * 255).astype(np.uint8)).resize((w, h), Image.BILINEAR)
    sky_big = np.asarray(sky_big.filter(ImageFilter.MinFilter(5))).astype(np.float32) / 255.0
    ink *= 1 - sky_big
    x = np.linspace(0, 1, w)[None, :]
    y = np.linspace(0, 1, h)[:, None]
    sides = np.clip(np.minimum(x, 1 - x) / 0.05, 0, 1)
    foot = np.clip((1 - y) / 0.09, 0, 1)
    ink *= (sides * foot) ** 1.5
    return ink


def main(argv: list[str]) -> None:
    if len(argv) != 3:
        sys.exit("usage: make-cathedral-sketch.py <owner-cathedral.png> <out-dir>")
    source, out_dir = argv[1], argv[2]
    picture = Image.open(source).convert("RGB")
    if picture.size != PICTURE:
        sys.exit(f"expected the owner's picture ({PICTURE[0]} x {PICTURE[1]}), got {picture.size}")
    os.makedirs(out_dir, exist_ok=True)

    jpeg = os.path.join(out_dir, "cathedral.jpg")
    picture.save(jpeg, "JPEG", quality=JPEG_QUALITY, subsampling=0, optimize=True)

    ink = sketch(picture)
    alpha = Image.fromarray(np.round(np.clip(ink, 0, 1) * 255).astype(np.uint8))
    # 6. Supersampled down to the delivered size.
    alpha = np.asarray(alpha.resize((OUT_W, OUT_H), Image.LANCZOS)).astype(np.float32) / 255.0
    # Stored as 64 steps of ink (a palette of black at 64 opacities): a line's antialiasing
    # needs no more, and the file is half the size of a full alpha channel.
    steps = np.round(alpha * (LEVELS - 1)).astype(np.uint8)
    drawing = Image.frombytes("P", (OUT_W, OUT_H), steps.tobytes())
    drawing.putpalette([0, 0, 0] * LEVELS)
    opacity = bytes(round(i * 255 / (LEVELS - 1)) for i in range(LEVELS))
    png = os.path.join(out_dir, "cathedral-sketch.png")
    drawing.save(png, optimize=True, transparency=opacity)

    for path in (jpeg, png):
        with Image.open(path) as im:
            print(f"{os.path.basename(path)}: {im.size[0]} x {im.size[1]}, {os.path.getsize(path)} bytes")
    k = OUT_W / (CROP[2] - CROP[0])
    print(
        "the doors in the drawing's pixels:",
        tuple(round(v, 1) for v in ((DOOR[0] - CROP[0]) * k, (DOOR[1] - CROP[1]) * k,
                                    (DOOR[2] - CROP[0]) * k, (DOOR[3] - CROP[1]) * k)),
    )


if __name__ == "__main__":
    main(sys.argv)
