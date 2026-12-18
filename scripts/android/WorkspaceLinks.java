package com.artsi.workspace.debug;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "WorkspaceLinks")
public final class WorkspaceLinks extends Plugin {
    @PluginMethod
    public void open(PluginCall call) {
        String url = call.getString("url", "");
        boolean appOnly = Boolean.TRUE.equals(call.getBoolean("appOnly", true));
        boolean web = url.matches("https://[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}(/[a-zA-Z0-9/_~.?=&%+-]*)?");
        boolean custom = appOnly && url.matches("[a-z][a-z0-9-]{1,48}://open(/[a-zA-Z0-9/_-]+)?")
                && !url.matches("(http|https|data|file|intent|content|blob|javascript|market|about|chrome|sms|tel|mailto|vbscript|capacitor|ftp|ws|wss):.*");
        if ((!web && !custom) || url.length() > 1024) {
            call.reject("Invalid application link");
            return;
        }
        Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
        intent.addCategory(Intent.CATEGORY_BROWSABLE);
        if (appOnly && web && Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            intent.addFlags(Intent.FLAG_ACTIVITY_REQUIRE_NON_BROWSER);
        }
        JSObject result = new JSObject();
        try {
            getActivity().startActivity(intent);
            result.put("opened", true);
        } catch (ActivityNotFoundException | SecurityException unavailable) {
            result.put("opened", false);
        }
        call.resolve(result);
    }
}
