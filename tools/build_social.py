"""Render the social preview / hero banner (1280x640) from the hero capture."""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "shots" / "l-hero.png"
OUT = ROOT / ".github" / "social-preview.jpg"
OUT.parent.mkdir(parents=True, exist_ok=True)

W, H = 1280, 640
img = Image.open(SRC).convert("RGB")
# cover-crop the 1920x1080 shot, keeping the CBD + sun on the right
scale = H / img.height
img = img.resize((int(img.width * scale), H), Image.LANCZOS)
left = max(0, img.width - W - 120)
img = img.crop((left, 0, left + W, H))

# bottom gradient for the caption
grad = Image.new("L", (1, H))
for y in range(H):
    t = max(0.0, (y - H * 0.42) / (H * 0.58))
    grad.putpixel((0, y), int(215 * (t ** 1.4)))
shade = Image.new("RGB", (W, H), (4, 6, 10))
img = Image.composite(shade, img, grad.resize((W, H)))

draw = ImageDraw.Draw(img, "RGBA")


def font(size, bold=False):
    for name in (
        "seguisb.ttf" if bold else "segoeui.ttf",
        "arialbd.ttf" if bold else "arial.ttf",
    ):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            continue
    return ImageFont.load_default()


def tracked(d, xy, text, f, fill, spacing):
    x, y = xy
    for ch in text:
        d.text((x, y), ch, font=f, fill=fill)
        x += d.textlength(ch, font=f) + spacing


tracked(draw, (64, H - 186), "NEO BAY", font(76, True), (247, 240, 227, 255), 14)
draw.text((66, H - 96), "暮光新湾  ·  a fully procedural golden-dusk city", font=font(30), fill=(255, 205, 160, 255))
draw.text(
    (66, H - 54),
    "React  ·  Three.js r170  ·  WebGL2  ·  React Three Fiber  ·  zero external assets",
    font=font(20),
    fill=(214, 208, 198, 210),
)
draw.rectangle([64, H - 206, 64 + 92, H - 202], fill=(255, 179, 107, 255))

img = img.filter(ImageFilter.UnsharpMask(radius=2, percent=60, threshold=2))
img.save(OUT.with_suffix(".jpg"), "JPEG", quality=88, optimize=True, progressive=True)
print(OUT.with_suffix(".jpg"), OUT.with_suffix(".jpg").stat().st_size // 1024, "KB", img.size)
