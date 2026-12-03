package app.niskaram;

import android.content.Context;
import android.content.Intent;
import android.content.pm.ResolveInfo;
import android.net.Uri;
import java.util.HashSet;
import java.util.Set;

/** Apps that always stay open during a lock: phone, launcher, system UI, emergency. */
class Essentials {
    private static Set<String> cache;

    static boolean allowed(Context ctx, String pkg) {
        if (cache == null) {
            cache = new HashSet<>();
            cache.add("com.android.systemui");
            cache.add("android");
            cache.add("com.android.emergency");
            cache.add("com.google.android.dialer");
            cache.add("com.android.dialer");
            cache.add("com.samsung.android.dialer");
            cache.add("com.android.phone");
            cache.add("com.android.server.telecom");
            add(ctx, new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME));
            add(ctx, new Intent(Intent.ACTION_DIAL, Uri.parse("tel:")));
        }
        return cache.contains(pkg);
    }

    private static void add(Context ctx, Intent i) {
        try { for (ResolveInfo ri : ctx.getPackageManager().queryIntentActivities(i, 0)) cache.add(ri.activityInfo.packageName); } catch (Exception ignored) { }
    }
}
