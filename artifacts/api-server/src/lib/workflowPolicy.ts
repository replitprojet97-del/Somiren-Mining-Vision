export function workflowState(status: string): string {
  return ({ todo: "pending", waiting: "pending", active: "in_progress", on_hold: "blocked" } as Record<string, string>)[status] ?? status;
}

export function workflowActions(status: string, admin: boolean): string[] {
  const state = workflowState(status);
  if (admin) {
    if (state === "submitted") return ["validate", "revise"];
    if (state === "clarification_requested") return ["answer"];
    if (state === "completed") return ["reopen"];
    return [];
  }
  if (state === "pending") return ["accept", "clarify"];
  if (state === "in_progress") return ["submit", "clarify"];
  if (state === "revision_required" || state === "blocked") return ["resume", "clarify"];
  return [];
}

export function nextWorkflowStatus(action: string): string {
  const statuses: Record<string, string> = {
    accept: "in_progress", clarify: "clarification_requested", submit: "submitted",
    answer: "pending", revise: "revision_required", validate: "completed",
    resume: "in_progress", reopen: "revision_required",
  };
  return statuses[action] ?? "";
}

export function actionNeedsMessage(action: string): boolean {
  return ["clarify", "answer", "revise", "reopen"].includes(action);
}
