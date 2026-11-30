"""Curate the acceptance screenshots into docs/screens (webp + 1200px png).

Raw captures live in shots/ (git-ignored); this script picks the best frames,
downscales them for the web and writes files the README links to.
Run after `python .tmp/check_pages.py` (or any capture script):
    python tools/build_screens.py
"""

from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "shots"
OUT = ROOT / "docs" / "screens"
OUT.mkdir(parents=True, exist_ok=True)

# Chinese-UI captures (produced by the verification pass).
PICKS = {
    "hero-dusk": "zh-hero.png",
    "night": "zh-夜晚.png",
    "noon": "zh-正午.png",
    "dawn": "zh-清晨.png",
    "tour": "zh-tour.png",
    "river": "zh-river.png",
    "cinema": "zh-cinema.png",
    "loading": "zh-intro.png",
}

for name, src in PICKS.items():
    path = SRC / src
    if not path.exists():
        print("missing", path)
        continue
    img = Image.open(path).convert("RGB")
    webp = OUT / f"{name}.webp"
    img.save(webp, "WEBP", quality=82, method=6)
    png = OUT / f"{name}.png"
    img.resize((1200, int(img.height * 1200 / img.width)), Image.LANCZOS).save(png, optimize=True)
    print(f"{name:12s} <- {src:24s} {webp.stat().st_size // 1024:4d} KB webp / {png.stat().st_size // 1024:4d} KB png")

total = sum(f.stat().st_size for f in OUT.iterdir())
print(f"docs/screens total: {total / 1024 / 1024:.2f} MB")
