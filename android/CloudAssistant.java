package cn.shiguang.kitchen;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.DialogInterface;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.text.InputType;
import android.view.View;
import android.view.WindowManager;
import android.view.inputmethod.EditorInfo;
import android.widget.EditText;
import android.webkit.WebView;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;
import java.io.IOException;
import java.net.SocketTimeoutException;

// Confirm each question or photo before sending. Keep credentials and HTTP headers out of the WebView.
final class CloudAssistant {
    private static final String TOKEN = "app-[A-Za-z0-9_-]{12,240}";
    private final Activity activity;
    private final WebView web;
    private final AssistantKey key;
    private AlertDialog dialog;
    private boolean busy;
    private boolean chat;

    CloudAssistant(Activity activity, WebView web) {
        this.activity = activity;
        this.web = web;
        key = new AssistantKey(activity);
    }

    String confirm(String data, boolean text) {
        if (busy) return "busy";
        if (data == null || data.length() > (text ? 6000 : 1500000)) return "error";
        int split = data.indexOf(':');
        if (split < 1 || split > 15 || split + 1 == data.length() || (!text && !data.startsWith("/9j/", split + 1))) return "error";
        String id = data.substring(0, split);
        if (!id.matches("[0-9]+")) return "error";
        chat = text;
        show(id, data.substring(split + 1));
        return "ok";
    }

    String settings() {
        if (busy) return "busy";
        show("", "");
        return "ok";
    }

    private void show(String id, String payload) {
        final boolean settings = id.isEmpty();
        final boolean saved = key.saved();
        final String mask = "••••••••••••";
        float density = activity.getResources().getDisplayMetrics().density;
        int inset = (int)(20 * density);
        LinearLayout row = new LinearLayout(activity);
        row.setPadding(inset, 0, inset, 0);
        row.setGravity(android.view.Gravity.CENTER_VERTICAL);
        EditText input = new EditText(activity);
        input.setHint("应用 API Key");
        input.setContentDescription(saved ? "已保存密钥，可替换" : "应用 API Key");
        input.setSingleLine();
        input.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD);
        input.setImeOptions(EditorInfo.IME_ACTION_DONE | EditorInfo.IME_FLAG_NO_PERSONALIZED_LEARNING);
        input.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS);
        input.setSaveEnabled(false);
        input.setTextSize(16);
        input.setBackgroundTintList(android.content.res.ColorStateList.valueOf(0xff25634e));
        if (saved) {
            // Never place the stored secret in a View or expose its length to the keyboard.
            input.setText(mask);
            input.setSelectAllOnFocus(true);
            input.addTextChangedListener(new android.text.TextWatcher() {
                public void beforeTextChanged(CharSequence s, int start, int count, int after) {}
                public void onTextChanged(CharSequence s, int start, int before, int count) {}
                public void afterTextChanged(android.text.Editable value) {
                    if (value.toString().contains("•")) {
                        String clean = value.toString().replace("•", "");
                        value.replace(0, value.length(), clean);
                    }
                }
            });
        }
        Button paste = new Button(activity, null, android.R.attr.borderlessButtonStyle);
        paste.setText("粘贴");
        paste.setTextColor(0xff25634e);
        paste.setMinWidth(0);
        paste.setMinimumWidth((int)(54 * density));
        paste.setOnClickListener(v -> {
            try {
                ClipData clip = activity.getSystemService(ClipboardManager.class).getPrimaryClip();
                CharSequence value = clip == null || clip.getItemCount() == 0 ? null : clip.getItemAt(0).getText();
                String text = value == null ? "" : value.toString().trim();
                if (!text.matches(TOKEN)) {
                    input.setError("剪贴板里没有有效的密钥");
                    return;
                }
                input.setText(text);
                input.setSelection(text.length());
            } catch (SecurityException e) {
                input.setError("无法读取剪贴板，请手动输入");
            }
        });
        row.addView(input, new LinearLayout.LayoutParams(0, -2, 1));
        row.addView(paste);
        String message = settings ? "测试已发布的对话流和图片权限，成功后加密保存密钥。"
                : chat ? "发送本次问题和附带的对话文字。" : "发送整张压缩照片，包含选框外的画面。";
        AlertDialog.Builder builder = new AlertDialog.Builder(activity)
                .setTitle(settings ? "食光 · 小食助手" : chat ? "发送给小食？" : "用 AI 识别这张照片？")
                .setMessage(message + "\n" + SchoolAgent.BASE
                        + "\n学校 HTTP 明文传输，密钥和内容可能泄露。仅用测试密钥和公开样例，密钥加密保存在本机。")
                .setView(row)
                .setNegativeButton(settings || chat ? "取消" : "本机识别", (d, w) -> reply(id, null, ""))
                .setOnCancelListener(d -> reply(id, null, ""))
                .setPositiveButton(settings ? "测试并保存" : "确认发送", null);
        if (saved) builder.setNeutralButton("清除密钥", (d, w) -> apply(id, payload, "", true));
        dialog = builder.create();
        dialog.getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        android.graphics.drawable.GradientDrawable surface = new android.graphics.drawable.GradientDrawable();
        surface.setColor(0xfffdfbf6);
        surface.setCornerRadius(26 * density);
        dialog.getWindow().setBackgroundDrawable(new android.graphics.drawable.InsetDrawable(surface, (int)(12 * density)));
        dialog.setOnDismissListener(d -> {
            input.getText().clear();
            dialog = null;
        });
        busy = true;
        dialog.show();
        for (int which : new int[]{DialogInterface.BUTTON_POSITIVE, DialogInterface.BUTTON_NEGATIVE, DialogInterface.BUTTON_NEUTRAL})
            dialog.getButton(which).setTextColor(0xff25634e);
        dialog.getButton(DialogInterface.BUTTON_POSITIVE).setOnClickListener(v -> {
            String token = input.getText().toString().trim();
            boolean reuse = saved && mask.equals(token);
            if (!reuse && !token.matches(TOKEN)) {
                input.setError("请填写学校平台的应用 API Key");
                return;
            }
            dialog.dismiss();
            apply(id, payload, reuse ? "" : token, false);
        });
    }

    private void apply(String id, String payload, String token, boolean clear) {
        new Thread(() -> {
            JSONObject result = null;
            String error = "";
            try {
                if (clear) {
                    key.clear();
                    reply(id, null, "密钥已清除");
                    return;
                }
                SchoolAgent agent = new SchoolAgent(token.isEmpty() ? key.read() : token);
                if (id.isEmpty() || !token.isEmpty()) agent.check();
                if (!token.isEmpty()) key.save(token);
                if (id.isEmpty()) {
                    reply(id, null, "对话流可用，密钥已保存");
                    return;
                }
                JSONObject meal = agent.ask(chat, payload);
                if (chat) {
                    result = new JSONObject().put("answer", meal.optString("answer", ""))
                            .put("tips", meal.optJSONArray("tips")).put("recipes", meal.optJSONArray("recipes"));
                } else {
                    result = photoFoods(meal);
                    if (result == null) error = "没看清食物，请换张照片";
                }
            } catch (SchoolAgent.Failure e) {
                error = e.getMessage();
            } catch (SocketTimeoutException e) {
                error = "学校平台响应超时，未自动重试";
            } catch (java.security.GeneralSecurityException e) {
                error = "无法读写本机密钥，请清除后重新填写";
            } catch (JSONException e) {
                error = "平台回复格式有误，请检查小食对话流";
            } catch (IOException | RuntimeException e) {
                error = clear ? "清除失败，请重试" : "请求未完成，请检查学校网络与本机存储";
            }
            reply(id, result, error);
        }, "food-assistant").start();
    }

    private static void copyText(JSONObject source, JSONObject target, String field, int limit) throws JSONException {
        Object value = source.opt(field);
        if (!(value instanceof String)) return;
        String text = ((String) value).trim();
        if (!text.isEmpty() && text.length() <= limit) target.put(field, text);
    }

    private static JSONObject photoFoods(JSONObject meal) throws JSONException {
        JSONArray foods = new JSONArray();
        JSONArray items = meal.getJSONArray("foods");
        for (int i = 0; i < Math.min(8, items.length()); i++) {
            JSONObject item = items.optJSONObject(i);
            if (item == null || !(item.opt("name") instanceof String)) continue;
            String name = item.getString("name").trim();
            if (name.isEmpty() || name.length() > 30) continue;
            JSONObject food = new JSONObject().put("name", name);
            double grams = item.opt("grams") instanceof Number ? item.getDouble("grams") : 0;
            if (grams >= 1 && grams <= 10000) food.put("grams", Math.round(grams));
            // Weight belongs in the structured field. A visual note must not become a second estimate.
            if (!item.optString("detail").matches("(?is).*\\d\\s*(g|kg|克|千克|斤|两|kcal|千卡).*"))
                copyText(item, food, "detail", 45);
            foods.put(food);
        }
        if (foods.length() == 0) return null;
        JSONObject result = new JSONObject().put("foods", foods);
        copyText(meal, result, "title", 30);
        copyText(meal, result, "check", 90);
        copyText(meal, result, "tip", 90);
        return result;
    }

    private void reply(String id, JSONObject meal, String error) {
        activity.runOnUiThread(() -> {
            busy = false;
            if (!activity.isDestroyed() && MainActivity.LOCAL.equals(web.getUrl())) {
                if (id.isEmpty()) {
                    if (!error.isEmpty()) android.widget.Toast.makeText(activity, error, android.widget.Toast.LENGTH_SHORT).show();
                    return;
                }
                String receiver = chat ? "LittleShi" : "FoodVision";
                String data = meal == null ? "null" : "JSON.parse(" + JSONObject.quote(meal.toString()) + ")";
                web.evaluateJavascript("window." + receiver + "?.onlineResult('" + id + "'," + data + "," + JSONObject.quote(error) + ")", null);
            }
        });
    }

    void close() {
        if (dialog != null) dialog.dismiss();
    }
}
