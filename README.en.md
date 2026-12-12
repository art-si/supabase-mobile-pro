# supabase-mobile-pro

The driver, shipper, and SMIS apps use the driver's design system. The main repository owns the shared theme, styles, font, components, and build tooling. Each Git submodule owns its business pages, authentication, permissions, API, routes, and release settings.

Use Node.js 22.13 or later and the pnpm version pinned in `package.json`.

```sh
git clone --recurse-submodules https://gitee.com/art-si/supabase-mobile-pro.git
cd supabase-mobile-pro
pnpm modules:install
pnpm dev:h5:driver
```

Use `pnpm modules:init` to check out the submodule commits recorded by the main repository. Use `pnpm modules:pull` to fast-forward the current branch of the main repository, then switch each submodule to `master` and fast-forward it to `origin/master`. Run `pnpm modules:status` to see which submodule commits differ from the recorded versions.

Each H5 development server prints local and network URLs. Vite starts from its default port and automatically tries the next port when occupied; applications do not have fixed ports. Open the printed Network URL from a device on the same LAN. Append `--port <port>` to choose a starting port, or `--strictPort` to fail if it is occupied.

Run `pnpm modules:list` from the root to see app aliases and registration status:

~~~sh
pnpm modules:install platform
pnpm dev:h5 platform
pnpm dev:h5:platform
pnpm dev:mp-weixin workspace
pnpm modules:check tms
pnpm build:h5 vms
pnpm build:mp-weixin workspace
pnpm modules:dispatch build:x:app-harmony platform
~~~

The existing shortcuts for Driver, Shipper, SMIS, Civic and Note are unchanged. The root dispatches
to each app's own scripts and runtime; for H5, the terminal reports the actual port after checking for conflicts.

Install, check and build commands accept multiple app aliases before options: `pnpm modules:install workspace platform tms vms`.
Development commands accept one app at a time. Without aliases, batch commands default to registered submodules.
Select a local-only scaffold explicitly (for example,
`pnpm dev:h5:mdm`), or add `--include-local` to include those currently present on this computer.
Use `--dry-run` to print the plan without running it. The app's own `build:h5` script sets its default output.
Published Note writes to `docs/` and is excluded from implicit builds. The remote Workspace, Platform, TMS and VMS repositories
default to `dist/build/h5/`; the current starter template uses `docs/`.
Always use a separate output for verification, such as passing `--outDir <directory>` to a single H5 or WeChat build command. In a batch,
use a separate path relative to each app, such as `pnpm build:h5 --outDir dist/qa-h5`. The dispatcher rejects
shared or nested output directories before building, including ones specified by `UNI_OUTPUT_DIR`.

Each app also supports independent use of `pnpm install --frozen-lockfile`, `pnpm dev:h5`, `pnpm dev:mp-weixin`,
`pnpm typecheck`, `pnpm build:h5` and `pnpm build:mp-weixin`. Harmony builds are available only for apps
that already declare that target.

Run `pnpm modules:build` from the main repository to build all H5 sites first, then the mini programs:

| Build | Output in each submodule | Build it separately |
| --- | --- | --- |
| Static H5 site | Set by the app’s `build:h5` script | `pnpm build:h5` |
| WeChat Mini Program | `dist/build/mp-weixin/` | `pnpm build:mp-weixin` |

Append one or more aliases from `pnpm modules:list` to build only those apps. Each H5 build includes `index.html`, `.nojekyll`, and relative asset URLs for hosting under a GitHub Pages repository path. If the Shipper backend is not connected, set `VITE_ENABLE_DEMO=true` before building to include the demo entry point.

After building a mini program, run `node scripts/check-weixin-wxss.mjs --compiler "<path to wcsc.exe>" <mini-program output>` on a machine with WeChat DevTools before testing workflows in its simulator. You can pass several output directories in one run.

Use the following release steps only for submodules that dedicate `docs/` to GitHub Pages. Never use a directory containing business documentation as a build target.

1. Commit the rebuilt `docs/` alongside the source changes. Use `git add -A -- docs/` to include both new assets and deletions of files replaced by the new build.
2. Push the submodules before committing and pushing the new pointers from the main repository. If the GitHub remote is named `github`, run `git push github master` in each submodule. If the main repository references Gitee submodule URLs, push those commits there as well before updating the pointers.
3. In **Settings → Pages** of each GitHub repository, select **Deploy from a branch → `master` → `/docs`**. Future pushes to that branch publish the updated static files. See the [GitHub Pages documentation](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).

## Android debug builds

The Driver and Shipper apps use Capacitor 8 to bundle their Uni-app H5 builds. Install JDK 21, Android SDK Platform 36, and Build-Tools 35.0.0, then set `JAVA_HOME` and `ANDROID_HOME`. Configure an HTTPS service endpoint with the same environment variables as the H5 app.

```sh
pnpm modules:install
pnpm build:android driver
pnpm build:android shipper
```

Run `pnpm build:android` to build both apps. Debug APKs are written to `artifacts/android/<app>/` with the local Gradle debug certificate. Run `pnpm android:sync <app>` to generate the Android Studio project at `dist/mobile-pro-android/android` inside the app's Git submodule. Common native resources are maintained in `scripts/android/`.

The Gradle Wrapper is used by default. If it cannot download Gradle, set `GRADLE_HOME` to a local installation of the same version (currently 8.14.3).

Edit the shared source in `packages/mobile-core/src`. Development, builds, and type checks copy it into each app's ignored `src/_mobile-core/` directory for the mini program compiler. Restart a running development server to pick up changes to the shared source. For a standalone app checkout, `pnpm install` downloads the pinned Gitee archive. A checkout under the main repository's `modules/` directory uses the local shared sources. Set `MOBILE_PRO_ROOT` to use a local platform checkout for joint development.

Use `MobileThemeCards` for reusable skin previews. Pass the selected value and options containing `id`, `name`, `description`, and `preview` colors (`background`, `surface`, `ink`, `accent`). It emits `update:modelValue`; each app owns its palettes, light or dark appearance, and persistence.

Use `MobileCalendarDate` with a local timestamp in `v-model` and control its panel with `v-model:visible`. It selects a date by default; `show-time` adds hour and minute selection in the same panel and returns a timestamp at minute precision. Use `trigger-id` to restore focus and `disable-future` to disallow future dates and times.

Pro owns the shared Vue, Pinia, Wot UI, Uni-app, build, and type-check tool versions. Each app's `mobile-pro` command uses the pinned archive and its installed dependencies. To upgrade, publish a tested Pro commit, then pin that same commit in each consumer and refresh their pnpm lockfiles.

Pro also owns the shared Capacitor platform, CLI, and plugin versions. Each native app selects the plugins it syncs through Capacitor's `includePlugins` setting.

Use `MobileConfirmDialog` for destructive confirmations, `.mobile-row--danger` for the centered sign-out row, and `MobileEmptyState` for empty lists and search results. Apps supply the text and action callbacks; the shared components own presentation and keyboard behavior.

Use `useOverlayFocus` for focus handling in custom overlays, `revealControl` to direct people to the first field that needs correction, and `MobileLoadError` to present load failures and retry actions consistently.
