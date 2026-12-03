package app.niskaram;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import androidx.annotation.NonNull;
import androidx.core.app.NotificationCompat;
import com.capacitorjs.plugins.pushnotifications.MessagingService;
import com.google.firebase.messaging.RemoteMessage;
import java.util.Map;
import org.json.JSONObject;

/**
 * Family push messages (reminders, unlock requests, answers). Shown as a heads-up
 * notification with answer buttons; a tapped button opens SalahMate, which sends the answer.
 */
public class PushService extends MessagingService {
    static final String CHANNEL = "family";
    static final String PREFS = "niskaram_push";

    @Override
    public void onMessageReceived(@NonNull RemoteMessage msg) {
        Map<String, String> d = msg.getData();
        if (d.containsKey("kind")) show(this, d);
        super.onMessageReceived(msg);
    }

    static void show(Context ctx, Map<String, String> d) {
        NotificationManager nm = ctx.getSystemService(NotificationManager.class);
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel ch = new NotificationChannel(CHANNEL, "Family reminders", NotificationManager.IMPORTANCE_HIGH);
            ch.setDescription("Reminders, answers and unlock requests from your family");
            ch.setLockscreenVisibility(android.app.Notification.VISIBILITY_PUBLIC);
            nm.createNotificationChannel(ch);
        }
        String kind = d.get("kind");
        int nid = (kind + d.get("id")).hashCode();
        NotificationCompat.Builder b = new NotificationCompat.Builder(ctx, CHANNEL)
            .setSmallIcon(R.drawable.ic_stat_niskaram)
            .setColor(0xFF22A56C)
            .setContentTitle(d.get("title"))
            .setContentText(d.get("body"))
            .setStyle(new NotificationCompat.BigTextStyle().bigText(d.get("body")))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_REMINDER)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setAutoCancel(true)
            .setContentIntent(intent(ctx, d, "open", nid, 0));
        if ("nudge".equals(kind)) {
            b.addAction(0, "✅ Already prayed", intent(ctx, d, "prayed", nid, 1));
            b.addAction(0, "🕌 Going now", intent(ctx, d, "going", nid, 2));
            b.addAction(0, "🤲 Make dua for me", intent(ctx, d, "dua", nid, 3));
        } else if ("request".equals(kind)) {
            b.addAction(0, "✅ Allow", intent(ctx, d, "approve", nid, 1));
            b.addAction(0, "✋ Not now", intent(ctx, d, "deny", nid, 2));
        }
        nm.notify(nid, b.build());
    }

    private static PendingIntent intent(Context ctx, Map<String, String> d, String action, int nid, int req) {
        Intent i = new Intent(ctx, MainActivity.class);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        i.putExtra("sm_action", action);
        i.putExtra("sm_kind", d.get("kind"));
        i.putExtra("sm_fid", d.get("fid"));
        i.putExtra("sm_id", d.get("id"));
        i.putExtra("sm_nid", nid);
        return PendingIntent.getActivity(ctx, nid * 8 + req, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    /** Called when the app is opened from a notification button; JS picks it up with takePushAction(). */
    static void rememberAction(Context ctx, Intent i) {
        if (i == null || !i.hasExtra("sm_action")) return;
        try {
            JSONObject o = new JSONObject();
            o.put("action", i.getStringExtra("sm_action"));
            o.put("kind", i.getStringExtra("sm_kind"));
            o.put("fid", i.getStringExtra("sm_fid"));
            o.put("id", i.getStringExtra("sm_id"));
            o.put("at", System.currentTimeMillis());
            ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString("action", o.toString()).apply();
            ctx.getSystemService(NotificationManager.class).cancel(i.getIntExtra("sm_nid", 0));
        } catch (Exception ignored) { }
        i.removeExtra("sm_action");
    }
}
