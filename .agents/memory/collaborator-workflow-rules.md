---
name: Collaborator workflow requirements
description: User-defined rules for collaborator messaging, document returns and arrears details.
---

“Marquer traité” means updating the processing status, not returning a modified file to the Direction. A return must attach the completed or signed file, allow an optional comment, notify the Direction, preserve the original, and show the return date.

**Why:** The user explicitly identified the ambiguity between completing work locally and transmitting the result.

**How to apply:** Keep evidence of actual file transmission separate from a processing-status change. Never imply that marking a document processed sends a file.

The arrears card in the financial overview must open the existing financial-details modal directly, like the salary-status card. Do not add an intermediate expanded list or require the “Arriérés & Régularisations” tab. Highlight the card and include a short, clear attention note.

**Why:** The user corrected an overly broad interpretation: “Afficher ce modal pour les arrieres. Nul besoin de passer par ‘arrierés et regularisation’. C'est tout ce que je demandais.”

**How to apply:** Reuse the existing details interaction from the overview. Keep financial data and instructions from the administration; screenshot examples are not live-data replacements.

The supplied financial-modal screenshots show production test records filled in through the admin interface. Their “Motif” and “Consignes” content must not be copied into code, defaults, or seed data.

**Why:** The user explicitly clarified that these texts were entered côté admin and that the screenshots are a visual reference only.

**How to apply:** Render the selected record’s administrator-supplied content dynamically; change the modal’s access or presentation without changing its data.

All collaborators, including the executive assistant and strategic advisor, can initiate text and voice messages to General Management or an active department without individual admin approval. Collaborators must not message each other. Exchanges remain centralized in administration with the selected recipient visible.

**Why:** The user corrected the proposed colleague-to-colleague messaging scope and explicitly approved default departmental messaging for all collaborators.

**How to apply:** Treat messaging as a built-in collaborator capability, while preserving active-account, workspace access and conversation-ownership checks. Never interpret choosing a department as permission to read other collaborators’ threads.

On receiving a task or case, the user must first be able to accept it or request more information. Acceptance automatically starts the work. On finishing, an explicit button confirms completion and notifies General Management through administration.

**Why:** The user requested consistent, easy-to-understand actions across the collaborator and admin workspaces, specifically including the executive assistant and strategic advisor.

**How to apply:** Keep acceptance, requests for clarification and completion distinct and recognizable on both task and case screens. Do not treat assignment alone as acceptance.

General Management must validate submitted work before it becomes completed. A reply to a clarification returns the item to acceptance rather than starting it silently. Corrections require instructions and a new submission.

**Why:** The user approved this common lifecycle to make the collaborator and administration workspaces consistent.

**How to apply:** Accepting a case does not accept its tasks. Validating its last task does not close the case: all linked tasks must be validated, then the case must be submitted and validated separately. Preserve existing records' states rather than mass-resetting or retroactively revalidating them.

Keep private message drafts, including audio blobs, volatile and scoped to the authenticated session rather than browser storage.

**Why:** Navigation should not discard a collaborator's unsent work, but a shared device must not expose it after sign-out. This intentionally favors confidentiality over recovery after a browser reload.

**How to apply:** Preserve drafts between internal pages and conversation switches; destroy the whole draft store on sign-out or account change. Verify both navigation retention and a sign-out/sign-in boundary whenever draft persistence evolves.

A suspended collaborator remains eligible for all administration-originated assignments and communications, including cases, tasks, documents, requests, messages, meeting invitations and video authorizations. The records and notifications are retained while the collaborator cannot sign in, view, download or act on them; reactivation restores access to the queued work. Administrators can permanently delete non-protected collaborator accounts even when they have linked operational data (cases, tasks, documents, messages, payroll, activity history), after explicit confirmation warning that linked data will be deleted.

**Why:** The user clarified that administrators must be able to prepare and send everything to a blocked account before restoring access, and later explicitly requested the ability to delete collaborator accounts from the admin space even when that deletes their associated tasks, documents, and other data.

**How to apply:** Do not use account-active status to filter or reject administration-side recipients. Keep authentication and collaborator-side read, download and action routes restricted to active accounts, so queued items become available only after reactivation. Offer permanent deletion only to non-protected collaborator accounts; allow administrators to cascade-delete all linked records cleanly inside a transaction after explicit UI confirmation, while preventing delegated non-admin user managers from wiping confidential linked data.