package app.niskaram;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.app.usage.UsageEvents;
import android.app.usage.UsageStatsManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import androidx.core.app.NotificationCompat;

/**
 * Keeps the parental lock in force: while active, if the child opens another app
 * (detected with usage access) the lock screen is brought back on top.
 */
public class LockService extends Service {
    static final String PREFS = "niskaram_lock";
    private static final String CHANNEL = "niskaram_lock";
    private final Handler handler = new Handler(Looper.getMainLooper());
    private String lastForeground = "";

    static void start(Context ctx, long until, String reason) {
        ctx.getSharedPreferences(PREFS, MODE_PRIVATE).edit().putLong("until", until).putString("reason", reason).apply();
        Intent i = new Intent(ctx, LockService.class);
        if (Build.VERSION.SDK_INT >= 26) ctx.startForegroundService(i); else ctx.startService(i);
        LockActivity.show(ctx);
    }

    static void stop(Context ctx) {
        ctx.getSharedPreferences(PREFS, MODE_PRIVATE).edit().remove("until").apply();
        ctx.stopService(new Intent(ctx, LockService.class));
        ctx.sendBroadcast(new Intent(LockActivity.ACTION_FINISH).setPackage(ctx.getPackageName()));
    }

    static long until(Context ctx) {
        return ctx.getSharedPreferences(PREFS, MODE_PRIVATE).getLong("until", 0);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        NotificationManager nm = getSystemService(NotificationManager.class);
        if (Build.VERSION.SDK_INT >= 26) {
            nm.createNotificationChannel(new NotificationChannel(CHANNEL, "Screen time lock", NotificationManager.IMPORTANCE_LOW));
        }
        PendingIntent open = PendingIntent.getActivity(this, 0, new Intent(this, LockActivity.class), PendingIntent.FLAG_IMMUTABLE);
        Notification n = new NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ic_stat_niskaram)
            .setContentTitle(getSharedPreferences(PREFS, MODE_PRIVATE).getString("reason", "Time for salah"))
            .setContentText("Screen time lock set by your parent")
            .setOngoing(true)
            .setContentIntent(open)
            .build();
        if (Build.VERSION.SDK_INT >= 34) startForeground(7, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
        else startForeground(7, n);
        handler.removeCallbacksAndMessages(null);
        handler.post(tick);
        return START_STICKY;
    }

    private final Runnable tick = new Runnable() {
        @Override
        public void run() {
            if (System.currentTimeMillis() >= until(LockService.this)) {
                stop(LockService.this);
                return;
            }
            String fg = foregroundApp();
            if (fg != null && !fg.equals(getPackageName())) LockActivity.show(LockService.this);
            handler.postDelayed(this, 1000);
        }
    };

    private String foregroundApp() {
        if (!NiskaramNativePlugin.hasUsageAccess(this)) return null;
        UsageStatsManager usm = (UsageStatsManager) getSystemService(Context.USAGE_STATS_SERVICE);
        long now = System.currentTimeMillis();
        UsageEvents events = usm.queryEvents(now - 5000, now);
        UsageEvents.Event e = new UsageEvents.Event();
        while (events.hasNextEvent()) {
            events.getNextEvent(e);
            if (e.getEventType() == UsageEvents.Event.ACTIVITY_RESUMED) lastForeground = e.getPackageName();
        }
        return lastForeground;
    }

    @Override
    public void onDestroy() {
        handler.removeCallbacksAndMessages(null);
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) { return null; }
}
