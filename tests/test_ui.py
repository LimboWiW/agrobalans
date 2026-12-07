"""Сквозные тесты сайта в Chromium (Playwright).
Запуск: python -m http.server 8790 (в папке сайта) и python -m unittest tests.test_ui -v"""
import os, unittest
from playwright.sync_api import sync_playwright

URL = os.environ.get("SITE_URL", "http://localhost:8790/")
PAGES = ["index.html", "method.html", "calculator.html", "example.html", "sources.html"]


class SiteTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pw = sync_playwright().start()
        cls.browser = cls.pw.chromium.launch()

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.pw.stop()

    def open(self, path, width=1366):
        page = self.browser.new_page(viewport={"width": width, "height": 900}, accept_downloads=True)
        page.errors = []
        page.on("pageerror", lambda e: page.errors.append(str(e)))
        page.goto(URL + path)
        page.wait_for_load_state("networkidle")
        return page

    def test_all_pages_open_without_errors(self):
        for p in PAGES:
            page = self.open(p)
            self.assertTrue(page.locator("h1").count() >= 1, p)
            self.assertEqual(page.errors, [], p)
            self.assertEqual(page.locator(".topbar nav a").count(), 5, p)
            page.close()

    def test_demo_result(self):
        page = self.open("calculator.html")
        self.assertIn("−4,81", page.inner_text("#total"))
        self.assertEqual(page.inner_text("#emissions"), "7,29 т")
        self.assertEqual(page.inner_text("#removals"), "12,10 т")
        page.close()

    def test_recalculates_on_input(self):
        page = self.open("calculator.html")
        page.fill("input[name=fieldN]", "0")
        self.assertIn("−9,96", page.inner_text("#total"))
        page.close()

    def test_invalid_input_stops_calculation(self):
        page = self.open("calculator.html")
        page.fill("input[name=fieldN]", "-5")
        self.assertIn("Исправьте 1 поле", page.inner_text("#status"))
        self.assertEqual(page.inner_text("#err-fieldN"), "Допустимо от 0 до 400")
        self.assertTrue(page.locator("#download-csv").is_disabled())
        page.close()

    def test_empty_field_is_error(self):
        page = self.open("calculator.html")
        page.fill("input[name=fieldFuel]", "")
        self.assertEqual(page.inner_text("#err-fieldFuel"), "Заполните поле")
        page.close()

    def test_reset_demo(self):
        page = self.open("calculator.html")
        page.fill("input[name=fieldArea]", "50")
        page.click("#reset-demo")
        self.assertIn("−4,81", page.inner_text("#total"))
        page.close()

    def test_csv_export(self):
        page = self.open("calculator.html")
        with page.expect_download() as d:
            page.click("#download-csv")
        with open(d.value.path(), encoding="utf-8-sig") as f:
            text = f.read()
        self.assertTrue(text.startswith("Раздел;Показатель;Значение;Единица"))
        self.assertIn("Итого;Баланс;-4,81", text)
        page.close()

    def test_mobile_without_horizontal_scroll(self):
        for p in PAGES:
            page = self.open(p, width=390)
            self.assertLessEqual(page.evaluate("document.documentElement.scrollWidth"), 392, p)
            page.close()


if __name__ == "__main__":
    unittest.main(verbosity=2)
