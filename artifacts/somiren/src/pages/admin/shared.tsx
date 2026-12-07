import type { InputHTMLAttributes, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import { ReactNode, Children, cloneElement, isValidElement, useId } from "react";
import { CheckCircle2, AlertTriangle, RotateCcw, Inbox } from "lucide-react";
import logoPath from "@/assets/logo.svg";

export { logoPath };

export const C = {
  navy: "#0E2233",
  navySoft: "#16324A",
  navyLine: "#25445F",
  accent: "#8C3B33",
  accentSoft: "#F5E7E4",
  bg: "#F1F3F4",
  card: "#FFFFFF",
  line: "#DFE4E8",
  ink: "#1B242C",
  inkSoft: "#53636E",
  inkFaint: "#7E8C96",
  red: "#B3432E",
  redBg: "#FBEAE6",
  amber: "#9C6B15",
  amberBg: "#FBF1DE",
  green: "#2F6B4F",
  greenBg: "#E8F2ED",
  blue: "#2E5C8A",
  blueBg: "#E9F0F7",
};

export type CollaboratorIdentityData = {
  fullName?: string | null;
  email?: string | null;
  role?: string | null;
  isActive?: boolean;
};

export function collaboratorRoleLabel(role?: string | null): string | null {
  if (role === "ADMIN") return "Administrateur";
  if (role === "EXECUTIVE_ASSISTANT_STRATEGIC_ADVISOR") return "Assistante exécutive et conseillère stratégique";
  if (role === "COLLABORATOR") return "Collaborateur";
  return role || null;
}

export function collaboratorOptionLabel(
  person: CollaboratorIdentityData,
  { includeRole = true, includeStatus = true }: { includeRole?: boolean; includeStatus?: boolean } = {},
): string {
  return [
    person.fullName || "Nom inconnu",
    person.email,
    includeRole ? collaboratorRoleLabel(person.role) : null,
    includeStatus && person.isActive === false ? "Accès suspendu" : null,
  ].filter(Boolean).join(" · ");
}

export function CollaboratorIdentity({
  person,
  showRole = true,
  showStatus = false,
}: {
  person: CollaboratorIdentityData;
  showRole?: boolean;
  showStatus?: boolean;
}) {
  const role = showRole ? collaboratorRoleLabel(person.role) : null;
  return (
    <span className="inline-flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
      <span className="font-medium">{person.fullName || "Nom inconnu"}</span>
      {person.email && <span className="text-xs" style={{ color: C.inkSoft }}>{person.email}</span>}
      {role && <span className="rounded px-1.5 py-0.5 text-[10px] font-medium" style={{ background: C.blueBg, color: C.blue }}>{role}</span>}
      {showStatus && person.isActive === false && <span className="rounded px-1.5 py-0.5 text-[10px] font-medium" style={{ background: C.redBg, color: C.red }}>Accès suspendu</span>}
    </span>
  );
}

export function Pill({ tone = "neutral", children }: { tone?: string, children: ReactNode }) {
  const tones: any = {
    neutral: { bg: "#ECEFF1", fg: C.inkSoft },
    haute: { bg: C.redBg, fg: C.red },
    moyenne: { bg: C.amberBg, fg: C.amber },
    basse: { bg: C.greenBg, fg: C.green },
    info: { bg: C.blueBg, fg: C.blue },
    actif: { bg: C.greenBg, fg: C.green },
    suspendu: { bg: C.redBg, fg: C.red },
  };
  const t = tones[tone] || tones.neutral;
  return (
    <span style={{ background: t.bg, color: t.fg }} className="adm-pill inline-flex items-center gap-1 text-[11.5px] font-semibold px-2 py-0.5 rounded-md whitespace-nowrap">
      <span aria-hidden className="w-1.5 h-1.5 rounded-full" style={{ background: t.fg, opacity: 0.7 }} />
      {children}
    </span>
  );
}

export function priorityTone(p: string) {
  if (!p) return "neutral";
  const pLower = p.toLowerCase();
  return pLower === "urgent" || pLower === "high" ? "haute" : pLower === "normal" ? "moyenne" : pLower === "low" ? "basse" : "neutral";
}

export function PriorityLabel({ p }: { p: string }) {
  if (!p) return null;
  const pLower = p.toLowerCase();
  const map: any = { low: "Basse", normal: "Normale", high: "Haute", urgent: "Urgente" };
  return <>{map[pLower] || p}</>;
}

/* ---------- Libellés lisibles (codes techniques -> français) ---------- */
const PERMISSION_LABELS: Record<string, string> = {
  "workspace:read": "Accès à l’espace collaborateur",
  "workspace:write": "Modification dans l’espace collaborateur",
  USE_INTERNAL_MESSAGING: "Messagerie avec la Direction et les services",
  MANAGE_USERS: "Gérer les collaborateurs",
  MANAGE_PERMISSIONS: "Gérer rôles et permissions",
  VIEW_ASSIGNED_CASES: "Consulter ses dossiers",
  MANAGE_ASSIGNED_CASES: "Traiter ses dossiers",
  VIEW_ASSIGNED_TASKS: "Consulter ses tâches",
  MANAGE_ASSIGNED_TASKS: "Traiter ses tâches",
  VIEW_ASSIGNED_DOCUMENTS: "Consulter ses documents",
  SUBMIT_DOCUMENTS: "Retourner des documents",
  UPLOAD_DOCUMENTS: "Téléverser des documents",
  DOWNLOAD_ALLOWED_DOCUMENTS: "Télécharger les documents autorisés",
  VIEW_OWN_FINANCIAL_INFORMATION: "Consulter sa rémunération",
  VIEW_OWN_ARREARS: "Consulter ses arriérés",
  VIEW_OWN_PAYMENT_REQUIREMENTS: "Consulter ses conditions de versement",
  VIEW_OWN_PAYMENT_HISTORY: "Consulter son historique de versements",
  SUBMIT_PAYMENT_DOCUMENTS: "Transmettre des pièces de paiement",
  CAN_USE_VIDEO_CONFERENCE: "Rejoindre les visioconférences",
  CAN_CREATE_VIDEO_CONFERENCE: "Planifier des visioconférences",
  PARTICIPATE_IN_MEETINGS: "Participer aux réunions",
  VIEW_EXECUTIVE_REQUESTS: "Consulter les demandes de la Direction",
  MANAGE_ASSIGNED_REQUESTS: "Traiter les demandes reçues",
};

export function permissionLabel(code: string) {
  if (PERMISSION_LABELS[code]) return PERMISSION_LABELS[code];
  const s = code.replace(/[:_]+/g, " ").toLowerCase().trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

const ACTION_LABELS: Record<string, string> = {
  created: "a créé un élément",
  updated: "a mis à jour un élément",
  replaced: "a remplacé un document attribué",
  deleted: "a supprimé un élément",
  assigned: "a assigné un élément",
  generated: "a généré un document",
  dispatched: "a attribué un document et notifié ses destinataires",
  imported: "a importé un modèle",
  joined: "a rejoint une visioconférence",
  revoked: "a révoqué un accès",
  access_restored: "a débloqué un accès",
  conditions_reported: "a signalé des conditions de versement",
  transfer_requested: "a demandé un virement",
  document_returned: "a retourné un document",
  two_factor_login_verified: "s’est connecté avec la double authentification",
  two_factor_setup_started: "a commencé la configuration de sa double authentification",
  two_factor_enabled: "a activé sa double authentification",
  two_factor_disabled: "a désactivé sa double authentification",
  two_factor_recovery_codes_regenerated: "a régénéré ses codes de secours",
  word_copy_revised: "a révisé une copie Word",
  word_source_imported: "a importé une source Word",
  word_source_replaced: "a remplacé une source Word",
  "workflow:accept": "a accepté une mission",
  "workflow:clarify": "a demandé une clarification",
  "workflow:submit": "a soumis un travail pour validation",
  "workflow:answer": "a répondu à une clarification",
  "workflow:revise": "a demandé une révision",
  "workflow:validate": "a validé un travail (DG)",
  "workflow:resume": "a repris un travail",
  "workflow:reopen": "a rouvert un travail",
};

export function activityLabel(action: string) {
  if (!action) return "Action enregistrée";
  if (ACTION_LABELS[action]) return ACTION_LABELS[action];
  return action;
}

/* ---------- Retours ---------- */
export function Feedback({ error: errorProp, success: successProp, msg, type }: { error?: string | null, success?: string | null, msg?: string | null, type?: "error" | "success" | string }) {
  const error = errorProp ?? (type === "error" ? msg : null);
  const success = successProp ?? (type !== "error" ? msg : null);
  if (error) {
    return (
      <div role="alert" className="adm-rise flex items-start gap-2.5 px-3.5 py-3 mb-4 rounded-md text-[13.5px] border-l-[3px]" style={{ background: C.redBg, color: C.red, borderColor: C.red }}>
        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden /> <span>{error}</span>
      </div>
    );
  }
  if (success) {
    return (
      <div role="status" className="adm-rise flex items-start gap-2.5 px-3.5 py-3 mb-4 rounded-md text-[13.5px] border-l-[3px]" style={{ background: C.greenBg, color: C.green, borderColor: C.green }}>
        <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden /> <span>{success}</span>
      </div>
    );
  }
  return null;
}

export function EmptyState({ icon: Icon = Inbox, title, hint, action }: { icon?: any, title: string, hint?: string, action?: ReactNode }) {
  return (
    <div className="adm-empty flex flex-col items-center justify-center text-center px-6 py-10 rounded-md">
      <span className="w-11 h-11 rounded-full flex items-center justify-center mb-3" style={{ background: C.accentSoft, color: C.accent }}>
        <Icon size={20} aria-hidden />
      </span>
      <p className="text-[14px] font-semibold" style={{ color: C.ink }}>{title}</p>
      {hint && <p className="text-[13px] mt-1 max-w-md" style={{ color: C.inkSoft }}>{hint}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string, onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-col sm:flex-row sm:items-center gap-3 px-4 py-3.5 rounded-md" style={{ background: C.redBg, color: C.red }}>
      <AlertTriangle size={16} aria-hidden className="shrink-0" />
      <p className="text-[13.5px] flex-1">{message}</p>
      {onRetry && <GhostBtn icon={RotateCcw} onClick={onRetry}>Réessayer</GhostBtn>}
    </div>
  );
}

export function SkeletonRows({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-2.5" aria-busy="true" aria-label="Chargement en cours">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="adm-skeleton h-12 rounded-md" style={{ animationDelay: `${i * 90}ms` }} />
      ))}
    </div>
  );
}

export function SectionCard({ title, action, children }: { title: string, action?: ReactNode, children: ReactNode }) {
  return (
    <section className="adm-card bg-white rounded-lg" style={{ border: `1px solid ${C.line}` }} aria-label={title}>
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5" style={{ borderBottom: `1px solid ${C.line}` }}>
        <h3 className="adm-card-title text-[15px] font-semibold" style={{ color: C.ink }}>{title}</h3>
        {action}
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
}

export function PrimaryBtn({ icon: Icon, children, onClick, disabled, type = "button", className = "", ...rest }: any) {
  return (
    <button type={type} onClick={onClick} disabled={disabled} {...rest} className={`adm-btn adm-btn-primary inline-flex items-center justify-center gap-1.5 text-[13px] font-semibold px-3.5 min-h-[36px] rounded-md text-white ${className}`}>
      {Icon && <Icon size={15} aria-hidden />} {children}
    </button>
  );
}

export function GhostBtn({ icon: Icon, children, tone, onClick, disabled, type = "button", className = "", ...rest }: any) {
  return (
    <button type={type} onClick={onClick} disabled={disabled} {...rest} className={`adm-btn adm-btn-ghost ${tone === "danger" ? "adm-btn-danger" : ""} inline-flex items-center justify-center gap-1.5 text-[13px] font-medium px-3 min-h-[36px] rounded-md ${className}`}>
      {Icon && <Icon size={14} aria-hidden />} {children}
    </button>
  );
}

/**
 * Libellé accessible : associe le <label> au premier contrôle enfant
 * (en conservant son id s'il existe déjà).
 */
export function Field({ label, children, full, hint, id }: any) {
  const autoId = useId();
  let controlId: string = id || autoId;
  let linked = false;
  const items = Children.toArray(children);
  const mapped = items.map((child, idx) => {
    if (linked || !isValidElement(child)) return child;
    const t: any = child.type;
    const isControl = t === "input" || t === "select" || t === "textarea" || t === Input || t === Select || t === Textarea;
    if (!isControl) return child;
    const existing = (child.props as any).id;
    if (existing) controlId = existing;
    linked = true;
    const hintId = hint ? `${controlId}-hint` : undefined;
    return cloneElement(child as any, { key: (child as any).key ?? idx, id: controlId, ...(hintId ? { "aria-describedby": hintId } : {}) });
  });
  return (
    <div className={`adm-field ${full ? "sm:col-span-2" : ""}`}>
      <label htmlFor={linked ? controlId : undefined} className="block text-[13px] font-semibold mb-1.5" style={{ color: C.ink }}>{label}</label>
      {mapped}
      {hint && <p id={`${controlId}-hint`} className="text-[12px] mt-1" style={{ color: C.inkFaint }}>{hint}</p>}
    </div>
  );
}

const inputCls = "adm-input w-full text-[14px] px-3 min-h-[38px] py-2 rounded-md bg-white";

export function Input({ className = "", ...props }: InputHTMLAttributes<HTMLInputElement> & Record<string, any>) {
  return <input className={`${inputCls} ${className}`} {...props} />;
}
export function Select({ className = "", ...props }: SelectHTMLAttributes<HTMLSelectElement> & Record<string, any>) {
  return <select className={`${inputCls} ${className}`} {...props} />;
}
export function Textarea({ className = "", ...props }: TextareaHTMLAttributes<HTMLTextAreaElement> & Record<string, any>) {
  return <textarea className={`${inputCls} ${className}`} {...props} />;
}
