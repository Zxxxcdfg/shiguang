package cn.shiguang.kitchen;

import android.util.Base64;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.UUID;

// Classroom endpoint only. Never send the app key to a redirect or to a URL from a response.
final class SchoolAgent {
    static final String BASE = "http://agents.ihuatek.com/v1";
    private final String token;
    private final String user = "sg-" + UUID.randomUUID().toString();

    static final class Failure extends Exception {
        Failure(String message) { super(message); }
    }

    SchoolAgent(String token) {
        this.token = token;
    }

    private JSONObject request(String path, String type, byte[] body) throws IOException, JSONException, Failure {
        HttpURLConnection conn = (HttpURLConnection) new URL(BASE + path).openConnection();
        try {
            conn.setConnectTimeout(10000);
            conn.setReadTimeout(60000);
            conn.setInstanceFollowRedirects(false);
            conn.setUseCaches(false);
            conn.setRequestProperty("Authorization", "Bearer " + token);
            if (body != null) {
                conn.setRequestMethod("POST");
                conn.setDoOutput(true);
                conn.setRequestProperty("Content-Type", type);
                conn.setFixedLengthStreamingMode(body.length);
                try (OutputStream out = conn.getOutputStream()) { out.write(body); }
            }
            int status = conn.getResponseCode();
            if (status == 401 || status == 403) throw new Failure("请检查小食助手的应用密钥和权限");
            if (status == 429 || status == 402) throw new Failure("平台繁忙或额度受限，请稍后再试");
            if (status == 413 || status == 415) throw new Failure("平台无法读取这张照片，请换图");
            if (status == 400 && path.equals("/parameters")) throw new Failure("应用不可用，请检查是否已发布对话流");
            if (status != 200 && status != 201) throw new Failure("学校平台请求失败（" + status + "），请检查发布和模型状态");
            try (InputStream in = conn.getInputStream()) {
                ByteArrayOutputStream buf = new ByteArrayOutputStream();
                byte[] block = new byte[4096];
                for (int n; (n = in.read(block)) != -1;) {
                    if (buf.size() + n > 262144) throw new Failure("平台回复过长，请简化问题");
                    buf.write(block, 0, n);
                }
                return new JSONObject(buf.toString("UTF-8"));
            }
        } finally { conn.disconnect(); }
    }

    void check() throws IOException, JSONException, Failure {
        JSONObject info = request("/info", null, null);
        if (!"advanced-chat".equals(info.optString("mode")) || !"食光 · 小食助手".equals(info.optString("name")))
            throw new Failure("请使用「食光 · 小食助手」的应用密钥");
        JSONObject upload = request("/parameters", null, null).optJSONObject("file_upload");
        if (upload == null || !upload.optBoolean("enabled"))
            throw new Failure("请在对话流开启图片上传并发布");
    }

    private String upload(String jpeg) throws IOException, JSONException, Failure {
        String boundary = "sg" + UUID.randomUUID().toString();
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        String before = "--" + boundary + "\r\nContent-Disposition: form-data; name=\"user\"\r\n\r\n" + user
                + "\r\n--" + boundary + "\r\nContent-Disposition: form-data; name=\"file\"; filename=\"meal.jpg\""
                + "\r\nContent-Type: image/jpeg\r\n\r\n";
        bytes.write(before.getBytes(StandardCharsets.UTF_8));
        bytes.write(Base64.decode(jpeg, Base64.DEFAULT));
        bytes.write(("\r\n--" + boundary + "--\r\n").getBytes(StandardCharsets.UTF_8));
        return request("/files/upload", "multipart/form-data; boundary=" + boundary, bytes.toByteArray()).getString("id");
    }

    JSONObject ask(boolean chat, String payload) throws IOException, JSONException, Failure {
        JSONObject body = new JSONObject().put("inputs", new JSONObject()).put("user", user)
                .put("query", chat ? payload : "识别这张餐图中的食物，列出可见依据和需要核对的份量。")
                .put("response_mode", "blocking");
        if (!chat) {
            JSONObject file = new JSONObject().put("type", "image").put("transfer_method", "local_file")
                    .put("upload_file_id", upload(payload));
            body.put("files", new JSONArray().put(file));
        }
        JSONObject response = request("/chat-messages", "application/json; charset=utf-8",
                body.toString().getBytes(StandardCharsets.UTF_8));
        if (response.optString("answer").trim().isEmpty()) throw new Failure("模型没有返回内容，请稍后重试");
        String answer = response.getString("answer").trim().replaceFirst("(?is)^<think>.*?</think>\\s*", "");
        return new JSONObject(answer.replaceFirst("(?i)^```(json)?", "").replaceFirst("```$", "").trim());
    }
}
