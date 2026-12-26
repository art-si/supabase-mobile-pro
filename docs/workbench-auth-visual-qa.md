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

The isolated Edge run measures equality of both layouts to 1 CSS px, light/dark
contrast, reachable controls, image loading, and the top/right graphic edges.
It also checks unavailable third-party entries, 160% injected text roles,
forced colors, clear/reveal, invalid input, and register/recovery navigation.

For each app, build to an ignored output with the corresponding `VITE_*_API_URL`
set to `https://workspace-qa.invalid` or `https://platform-qa.invalid`; set its
publishable key to `sb_publishable_isolatedvisualfixture` and H5 auth callback
to `https://workspace-mobile.example.test/` or `https://platform-mobile.example.test/`.
Use Edge or set `BROWSER_CHANNEL`, and set `PLAYWRIGHT_MODULE` if Playwright
is installed in another checkout.

```text
node scripts/verify-workbench-auth-h5.cjs <workspace-build> <platform-build> <screenshots>
```

All browser requests are intercepted. No public auth provider, real account,
or Supabase environment is contacted by this check.
