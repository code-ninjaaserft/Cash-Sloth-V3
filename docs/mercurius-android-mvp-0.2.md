# Mercurius MVP 0.2 — mobile UX and expandable cart

2 December 2026 · **OP Faultir Chrysos / Mercurius**.
**Cash Sloth V3**, developed and published by **Faultir Softworks**.

## Version-control baseline

The owner explicitly authorized committing and pushing the completed 0.1 baseline.
It is commit `d5991ab2c967a7ff87a4f03090877f779a437853`, pushed on
`feature/mercurius-android-mvp-0.1`. Per the owner's subsequent instruction,
0.2 continues on **that same Mercurius branch**, in the existing
`Cash-Sloth-V3-Mercurius` worktree. No separate repository or main-branch merge
is used. The temporary 0.2 branch was removed before implementation.

The original desktop worktree remains on `main` with its unfinished desktop
settings, branding and localization work intact. The 0.1 baseline contained
79 reviewed files; only whitespace in two generated Gradle files was normalized
before committing it. The historical 0.1 report describes its original delivery
state. The owner has since reported successful physical Pixel 10 Pro XL functional
acceptance for 0.1, with landscape appearance specifically rejected.

## Assessment and design

The previous 974 × 448 landscape page spent about 149 pixels on branding and
navigation; its cart began at Y=553, below the visible viewport, and a fixed footer
covered part of the product grid. A width-only breakpoint added a product column
without creating a landscape workflow. Large tile heights, repeated card surfaces
and long one-page scrolling weakened visual hierarchy and screen utilization.

0.2 uses a bounded viewport and focused presentation components:

- `ui/catalog.tsx`: responsive product grid, selected quantities and save feedback.
- `ui/cart.tsx`: compact dock, cart lines and fixed checkout controls.
- `ui/sheet.tsx`: native modal dialog, scrolling body, pinned actions, focus loop,
  keyboard dismissal/restoration and short/reduced-motion transitions.
- `ui/product-editor.tsx`: editable product form with a reachable save action.
- `ui/checkout.tsx`: original cash flow with order summary and clear input feedback.
- `ui/layout.ts`: observes the layout chosen by CSS; owns no business state.

Emerald, restrained champagne navigation, product color accents and consistent
typography replace the larger generic cards and shadows. Touch controls stay at
least 48 CSS pixels. Icons are local SVG strokes; approved CS/V3 artwork is reused.
No fonts, icons, analytics or other resources are downloaded at runtime.

## Portrait, landscape and expanded cart

Portrait prioritizes a two-column product grid. A compact dock always shows item
quantity, exact cart value, expand affordance and cash checkout. The dock occupies
its own layout row and does not overlay product controls. The expanded cart is a
modal bottom sheet: heading and total/checkout remain fixed while lines scroll.
Buttons and Escape provide alternatives to gestures. The underlying page is
explicitly inert and hidden from assistive technology while a modal is active.
Nested clear confirmation also makes the underlying cart inert.

Landscape uses a product/cart split when the available app container is at least
46 rem wide. The right panel has a minimum of 18 rem; both product and cart areas
scroll independently while checkout stays visible. Product columns also respond
to the actual catalog panel width. Narrow windows and enlarged root text fall
back to the dock/sheet. Even that fallback gets a compact landscape header.
Short viewports reduce decorative spacing to retain reachable product controls.

The cart and optional cash entry remain in the existing controller across layout
changes. Cart presentation can remount, but no second cart/service/domain state
is created. Rotation while the cart is expanded restores its expanded intent when
returning to portrait. Safe-area variables continue to come from Capacitor; dialogs
fit resized viewports and scroll their bodies independently of pinned actions.

## Checkout and financial scope

Cash rounding, parsing, bounds and previews still use shared Domain helpers. An
order summary shows the original line snapshots and the rounding adjustment.
The rounded cash amount, optional received field, exact missing amount and change
are visually distinct. Confirmation retains the same explicit physical-cash
assertion. Failed or uncertain writes keep their recovery action available inside
the active modal; no receipt is manufactured by presentation state.

Domain, Application, Contracts, native ledger, schema and persistence adapter are
unchanged from the 0.1 commit. Idempotency, immutable sale records and commit-before-
success remain the existing implementation. The development application ID and
data directory stay the same so installing 0.2 with `adb install -r` retains 0.1
records. APK version is `0.2.0-dev`, Android versionCode 2.

## Build and Windows output isolation

The existing build commands still apply:

```powershell
. ./scripts/use-android-tooling.ps1
pnpm install --frozen-lockfile
pnpm android:build
```

On this machine, an old OneDrive Gradle zip-cache directory could not be removed
by the incremental packager. An optional generated-output root avoids that lock
without deleting or relocating application data:

```powershell
$mobileBuildRoot = "$env:LOCALAPPDATA\CashSloth\builds\mercurius-02"
./scripts/build-android.ps1 -NativeTests -BuildRoot $mobileBuildRoot
./scripts/test-android-recovery.ps1 -Device emulator-5554 -BuildRoot $mobileBuildRoot
# Lint the same relocated outputs:
$env:CASH_SLOTH_ANDROID_BUILD_ROOT = $mobileBuildRoot
$mobileInitScript = (Resolve-Path ./scripts/android-build-root.gradle).Path
./apps/android/android/gradlew.bat -p apps/android/android --init-script $mobileInitScript lintDebug
Remove-Item Env:CASH_SLOTH_ANDROID_BUILD_ROOT
```

The Gradle init script redirects only generated per-project build output. The
build helper restores its temporary environment value and copies the verified
debug APK back to the established delivery location:
`apps/android/android/app/build/outputs/apk/debug/app-debug.apk`.
QA has its own application ID/sandbox. Test fixtures never clear Development,
Beta, Stable or desktop data.

## Pixel acceptance for 0.2

Use the [0.1 USB debugging and ADB setup](mercurius-android-mvp-0.1.md), then:

```powershell
adb devices -l
adb -s PIXEL_SERIAL install -r ./apps/android/android/app/build/outputs/apk/debug/app-debug.apk
adb -s PIXEL_SERIAL shell am start -n com.faultirsoftworks.cashsloth.mobile.dev/.MainActivity
```

Do not uninstall or clear app data. Verify the existing six products and earlier
sale history, then:

1. Portrait: tap products rapidly; compare badges, dock count and exact total.
   Expand the cart, change quantities, remove a line and cancel/confirm clearing.
2. Rotate with the expanded cart open. Review the product-left/cart-right layout,
   visible checkout and independent scrolling. Rotate back and check quantities.
3. Prepare cash checkout, enter an amount, rotate and verify it remains entered.
   Check underpayment feedback, rounding, change, explicit confirmation and next sale.
4. With long product names and larger Android font/display size, review portrait,
   landscape, keyboard appearance, cutouts, gesture navigation and short windows.
5. In airplane mode, background/force-stop/restart with a draft and an open
   checkout. Verify recovery and exactly one recorded sale per confirmed payment.
6. Inspect `adb -s PIXEL_SERIAL logcat -b crash -d` if needed. Do not collect
   transaction payloads in verbose logs.

The owner must review the new landscape appearance on the Pixel separately from
the already accepted 0.1 financial functionality. Passing layout assertions or
screenshots alone does not establish owner visual acceptance.

See the [0.2 verification report](mercurius-android-mvp-0.2-report.md) for exact
executed checks, screenshots, APK fingerprint and remaining acceptance limits.
