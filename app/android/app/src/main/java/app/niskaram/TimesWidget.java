package app.niskaram;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.graphics.Typeface;
import android.widget.RemoteViews;
import org.json.JSONObject;

/** Prayer times list with done ticks, plus location, weather and the Hijri date. */
public class TimesWidget extends AppWidgetProvider {
    private static final int[] NAMES = { R.id.wt_n0, R.id.wt_n1, R.id.wt_n2, R.id.wt_n3, R.id.wt_n4 };
    private static final int[] TIMES = { R.id.wt_t0, R.id.wt_t1, R.id.wt_t2, R.id.wt_t3, R.id.wt_t4 };

    @Override
    public void onUpdate(Context ctx, AppWidgetManager m, int[] ids) {
        Widgets.Data d = Widgets.load(ctx);
        for (int id : ids) {
            RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.widget_times);
            if (d == null) {
                v.setTextViewText(R.id.wt_place, "SalahMate · open the app to load times");
            } else {
                String city = d.raw.optString("city");
                v.setTextViewText(R.id.wt_place, "📍 " + (city.isEmpty() ? "Your location" : city));
                v.setTextViewText(R.id.wt_hijri, d.raw.optString("hijri"));
                JSONObject w = d.raw.optJSONObject("weather");
                v.setTextViewText(R.id.wt_weather, w == null ? "" : w.optString("icon") + " " + w.optInt("temp") + "°");
                for (int i = 0; i < 5; i++) {
                    boolean next = i == d.next && d.nextAt == d.at[i];
                    v.setTextViewText(NAMES[i], (d.done[i] ? "✓ " : next ? "➜ " : "") + d.names[i]);
                    v.setTextViewText(TIMES[i], Widgets.time(d.at[i]));
                    int c = next ? 0xFFFFFFFF : d.done[i] ? 0xFFB5F0CF : 0xD9FFFFFF;
                    v.setTextColor(NAMES[i], c);
                    v.setTextColor(TIMES[i], c);
                }
            }
            v.setOnClickPendingIntent(R.id.wt_root, Widgets.openApp(ctx));
            m.updateAppWidget(id, v);
        }
    }
}
