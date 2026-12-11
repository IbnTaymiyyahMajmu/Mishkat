package io.github.ibntaymiyyahmajmu.mishkat;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.res.Resources;
import android.os.Build;
import android.view.View;
import android.widget.RemoteViews;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * The lamp on the home screen.
 *
 * <p>Today's ayah — the one the home page opens with — in its Arabic, the
 * state of mind it is offered for, and the place the reader stopped, each a
 * tap away from being read. The twelve ayat are in the app
 * (res/values/lamp_ayat.xml, written by scripts/build-lamp-ayat.mjs), so the
 * lamp needs no connection and turns over by itself at midnight — the same
 * midnight the site counts days from, UTC's, so that the home screen and the
 * home page never show different ayat.
 *
 * <p>What only the page knows — the reader's place, and how their language
 * says things — the page tells {@link Shell} whenever it changes (the site's
 * LampFeed), and Shell keeps it here. A lamp put on the home screen before the
 * app has ever been opened shows the ayah, in English words, and "Begin
 * reading".
 *
 * <p>It is drawn in the reader's light: the paper of dawn and day, the dark of
 * evening and night.
 */
public class LampWidget extends AppWidgetProvider {

    static final String PREFERENCES = "lamp";
    static final String FEED = "feed";
    static final String EXTRA_PATH = "io.github.ibntaymiyyahmajmu.mishkat.PATH";
    private static final String TURN = "io.github.ibntaymiyyahmajmu.mishkat.LAMP_TURN";
    private static final long DAY_MS = 86_400_000L;

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        for (int id : ids) manager.updateAppWidget(id, draw(context));
        scheduleMidnight(context);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        String action = intent.getAction();
        if (TURN.equals(action) || Intent.ACTION_TIME_CHANGED.equals(action) || Intent.ACTION_TIMEZONE_CHANGED.equals(action)) {
            refresh(context);
        }
    }

    @Override
    public void onDisabled(Context context) {
        AlarmManager alarms = context.getSystemService(AlarmManager.class);
        if (alarms != null) alarms.cancel(turn(context));
    }

    /** Draws every lamp on the home screen again: the page has said something new, or the day has turned. */
    static void refresh(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, LampWidget.class));
        if (ids.length == 0) return;
        RemoteViews views = draw(context);
        for (int id : ids) manager.updateAppWidget(id, views);
        scheduleMidnight(context);
    }

    /** Keeps what the page said, and draws the lamps with it. */
    static void feed(Context context, String json) {
        prefs(context).edit().putString(FEED, json).apply();
        refresh(context);
    }

    /** Whether the launcher can be asked for a lamp, and there is not one on the home screen already. */
    static boolean canPin(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return false;
        AppWidgetManager manager = context.getSystemService(AppWidgetManager.class);
        return manager != null && manager.isRequestPinAppWidgetSupported()
            && manager.getAppWidgetIds(new ComponentName(context, LampWidget.class)).length == 0;
    }

    /** Asks the launcher to put a lamp on the home screen; it shows its own sheet for the reader to place it. */
    static void pin(Context context) {
        if (!canPin(context)) return;
        AppWidgetManager manager = context.getSystemService(AppWidgetManager.class);
        manager.requestPinAppWidget(new ComponentName(context, LampWidget.class), null, null);
    }

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE);
    }

    private static RemoteViews draw(Context context) {
        Resources res = context.getResources();
        String[] keys = res.getStringArray(R.array.lamp_keys);
        String[] ayat = res.getStringArray(R.array.lamp_ayat);
        int today = (int) Math.floorMod(System.currentTimeMillis() / DAY_MS, (long) keys.length);
        String key = keys[today];

        JSONObject feed = null;
        try {
            String saved = prefs(context).getString(FEED, null);
            if (saved != null) feed = new JSONObject(saved);
        } catch (Exception ignored) {
            // a feed that cannot be read is as good as none
        }

        String light = feed != null ? feed.optString("light", "evening") : "evening";
        boolean paper = "day".equals(light) || "dawn".equals(light);
        JSONObject words = feed != null ? feed.optJSONObject("words") : null;
        JSONArray themes = feed != null ? feed.optJSONArray("themes") : null;
        JSONArray surahs = feed != null ? feed.optJSONArray("surahs") : null;
        JSONObject place = feed != null ? feed.optJSONObject("place") : null;

        String todayWord = words != null ? words.optString("today", "Today’s ayah") : "Today’s ayah";
        String theme = themes != null && themes.length() > today ? themes.optString(today, "") : "";
        String surahName = surahs != null && surahs.length() > today ? surahs.optString(today, "") : "";

        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.lamp_widget);
        views.setInt(R.id.lamp_root, "setBackgroundResource", background(light));
        int ink = context.getColor(paper ? R.color.lamp_paper_ink : R.color.lamp_dark_ink);
        int gold = context.getColor(paper ? R.color.lamp : R.color.lamp_lit);
        views.setImageViewResource(R.id.lamp_icon, paper ? R.drawable.lamp : R.drawable.lamp_lit);

        views.setTextViewText(R.id.lamp_kicker, theme.isEmpty() ? todayWord : todayWord + " · " + theme);
        views.setTextColor(R.id.lamp_kicker, gold);
        views.setTextViewText(R.id.lamp_ayah, ayat[today]);
        views.setTextColor(R.id.lamp_ayah, ink);
        views.setTextViewText(R.id.lamp_ref, surahName.isEmpty() ? key : surahName + " " + key);
        views.setTextColor(R.id.lamp_ref, gold);

        String surah = key.split(":")[0];
        views.setOnClickPendingIntent(R.id.lamp_today, open(context, 1, "/read/" + surah + "/#" + key));

        String go;
        String path;
        if (place != null && place.optInt("surah", 0) > 0) {
            String placeKey = place.optString("key", place.optInt("surah") + ":1");
            go = (words != null ? words.optString("continue", "Continue reading") : "Continue reading")
                + "  ·  " + place.optString("name", "") + " " + placeKey;
            path = "/read/" + place.optInt("surah") + "/#" + placeKey;
        } else {
            go = words != null ? words.optString("start", "Begin reading") : "Begin reading";
            path = "/";
        }
        views.setTextViewText(R.id.lamp_continue, go);
        views.setTextColor(R.id.lamp_continue, ink);
        views.setInt(R.id.lamp_rule, "setBackgroundColor", (gold & 0x00FFFFFF) | 0x55000000);
        views.setOnClickPendingIntent(R.id.lamp_continue, open(context, 2, path));
        views.setViewVisibility(R.id.lamp_continue, View.VISIBLE);
        return views;
    }

    private static int background(String light) {
        switch (light) {
            case "dawn": return R.drawable.lamp_widget_dawn;
            case "day": return R.drawable.lamp_widget_day;
            case "night": return R.drawable.lamp_widget_night;
            default: return R.drawable.lamp_widget_evening;
        }
    }

    /** Opens the app at a page of the site: MainActivity reads the path. */
    private static PendingIntent open(Context context, int code, String path) {
        Intent intent = new Intent(context, MainActivity.class)
            .setAction(Intent.ACTION_VIEW)
            .putExtra(EXTRA_PATH, path)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(context, code, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static PendingIntent turn(Context context) {
        Intent intent = new Intent(context, LampWidget.class).setAction(TURN);
        return PendingIntent.getBroadcast(context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /**
     * Wakes the lamp just after the next midnight, UTC, to turn the page. An
     * inexact alarm, which needs no permission: a few minutes late is no harm,
     * and the hourly update in lamp_widget_info.xml catches it if it is missed.
     */
    private static void scheduleMidnight(Context context) {
        AlarmManager alarms = context.getSystemService(AlarmManager.class);
        if (alarms == null) return;
        long next = (System.currentTimeMillis() / DAY_MS + 1) * DAY_MS + 30_000L;
        alarms.set(AlarmManager.RTC, next, turn(context));
    }
}
