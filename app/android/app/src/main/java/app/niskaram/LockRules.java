package app.niskaram;

import android.content.Context;
import java.util.HashSet;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONObject;

/** The parent's rules as the child's phone last received them. Evaluated every second by LockService. */
class LockRules {
    static final String PREFS = "niskaram_lock";

    boolean enabled;
    Set<String> blocked = new HashSet<>();
    long manualUntil, unlockUntil;
    String reason = "Time for salah";
    JSONArray windows = new JSONArray();
    Set<String> done = new HashSet<>();

    static void save(Context ctx, String json) {
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString("rules", json).apply();
    }

    static LockRules load(Context ctx) {
        LockRules r = new LockRules();
        try {
            JSONObject o = new JSONObject(ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("rules", "{}"));
            r.enabled = o.optBoolean("enabled", false);
            r.manualUntil = o.optLong("manualUntil", 0);
            r.unlockUntil = o.optLong("unlockUntil", 0);
            r.reason = o.optString("reason", r.reason);
            JSONArray b = o.optJSONArray("blocked");
            if (b != null) for (int i = 0; i < b.length(); i++) r.blocked.add(b.getString(i));
            JSONArray w = o.optJSONArray("windows");
            if (w != null) r.windows = w;
            JSONArray d = o.optJSONArray("done");
            if (d != null) for (int i = 0; i < d.length(); i++) r.done.add(d.getString(i));
        } catch (Exception ignored) { }
        return r;
    }

    /** End time of the lock that is in force now, or 0 if the phone is free. */
    long activeUntil(long now) {
        if (now < unlockUntil) return 0;
        if (manualUntil > now) return manualUntil;
        for (int i = 0; i < windows.length(); i++) {
            JSONObject w = windows.optJSONObject(i);
            if (w == null) continue;
            long s = w.optLong("start"), e = w.optLong("end");
            if (now >= s && now < e && !done.contains(w.optString("key"))) return e;
        }
        return 0;
    }

    boolean manual(long now) { return manualUntil > now && now >= unlockUntil; }

    /** Is something left that could still lock the phone later? */
    boolean anythingAhead(long now) {
        if (!enabled) return false;
        if (manualUntil > now) return true;
        for (int i = 0; i < windows.length(); i++) {
            JSONObject w = windows.optJSONObject(i);
            if (w != null && w.optLong("end") > now) return true;
        }
        return false;
    }

    /** With no app chosen, every app except essentials is locked. */
    boolean blocks(String pkg, Context ctx) {
        if (pkg == null || pkg.equals(ctx.getPackageName())) return false;
        if (!blocked.isEmpty()) return blocked.contains(pkg);
        return !Essentials.allowed(ctx, pkg);
    }
}
