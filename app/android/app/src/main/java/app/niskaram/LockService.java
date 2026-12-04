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
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import androidx.core.app.NotificationCompat;

/**
 * Runs on a child's phone while parental controls are on. Every second it checks the
 * parent's rules and the app in front; if that app is locked, the lock screen comes up.
 */
public class LockService extends Service {
    private static final String CHANNEL = "niskaram_lock";
    private final Handler handler = new Handler(Looper.getMainLooper());
    private String lastForeground = "";
    private boolean lastActive;

    /** Start or stop the service to match the saved rules (the parent's and the person's own). */
    static boolean anythingAhead(Context ctx, long now) {
        return LockRules.load(ctx, LockRules.PARENT).anythingAhead(now) || LockRules.load(ctx, LockRules.SELF).anythingAhead(now);
    }

    static void sync(Context ctx) {
        Intent i = new Intent(ctx, LockService.class);
        if (anythingAhead(ctx, System.currentTimeMillis())) {
            try { if (Build.VERSION.SDK_INT >= 26) ctx.startForegroundService(i); else ctx.startService(i); } catch (Exception ignored) { }
        } else {
            ctx.stopService(i);
            LockActivity.close(ctx);
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        NotificationManager nm = getSystemService(NotificationManager.class);
        if (Build.VERSION.SDK_INT >= 26) {
            nm.createNotificationChannel(new NotificationChannel(CHANNEL, "Salah lock", NotificationManager.IMPORTANCE_LOW));
        }
        boolean parent = LockRules.load(this, LockRules.PARENT).anythingAhead(System.currentTimeMillis());
        PendingIntent open = PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
        Notification n = new NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ic_stat_niskaram)
            .setContentTitle(parent ? "SalahMate parental controls are on" : "SalahMate Salah Lock is on")
            .setContentText(parent ? "Set up by your family. Apps lock at salah time until you pray." : "Your chosen apps lock at prayer time until you pray.")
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
            long now = System.currentTimeMillis();
            if (!anythingAhead(LockService.this, now)) { stopSelf(); LockActivity.close(LockService.this); return; }
            LockRules r = LockRules.active(LockService.this, now);
            boolean active = r != null;
            if (active) {
                String fg = foregroundApp();
                if (r.blocks(fg, LockService.this)) LockActivity.show(LockService.this, fg);
            } else if (lastActive) {
                LockActivity.close(LockService.this);
            }
            lastActive = active;
            handler.postDelayed(this, active ? 800 : 5000);
        }
    };

    private String foregroundApp() {
        if (!NiskaramNativePlugin.hasUsageAccess(this)) return null;
        UsageStatsManager usm = (UsageStatsManager) getSystemService(Context.USAGE_STATS_SERVICE);
        long now = System.currentTimeMillis();
        UsageEvents events = usm.queryEvents(now - 10000, now);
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
