package app.niskaram;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.widget.RemoteViews;

/** Small widget: the next prayer (adhan time) and a live countdown. */
public class NextPrayerWidget extends AppWidgetProvider {
    @Override
    public void onUpdate(Context ctx, AppWidgetManager m, int[] ids) {
        Widgets.Data d = Widgets.load(ctx);
        for (int id : ids) {
            RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.widget_next);
            if (d == null) {
                v.setTextViewText(R.id.wn_name, "SalahMate");
                v.setTextViewText(R.id.wn_time, "Open the app");
            } else {
                v.setTextViewText(R.id.wn_name, d.names[d.next]);
                v.setTextViewText(R.id.wn_time, "Adhan " + Widgets.time(d.nextAt));
                Widgets.countdown(v, R.id.wn_count, d.nextAt);
            }
            v.setOnClickPendingIntent(R.id.wn_root, Widgets.openApp(ctx));
            m.updateAppWidget(id, v);
        }
    }
}
