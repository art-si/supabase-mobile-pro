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
    private static final String CALLBACK = "com.artsi.mobileworkspace://auth/callback";
    private PluginCall pendingLogin;
    private boolean leftForLogin;

    // The authenticated request stays in the app. Only the provider's public redirect may open.
    private static boolean isLinkRedirect(String url) {
        if (url.length() > 8192 || !url.matches("https://[a-z0-9.-]+/functions/v1/oauth-provider-bridge/"
                + "(wechat|wecom|feishu)/authorize\\?[A-Za-z0-9_.~%+=&-]+")) return false;
        Uri uri = Uri.parse(url);
        for (String name : uri.getQueryParameterNames()) {
            if (!name.matches("state|client_id|redirect_uri|redirect_to|response_type|scope|nonce"
                    + "|mode|agent_id|code_challenge|code_challenge_method")
                    || uri.getQueryParameters(name).size() != 1) return false;
        }
        String state = uri.getQueryParameter("state");
        String target = uri.getQueryParameter("redirect_to");
        String redirect = uri.getQueryParameter("redirect_uri");
        String expected = "https://" + uri.getHost() + "/auth/v1/callback";
        return state != null && !state.trim().isEmpty()
                && (target == null || CALLBACK.equals(target))
                && (redirect == null || expected.equals(redirect));
    }

    // The verifier stays in the workspace. Only the PKCE challenge leaves for the browser.
    @PluginMethod
    public void authorize(PluginCall call) {
        String url = call.getString("url", "");
        if (!url.matches("https://[a-z0-9.-]+/auth/v1/authorize\\?provider=custom%3A(wechat|wecom|feishu)"
                + "&redirect_to=" + Uri.encode(CALLBACK)
                + "&code_challenge_method=s256&code_challenge=[A-Za-z0-9_-]{43}") && !isLinkRedirect(url)) {
            call.reject("Invalid sign-in URL");
            return;
        }
        getActivity().runOnUiThread(() -> {
            if (pendingLogin != null) {
                call.reject("Sign-in already in progress");
                return;
            }
            pendingLogin = call;
            leftForLogin = false;
            try {
                Intent browser = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                browser.addCategory(Intent.CATEGORY_BROWSABLE);
                getActivity().startActivity(browser);
            } catch (ActivityNotFoundException | SecurityException unavailable) {
                pendingLogin = null;
                call.reject("Browser unavailable");
            }
        });
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        if (pendingLogin == null || !Intent.ACTION_VIEW.equals(intent.getAction())) return;
        String uri = intent.getDataString();
        if (uri == null || !(uri.startsWith(CALLBACK + "?") || uri.startsWith(CALLBACK + "#"))) return;
        // Do not forward denial details, fragments or unexpected tokens into the WebView.
        String query = uri.substring(CALLBACK.length());
        completeLogin(query.matches("\\?code=[a-zA-Z0-9_-]{16,256}") ? uri : "");
    }

    @Override
    protected void handleOnPause() {
        leftForLogin = pendingLogin != null;
    }

    @Override
    protected void handleOnResume() {
        // A user who presses Back in the browser returns without a callback intent.
        if (leftForLogin && pendingLogin != null) completeLogin("");
    }

    private void completeLogin(String callback) {
        PluginCall call = pendingLogin;
        pendingLogin = null;
        leftForLogin = false;
        JSObject result = new JSObject();
        result.put("callback", callback);
        call.resolve(result);
    }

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
