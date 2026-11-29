---
name: Development-only testing boundary
description: Project-specific boundary for test setup, credentials, and production changes.
---

Run setup and verification against the isolated development environment. Do not use production credentials or modify production unless the user explicitly validates that specific production action.

**Why:** The user explicitly requires development-only work and separate validation before any production change.

**How to apply:** Prefer development-specific variable and secret names, and ensure application code ignores those values in production. Never ask the user to paste credentials into chat.
