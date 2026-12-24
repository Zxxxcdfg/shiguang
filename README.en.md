# ShiGuang · 食光

A local web app for planning, cooking and remembering family meals. [中文文档](README.md) · [Demo checklist](ACCEPTANCE.md)

## Run on Windows x64 with Python 3.12

~~~powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe install_models.py
.\.venv\Scripts\python.exe start.py
~~~

Open [ShiGuang](http://127.0.0.1:8000) in Chrome or Edge. Run the installer once, with the server stopped. It verifies about 2 GB of downloads for Qwen3-VL, llama.cpp and Vosk. Skip the installer for manual recipes, meal planning and nutrition only.

- Type a request, dictate in Mandarin, upload a photo or select an authorized MP4/MOV. Review the proposed ingredients, amounts, allergens and cooking instructions before saving.
- In cooking mode, enable the microphone and say “下一步”, “上一步”, “开始计时”, “暂停” or “继续”. The arrow keys and buttons also work. The timer is visual.
- Nutrition uses 20 USDA FoodData Central records and edible weights. Missing items are marked. Calculations are estimates.
- Saved dishes, photos, plans and memories stay in a local SQLite database. No accounts, payments or public hosting. The optional school workflow uses a separate external page over HTTP. Use non-sensitive examples only.
- Short videos are sampled at up to six frames with local speech recognition. Platform share links are bookmarks. Image illustrations are schematic. Model results can be inaccurate.

Run the checks with `.\.venv\Scripts\python.exe -m unittest -v`.
