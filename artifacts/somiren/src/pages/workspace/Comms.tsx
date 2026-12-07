import { useEffect, useRef, useState } from "react";
import { useSearch } from "wouter";
import { MessageSquare, X, Send } from "lucide-react";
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
  const { w, lang, dateLocale } = useWorkspaceLocale();
  const { data: conversations, isLoading, isError, refetch } = useConversations();
  const createConversation = useCreateConversation();
  
  const [sel, setSel] = useState<string | null>(null);
  const me = useMe();
  const recipientDepartments = useWorkspaceMessageRecipients();
  const msgs = useConversationMessages(sel);
  const sendMsg = useSendConversationMessage(sel);
  const markConversationRead = useMarkConversationRead();
  const [isCreating, setIsCreating] = useState(false);
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [recipientDepartmentId, setRecipientDepartmentId] = useState("");
  const [audioDraft, setAudioDraft] = useState<AudioDraft | null>(null);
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
        setSubject(defaultSubject);
        setMessage("");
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
      return;
    }
    if (!requested) appliedConversationLink.current = null;
    setSel(current => {
      if (current && conversations.some((c: any) => String(c.id) === current)) return current;
      return String(conversations[0].id);
    });
  }, [conversations, search]);

  if (isLoading) return <div className="p-8 flex justify-center">{w("Chargement…", "Loading…")}</div>;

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
    setSubmitError("");
  };

  return (
    <div className="space-y-5 h-full flex flex-col relative">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 shrink-0">
        <h1 className="text-2xl font-semibold tracking-tight" style={{ color: C.ink }}>{w("Messages & audios", "Messages & audio")}</h1>
        <button 
          onClick={() => setIsCreating(true)}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-4 py-2 text-sm font-semibold text-white transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 md:shrink-0"
          style={{ background: C.copper }}
        >
          <Send size={16} />{w("Nouveau message", "New message")}
        </button>
      </div>

      <p className="text-sm" style={{ color: C.inkSoft }}>{w("Écrivez ou envoyez un vocal à la Direction générale ou à un département, sans attendre de premier message. Les échanges restent confidentiels entre vous et l’administration.", "Send a message or audio to General Management or a department without waiting for a first message. Exchanges remain private between you and the administration.")}</p>
      {isError && <p role="alert" className="text-sm text-red-600">{w("Impossible de charger vos conversations.", "Unable to load your conversations.")} <button className="underline" onClick={() => refetch()}>{w("Réessayer", "Try again")}</button></p>}
      <div className="flex flex-1 flex-col overflow-hidden rounded-xl bg-white shadow-sm md:max-h-[800px] md:flex-row" style={{ border: `1px solid ${C.line}`, minHeight: 540 }}>
        <div className="max-h-64 w-full overflow-y-auto border-b md:max-h-none md:w-[300px] md:shrink-0 md:border-b-0 md:border-r xl:w-[340px]" style={{ borderColor: C.line }}>
          <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b bg-white px-4 py-3.5" style={{ borderColor: C.line }}>
            <h2 className="text-xs font-bold uppercase tracking-wider" style={{ color: C.inkSoft }}>{w("Conversations", "Conversations")}</h2>
            <span className="rounded-full px-2 py-0.5 text-xs font-semibold" style={{ color: C.inkSoft, background: C.copperSoft }}>{conversations?.length ?? 0}</span>
          </div>
          {!conversations?.length ? (
            <div className="p-8 text-center" style={{ color: C.inkFaint }}>
              <MessageSquare className="mx-auto mb-2 opacity-50" size={24} />
              <p className="text-sm">{w("Aucune conversation", "No conversations")}</p>
            </div>
          ) : (
            conversations.map((c: any) => (
              <div key={c.id} role="button" tabIndex={0} aria-pressed={sel === String(c.id)} onClick={() => setSel(String(c.id))} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSel(String(c.id)); } }} className="cursor-pointer border-b border-l-[3px] p-4 transition-colors hover:bg-gray-50 focus-visible:outline-2 focus-visible:outline-offset-[-2px]" style={{ borderBottomColor: C.line, borderLeftColor: sel === String(c.id) ? C.copper : "transparent", background: sel === String(c.id) ? C.copperSoft : undefined }} data-testid={`conversation-${c.id}`}>
                <div className="flex justify-between items-start mb-1">
                  <p className="truncate pr-2 text-sm font-semibold" title={c.subject} style={{ color: C.ink }}>{c.subject}</p>
                  <span className="text-[11px] whitespace-nowrap" style={{ color: C.inkSoft }}>
                    {format(new Date(c.updatedAt), "dd MMM", { locale: dateLocale })}
                  </span>
                </div>
                <p className="text-xs truncate" style={{ color: C.inkSoft }}>
                  {c.recipientName
                    ? w(`Destinataire : ${c.recipientName}`, `To: ${c.recipientName}`)
                    : w("Messages, audios et textes bilingues", "Messages, audio and bilingual text")}
                </p>
              </div>
            ))
          )}
        </div>
        <div className="flex-1 min-w-0 flex flex-col">
          {!sel ? (
            <div className="flex min-h-64 flex-1 flex-col items-center justify-center bg-gray-50/50 px-6 py-12 text-center">
              <MessageSquare size={48} color={C.line} className="mb-4" />
              <p className="text-sm font-medium" style={{ color: C.inkSoft }}>{w("Sélectionnez une conversation", "Select a conversation")}</p>
              <p className="mt-2 max-w-xs text-xs leading-relaxed" style={{ color: C.inkSoft }}>{w("Retrouvez ici vos échanges avec la Direction et les départements.", "Find your exchanges with Management and departments here.")}</p>
            </div>
          ) : (
            <>
              <div className="border-b px-4 py-3" style={{ borderColor: C.line }}>
                <p className="text-sm font-semibold" style={{ color: C.ink }}>{activeConversation?.subject}</p>
                {activeConversation?.recipientName && <p className="text-xs mt-1" style={{ color: C.inkSoft }}>{w("Destinataire", "To")} : {activeConversation.recipientName}</p>}
              </div>
              <MessageThread key={`workspace:${sel}`} prefix="workspace" conversationId={sel} mode="both" messages={msgs.data || []} loading={msgs.isLoading} error={msgs.isError ? w("Messages indisponibles.", "Messages are unavailable.") : null}
                isMine={(m) => m.senderId === me.data?.id} onSend={(p) => sendMsg.mutateAsync(p)} />
            </>
          )}
        </div>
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
                  onChange={e => setMessage(e.target.value)}
                  placeholder={w("Saisissez votre message…", "Write your message…")}
                  className="w-full px-3 py-2 text-sm rounded-md h-32 resize-none" 
                  style={{ border: `1px solid ${C.line}` }} 
                />
              </div>
              <AudioComposer mode="both" onChange={setAudioDraft} />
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
