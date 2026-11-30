"""Acceptance sweep for NEO BAY.

Captures every quality tier, time preset, camera mode and the intro flythrough,
records FPS / draw calls / triangles from window.__NEO_BAY_STATS__ (written by
StatsProbe) and reports any console error.

Prereqs: `npm run build && npm run preview` (port 4173) and Playwright + Edge.
Run: python scripts/verify.py
Screenshots land in shots/ (git-ignored).
"""

import json
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

sys.stdout.reconfigure(encoding="utf-8")
OUT = Path(__file__).resolve().parent.parent / "shots"
OUT.mkdir(exist_ok=True)
URL = "http://127.0.0.1:4173"

# 4 s sampling window measured in the page with rAF, plus renderer.info counters.
SAMPLE = """async (ms) => {
  let frames = 0;
  const t0 = performance.now();
  await new Promise((res) => {
    const step = () => {
      frames++;
      if (performance.now() - t0 < ms) requestAnimationFrame(step);
      else res();
    };
    requestAnimationFrame(step);
  });
  const dt = (performance.now() - t0) / 1000;
  return { fps: Math.round(frames / dt), ms: Math.round((dt * 1000) / frames), stats: window.__NEO_BAY_STATS__ };
}"""

with sync_playwright() as p:
    browser = p.chromium.launch(headless=False, channel="msedge", args=["--window-size=1920,1080"])
    page = browser.new_page(viewport={"width": 1920, "height": 1080}, device_scale_factor=1)
    page.set_default_timeout(180000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(f"CONSOLE {m.type}: {m.text[:200]}") if m.type == "error" else None)

    page.goto(URL, wait_until="domcontentloaded")
    page.wait_for_timeout(4000)
    page.screenshot(path=str(OUT / "verify-intro.png"))
    page.wait_for_timeout(9000)

    def sample(label: str) -> None:
        r = page.evaluate(SAMPLE, 4000)
        s = r["stats"]
        print(f"{label:14s} fps={r['fps']:3d} frame={r['ms']:3d}ms calls={s['calls']} tris={s['triangles']} q={s['quality']}")

    sample("AUTO")
    page.get_by_role("button", name="High", exact=True).click()
    page.wait_for_timeout(3000)
    sample("HIGH")

    for label in ["夜晚", "正午", "清晨", "黄昏"]:
        page.get_by_role("button", name=label).click()
        page.wait_for_timeout(2500)
        sample(f"HIGH {label}")
        page.screenshot(path=str(OUT / f"verify-{label}.png"))

    for label in ["Medium", "Low"]:
        page.get_by_role("button", name=label, exact=True).click()
        page.wait_for_timeout(2500)
        sample(label.upper())

    page.get_by_role("button", name="High", exact=True).click()
    for mode in ["巡游", "滨水", "漫游"]:
        page.get_by_role("button", name=mode).click()
        page.wait_for_timeout(5000)
        sample(f"mode {mode}")
        page.screenshot(path=str(OUT / f"verify-mode-{mode}.png"))

    print("console/page errors:", json.dumps(errors[:6], ensure_ascii=False))
    browser.close()
