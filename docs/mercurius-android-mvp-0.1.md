# Mercurius — Android MVP 0.1

**Cash Sloth V3**, developed by **Faultir Softworks**.
Internal operation: **OP Faultir Chrysos**, suboperation **Mercurius**.
Target: Friday evening, 4 December 2026. Prepared on 30 November 2026.

## Workspace and implementation

Worktree: `C:\Users\elved\OneDrive\Dokumente\GitHub\Cash-Sloth-V3-Mercurius`.
Branch: `feature/mercurius-android-mvp-0.1`.
Base: `8ff9a4ab164b2a9f504fcc1e8b9d2be14fe9682b` (committed MVP 0.4).
The original `Cash-Sloth-V3` worktree stays on `main` with its existing
uncommitted desktop 0.5a/0.5b/0.5c work intact. No commit, push, merge or release
is part of this delivery. The approved mobile icon is the only deliberately
copied asset from that uncommitted work; see [ADR 0006](adr/0006-mercurius-android-cash-ledger.md).

| Location | Responsibility |
| --- | --- |
| `apps/android/src` | Phone UI and composition |
| `apps/android/src/platform/native-store.ts` | Typed Capacitor persistence adapter |
| `apps/android/android` | Real Gradle/Capacitor Android project and native SQLite plugin |
| `packages/contracts/src/mobile.ts` | Strict mobile wire/storage schemas and API |
| `packages/application/src/mobile-service.ts` | Async cash use cases and recovery |
| `packages/domain` | Reused money, cart, cash rounding and snapshot invariants |
| `tests/mobile` + `apps/android/test-ui` | Browser-only UI test composition, excluded from APK |

The app provides six editable/demo-seeded product slots, names, CHF prices,
activation and six visual colors. Tap tiles to add products; adjust/remove cart
lines, or confirm clearing the cart. Historical names and prices remain unchanged.
The cash dialog shows rounding, optional amount received, underpayment rejection
and change. A durable receipt leads directly to the next sale. The last 20 sales
are viewable with their original item and payment details. Core operations work
offline. The interface is German, portrait first and responsive to landscape.

## Windows build

Prerequisites: Node **24.22.1**, pnpm **11.25.0**, JDK **21**, Android SDK platform
**36**, build tools **36.0.0** (AGP also selects 35.0.0), and platform-tools/ADB.
Gradle 8.14.3 is supplied by the wrapper. The first dependency/SDK build requires
internet; the installed app does not. Install SDK packages with Android Studio's
SDK Manager, or compatible command-line tools. Set `JAVA_HOME` and `ANDROID_HOME`
for your installation. No machine-specific SDK paths are committed.

From the Mercurius worktree in PowerShell:

```powershell
. ./scripts/use-android-tooling.ps1
node --version
pnpm --version
pnpm install --frozen-lockfile
pnpm android:build
```

The helper recognizes this machine's portable Node, JDK and SDK, while honoring
an existing `JAVA_HOME` / `ANDROID_HOME`. On another machine configure these
before running it. The build script fails on frontend, sync, Gradle or signature
verification failure. Equivalent explicit commands are:

```powershell
pnpm --filter @cash-sloth/android build
pnpm --filter @cash-sloth/android exec cap sync android
./apps/android/android/gradlew.bat -p apps/android/android assembleDebug
```

APK: `apps/android/android/app/build/outputs/apk/debug/app-debug.apk`.
Visible name: **Cash Sloth**. Package: `com.faultirsoftworks.cashsloth.mobile.dev`.
This is a debug-signed Development build; no release key or Play publication is
provided. Regenerate branding only when needed with
`./scripts/generate-android-branding.ps1`.

## Automated verification

```powershell
pnpm typecheck
pnpm lint
pnpm test
pnpm exec playwright install chromium
pnpm test:mobile
pnpm build
pnpm test:smoke
# With a running emulator / explicitly selected compatible test device:
./scripts/build-android.ps1 -NativeTests
./scripts/test-android-recovery.ps1 -Device emulator-5554
```

Native tests use a separately installed `.qa` application. SQLite tests create
unique test databases; UI/recovery tests reset only the QA sandbox database.
The recovery script runs five instrumented phases separated by actual ADB
force-stops: sale plus draft, draft restoration plus preparation, prepared
checkout restoration, durable cash confirmation restoration plus explicit
settlement, and receipt restoration without duplicate settlement. Run it after
building `assembleQaAndroidTest`; the normal native suite deliberately skips
this externally orchestrated test when no phase is supplied.

For an emulator: create an API 36 x86_64 AVD in Android Studio, or install
`emulator` and `system-images;android-36;default;x86_64` and create an AVD with
`avdmanager`. Start it before native tests. The development machine supports
WHPX hardware acceleration. The test run used a headless API 36 emulator.

## Pixel 10 Pro XL: practical USB test

1. On the phone open **Settings → About phone → Build number** and tap seven
   times; confirm the device PIN if prompted.
2. Open **Settings → System → Developer options**, enable **USB debugging**.
3. Connect with a data-capable USB cable. Unlock the phone and accept the
   computer's RSA debugging prompt. Install Google's USB driver on Windows if
   Device Manager shows an unrecognized Android device.
4. In the Mercurius PowerShell session run `. ./scripts/use-android-tooling.ps1`
   then `adb devices -l`. The Pixel must show `device`, not `unauthorized`.
5. Use its actual serial in place of `PIXEL_SERIAL` below, especially while an
   emulator is also connected:

```powershell
adb -s PIXEL_SERIAL install -r ./apps/android/android/app/build/outputs/apk/debug/app-debug.apk
adb -s PIXEL_SERIAL shell am start -n com.faultirsoftworks.cashsloth.mobile.dev/.MainActivity
```

6. Under **Produkte**, rename a slot, enter `4.03`, choose a color and save.
   Deactivate/reactivate another slot. Close and reopen the app; confirm changes.
7. Tap the edited product several times. Increase/decrease quantity, remove a
   line and verify the clear confirmation. Change its price with an active cart
   and verify that old and new snapshot prices remain separate.
8. Checkout: verify `4.03 → 4.05`, reject an amount below `4.05`, enter `10.00`
   and verify `5.95` change. Confirm actual cash receipt and check success only
   after storage. Open **Verkäufe** and inspect the record. Continue with a new
   sale.
9. Enable **airplane mode** on the phone and repeat selling, editing and restart.
10. Background/resume the app. Then force-stop and launch while a cart is open,
    and separately while the payment dialog is prepared and after sale success:

```powershell
adb -s PIXEL_SERIAL shell am force-stop com.faultirsoftworks.cashsloth.mobile.dev
adb -s PIXEL_SERIAL shell am start -n com.faultirsoftworks.cashsloth.mobile.dev/.MainActivity
```

11. Verify retained cart quantities, original sale snapshots, and exactly one
    sale per confirmation. A prepared checkout requires checking whether cash
    was already received. A confirmed pending checkout must be completed with
    its saved key; never take cash twice. An unacknowledged receipt must reappear.
12. Test portrait/landscape, a long product name, enlarged Android font/display
    size, visible keyboard and gesture/three-button navigation. Check cutouts,
    reachable checkout controls and absence of horizontal scrolling.
13. Inspect crash diagnostics, without collecting transaction payloads:

```powershell
adb -s PIXEL_SERIAL logcat -b crash -d
adb -s PIXEL_SERIAL shell dumpsys package com.faultirsoftworks.cashsloth.mobile.dev
```

Do not uninstall or clear app storage to update the APK: all data is local and
there is no backup/export in 0.1. `install -r` is the update path for the same
debug signing identity. Physical Pixel verification remains pending unless
explicitly recorded in the completion report.

## Limitations and next milestone

Development/debug distribution only. No release signing, backup/export, refunds,
digital/mixed payments, synchronization, inventory, accounts, receipt hardware or
five-language UI. Database and JSON versions are explicit; unrecognized versions
block operation without resetting records. The UI intentionally shows only the
latest 20 immutable sales. Real physical cash anomalies still require operator
investigation; software cannot undo a cash transfer.

Recommended next Mercurius milestone: complete Pixel acceptance, then design a
versioned local backup/export and recovery workflow before wider distribution.
Keep further payment methods and desktop synchronization outside that milestone
unless separately requested.
