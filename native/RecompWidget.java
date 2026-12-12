package io.github.soorajvarrma.recompx;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.os.Bundle;
import android.view.View;
import android.widget.RemoteViews;
import java.io.File;

/** One resizable widget showing the dashboard image the app draws (2x2 charts, or 2 charts when short). */
public class RecompWidget extends AppWidgetProvider {

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) draw(c, m, id);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, Bundle options) {
        draw(c, m, id);
    }

    static void refreshAll(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        int[] ids = m.getAppWidgetIds(new ComponentName(c, RecompWidget.class));
        for (int id : ids) draw(c, m, id);
    }

    static Bitmap load(File f, int maxPx) {
        BitmapFactory.Options o = new BitmapFactory.Options();
        o.inJustDecodeBounds = true;
        BitmapFactory.decodeFile(f.getAbsolutePath(), o);
        int s = 1;
        while (o.outWidth / (s * 2) >= maxPx) s *= 2;
        BitmapFactory.Options o2 = new BitmapFactory.Options();
        o2.inSampleSize = s;
        Bitmap b = BitmapFactory.decodeFile(f.getAbsolutePath(), o2);
        if (b != null && b.getWidth() > maxPx) {
            int h = Math.round(b.getHeight() * (maxPx / (float) b.getWidth()));
            b = Bitmap.createScaledBitmap(b, maxPx, h, true);
        }
        return b;
    }

    static void draw(Context c, AppWidgetManager m, int id) {
        Bundle o = m.getAppWidgetOptions(id);
        int maxH = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0);
        int minW = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0);
        boolean compact = maxH > 0 && minW > 0 && maxH < minW * 0.75f;
        File f = new File(c.getFilesDir(), compact ? "widget_compact.png" : "widget_full.png");
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_recomp);
        Bitmap b = f.exists() ? load(f, 720) : null;
        if (b != null) {
            v.setImageViewBitmap(R.id.widget_img, b);
            v.setViewVisibility(R.id.widget_img, View.VISIBLE);
            v.setViewVisibility(R.id.widget_empty, View.GONE);
        } else {
            v.setViewVisibility(R.id.widget_img, View.GONE);
            v.setViewVisibility(R.id.widget_empty, View.VISIBLE);
        }
        Intent i = new Intent(c, MainActivity.class);
        i.putExtra("target", "progress");
        i.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pi = PendingIntent.getActivity(c, 1, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        v.setOnClickPendingIntent(R.id.widget_root, pi);
        m.updateAppWidget(id, v);
    }
}
