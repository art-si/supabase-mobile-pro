package uts.sdk.modules.mobileProLinks;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ProviderInfo;
import android.content.res.AssetFileDescriptor;
import android.database.Cursor;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.os.CancellationSignal;
import android.os.Process;
import android.provider.OpenableColumns;
import androidx.core.content.FileProvider;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.lang.ref.WeakReference;
import java.net.URL;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import javax.net.ssl.HttpsURLConnection;
import kotlin.Unit;
import kotlin.jvm.functions.Function1;
import org.json.JSONArray;
import org.json.JSONObject;

// Keep the native bridge limited to per-gesture job IDs. Neither arbitrary file paths
// nor a pasted textual URL can be passed to the provider, upload, or download code.
public final class FileClipboard {
    private FileClipboard() {}
    private static final int LIMIT = 20 * 1024 * 1024;
    private static final Handler UI = new Handler(Looper.getMainLooper());
    private static final ExecutorService IO = Executors.newSingleThreadExecutor();
    private static final Set<String> ERRORS = new HashSet<>(java.util.Arrays.asList(
        "empty", "denied", "cancel", "size", "type", "name", "count", "network"));
    private static Job current;
    private static Uri published;

    private static final class Job {
        final String id;
        final ArrayList<File> files = new ArrayList<>();
        final CancellationSignal signal = new CancellationSignal();
        final Runnable expire = this::timedOut;
        private Function1<String, Unit> reply;
        volatile boolean cancelled;
        volatile HttpsURLConnection remote;
        volatile InputStream source;
        File image;
        int total;
        Job(String id, Function1<String, Unit> done) { this.id = id; reply = done; }
        // Callback state belongs to the main looper. Abandoned providers may return late.
        void finish(String status) {
            UI.removeCallbacks(expire);
            Function1<String, Unit> callback = reply;
            reply = null;
            if (callback != null) callback.invoke(status);
        }
        void timedOut() {
            try { finish("timeout"); } finally { release(id); }
        }
        void check() throws IOException { if (cancelled) throw new IOException("cancel"); }
    }
    private static boolean foreground(Activity a) {
        return a != null && !a.isFinishing() && !a.isDestroyed() && a.hasWindowFocus();
    }
    private static ClipboardManager manager(Context c) {
        return (ClipboardManager)c.getSystemService(Context.CLIPBOARD_SERVICE);
    }
    private static File directory(Context c) throws IOException {
        File dir = new File(c.getCacheDir(), "pro-clip");
        if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("io");
        return dir;
    }
    private static void remove(File f) {
        // Best effort. Cache left behind after process death is swept on the next gesture.
        if (f.isFile()) f.delete();
    }
    private static void sweep(Context c) throws IOException {
        File[] files = directory(c).listFiles();
        if (files != null) for (File f : files) {
            if (f.getName().startsWith("clip-") && System.currentTimeMillis()-f.lastModified() > 3600000L) remove(f);
        }
    }
    private static File stage(Context c, Job job, InputStream in, String suffix) throws IOException {
        if (in == null) throw new IOException("io");
        job.check();
        File file = File.createTempFile("clip-", suffix, directory(c));
        job.files.add(file);
        job.source = in;
        try (FileOutputStream out = new FileOutputStream(file)) {
            byte[] chunk = new byte[65536];
            int count = 0;
            for (;;) {
                job.check();
                int remaining = Math.min(LIMIT - count, 2 * LIMIT - job.total);
                int n = in.read(chunk, 0, Math.min(remaining + 1, chunk.length));
                if (n < 0) break;
                job.check();
                if (n == 0) throw new IOException("io");
                count += n;
                job.total += n;
                if (count > LIMIT || job.total > 2 * LIMIT) throw new IOException("size");
                out.write(chunk, 0, n);
            }
            if (count == 0) throw new IOException("empty");
        } finally {
            job.source = null;
        }
        return file;
    }
    private static JSONObject item(String name, File file) throws Exception {
        return new JSONObject().put("name", name).put("path", file.getAbsolutePath());
    }
    private static String read(Context c, Job job, ClipData clip, Uri last) throws Exception {
        if (clip == null || clip.getItemCount() == 0) return "empty";
        if (clip.getItemCount() > 8) return "count";
        ContentResolver resolver = c.getContentResolver();
        JSONArray result = new JSONArray();
        for (int i = 0; i < clip.getItemCount(); i++) {
            job.check();
            Uri uri = clip.getItemAt(i).getUri();
            if (uri == null) continue;
            if (!"content".equals(uri.getScheme()) || uri.getAuthority() == null ||
                !uri.getAuthority().matches("[a-zA-Z0-9._-]+")) return "type";
            // Do not let a foreign clip trick us into reading our own private provider.
            ProviderInfo source = c.getPackageManager().resolveContentProvider(uri.getAuthority(), 0);
            if (!uri.equals(last) && (uri.getAuthority().startsWith(c.getPackageName() + ".") ||
                (source != null && source.applicationInfo.uid == c.getApplicationInfo().uid))) return "denied";
            // Deliberately require a URI grant for foreign data. Holding unrelated storage
            // permissions, or a provider being exported, is not consent to upload that file.
            if (!uri.equals(last) && c.checkUriPermission(uri, Process.myPid(), Process.myUid(),
                Intent.FLAG_GRANT_READ_URI_PERMISSION) != PackageManager.PERMISSION_GRANTED) return "denied";
            String name;
            try (Cursor cursor = resolver.query(uri, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null, job.signal)) {
                if (cursor == null || !cursor.moveToFirst()) return "name";
                int column = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                if (column < 0) return "name";
                name = cursor.getString(column);
            }
            if (name == null || name.length() > 200 || !name.equals(name.trim()) ||
                name.matches(".*[\\\\/\\p{Cntrl}].*") || !name.matches("(?i).+\\.(png|jpe?g|webp|gif|pdf)")) return "name";
            job.check();
            try (AssetFileDescriptor descriptor = resolver.openAssetFileDescriptor(uri, "r", job.signal)) {
                if (descriptor == null) return "io";
                long declared = descriptor.getLength();
                if (declared > LIMIT || declared > 2L * LIMIT - job.total) return "size";
                try (InputStream in = descriptor.createInputStream()) {
                    File file = stage(c, job, in, ".part");
                    if (declared >= 0 && file.length() != declared) return "io";
                    result.put(item(name, file));
                }
            }
        }
        return result.length() == 0 ? "empty" : result.toString();
    }
    private static String prepare(Context c, Job job, String url) throws Exception {
        if (!url.matches("https://[a-zA-Z0-9.-]+(:[0-9]{1,5})?/storage/v1/object/public/attachments/" +
            "[A-Fa-f0-9-]{36}/[0-9]{4}/[0-9]{2}/[0-9]{2}/[A-Fa-f0-9]{64}(\\.[a-zA-Z0-9]{1,12})?")) return "type";
        HttpsURLConnection conn = (HttpsURLConnection)new URL(url).openConnection();
        job.remote = conn;
        try {
            conn.setInstanceFollowRedirects(false);
            conn.setUseCaches(false);
            conn.setConnectTimeout(10000);
            conn.setReadTimeout(15000);
            conn.setRequestProperty("Accept", "image/png,image/jpeg,image/gif,image/webp");
            job.check();
            if (conn.getResponseCode() != 200) return "network";
            if (conn.getContentLength() > LIMIT) return "size";
            String mime = conn.getContentType();
            if (mime == null || !mime.matches("image/(png|jpeg|gif|webp)")) return "type";
            String ext = "." + mime.substring(6);
            File file;
            try (InputStream in = conn.getInputStream()) { file = stage(c, job, in, ext); }
            BitmapFactory.Options info = new BitmapFactory.Options();
            info.inJustDecodeBounds = true;
            BitmapFactory.decodeFile(file.getPath(), info);
            if (info.outWidth <= 0 || info.outHeight <= 0 || !mime.equals(info.outMimeType)) return "type";
            if ((long)info.outWidth * info.outHeight > 16000000L) return "size";
            job.image = file;
            return new JSONArray().put(item("image" + ext, file)).toString();
        } finally {
            conn.disconnect();
            job.remote = null;
        }
    }
    public static void begin(Activity a, String id, boolean paste, String url, Function1<String, Unit> done) {
        UI.post(() -> {
            if (!foreground(a) || !id.matches("[0-9]{13}-[0-9]{1,12}")) { done.invoke("cancel"); return; }
            if (current != null) { done.invoke("busy"); return; }
            final ClipData clip;
            try { clip = paste ? manager(a).getPrimaryClip() : null; }
            catch (SecurityException denied) { done.invoke("denied"); return; }
            catch (RuntimeException failure) { done.invoke("io"); return; }
            Job job = new Job(id, done);
            current = job;
            UI.postDelayed(job.expire, 80000L);
            Context c = a.getApplicationContext();
            WeakReference<Activity> owner = new WeakReference<>(a);
            Uri last = published;
            IO.execute(() -> {
                String reply;
                try {
                    job.check();
                    sweep(c);
                    reply = paste ? read(c, job, clip, last) : prepare(c, job, url);
                } catch (SecurityException denied) { reply = "denied"; }
                catch (Exception failure) {
                    reply = ERRORS.contains(failure.getMessage()) ? failure.getMessage() : (paste ? "io" : "network");
                }
                String value = reply;
                UI.post(() -> job.finish(job.cancelled || !foreground(owner.get()) ? "cancel" : value));
            });
        });
    }
    public static void publish(Activity a, String id, Function1<String, Unit> done) {
        UI.post(() -> {
            Job job = current;
            if (!foreground(a) || job == null || !id.equals(job.id) || job.cancelled || job.image == null) {
                done.invoke("cancel"); return;
            }
            String status;
            try {
                File file = job.image;
                Uri uri = FileProvider.getUriForFile(a, a.getPackageName()+".dc.fileprovider", file);
                manager(a).setPrimaryClip(ClipData.newUri(a.getContentResolver(), "图片", uri));
                published = uri;
                job.files.remove(file);
                job.image = null;
                UI.postDelayed(() -> IO.execute(() -> remove(file)), 3600000L);
                status = "ok";
            } catch (SecurityException denied) { status = "denied"; }
            catch (RuntimeException failure) { status = "io"; }
            done.invoke(status);
        });
    }
    public static void release(String id) {
        UI.post(() -> {
            Job job = current;
            if (job == null || !job.id.equals(id)) return;
            current = null;
            job.cancelled = true;
            HttpsURLConnection conn = job.remote;
            InputStream in = job.source;
            new Thread(() -> {
                try { job.signal.cancel(); } catch (RuntimeException ignored) { /* provider detached */ }
                if (conn != null) conn.disconnect();
                if (in != null) try { in.close(); } catch (IOException ignored) { /* owner closes too */ }
            }, "clip-cancel").start();
            IO.execute(() -> { for (File f : job.files) remove(f); });
            job.finish("cancel");
        });
    }
}
