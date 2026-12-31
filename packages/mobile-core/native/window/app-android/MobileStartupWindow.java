package com.artsi.mobile.core;

import android.app.Activity;
import android.os.SystemClock;
import android.webkit.WebView;
import androidx.core.splashscreen.SplashScreen;
import com.getcapacitor.WebViewListener;

/** Keep the system launch image across the WebView's initial empty frame. */
public final class MobileStartupWindow extends WebViewListener {
    private final SplashScreen splash;
    private boolean ready;

    public MobileStartupWindow(Activity activity) {
        splash = SplashScreen.installSplashScreen(activity);
    }

    public void waitForFirstFrame() {
        // A failed page must still reveal its offline/retry UI.
        long deadline = SystemClock.uptimeMillis() + 2000;
        splash.setKeepOnScreenCondition(() -> !ready && SystemClock.uptimeMillis() < deadline);
    }

    @Override
    public void onPageLoaded(WebView view) {
        if (ready) return;
        view.postVisualStateCallback(0, new WebView.VisualStateCallback() {
            @Override
            public void onComplete(long requestId) {
                ready = true;
            }
        });
    }

    @Override
    public void onReceivedError(WebView view) {
        ready = true;
    }
}
