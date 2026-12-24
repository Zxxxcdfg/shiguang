"""在启动食光后运行。需要 Playwright 和 Chrome，只使用临时浏览器数据。"""
from playwright.sync_api import sync_playwright, expect


def check(browser):
    context = browser.new_context(viewport={"width": 366, "height": 800}, has_touch=True)
    # 让页面加载真实的本地前端，测试不访问家庭数据库，也不发送任何模型请求。
    def respond(route):
        if route.request.url.endswith("/api/book") and route.request.method == "GET":
            route.fulfill(json={"version": 0, "dishes": {}, "favorites": [], "plans": [],
                                "history": [], "checked": [], "preference": ""})
        elif route.request.url.endswith("/api/status"):
            route.fulfill(json={"model": False, "voice": False, "providers": []})
        else:
            route.abort()

    context.route("**/api/**", respond)
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto("http://127.0.0.1:8000/")
    field = page.locator
    expect(field("#dayCard")).to_contain_text("0 餐")
    for width in (320, 366, 390, 430, 700, 701, 768, 1280):
        page.set_viewport_size({"width": width, "height": 800})
        expect(field("#nav button:visible")).to_have_count(5)
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"), width
    page.set_viewport_size({"width": 366, "height": 800})
    for section, selector in (("library", "#search"), ("plan", "#page h2")):
        field(".navMine").tap()
        field(f'.kitchenLinks [data-id="{section}"]').tap()
        expect(field(selector).first).to_be_visible()
    field("#nav [data-page=home]").tap()
    field(".dayLink").tap()
    for name, value in (("age", "25"), ("weight", "70"), ("height", "175")):
        field(f'[name="{name}"]').fill(value)
    field('[name="sex"]').select_option("m")
    field("#profileForm button.primary").tap()
    expect(field(".dayLink")).to_have_text("下一餐")

    for index in range(2):
        field(".navScan").tap()
        field('[data-action="manualScan"]').tap()
        expect(field("#log")).to_be_disabled()
        field("#scanRows select").select_option("1")
        field("#scanRows input").fill("200")
        expect(field("#energy")).to_contain_text("260 kcal")
        field('[data-frac="0.5"]').tap()
        expect(field("#energy")).to_contain_text("130 kcal")
        field("#portion").press("ArrowRight")
        expect(field("#portionText")).to_have_text("51%")
        expect(field("#portionGrams")).to_contain_text("102 g")
        expect(field(".fraction .active")).to_have_count(0)
        # 132.6 + 132.6 在合计后取整为 265，单独取整会误算成 266。
        total = "133 kcal" if index == 0 else "265 kcal"
        expect(field("#mealHint")).to_contain_text(total)
        field("#log").tap()
        expect(field("#diary")).to_contain_text(total)
        field("#nav [data-page=home]").tap()
        expect(field("#dayCard")).to_contain_text(total)
    page.reload()
    expect(field(".dayHead")).to_contain_text("2 餐")
    box = field(".dayValues").bounding_box()
    page.touchscreen.tap(box["x"] + box["width"]/2, box["y"] + box["height"]/2)
    expect(field("#diary")).to_be_visible()
    field("#diary summary").first.tap()
    field('#diary [data-action="unlog"]').first.tap()
    field("#nav [data-page=home]").tap()
    expect(field("#dayCard")).to_contain_text("133 kcal")
    assert not errors, errors
    context.close()


if __name__ == "__main__":
    with sync_playwright() as playwright:
        with playwright.chromium.launch(channel="chrome") as browser:
            check(browser)
    print("移动端导航、份量、摄入合计、持久化和撤销检查通过")
