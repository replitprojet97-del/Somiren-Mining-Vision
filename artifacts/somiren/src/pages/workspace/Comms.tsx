import { useEffect, useRef, useState } from "react";
import { useSearch } from "wouter";
import { MessageSquare, X, Send, ArrowLeft, FileAudio, Building2, Lock } from "lucide-react";
import { useMessageDrafts } from "@/contexts/MessageDraftsContext";
import { useMessagePanelHeight } from "@/hooks/use-message-panel-height";
import { C } from "@/lib/theme";
import { AudioComposer } from "@/components/media/AudioComposer";
import { uploadPrivateFile } from "@/lib/private-media";
import type { AudioDraft } from "@/types/media";
import MessageThread from "../shared/MessageThread";
import { useConversations, useCreateConversation, useConversationMessages, useSendConversationMessage, useMe, useWorkspaceMessageRecipients } from "@/hooks/use-workspace";
import { useMarkConversationRead } from "@/hooks/use-message-read";
import { format } from "date-fns";
import { useWorkspaceLocale } from "@/lib/workspace-locale";
import { localizeApiMessage } from "@/i18n/api-error-translations";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

export default function Comms() {
  const panelRef = useMessagePanelHeight();
  const { w, lang, dateLocale } = useWorkspaceLocale();
  const { data: conversations, isLoading, isError, refetch } = useConversations();
  const createConversation = useCreateConversation();
  
  const [sel, setSel] = useState<string | null>(null);
  const me = useMe();
  const recipientDepartments = useWorkspaceMessageRecipients();
  const msgs = useConversationMessages(sel);
  const sendMsg = useSendConversationMessage(sel);
  const markConversationRead = useMarkConversationRead();
  const drafts = useMessageDrafts();
  const NEW_KEY = "workspace:new-conversation";
  const storedNew = useRef(drafts.get<{ open: boolean; subject: string; message: string; recipient: string; audio: AudioDraft | null }>(NEW_KEY)).current;
  const [isCreating, setIsCreating] = useState(storedNew?.open ?? false);
  const [subject, setSubject] = useState(storedNew?.subject ?? "");
  const [message, setMessage] = useState(storedNew?.message ?? "");
  const [recipientDepartmentId, setRecipientDepartmentId] = useState(storedNew?.recipient ?? "");
  const [audioDraft, setAudioDraft] = useState<AudioDraft | null>(storedNew?.audio ?? null);
  const [restoredAudio, setRestoredAudio] = useState(!!storedNew?.audio);
  const [mobileView, setMobileView] = useState<"list" | "thread">("list");
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!subject && !message && !recipientDepartmentId && !audioDraft && !isCreating) drafts.clear(NEW_KEY);
    else drafts.set(NEW_KEY, { open: isCreating, subject, message, recipient: recipientDepartmentId, audio: audioDraft });
  }, [isCreating, subject, message, recipientDepartmentId, audioDraft, drafts]);
  const openThread = (id: string) => { setSel(id); setMobileView("thread"); };
  const backToList = () => { setMobileView("list"); requestAnimationFrame(() => listRef.current?.querySelector<HTMLElement>("[aria-current='true']")?.focus({ preventScroll: true })); };
  const [submitError, setSubmitError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const composeKindRef = useRef<string | null>(null);
  const defaultSubjectRef = useRef("");
  const subjectEditedRef = useRef(false);
  const search = useSearch();
  const appliedConversationLink = useRef<string | null>(null);
  const activeConversation = conversations?.find((conversation: any) => String(conversation.id) === sel);
  const markedThrough = useRef<Record<string, number>>({});
  const [pageVisible, setPageVisible] = useState(() => document.visibilityState === "visible");

  useEffect(() => {
    const updateVisibility = () => setPageVisible(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", updateVisibility);
    return () => document.removeEventListener("visibilitychange", updateVisibility);
  }, []);

  useEffect(() => {
    if (!sel && !isCreating && Array.isArray(conversations) && conversations.length > 0 && window.innerWidth >= 768) {
      setSel(String(conversations[0].id));
    }
  }, [sel, isCreating, conversations]);

  useEffect(() => {
    if (!pageVisible || isCreating || !sel || !msgs.isSuccess || !Array.isArray(msgs.data) || msgs.data.length === 0) return;
    const maxVisibleMessageId = msgs.data.reduce((max: number, item: any) => {
      const id = Number(item.id);
      return Number.isSafeInteger(id) && id > max ? id : max;
    }, 0);
    if (maxVisibleMessageId <= (markedThrough.current[sel] ?? 0)) return;

    markedThrough.current[sel] = maxVisibleMessageId;
    markConversationRead.mutate({ conversationId: sel, lastReadMessageId: maxVisibleMessageId }, {
      onError: () => {
        if (markedThrough.current[sel] === maxVisibleMessageId) delete markedThrough.current[sel];
      },
    });
  }, [sel, msgs.data, msgs.dataUpdatedAt, msgs.isSuccess, markConversationRead.mutate, pageVisible, isCreating]);

  const composeKind = new URLSearchParams(search).get("compose");
  useEffect(() => {
    const composeKindChanged = composeKindRef.current !== composeKind;
    if (composeKindChanged) composeKindRef.current = composeKind;
    if (composeKind === "meeting" || composeKind === "message" || composeKind === "support") {
      if (composeKindChanged) {
        subjectEditedRef.current = false;
        const defaultSubject = composeSubject(composeKind, lang);
        defaultSubjectRef.current = defaultSubject;
        setIsCreating(true);
        setSubject(current => current.trim() ? current : defaultSubject);
        setSubmitError("");
      } else if (!subjectEditedRef.current && subject === defaultSubjectRef.current) {
        const localizedDefault = composeSubject(composeKind, lang);
        defaultSubjectRef.current = localizedDefault;
        setSubject(localizedDefault);
      }
    }
  }, [composeKind, lang, subject]);

  useEffect(() => {
    if (!conversations?.length) return;
    const requested = new URLSearchParams(search).get("conversation");
    if (requested && requested !== appliedConversationLink.current && conversations.some((c: any) => String(c.id) === requested)) {
      appliedConversationLink.current = requested;
      setSel(requested);
      setMobileView("thread");
      return;
    }
    if (!requested) appliedConversationLink.current = null;
    setSel(current => {
      if (current && conversations.some((c: any) => String(c.id) === current)) return current;
      return String(conversations[0].id);
    });
  }, [conversations, search]);

  if (isLoading) return (
    <div className="space-y-4" aria-busy="true">
      <div className="h-8 w-56 animate-pulse rounded" style={{ background: C.line }} />
      <div className="h-[60dvh] animate-pulse rounded-xl" style={{ background: "#EDF0F2" }} />
    </div>
  );

  const handleCreate = async () => {
    if (!subject.trim() || isSubmitting || createConversation.isPending) return;
    setSubmitError("");
    setIsSubmitting(true);
    try {
      const audioAssetId = audioDraft
        ? await uploadPrivateFile(audioDraft.file, "audio", audioDraft.fileName)
        : undefined;
      const result = await createConversation.mutateAsync({
        subject: subject.trim(),
        recipientDepartmentId: recipientDepartmentId ? Number(recipientDepartmentId) : null,
        ...(message.trim() ? { initialMessage: message.trim() } : {}),
        ...(audioAssetId ? { audioAssetId } : {}),
      });
      setSel(String(result.conversation.id));
      setMobileView("thread");
      setRestoredAudio(false);
      drafts.clear(NEW_KEY);
      setIsCreating(false);
      setSubject("");
      setMessage("");
      setRecipientDepartmentId("");
      setAudioDraft(null);
    } catch (error) {
      const fallback = w("Envoi impossible. Votre message est conservé, veuillez réessayer.", "Unable to send. Your message has been kept; please try again.");
      setSubmitError(error instanceof TypeError ? fallback : error instanceof Error ? error.message : fallback);
    } finally {
      setIsSubmitting(false);
    }
  };
  const closeComposer = () => {
    setIsCreating(false);
    setSubject("");
    setMessage("");
    setRecipientDepartmentId("");
    setAudioDraft(null);
    setRestoredAudio(false);
    setSubmitError("");
    drafts.clear(NEW_KEY);
  };

  return (
    <div className="space-y-5 h-full flex flex-col relative">
      <div className={`${mobileView === "thread" ? "hidden md:flex" : "flex"} flex-col md:flex-row md:items-center justify-between gap-4 shrink-0`}>
        <h1 className="text-2xl font-semibold tracking-tight" style={{ color: C.ink }}>{w("Messages & audios", "Messages & audio")}</h1>
        <button 
          onClick={() => setIsCreating(true)}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-4 py-2 text-sm font-semibold text-white transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 md:shrink-0"
          style={{ background: C.copper }}
        >
          <Send size={16} />{w("Nouveau message", "New message")}
        </button>
      </div>

      <p className={`${mobileView === "thread" ? "hidden md:block" : ""} text-sm`} style={{ color: C.inkSoft }}>{w("Écrivez ou envoyez un vocal à la Direction générale ou à un département, sans attendre de premier message. Les échanges restent confidentiels entre vous et l’administration.", "Send a message or audio to General Management or a department without waiting for a first message. Exchanges remain private between you and the administration.")}</p>
      {isError && <p role="alert" className="text-sm text-red-600">{w("Impossible de charger vos conversations.", "Unable to load your conversations.")} <button className="underline" onClick={() => refetch()}>{w("Réessayer", "Try again")}</button></p>}
      <div ref={panelRef} className="flex h-[calc(100dvh-13rem)] min-h-[160px] overflow-hidden rounded-xl bg-white shadow-sm md:max-h-[820px]" style={{ border: `1px solid ${C.line}` }}>
        <nav ref={listRef} aria-label={w("Liste des conversations", "Conversation list")} className={`${mobileView === "thread" ? "hidden" : "flex"} w-full min-h-0 flex-col border-r md:flex md:w-[300px] md:shrink-0 xl:w-[340px]`} style={{ borderColor: C.line }}>
          <div className="flex shrink-0 items-center justify-between gap-3 border-b px-4 py-3.5" style={{ borderColor: C.line }}>
            <h2 className="text-xs font-bold uppercase tracking-wider" style={{ color: C.inkSoft }}>{w("Conversations", "Conversations")}</h2>
            <span className="rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums" style={{ color: C.inkSoft, background: C.copperSoft }}>{conversations?.length ?? 0}</span>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {!conversations?.length ? (
            <div className="p-8 text-center" style={{ color: C.inkFaint }}>
              <MessageSquare className="mx-auto mb-2 opacity-50" size={24} aria-hidden />
              <p className="text-sm font-medium" style={{ color: C.inkSoft }}>{w("Aucune conversation", "No conversations")}</p>
              <button type="button" onClick={() => setIsCreating(true)} className="mt-3 text-sm font-semibold underline underline-offset-4" style={{ color: C.copper }}>{w("Écrire à la Direction", "Write to Management")}</button>
            </div>
          ) : (
            <ul>
            {conversations.map((c: any) => {
              const id = String(c.id), active = sel === id, hasDraft = !!drafts.get(`workspace:thread:${id}`);
              return (
              <li key={c.id}>
              <button type="button" aria-current={active ? "true" : undefined} onClick={() => openThread(id)} className="block w-full border-b border-l-[3px] p-4 text-left transition-colors hover:bg-gray-50 focus-visible:outline-2 focus-visible:outline-offset-[-2px]" style={{ borderBottomColor: C.line, borderLeftColor: active ? C.copper : "transparent", background: active ? C.copperSoft : undefined }} data-testid={`conversation-${c.id}`}>
                <div className="mb-1 flex items-start justify-between">
                  <p className="truncate pr-2 text-sm font-semibold" title={c.subject} style={{ color: C.ink }}>{c.subject}</p>
                  <time dateTime={c.updatedAt} className="whitespace-nowrap text-[11px] tabular-nums" style={{ color: C.inkSoft }}>
                    {format(new Date(c.updatedAt), "dd MMM", { locale: dateLocale })}
                  </time>
                </div>
                <p className="flex items-center gap-1.5 truncate text-xs" style={{ color: C.inkSoft }}>
                  <Building2 size={12} aria-hidden className="shrink-0" />
                  <span className="truncate">{c.recipientName || w("Direction générale", "General Management")}</span>
                  {hasDraft && !active && <span className="ml-auto shrink-0 text-[10px] font-semibold uppercase tracking-wide" style={{ color: C.copper }}>{w("Brouillon", "Draft")}</span>}
                </p>
              </button>
              </li>
            ); })}
            </ul>
          )}
          </div>
        </nav>
        <section aria-label={w("Conversation sélectionnée", "Selected conversation")} className={`${mobileView === "list" ? "hidden" : "flex"} min-h-0 min-w-0 flex-1 flex-col md:flex`}>
          {!sel ? (
            <div className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center" style={{ background: "#FAFBFC" }}>
              <MessageSquare size={40} color={C.line} className="mb-4" aria-hidden />
              <p className="text-sm font-medium" style={{ color: C.inkSoft }}>{w("Sélectionnez une conversation", "Select a conversation")}</p>
              <p className="mt-2 max-w-xs text-xs leading-relaxed" style={{ color: C.inkSoft }}>{w("Retrouvez ici vos échanges avec la Direction et les départements.", "Find your exchanges with Management and departments here.")}</p>
            </div>
          ) : (
            <>
              <header className="flex shrink-0 items-center gap-2 border-b px-2 py-2.5 sm:px-4" style={{ borderColor: C.line }}>
                <button type="button" onClick={backToList} className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-md px-2 text-sm font-medium hover:bg-gray-100 md:hidden" style={{ color: C.copper }} data-testid="button-back-to-list">
                  <ArrowLeft size={16} aria-hidden /> {w("Conversations", "Conversations")}
                </button>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold" style={{ color: C.ink }} title={activeConversation?.subject}>{activeConversation?.subject}</p>
                  <p className="mt-0.5 flex items-center gap-1.5 text-xs" style={{ color: C.inkSoft }}>
                    <Lock size={11} aria-hidden /> {w("Destinataire", "To")} : <span className="font-medium" style={{ color: C.ink }}>{activeConversation?.recipientName || w("Direction générale", "General Management")}</span>
                  </p>
                </div>
              </header>
              <MessageThread key={`workspace:${sel}`} prefix="workspace" conversationId={sel} mode="both" messages={msgs.data || []} loading={msgs.isLoading} error={msgs.isError ? w("Messages indisponibles.", "Messages are unavailable.") : null}
                isMine={(m) => m.senderId === me.data?.id} onSend={(p) => sendMsg.mutateAsync(p)} />
            </>
          )}
        </section>
      </div>

      {isCreating && (
        <Dialog open onOpenChange={open => { if (!open && !isSubmitting) closeComposer(); }}>
          <DialogContent className="flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg flex-col gap-0 overflow-hidden rounded-xl bg-white p-0 [&>button.absolute]:hidden" onInteractOutside={event => event.preventDefault()} onEscapeKeyDown={event => { if (isSubmitting) event.preventDefault(); }}>
            <div className="flex justify-between items-center p-4 border-b shrink-0" style={{ borderColor: C.line }}>
              <DialogTitle className="font-semibold" style={{ color: C.ink }}>{w("Nouvelle conversation", "New conversation")}</DialogTitle>
              <button type="button" onClick={closeComposer} disabled={isSubmitting} aria-label={w("Fermer", "Close")} className="p-1 rounded hover:bg-gray-100 disabled:opacity-50">
                <X size={20} color={C.inkSoft} />
              </button>
            </div>
            <DialogDescription className="sr-only">{w("Choisissez un département ou la Direction générale et rédigez votre message ou enregistrez un audio.", "Choose a department or General Management and write your message or record audio.")}</DialogDescription>
            <div className="p-4 space-y-4 overflow-y-auto min-h-0">
              {submitError && <p className="text-sm text-red-600" role="alert">{localizeSubmitError(submitError, lang)}</p>}
              <div>
                  <label htmlFor="conversation-recipient" className="block text-sm font-medium mb-1" style={{ color: C.ink }}>{w("Destinataire", "Recipient")}</label>
                  <select
                    id="conversation-recipient"
                    value={recipientDepartmentId}
                    disabled={isSubmitting}
                    onChange={event => setRecipientDepartmentId(event.target.value)}
                  className="min-h-11 w-full rounded-md bg-white px-3 py-2 text-sm"
                    style={{ border: `1px solid ${C.line}` }}
                  >
                    <option value="">{w("Direction générale", "General Management")}</option>
                    {(recipientDepartments.data || []).map(department => <option key={department.id} value={department.id}>{department.name}</option>)}
                  </select>
                  {recipientDepartments.isError && <p className="mt-1 text-xs text-red-600" role="alert">
                    {w("Impossible de charger les départements.", "Unable to load departments.")}{" "}
                    <button type="button" className="underline" onClick={() => recipientDepartments.refetch()}>{w("Réessayer", "Retry")}</button>
                  </p>}
                  <p className="mt-1 text-xs" style={{ color: C.inkSoft }}>
                    {w("Tous les échanges restent centralisés dans l’administration; le destinataire choisi reste visible dans la conversation.", "All exchanges remain centralized in the admin; the selected recipient stays visible in the conversation.")}
                  </p>
              </div>
              <div>
                <label htmlFor="conversation-subject" className="block text-sm font-medium mb-1" style={{ color: C.ink }}>{w("Sujet", "Subject")}</label>
                <input 
                  type="text" 
                  id="conversation-subject"
                  maxLength={300}
                  value={subject}
                  readOnly={isSubmitting}
                   onChange={e => { subjectEditedRef.current = true; setSubject(e.target.value); }}
                  placeholder={w("Sujet de la conversation", "Conversation subject")}
                  className="w-full px-3 py-2 text-sm rounded-md" 
                  style={{ border: `1px solid ${C.line}` }} 
                />
              </div>
              <div>
                <label htmlFor="conversation-first-message" className="block text-sm font-medium mb-1" style={{ color: C.ink }}>{w("Premier message", "First message")}</label>
                <textarea 
                  maxLength={10000}
                  id="conversation-first-message"
                  value={message}
                  readOnly={isSubmitting}
                  onChange={e => setMessage(e.target.value)}
                  placeholder={w("Saisissez votre message…", "Write your message…")}
                  className="w-full px-3 py-2 text-sm rounded-md h-32 resize-none" 
                  style={{ border: `1px solid ${C.line}` }} 
                />
              </div>
              {restoredAudio && audioDraft ? (
                <div className="flex items-center justify-between gap-2 rounded-md px-3 py-2 text-sm" style={{ background: C.copperSoft, color: C.ink }}>
                  <span className="flex min-w-0 items-center gap-2"><FileAudio size={15} style={{ color: C.copper }} aria-hidden /><span className="truncate">{w("Audio prêt à envoyer", "Audio ready to send")} · {audioDraft.fileName}</span></span>
                  <button type="button" disabled={isSubmitting} onClick={() => { setAudioDraft(null); setRestoredAudio(false); }} className="shrink-0 rounded px-2 py-1 text-xs font-medium hover:bg-white/70 disabled:opacity-50" style={{ color: C.copper }}>{w("Retirer", "Remove")}</button>
                </div>
              ) : <AudioComposer mode="both" disabled={isSubmitting} onChange={setAudioDraft} />}
            </div>
            <div className="flex shrink-0 flex-wrap justify-end gap-3 border-t bg-gray-50 p-4 [&>button]:min-h-11" style={{ borderColor: C.line }}>
              <button type="button" onClick={closeComposer} disabled={isSubmitting} className="px-4 py-2 text-sm font-medium hover:bg-gray-200 rounded-md transition-colors disabled:opacity-50" style={{ color: C.ink }}>{w("Annuler", "Cancel")}</button>
              <button onClick={handleCreate} disabled={!subject.trim() || isSubmitting || createConversation.isPending || recipientDepartments.isLoading || recipientDepartments.isError} className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-white rounded-md transition-opacity hover:opacity-90 disabled:opacity-50" style={{ background: C.copper }}>
                {isSubmitting || createConversation.isPending ? w("Envoi…", "Sending…") : <><Send size={16} /> {w("Envoyer", "Send")}</>}
              </button>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

function composeSubject(kind: "meeting" | "message" | "support", lang: "fr" | "en"): string {
  if (kind === "meeting") return lang === "en" ? "Reply about a meeting" : "Réponse au sujet d’une réunion";
  if (kind === "support") return lang === "en" ? "Help and support request" : "Demande d’aide et support";
  return "";
}

function localizeSubmitError(message: string, lang: "fr" | "en"): string {
  const apiMessage = localizeApiMessage(message, lang);
  if (apiMessage !== message) return apiMessage;
  if (message === "Envoi impossible. Votre message est conservé, veuillez réessayer." || message === "Unable to send. Your message has been kept; please try again.") {
    return lang === "en"
      ? "Unable to send. Your message has been kept; please try again."
      : "Envoi impossible. Votre message est conservé, veuillez réessayer.";
  }
  return message;
}
