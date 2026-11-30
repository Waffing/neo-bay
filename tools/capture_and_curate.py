"""Capture the running app and refresh docs/screens in one go.

Usage (Windows):
    npm run build && npx vite preview --port 4173     # terminal 1
    python tools/capture_and_curate.py               # terminal 2
Needs Playwright + an Edge/Chromium install.
"""

import subprocess
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "shots"
OUT.mkdir(exist_ok=True)
URL = "http://127.0.0.1:4173"

sys.stdout.reconfigure(encoding="utf-8")

with sync_playwright() as p:
    b = p.chromium.launch(headless=False, channel="msedge", args=["--window-size=1920,1080"])
    page = b.new_page(viewport={"width": 1920, "height": 1080}, device_scale_factor=1)
    page.set_default_timeout(120000)
    page.goto(URL, wait_until="domcontentloaded")
    page.wait_for_timeout(4500)
    page.screenshot(path=str(OUT / "zh-intro.png"))
    page.wait_for_timeout(11000)
    page.screenshot(path=str(OUT / "zh-hero.png"))
    for label in ["夜晚", "正午", "清晨", "黄昏"]:
        page.get_by_role("button", name=label).click()
        page.wait_for_timeout(3200)
        page.screenshot(path=str(OUT / f"zh-{label}.png"))
    for mode in ["巡游", "滨水"]:
        page.get_by_role("button", name=mode).click()
        page.wait_for_timeout(6000)
        page.screenshot(path=str(OUT / f"verify-mode-{mode}.png"))
    b.close()

subprocess.run([sys.executable, str(ROOT / "tools" / "build_screens.py")], check=True)
