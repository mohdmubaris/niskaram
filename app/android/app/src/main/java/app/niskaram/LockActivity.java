package app.niskaram;

import android.app.Activity;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.util.Locale;

/** Full-screen lock shown over a locked app. Back is disabled; calls and the home screen still work. */
public class LockActivity extends Activity {
    static final String ACTION_FINISH = "app.niskaram.LOCK_FINISH";
    private final Handler handler = new Handler(Looper.getMainLooper());
    private TextView timer, title, body;

    static void show(Context ctx, String pkg) {
        Intent i = new Intent(ctx, LockActivity.class);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        try { ctx.startActivity(i); } catch (Exception ignored) { }
    }

    static void close(Context ctx) {
        ctx.sendBroadcast(new Intent(ACTION_FINISH).setPackage(ctx.getPackageName()));
    }

    private final BroadcastReceiver finisher = new BroadcastReceiver() {
        @Override public void onReceive(Context c, Intent i) { finishLock(); }
    };

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        root.setPadding(64, 64, 64, 64);
        root.setBackground(new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM, new int[] { 0xFF22A56C, 0xFF0F6B45, 0xFF063D27 }));

        root.addView(text("🕌", 64, Color.WHITE, false));
        title = text("", 28, Color.WHITE, true);
        root.addView(title);
        timer = text("", 52, Color.WHITE, true);
        root.addView(timer);
        root.addView(text("إِنَّ الصَّلَاةَ كَانَتْ عَلَى الْمُؤْمِنِينَ كِتَابًا مَّوْقُوتًا", 22, 0xFFCFE9FF, false));
        body = text("", 15, 0xDDFFFFFF, false);
        root.addView(body);

        Button open = new Button(this);
        open.setText("Open SalahMate");
        open.setAllCaps(false);
        open.setTextSize(17);
        open.setTypeface(Typeface.DEFAULT_BOLD);
        open.setTextColor(0xFF063D27);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(Color.WHITE);
        bg.setCornerRadius(48);
        open.setBackground(bg);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 150);
        lp.topMargin = 40;
        open.setLayoutParams(lp);
        open.setOnClickListener(v -> {
            Intent i = new Intent(this, MainActivity.class);
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(i);
            finish();
        });
        root.addView(open);
        setContentView(root);

        IntentFilter f = new IntentFilter(ACTION_FINISH);
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(finisher, f, Context.RECEIVER_NOT_EXPORTED);
        else registerReceiver(finisher, f);
        handler.post(tick);
    }

    private TextView text(String s, int sp, int color, boolean bold) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(sp);
        t.setTextColor(color);
        t.setGravity(Gravity.CENTER);
        t.setPadding(0, 16, 0, 16);
        if (bold) t.setTypeface(Typeface.DEFAULT_BOLD);
        return t;
    }

    private final Runnable tick = new Runnable() {
        @Override public void run() {
            long now = System.currentTimeMillis();
            LockRules r = LockRules.active(LockActivity.this, now);
            long until = r == null ? 0 : r.activeUntil(now);
            if (until <= 0) { finishLock(); return; }
            title.setText(r.title(now));
            body.setText(!r.body.isEmpty() ? r.body : r.own
                ? "Pray first, then open SalahMate and tap “I’ve prayed”. Allah sees everything."
                : "Your family turned on salah time. Pray, then mark it in SalahMate and your apps open again. You can also ask your parent for a few minutes.");
            timer.setVisibility(r.own ? android.view.View.GONE : android.view.View.VISIBLE);
            long s = (until - now) / 1000;
            timer.setText(s >= 3600
                ? String.format(Locale.US, "%d:%02d:%02d", s / 3600, (s / 60) % 60, s % 60)
                : String.format(Locale.US, "%02d:%02d", s / 60, s % 60));
            handler.postDelayed(this, 500);
        }
    };

    private void finishLock() {
        handler.removeCallbacksAndMessages(null);
        finish();
    }

    @Override
    @SuppressWarnings("MissingSuperCall")
    public void onBackPressed() { /* locked */ }

    @Override
    protected void onDestroy() {
        try { unregisterReceiver(finisher); } catch (Exception ignored) { }
        handler.removeCallbacksAndMessages(null);
        super.onDestroy();
    }
}
