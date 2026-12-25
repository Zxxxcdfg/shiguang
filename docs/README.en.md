# ![ShiGuang · 食光](images/cover.webp)

<p align="center">
  <a href="../README.md">简体中文</a> ·
  <a href="ANDROID.md">Android</a> ·
  <a href="WORKFLOW.md">API</a> ·
  <a href="../CHANGELOG.md">Updates</a>
</p>

**ShiGuang** helps people plan meals together. Review a photo estimate, adjust your portion, and log six nutrients. Family members can pick dishes from a shared menu, accept requests in the kitchen, and follow a recipe step by step.

![Connected home screen and portion review, followed by offline Android reminders](images/mobile-v4.webp)

Tap **下一餐** to choose a dish using available ingredients, recent meals and optional goals. No account or profile is required.

## Choose a mode

- **[Android 8.0+](ANDROID.md)** supports manual food logging with a temporary camera or album reference, local menu sharing, 32 food tips, and 360 offline reminder messages with selectable tones. Build the test APK with Python and a JDK. No model or account is required for offline use.
- **Connected mode** uses a computer over USB for shared orders and AI features. Configure a local or cloud vision model for photos. Voice commands require Vosk. [HarmonyOS 7](HARMONY.md) uses a browser over USB.
- **[Self-hosted API](WORKFLOW.md)** supports food lookup, photo review, nutrient estimates, and guided cooking. Its five endpoints require a bearer token. No public server is provided.

> [!TIP]
> With a connected vision model, open **下一餐 → 拍照识别食材** to review ingredients before adding them. The new `POST /api/v1/pantry` endpoint returns names only. It does not log a meal.

> A connected kitchen now shows the cook’s chosen name and an optional thank-you message. Anyone connected to that kitchen can update the shared order. There are no user accounts yet.

> Version 0.4.2 adds 7-day charts and a 30-day calendar under **营养健身 → 趋势**. Averages include only days with recorded values for the selected metric. Incomplete logs can skew the comparison. Open **我的厨房 → 数据备份** to export a local JSON backup before uninstalling. The file is unencrypted and may include body weight. Restoring skips IDs already present on the device.

## Run locally

Use PowerShell on Windows x64 with Python 3.12. Run these commands from the repository root.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m backend.start
```

Open [the local app](http://127.0.0.1:8000/). The sample under **工作流 API** estimates **130 kcal** for half of a 200 g serving of cooked white rice. Press `Ctrl+C` to stop the service.

For optional local AI, stop the server and run `.\.venv\Scripts\python.exe tools/install_models.py --voice` for Mandarin speech (43.9 MB). Use `--vision` for local vision (3446.9 MB) or `--all` for both. Restart after installation. No argument lists options. `--check` verifies cached downloads only. To use a cloud provider instead, start with `.\.venv\Scripts\python.exe -m backend.run_cloud`, enter credentials locally, and select the model in the app. Check pricing and privacy terms first.

Keep ports 8000 and 18089 private. For remote integration, follow the [deployment guide](DEPLOY.md). To run the tests, use `.\.venv\Scripts\python.exe -m unittest -v`.

## Further reading

The detailed guides are in Chinese. See [usage and storage](README.md), [models and privacy](MODELS.md), [nutrition calculations](NUTRITION.md), and [verification notes](ACCEPTANCE.md). Nutrition estimates are based on 148 USDA entries. Verify weights, ingredients and allergens before relying on a result.

[MIT license](../LICENSE) · [Image credits](ACCEPTANCE.md#图片来源)
