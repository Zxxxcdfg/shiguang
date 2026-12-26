package cn.shiguang.kitchen;

import android.app.Activity;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import android.webkit.WebView;
import java.util.Locale;

// Ask the device for an installed offline Chinese voice only when the user taps Read.
final class Narrator {
    private final Activity activity;
    private final WebView web;
    private TextToSpeech engine;
    private String id, text;
    private boolean ready;

    Narrator(Activity activity, WebView web) {
        this.activity = activity;
        this.web = web;
    }

    String command(String data) {
        stop();
        if (data == null || data.isEmpty()) return "ok";
        int split = data.indexOf(':');
        if (split < 1 || split > 15 || !data.substring(0, split).matches("[0-9]+")
                || data.length() - split - 1 > TextToSpeech.getMaxSpeechInputLength()) return "error";
        id = data.substring(0, split);
        text = data.substring(split + 1);
        if (engine == null) {
            engine = new TextToSpeech(activity, status -> web.post(() -> init(status)));
        } else if (ready) speak();
        return "ok";
    }

    private void init(int status) {
        if (engine == null || activity.isDestroyed()) return;
        Voice chosen = null;
        int best = 0;
        java.util.Set<Voice> voices = status == TextToSpeech.SUCCESS ? engine.getVoices() : null;
        if (voices != null) {
            for (Voice v : voices) {
                Locale locale = v.getLocale();
                String lang = locale.getLanguage();
                if (v.isNetworkConnectionRequired() || !("zh".equals(lang) || "cmn".equals(lang))
                        || (v.getFeatures() != null && v.getFeatures().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED))) continue;
                int priority = "CN".equals(locale.getCountry()) ? 4 :
                        ("cmn".equals(lang) || locale.getCountry().isEmpty()) ? 3 :
                        "TW".equals(locale.getCountry()) ? 2 : 1;
                if (priority > best || (priority == best && v.getQuality() > chosen.getQuality())) {
                    chosen = v;
                    best = priority;
                }
            }
        }
        if (chosen == null || engine.setVoice(chosen) != TextToSpeech.SUCCESS) {
            finish(id, false);
            engine.shutdown();
            engine = null;
            return;
        }
        ready = true;
        engine.setOnUtteranceProgressListener(new UtteranceProgressListener() {
            @Override public void onStart(String token) { }
            @Override public void onDone(String token) { finish(token, true); }
            @Override public void onError(String token) { finish(token, false); }
            @Override public void onStop(String token, boolean interrupted) { finish(token, true); }
        });
        if (id != null) speak();
    }

    private void speak() {
        if (engine.speak(text, TextToSpeech.QUEUE_FLUSH, null, id) != TextToSpeech.SUCCESS) finish(id, false);
        text = null;
    }

    private void finish(String token, boolean success) {
        activity.runOnUiThread(() -> {
            if (token == null || !token.equals(id) || activity.isDestroyed()) return;
            id = text = null;
            if (MainActivity.LOCAL.equals(web.getUrl()))
                web.evaluateJavascript("window.LittleShi?.readDone('" + token + "'," + success + ")", null);
        });
    }

    void stop() {
        id = text = null;
        if (ready) engine.stop();
    }

    void close() {
        stop();
        if (engine != null) engine.shutdown();
        engine = null;
        ready = false;
    }
}
