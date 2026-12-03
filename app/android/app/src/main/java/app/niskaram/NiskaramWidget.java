package app.niskaram;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.widget.RemoteViews;

/** "Today" widget: next prayer with a live countdown, progress ring, all times and the ayah of the day. */
public class NiskaramWidget extends AppWidgetProvider {
    @Override
    public void onUpdate(Context ctx, AppWidgetManager m, int[] ids) {
        Widgets.Data d = Widgets.load(ctx);
        for (int id : ids) {
            RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.widget_niskaram);
            if (d == null) {
                v.setTextViewText(R.id.w_next, "SalahMate");
                v.setTextViewText(R.id.w_time, "Open the app to load prayer times");
            } else {
                v.setTextViewText(R.id.w_next, d.names[d.next]);
                v.setTextViewText(R.id.w_time, Widgets.time(d.nextAt) + "  ·  in");
                Widgets.countdown(v, R.id.w_count, d.nextAt);
                v.setTextViewText(R.id.w_done, Widgets.doneCount(d) + "/5");
                StringBuilder all = new StringBuilder();
                for (int i = 0; i < 5; i++) {
                    if (i > 0) all.append("  ·  ");
                    all.append(d.done[i] ? "✓ " : "").append(d.names[i]).append(" ").append(Widgets.time(d.at[i]));
                }
                v.setTextViewText(R.id.w_all, all.toString());
                v.setTextViewText(R.id.w_ayah, "“" + d.raw.optString("ayah") + "” " + d.raw.optString("ayahRef"));
            }
            v.setOnClickPendingIntent(R.id.w_root, Widgets.openApp(ctx));
            m.updateAppWidget(id, v);
        }
        Widgets.scheduleNext(ctx);
    }
}
