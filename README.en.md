# ShiGuang · 食光

A family meal planner for desktop browsers and Android. Review photo estimates, log portions, place home meal orders, track kitchen progress and compare activity with today's intake.

[Chinese guide](README.md) · [Android](ANDROID.md) · [Model options](MODELS.md) · [Acceptance checklist](ACCEPTANCE.md)

## Windows x64, Python 3.12

~~~powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe install_models.py
.\.venv\Scripts\python.exe start.py
~~~

Open [the local app](http://127.0.0.1:8000). The installer verifies local Qwen3.5-4B, llama.cpp and Vosk downloads. Use run_cloud.py in place of start.py for optional provider credentials. Cloud requests require explicit selection on each page load. Check account pricing first.

The Android debug APK supports a separate offline menu and a connected mode via ADB reverse. The service is loopback only. Never publish credentials, personal photos, model caches or the SQLite database.

Nutrition uses 112 USDA entries and editable estimates. Adult energy goals use the Mifflin–St Jeor equation and activity METs. Review ingredients, allergens, weights and food safety. This tool is for general information only.

Run tests with `.\.venv\Scripts\python.exe -m unittest -v`.
