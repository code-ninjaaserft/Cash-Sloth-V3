# Mercurius Android MVP 0.1 — delivery report

30 November 2026 · **OP Faultir Chrysos / Mercurius**.
**Cash Sloth V3**, developed and published by **Faultir Softworks**.

The Android MVP is implemented, debug-built, installed and exercised offline on
an Android 16 emulator. Physical Pixel 10 Pro XL acceptance is **pending**;
this is a Development test APK, not a production release.

## Git and working-tree safety

- Exact branch: `feature/mercurius-android-mvp-0.1`.
- Base commit: `8ff9a4ab164b2a9f504fcc1e8b9d2be14fe9682b`.
- Separate worktree: `C:\Users\elved\OneDrive\Dokumente\GitHub\Cash-Sloth-V3-Mercurius`.
- Original worktree remains on `main`, with its 102 pre-existing modified or
  untracked paths retained. No desktop working files were edited, reset,
  stashed or committed. No main-branch modification, merge, push or publication.
- The only selected uncommitted desktop input is the approved CS/V3 PNG,
  copied read-only as the explicitly requested mobile branding reference.
  Unfinished desktop 0.5a–0.5c code was not included.
- All Mercurius changes remain uncommitted for review.

## Delivered behavior and structure

`apps/android` contains a dedicated React/TypeScript phone UI, real Capacitor
Android project, typed native adapter and local Java SQLite plugin. Portable
mobile contracts and an async application service live in the existing
`contracts` and `application` packages. The existing `domain` package supplies
Rappen validation, integer CHF parsing/formatting, cash rounding, cart snapshots,
quantity changes and sale/checkout invariants; its production code is unchanged.
No Electron, Node driver, filesystem, desktop IPC or Drizzle adapter is bundled
into the Android runtime. Architecture checks enforce this separation.

Implemented: six seeded/editable slots, renaming, price/color changes,
activation/deactivation/replacement, two-column touch selection, quantity badges,
rapid queued taps, cart quantity/removal/confirmed clearing, fixed checkout,
CHF 0.05 rounding, optional received cash, underpayment prevention, change,
durable success/next-sale flow and the most recent 20 immutable sale details.
The app includes approved PNG/adaptive launcher assets, safe-area handling,
keyboard-resizable dialogs, portrait/landscape layouts and accessible controls.

## Persistence and recovery

Android's built-in SQLite has a versioned schema, WAL, FULL synchronous writes,
bounded lock waiting and revision checks. Catalog and active cart are durable.
Prepared checkout and operator-confirmed received cash survive restart.
Sale insertion, historical snapshots, cart consumption and a recoverable receipt
commit atomically. Unique checkout keys and immutable-sale triggers guard
idempotence. Success follows commit and validated readback. A lost reply locks
further mutation until status inspection; recovery never automatically takes
payment or creates another sale. Confirmed pending cash requires deliberate
completion using the original key. Unknown/corrupt state fails closed.

The Development ID is `com.faultirsoftworks.cashsloth.mobile.dev`; native tests
use a separate `.qa` sandbox. No network permission, external resources, server,
account, analytics or telemetry is required. Capacitor verbose logging and
WebView debugging are disabled. Cloud backup and device transfer are excluded.
Desktop data directories and schema migrations are unchanged.

## APK and reproduction

- File: `apps/android/android/app/build/outputs/apk/debug/app-debug.apk`.
- Size: **4,786,158 bytes**.
- SHA-256: `8C013A3F3F3EA2A1466C05C8E5E8E5B574D20A26A6C11356CFA0B004B87F1B8A`.
- Display name **Cash Sloth**; version `0.1.0-dev`; min SDK 24, target SDK 36.
- APK structure/package metadata inspected with `aapt2`; APK Signature Scheme
  v2 verified with `apksigner`; installation with `adb install -r` succeeded.
- Node 24.22.1, pnpm 11.25.0, React 19.3.1, TypeScript 6.0.3, Vite 8.3.8,
  Capacitor 8.6.3, JDK 21, Gradle 8.14.3 and AGP 8.13.0.
- From this worktree: `. ./scripts/use-android-tooling.ps1`,
  `pnpm install --frozen-lockfile`, then `pnpm android:build`.
- Full commands, prerequisites, emulator and Pixel ADB workflow:
  [build/device guide](mercurius-android-mvp-0.1.md).
  Design evidence: [ADR 0006](adr/0006-mercurius-android-cash-ledger.md).

## Executed verification

| Check | Observed result |
| --- | --- |
| Frozen pnpm install | Passed |
| TypeScript strict typecheck | Passed |
| ESLint and architecture/cycle checks | Passed; Android platform/presentation restrictions included |
| Vitest | **45 files / 739 tests passed**, including **35 new mobile use-case tests** |
| Mobile Playwright UI | **9 passed**: rapid taps, quantities, edit, cash/change/underpayment, rollback/lost response, clear confirmation, touch targets and overflow at 320×568, 412×915 and 915×412 with enlarged text / reduced keyboard-like viewport |
| Android native suite | **8 passed**, 0 failed; 1 externally orchestrated recovery test intentionally skipped without its phase argument |
| Real SQLite adapter | Initialization/versioning, reopen, catalog persistence, cash assertion, atomic rollback, idempotence, conflicting replay, immutable sales and invalid payloads passed |
| Packaged Android UI | Real React → Capacitor → SQLite product editing and cash sale passed in airplane mode; lifecycle/recreation retained records |
| Force-stop recovery script | **5/5 phases passed** with actual ADB force-stop between runs: draft, prepared checkout, confirmed cash, settlement and durable receipt; no duplicate sale |
| Debug APK build / native sync / signing | Passed; APK installed and launched on API 36 emulator |
| Android lint | Passed with **0 app errors / 25 warnings**; see limitations below |
| Desktop build and Electron regression | **14 passed**, covering catalog/variants, cash/card/TWINT, mixed rounding, refunds, reconciliation, IPC and scrolling on the committed MVP 0.4 baseline |
| Independent Node host | Built host smoke passed, SQLite 3.53.4 under Node 24.22.1 |
| Android crash buffer after final tests | Empty |
| Physical Pixel 10 Pro XL | **Not run**: ADB inventory contained only the emulator |

Native tests used a headless API 36 x86_64 emulator with WHPX acceleration and
airplane mode enabled. Process-loss coverage includes a deliberately injected
interruption after durable cash confirmation. Browser tests use an explicitly
test-only storage adapter; persistence claims above come from the native SQLite
suite and the packaged UI, not from browser mocks.

Desktop regression results apply to the committed baseline used by Mercurius.
The original uncommitted Settings Foundation, Theme Studio and localization work
was neither imported nor rerun; its source working tree was left intact.

![Installed Android selling screen](assets/mercurius-0.1-selling.png)

## Known limitations and next step

No known failing financial or recovery test remains. Pixel-specific cutouts,
software keyboard, OS font scaling, gesture navigation and physical usability
still need owner acceptance. API 24/25 and other Android versions were not
emulated. Hardware power loss and real storage exhaustion were not reproduced;
transaction failure was injected and lost replies were tested.

The Android lint warnings concern pinned dependency update notices, generated
template resources, legacy/round icon shape/duplicates and optional monochrome
launcher artwork. The Capacitor dependency carries its upstream lint baseline;
the build also reports Gradle deprecations for a future Gradle 9 upgrade. These
do not make the debug APK a production release. Approved monochrome source art
is not available, so none was invented.

Only German UI, Development/debug distribution and cash sales are delivered.
No backup/export, release signing, refunds, digital tenders, tax management,
inventory, receipt hardware or synchronization. All history is retained locally,
but only the last 20 sales are displayed. Uninstall/clear-data deletes records.
Private signing keys are not included. No Play Store publication occurred.

Next: run the documented Pixel acceptance, then scope a versioned local
backup/export and restore milestone before broader use. Keep payment-provider
and desktop-sync work separate.
