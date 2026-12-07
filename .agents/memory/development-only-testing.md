---
name: Development-only testing boundary
description: Project-specific boundary for test setup, credentials, and production changes.
---

Run setup and verification against the isolated development environment. Do not use production credentials or modify production unless the user explicitly validates that specific production action.

**Why:** The user explicitly requires development-only work and separate validation before any production change.

**How to apply:** Prefer development-specific variable and secret names, and ensure application code ignores those values in production. Never ask the user to paste credentials into chat.

Keep any disposable local PostgreSQL server owned by an explicit background shell task, and stop it after verification.

**Why:** Starting it with `pg_ctl` from a completed shell reported success but left no running server for the next tool call in this environment.

**How to apply:** Run `postgres` as the tracked background process, bind it to localhost on a separate port, use isolated test schemas, then stop it and remove only that test cluster.

Keep MFA enrollment secrets and recovery codes only in test-process memory, and arrange cleanup before signing out. Restore the fictitious account's original factor state even if the browser check fails.

**Why:** A failed test runner can otherwise leave its fictitious account enrolled with recovery codes that were deliberately never saved. Restoring account access preserves an already-configured MFA factor; it is not a way to disable that factor.

**How to apply:** Use named development fixtures, retain unused recovery codes until cleanup succeeds, and disable the test factor through its normal authenticated flow before disposing of the browser context.
