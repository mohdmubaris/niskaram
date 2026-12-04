package app.niskaram;

import android.app.AppOpsManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Process;
import android.provider.Settings;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/** Bridge for the home-screen widgets and the parental app lock. */
@CapacitorPlugin(name = "NiskaramNative")
public class NiskaramNativePlugin extends Plugin {

    @PluginMethod
    public void updateWidget(PluginCall call) {
        Widgets.refreshAll(getContext());
        call.resolve();
    }

    @PluginMethod
    public void permissions(PluginCall call) {
        JSObject r = new JSObject();
        r.put("usage", hasUsageAccess(getContext()));
        r.put("overlay", canOverlay(getContext()));
        call.resolve(r);
    }

    @PluginMethod
    public void openUsageAccessSettings(PluginCall call) {
        open(new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS));
        call.resolve();
    }

    @PluginMethod
    public void openOverlaySettings(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 23) open(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + getContext().getPackageName())));
        call.resolve();
    }

    /** Apps with a launcher icon, so a parent can pick which ones to lock. */
    @PluginMethod
    public void installedApps(PluginCall call) {
        PackageManager pm = getContext().getPackageManager();
        Intent main = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
        List<ResolveInfo> list = pm.queryIntentActivities(main, 0);
        Set<String> seen = new HashSet<>();
        List<JSObject> apps = new ArrayList<>();
        for (ResolveInfo ri : list) {
            String pkg = ri.activityInfo.packageName;
            if (pkg.equals(getContext().getPackageName()) || !seen.add(pkg)) continue;
            JSObject a = new JSObject();
            a.put("pkg", pkg);
            a.put("label", String.valueOf(ri.loadLabel(pm)));
            apps.add(a);
        }
        Collections.sort(apps, (x, y) -> x.getString("label", "").compareToIgnoreCase(y.getString("label", "")));
        JSArray arr = new JSArray();
        for (JSObject a : apps) arr.put(a);
        JSObject r = new JSObject();
        r.put("apps", arr);
        call.resolve(r);
    }

    /** Rules computed in the app from the parent's controls. The service enforces them. */
    @PluginMethod
    public void setRules(PluginCall call) {
        LockRules.save(getContext(), call.getData().toString());
        LockService.sync(getContext());
        call.resolve();
    }

    /** The person's own Salah Lock (same shape as setRules, kept apart from the parent's rules). */
    @PluginMethod
    public void setSelfRules(PluginCall call) {
        LockRules.save(getContext(), LockRules.SELF, call.getData().toString());
        LockService.sync(getContext());
        call.resolve();
    }

    /** A notification button the user pressed (reminder answer, unlock approval), if any. */
    @PluginMethod
    public void takePushAction(PluginCall call) {
        android.content.SharedPreferences sp = getContext().getSharedPreferences(PushService.PREFS, Context.MODE_PRIVATE);
        String raw = sp.getString("action", null);
        sp.edit().remove("action").apply();
        JSObject r = new JSObject();
        try { if (raw != null) r.put("action", new JSObject(raw)); } catch (Exception ignored) { }
        call.resolve(r);
    }

    private static NiskaramNativePlugin instance;

    @Override
    public void load() { instance = this; }

    static void pushActionReady() {
        if (instance != null) instance.notifyListeners("pushAction", new JSObject());
    }

    private void open(Intent i) {
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try { getContext().startActivity(i); } catch (Exception e) {
            Intent app = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getContext().getPackageName()));
            app.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(app);
        }
    }

    static boolean canOverlay(Context ctx) {
        return Build.VERSION.SDK_INT < 23 || Settings.canDrawOverlays(ctx);
    }

    static boolean hasUsageAccess(Context ctx) {
        AppOpsManager ops = (AppOpsManager) ctx.getSystemService(Context.APP_OPS_SERVICE);
        int mode = Build.VERSION.SDK_INT >= 29
            ? ops.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), ctx.getPackageName())
            : ops.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), ctx.getPackageName());
        return mode == AppOpsManager.MODE_ALLOWED;
    }
}
