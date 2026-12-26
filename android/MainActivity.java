package cn.shiguang.kitchen;

import android.Manifest;
import android.util.Base64;
import com.k2fsa.sherpa.ncnn.SherpaNcnn;
import org.json.JSONObject;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.WindowInsets;
import android.webkit.*;
import android.widget.Toast;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.Collections;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;

public final class MainActivity extends Activity {
    private static final String PC = "http://127.0.0.1:8000/";
    static final String LOCAL = "https://appassets.androidplatform.net/";
    private static final int FILE = 31, MEDIA = 32, NOTICE = 33, BACKUP = 34;
    private WebView web;
    private CloudAssistant cloudAssistant;
    private Narrator narrator;
    private final ThreadPoolExecutor inference = new ThreadPoolExecutor(1, 1, 0, TimeUnit.SECONDS,
            new ArrayBlockingQueue<>(1), new ThreadPoolExecutor.DiscardOldestPolicy());
    private ValueCallback<Uri[]> picker;
    private boolean pickingImage;
    private int topInset;

    private void applyTopInset() {
        float css = topInset / getResources().getDisplayMetrics().density;
        web.evaluateJavascript("document.documentElement.classList.add('androidInsets');document.documentElement.style.setProperty('--status-top','" + css + "px')", null);
    }

    // A window preference only. The system still controls the actual refresh rate.
    private void preferSmoothDisplay() {
        android.view.Display display = getWindowManager().getDefaultDisplay();
        android.view.Display.Mode current = display.getMode();
        float rate = 0;
        for (android.view.Display.Mode mode : display.getSupportedModes()) {
            float hz = mode.getRefreshRate();
            if (mode.getPhysicalWidth() == current.getPhysicalWidth()
                    && mode.getPhysicalHeight() == current.getPhysicalHeight()
                    && (Math.abs(hz - 90) < 1 || Math.abs(hz - 120) < 1))
                rate = Math.max(rate, hz);
        }
        if (rate > 0 && current.getRefreshRate() <= rate) {
            android.view.WindowManager.LayoutParams params = getWindow().getAttributes();
            params.preferredRefreshRate = rate;
            getWindow().setAttributes(params);
        }
    }

    private PermissionRequest pending;
    private String pendingResource;
    private byte[] pendingBackup;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        cloudAssistant = new CloudAssistant(this, web);
        narrator = new Narrator(this, web);
        web.setBackgroundColor(Color.rgb(251,250,246));
        android.widget.FrameLayout frame = new android.widget.FrameLayout(this);
        frame.addView(web);
        // Keep the launch icon visible until the connected or packaged page is ready.
        android.widget.ImageView splash = new android.widget.ImageView(this);
        splash.setBackgroundColor(Color.rgb(251,250,246));
        splash.setImageResource(getApplicationInfo().icon);
        splash.setScaleType(android.widget.ImageView.ScaleType.CENTER);
        splash.setContentDescription("正在打开食光");
        frame.addView(splash);
        if (android.animation.ValueAnimator.areAnimatorsEnabled()) {
            splash.setScaleX(.94f);
            splash.setScaleY(.94f);
            splash.animate().scaleX(1f).scaleY(1f).setDuration(310)
                    .setInterpolator(new android.view.animation.OvershootInterpolator(1.3f));
        }
        frame.setBackgroundColor(Color.rgb(251,250,246));
        preferSmoothDisplay();
        getWindow().setStatusBarColor(Color.TRANSPARENT);
        if (android.os.Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            getWindow().getInsetsController().setSystemBarsAppearance(
                android.view.WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS |
                android.view.WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS,
                android.view.WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS |
                android.view.WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS);
        } else {
            getWindow().getDecorView().setSystemUiVisibility(android.view.View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    | android.view.View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | android.view.View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR);
        }
        frame.setOnApplyWindowInsetsListener((view, insets) -> {
            int top;
            if (android.os.Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets bars = insets.getInsets(WindowInsets.Type.systemBars()
                        | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                view.setPadding(bars.left, 0, bars.right, bars.bottom);
                top = bars.top;
            } else {
                top = insets.getSystemWindowInsetTop();
            }
            if (top != topInset) {
                topInset = top;
                applyTopInset();
            }
            return insets;
        });
        web.setOnScrollChangeListener((v, x, y, oldX, oldY) -> {
            if ((y > 0) != (oldY > 0))
                web.evaluateJavascript("document.documentElement.classList.toggle('scrolled'," + (y > 0) + ")", null);
        });
        setContentView(frame);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        web.setWebViewClient(new WebViewClient() {
            private boolean loadingLocal;
            @Override public void onPageFinished(WebView view, String url) {
                if (LOCAL.equals(url)) openReminder();
                if (LOCAL.equals(url) || (PC.equals(url) && !loadingLocal)) {
                    applyTopInset();
                    view.evaluateJavascript("window.shiGuangAndroid=true;window.shiguangLink='"+Links.WECHAT+"'",null);
                    // onPageFinished can precede the first local frame after a failed PC connection.
                    if (splash.getParent() != null) view.postVisualStateCallback(0, new WebView.VisualStateCallback() {
                        @Override public void onComplete(long id) {
                            if (isDestroyed() || !url.equals(view.getUrl())) return;
                            if (!android.animation.ValueAnimator.areAnimatorsEnabled()) {
                                frame.removeView(splash);
                                return;
                            }
                            splash.animate().scaleX(1.08f).scaleY(1.08f).alpha(0f).setDuration(210)
                                    .setInterpolator(new android.view.animation.DecelerateInterpolator())
                                    .withEndAction(() -> frame.removeView(splash));
                        }
                    });
                }
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri u = request.getUrl();
                if (u.toString().equals(PC) || u.toString().equals(LOCAL)) return false;
                if (request.isForMainFrame() && request.hasGesture()
                        && ("https".equals(u.getScheme()) || "http".equals(u.getScheme()))) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW,u)); }
                    catch (ActivityNotFoundException e) { message("请先安装浏览器"); }
                }
                return true;
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri u = request.getUrl();
                String url = u.toString();
                if (url.startsWith(PC)) return null;
                if (url.startsWith(LOCAL)) {
                    String file = url.substring(LOCAL.length());
                    if (file.isEmpty()) file="index.html";
                    if (file.matches("[a-z]+\\.(html|js|css|webp)")) {
                        String mime = file.endsWith("js") ? "application/javascript" :
                            file.endsWith("css") ? "text/css" : file.endsWith("webp") ? "image/webp" : "text/html";
                        try { return new WebResourceResponse(mime,"utf-8",getAssets().open(file)); }
                        catch (IOException ignored) { }
                    }
                }
                return new WebResourceResponse("text/plain","utf-8",404,"Not Found",Collections.emptyMap(),null);
            }
            @Override public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame() && request.getUrl().toString().equals(PC)) {
                    loadingLocal = true;
                    view.loadUrl(LOCAL);
                }
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onJsPrompt(WebView view,String url,String name,String data,JsPromptResult result) {
                if ("shiguang:backup".equals(name) && (LOCAL.equals(url) || PC.equals(url)) && url.equals(view.getUrl())) {
                    result.confirm(requestBackup(data));
                    return true;
                }
                if (!LOCAL.equals(url) || !LOCAL.equals(view.getUrl())) {
                    result.cancel();
                    return true;
                }
                if ("shiguang:read".equals(name)) {
                    result.confirm(narrator.command(data));
                    return true;
                }
                if ("shiguang:aiSettings".equals(name)) {
                    result.confirm(cloudAssistant.settings());
                    return true;
                }
                boolean chat = "shiguang:chat".equals(name);
                if (chat || "shiguang:online".equals(name)) {
                    result.confirm(cloudAssistant.confirm(data, chat));
                    return true;
                }
                boolean speech = "shiguang:listen".equals(name);
                if (speech || "shiguang:classify".equals(name)) {
                    result.confirm(infer(data, speech));
                    return true;
                }
                if (!"shiguang:reminder".equals(name)) {
                    result.cancel();
                    return true;
                }
                try { result.confirm(reminderCommand(data)); }
                catch (Exception e) { result.confirm("error"); }
                return true;
            }
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> cb, FileChooserParams params) {
                if (picker != null) picker.onReceiveValue(null);
                picker=cb;
                Intent intent=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE);
                String[] types=params.getAcceptTypes();
                String type=types.length>0 ? types[0] : "";
                intent.setType("application/json".equals(type) ? type : type.startsWith("video/") ? "video/*" : "image/*");
                pickingImage = "image/*".equals(intent.getType());
                try { startActivityForResult(intent, FILE); }
                catch (ActivityNotFoundException e) { picker.onReceiveValue(null); picker=null; message("找不到文件选择器"); }
                return true;
            }
            @Override public void onPermissionRequest(PermissionRequest request) {
                Uri origin=request.getOrigin();
                boolean local = LOCAL.equals(origin.toString()) && LOCAL.equals(web.getUrl());
                boolean connected = PC.equals(origin.toString()) && PC.equals(web.getUrl());
                if ((!local && !connected) || request.getResources().length!=1 || pending!=null) {
                    request.deny(); return;
                }
                String res=request.getResources()[0],permission;
                if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(res)) permission=Manifest.permission.CAMERA;
                else if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(res)) permission=Manifest.permission.RECORD_AUDIO;
                else { request.deny(); return; }
                if (checkSelfPermission(permission)==PackageManager.PERMISSION_GRANTED) {
                    request.grant(new String[]{res}); return;
                }
                pending=request; pendingResource=res;
                requestPermissions(new String[]{permission},MEDIA);
            }
            @Override public void onPermissionRequestCanceled(PermissionRequest request) {
                if (request==pending) pending=null;
            }
        });
        web.loadUrl("meal".equals(getIntent().getAction()) ? LOCAL : PC);
    }
    private String infer(String data, boolean speech) {
        if (data == null || data.length() > (speech ? 256016 : 600000)) return "error";
        int split = data.indexOf(':');
        if (split < 1 || split > 15) return "error";
        String id = data.substring(0, split);
        if (!id.matches("[0-9]+")) return "error";
        inference.execute(() -> {
            String label;
            try {
                String body = data.substring(split + 1);
                label = speech ? new SherpaNcnn().transcribe(getAssets(), Base64.decode(body, Base64.NO_WRAP))
                        : new FoodClassifier(getAssets()).classify(body);
            }
            catch (IOException | RuntimeException | LinkageError e) { label = null; }
            String receiver = speech ? "MealSpeech" : "FoodVision";
            String response = label == null ? "null" : JSONObject.quote(label);
            runOnUiThread(() -> {
                if (!isDestroyed() && LOCAL.equals(web.getUrl()))
                    web.evaluateJavascript("window." + receiver + "?.receive('" + id + "'," + response + ")", null);
            });
        });
        return "ok";
    }
    private void openReminder() {
        if (!LOCAL.equals(web.getUrl()) || !"meal".equals(getIntent().getAction())) return;
        int slot=getIntent().getIntExtra("slot",-1);
        getIntent().setAction(null);
        if (slot>=0 && slot<4) web.evaluateJavascript("DeviceJournal.ready.then(()=>MealReminders.open("+slot+"))",null);
    }
    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if ("meal".equals(intent.getAction()) && PC.equals(web.getUrl())) web.loadUrl(LOCAL);
        else openReminder();
    }
    private String reminderCommand(String raw) throws Exception {
        JSONObject data=new JSONObject(raw);
        String op=data.getString("op");
        switch (op) {
            case "state": return Reminders.state(this).toString();
            case "preview":
                return Reminders.phrase(this,data.getInt("pool"),true,data.optString("tone","全部"));
            case "save":
                JSONObject config=data.getJSONObject("config");
                Reminders.validate(config);
                boolean ask=android.os.Build.VERSION.SDK_INT>=33 && Reminders.enabled(config)
                        && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED
                        && (!Reminders.prefs(this).getBoolean("asked",false) ||
                            shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS));
                Reminders.save(this,config,ask);
                if (ask) requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},NOTICE);
                return ask?"asking":Reminders.enabled(config)&&!Reminders.available(this)?"blocked":"saved";
            case "skip":
                Reminders.skip(this,data.getInt("slot"));
                break;
            case "settings":
                startActivity(new Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                        .putExtra(android.provider.Settings.EXTRA_APP_PACKAGE,getPackageName()));
                break;
            case "feedback":
                web.performHapticFeedback(android.view.HapticFeedbackConstants.CLOCK_TICK);
                break;
            default: throw new IllegalArgumentException();
        }
        return "ok";
    }
    private void resumeSchedule() {
        try { Reminders.refresh(this,false); }
        catch (org.json.JSONException | IllegalArgumentException e) { message("请重新设置提醒时段"); }
    }
    private void message(String message) {
        Toast.makeText(this,message,Toast.LENGTH_SHORT).show();
    }
    @Override public void onRequestPermissionsResult(int code, String[] names, int[] results) {
        super.onRequestPermissionsResult(code,names,results);
        if (code==NOTICE) {
            resumeSchedule();
            if (LOCAL.equals(web.getUrl())) web.evaluateJavascript("MealReminders.permissionChanged()",null);
        }
        if (code==MEDIA && pending!=null) {
            if (results.length==1 && results[0]==PackageManager.PERMISSION_GRANTED &&
                    pending.getOrigin().toString().equals(web.getUrl()))
                pending.grant(new String[]{pendingResource});
            else pending.deny();
            pending=null;
        }
    }
    private String requestBackup(String data) {
        if (data==null || pendingBackup!=null) return "error";
        byte[] bytes=data.getBytes(StandardCharsets.UTF_8);
        if (bytes.length>8*1024*1024) return "error";
        Intent intent=new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                .setType("application/json").putExtra(Intent.EXTRA_TITLE,"ShiGuang-"+LocalDate.now()+".json");
        try {
            startActivityForResult(intent,BACKUP);
            pendingBackup=bytes;
            return "saving";
        } catch (ActivityNotFoundException e) { return "error"; }
    }
    private void backupStatus(String text) {
        if (isDestroyed()) return;
        message(text);
        web.evaluateJavascript("(()=>{const el=document.getElementById('backupStatus');if(el)el.textContent="
                +JSONObject.quote(text)+"})()",null);
    }
    private void writeBackup(Uri uri,byte[] bytes) {
        try (OutputStream stream=getContentResolver().openOutputStream(uri,"wt")) {
            if (stream==null) throw new IOException();
            stream.write(bytes);
        } catch (IOException | RuntimeException e) {
            runOnUiThread(() -> backupStatus("未能保存，请检查可用空间或更换位置。"));
            return;
        }
        runOnUiThread(() -> backupStatus("备份已保存。"));
    }
    @Override protected void onActivityResult(int code,int result,Intent data) {
        super.onActivityResult(code,result,data);
        if (code==BACKUP) {
            byte[] bytes=pendingBackup;
            pendingBackup=null;
            Uri uri=data!=null ? data.getData() : null;
            if (result!=RESULT_OK) backupStatus("已取消导出。");
            else if (bytes==null || uri==null || !"content".equals(uri.getScheme())) backupStatus("未能保存，请重新导出。");
            else new Thread(() -> writeBackup(uri,bytes)).start();
        }
        if (code==FILE && picker!=null) {
            Uri u=result==RESULT_OK && data!=null ? data.getData() : null;
            ValueCallback<Uri[]> callback = picker;
            if (u == null || !"content".equals(u.getScheme()) || !pickingImage) {
                picker = null;
                callback.onReceiveValue(u != null && "content".equals(u.getScheme()) ? new Uri[]{u} : null);
                return;
            }
            new Thread(() -> {
                Uri photo;
                try { photo = PhotoProvider.prepare(this, u); }
                catch (IOException | RuntimeException e) { photo = null; }
                Uri ready = photo;
                runOnUiThread(() -> {
                    if (isDestroyed() || picker != callback) return;
                    picker = null;
                    if (ready == null) message("系统无法读取这张照片，请导出为 JPG 后重试。");
                    callback.onReceiveValue(ready == null ? null : new Uri[]{ready});
                });
            }).start();
        }
    }
    @Override public void onBackPressed() {
        web.evaluateJavascript("(()=>{const m=document.querySelector('dialog[open]');if(m){closeModal();return true;}if(typeof view!=='undefined'&&view!=='home'){navigate('home');return true;}return false;})()",
                answer -> { if (!"true".equals(answer)) finish(); });
    }
    @Override protected void onPause() {
        if (pending == null) web.evaluateJavascript("if(typeof stopListening==='function')stopListening();if(typeof stopScan==='function')stopScan();",null);
        narrator.stop();
        web.onPause(); super.onPause();
    }
    @Override protected void onStop() {
        if (pending != null) {
            pending.deny();
            pending = null;
        }
        super.onStop();
    }
    @Override protected void onResume() {
        super.onResume();
        web.onResume();
        resumeSchedule();
        if (LOCAL.equals(web.getUrl())) web.evaluateJavascript("window.MealReminders?.syncPermission()",null);
    }
    @Override protected void onDestroy() {
        narrator.close();
        cloudAssistant.close();
        inference.shutdownNow();
        if (picker != null) picker.onReceiveValue(null);
        web.destroy();
        if (isFinishing()) PhotoProvider.clear(this);
        super.onDestroy();
    }
}
