package com.ceritakopi.kasir;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.util.Base64;
import androidx.activity.result.ActivityResult;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;

/**
 * Gives out files of the POS, such as backups. A file goes into a folder of
 * the cache first, where the share menu of Android can read it. Saving copies
 * it from there to a place the person picks in the save window of Android. The
 * window lets the app write that one file only, so the app needs no storage
 * permission. A receipt can also go straight to a chat in WhatsApp.
 */
@CapacitorPlugin(name = "ExportFile")
public class ExportFilePlugin extends Plugin {

    /** The same folder as in res/xml/file_paths.xml. */
    private static final String FOLDER = "exports";

    /** As the web part calls them. Their packages are in AndroidManifest.xml. */
    private static final String[] WHATSAPPS = { "whatsapp", "business" };

    /** Puts a file in the folder, in place of the ones before. */
    @PluginMethod
    public void write(PluginCall call) {
        String name = call.getString("name", "");
        if (!isPlainName(name)) {
            call.reject("Not a file name: " + name);
            return;
        }
        File folder = folder();
        File[] before = folder.listFiles();
        if (before != null) {
            for (File file : before) file.delete();
        }
        File file = new File(folder, name);
        try {
            if (!folder.isDirectory() && !folder.mkdirs()) {
                throw new IOException("Cannot make " + folder);
            }
            byte[] bytes = Base64.decode(call.getString("data", ""), Base64.DEFAULT);
            try (OutputStream out = new FileOutputStream(file)) {
                out.write(bytes);
            }
        } catch (IOException | IllegalArgumentException error) {
            call.reject("The file could not be written.", error);
            return;
        }
        JSObject result = new JSObject();
        result.put("uri", Uri.fromFile(file).toString());
        call.resolve(result);
    }

    /** Opens the save window of Android for a file in the folder. */
    @PluginMethod
    public void save(PluginCall call) {
        String name = call.getString("name", "");
        if (written(name) == null) {
            call.reject("There is no file " + name + " to save.");
            return;
        }
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType(call.getString("type", "application/octet-stream"))
            .putExtra(Intent.EXTRA_TITLE, name);
        startActivityForResult(call, intent, "picked");
    }

    @ActivityCallback
    private void picked(PluginCall call, ActivityResult result) {
        Intent data = result.getData();
        Uri place = data == null ? null : data.getData();
        if (result.getResultCode() != Activity.RESULT_OK || place == null) {
            saved(call, false);
            return;
        }
        File file = written(call.getString("name", ""));
        // Off the main thread, so that the screen keeps going.
        getBridge().execute(() -> {
            try {
                if (file == null) throw new IOException("The file is gone.");
                copy(file, place);
                saved(call, true);
            } catch (IOException | SecurityException error) {
                call.reject("The file could not be saved there.", error);
                getBridge().releaseCall(call);
            }
        });
    }

    /** The apps of WhatsApp that are on the device and turned on. */
    @PluginMethod
    public void whatsApps(PluginCall call) {
        JSArray apps = new JSArray();
        for (String app : WHATSAPPS) {
            if (isOn(packageOf(app))) apps.put(app);
        }
        JSObject result = new JSObject();
        result.put("apps", apps);
        call.resolve(result);
    }

    /**
     * Opens the chat with a number in WhatsApp, with a file of the folder and a
     * text. Nothing is sent until the person presses send there. WhatsApp
     * finds the chat through "jid", which it does not document: without it,
     * WhatsApp asks whom to send the file to.
     */
    @PluginMethod
    public void sendToWhatsApp(PluginCall call) {
        File file = written(call.getString("name", ""));
        String number = call.getString("number", "");
        String app = packageOf(call.getString("app", ""));
        if (file == null || !number.matches("[1-9]\\d{7,14}") || app == null) {
            call.reject("Nothing to send to WhatsApp.");
            return;
        }
        Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", file);
        Intent intent = new Intent(Intent.ACTION_SEND)
            .setPackage(app)
            .setType(call.getString("type", "application/octet-stream"))
            .putExtra(Intent.EXTRA_STREAM, uri)
            .putExtra(Intent.EXTRA_TEXT, call.getString("text", ""))
            .putExtra("jid", number + "@s.whatsapp.net")
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        intent.setClipData(ClipData.newRawUri(file.getName(), uri));
        try {
            getActivity().startActivity(intent);
        } catch (ActivityNotFoundException error) {
            call.reject("WhatsApp is not on this device.", "NO_WHATSAPP", error);
            return;
        }
        call.resolve();
    }

    private static String packageOf(String app) {
        switch (app) {
            case "whatsapp":
                return "com.whatsapp";
            case "business":
                return "com.whatsapp.w4b";
            default:
                return null;
        }
    }

    private boolean isOn(String app) {
        try {
            return getContext().getPackageManager().getApplicationInfo(app, 0).enabled;
        } catch (PackageManager.NameNotFoundException error) {
            return false;
        }
    }

    private File folder() {
        return new File(getContext().getCacheDir(), FOLDER);
    }

    /** A name that stays in the folder, such as "cadangan-kasir.json". */
    private static boolean isPlainName(String name) {
        return !name.isEmpty() && !name.startsWith(".") && name.equals(new File(name).getName());
    }

    private File written(String name) {
        File file = new File(folder(), name);
        return isPlainName(name) && file.isFile() ? file : null;
    }

    private void copy(File file, Uri place) throws IOException {
        try (
            InputStream in = new FileInputStream(file);
            OutputStream out = getContext().getContentResolver().openOutputStream(place, "w")
        ) {
            if (out == null) throw new IOException("Cannot write to " + place);
            byte[] buffer = new byte[64 * 1024];
            for (int read; (read = in.read(buffer)) != -1; ) {
                out.write(buffer, 0, read);
            }
        }
    }

    private void saved(PluginCall call, boolean saved) {
        JSObject result = new JSObject();
        result.put("saved", saved);
        call.resolve(result);
        // Capacitor keeps a call that started another screen until it is let go.
        getBridge().releaseCall(call);
    }
}
