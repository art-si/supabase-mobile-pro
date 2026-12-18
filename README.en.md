# Supabase Mobile Pro

[简体中文](README.md) · **English**　|　[Workspace](https://art-si.github.io/supabase-mobile-pro/) · [Component demo](https://art-si.github.io/supabase-mobile-pro/demo/) · [Deployments](https://github.com/art-si/supabase-mobile-pro/actions/workflows/pages.yml) · [Gitee](https://gitee.com/art-si/supabase-mobile-pro) · [GitHub](https://github.com/art-si/supabase-mobile-pro)

[![uni-app](https://img.shields.io/badge/uni--app-Vue_3-27845f)](https://uniapp.dcloud.net.cn/)
[![Vapor](https://img.shields.io/badge/uni--app_x-Vapor-5746bb)](templates/starter/mobile-x.json)
[![Wot UI](https://img.shields.io/badge/Wot_UI-2-1668bf)](package.json)
[![TypeScript](https://img.shields.io/badge/TypeScript-6-3178c6)](package.json)
[![GitHub Pages](https://img.shields.io/badge/GitHub_Pages-H5-24292f?logo=github)](.github/workflows/pages.yml)

Build mobile business apps with **uni-app, Vue 3, TypeScript and Wot UI**. Start with a standalone project or bring a shared sign-in screen, navigation, forms and themes into existing apps. The companion workspace uses Supabase to load the applications each signed-in user can access.

The standard uni-app build targets H5 and WeChat Mini Programs. **uni-app x Vapor** builds use a separate set of commands and the HBuilderX toolchain.

## See it in action

| Appearance and themes | Date picker in dark mode | Workspace sign-in |
| :---: | :---: | :---: |
| [![Appearance settings with three color themes](docs/images/pages/appearance.png)](docs/images/pages/appearance.png) | [![Calendar in a bottom sheet](docs/images/pages/date-picker.png)](docs/images/pages/date-picker.png) | [![Mobile workspace sign-in screen](docs/images/pages/workspace-login.png)](docs/images/pages/workspace-login.png) |

The first two screenshots show the [interactive example](examples/pages/home.vue). The third shows the [mobile workspace](https://gitee.com/art-si/supabase-mobile-workspace) before sign-in. All three were captured in a browser from H5 builds. Select an image to see it at full size.

**First visit**　Sign in to the [workspace](https://art-si.github.io/supabase-mobile-pro/) with your organization account to see the apps you can access. The [component demo](https://art-si.github.io/supabase-mobile-pro/demo/) needs no account. Choose 暗色 (dark) and 青松绿 (pine green), then reload to check your settings. Try the date picker and the reset dialog.

## Run the preview locally

Use Node.js 24 and the pnpm version specified by `packageManager` in [package.json](package.json). The preview only needs the parent repository.

~~~sh
git clone https://gitee.com/art-si/supabase-mobile-pro.git
cd supabase-mobile-pro
pnpm install --frozen-lockfile
node scripts/build-pages.mjs
pnpm exec vite preview --outDir artifacts/pages --host 127.0.0.1
~~~

Open the URL printed by Vite. The complete static site is in `artifacts/pages/`. Rebuilding replaces that directory. The preview uses the starter and shared controls with its own home screen, leaving each application’s release files untouched.

## Choose a starting point

### Create a standalone app

Run these commands from a published Pro commit. The CLI pins the dependency to the full commit SHA. Choose a destination directory that does not yet exist.

~~~sh
node scripts/mobile-cli.mjs init ../my-mobile-app --pro "https://gitee.com/art-si/supabase-mobile-pro/repository/archive/$(git rev-parse HEAD).tar.gz"
cd ../my-mobile-app
pnpm install
pnpm dev:h5
~~~

Commit the generated `pnpm-lock.yaml` and use `pnpm install --frozen-lockfile` for subsequent installs. To distribute a local Pro archive, run `npm pack --ignore-scripts` and pass a path such as `file:../package-name.tgz` to `--pro`, relative to the new app. See the [integration and upgrade guide](docs/mobile-consumer.md) (Chinese).

### Run the existing workspace

From the Pro root, check out only the workspace. Each business app has its own repository and environment settings.

~~~sh
git submodule update --init -- modules/supabase-mobile-workspace
pnpm modules:install workspace
~~~

Create `.env.development.local` in the workspace directory using its [sample configuration](https://gitee.com/art-si/supabase-mobile-workspace/blob/master/.env.example). Set `VITE_WORKSPACE_API_URL` and `VITE_WORKSPACE_API_PUBLIC_KEY`. Run `pnpm dev:h5:workspace` from the Pro root, then sign in with an account from your organization.

| Run from the Pro root | What it does |
| --- | --- |
| `pnpm modules:list` · `pnpm modules:status` | Show aliases, registration status and checked-out revisions |
| `pnpm modules:install workspace platform` | Install dependencies for checked-out apps in the specified order |
| `pnpm dev:h5 platform` · `pnpm dev:mp-weixin workspace` | Start the platform H5 server or the workspace WeChat build in watch mode |
| `pnpm modules:check workspace` | Type-check the workspace |
| `pnpm build:h5 workspace --outDir dist/qa-h5` | Build H5 into a separate directory inside the workspace |
| `pnpm build:mp-weixin workspace --outDir dist/qa-mp-weixin` | Build for WeChat DevTools. Supply your own AppID |
| `pnpm test:starter` | Pack Pro, install the starter in a temporary directory and build H5 and WeChat |

<details>
<summary>Working across apps, revisions and output directories</summary>

- The workspace, platform administration, transport and vehicle management apps use `workspace`, `platform`, `tms` and `vms`. The driver, shipper, safety and journal apps use `driver`, `shipper`, `smis` and `note`. Check `pnpm modules:list` for the current list. Select `note` explicitly.
- `pnpm modules:init` checks out all recorded submodules and requires access to each repository. `pnpm modules:pull` fast-forwards the parent branch and the submodules, which may change the recorded revisions. To reproduce a pinned app, use `git submodule update --init -- <path>`.
- Use the H5 URL printed in the terminal. Pass `--port 5180` to set the starting port and `--strictPort` to stop if it is busy. Start one app at a time. Install, check and build commands accept multiple aliases and support `--dry-run`.
- `pnpm modules:build` builds H5 first, then WeChat. Each app’s `build:h5` controls its release directory. For verification, run platform-specific builds with non-overlapping relative output directories to protect existing `docs/` files. Validate WXSS with `node scripts/check-weixin-wxss.mjs --compiler "<path to wcsc.exe>" <WeChat output>`.
- Some development checkouts also provide `dev:h5:workspace:local`, `dev:h5:workbench`, `modules:check-auth` and `check:cross-platform`. Use them only when listed by `pnpm run`. Apps with separate sign-in flows keep their own sessions.

</details>

## Build targets

| Target | Build path | Requirements |
| --- | --- | --- |
| H5 / WeChat Mini Program | uni-app + Vue 3 | Use the regular `dev:*` and `build:*` commands. Pages publishes the H5 output |
| Web / WeChat / Android / iOS / HarmonyOS | uni-app x + Vapor | Check the app’s `mobile-x.json` and `build:x:*` scripts. Install HBuilderX with its compiler plugin and set `HBUILDERX_ROOT` |
| Driver and shipper Android debug APKs | Capacitor 8 bundles each app’s H5 build | Install JDK 21, Android SDK Platform 36 and Build-Tools 35.0.0. Set `JAVA_HOME` and `ANDROID_HOME` |

The [starter configuration](templates/starter/mobile-x.json) enables `"uni-app-x": { "vapor": true }`. In an app with the corresponding target, run `pnpm build:x:web`. From the Pro root, use a command such as `pnpm modules:dispatch build:x:app-harmony platform`. Each app owns its signing, permission settings and device tests.

<details>
<summary>Build an Android debug APK</summary>

After checking out and installing the driver or shipper app, run `pnpm build:android driver` or `pnpm build:android shipper`. Run `pnpm build:android` to build both when both are installed. Debug APKs appear in `artifacts/android/driver/` and `artifacts/android/shipper/`. They use your local debug certificate and the version from each app’s `src/manifest.json`.

For Android Studio, run `pnpm android:sync driver` or `pnpm android:sync shipper`, then open `dist/mobile-pro-android/android` in that app. The build uses the Gradle Wrapper by default. Set `GRADLE_HOME` to use a matching local installation.

</details>

## Publish H5 with GitHub Actions

[Mobile H5 Pages](.github/workflows/pages.yml) runs on pushes to `master` on GitHub and supports manual runs. The [preview URL](https://art-si.github.io/supabase-mobile-pro/) becomes available after the first successful deployment. For a fork, use the URL from its deployment.

1. Sync `master` to GitHub and enable Actions for the repository.
2. Under **Settings → Pages → Build and deployment → Source**, select **GitHub Actions**. If the `github-pages` environment limits deployment branches, add `master` under **Settings → Environments → github-pages** and keep the existing rules.
3. Open **Actions → Mobile H5 Pages → Run workflow** and choose `master`. Open the deployed URL from the `github-pages` environment. To host the same build yourself, download `supabase-mobile-pro-h5` from the run’s **Artifacts** section within 14 days.

| Site | Repository configuration |
| --- | --- |
| Interactive example (default) | No variables required. Builds the example and shared controls from this repository |
| Workspace, apps and demo | Under **Settings → Secrets and variables → Actions → Variables**, set both `VITE_WORKSPACE_API_URL` (HTTPS API origin) and `VITE_WORKSPACE_API_PUBLIC_KEY` (starting with `sb_publishable_`). Run the workflow again |

The workflow fetches nine pinned submodules from Gitee. No GitHub mirrors are required. Sign in to the [workspace](https://art-si.github.io/supabase-mobile-pro/) once to open authorized apps. Platform, [master data](https://art-si.github.io/supabase-mobile-pro/apps/mdm/), transport, vehicle management, safety, driver and shipper run their full clients inside the workspace. Finance, HR, warehousing, manufacturing, supply chain and equipment open as workspace modules. Driver and shipper access also requires the corresponding business profile.

### Shipping the workspace and individual apps

Run `pnpm dev:h5:workspace:local` from Pro and open the printed `http://workspace.localhost:<port>/` URL. The seven clients build on first use. The workspace checks directory access, app identity, origin, port and API project. Notes and Fishing retain separate accounts.

| Delivery | Installation | Scope |
| --- | --- | --- |
| Built-in pages | Install only the workspace | Home, account and bundled lookup pages. Rebuild the workspace to add native pages |
| Online services | Deploy the service. No separate store listing is needed for the web client | The combined H5 site includes seven full clients and six lookup modules. Verify sign-in, return navigation and access separately in native web views |
| Separate apps | Native launches require an installed app, app links and a fallback | Apps with independent releases or device permissions |

Use **Platform Management → Applications → Configure entry → Workspace** on desktop or mobile. Transport, driver and shipper have separate settings. Availability can be narrowed to specific tenants, roles and platforms, within existing grants. The two personal tools retain independent accounts.

1. Enable the production H5 endpoint and make it visible. Choose a bundled client, online service or standalone app. Configure login, maintenance and the fallback for a missing app. Standalone links must be registered by the target app. Browsers use the HTTPS link’s own landing page if the app is missing.
2. Export the package plan on desktop or copy the saved plan on mobile. Save it as `workspace-plan.json`. The plan contains only a version and client IDs per target. Initialize the selected submodules, install dependencies and configure the public production workspace settings.
3. Build from the Pro root. The first command generates WebView assets. The second builds a debug APK with JDK 21, Android SDK 36 and Build-Tools 35.0.0. It installs the pinned Capacitor 8 dependencies in `artifacts/workspace-android-host` on first use. Use `ios` or `harmony` in the first command to generate assets for a matching host with the correct secure origin, link handling and signing.

```sh
pnpm build:workspace android workspace-plan.json
pnpm build:android workspace
```

Inspect `artifacts/workspace-android/workspace-package.json` for bundled clients and lookup pages. Changes to bundled content require a rebuild and install. Online, standalone, audience and availability updates apply on directory reload. Old assets are removed on the next build. Set `PAGES_BASE_URL` and matching production endpoints for a different online deployment. GitHub Pages continues to publish the complete H5 site. Standalone apps receive no workspace credentials. Mini programs use the configured mini program entry.

Choose **返回工作台** (Back to workspace) to return to the app list. Direct links such as the [standalone platform](https://art-si.github.io/supabase-mobile-pro/apps/platform/) keep their own sign-in flow and omit this button. The component demo remains at `demo/`.

A missing value, an insecure API URL or a server key stops the build. For password recovery or third-party sign-in, configure `VITE_WORKSPACE_H5_AUTH_REDIRECT_URL` and `VITE_WORKSPACE_H5_OAUTH_REDIRECT_URL` as needed. Use same-origin URLs that include the repository path and register the callbacks with your authentication service.

**Public configuration**　Visitors can read client-side `VITE_*` values. Use only publishable settings. Keep database passwords, server credentials and personal access tokens out of the build. Pages serves the static frontend. The workspace requires a reachable backend, valid accounts and access rules. Each app can also be deployed independently.

## Code and design resources

| Location | What you’ll find |
| --- | --- |
| [packages/mobile-core/src](packages/mobile-core/src) | Sign-in, navigation, fields, search, date pickers, dialogs, loading and error states, typography, safe areas and back behavior |
| [templates/starter](templates/starter) · [examples/pages](examples/pages) | Standalone starter and the public preview screen |
| [scripts](scripts) · [modules](modules) | The `mobile-pro` CLI, app commands and independent repositories. Each app owns its brand, data, routes and authorization |
| [Mobile Liquid Glass](.agents/skills/mobile-liquid-glass/SKILL.md) · [Appearance](docs/apple-mobile-appearance.md) | Guidelines for navigation, overlays, light and dark themes, and readability |
| [Component review](docs/mobile-component-audit.md) · [Tree selection](docs/mobile-tree.md) · [Font licensing](packages/mobile-core/assets/fonts/README.md) | Component boundaries, interactions and typeface documentation |

Import shared code from `@mobile-core/`. Development, type-checking and builds generate `src/_mobile-core/` in each app. Edit the original source in Pro. Run `pnpm exec mobile-pro design` inside an app to locate the design guidance shipped with its pinned dependency. If install scripts are disabled, run `pnpm exec mobile-pro design --link`.

**Related projects**　[Art Supabase Pro](https://gitee.com/art-si/art-supabase-pro) · [Mobile workspace](https://gitee.com/art-si/supabase-mobile-workspace) · [Liquid Glass Skills](https://gitee.com/art-si/liquid-glass-skills)

**Search terms**　uni-app x Vapor (蒸汽模式) · Wot Design (Wot UI 2, `@wot-ui/ui`) · Liquid Glass · WeChat Mini Program · HarmonyOS

`uni-app` `uni-app-x` `vapor-mode` `wot-design` `wot-ui` `vue3` `typescript` `pinia` `supabase` `liquid-glass` `mobile-ui` `h5` `wechat-miniprogram` `android` `ios` `harmonyos` `capacitor` `github-pages`
