"""Generate synthetic creatives so visual labels are objectively known.
Logo = teal square in a corner; mattress = beige rounded rectangle; text = black bars."""
import json, sys
from pathlib import Path
from PIL import Image, ImageDraw

W, H = 600, 400
TEAL, BEIGE, BG, INK = (0, 128, 128), (232, 220, 196), (205, 215, 225), (0, 0, 0)


def make(path, logo=True, mattress=True, text_frac=0.05):
    im = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(im)
    if mattress:
        d.rectangle((135, 150, 465, 215), fill=(120, 96, 72))                      # headboard
        d.rounded_rectangle((150, 170, 450, 330), 20, fill=BEIGE)                  # mattress
        d.ellipse((170, 172, 260, 205), fill=(255, 255, 255)); d.ellipse((290, 172, 380, 205), fill=(255, 255, 255))  # pillows
        d.line((165, 285, 435, 285), fill=(200, 188, 164), width=3)                # side seam
        d.rectangle((150, 330, 166, 352), fill=(120, 96, 72)); d.rectangle((434, 330, 450, 352), fill=(120, 96, 72))  # legs
    if logo:
        d.rectangle((W - 70, H - 70, W - 20, H - 20), fill=TEAL)
    target = int(W * H * text_frac)
    # black bars along the top, each bar 20px tall
    bar_h, y = 18, 20
    while target > 0 and y + bar_h < H - 80:
        w = min(W - 40, max(10, target // bar_h))
        d.rectangle((20, y, 20 + w, y + bar_h), fill=INK)
        target -= w * bar_h
        y += bar_h + 8
    im.save(path)


if __name__ == "__main__":
    here = Path(__file__).parent
    spec = json.load(open(here / "image_specs.json"))
    (here / "images").mkdir(exist_ok=True)
    for name, kw in spec.items():
        make(here / "images" / f"{name}.png", **kw)
    print(f"wrote {len(spec)} images")
