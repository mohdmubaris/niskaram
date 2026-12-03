package app.niskaram;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.Typeface;
import android.widget.RemoteViews;

/** Qibla direction from North for the saved location, drawn as a small compass. */
public class QiblaWidget extends AppWidgetProvider {
    @Override
    public void onUpdate(Context ctx, AppWidgetManager m, int[] ids) {
        Widgets.Data d = Widgets.load(ctx);
        int deg = d == null ? 0 : d.raw.optInt("qibla", 0);
        String city = d == null ? "" : d.raw.optString("city");
        Bitmap b = draw(deg);
        for (int id : ids) {
            RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.widget_qibla);
            v.setImageViewBitmap(R.id.wq_img, b);
            v.setTextViewText(R.id.wq_deg, d == null ? "Qibla" : deg + "° from North");
            v.setTextViewText(R.id.wq_city, city.isEmpty() ? "Open the app" : "🕋 " + city);
            v.setOnClickPendingIntent(R.id.wq_root, Widgets.openApp(ctx));
            m.updateAppWidget(id, v);
        }
    }

    static Bitmap draw(int deg) {
        int s = 300;
        Bitmap b = Bitmap.createBitmap(s, s, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(b);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        float cx = s / 2f, r = s / 2f - 8;
        p.setColor(0x26FFFFFF);
        c.drawCircle(cx, cx, r, p);
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeWidth(4);
        p.setColor(0x66FFFFFF);
        c.drawCircle(cx, cx, r, p);
        for (int i = 0; i < 360; i += 30) {
            c.save();
            c.rotate(i, cx, cx);
            c.drawLine(cx, 14, cx, i % 90 == 0 ? 40 : 30, p);
            c.restore();
        }
        p.setStyle(Paint.Style.FILL);
        p.setTextAlign(Paint.Align.CENTER);
        p.setTypeface(Typeface.DEFAULT_BOLD);
        p.setTextSize(34);
        p.setColor(0xFFFF8A8A);
        c.drawText("N", cx, 76, p);
        c.save();
        c.rotate(deg, cx, cx);
        Path arrow = new Path();
        arrow.moveTo(cx, 58);
        arrow.lineTo(cx + 22, cx);
        arrow.lineTo(cx, cx - 14);
        arrow.lineTo(cx - 22, cx);
        arrow.close();
        p.setColor(0xFFFFFFFF);
        c.drawPath(arrow, p);
        p.setTextSize(40);
        c.drawText("🕋", cx, 54, p);
        c.restore();
        p.setColor(0xFF8FD0FF);
        c.drawCircle(cx, cx, 12, p);
        return b;
    }
}
