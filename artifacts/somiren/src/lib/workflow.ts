type Translate = (fr: string, en: string) => string;
export const workflowStatuses = ["pending", "in_progress", "clarification_requested", "revision_required", "submitted", "completed", "blocked"];
export function workflowState(status: string): string {
  return ({ todo: "pending", waiting: "pending", active: "in_progress", on_hold: "blocked" } as Record<string, string>)[status] ?? status;
}
const statuses: Record<string, [string, string]> = {
  pending: ["À accepter", "To accept"], in_progress: ["En cours", "In progress"],
  clarification_requested: ["En attente de précisions", "Awaiting clarification"],
  revision_required: ["Corrections demandées", "Changes requested"], submitted: ["À valider", "Awaiting validation"],
  completed: ["Terminé", "Completed"], blocked: ["En pause", "On hold"], overdue: ["Échéances dépassées", "Overdue"],
  attention: ["Précisions et corrections", "Clarifications and changes"],
};
export function workflowLabel(status: string, w: Translate = fr => fr): string {
  const pair = statuses[workflowState(status)];
  return pair ? w(...pair) : status;
}
const actions: Record<string, [string, string]> = {
  accept: ["Accepter et commencer", "Accept and start"], clarify: ["Demander des précisions", "Request clarification"],
  submit: ["Soumettre pour validation", "Submit for validation"], answer: ["Répondre aux précisions", "Answer clarification"],
  revise: ["Demander des corrections", "Request changes"], validate: ["Valider le travail", "Validate work"],
  resume: ["Reprendre le travail", "Resume work"], reopen: ["Rouvrir avec des consignes", "Reopen with instructions"],
};
export function workflowActionLabel(action: string, w: Translate = fr => fr): string {
  const pair = actions[action];
  return pair ? w(...pair) : action;
}

export function safeNotificationPath(value: unknown): string | null {
  return typeof value === "string" && /^\/(?:espace-collaborateur\/(?:(?:tasks|cases)(?:\?item=\d+)?|finance|documents|messages|meetings|requests)|admin\?view=(?:tasks|cases)&item=\d+)$/.test(value) ? value : null;
}
