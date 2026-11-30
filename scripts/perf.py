import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

sys.stdout.reconfigure(encoding="utf-8")
OUT = Path(__file__).resolve().parent.parent / "shots"
OUT.mkdir(exist_ok=True)
URL = "http://127.0.0.1:4173"


def snap(page, label):
    s = page.evaluate("() => window.__NEO_BAY_STATS__")
    print(f"{label}: {s}")
    return s


with sync_playwright() as p:
    browser = p.chromium.launch(
        headless=False, channel="msedge", args=["--window-size=1920,1080"]
    )
    page = browser.new_page(viewport={"width": 1920, "height": 1080}, device_scale_factor=1)
    page.set_default_timeout(180000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on(
        "console",
        lambda m: errors.append(f"CONSOLE {m.type}: {m.text[:200]}") if m.type == "error" else None,
    )

    page.goto(URL, wait_until="domcontentloaded")
    page.wait_for_timeout(4000)
    page.screenshot(path=str(OUT / "p-intro.png"))
    page.wait_for_timeout(8000)
    page.screenshot(path=str(OUT / "p-hero-auto.png"))
    snap(page, "AUTO")

    page.get_by_role("button", name="High", exact=True).click()
    page.wait_for_timeout(6000)
    page.screenshot(path=str(OUT / "p-hero-high.png"))
    snap(page, "HIGH")

    for label, name in [("夜晚", "night"), ("正午", "noon"), ("清晨", "dawn"), ("黄昏", "dusk")]:
        page.get_by_role("button", name=label).click()
        page.wait_for_timeout(4000)
        page.screenshot(path=str(OUT / f"p-{name}.png"))
        snap(page, f"HIGH {label}")

    page.get_by_role("button", name="Medium", exact=True).click()
    page.wait_for_timeout(4000)
    snap(page, "MEDIUM")
    page.get_by_role("button", name="Low", exact=True).click()
    page.wait_for_timeout(4000)
    snap(page, "LOW")

    print("errors:", errors[:6])
    browser.close()
