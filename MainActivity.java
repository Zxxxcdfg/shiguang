package cn.shiguang.kitchen;

import android.Manifest;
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
import java.util.Collections;

public final class MainActivity extends Activity {
    private static final String PC = "http://127.0.0.1:8000/";
    private static final String LOCAL = "https://appassets.androidplatform.net/";
    private static final int FILE = 31, MEDIA = 32;
    private WebView web;
    private ValueCallback<Uri[]> picker;
    private PermissionRequest pending;
    private String pendingResource;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(251,250,246));
        android.widget.FrameLayout frame = new android.widget.FrameLayout(this);
        frame.addView(web);
        frame.setBackgroundColor(Color.rgb(251,250,246));
        if (android.os.Build.VERSION.SDK_INT >= 30) {
            getWindow().getInsetsController().setSystemBarsAppearance(
                android.view.WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS |
                android.view.WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS,
                android.view.WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS |
                android.view.WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS);
        }
        frame.setOnApplyWindowInsetsListener((view, insets) -> {
            if (android.os.Build.VERSION.SDK_INT >= 35) {
                android.graphics.Insets bars = insets.getInsets(WindowInsets.Type.systemBars()
                        | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                view.setPadding(bars.left,bars.top,bars.right,bars.bottom);
            }
            return insets;
        });
        setContentView(frame);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        web.setWebViewClient(new WebViewClient() {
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
                    message("未连接电脑，已切换到手机独立菜单");
                    view.loadUrl(LOCAL);
                }
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> cb, FileChooserParams params) {
                if (picker != null) picker.onReceiveValue(null);
                picker=cb;
                Intent intent=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE);
                String[] types=params.getAcceptTypes();
                intent.setType(types.length>0 && types[0].startsWith("video/") ? "video/*" : "image/*");
                try { startActivityForResult(intent, FILE); }
                catch (ActivityNotFoundException e) { picker.onReceiveValue(null); picker=null; message("找不到文件选择器"); }
                return true;
            }
            @Override public void onPermissionRequest(PermissionRequest request) {
                Uri origin=request.getOrigin();
                if (!"http".equals(origin.getScheme()) || !"127.0.0.1".equals(origin.getHost()) ||
                        origin.getPort()!=8000 || request.getResources().length!=1 || pending!=null) {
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
        web.loadUrl(PC);
    }
    private void message(String message) {
        Toast.makeText(this,message,Toast.LENGTH_SHORT).show();
    }
    @Override public void onRequestPermissionsResult(int code, String[] names, int[] results) {
        super.onRequestPermissionsResult(code,names,results);
        if (code==MEDIA && pending!=null) {
            if (results.length==1 && results[0]==PackageManager.PERMISSION_GRANTED)
                pending.grant(new String[]{pendingResource});
            else pending.deny();
            pending=null;
        }
    }
    @Override protected void onActivityResult(int code,int result,Intent data) {
        super.onActivityResult(code,result,data);
        if (code==FILE && picker!=null) {
            Uri u=result==RESULT_OK && data!=null ? data.getData() : null;
            picker.onReceiveValue(u!=null && "content".equals(u.getScheme()) ? new Uri[]{u} : null);
            picker=null;
        }
    }
    @Override public void onBackPressed() {
        web.evaluateJavascript("(()=>{const m=document.querySelector('dialog[open]');if(m){closeModal();return true;}if(typeof view!=='undefined'&&view!=='home'){navigate('home');return true;}return false;})()",
                answer -> { if (!"true".equals(answer)) finish(); });
    }
    @Override protected void onPause() {
        web.evaluateJavascript("if(typeof stopListening==='function')stopListening();if(typeof stopScan==='function')stopScan();",null);
        web.onPause(); super.onPause();
    }
    @Override protected void onResume() { super.onResume(); web.onResume(); }
    @Override protected void onDestroy() { web.destroy(); super.onDestroy(); }
}
