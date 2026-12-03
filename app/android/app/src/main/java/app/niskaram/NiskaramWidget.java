package app.niskaram;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;
import java.text.DateFormat;
import java.util.Date;
import org.json.JSONArray;
import org.json.JSONObject;

/** Home-screen widget: next prayer, today's progress and the ayah of the day. */
public class NiskaramWidget extends AppWidgetProvider {

    static void refreshAll(Context ctx) {
        AppWidgetManager m = AppWidgetManager.getInstance(ctx);
        int[] ids = m.getAppWidgetIds(new ComponentName(ctx, NiskaramWidget.class));
        for (int id : ids) update(ctx, m, id);
    }

    @Override
    public void onUpdate(Context ctx, AppWidgetManager m, int[] ids) {
        for (int id : ids) update(ctx, m, id);
    }

    static void update(Context ctx, AppWidgetManager m, int id) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.widget_niskaram);
        String raw = ctx.getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE).getString("widget", null);
        DateFormat tf = DateFormat.getTimeInstance(DateFormat.SHORT);
        try {
            if (raw == null) throw new Exception("no data");
            JSONObject d = new JSONObject(raw);
            JSONArray times = d.getJSONArray("times");
            long now = System.currentTimeMillis();
            String nextName = null; long nextAt = 0;
            StringBuilder all = new StringBuilder();
            for (int i = 0; i < times.length(); i++) {
                JSONObject t = times.getJSONObject(i);
                long at = t.getLong("at");
                // stored times are for the day they were saved; shift forward to today if stale
                while (at + 86400000L < now) at += 86400000L;
                if (nextName == null && at > now) { nextName = t.getString("name"); nextAt = at; }
                if (i > 0) all.append("  ·  ");
                all.append(t.getString("name")).append(" ").append(tf.format(new Date(at)));
            }
            if (nextName == null) {
                JSONObject f = times.getJSONObject(0);
                nextName = f.getString("name");
                nextAt = f.getLong("at");
                while (nextAt < now) nextAt += 86400000L;
            }
            long mins = Math.max(0, (nextAt - now) / 60000);
            v.setTextViewText(R.id.w_next, nextName);
            v.setTextViewText(R.id.w_time, tf.format(new Date(nextAt)) + "  ·  in " + (mins >= 60 ? (mins / 60) + "h " + (mins % 60) + "m" : mins + "m"));
            v.setTextViewText(R.id.w_done, d.optInt("done", 0) + "/5");
            v.setTextViewText(R.id.w_all, all.toString());
            v.setTextViewText(R.id.w_ayah, "“" + d.optString("ayah") + "” " + d.optString("ayahRef"));
        } catch (Exception e) {
            v.setTextViewText(R.id.w_next, "Niskaram");
            v.setTextViewText(R.id.w_time, "Open the app to load prayer times");
        }
        Intent open = new Intent(ctx, MainActivity.class);
        v.setOnClickPendingIntent(R.id.w_root, PendingIntent.getActivity(ctx, 0, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        m.updateAppWidget(id, v);
    }
}
