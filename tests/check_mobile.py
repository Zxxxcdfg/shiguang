"""在启动食光后运行。需要 Playwright 和 Chrome，只使用临时浏览器数据。"""
from pathlib import Path

from playwright.sync_api import sync_playwright, expect


def check(browser):
    context = browser.new_context(viewport={"width": 366, "height": 800}, has_touch=True)
    # 让页面加载真实的本地前端，测试不访问家庭数据库，也不发送任何模型请求。
    def respond(route):
        if route.request.url.endswith("/api/book") and route.request.method == "GET":
            route.fulfill(json={"version": 0, "dishes": {}, "favorites": [], "plans": [],
                                "history": [], "checked": [], "preference": ""})
        elif route.request.url.endswith("/api/status"):
            route.fulfill(json={"model": False, "voice": False, "providers": [
                {"id": "test-photo", "provider": "测试", "vision": True, "video": False, "configured": True}]})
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
        expect(field("#nav button:visible")).to_have_count(5 if width <= 700 else 4)
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"), width
    page.set_viewport_size({"width": 366, "height": 800})
    field("#modelsBtn").tap()
    field("#route-vision").select_option("test-photo")
    field("#acceptCloud").check()
    field("#saveRoutes").tap()
    field("#prompt").fill("按顺序整理食材")
    field("#clip").set_input_files({"name": "meal.mp4", "mimeType": "video/mp4", "buffer": b"placeholder"})
    field("#send").tap()
    expect(field("#progress")).to_contain_text("仅支持单张照片")
    expect(field("#attached")).to_contain_text("meal.mp4")
    expect(field("#prompt")).to_have_value("按顺序整理食材")
    field("#progress button").tap()
    field('[data-action="localOnly"]').tap()
    field('[data-action="detach"]').tap()
    field("#prompt").fill("")
    field("#nav [data-page=library]").tap()
    expect(field("#search")).to_be_visible()
    field(".navMine").tap()
    field('.kitchenLinks [data-id="plan"]').tap()
    expect(field("#page h2").first).to_be_visible()
    field("#nav [data-page=home]").tap()
    field(".dayLink").tap()
    requests = []

    def coach(route):
        requests.append(route.request.post_data_json)
        route.fulfill(json={"pick": 0, "tip": "搭配一份清炒西兰花。"})

    page.route("**/api/coach", coach)
    photo = Path(__file__).resolve().parents[1] / "frontend/veggie.webp"
    scans = []

    def pantry(route):
        scans.append(route.request.url)
        if len(scans) == 1:
            route.fulfill(status=503, json={"detail": "食材识别暂停"})
        else:
            route.fulfill(json={"status": "needs_review", "items": ["米饭", "鸡蛋", "葱"],
                                "uncertain": ["香菇", "菠菜"]})

    page.route("**/api/v1/pantry", pantry)
    field("#pantry").fill("番茄")
    field("#pantryReader summary").tap()
    field("#scanInput").set_input_files(photo)
    expect(field("#pantryReview")).to_contain_text("食材识别暂停")
    field("#pantryReview button").tap()
    expect(field("#usePantry")).to_be_enabled()
    expect(field("#choices")).to_be_hidden()
    expect(field("#pantry")).to_have_value("番茄")
    expect(field('#pantryReview [aria-pressed=false]')).to_have_count(2)
    field("#pantryReader summary").tap()
    expect(field("#pantryReview")).to_be_empty()
    expect(field("#pantry")).to_have_value("番茄")
    field("#pantryReader summary").tap()
    field("#scanInput").set_input_files(photo)
    field("#pantryReview button").filter(has_text="葱").tap()
    field("#pantryReview button").filter(has_text="菠菜").tap()
    field("#usePantry").tap()
    expect(field("#pantry")).to_have_value("番茄、米饭、鸡蛋、菠菜")
    expect(field("#choices")).to_be_visible()
    expect(field("#dayCard")).to_contain_text("0 餐")
    assert len(scans) == 3
    field("#pantry").fill("鸡蛋 米饭")
    assert not requests
    field("#askCoach").tap()
    expect(field("#advice")).to_contain_text("西兰花")
    assert requests[0]["goal"] is None and requests[0]["candidates"][0]["matched"] == 2
    assert not {"diary", "work", "weight", "pantry", "profile"}.intersection(requests[0])
    field("#coachProfile").tap()
    for name, value in (("age", "25"), ("weight", "70"), ("height", "175")):
        field(f'[name="{name}"]').fill(value)
    field('[name="sex"]').select_option("m")
    field("#profileForm button.primary").tap()
    field("#leftMeals").select_option("3")
    field("#askCoach").tap()
    expect(field("#advice")).to_contain_text("西兰花")
    assert requests[-1]["goal"] == "维持" and requests[-1]["portion"] > 0
    field(".modalhead button").tap()
    expect(field(".dayLink")).to_have_text("下一餐")

    field("#prompt").fill("想吃鸡蛋")
    page.evaluate("""() => {
      window.requestsForMic=0;
      navigator.mediaDevices.getUserMedia=async()=>{
        requestsForMic++;
        throw new DOMException('denied','NotAllowedError');
      };
    }""")
    field('[data-action="mic"]').tap()
    expect(field("#toast")).to_contain_text("语音服务未就绪")
    page.evaluate("voiceReady=true")
    field('[data-action="mic"]').tap()
    assert page.evaluate("requestsForMic") == 0
    field(".voiceConsent .primary").tap()
    expect(field("#toast")).to_contain_text("未获得麦克风权限")
    expect(field("#prompt")).to_have_value("想吃鸡蛋")
    assert page.evaluate("requestsForMic===1 && !listening")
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
    field("#confirmDelete").tap()
    field("#nav [data-page=home]").tap()
    expect(field("#dayCard")).to_contain_text("133 kcal")
    # 固定识别结果，独立检查食材匹配和重复计入提示。
    scanned = {"title": "炒饭", "foods": [{"name": "熟白米饭", "grams": 200},
               {"name": "鸡肉丁", "grams": 40}, {"name": "青豆", "grams": 30},
               {"name": "鸡蛋", "grams": 50}, {"name": "葱花", "grams": 5}]}
    for item, food in zip(scanned["foods"], [1,112,None,34,113]):
        item.update(food=food, choices=[] if food is not None else [46,45])
    images = []

    def identify(route):
        images.append(route.request.post_data_buffer.split(b"image/jpeg")[1].split(b"\r\n--")[0])
        if len(images) < 3:
            route.fulfill(status=503, json={"detail": "服务暂停"})
        else:
            route.fulfill(json=scanned)

    page.route("**/api/v1/scan", identify)
    field('[data-action="quickSample"]').tap()
    field('[data-action="manualScan"]').tap()
    expect(field("#lens img")).to_be_visible()
    expect(field("#makeRecipe")).to_have_count(0)
    field(".modalhead button").tap()
    field('[data-action="quickSample"]').tap()
    field('[data-action="retryPhoto"]').tap()
    expect(field("#scanRows select")).to_have_count(5)
    assert len(images) == 3 and images[1] == images[2]
    assert field("#scanRows select").evaluate_all("els=>els.map(e=>e.value)") == ["1","112","","34","113"]
    expect(field("#log")).to_be_disabled()
    expect(field("#makeRecipe")).to_be_disabled()
    field('[data-action="reviewFood"]').tap()
    field(".foodChoices button").filter(has_text="豌豆").tap()
    expect(field("#energy")).to_contain_text("437 kcal")
    expect(field(".science").first).to_contain_text("中国居民膳食指南（2022）")
    requests = []

    def recipe(route):
        requests.append(route.request.post_data_json)
        if len(requests) == 1:
            route.fulfill(status=503, json={"detail": "稍后重试"})
            return
        route.fulfill(json={"nutrition": {"kcal": 231.5}, "dish": {
            "name": "家常炒饭", "servings": 2, "category": "主食", "minutes": 12, "note": "开饭了",
            "ingredients": [{"name": "米饭", "grams": 220}], "steps": ["炒匀", "盛出"]}})

    page.route("**/api/v1/meal", recipe)
    field("#scanRows input").first.fill("220")
    field('[data-frac="0.5"]').tap()
    field("#makeRecipe").tap()
    expect(field("#makeRecipe")).to_have_text("重试生成")
    expect(field("#scanRows input").first).to_have_value("220")
    field("#makeRecipe").tap()
    expect(field("#editor")).to_contain_text("232 kcal")
    assert requests[0] == requests[1]
    assert requests[0]["items"][0] == {"food": 1, "grams": 220}
    assert requests[0]["items"][2] == {"food": 46, "grams": 30}
    assert requests[0]["percent"] == 50 and requests[0]["recipe"] and "photo" not in requests[0]
    field('[data-action="backToMeal"]').tap()
    expect(field("#portion")).to_have_value("50")
    expect(field("#scanRows input").first).to_have_value("220")
    expect(field("#log")).to_be_enabled()
    field(".modalhead button").tap()
    scanned["foods"] = [{"name": "炒饭", "grams": 350, "food": 99}, {"name": "胡萝卜丁", "grams": 30, "food": 62}]
    field('[data-action="quickSample"]').tap()
    expect(field("#overlap")).to_be_visible()
    expect(field("#log")).to_be_disabled()
    field("#separate").check()
    expect(field("#log")).to_be_enabled()
    field("#scanRows input").last.fill("35")
    expect(field("#log")).to_be_disabled()
    field('[data-action="scanRemove"]').last.tap()
    expect(field("#overlap")).to_be_hidden()
    expect(field("#energy")).to_contain_text("609 kcal")
    field(".modalhead button").tap()
    scanned.update(title="卤味套餐", foods=[
        {"name": "禽腿", "grams": 100, "food": None, "choices": [169, 170, 90, 168]},
        {"name": "卤蛋", "grams": 50, "food": None, "choices": [32]},
        {"name": "卤菜", "grams": 40, "food": None, "choices": []}])
    field('[data-action="quickSample"]').tap()
    expect(field("#scanRows")).to_contain_text("去骨熟重")
    expect(field("#scanRows")).to_contain_text("请改选或移除")
    field("#scanRows .foodChoices button").filter(has_text="鸭肉（烤熟去皮）").tap()
    field("#scanRows .foodChoices button").filter(has_text="水煮蛋").tap()
    expect(field("#log")).to_be_disabled()
    field('[data-action="scanRemove"]').last.tap()
    expect(field("#energy")).to_contain_text("279 kcal")
    expect(field("#log")).to_be_enabled()
    field(".modalhead button").tap()
    assert page.evaluate("foods.length") == 171
    expect(field('[data-action="workflowApi"], [data-action="school"], #basket')).to_have_count(0)
    assert not errors, errors
    context.close()


if __name__ == "__main__":
    with sync_playwright() as playwright:
        with playwright.chromium.launch(channel="chrome") as browser:
            check(browser)
    print("移动端导航、记餐、工作流核对、重试和首页精简检查通过")
