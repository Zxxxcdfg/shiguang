# ![ShiGuang · 食光](images/cover.webp)

<p align="center">
  <a href="../README.md">简体中文</a> ·
  <a href="ANDROID.md">Android</a> ·
  <a href="WORKFLOW.md">API</a> ·
  <a href="../CHANGELOG.md">Updates</a>
</p>

**ShiGuang** helps you log meals and review nutrition on Android. The separate WeChat Mini Program lets family members request dishes, volunteer to cook and leave a thank-you note.

![Assistant, recipe variations and step narration in the Android 15 emulator](images/mobile-v5.webp)

In the standalone Android app, **小食 AI** accepts typed questions or short on-device dictation. Select AI 设置 to test and save a classroom app key. Confirm each request to the school chatflow. Its HTTP endpoint transmits the key and content in clear text. Use public samples only. Review a recipe before saving a new copy. Narration requires an installed offline Chinese voice. Health answers are general information only.

Offline segmentation can suggest food groups on a mixed plate. Pixel area never determines weight. For a mixed plate or an uncertain photo, tap the foods you see and choose cooked weights. Use the edible weight excluding bones. For chicken legs and duck, choose skin on or off. A braised egg uses a hard-boiled egg as a reference. Check the portions, sauces and oil before saving.

Open **我的 → 外观** to pick a two-tone preset or edit both colors. Under **壁纸**, select an image, adjust its visibility or sample a palette. The app keeps a local JPEG copy up to 1440 pixels on its longest edge. Slide the glass effect to zero for opaque surfaces. Tap **完成** to save on this device. Closing the panel discards the preview. Standalone and connected modes keep separate preferences.

Tap **供能比** to toggle between grams and estimated energy shares from protein, carbohydrates and fat. The separate progress bar uses the upper end of the daily energy range.

Tap **下一餐** to choose a dish using available ingredients, recent meals and optional goals. Expand the seven-day summary to see recorded days. Turn on **少重复** to prioritize less repeated ingredients among recipes with the same number of pantry matches. Tap **记一份** to check one serving before saving. No account or profile is required.

## Choose a mode

- **[Android 8.0+](ANDROID.md)** shows daily energy and macronutrients, recent food shortcuts, offline photo suggestions, 32 food tips, and 360 offline reminder messages with selectable tones. Build the test APK with Python and a JDK. Three vision models and a Mandarin speech model ship in the APK. Tap **记一餐 → 语音** and say “米饭两百克”, or use “下一步” to move forward while cooking. Tap different foods in a photo to review one suggestion at a time. Enter the weights and portion eaten to check the meal total. Say “改成一百五十克” to propose 150 g for a single item. Confirm the change before saving. Say “两个水煮蛋” for two large hard-boiled eggs (about 100 g). Review the suggested weights and the projected daily total. Bowl sizes vary, so rice bowls require a weight. Choose 本机识别 to process a photo offline without an account, API key or extra model download.
- **Connected mode** uses a computer over USB for optional personal accounts and AI features. Configure a local or cloud vision model for photos. In connected mode, voice commands use Vosk on the computer. [HarmonyOS 7](HARMONY.md) uses a browser over USB.
- **[WeChat](WECHAT.md)** includes a local developer demo. Live family sharing requires a linked WeChat cloud environment. The Mini Program has not been published.
- **[Self-hosted API](WORKFLOW.md)** supports food lookup, photo review, nutrient estimates, and guided cooking. Its six endpoints require a bearer token. No public server is provided.

> [!TIP]
> With a connected vision model, open **下一餐 → 拍照识别食材** to review ingredients before adding them. The new `POST /api/v1/pantry` endpoint returns names only. It does not log a meal.

> In connected mode, sign in under **我的** to save personal meals, exercise and goals on the connected computer. Guest data stays separate. Recipes and plans remain shared. WeChat uses its own identity.

> Version 0.4.2 adds 7-day charts and a 30-day calendar under **记录 → 趋势**. Averages include only days with recorded values for the selected metric. Incomplete logs can skew the comparison. Open **我的 → 数据备份** to export a local JSON backup before uninstalling. The file is unencrypted and may include body weight. Restoring skips IDs already present on the device.

## Run locally

Use PowerShell on Windows x64 with Python 3.12. Run these commands from the repository root.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m backend.start
```

Open [the local app](http://127.0.0.1:8000/). Tap **看做法** to inspect the featured dish. Press `Ctrl+C` to stop the service.

For optional local AI, stop the server and run `.\.venv\Scripts\python.exe tools/install_models.py --voice` for Mandarin speech (43.9 MB). Use `--vision` for local vision (3446.9 MB) or `--all` for both. Restart after installation. No argument lists options. `--check` verifies cached downloads only. To use a cloud provider instead, start with `.\.venv\Scripts\python.exe -m backend.run_cloud`, enter credentials locally, and select the model in the app. Check pricing and privacy terms first.

Keep ports 8000 and 18089 private. For remote integration, follow the [deployment guide](DEPLOY.md). To run the tests, use `.\.venv\Scripts\python.exe -m unittest -v`.

## Further reading

The detailed guides are in Chinese. See [usage and storage](README.md), [models and privacy](MODELS.md), [nutrition calculations](NUTRITION.md), and [verification notes](ACCEPTANCE.md). Nutrition estimates are based on 171 USDA entries. Verify weights, ingredients and allergens before relying on a result.

[MIT license](../LICENSE) · [Image credits](ACCEPTANCE.md#图片来源)
