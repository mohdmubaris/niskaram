package app.niskaram;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.widget.RemoteViews;

/** Daily quote: the ayah of the day and a shukr reminder. */
public class QuoteWidget extends AppWidgetProvider {
    @Override
    public void onUpdate(Context ctx, AppWidgetManager m, int[] ids) {
        Widgets.Data d = Widgets.load(ctx);
        for (int id : ids) {
            RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.widget_quote);
            if (d == null) {
                v.setTextViewText(R.id.wqu_text, "Open SalahMate to get the ayah of the day.");
            } else {
                v.setTextViewText(R.id.wqu_text, "“" + d.raw.optString("ayah") + "”");
                v.setTextViewText(R.id.wqu_ref, d.raw.optString("ayahRef"));
                v.setTextViewText(R.id.wqu_shukr, "💚 " + d.raw.optString("shukr"));
            }
            v.setOnClickPendingIntent(R.id.wqu_root, Widgets.openApp(ctx));
            m.updateAppWidget(id, v);
        }
    }
}
