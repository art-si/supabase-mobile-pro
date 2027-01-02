package uts.sdk.modules.mobileProGlass;

import android.os.Looper;
import android.view.View;
import android.view.ViewGroup;

/** Keep a dismissed sheet from handing its caret to an unrelated form field. */
public final class GlassSheetFocus {
    private GlassSheetFocus() {}

    public static int release(View sheet, View workspace) {
        if (!(workspace instanceof ViewGroup)) return -1;
        if (Looper.myLooper() != Looper.getMainLooper()) {
            return sheet.post(() -> release(sheet, workspace)) ? 1 : -1;
        }
        // Vapor may mount the fixed surface beside the workspace. On a
        // close-button tap the IME's focus proxy can already own the caret.
        View focused = sheet.findFocus();
        View root = sheet.getRootView();
        if (focused == null || !sheet.isInTouchMode() || !sheet.isAttachedToWindow()
                || root != workspace.getRootView() || root.findFocus() != focused) return 0;

        // clearFocus synchronously asks the root to pick a replacement.
        // Exclude this page only during that lookup. Never change a field's
        // enabled state, the system IME, or the order for hardware navigation.
        ViewGroup page = (ViewGroup) workspace;
        int policy = page.getDescendantFocusability();
        try {
            page.setDescendantFocusability(ViewGroup.FOCUS_BLOCK_DESCENDANTS);
            focused.clearFocus();
        } finally {
            page.setDescendantFocusability(policy);
        }
        return 1;
    }
}
