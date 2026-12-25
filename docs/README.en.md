# ShiGuang · 食光

A family meal planner for desktop browsers and Android. Review photo estimates, log portions, place home meal orders, track kitchen progress and compare activity with today's intake.

[Chinese guide](../README.md) · [HarmonyOS 7](HARMONY.md) · [Android](ANDROID.md) · [Model options](MODELS.md) · [Acceptance checklist](ACCEPTANCE.md)

## Windows x64, Python 3.12

~~~powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m backend.start
~~~

Open [the local app](http://127.0.0.1:8000). For optional local AI, stop the app, run `.\.venv\Scripts\python.exe tools/install_models.py` and restart. The installer verifies local Qwen3.5-4B, llama.cpp and Vosk downloads. Use python -m backend.run_cloud in place of python -m backend.start for optional provider credentials. Cloud requests require explicit selection on each page load. Check account pricing first.

For HarmonyOS 7, start the desktop service, connect one USB debugging device and run `.\.venv\Scripts\python.exe tools/harmony.py` with HDC on PATH. The phone browser uses the desktop backend via USB. The home page and food image analysis were verified on a physical phone. Use --disconnect when finished.

Version 0.4.0 adds opt-in offline reminders with 270 messages and a conversational cooking API. See the [deployment guide](DEPLOY.md) for HTTPS hosting. No public backend is configured.

The Android debug APK supports a separate offline menu and a connected mode via ADB reverse. The service is loopback only. Never publish credentials, personal photos, model caches or the SQLite database.

[Workflow API](WORKFLOW.md) documents the isolated Bearer-protected service for food lookup, photo review and nutrition with optional recipe generation. Try the sample in the web footer. Only the reviewed ingredients, whole-plate weights, title and preferences go into recipe generation. Portion size affects the estimated intake.

Nutrition uses 148 USDA entries and editable estimates. Adult energy goals use the Mifflin–St Jeor equation and activity METs. Review ingredients, allergens, weights and food safety. This tool is for general information only.

Run tests with `.\.venv\Scripts\python.exe -m unittest -v`.
