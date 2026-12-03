package app.niskaram;

import android.app.AppOpsManager;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Process;
import android.provider.Settings;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Bridge for the home-screen widget and the parental screen lock. */
@CapacitorPlugin(name = "NiskaramNative")
public class NiskaramNativePlugin extends Plugin {

    @PluginMethod
    public void updateWidget(PluginCall call) {
        NiskaramWidget.refreshAll(getContext());
        call.resolve();
    }

    @PluginMethod
    public void hasUsageAccess(PluginCall call) {
        JSObject r = new JSObject();
        r.put("granted", hasUsageAccess(getContext()));
        r.put("overlay", Build.VERSION.SDK_INT < 23 || Settings.canDrawOverlays(getContext()));
        call.resolve(r);
    }

    @PluginMethod
    public void openUsageAccessSettings(PluginCall call) {
        Context ctx = getContext();
        Intent i;
        if (!hasUsageAccess(ctx)) {
            i = new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS);
        } else if (Build.VERSION.SDK_INT >= 23 && !Settings.canDrawOverlays(ctx)) {
            i = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + ctx.getPackageName()));
        } else {
            call.resolve();
            return;
        }
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        ctx.startActivity(i);
        call.resolve();
    }

    @PluginMethod
    public void startLock(PluginCall call) {
        Long until = call.getLong("until");
        String reason = call.getString("reason", "Time for salah");
        if (until == null || until <= System.currentTimeMillis()) {
            call.resolve();
            return;
        }
        LockService.start(getContext(), until, reason);
        call.resolve();
    }

    @PluginMethod
    public void stopLock(PluginCall call) {
        LockService.stop(getContext());
        call.resolve();
    }

    static boolean hasUsageAccess(Context ctx) {
        AppOpsManager ops = (AppOpsManager) ctx.getSystemService(Context.APP_OPS_SERVICE);
        int mode = Build.VERSION.SDK_INT >= 29
            ? ops.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), ctx.getPackageName())
            : ops.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), ctx.getPackageName());
        return mode == AppOpsManager.MODE_ALLOWED;
    }
}
