package cn.shiguang.kitchen;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.time.Instant;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Random;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

public final class Reminders extends BroadcastReceiver {
    static final String CHANNEL = "meal_times";
    private static final int BASE = 610;
    private static final String[] TITLES = {"早安，吃早餐啦", "午餐时间", "午后小憩", "晚餐时间"};
    private static final int FLAGS = PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT;
    private static final Random RANDOM = new Random();
    private static final List<List<String>> lines = new ArrayList<>();

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(CHANNEL, Context.MODE_PRIVATE);
    }

    static boolean available(Context c) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        NotificationChannel channel = nm.getNotificationChannel(CHANNEL);
        return nm.areNotificationsEnabled() &&
                (channel == null || channel.getImportance() != NotificationManager.IMPORTANCE_NONE);
    }

    static boolean enabled(JSONObject cfg) {
        JSONArray slots = cfg.optJSONArray("slots");
        if (slots != null) for (int i = 0; i < slots.length(); i++)
            if (slots.optJSONObject(i).optBoolean("on")) return true;
        return false;
    }

    static JSONObject config(Context c) throws JSONException {
        return new JSONObject(prefs(c).getString("config", "{}"));
    }

    static JSONObject state(Context c) throws JSONException {
        JSONObject result = new JSONObject();
        result.put("config", config(c));
        result.put("allowed", available(c));
        result.put("asked", prefs(c).getBoolean("asked", false));
        return result;
    }

    static ReminderPlan plan(JSONObject cfg, int id) throws JSONException {
        if (!cfg.has("slots")) return null;
        JSONObject slot = cfg.getJSONArray("slots").getJSONObject(id);
        if (!slot.getBoolean("on")) return null;
        return new ReminderPlan(slot.getInt("start"), slot.getInt("end"), cfg.getInt("days"),
                cfg.getInt("quietFrom"), cfg.getInt("quietTo"));
    }

    private static void validateTone(String tone) throws JSONException {
        if (!"全部".equals(tone) && !"温柔".equals(tone) && !"俏皮".equals(tone) && !"简短".equals(tone))
            throw new JSONException("tone");
    }

    static void validate(JSONObject cfg) throws JSONException {
        validateTone(cfg.optString("tone","全部"));
        if (cfg.getJSONArray("slots").length() != TITLES.length) throw new JSONException("slots");
        for (int i = 0; i < TITLES.length; i++) plan(cfg, i);
    }

    static void save(Context c, JSONObject cfg, boolean asked) throws JSONException {
        validate(cfg);
        JSONObject old = config(c);
        SharedPreferences.Editor edit = prefs(c).edit().putString("config", cfg.toString());
        if (old.has("slots")) for (int id = 0; id < TITLES.length; id++) {
            if (!old.getJSONArray("slots").get(id).toString().equals(cfg.getJSONArray("slots").get(id).toString())
                    || old.optInt("days") != cfg.optInt("days")
                    || old.optInt("quietFrom") != cfg.optInt("quietFrom") || old.optInt("quietTo") != cfg.optInt("quietTo")) {
                edit.remove("next"+id).remove("snooze"+id);
                c.getSystemService(NotificationManager.class).cancel(BASE+id);
            }
        }
        if (asked) edit.putBoolean("asked", true);
        edit.apply();
        refresh(c, false);
    }

    static String phrase(Context c, int pool, boolean preview, String tone) throws IOException, JSONException {
        validateTone(tone);
        if (pool < 0 || pool > 4) throw new JSONException("pool");
        if (lines.isEmpty()) {
            try (BufferedReader reader = new BufferedReader(new InputStreamReader(
                    c.getAssets().open("reminders.txt"), "UTF-8"))) {
                List<String> group = new ArrayList<>();
                for (String s; (s = reader.readLine()) != null;) {
                    if (s.trim().isEmpty()) {
                        lines.add(group);
                        group = new ArrayList<>();
                    } else group.add(s.trim());
                }
                lines.add(group);
            }
        }
        boolean mixed = pool == 4 && !preview;
        List<String> group = new ArrayList<>(lines.get(mixed ? 2 : pool));
        if (mixed) group.addAll(lines.get(4));
        SharedPreferences p = prefs(c);
        if (!"全部".equals(tone)) group.removeIf(s -> !s.startsWith(tone + "|"));
        String key = (preview ? "sample" : "bag") + pool + tone;
        JSONArray queue = new JSONArray(p.getString(key, "[]"));
        if (queue.length() == 0 || queue.optInt(0, -1) >= group.size())
            queue = new JSONArray(ReminderPlan.refill(group.size(), p.getInt(key+"last",-1), RANDOM));
        int index = queue.getInt(0);
        queue.remove(0);
        p.edit().putInt(key+"last",index).putString(key, queue.toString()).apply();
        String line = group.get(index);
        return line.substring(line.indexOf('|') + 1);
    }

    private static PendingIntent broadcast(Context c, int id, String action, long time) {
        Intent i = new Intent(c, Reminders.class).setAction(action).putExtra("slot", id).putExtra("at",time);
        return PendingIntent.getBroadcast(c, BASE+id, i, FLAGS);
    }

    private static ZonedDateTime local(long time) {
        return Instant.ofEpochMilli(time).atZone(java.time.ZoneId.systemDefault());
    }

    private static void schedule(Context c, int id, long time) {
        SharedPreferences p = prefs(c);
        p.edit().putLong("next"+id, time).apply();
        AlarmManager am = c.getSystemService(AlarmManager.class);
        PendingIntent pi = broadcast(c,id,"deliver",time);
        if (time == 0) am.cancel(pi);
        else am.setWindow(AlarmManager.RTC_WAKEUP, time, 600000L, pi);
    }

    static void refresh(Context c, boolean reset) throws JSONException {
        JSONObject cfg = config(c);
        SharedPreferences p = prefs(c);
        ZonedDateTime now = ZonedDateTime.now();
        for (int id = 0; id < TITLES.length; id++) {
            ReminderPlan rule = plan(cfg,id);
            if (rule == null || !available(c)) {
                schedule(c,id,0);
                c.getSystemService(NotificationManager.class).cancel(BASE+id);
                continue;
            }
            long at = p.getLong("next"+id,0);
            String done = p.getString("done"+id,"");
            boolean snooze = p.getLong("snooze"+id,0) == at && at > 0;
            if (reset || at == 0 || !rule.includes(local(at)) ||
                    (at <= System.currentTimeMillis() && (!rule.includes(now) ||
                    !local(at).toLocalDate().equals(now.toLocalDate())))) {
                at = rule.next(now, done, RANDOM);
            } else if (snooze && !local(at).toLocalDate().toString().equals(done)) {
                at = rule.next(now, done, RANDOM);
            }
            schedule(c,id,at);
        }
    }

    static void skip(Context c, int id) throws JSONException {
        if (id < 0 || id >= TITLES.length) return;
        prefs(c).edit().putString("done"+id, ZonedDateTime.now().toLocalDate().toString())
                .remove("snooze"+id).apply();
        c.getSystemService(NotificationManager.class).cancel(BASE+id);
        schedule(c,id,0);
        refresh(c,false);
    }

    private static void notifyUser(Context c, int id, long at, boolean again, ReminderPlan rule)
            throws IOException, JSONException {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        nm.createNotificationChannel(new NotificationChannel(CHANNEL,"温馨提醒",NotificationManager.IMPORTANCE_DEFAULT));
        // Cycle through the entire afternoon pool before repeating a line.
        JSONObject cfg = config(c);
        int pool = id == 2 && cfg.optBoolean("coffee") ? 4 : id;
        String line = phrase(c,pool,false,cfg.optString("tone","全部"));
        Intent open = new Intent(c, MainActivity.class).setAction("meal").putExtra("slot",id)
                .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        Notification.Builder b = new Notification.Builder(c,CHANNEL)
                .setSmallIcon(c.getResources().getIdentifier("notification","drawable",c.getPackageName()))
                .setContentTitle(TITLES[id]).setContentText(line)
                .setStyle(new Notification.BigTextStyle().bigText(line))
                .setCategory(Notification.CATEGORY_REMINDER).setAutoCancel(true)
                .setColor(0xff39664e).setVisibility(Notification.VISIBILITY_PRIVATE)
                .setContentIntent(PendingIntent.getActivity(c,BASE+id,open,FLAGS))
                .addAction(new Notification.Action.Builder(null, id==2?"今天跳过":"吃过了",
                        broadcast(c,id,"skip",at)).build());
        ZonedDateTime now = ZonedDateTime.now();
        if (!again && rule.includes(now.plusMinutes(10)) && rule.includes(now.plusMinutes(20))) {
            b.addAction(new Notification.Action.Builder(null,"稍后提醒",broadcast(c,id,"later",at)).build());
        }
        b.addAction(new Notification.Action.Builder(null,"关闭此类",broadcast(c,id,"off",at)).build());
        int minute = now.getHour()*60 + now.getMinute();
        int until = minute;
        while (rule.allowed(until)) until++;
        b.setTimeoutAfter(Math.max(1000,(until-minute)*60000L - now.getSecond()*1000L));
        nm.notify(BASE+id,b.build());
    }

    @Override public void onReceive(Context c, Intent intent) {
        try {
            String action = intent.getAction();
            int id = intent.getIntExtra("slot",-1);
            if (id < 0 || id >= TITLES.length) {
                refresh(c, Intent.ACTION_TIME_CHANGED.equals(action) || Intent.ACTION_TIMEZONE_CHANGED.equals(action));
                return;
            }
            JSONObject cfg = config(c);
            ReminderPlan rule = plan(cfg,id);
            if (rule == null) return;
            long at = intent.getLongExtra("at",0);
            SharedPreferences p = prefs(c);
            ZonedDateTime now = ZonedDateTime.now();
            String today = now.toLocalDate().toString();
            if ("deliver".equals(action)) {
                if (at <= 0 || at != p.getLong("next"+id,0)) return;
                boolean again = at == p.getLong("snooze"+id,0);
                boolean due = available(c) && rule.includes(now) && now.toLocalDate().equals(local(at).toLocalDate())
                        && (again || !today.equals(p.getString("done"+id,"")));
                p.edit().remove("next"+id).remove("snooze"+id).apply();
                if (due) {
                    p.edit().putString("done"+id,today).apply();
                    notifyUser(c,id,at,again,rule);
                }
                refresh(c,false);
            } else if ("off".equals(action)) {
                cfg.getJSONArray("slots").getJSONObject(id).put("on",false);
                save(c,cfg,false);
            } else if ("later".equals(action) && rule.includes(now.plusMinutes(10)) &&
                    local(at).toLocalDate().equals(now.toLocalDate())) {
                long later = now.plusMinutes(10).toInstant().toEpochMilli();
                p.edit().putLong("snooze"+id,later).apply();
                schedule(c,id,later);
                c.getSystemService(NotificationManager.class).cancel(BASE+id);
            } else if ("skip".equals(action) || "later".equals(action)) {
                c.getSystemService(NotificationManager.class).cancel(BASE+id);
            }
        } catch (JSONException | IOException | IllegalArgumentException e) {
            android.util.Log.w("ShiGuang","提醒安排失败，请重新保存时段");
        }
    }
}
