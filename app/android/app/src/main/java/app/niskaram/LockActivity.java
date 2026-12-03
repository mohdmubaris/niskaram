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
import android.view.WindowManager;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.util.Locale;

/** Full-screen "time for salah" lock with a countdown. Back is disabled; calls still work. */
public class LockActivity extends Activity {
    static final String ACTION_FINISH = "app.niskaram.LOCK_FINISH";
    private final Handler handler = new Handler(Looper.getMainLooper());
    private TextView timer;

    static void show(Context ctx) {
        Intent i = new Intent(ctx, LockActivity.class);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        try { ctx.startActivity(i); } catch (Exception ignored) { }
    }

    private final BroadcastReceiver finisher = new BroadcastReceiver() {
        @Override public void onReceive(Context c, Intent i) { finishLock(); }
    };

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= 27) { setShowWhenLocked(true); }

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        root.setPadding(60, 60, 60, 60);
        root.setBackground(new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM, new int[] { 0xFF22A56C, 0xFF0F6B45, 0xFF063D27 }));

        TextView star = text("✦", 64, 0xFFFFE98F, false);
        TextView reason = text(getSharedPreferences(LockService.PREFS, MODE_PRIVATE).getString("reason", "Time for salah"), 30, Color.WHITE, true);
        timer = text("", 56, Color.WHITE, true);
        TextView ayah = text("إِنَّ الصَّلَاةَ كَانَتْ عَلَى الْمُؤْمِنِينَ كِتَابًا مَّوْقُوتًا", 22, 0xFFFFF2B8, false);
        TextView note = text("Your parent set a screen time lock. It opens automatically when the timer ends.", 15, 0xDDFFFFFF, false);
        root.addView(star); root.addView(reason); root.addView(timer); root.addView(ayah); root.addView(note);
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
        t.setPadding(0, 18, 0, 18);
        if (bold) t.setTypeface(Typeface.DEFAULT_BOLD);
        return t;
    }

    private final Runnable tick = new Runnable() {
        @Override public void run() {
            long left = LockService.until(LockActivity.this) - System.currentTimeMillis();
            if (left <= 0) { finishLock(); return; }
            long s = left / 1000;
            timer.setText(String.format(Locale.US, "%02d:%02d", s / 60, s % 60));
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
