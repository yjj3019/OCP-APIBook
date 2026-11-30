# SPDX-License-Identifier: MIT
"""홈 화면의 시나리오별 후보 API 패널을 한·영, 데스크톱·모바일에서 검사한다.

python tools/test-scenarios.py --channel chromium
"""
import argparse
import json
import subprocess
from contextlib import contextmanager
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parent.parent
BOOK = json.loads((ROOT / "skills/ocp-api-book/references/recommendations.json").read_text(encoding="utf-8"))


@contextmanager
def local_site():
    server = subprocess.Popen(["node", "serve.js", "0", "--host", "127.0.0.1", "--no-precompress"],
                              cwd=ROOT, stdout=subprocess.PIPE, encoding="utf-8", errors="replace")
    try:
        origin = server.stdout.readline().split()[0]
        assert origin.startswith("http://127.0.0.1:")
        yield origin
    finally:
        server.terminate()
        server.wait(timeout=10)
        server.stdout.close()


def check(browser, origin, lang, width):
    with browser.new_context(viewport={"width": width, "height": 900}, service_workers="block") as ctx:
        page = ctx.new_page()
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(f"{origin}/index.html?lang={lang}#5.0/home")
        panel = page.locator(".scenario-panel")
        expect(panel).to_be_visible()
        expect(panel.locator("details.scenario")).to_have_count(len(BOOK["sections"]))
        title = BOOK["sections"][0]["title_en" if lang == "en" else "title"]
        expect(panel.locator("details.scenario").first.locator("summary")).to_contain_text(title)
        if lang == "en":
            expect(panel.locator("h2")).to_have_text("What should I use? Candidate APIs by scenario")
        first = panel.locator("details.scenario").first
        first.locator("summary").click()
        link = first.locator("a.catalog-topic").first
        expect(link).to_be_visible()
        link.click()
        expect(page).to_have_url(f"{origin}/index.html?lang={lang}#5.0/api:route-route-openshift-io-v1")
        assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth"), "가로 넘침"
        # 모든 후보가 링크로 풀리는지: 접힌 패널을 전부 열어 개수를 센다.
        page.go_back()
        page.evaluate("document.querySelectorAll('.scenario').forEach(d => d.open = true)")
        expected = sum(len(s["candidates"]) for s in BOOK["sections"])
        assert page.locator(".scenario-panel a.catalog-topic").count() == expected, "링크로 풀리지 않는 후보가 있다"
        assert not errors, errors


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--channel")
    args = parser.parse_args()
    with local_site() as origin, sync_playwright() as p:
        browser = p.chromium.launch(channel=args.channel) if args.channel else p.chromium.launch()
        for lang in ("ko", "en"):
            for width in (1440, 390):
                check(browser, origin, lang, width)
        browser.close()
    print("scenario panel ok")
