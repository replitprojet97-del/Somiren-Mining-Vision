import { useEffect, useRef, useState } from "react";
import { Plus, MessageSquare, ArrowLeft, Building2, Trash2, X } from "lucide-react";
import { useMessageDrafts } from "@/contexts/MessageDraftsContext";
import { useMessagePanelHeight } from "@/hooks/use-message-panel-height";
import { C, SectionCard, PrimaryBtn, Field, Input, Select, Textarea, Feedback, SkeletonRows, EmptyState, GhostBtn, CollaboratorIdentity, collaboratorOptionLabel } from "./shared";
import { useAdminApi } from "./api";
import ServicesPanel from "./ServicesPanel";
import MessageThread from "../shared/MessageThread";
import { errMsg } from "../shared/signed";
import { useAdminConversations, useAdminCreateConversation, useAdminDeleteConversation, useAdminDeleteMessage, useAdminDeleteMessages, useAdminMessages, useAdminSendMessage, useAdminSenderServices, useMe } from "@/hooks/use-workspace";
import { markIdsSeen } from "@/lib/seen-items";

export default function CommunicationsView() {
  const panelRef = useMessagePanelHeight();
  const api = useAdminApi();
  const me = useMe();
  const { data: convs, isLoading, isError, refetch } = useAdminConversations();

  useEffect(() => {
    if (me.data?.id && Array.isArray(convs) && convs.length > 0) {
      markIdsSeen(
        "admin_conversations",
        me.data.id,
        convs.map((item: any) => {
          const c = item.conversation || item;
          return `${c.id}:${c.updatedAt || c.createdAt || ""}`;
        }),
      );
    }
  }, [me.data?.id, convs]);
  const create = useAdminCreateConversation();
  const [users, setUsers] = useState<any[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const drafts = useMessageDrafts();
  const NEW_KEY = "admin:new-conversation";
  const EMPTY = { collaboratorId: "", subject: "", initialMessage: "", senderServiceId: "" };
  const stored = useRef(drafts.get<{ open: boolean; f: typeof EMPTY }>(NEW_KEY)).current;
  const [showNew, setShowNew] = useState(stored?.open ?? false);
  const [f, setF] = useState(stored?.f ?? EMPTY);
  const [mobileView, setMobileView] = useState<"list" | "thread">("list");
  useEffect(() => {
    if (!showNew && !f.subject && !f.initialMessage && !f.collaboratorId) drafts.clear(NEW_KEY);
    else drafts.set(NEW_KEY, { open: showNew, f });
  }, [showNew, f, drafts]);
  const svc = useAdminSenderServices();
  const activeServices = (svc.data || []).filter(x => x.isActive);
  const [error, setError] = useState<string | null>(null);
  const [confirmDeleteConv, setConfirmDeleteConv] = useState<any | null>(null);
  const msgs = useAdminMessages(sel);
  const send = useAdminSendMessage(sel);
  const delConv = useAdminDeleteConversation();
  const delMsg = useAdminDeleteMessage(sel);
  const delMsgs = useAdminDeleteMessages(sel);
  const current = convs?.find((x: any) => x.conversation.id === sel);
  const selectedCollaborator = users.find(user => String(user.id) === f.collaboratorId);

  useEffect(() => { api.get("/admin/collaborators").then(r => setUsers(r.collaborators || [])).catch(() => {}); }, [api]);

  const handleDeleteConversation = async () => {
    if (!confirmDeleteConv || delConv.isPending) return;
    setError(null);
    const idToDelete = confirmDeleteConv.conversation.id;
    try {
      await delConv.mutateAsync(idToDelete);
      drafts.clear(`admin:thread:${idToDelete}`);
      if (sel === idToDelete) {
        setSel(null);
        setMobileView("list");
      }
      setConfirmDeleteConv(null);
    } catch (e) {
      setError(errMsg(e, "Suppression de la conversation impossible."));
      setConfirmDeleteConv(null);
    }
  };

  const submit = async () => {
    if (create.isPending) return;
    setError(null);
    try {
      const r = await create.mutateAsync({ collaboratorId: f.collaboratorId, subject: f.subject.trim(), initialMessage: f.initialMessage.trim() || undefined, ...(f.senderServiceId ? { senderServiceId: Number(f.senderServiceId) } : {}) });
      setSel(r.conversation.id); setMobileView("thread"); setShowNew(false); setF(EMPTY); drafts.clear(NEW_KEY);
    } catch (e) { setError(errMsg(e, "Création impossible.")); }
  };

  return (
    <div className="space-y-4">
      <Feedback error={error} />
      <SectionCard title="Conversations avec les collaborateurs" action={<PrimaryBtn icon={Plus} onClick={() => setShowNew(!showNew)} aria-expanded={showNew}>Nouvelle conversation</PrimaryBtn>}>
        {showNew && (
          <div className="mb-5 p-4 rounded-md border space-y-3" style={{ borderColor: C.line }}>
            <div className="grid sm:grid-cols-2 gap-4">
              <Field label="Collaborateur *">
                <Select value={f.collaboratorId} onChange={(e: any) => setF(s => ({ ...s, collaboratorId: e.target.value }))}>
                  <option value="">Sélectionner...</option>
                  {users.map(u => <option key={u.id} value={u.id}>{collaboratorOptionLabel(u)}</option>)}
                </Select>
              </Field>
              {selectedCollaborator && !selectedCollaborator.isActive && <p className="text-xs sm:col-span-2 rounded-md px-3 py-2" style={{ color: C.amber, background: C.amberBg }}>Le message sera conservé pour ce compte suspendu et consultable après sa réactivation.</p>}
              <Field label="Sujet *"><Input maxLength={300} value={f.subject} onChange={(e: any) => setF(s => ({ ...s, subject: e.target.value }))} /></Field>
              <Field label="Envoyer au nom de">
                <Select value={f.senderServiceId} onChange={(e: any) => setF(s => ({ ...s, senderServiceId: e.target.value }))} data-testid="select-new-service">
                  <option value="">La direction (par défaut)</option>
                  {activeServices.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
                </Select>
              </Field>
              <Field label="Premier message" full><Textarea rows={3} readOnly={create.isPending} maxLength={10000} value={f.initialMessage} onChange={(e: any) => setF(s => ({ ...s, initialMessage: e.target.value }))} /></Field>
            </div>
            <div className="flex justify-end gap-2"><GhostBtn onClick={() => { setShowNew(false); setF(EMPTY); drafts.clear(NEW_KEY); }} disabled={create.isPending} data-testid="button-cancel-conversation">Annuler</GhostBtn><PrimaryBtn icon={Plus} onClick={submit} disabled={create.isPending || !f.collaboratorId || !f.subject.trim()}>{create.isPending ? "Création..." : "Créer"}</PrimaryBtn></div>
          </div>
        )}
        <div ref={panelRef} className="flex h-[calc(100dvh-14rem)] min-h-[160px] overflow-hidden rounded-md md:max-h-[780px]" style={{ border: `1px solid ${C.line}` }}>
          <nav aria-label="Liste des conversations" className={`${mobileView === "thread" ? "hidden" : "flex"} min-h-0 w-full flex-col md:flex md:w-1/3 md:max-w-[360px] md:border-r`} style={{ borderColor: C.line }}>
            <div className="flex shrink-0 items-center justify-between border-b px-4 py-3" style={{ borderColor: C.line }}>
              <span className="text-xs font-bold uppercase tracking-wider" style={{ color: C.inkSoft }}>Conversations</span>
              <span className="rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums" style={{ background: C.blueBg, color: C.inkSoft }}>{convs?.length ?? 0}</span>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            {isLoading ? <div className="p-3"><SkeletonRows rows={4} /></div>
              : isError ? <div className="p-4 text-sm text-red-600" role="alert">Erreur de chargement. <button className="underline" onClick={() => refetch()}>Réessayer</button></div>
              : !convs?.length ? <div className="p-3"><EmptyState icon={MessageSquare} title="Aucune conversation" hint="Ouvrez une conversation avec un collaborateur au nom de la Direction ou d’un service." /></div>
              : <ul>{convs.map((x: any) => {
                const active = sel === x.conversation.id, hasDraft = !!drafts.get(`admin:thread:${x.conversation.id}`);
                return (
                <li key={x.conversation.id}>
                <button type="button" aria-current={active ? "true" : undefined} onClick={() => { setSel(x.conversation.id); setMobileView("thread"); }} data-testid={`conversation-${x.conversation.id}`}
                  className="block w-full border-b border-l-[3px] p-3.5 text-left transition-colors hover:bg-gray-50 focus-visible:outline-2 focus-visible:outline-offset-[-2px]" style={{ borderBottomColor: C.line, borderLeftColor: active ? C.accent : "transparent", background: active ? C.blueBg : undefined }}>
                  <p className="truncate text-sm font-semibold" style={{ color: C.ink }}>{x.conversation.subject}</p>
                   <p className="flex items-center gap-1.5 truncate text-xs" style={{ color: C.inkSoft }}>
                      <span className="truncate">{x.collaborator?.fullName}{x.conversation.recipientName ? ` · À : ${x.conversation.recipientName}` : ""}</span>
                      {x.collaborator?.isActive === false && <span className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium" style={{ background: C.redBg, color: C.red }}>Accès suspendu</span>}
                    {hasDraft && !active && <span className="ml-auto shrink-0 text-[10px] font-semibold uppercase tracking-wide" style={{ color: C.accent }}>Brouillon</span>}
                  </p>
                   {x.collaborator?.email && <p className="truncate text-[11px]" style={{ color: C.inkFaint }}>{x.collaborator.email}</p>}
                </button>
                </li>
              ); })}</ul>}
            </div>
          </nav>
          <section aria-label="Conversation sélectionnée" className={`${mobileView === "list" ? "hidden" : "flex"} min-h-0 min-w-0 flex-1 flex-col md:flex`}>
            {!sel ? <div className="flex flex-1 flex-col items-center justify-center p-8" style={{ color: C.inkSoft }}><MessageSquare size={36} className="mb-2 opacity-50" aria-hidden /><p className="text-sm">Sélectionnez une conversation</p></div> : (
              <>
                  <header className="flex shrink-0 items-center gap-2 border-b px-2 py-2.5 sm:px-4" style={{ borderColor: C.line }}>
                  <button type="button" onClick={() => setMobileView("list")} className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-md px-2 text-sm font-medium hover:bg-gray-100 md:hidden" style={{ color: C.accent }} data-testid="button-back-to-list">
                    <ArrowLeft size={16} aria-hidden /> Conversations
                  </button>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold" style={{ color: C.ink }}>{current?.conversation.subject}</p>
                  <p className="truncate text-xs" style={{ color: C.inkSoft }}>{current?.collaborator && <CollaboratorIdentity person={current.collaborator} showStatus />}</p>
                    {current?.conversation.recipientName && <p className="mt-0.5 flex items-center gap-1 text-xs font-medium" style={{ color: C.accent }}><Building2 size={11} aria-hidden /> Destinataire choisi : {current.conversation.recipientName}</p>}
                  </div>
                  {current && (
                    <GhostBtn
                      icon={Trash2}
                      tone="danger"
                      onClick={() => setConfirmDeleteConv(current)}
                      data-testid="button-delete-conversation"
                    >
                      Supprimer
                    </GhostBtn>
                  )}
                </header>
                <MessageThread
                  key={`admin:${sel}`}
                  prefix="admin"
                  conversationId={sel}
                  mode="upload"
                  services={activeServices}
                  messages={msgs.data || []}
                  loading={msgs.isLoading}
                  error={msgs.isError ? "Messages indisponibles." : null}
                  isMine={m => m.senderId !== current?.collaborator?.id}
                  onSend={p => send.mutateAsync(p)}
                  canDeleteMessages
                  onDeleteMessage={messageId => delMsg.mutateAsync(messageId)}
                  onDeleteMessages={messageIds => delMsgs.mutateAsync(messageIds)}
                />
              </>
            )}
          </section>
        </div>
      </SectionCard>
      <ServicesPanel />

      {confirmDeleteConv && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: "rgba(15, 23, 42, 0.55)" }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-conversation-title"
        >
          <div className="w-full max-w-md rounded-md p-5 space-y-4 shadow-lg" style={{ background: C.card, border: `1px solid ${C.line}` }}>
            <div className="space-y-1">
              <h3 id="delete-conversation-title" className="text-base font-semibold" style={{ color: C.ink }}>
                Supprimer définitivement cette conversation ?
              </h3>
              <p className="text-sm font-medium" style={{ color: C.ink }}>
                {confirmDeleteConv.conversation.subject}
              </p>
              {confirmDeleteConv.collaborator && (
                <div className="pt-1">
                  <CollaboratorIdentity person={confirmDeleteConv.collaborator} showStatus />
                </div>
              )}
            </div>
            <div className="rounded-md p-3 text-xs space-y-1" style={{ background: C.redBg, color: C.red, border: `1px solid ${C.red}` }}>
              <p className="font-semibold">Suppression définitive sans trace</p>
              <p>
                Cette conversation, l’ensemble de ses messages, ses éventuels messages vocaux et ses notifications associées seront effacés définitivement pour tous les participants, sans laisser de trace.
              </p>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <GhostBtn icon={X} onClick={() => setConfirmDeleteConv(null)} disabled={delConv.isPending}>Annuler</GhostBtn>
              <button
                type="button"
                onClick={handleDeleteConversation}
                disabled={delConv.isPending}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-semibold transition-opacity disabled:opacity-50"
                style={{ background: C.red, color: "#FFFFFF" }}
              >
                <Trash2 className="w-3.5 h-3.5" />
                {delConv.isPending ? "Suppression..." : "Supprimer sans trace"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
