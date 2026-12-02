# ADR 0006 — Mercurius Android cash ledger

Date: 2026-11-30. Status: accepted for Android MVP 0.1.
Internal operation: **OP Faultir Chrysos**, suboperation **Mercurius**.
Public product: **Cash Sloth V3**; developer/publisher: **Faultir Softworks**.

## Context and compatibility

The committed MVP 0.4 baseline contains portable money, cart and cash-sale rules,
but its `PosStore.transaction` callback is synchronous. Capacitor's bridge is
asynchronous. Adapting that callback by pretending asynchronous writes are
synchronous would break commit guarantees. Desktop's `node:sqlite` and Drizzle
adapter require Node and cannot execute in Android's WebView. `better-sqlite3`
does not solve that platform mismatch.

Use React 19.3.1, TypeScript 6.0.3, Vite 8.3.8 and pnpm 11.25.0 from the existing
workspace. Pin Capacitor core, Android and CLI together at **8.6.3**, within the
maintained Capacitor 8 line, rather than adopting Capacitor 9. Its Node >=22
requirement accommodates the repository's pinned Node 24.22.1. The generated
Android project uses JDK 21, Gradle 8.14.3, AGP 8.13.0, min SDK 24 and
compile/target SDK 36. These combinations built and executed on the API 36
emulator. See the [official Capacitor 8 requirements](https://capacitorjs.com/docs/updating/8-0).

## Decision

Add an async mobile application service and runtime-validated mobile contracts;
leave all existing synchronous desktop ports and migrations intact. Reuse Domain
money parsing/formatting, bounds, cash quotes/payments, immutable cart snapshots,
quantity mutation, checkout and sale validation. The mobile use case coordinates
the narrower cash-only workflow, without depending on React or Capacitor.

Use Android's maintained platform `SQLiteOpenHelper` through a local Capacitor
plugin, following [Capacitor's custom native plugin mechanism](https://capacitorjs.com/docs/android/custom-code).
This adds no third-party SQLite driver, SQLCipher binary, ORM or browser storage
fallback. The adapter exposes only initialization, state read, revision-checked
state save, atomic sale completion and the last 20 sales. It exposes no arbitrary
SQL, paths or files. Input consistency checks in Java defend this privileged
boundary; shared Domain rules remain authoritative for financial calculation.
Loaded data is checked again with strict Zod schemas and Domain invariants.

The version-1 database contains one revisioned register aggregate and an
append-only sale table. The aggregate holds exactly six configured slots, the
active cart, an open checkout and the unacknowledged last receipt. Sale JSON
contains immutable product/name/price/payment/time snapshots. Primary and unique
checkout keys plus immutable-sale triggers prevent duplicate or rewritten sales.
Unknown schema versions fail closed; no destructive upgrade fallback exists.

WAL, FULL synchronous writes and a bounded busy timeout are configured on open.
Every draft/catalog edit commits before the UI updates. After checkout preparation
is persisted, an explicit operator action records received cash and confirmation
time in a separate transaction. Completion then inserts the sale and atomically
replaces the consumed cart with a fresh cart and a durable receipt. Success is
shown only after commit and a validated readback. The checkout key determines
the sale identity, so retries refer to the original sale. No physical transfer is
ever automatically repeated.

After a failed or lost bridge reply, editing and payment actions lock until a
read-only reload succeeds. A confirmed checkout requires explicit completion
with the same key. A committed but unacknowledged receipt reappears on restart.
A prepared checkout may have been interrupted around physical cash receipt:
the operator must establish whether cash was received, re-enter the amount if
needed, and either confirm it or explicitly assert that no cash was received.
Software cannot infer or undo that physical event.

## Environment and security

MVP 0.1 ships only the Development application ID
`com.faultirsoftworks.cashsloth.mobile.dev`. QA uses a separate `.qa` application
ID/sandbox. Future Beta and Stable distributions must use distinct IDs and data;
they are not implemented by this milestone. Android data remains separate from
all desktop channel directories. Auto Backup and network permission are disabled;
CSP disallows outbound connections, frames and remote resources. No telemetry,
external server, account or live-reload URL is packaged. WebView debugging is off.

The approved CS/V3 artwork was explicitly copied from the original desktop
working tree into `apps/android/branding/approved-cs-v3.png` (SHA-256
`d050de737c421dd5e9c499fb596728a4f51dbe6a046f50d661490e0f7b835a66`).
This is the sole selected uncommitted desktop asset used, as requested for mobile
branding. No unfinished desktop implementation was imported. Android PNG and
adaptive assets are reproducibly derived with generous monogram insets; no `.ico`
conversion or replacement artwork is used.

## Tradeoffs

The aggregate is intentionally bounded to the six-slot register and a cart with
at most 1000 snapshot lines. Historical sales remain separate and unbounded;
the UI reads only the most recent 20. This MVP has no export, backup/restore,
refunds, digital tenders, tax management or sync. Uninstalling/clearing application
data removes local records; `adb install -r` preserves them. Debug signing is for
development testing only. See [build and device instructions](../mercurius-android-mvp-0.1.md).
