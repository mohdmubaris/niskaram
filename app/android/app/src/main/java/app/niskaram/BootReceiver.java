package app.niskaram;

import android.appwidget.AppWidgetManager;
import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;

/** Restores parental controls and widgets after a restart or update, and moves widgets on at each prayer. */
public class BootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context ctx, Intent intent) {
        if (!"app.niskaram.WIDGET_TICK".equals(intent.getAction())) LockService.sync(ctx);
        AppWidgetManager m = AppWidgetManager.getInstance(ctx);
        for (Class<?> c : Widgets.PROVIDERS) {
            int[] ids = m.getAppWidgetIds(new ComponentName(ctx, c));
            if (ids.length > 0) ctx.sendBroadcast(new Intent(ctx, c).setAction(AppWidgetManager.ACTION_APPWIDGET_UPDATE).putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids));
        }
        Widgets.scheduleNext(ctx);
    }
}
