# Mercurius MVP 0.2 — delivery and verification

2 December 2026 · **OP Faultir Chrysos / Mercurius**.
**Cash Sloth V3**, developed and published by **Faultir Softworks**.

The mobile UX update is implemented and available as a Development APK for
owner review. Landscape has been explicitly exercised on an Android 16 emulator
and visually inspected. **Physical Pixel acceptance for 0.2 is pending**, and the
desktop Electron regression suite is **not fully green**; see the exact limits
below. This is not a production release or a claim of owner visual acceptance.

## Branch and safety

- Branch: `feature/mercurius-android-mvp-0.1`, retained for 0.2 at the owner's request.
- Exact 0.1 baseline: `d5991ab2c967a7ff87a4f03090877f779a437853`, committed and
  pushed after explicit authorization. The owner also authorized committing and
  pushing the 0.2 update on the same branch.
- Worktree: `C:\Users\elved\OneDrive\Dokumente\GitHub\Cash-Sloth-V3-Mercurius`.
- Original desktop worktree and its 102 existing modified/untracked paths remain
  on `main`; unfinished desktop localization was not imported or edited.
- No separate repository, main merge, force-push, release or publication.
- The briefly created 0.2 branch was deleted before implementation. Git removed
  its worktree registration but could not completely delete its unused directory
  because of Windows path length. Automatic safety review rejected recursive
  cleanup with `blocked by policy`. Leftover files at
  `C:\Users\elved\OneDrive\Dokumente\GitHub\Cash-Sloth-V3-Mercurius-0.2` are not
  used and were not staged or pushed.

## UI and behavior

Portrait prioritizes the product grid, with a compact cart dock displaying total
quantity, exact amount, expand affordance and cash checkout. The dock is a layout
row rather than an overlay. A bottom sheet exposes all cart lines, quantity
controls, removal, clear confirmation and pinned total/checkout. Its item list
scrolls independently, and background controls are inert while the sheet is open.

Landscape uses a product-left/cart-right split when there is enough container
space. Product and cart scrolling are independent; checkout remains visible.
Smaller effective widths or larger text use the dock/sheet instead of squeezing
the side panel. The header also compacts in narrow landscape, and short viewports
remove secondary spacing to retain usable product space.

The design uses deep emerald, champagne navigation, restrained product colors,
consistent type and local SVG icons alongside the approved CS/V3 monogram.
Selected quantities and save feedback remain synchronized during repeated taps.
The layout is separated into focused presentation components without replacing
the existing controller/service or duplicating cart state.

Checkout now shows an order summary, original line prices, cash rounding, rounded
amount, optional cash received, exact underpayment feedback and change. The same
explicit physical-cash confirmation remains. Recovery actions are available
inside the active dialog after uncertain writes; a failed draft or checkout is
never presented as a completed sale.

Accessibility includes 48-pixel controls, visible focus, explicit labels,
quantity-aware product names, a modal focus loop and focus restoration, Escape
and button-based closing, reduced motion, and background/nested-modal isolation.
Forms and checkout keep primary actions separate from their scrollable content.

## Financial and persistence scope

Compared with the 0.1 baseline, **Domain, Application, Contracts, native ledger,
database schema and native persistence adapter are byte-for-byte unchanged**.
The existing action queue, durable confirmation and recovery controller behavior
are retained. No money calculation, idempotency rule, historical snapshot or
atomic commit behavior was rewritten. No dependencies were added.

The package remains `com.faultirsoftworks.cashsloth.mobile.dev`; 0.2 uses
versionCode **2** and versionName **0.2.0-dev**. An update via `adb install -r`
retains Development data. QA tests use a separate `.qa` sandbox; no production
or original desktop database was used.

## Executed checks

| Check | Result |
| --- | --- |
| Frozen dependency installation | Passed |
| Strict TypeScript | Passed |
| ESLint / architecture / dependency cycles | Passed |
| Vitest, including shared financial/persistence regressions | **45 files, 739 tests passed** |
| Mobile Playwright | **21 passed**: the 9 existing scenarios adapted to cart expansion plus 12 new responsive/accessibility/recovery scenarios |
| Layout coverage | 320×568, 412×915, 448×974/998, 672×360, 915×412 and 974×448; long names, 150% root text, simulated safe insets and keyboard-sized viewports |
| Native Android instrumented suite | **10 passed, 0 failed**, plus the externally phased recovery test intentionally skipped in the ordinary suite |
| Packaged rotation / real software keyboard | Passed through React → Capacitor → real SQLite, including quantity and received-amount preservation |
| Five-phase ADB force-stop recovery | **5/5 passed**, using actual process stops between phases |
| Extra native responsive tests at Android `font_scale=1.5` | **2 passed**; the previous emulator font setting was restored afterward |
| Frontend / Capacitor / Android debug build | Passed with isolated Gradle output; install and launch succeeded |
| APK signature and metadata | APK Signature Scheme v2 verified; version/application ID and SDK levels inspected with `aapt2` |
| Android lint | **0 app errors, 23 warnings**; upstream Capacitor lint baseline and Gradle deprecation notices remain |
| Desktop build | Passed |
| Electron UI regressions | Initial suite interrupted after timeouts; targeted retry: Foundation passed, existing first-sale test timed out again |
| Independent Node host | Smoke passed with Node 24.22.1 and SQLite 3.53.4 |
| Final emulator crash buffer | Empty |
| Physical Pixel 10 Pro XL, 0.2 | **Not run**: ADB inventory contained only the emulator |

Some initial browser runs stalled/timed out; the complete final mobile suite
passed all 21 scenarios. The desktop first-sale retry still exceeded its
90-second test / 180-second operation timeouts. No passing claim is made for the
full Electron suite, and the cause of that timeout has not been established.
Desktop application source was not changed to hide or bypass the failure.

Native tests used an API 36 x86_64 emulator in airplane mode. Browser tests use
a clearly separate test-only storage composition; native tests exercise the real
Android SQLite implementation. Screenshot capture waits for the native compositor
after rotation/IME animation; native keyboard verification also compares the save
action against the physical IME window boundary.

## APK and reproduction

- APK: `apps/android/android/app/build/outputs/apk/debug/app-debug.apk`.
- Size: **4,552,347 bytes**.
- SHA-256: `CF572461660CDAC51C1C2E068982CCF90EA746EA70A866DB1A1A66710F041714`.
- Min SDK 24, compile/target SDK 36. Debug signing only; no private signing key
  is committed or distributed.
- Use the [0.2 build/device guide](mercurius-android-mvp-0.2.md). On this machine,
  `scripts/build-android.ps1 -NativeTests -BuildRoot
  "$env:LOCALAPPDATA\CashSloth\builds\mercurius-02"` avoids a locked OneDrive
  incremental zip-cache. Only generated build output is relocated; the verified
  APK is copied back to the standard delivery path.

## Screenshots and visual review

The browser captures show the ordinary phone layout. Native captures additionally
record the 150% Android text stress case; the smaller effective width may select
the supported cart-sheet fallback. Assertions and these captures are engineering
evidence, not owner visual acceptance on the Pixel.

![Portrait selling and compact cart](assets/mercurius-0.2-portrait.png)

![Expanded portrait cart](assets/mercurius-0.2-cart.png)

![Landscape product/cart split](assets/mercurius-0.2-landscape.png)

Native evidence: [portrait](assets/mercurius-0.2-native-portrait.png),
[landscape](assets/mercurius-0.2-native-landscape.png),
[software keyboard](assets/mercurius-0.2-native-keyboard.png).

## Remaining acceptance and limits

The owner reported successful 0.1 functional Pixel acceptance; that does not
approve the new 0.2 visuals. Next, review the new landscape layout, large Android
text/display settings, actual Pixel cutouts/gesture navigation, keyboard and
rotation using the exact ADB checklist in the guide. Resolve the outstanding
desktop first-sale test timeout before claiming a fully green desktop E2E suite.

No full desktop parity, localization, Theme Studio, digital provider integration,
inventory, cloud sync, hardware support or financial/database rewrite was added.
The 0.1 limits, including cash-only sales and no backup/export, still apply.
