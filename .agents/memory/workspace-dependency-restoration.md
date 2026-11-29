---
name: Imported workspace dependency restoration
description: Limitation of the package installation callback when restoring an imported pnpm workspace.
---

For an imported pnpm workspace, restore its existing locked dependencies rather than adding an arbitrary dependency just to trigger installation.

**Why:** The package installation callback requires at least one package, invokes a root-level add rejected by pnpm's workspace safeguard, and rejects workspace flags as package tokens. These constraints prevent expressing a dependency-only restore through that callback.

**How to apply:** Read the package-management guidance first. If the callback still has these limitations, use the workspace's frozen-lockfile restore command without changing package versions or disabling workspace safeguards.

If an imported workspace has existing artifact manifests but the artifact list and managed workflow list are empty, validate and replace an unchanged copy of an existing manifest before creating anything new.

**Why:** Import can retain artifact files without registering their runtime metadata. The validated replacement triggered discovery of the existing artifacts and their managed workflows, avoiding duplicate services or scaffold replacement.

**How to apply:** Confirm the manifests exist and use the artifact skill's temporary-file validation procedure, preserving all immutable metadata. Then list artifacts and start the existing managed workflows.