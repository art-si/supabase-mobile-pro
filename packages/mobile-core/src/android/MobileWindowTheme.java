package com.artsi.mobile.core;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** On older WebViews Capacitor draws the safe area using the Activity theme. */
@CapacitorPlugin(name = "MobileWindowTheme")
public class MobileWindowTheme extends Plugin {
    @PluginMethod
    public void apply(PluginCall call) {
        boolean dark = call.getBoolean("dark", false);
        getBridge().executeOnMainThread(() -> {
            getContext().getTheme().applyStyle(dark ? R.style.MobileWindowDark : R.style.MobileWindowLight, true);
            call.resolve();
        });
    }
}
