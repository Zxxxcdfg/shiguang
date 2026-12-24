# Shiguang · 食光

A web prototype for home cooking. Ask for two dinner ideas, upload one food photo, or turn a written cooking note into a recipe. The fitness view estimates energy, protein, carbohydrates, fat, dietary fiber and sodium per serving.

[简体中文与接入说明](README.md) · [Try the hosted workflow](http://agents.ihuatek.com/workflow/1jyXDUDI2FovZyuX) · [Workflow definition](shiguang.yml)

The school demo uses HTTP and can be opened by anyone with the link. Use synthetic examples and non-sensitive images only. Do not post the school URL or service credentials in a public repository.

## Run locally

From this folder, run:

~~~bash
python -m http.server 8000 --bind 127.0.0.1
~~~

Open [localhost](http://127.0.0.1:8000). The embedded workflow needs a network connection. The nutrition calculator runs locally with 20 [USDA FoodData Central](https://fdc.nal.usda.gov/download-datasets) entries. Use the edible weight in grams and match the raw or cooked state. Unknown weights or extra seasonings make the estimate partial. Check allergens and food safety yourself.

Use the sample ingredients, enter a protein goal, then review and copy the meal request into the workflow. No private API key is needed for the hosted mode.

## Optional API

For your own trusted HTTPS workflow, set SHIGUANG_API_BASE (ending in /v1) and SHIGUANG_API_KEY in the server environment only. The client submits request and optional photo to /api/recipes. The adapter uploads images and reads data.outputs.result from the published workflow. Both branches use the same output name.

~~~bash
python -m pip install -r requirements.txt
python -m uvicorn server:app --host 127.0.0.1 --port 8000
python -m unittest -v
~~~

The hosted workflow has been exercised with text and a synthetic ingredient card. The separate API adapter has mock tests only. Family sharing, saved recipes, voice capture and authorized video analysis are planned. No payments or checkout.
