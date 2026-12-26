"""用独立浏览器数据验证跨天保存，无需服务器、设备或模型。"""
import json
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright, expect


def check(browser):
    root = Path(__file__).resolve().parents[1] / "frontend"
    with browser.new_context(viewport={"width": 375, "height": 812}, has_touch=True) as ctx:
        def serve(route):
            url = urlsplit(route.request.url)
            file = root / (url.path[1:] or "index.html")
            if url.hostname == "appassets.androidplatform.net" and file.parent == root and file.is_file():
                route.fulfill(path=file)
            else:
                route.abort()

        ctx.route("**/*", serve)
        page = ctx.new_page()
        page.set_default_timeout(4000)
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        field = page.locator
        page.clock.set_fixed_time("2026-01-31T12:00:00")
        page.goto("https://appassets.androidplatform.net/")
        check_library(page)
        check_reference(page, root)
        check_tips(page)
        check_appearance(page, root)
        check_offline_photo(page, root)
        check_mixed_photo(page, root)
        check_measures(page)
        check_coach_week(page)
        page.reload()
        check_home(page)
        field(".dayLink").tap()
        expect(field("#askCoach")).to_have_count(0)
        field("#pantry").fill("西红柿，米饭")
        expect(field(".coachDish")).to_contain_text("烤时蔬鹰嘴豆饭")
        field("#pantry").fill("白米饭 鸡蛋 米饭")
        expect(field(".coachDish")).to_contain_text("金黄蔬菜蛋炒饭")
        field("#swapCoach").tap()
        assert "金黄蔬菜蛋炒饭" not in field(".coachDish").inner_text()
        field("#pantry").fill("青柠叶")
        expect(field("#choices")).to_contain_text("暂时没找到")
        field("#clearPantry").tap()
        field(".pantryChips button").first.tap()
        field("#coachProfile").tap()
        for name, value in (("age", "25"), ("weight", "70"), ("height", "175")):
            field(f'[name="{name}"]').fill(value)
        field('[name="sex"]').select_option("m")
        field("#profileForm button.primary").tap()
        expect(field("#pantry")).to_have_value("鸡蛋")
        expect(field("#coachBudget")).to_contain_text("kcal")
        field(".modalhead button").tap()

        def records():
            return page.evaluate("['diary','work'].map(key=>readLocal(key,[]))")

        def log_pair(grams, minutes):
            field(".navScan").tap()
            field("#scanRows select").select_option("1")
            field("#scanRows input").fill(str(grams))
            field('[data-frac="0.5"]').tap()
            field("#log").tap()
            field('[data-action="workout"]').first.tap()
            field("#minutesActive").fill(str(minutes))
            field("#workSave").tap()

        log_pair(200, 30)
        # 0.4.0 stored only the eaten amount and had no workout weight snapshot.
        page.evaluate("""() => {
          const meals = readLocal('diary', []), work = readLocal('work', []);
          delete meals[0].items[0].whole;
          delete work[0].weight;
          remember('diary', meals); remember('work', work);
        }""")
        first = records()
        assert first[0][0]["per"][0] == 130 and first[1][0]["mins"] == 30
        field('[data-action="profile"]').tap()
        field('[name="weight"]').fill("72")
        field("#profileForm button.primary").tap()
        page.clock.set_fixed_time("2026-02-01T12:00:00")
        page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
        expect(field("#journalDay")).to_have_value("2026-02-01")
        expect(field("#diary")).to_contain_text("饮食 · 0 餐")
        page.reload()
        log_pair(300, 15)
        page.reload()
        for entries in records():
            dates = sorted(row["day"] for row in entries)
            assert dates == ["2026-01-31", "2026-02-01"], dates
        expect(field("#dayCard")).to_contain_text("195 kcal")
        expect(field(".dayMacros")).to_contain_text("42.3 g")
        field(".navScan").tap()
        expect(field("#reference")).not_to_have_attribute("open", "")
        field("#foodSearch").focus()
        expect(field("#foodResults button")).to_have_count(1)
        expect(field("#foodResults button")).to_contain_text("300 g")
        page.set_viewport_size({"width": 360, "height": 440})
        page.wait_for_function("""() => document.querySelector('#foodResults button').getBoundingClientRect().bottom <=
            document.querySelector('.mealActions').getBoundingClientRect().top""")
        field("#foodResults button").tap()
        page.set_viewport_size({"width": 375, "height": 812})
        expect(field("#scanRows input")).to_have_value("300")
        expect(field("#energy")).to_contain_text("390 kcal")
        field('[data-action="scanRemove"]').tap()
        field("#foodSearch").fill("米饭 200克")
        field("#foodResults button").filter(has_text="熟白长粒米").first.tap()
        field('[data-frac="0.5"]').tap()
        expect(field(".mealActions")).to_contain_text("130 kcal")
        expect(field(".mealActions")).to_contain_text("2.7 g")
        field(".modalhead button").tap()
        assert len(records()[0]) == 2
        field('#nav [data-page="fitness"]').tap()
        field('[data-action="prevDay"]').tap()
        expect(field("#goals")).to_be_hidden()
        expect(field(".journalSummary")).to_contain_text("130 kcal")
        field("#diary summary").first.tap()
        field('[data-action="editMeal"]').tap()
        expect(field("#scanRows input")).to_have_value("200")
        expect(field("#portion")).to_have_value("50")
        expect(field("#mealHint")).to_contain_text("130 kcal")
        field("#scanRows select").select_option("0")
        expect(field("#scanRows b")).to_contain_text("鸡胸肉")
        field("#scanRows select").select_option("1")
        field("#scanRows input").fill("240")
        field("#mealTitle").fill("午餐")
        field("#log").tap()
        expect(field(".journalSummary")).to_contain_text("156 kcal")
        field("#diary summary").last.tap()
        field('[data-action="editWork"]').tap()
        field("#minutesActive").fill("45")
        field("#workSave").tap()
        assert records()[1][1]["mins"] == 45
        assert records()[0][1]["id"] == first[0][0]["id"]
        field("#journalDay").fill("2025-12-31")
        field('[data-action="addPastMeal"]').tap()
        expect(field("#mealDay")).to_have_value("2025-12-31")
        field("#scanRows select").select_option("1")
        field("#scanRows input").fill("100")
        field("#log").tap()
        field('[data-action="workout"]').tap()
        field("#workSave").tap()
        assert all(len(entries) == 3 for entries in records())
        for action in ("unlog", "removeWork"):
            field("#diary summary").first.tap()
            field(f'[data-action="{action}"]').tap()
            field("#confirmDelete").tap()
        field('[data-action="goToday"]').tap()
        expect(field(".journalSummary")).to_contain_text("195 kcal")
        expect(field("#diary")).to_contain_text("15 分钟")

        def export():
            with page.expect_download() as download:
                field("#exportJournal").tap()
            return json.loads(download.value.path().read_bytes())

        def load(data):
            field("#backupFile").set_input_files({
                "name": "test.json", "mimeType": "application/json", "buffer": json.dumps(data).encode()
            })

        field(".navMine").tap()
        field('[data-action="backup"]').tap()
        assert set(export()) == {"app", "version", "diary", "work"}
        field("#includeProfile").check()
        backup = export()
        assert [row["weight"] for row in backup["work"]] == [72, 70]
        load(backup)
        expect(field("#backupStatus")).to_contain_text("没有可新增")
        # Simulate an empty device in the disposable browser context.
        page.evaluate("localStorage.clear()")
        page.reload()
        field('#nav [data-page="fitness"]').tap()
        field(".navMine").tap()
        field('[data-action="backup"]').tap()
        load({**backup, "work": [{**backup["work"][0], "day": "2026-02-30"}]})
        expect(field("#backupStatus")).to_contain_text("未更改")
        backup["diary"][0]["per"][0] = 99999
        load(backup)
        expect(field("#backupStatus")).to_contain_text("2 餐、2 次运动")
        assert records() == [[], []]
        field("#restoreProfile").check()
        page.evaluate("""() => {
          const save = Storage.prototype.setItem;
          Storage.prototype.setItem = function(key, value) {
            if (key === localKey('work')) { Storage.prototype.setItem = save; throw Error('quota'); }
            save.call(this, key, value);
          };
        }""")
        field("#confirmRestore").tap()
        expect(field("#toast")).to_contain_text("已保留原记录")
        assert records() == [[], []]
        field("#confirmRestore").tap()
        page.reload()
        expect(field("#dayCard")).to_contain_text("195 kcal")
        expect(field(".dayTrack")).to_be_visible()
        original_macros = field("#dayCard .dayMacros").inner_text()
        field("#macroView").tap()
        expect(field("#macroView")).to_have_attribute("aria-pressed", "true")
        shares = field("#dayCard .dayMacros b").all_text_contents()
        assert abs(sum(map(float, shares)) - 100) < 0.2
        expect(field("#dayCard")).to_contain_text("195 kcal")
        field("#macroView").tap()
        assert field("#dayCard .dayMacros").inner_text() == original_macros
        assert page.evaluate("readLocal('profile',null).weight") == 72
        assert records()[0][1]["per"][0] == 156
        assert all(len(entries) == 2 for entries in records())
        field(".dayLink").tap()
        field("#pantry").fill("鸡蛋 米饭")
        expect(field(".coachReason")).to_contain_text("2 天记过米饭")
        dish = field(".coachDish h3").inner_text()
        assert dish in ("金黄蔬菜蛋炒饭", "扬州炒饭")
        field('#choices [data-open]').tap()
        expect(field("#title")).to_have_text(dish)
        field(".modalhead button").tap()
        assert all(len(entries) == 2 for entries in records())
        field('#nav [data-page="fitness"]').tap()
        field('[data-action="prevDay"]').tap()
        field("#diary summary").first.tap()
        expect(field(".journalRow").first).to_contain_text("蛋白质 3.2 g")
        original = records()
        field('[data-action="repeatMeal"]').tap()
        expect(field("#mealDay")).to_have_value("2026-02-01")
        expect(field("#scanRows input")).to_have_value("240")
        expect(field("#portion")).to_have_value("50")
        expect(field("#energy")).to_contain_text("156 kcal")
        field(".modalhead button").tap()
        assert records() == original
        field('[data-action="repeatMeal"]').tap()
        field('[data-frac="1"]').tap()
        field("#log").tap()
        meals, work = records()
        assert meals[1:] == original[0] and work == original[1]
        assert meals[0]["day"] == "2026-02-01" and meals[0]["per"][0] == 312
        assert len({meal["id"] for meal in meals}) == 3
        expect(field(".journalSummary")).to_contain_text("507 kcal")
        field("#diary summary").first.tap()
        field('[data-action="unlog"]').first.tap()
        field("#confirmDelete").tap()
        assert records() == original
        check_trends(page)
        field(".modalhead button").tap()
        # Migrate old keys, commit, abort a later write, then reopen the database.
        before = records()
        storage = root.parent / "android/storage.js"
        page.add_script_tag(path=storage)
        page.evaluate("DeviceJournal.ready")
        assert records() == before
        field(".navMine").tap()
        field('[data-action="appearance"]').tap()
        field("#swatches button").nth(2).tap()
        field("#wallTab").tap()
        field("#wallFile").set_input_files(root / "rice.webp")
        expect(field("#wallTools")).to_be_visible()
        field("#saveTheme").tap()
        expect(field("dialog")).not_to_be_visible()
        theme = page.evaluate("DeviceJournal.appearance")
        assert theme["color"] == page.evaluate("document.documentElement.style.getPropertyValue('--seed')")
        assert records() == before
        page.evaluate("savePersonal({work:[]})")
        assert page.evaluate("!localStorage.getItem(localKey('diary'))")
        page.evaluate("() => {IDBObjectStore.prototype.put=function(){this.transaction.abort()}}")
        assert page.evaluate("savePersonal({diary:[]}).then(()=>false,()=>true)")
        page.reload()
        page.add_script_tag(path=storage)
        page.evaluate("DeviceJournal.ready")
        page.evaluate("appearance.restore()")
        expect(field("body > .wallImage")).to_be_visible()
        assert page.evaluate("document.documentElement.style.getPropertyValue('--seed')") == theme["color"]
        assert records() == [before[0], []]
        check_assistant(page, root)
        assert not errors, errors


def check_appearance(page, root):
    field = page.locator

    def open_panel():
        field(".navMine").tap()
        field('[data-action="appearance"]').tap()

    def color():
        return page.evaluate("document.documentElement.style.getPropertyValue('--seed')")

    original = color()
    open_panel()
    field("#swatches button").nth(1).tap()
    assert color() != original
    field("#glass").press("Home")
    expect(field("#glassValue")).to_have_text("实色")
    expect(field(".bar nav")).to_have_css("backdrop-filter", "none")
    field("#swatches button").last.tap()
    field("#tonePad").tap(position={"x": 60, "y": 35})
    before = color()
    field("#tonePad").press("ArrowRight")
    assert color() != before
    field("#hue").press("Home")
    custom = color()
    assert custom not in (before, original)
    field("#saveTheme").tap()
    page.reload()
    assert color() == custom
    expect(field(".bar nav")).to_have_css("backdrop-filter", "none")
    open_panel()
    expect(field("#customTone")).to_be_visible()
    field("#resetTheme").tap()
    assert color() == original
    page.keyboard.press("Escape")
    expect(field("html")).to_have_css("--seed", custom)
    open_panel()
    field("#resetTheme").tap()
    field("#saveTheme").tap()
    page.reload()
    assert color() == original
    page.evaluate("localStorage.setItem('sg-appearance', 'invalid')")
    page.reload()
    assert color() == original
    # 旧版本的自选色保持原样，调辅色不改主色。
    page.evaluate("""localStorage.setItem('sg-appearance',JSON.stringify({color:'#2055ab',glass:33}))""")
    page.reload()
    open_panel()
    assert color() == "#2055ab"
    expect(field("#glass")).to_have_value("33")
    field(".toneRoles [value=accent]").tap()
    field("#hue").press("Home")
    assert color() == "#2055ab"
    expect(field("#colorCode")).not_to_have_text("#2055AB")
    field("#wallTab").tap()
    field("#wallFile").set_input_files(root / "veggie.webp")
    expect(field("#wallTools")).to_be_visible()
    field("#visibility").press("End")
    field("#saveTheme").tap()
    page.reload()
    expect(field("body > .wallImage")).to_be_visible()
    open_panel()
    field("#wallTab").tap()
    expect(field("#visibility")).to_have_value("100")
    field("#wallFile").set_input_files({"name": "broken.png", "mimeType": "image/png", "buffer": b"broken"})
    expect(field("#wallNote")).to_contain_text("无法读取")
    field("#sampleWall").tap()
    expect(field("#customTone")).to_be_visible()
    assert color() != "#2055ab"
    field("#wallTab").tap()
    field("#removeWall").tap()
    expect(field("body > .wallImage")).to_have_count(0)
    page.keyboard.press("Escape")
    expect(field("body > .wallImage")).to_be_visible()
    open_panel()
    field("#resetTheme").tap()
    field("#saveTheme").tap()
    page.reload()
    expect(field(".wallImage")).to_have_count(0)
    page.evaluate("localStorage.removeItem('sg-appearance')")


def check_library(page):
    field = page.locator
    field('#nav [data-page="fitness"]').tap()
    expect(field("#diary")).to_be_visible()
    expect(field("#calculator, #rows")).to_have_count(0)
    field('#nav [data-page="library"]').tap()
    assert page.evaluate("""() => Object.values(menu).every(d => {
      const result=estimate(d);
      return result.ready && !result.missing.length && result.per.every(Number.isFinite) &&
        result.per[0]>0 && d.steps.length>=3 && d.ingredients.every(i=>i.grams>0);
    })""")
    assert page.evaluate("Object.keys(menu).length") >= 56
    for area in "鲁川粤苏闽浙湘徽":
        field("#search").fill(area + "菜")
        assert field("#list .card").count() >= 4
    field("#search").fill("鸡丁")
    field("#region").select_option(label="川菜 · 四川")
    expect(field("#list .card")).to_have_count(1)
    field("#list .cardMain").tap()
    expect(field("#title")).to_have_text("宫保鸡丁")
    field('[data-action="analyze"]').tap()
    field("#servings").fill("4")
    field('[data-action="logAdjusted"]').tap()
    expect(field("#scanRows input").first).to_have_value("65")
    expect(field("#mealTotal")).to_contain_text("177 kcal")
    field(".modalhead button").tap()
    expect(field("#region")).to_have_value("川菜 · 四川")
    assert page.evaluate("menu.chuangong.servings===2 && !readLocal('diary',[]).length")
    field('#nav [data-page="home"]').tap()


def check_reference(page, root):
    field = page.locator
    field(".navScan").tap()
    field("#foodSearch").fill("米饭 200克")
    field("#foodResults button").filter(has_text="熟白长粒米").first.tap()
    field('[data-frac="0.5"]').tap()
    expect(field("#energy")).to_contain_text("130 kcal")
    field("#scanRows input").focus()
    page.set_viewport_size({"width": 360, "height": 440})
    page.wait_for_function("""() => document.activeElement.getBoundingClientRect().bottom <=
        document.querySelector('.mealActions').getBoundingClientRect().top""")
    page.set_viewport_size({"width": 375, "height": 812})
    field("#reference summary").tap()
    with page.expect_file_chooser() as chooser:
        field("#refAlbum").tap()
    chooser.value.set_files(root / "veggie.webp")
    expect(field("#lens img")).to_be_visible()
    expect(field("#makeRecipe")).to_have_count(0)
    expect(field("#scanRows input")).to_have_value("200")
    expect(field("#energy")).to_contain_text("130 kcal")
    field("#clearRef").tap()
    expect(field("#lens img")).to_have_count(0)
    with page.expect_file_chooser() as chooser:
        field("#refAlbum").tap()
    chooser.value.set_files(root / "veggie.webp")
    expect(field("#lens img")).to_be_visible()
    field(".modalhead button").tap()
    assert page.evaluate("!scanPreview && !scanPhoto && !scanStream && !readLocal('diary',[]).length")


def check_offline_photo(page, root):
    """模拟原生回调，检查过期结果、整盘克数和取消，不评测模型准确率。"""
    page.add_script_tag(path=root.parent / "android/vision.js")
    page.add_script_tag(path=root.parent / "android/speech.js")
    page.evaluate("""() => {
      window.requests=[];
      window.prompt=(name,data)=>{
        if(name==='shiguang:online'){
          window.photoPrompts=(window.photoPrompts||0)+1;
          setTimeout(()=>FoodVision.onlineResult(data.split(':')[0],null,''),0);
          return 'ok';
        }
        if(name!=='shiguang:classify')return null;
        requests.push(data.split(':')[0]);
        return 'ok';
      };
    }""")
    field = page.locator
    field("#scan").tap()
    for index in (1, 2):
        with page.expect_file_chooser() as chooser:
            field("#refAlbum").tap()
        chooser.value.set_files(root / "rice.webp")
        page.wait_for_function("n=>requests.length===n", arg=index)
    page.evaluate("FoodVision.receive(requests[0],'banana')")
    expect(field("#visionResult button")).to_have_count(0)
    field("#photoTarget").tap(position={"x": 35, "y": 50})
    expect(field("#foodFrame")).to_be_visible()
    page.evaluate("FoodVision.receive(requests[1],'banana')")
    expect(field("#visionResult > button")).to_have_count(0)
    field("#resetFocus").tap()
    expect(field("#foodFrame")).to_be_hidden()
    assert page.evaluate("photoPrompts") == 2  # A new image asks once. A focus change never asks again.
    page.evaluate("FoodVision.receive(requests[3],'Fried rice')")
    expect(field("#visionResult")).to_contain_text("174 kcal")
    expect(field(".foodMacros")).to_contain_text("碳水")
    expect(field(".foodMacros")).to_contain_text("脂肪")
    expect(field("#visionResult .weightChoices button")).to_have_count(4)
    expect(field("#scanRows select")).to_have_value("")
    field("#visionResult > button").tap()
    expect(field("#scanRows input")).to_have_value("")
    expect(field("#log")).to_be_disabled()
    page.evaluate("MealSpeech.suggest('两百克')")
    expect(field("#scanRows input")).to_have_value("")
    field("#mealHeard button").tap()
    expect(field("#scanRows input")).to_have_value("200")
    field("#scanRows input").fill("")
    field(".weightChoices button").last.tap()
    expect(field("#scanRows input")).to_have_value("200")
    field('[data-frac="0.5"]').tap()
    expect(field("#mealTotal")).to_contain_text("174 kcal")
    field('#reference summary').tap()
    field("#photoTarget").press("ArrowRight")
    page.evaluate("FoodVision.receive(requests[4],'banana')")
    field("#visionResult .weightChoices button").nth(1).tap()
    expect(field("#scanRows input").last).to_have_value("118")
    field("#scanRows input").last.fill("100")
    expect(field("#log")).to_be_disabled()
    field("#separate").check()
    field('[data-frac="1"]').tap()
    expect(field("#mealTotal")).to_contain_text("437 kcal")
    expect(field("#mealMacros")).to_contain_text("88.4")
    field('#reference summary').tap()
    field("#photoTarget").press("ArrowLeft")
    page.evaluate("FoodVision.receive(requests[5],'Mapo doufu')")
    expect(field("#visionResult .foodCandidate")).to_have_count(4)
    expect(field("#visionResult .weightChoices")).to_have_count(0)
    part = field("#visionResult .foodCandidate").first
    part.tap()
    expect(part).to_have_attribute("aria-pressed", "true")
    part.tap()
    expect(field("#visionResult .primary")).to_be_hidden()
    expect(field("#scanRows input")).to_have_count(2)
    field('#reference summary').tap()
    page.evaluate("MealSpeech.suggest('改成一百五十克')")
    expect(field(".confirmGrams")).to_have_count(0)
    page.evaluate("MealSpeech.suggest('香蕉改成一百五十克')")
    field(".confirmGrams").tap()
    expect(field("#scanRows input").first).to_have_value("200")
    expect(field("#scanRows input").last).to_have_value("150")
    expect(field("#separate")).not_to_be_checked()
    expect(field("#log")).to_be_disabled()
    field(".modalhead button").tap()
    field(".navScan").tap()
    field("#reference summary").tap()
    field("#refInput").set_input_files(root / "rice.webp")
    page.wait_for_function("requests.length===7")
    target = field("#photoTarget").bounding_box()
    page.mouse.move(target["x"] + 20, target["y"] + 20)
    page.mouse.down()
    page.mouse.move(target["x"] + 100, target["y"] + 60, steps=4)
    assert page.evaluate("requests.length") == 7
    page.mouse.up()
    assert page.evaluate("requests.length") == 8
    page.evaluate("FoodVision.receive(requests[7],'broccoli|banana')")
    options = field("#visionResult .foodCandidate")
    expect(options).to_have_count(3)
    options.nth(1).tap()
    options.first.tap()
    expect(options.nth(1)).to_have_attribute("aria-pressed", "false")
    options.last.tap()
    review = field("#visionResult .primary")
    expect(review).to_have_text("填写份量 · 2 项")
    assert review.evaluate("el => getComputedStyle(el).color !== getComputedStyle(el).backgroundColor")
    review.tap()
    expect(field("#scanRows input")).to_have_count(2)
    expect(field("#scanRows select").first).to_have_value("61")
    expect(field("#scanRows select").last).to_have_value("17")
    expect(field("#log")).to_be_disabled()
    field(".modalhead button").tap()
    field(".navScan").tap()
    page.evaluate("MealSpeech.suggest('我吃了两百克米饭')")
    expect(field("#foodSearch")).to_have_value("米饭200克")
    expect(field("#log")).to_be_disabled()
    field("#foodResults button").first.tap()
    expect(field("#mealTotal")).to_contain_text("260 kcal")
    expect(field("#mealMacros")).to_contain_text("56.4")
    page.evaluate("MealSpeech.suggest('米饭改成一百五十克')")
    expect(field("#scanRows input")).to_have_value("200")
    field(".confirmGrams").tap()
    expect(field("#mealTotal")).to_contain_text("195 kcal")
    expect(field("#mealMacros")).to_contain_text("42.3")
    page.evaluate("MealSpeech.suggest('米饭一百五克')")
    expect(field("#foodSearch")).to_have_value("米饭一百五克")
    page.evaluate("addFood(1,100);MealSpeech.suggest('米饭改成二百克')")
    expect(field(".confirmGrams")).to_have_count(0)
    expect(field("#mealMacros")).to_be_hidden()
    expect(field("#log")).to_be_disabled()
    assert page.evaluate("command('小食，请帮我翻到下一步吧')==='next' && !command('不要下一步')")
    field(".modalhead button").tap()
    assert page.evaluate("!scanPreview && !readLocal('diary',[]).length")


def check_mixed_photo(page, root):
    """只模拟本机标签。食物与重量都要由用户选择。"""
    field = page.locator
    def load_photo(label):
        field("#scan").tap()
        count = page.evaluate("requests.length")
        field("#refInput").set_input_files(root / "veggie.webp")
        page.wait_for_function("n => requests.length > n", arg=count)
        page.evaluate("label => FoodVision.receive(requests.at(-1), label)", label)

    load_photo("Bento|grain|meat|broccoli")
    expect(field("#visionResult")).to_contain_text("可能有谷物、肉类、西兰花")
    expect(field(".mealGrid")).to_contain_text("猪里脊")
    expect(field(".mealGrid")).not_to_contain_text("米粉")
    options = field(".mealGrid button")
    expect(field(".mealGrid .detected")).to_contain_text("西兰花")
    expect(field(".mealGrid [aria-pressed=true]")).to_have_count(0)
    rice = options.filter(has_text="米饭")
    duck = options.filter(has_text="鸭肉")
    weights = field(".quickPortion .weightChoices button")
    review = field("#visionResult .primary")
    rice.tap()
    rice.tap()
    expect(review).to_be_hidden()
    rice.tap()
    weights.last.tap()
    duck.tap()
    expect(duck).to_contain_text("带皮")
    field(".quickPortion .between button").tap()
    weights.nth(1).tap()
    expect(duck).to_contain_text("去皮")
    options.filter(has_text="卤蛋").tap()
    expect(field(".quickPortion")).to_contain_text("水煮蛋")
    weights.nth(1).tap()
    expect(field(".chosenFacts")).to_contain_text("539 kcal · 蛋白质 35.1 g")
    expect(field("#scanRows select")).to_have_value("")
    expect(field("#log")).to_be_disabled()
    review.tap()
    assert field("#scanRows select").evaluate_all("els=>els.map(e=>e.value)") == ["1","168","32"]
    expect(field("#mealTotal")).to_contain_text("539 kcal")
    field('[data-frac="0.5"]').tap()
    expect(field("#mealTotal")).to_contain_text("269 kcal")
    expect(field("#portionGrams")).to_contain_text("175 g")
    field("#reference summary").tap()
    rice.tap()
    weights.first.tap()
    review.tap()
    expect(field("#overlap")).to_be_visible()
    expect(field("#log")).to_be_disabled()
    field(".modalhead button").tap()

    load_photo("Bento|noodles|seafood|veg")
    expect(field("#visionResult")).to_contain_text("可能有面食、水产、蔬菜")
    expect(options.first).to_contain_text("蛋面")
    options.filter(has_text="虾仁").tap()
    weights.nth(1).tap()
    review.tap()
    expect(field("#scanRows select")).to_have_value("41")
    field(".modalhead button").tap()

    load_photo("")
    expect(field("#visionResult")).to_contain_text("没认准")
    options.filter(has_text="鸡腿").tap()
    review.tap()
    expect(field("#scanRows select")).to_have_value("169")
    expect(field("#log")).to_be_disabled()
    field("#foodSearch").fill("鸭腿100克")
    expect(field("#foodResults button").first).to_contain_text("337 kcal")
    field("#foodSearch").fill("西蓝花")
    expect(field("#foodResults")).to_contain_text("西兰花（熟）")
    field("#foodSearch").fill("一个卤蛋")
    expect(field("#foodResults")).to_contain_text("卤汁另计")
    expect(field("#foodResults button")).to_contain_text("50 g")
    field(".modalhead button").tap()
    assert page.evaluate("!scanPreview && !readLocal('diary',[]).length")

    load_photo("Bento|meat|veg")
    expect(field("#refAlbum")).to_have_text("重选")
    field(".correctFood").tap()
    expect(field("#foodSearch")).to_be_in_viewport()
    expect(field("#foodSearch")).not_to_be_focused()
    expect(field("#photoTarget")).to_be_visible()
    field("#foodSearch").tap()
    expect(field("#foodSearch")).to_be_focused()
    page.evaluate("""() => {
      const local = window.prompt;
      window.prompt=(name,data)=>{
        if(name!=='shiguang:online')return local(name,data);
        if(!/^\\d+:\\/9j\\//.test(data))throw Error('expected a JPEG');
        window.onlineId=data.split(':')[0];
        return 'ok';
      };
    }""")
    field("#onlineScan").tap()
    expect(field("#onlineScan")).to_be_disabled()
    page.evaluate("FoodVision.onlineResult(onlineId,null,'请检查网络')")
    expect(field("#onlineResult")).to_contain_text("请检查网络")
    expect(field("#visionResult")).to_contain_text("肉类")
    field("#onlineScan").tap()
    page.evaluate("""FoodVision.onlineResult(onlineId,{foods:[
        {name:'鸡肉',detail:'疑似鸡丁',grams:100},{name:'黄瓜条'}
    ]},'')""")
    expect(field(".photoItem").first).to_contain_text("食材待核对")
    expect(field(".photoSummary")).not_to_contain_text("kcal")
    expect(field(".photoItem").last).to_contain_text("kcal / 100 g")
    field("#onlineScan").tap()
    previous = page.evaluate("onlineId")
    with page.expect_file_chooser() as chooser:
        field("#refAlbum").tap()
    chooser.value.set_files(root / "rice.webp")
    page.wait_for_function("previous=>onlineId!==previous", arg=previous)
    page.evaluate("id=>FoodVision.onlineResult(id,{foods:[{name:'旧图'}]},'')", previous)
    expect(field("#onlineResult")).not_to_contain_text("旧图")
    expect(field("#onlineScan")).to_be_disabled()
    page.evaluate("FoodVision.receive(requests.at(-1),'Fried rice')")
    page.evaluate("""FoodVision.onlineResult(onlineId,{title:'禽腿饭',tip:'<img src=x>',check:'去骨称重',foods:[
        {name:'白米饭',grams:200,detail:'碗底'},{name:'禽腿',grams:100},{name:'待确认配菜'}
    ]},'')""")
    field("#onlineResult summary").tap()
    expect(field("#onlineResult img")).to_have_count(0)
    for hint in ("禽腿饭", "碗底", "去骨称重", "仅 1 项小计约 260 kcal", "蛋白质 5.4 g", "碳水 56.4 g", "脂肪 0.6 g"):
        expect(field("#onlineResult")).to_contain_text(hint)
    expect(field("#onlineResult")).to_contain_text("份量待填")
    expect(field("#scanRows select")).to_have_value("")
    field("#onlineResult .primary").tap()
    expect(field("#log")).to_be_disabled()
    expect(field(".foodLine").last).to_contain_text("待确认配菜")
    field(".foodLine").last.locator(".circle").tap()
    expect(field("#scanRows select").first).to_have_value("1")
    field(".foodLine").last.locator(".foodChoices button").first.tap()
    expect(field("#mealTotal")).to_contain_text("480 kcal")
    field(".modalhead button").tap()
    assert page.evaluate("!scanPreview && !readLocal('diary',[]).length")


def check_measures(page):
    field = page.locator
    field(".navScan").tap()
    field("#foodSearch").fill("米饭２００ｇ")
    expect(field("#foodResults button").first).to_contain_text("整盘 260 kcal · 蛋白质 5.4 g")
    expect(field("#log")).to_be_disabled()
    field("#foodSearch").fill("不存在的食物")
    field("#foodResults button").tap()
    expect(field("#foodSearch")).to_have_value("")
    page.evaluate("MealSpeech.suggest('半碗米饭')")
    expect(field("#foodResults button").first).to_contain_text("每 100 g · 130 kcal")
    expect(field("#foodResults button")).to_have_count(2)
    expect(field("#foodResults")).to_contain_text("请填克数")
    field("#foodResults button").first.tap()
    expect(field("#scanRows input")).to_have_value("")
    expect(field("#log")).to_be_disabled()
    field(".modalhead button").tap()

    field(".navScan").tap()
    field("#foodSearch").fill("麻婆豆腐200克")
    expect(field("#foodResults")).to_contain_text("嫩豆腐")
    field("#foodResults button").first.tap()
    expect(field("#scanRows input")).to_have_value("")
    field(".modalhead button").tap()

    field(".navScan").tap()
    page.evaluate("MealSpeech.suggest('早餐吃了两个水煮蛋')")
    expect(field("#foodResults button")).to_contain_text("100 g")
    expect(field("#foodResults button")).to_contain_text("155 kcal · 蛋白质 12.6 g")
    expect(field("#log")).to_be_disabled()
    field("#foodResults button").tap()
    expect(field("#mealTotal")).to_contain_text("155 kcal")
    expect(field("#mealProjection")).to_be_hidden()
    field("#foodSearch").fill("一根香蕉")
    expect(field("#foodResults button")).to_contain_text("118 g")
    field("#foodResults button").tap()
    expect(field("#mealTotal")).to_contain_text("260 kcal")
    field(".modalhead button").tap()

    page.evaluate("remember('profile',{age:25,weight:70,height:175,sex:'m',factor:1.2,aim:0})")
    field(".navScan").tap()
    page.evaluate("MealSpeech.suggest('西红柿炒鸡蛋')")
    field("#foodResults button").first.tap()
    field("#foodResults button").tap()
    field(".weightChoices").first.locator("button").nth(2).tap()
    expect(field("#mealProjection")).to_be_hidden()
    field(".weightChoices").last.locator("button").nth(1).tap()
    expect(field("#mealProjection")).to_contain_text("204 kcal")
    expect(field("#mealProjection")).to_contain_text("1948–2069")
    field('[data-frac="0.5"]').tap()
    expect(field("#mealProjection")).to_contain_text("102 kcal")
    field("#mealDay").fill("2026-01-30")
    expect(field("#mealProjection")).to_be_hidden()
    field(".modalhead button").tap()
    assert page.evaluate("!readLocal('diary',[]).length")
    page.evaluate("localStorage.removeItem(localKey('profile'))")


def check_coach_week(page):
    field = page.locator
    field(".dayLink").tap()
    expect(field("#habitSummary")).to_have_count(0)
    field(".modalhead button").tap()
    page.evaluate("""() => {
      const diary = [];
      for (const [days, ids] of [[-7,[17]],[-6,[1,5,61]],[-3,[1,32,0]],[-2,[1,34,2]],[-2,[1,3,5]],[0,[1,32,4]]]) {
        const items = ids.map((food,i)=>({food,grams:[150,50,100][i]}));
        const {per} = estimate({ingredients:items,servings:1});
        diary.push({day:shiftDay(today(),days),title:'测试餐',items,per,percent:100,id:newId()});
      }
      remember('diary',diary);
      remember('profile',{age:25,sex:'m',height:175,weight:70,aim:0,factor:1.2});
    }""")
    field(".dayLink").tap()
    expect(field("#habitSummary")).to_contain_text("已记 4 天")
    expect(field("#habitSummary")).to_contain_text("米饭 4 天 · 鸡蛋 4 天")
    assert page.evaluate("!recentFoods().byFood.has('橄榄油') && !recentFoods().byFood.has('香蕉')")
    field("#habitSummary").tap()
    expect(field("#habitWeek .hit")).to_have_count(10)
    field("#habitSummary").tap()
    field("#pantry").fill("米饭 西兰花")
    expect(field(".coachDish")).to_contain_text("香草鸡胸能量餐")
    field("#varyCoach").tap()
    expect(field("#pantry")).to_have_value("米饭 西兰花")
    expect(field(".coachDish")).to_contain_text("烤时蔬鹰嘴豆饭")
    expect(field(".coachReason")).to_contain_text("鹰嘴豆")
    expect(field(".coachAfter")).to_contain_text("682 kcal")
    field('#choices [data-action="logDish"]').tap()
    expect(field("#mealTotal")).to_contain_text("391 kcal")
    expect(field("#scanRows input").first).to_have_value("130")
    field(".modalhead button").tap()
    assert page.evaluate("readLocal('diary',[]).length") == 6
    page.evaluate("""() => {
      remember('diary',readLocal('diary',[]).filter(row=>row.day!==today()));
      remember('profile',{...readLocal('profile'),special:true});
    }""")
    field(".dayLink").tap()
    expect(field("#habitSummary")).to_contain_text("已记 3 天")
    expect(field(".coachAfter")).to_have_count(0)
    field(".modalhead button").tap()
    page.evaluate("['profile','diary'].forEach(key=>localStorage.removeItem(localKey(key)))")


def check_tips(page):
    field = page.locator
    cycle = page.evaluate("""() => Array.from({length:tableTips.length+1},(_,i)=>{
        if(i)dailyTip();
        const button=document.querySelector('.tipNext');
        const card=document.getElementById('tip');
        if(button.getBoundingClientRect().right>card.getBoundingClientRect().right ||
           card.scrollWidth>card.clientWidth)throw Error('知识卡片溢出');
        return currentTip.text;
    })""")
    assert len(set(cycle[:-1])) == len(cycle)-1 and cycle[-1] != cycle[-2]
    field(".tipRead").tap()
    field(".tipTopics button").last.tap()
    expect(field(".tipCard a")).to_contain_text("中国居民膳食指南")
    line = field(".tipCard p").first.inner_text()
    field("#tipLike").tap()
    page.reload()
    field(".tipRead").tap()
    expect(field(".tipTopics button").last).to_have_attribute("aria-pressed", "true")
    expect(field("#tipFavorites")).to_contain_text(line)
    field("#tipHide").tap()
    assert page.evaluate("tipPrefs.hidden.length===1 && !tipPrefs.hidden.includes(currentTip.id)")
    field("#tipReset").tap()
    expect(field("#tipReset")).to_have_count(0)
    field(".modalhead button").tap()


def check_home(page):
    field = page.locator
    expect(field('#basket, [data-page="orders"], [data-action="school"], [data-action="workflowApi"]')).to_have_count(0)
    expect(field(".dayMacros")).to_contain_text("碳水")
    expect(field(".dayMacros")).to_contain_text("脂肪")
    expect(field(".dayValues")).to_contain_text("— kcal")
    expect(field("#macroView")).to_be_hidden()
    field("#scan").tap()
    expect(field("#refCamera")).to_be_visible()
    expect(field("#refAlbum")).to_be_visible()
    assert page.evaluate("!scanStream && !scanPhoto")
    field(".modalhead button").tap()
    previous = page.evaluate("featured")
    field(".spinDish").tap()
    assert page.evaluate("featured") != previous
    expect(field("#feature")).to_contain_text(page.evaluate("menu[featured].name"))
    field("#how").tap()
    expect(field("#title")).to_have_text(page.evaluate("menu[featured].name"))
    field(".modalhead button").tap()
    field(".navMine").tap()
    expect(field(".kitchenLinks a")).to_have_count(0)
    field(".modalhead button").tap()
    page.evaluate("window.shiguangLink='https://wxaurl.cn/example'")
    field(".navMine").tap()
    expect(field(".kitchenLinks a")).to_have_attribute("href", "https://wxaurl.cn/example")
    field(".modalhead button").tap()


def check_assistant(page, root):
    """Use a local bridge stub. A model response must never act as an editor command."""
    page.reload()
    field = page.locator
    expect(field("#scan")).to_be_visible()
    page.add_style_tag(path=root.parent / "android/assistant.css")
    page.add_script_tag(path=root.parent / "android/assistant.js")
    page.evaluate("""() => {
      LittleShi.setup();
      window.calls=[];
      window.prompt=(name,data)=>{calls.push([name,data]);return 'ok'};
    }""")
    before = page.evaluate("Object.keys(book.dishes).length")
    # The Android tap effect must not re-anchor the preview to the narrower text button.
    image = field(".heroDish img")
    page.wait_for_timeout(460)
    before_press = image.bounding_box()
    field(".heroDish strong").hover()
    page.mouse.down()
    page.wait_for_timeout(230)
    assert image.bounding_box() == before_press
    page.mouse.move(1, 1)
    page.mouse.up()
    field("#aiEntry").tap()
    field("#aiSettings").tap()
    assert page.evaluate("calls.at(-1)") == ["shiguang:aiSettings", ""]
    field(".aiPrompts button").first.tap()
    field("#aiSend").tap()
    page.evaluate("LittleShi.onlineResult('1',null,'额度受限')")
    expect(field("#aiState")).to_contain_text("额度受限")
    assert "番茄炒蛋" in field("#aiInput").input_value()
    field("#aiSend").tap()
    dish = {"name":"蒸蛋", "minutes":12, "servings":2, "category":"家常菜",
            "ingredients":[{"name":"鸡蛋", "grams":100}], "steps":["打散。\n蒸熟。"]}
    page.evaluate("data=>LittleShi.onlineResult('2',data,'')",
                  {"answer":"<img src=x>两种做法", "recipes":[dish,{**dish,"name":"炒蛋"},{}]})
    expect(field(".aiAnswer img")).to_have_count(0)
    expect(field(".aiDish")).to_have_count(2)
    field(".aiAnswer .readVoice").tap()
    assert page.evaluate("calls.at(-1)[0]") == "shiguang:read"
    field(".aiAnswer .readVoice").tap()
    assert page.evaluate("calls.at(-1)[1]") == ""
    field(".aiDish summary").first.tap()
    expect(field(".aiDish").first.locator("li")).to_have_count(2)
    field(".aiDish .primary").first.tap()
    expect(field("#dishName")).to_have_value("蒸蛋")
    assert page.evaluate("Object.keys(book.dishes).length") == before
    field("#save").tap()
    expect(field("#aiDishTools")).to_be_visible()
    assert page.evaluate("Object.keys(book.dishes).length") == before+1
    field(".askDish").tap()
    expect(field("#aiCarry")).not_to_be_checked()
    field("#aiInput").fill("运动后吃什么")
    field("#aiSend").tap()
    assert page.evaluate("calls.at(-1)[1].split(':')[1]") == "运动后吃什么"
    page.evaluate("LittleShi.onlineResult('4',{answer:'可以搭配主食。'},'')")
    field("#aiReset").tap()
    expect(field(".aiTurn")).to_have_count(0)
    field("#aiInput").fill("突然胸痛伴呼吸困难")
    field("#aiSend").tap()
    expect(field(".aiAnswer")).to_contain_text("120")
    assert page.evaluate("calls.filter(c=>c[0]==='shiguang:chat').length") == 3
    field(".modalhead .circle").tap()


def check_trends(page):
    """Use the two restored days, then add an older meal and an extra serving."""
    field = page.locator
    page.evaluate("""() => {
      const meal=readLocal('diary',[])[0];
      saveEntry('diary',null,{...meal,day:'2026-01-31'});
      saveEntry('diary',null,{...meal,day:'2026-01-25'});
    }""")
    field('#nav [data-page="fitness"]').tap()
    field('[data-action="trends"]').tap()
    expect(field("#trendChart button")).to_have_count(7)
    # A missing day must not inherit the full-width placeholder used elsewhere.
    assert field("#trendChart button").evaluate_all("buttons => new Set(buttons.map(b=>b.offsetTop)).size") == 1
    # 31 Jan = 156 + 195, 1 Feb = 195. Days without an entry stay out of the mean.
    expect(field("#trendSummary")).to_contain_text("273 kcal")
    expect(field("#trendSummary")).to_contain_text("已记 2 天")
    expect(field("#trendPrevious")).to_contain_text("195 kcal")
    field('#trendChart [data-day="2026-01-31"]').tap()
    expect(field("#trendDetail")).to_contain_text("351 kcal")
    field("#trendMetric").select_option("protein")
    expect(field("#trendDetail")).to_contain_text("7.3 g")
    field("#trendMetric").select_option("minutes")
    expect(field("#trendSummary")).to_contain_text("30 分钟")
    expect(field("#trendDetail")).to_contain_text("45 分钟")
    field("#trendMetric").select_option("net")
    expect(field("#trendDetail")).to_contain_text("110 kcal")
    field("#trendMetric").select_option("energy")
    field('[data-span="30"]').tap()
    expect(field("#trendChart button")).to_have_count(30)
    assert field("#trendChart button").evaluate_all("buttons => new Set(buttons.map(b=>b.offsetTop)).size") <= 6
    expect(field("#trendSummary")).to_contain_text("247 kcal")
    field("#trendBack").tap()
    expect(field("#trendSummary")).to_contain_text("暂无记录")
    field("#trendForward").tap()
    expect(field("#trendForward")).to_be_disabled()
    field('#trendChart [data-day="2026-01-25"]').tap()
    field("#trendDetail").tap()
    expect(field("#journalDay")).to_have_value("2026-01-25")
    expect(field(".journalSummary")).to_contain_text("195 kcal")
    field('[data-action="trends"]').tap()
    expect(field("#trendChart button").last).to_have_attribute("data-day", "2026-01-25")
    field("#trendMetric").select_option("minutes")
    expect(field("#trendDetail")).to_contain_text("未记录")
    field("#trendToday").tap()
    expect(field("#trendChart button").last).to_have_attribute("data-day", "2026-02-01")
    expect(field("#trendChart button").last).to_have_attribute("aria-pressed", "true")
    # An entered zero still counts. Missing weight means the burn cannot be estimated.
    page.evaluate("""() => {
      const meal=readLocal('diary',[]).find(row=>row.day===today());
      meal.per[4]=0;
      remember('diary',[meal]);
      localStorage.removeItem(localKey('profile'));
      const workout=readLocal('work',[])[0];
      delete workout.weight;
      remember('work',[workout]);
    }""")
    field("#trendMetric").select_option("fiber")
    expect(field("#trendSummary")).to_contain_text("0.0 g")
    expect(field("#trendSummary")).to_contain_text("已记 1 天")
    field("#trendMetric").select_option("net")
    expect(field("#trendSummary")).to_contain_text("数据不全")


if __name__ == "__main__":
    with sync_playwright() as playwright:
        with playwright.chromium.launch(channel="chrome") as chrome:
            check(chrome)
    print("饮食、运动、备份和趋势检查通过")
