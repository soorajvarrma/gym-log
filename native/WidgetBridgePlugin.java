package io.github.soorajvarrma.recompx;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

@CapacitorPlugin(name = "WidgetBridge")
public class WidgetBridgePlugin extends Plugin {

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("recompx", Context.MODE_PRIVATE);
    }

    /** Remembers that the app was opened from the widget, so the web side can jump to Progress. */
    static void captureLaunch(Context c, Intent i) {
        if (i != null && "progress".equals(i.getStringExtra("target"))) {
            prefs(c).edit().putString("launch", "progress").apply();
            i.removeExtra("target");
        }
    }

    static void writePng(Context c, String name, String b64) throws IOException {
        if (b64 == null) return;
        byte[] data = Base64.decode(b64, Base64.DEFAULT);
        File tmp = new File(c.getFilesDir(), name + ".tmp");
        try (FileOutputStream out = new FileOutputStream(tmp)) { out.write(data); }
        File dst = new File(c.getFilesDir(), name);
        if (!tmp.renameTo(dst)) throw new IOException("Could not save " + name);
    }

    @PluginMethod
    public void update(PluginCall call) {
        try {
            writePng(getContext(), "widget_full.png", call.getString("full"));
            writePng(getContext(), "widget_compact.png", call.getString("compact"));
            RecompWidget.refreshAll(getContext());
            call.resolve();
        } catch (Exception e) {
            call.reject(e.getMessage());
        }
    }

    @PluginMethod
    public void getLaunch(PluginCall call) {
        String t = prefs(getContext()).getString("launch", null);
        prefs(getContext()).edit().remove("launch").apply();
        JSObject r = new JSObject();
        r.put("target", t);
        call.resolve(r);
    }

    @PluginMethod
    public void saveBackup(PluginCall call) {
        String name = call.getString("name", "recompx-backup.json");
        String data = call.getString("data", "");
        try {
            byte[] bytes = data.getBytes(StandardCharsets.UTF_8);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ContentResolver res = getContext().getContentResolver();
                ContentValues v = new ContentValues();
                v.put(MediaStore.Downloads.DISPLAY_NAME, name);
                v.put(MediaStore.Downloads.MIME_TYPE, "application/json");
                v.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
                Uri uri = res.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                if (uri == null) throw new IOException("Downloads folder not available");
                try (OutputStream out = res.openOutputStream(uri)) { out.write(bytes); }
            } else {
                File dir = getContext().getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
                try (FileOutputStream out = new FileOutputStream(new File(dir, name))) { out.write(bytes); }
            }
            call.resolve();
        } catch (Exception e) {
            call.reject(e.getMessage());
        }
    }
}
