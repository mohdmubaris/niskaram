package app.niskaram;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.SystemClock;
import android.widget.RemoteViews;
import java.text.DateFormat;
import java.util.Date;
import org.json.JSONArray;
import org.json.JSONObject;

/** Shared data and refresh logic for all SalahMate home-screen widgets. */
class Widgets {
    static final Class<?>[] PROVIDERS = { NiskaramWidget.class, NextPrayerWidget.class, TimesWidget.class, QiblaWidget.class, QuoteWidget.class };

    /** Today's data as last saved by the app. Times are shifted forward to today if the app hasn't been opened. */
    static class Data {
        JSONObject raw;
        String[] keys = new String[5], names = new String[5];
        long[] at = new long[5];
        boolean[] done = new boolean[5];
        int next = 0;
        long nextAt;
        boolean stale;
    }

    static Data load(Context ctx) {
        String s = ctx.getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE).getString("widget", null);
        if (s == null) return null;
        try {
            Data d = new Data();
            d.raw = new JSONObject(s);
            JSONArray times = d.raw.getJSONArray("times");
            long now = System.currentTimeMillis();
            long first = times.getJSONObject(0).getLong("at");
            long shift = 0;
            while (first + shift + 20 * 3600000L < now) shift += 86400000L;
            d.stale = shift > 0;
            for (int i = 0; i < 5 && i < times.length(); i++) {
                JSONObject t = times.getJSONObject(i);
                d.keys[i] = t.optString("key");
                d.names[i] = t.optString("name");
                d.at[i] = t.getLong("at") + shift;
                d.done[i] = !d.stale && t.optBoolean("done");
            }
            d.next = -1;
            for (int i = 0; i < 5; i++) if (d.at[i] > now) { d.next = i; break; }
            if (d.next < 0) { d.next = 0; d.nextAt = d.at[0] + 86400000L; } else d.nextAt = d.at[d.next];
            return d;
        } catch (Exception e) {
            return null;
        }
    }

    static String time(long ms) {
        return DateFormat.getTimeInstance(DateFormat.SHORT).format(new Date(ms));
    }

    static int doneCount(Data d) {
        int n = 0;
        for (boolean b : d.done) if (b) n++;
        return n;
    }

    /** Live countdown to the next prayer, ticking on its own without waking the app. */
    static void countdown(RemoteViews v, int id, long at) {
        long base = SystemClock.elapsedRealtime() + (at - System.currentTimeMillis());
        v.setChronometer(id, base, null, true);
        v.setChronometerCountDown(id, true);
    }

    static PendingIntent openApp(Context ctx) {
        Intent open = new Intent(ctx, MainActivity.class);
        return PendingIntent.getActivity(ctx, 0, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    static void refreshAll(Context ctx) {
        AppWidgetManager m = AppWidgetManager.getInstance(ctx);
        for (Class<?> c : PROVIDERS) {
            int[] ids = m.getAppWidgetIds(new ComponentName(ctx, c));
            if (ids.length == 0) continue;
            Intent i = new Intent(ctx, c).setAction(AppWidgetManager.ACTION_APPWIDGET_UPDATE).putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids);
            ctx.sendBroadcast(i);
        }
        scheduleNext(ctx);
    }

    /** Refresh again right after the next prayer starts so "next prayer" moves on. */
    static void scheduleNext(Context ctx) {
        Data d = load(ctx);
        if (d == null) return;
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        Intent i = new Intent(ctx, BootReceiver.class).setAction("app.niskaram.WIDGET_TICK");
        PendingIntent pi = PendingIntent.getBroadcast(ctx, 41, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        try { am.set(AlarmManager.RTC, d.nextAt + 30000, pi); } catch (Exception ignored) { }
    }
}
