# Workbench authentication visual regression

Workspace and Platform use the opt-in `MobileLogin` workbench layout instead of
per-page overrides. They keep their own marks, site identity, decorative assets,
authentication configuration, and routes. Login spacing, field and action
typography, semantic surfaces, and third-party states belong to Mobile Pro.

Run **Apple Design** (layout, typography, color, text fields, accessibility) and
**Impeccable** before changing this layout. Run **Break UI** (320px, long site
name, larger type, short landscape) and **Mobile Native** (touch targets,
capsule/safe areas, keyboard) afterwards. Browser screenshots and compilation
are not a substitute for a physical device pass.

For each app, open its actual H5 deployment and verify field alignment, light and dark contrast, touch targets, and the third-party providers enabled for that app. Check 320px, short landscape, and large text. Record the renderer and observed layout without saving account details.

From Pro, set MOBILE_AUDIT_URL to the authorized app page and MOBILE_AUDIT_API_ORIGIN to its Supabase origin. Set MOBILE_AUDIT_READ_PATH to the exact business endpoint you intend to verify, then run pnpm audit:live. Sign in and view a permitted business list. The command reports identity and read success without exporting the session or business rows.
