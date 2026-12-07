import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Send, Mic, X, ArrowDown, Loader2, AlertCircle, FileAudio } from "lucide-react";
import { AudioComposer } from "@/components/media/AudioComposer";
import { PrivateAudio } from "@/components/media/PrivateAudio";
import { ReceivedAudioTranscript } from "@/components/media/ReceivedAudioTranscript";
import { localizePrivateMediaMessage, uploadPrivateFile } from "@/lib/private-media";
import { type AudioDraft, type PrivateMessage } from "@/types/media";
import { errMsg } from "./signed";
import { useWorkspaceLocale } from "@/lib/workspace-locale";
import { localizeApiMessage } from "@/i18n/api-error-translations";
import { useMessageDrafts } from "@/contexts/MessageDraftsContext";

const INK = "#1B242C", SOFT = "#5B6B76", FAINT = "#8A98A2", LINE = "#E3E7EB", COPPER = "#B4713B", COPPER_SOFT = "#F4E9DE", PAPER = "#FAFBFC";
const NEAR_BOTTOM_PX = 96;

type ThreadDraft = { body: string; audio: AudioDraft | null; serviceId: string };
type Phase = "idle" | "uploading" | "sending";

export default function MessageThread({ messages, isMine, onSend, mode, loading, error: loadError, prefix, conversationId, services }: {
  services?: { id: number; name: string }[];
  prefix: "admin" | "workspace"; conversationId: string;
  messages: PrivateMessage[]; isMine: (m: PrivateMessage) => boolean;
  onSend: (payload: any) => Promise<any>; mode: "upload" | "record" | "both"; loading?: boolean; error?: string | null;
}) {
  const { w, lang, formatDateTime } = useWorkspaceLocale();
  const drafts = useMessageDrafts();
  const draftKey = `${prefix}:thread:${conversationId}`;
  const initial = useRef(drafts.get<ThreadDraft>(draftKey)).current;

  const [body, setBody] = useState(initial?.body ?? "");
  const [draft, setDraft] = useState<AudioDraft | null>(initial?.audio ?? null);
  // A restored audio draft cannot be re-injected into AudioComposer; show it as a kept attachment instead.
  const [restoredAudio, setRestoredAudio] = useState<boolean>(!!initial?.audio);
  const [audioOpen, setAudioOpen] = useState(false);
  const [composerKey, setComposerKey] = useState(0);
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState<string | null>(null);
  const [serviceId, setServiceId] = useState(initial?.serviceId ?? "");
  const [justSent, setJustSent] = useState(false);
  const sendingRef = useRef(false);
  const textRef = useRef<HTMLTextAreaElement>(null);

  // Persist draft in memory on every change.
  useEffect(() => {
    if (!body && !draft && !serviceId) drafts.clear(draftKey);
    else drafts.set(draftKey, { body, audio: draft, serviceId } satisfies ThreadDraft);
  }, [body, draft, serviceId, draftKey, drafts]);

  // Contained scroll: never touches the page scroll.
  const scrollRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLOListElement>(null);
  const nearBottom = useRef(true);
  const forceBottom = useRef(true);
  const seenCount = useRef(0);
  const [unseen, setUnseen] = useState(0);

  const toBottom = useCallback((smooth = false) => {
    const el = scrollRef.current; if (!el) return;
    nearBottom.current = true;
    el.scrollTo({ top: el.scrollHeight, behavior: smooth ? "smooth" : "auto" });
    setUnseen(0);
  }, []);

  const onScroll = () => {
    const el = scrollRef.current; if (!el) return;
    nearBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM_PX;
    if (nearBottom.current) setUnseen(0);
  };

  const count = messages?.length ?? 0;
  useLayoutEffect(() => {
    if (loading) return;
    const added = count - seenCount.current;
    seenCount.current = count;
    if (forceBottom.current || nearBottom.current) {
      const frame = requestAnimationFrame(() => {
        forceBottom.current = false;
        toBottom(false);
      });
      return () => cancelAnimationFrame(frame);
    } else if (added > 0) {
      setUnseen(u => u + added);
    }
    return undefined;
  }, [count, loading, toBottom]);

  // Audio controls and viewport changes can resize an existing thread without
  // adding a message. Stay pinned only while the reader is already at the end.
  useEffect(() => {
    const el = scrollRef.current, content = contentRef.current;
    if (loading || !el || !content) return;
    let frame = 0;
    const observer = new ResizeObserver(() => {
      if (!nearBottom.current && !forceBottom.current) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (nearBottom.current || forceBottom.current) toBottom(false);
      });
    });
    observer.observe(el);
    observer.observe(content);
    return () => { cancelAnimationFrame(frame); observer.disconnect(); };
  }, [loading, !!count, toBottom]);

  useEffect(() => { if (!justSent) return; const t = setTimeout(() => setJustSent(false), 2400); return () => clearTimeout(t); }, [justSent]);

  const sending = phase !== "idle";
  const canSend = !sending && (!!draft || !!body.trim());

  const send = async () => {
    if (sendingRef.current || !(draft || body.trim())) return;
    sendingRef.current = true;
    setError(null);
    const snapshot = { body, draft };
    try {
      let payload: any = { body: snapshot.body.trim() || undefined };
      if (services && serviceId) payload.senderServiceId = Number(serviceId);
      if (snapshot.draft) {
        setPhase("uploading");
        const audioAssetId = await uploadPrivateFile(snapshot.draft.file, "audio", snapshot.draft.fileName);
        payload = { ...payload, audioAssetId };
      }
      setPhase("sending");
      await onSend(payload);
      setBody(""); setDraft(null); setRestoredAudio(false); setAudioOpen(false); setComposerKey(k => k + 1);
      drafts.set(draftKey, { body: "", audio: null, serviceId });
      forceBottom.current = true;
      setJustSent(true);
      requestAnimationFrame(() => {
        toBottom(false);
        textRef.current?.focus({ preventScroll: true });
      });
    } catch (e) {
      const fallback = w("Envoi impossible. Votre message est conservé.", "Unable to send. Your message has been kept.");
      setError(e instanceof TypeError ? fallback : errMsg(e, fallback));
    } finally { sendingRef.current = false; setPhase("idle"); }
  };

  const removeAudio = () => { setDraft(null); setRestoredAudio(false); setAudioOpen(false); setComposerKey(k => k + 1); };
  const directionLabel = (m: PrivateMessage) => m.senderServiceName || w("La Direction", "Management");
  const audioLabel = mode === "record" ? w("Enregistrer un vocal", "Record voice message") : mode === "both" ? w("Vocal ou fichier audio", "Voice or audio file") : w("Joindre un audio", "Attach audio");

  return (
    <div className="flex min-h-0 flex-1 flex-col" style={{ background: PAPER }}>
      <div className="flex min-h-0 flex-1 flex-col">
      <div ref={scrollRef} onScroll={onScroll} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4 sm:px-5"
        role="log" aria-live="polite" aria-relevant="additions" aria-label={w("Fil de la conversation", "Conversation thread")} tabIndex={0} data-testid="thread-scroll">
        {loading ? (
          <div className="space-y-4" aria-busy="true">
            {[60, 40, 72].map((wd, i) => (
              <div key={i} className={`flex ${i % 2 ? "justify-end" : ""}`}><div className="h-14 animate-pulse rounded-lg" style={{ width: `${wd}%`, background: i % 2 ? COPPER_SOFT : "#EDF0F2" }} /></div>
            ))}
          </div>
        ) : loadError ? (
          <div className="mx-auto mt-10 flex max-w-sm items-start gap-2 rounded-md p-3 text-sm" style={{ background: "#FBEAE6", color: "#B3432E" }} role="alert">
            <AlertCircle size={16} className="mt-0.5 shrink-0" /> {localizeThreadError(loadError, lang)}
          </div>
        ) : !count ? (
          <div className="flex h-full min-h-[200px] flex-col items-center justify-center text-center">
            <div className="mb-3 h-px w-10" style={{ background: COPPER }} />
            <p className="text-sm font-medium" style={{ color: INK }}>{w("Aucun message dans cette conversation", "No messages in this conversation")}</p>
            <p className="mt-1 text-xs" style={{ color: SOFT }}>{w("Rédigez le premier ci-dessous.", "Write the first one below.")}</p>
          </div>
        ) : (
          <ol ref={contentRef} className="space-y-3">
            {messages.map((m, i) => {
              const mine = isMine(m);
              const prev = messages[i - 1];
              const day = dayKey(m.createdAt), prevDay = prev ? dayKey(prev.createdAt) : null;
              const showSender = !!m.senderServiceName || (prefix === "workspace" && !mine) || (prefix === "admin" && mine);
              return (
                <li key={m.id}>
                  {day !== prevDay && (
                    <div className="my-4 flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.14em]" style={{ color: FAINT }}>
                      <span className="h-px flex-1" style={{ background: LINE }} />
                      {formatDay(m.createdAt, lang)}
                      <span className="h-px flex-1" style={{ background: LINE }} />
                    </div>
                  )}
                  <div className={`flex ${mine ? "justify-end" : "justify-start"}`} data-testid={`message-${m.id}`}>
                    <article className="max-w-[88%] rounded-lg px-3.5 py-2.5 text-sm leading-relaxed shadow-[0_1px_0_rgba(14,34,51,0.04)] sm:max-w-[75%]"
                      style={{ background: mine ? COPPER_SOFT : "#FFFFFF", color: INK, border: `1px solid ${mine ? "#E8D5C2" : LINE}`, borderLeft: mine ? undefined : `3px solid ${COPPER}` }}>
                      {showSender && (
                        <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide" style={{ color: COPPER }} data-testid={`text-sender-service-${m.id}`}>
                          {directionLabel(m)}
                        </p>
                      )}
                      {m.body && <p className="whitespace-pre-wrap break-words">{m.body}</p>}
                      {m.audioAssetId && (
                        <div className="mt-1 space-y-2">
                          <p className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide" style={{ color: COPPER }}><Mic size={12} aria-hidden /> {w("Message vocal", "Voice message")}{prefix === "workspace" && !mine ? ` · ${directionLabel(m)}` : m.audioFileName ? ` · ${m.audioFileName}` : ""}</p>
                          <PrivateAudio fileEndpoint={`/${prefix}/conversations/${conversationId}/messages/${m.id}/file`} displayName={prefix === "workspace" && !mine ? directionLabel(m) : undefined} />
                          {!mine && <ReceivedAudioTranscript fileEndpoint={`/${prefix}/conversations/${conversationId}/messages/${m.id}/file`} sourceLanguage={m.sourceLanguage ?? "fr"} />}
                          {[{ lang: m.sourceLanguage, text: m.transcript, k: w("Transcription", "Transcript") }, { lang: m.targetLanguage, text: m.translation, k: w("Traduction", "Translation") }].filter(x => x.text).map((x, j) => (
                            <div key={j} className="rounded bg-white/80 p-2" style={{ border: `1px solid ${LINE}` }}>
                              <p className="text-[11px] font-medium" style={{ color: SOFT }}>{x.k} · {x.lang ? (x.lang === "fr" ? w("français", "French") : x.lang === "es" ? w("espagnol", "Spanish") : x.lang) : "—"}</p>
                              <p className="whitespace-pre-wrap break-words">{x.text}</p>
                            </div>
                          ))}
                        </div>
                      )}
                      {m.senderServiceSignature && <p className="mt-1.5 whitespace-pre-wrap text-xs italic" style={{ color: SOFT }} data-testid={`text-signature-${m.id}`}>{m.senderServiceSignature}</p>}
                      <p className={`mt-1.5 text-[10.5px] tabular-nums ${mine ? "text-right" : ""}`} style={{ color: FAINT }}>
                        <time dateTime={m.createdAt}>{formatDateTime(m.createdAt)}</time>
                      </p>
                    </article>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </div>

      </div>
      {unseen > 0 && (
        <button type="button" onClick={() => toBottom(true)} data-testid="button-jump-latest"
          className="flex w-full shrink-0 items-center justify-center gap-1.5 border-t px-3 py-1.5 text-xs font-semibold transition-colors hover:bg-[#EEF1F4] focus-visible:outline-2 focus-visible:outline-offset-[-2px]"
          style={{ background: "#F3F5F7", color: "#0E2233", borderColor: LINE }}>
          <ArrowDown size={13} aria-hidden /> {unseen > 1 ? w(`${unseen} nouveaux messages plus bas`, `${unseen} new messages below`) : w("Un nouveau message plus bas", "One new message below")}
        </button>
      )}

      <form className="max-h-[60%] shrink-0 space-y-2 overflow-y-auto border-t bg-white p-2.5 sm:p-4" style={{ borderColor: LINE }} onSubmit={e => { e.preventDefault(); void send(); }} aria-busy={sending}>
        {error && (
          <div className="flex items-start justify-between gap-2 rounded-md px-3 py-2 text-sm" style={{ background: "#FBEAE6", color: "#B3432E" }} role="alert">
            <span className="flex items-start gap-2"><AlertCircle size={15} className="mt-0.5 shrink-0" aria-hidden />{localizeThreadError(error, lang)}</span>
            <button type="button" onClick={() => setError(null)} aria-label={w("Masquer l’erreur", "Dismiss error")} className="rounded p-0.5 hover:bg-white/60"><X size={14} /></button>
          </div>
        )}
        {restoredAudio && draft && (
          <div className="flex items-center justify-between gap-2 rounded-md px-3 py-2 text-sm" style={{ background: COPPER_SOFT, color: INK }} data-testid="restored-audio">
            <span className="flex min-w-0 items-center gap-2"><FileAudio size={15} style={{ color: COPPER }} aria-hidden /><span className="truncate">{w("Audio prêt à envoyer", "Audio ready to send")} · {draft.fileName}</span></span>
            <button type="button" onClick={removeAudio} disabled={sending} className="shrink-0 rounded px-2 py-1 text-xs font-medium hover:bg-white/70 disabled:opacity-50" style={{ color: COPPER }} data-testid="button-remove-restored-audio">{w("Retirer", "Remove")}</button>
          </div>
        )}
        {audioOpen && !restoredAudio && (
          <div className="rounded-md p-3" style={{ border: `1px solid ${LINE}` }}>
            <AudioComposer key={composerKey} mode={mode} disabled={sending} onChange={setDraft} />
            <p className="mt-2 text-[11px]" style={{ color: SOFT }}>{w("Audio limité à 20 Mo.", "Audio limited to 20 MB.")}</p>
          </div>
        )}
        {services && (
          <label className="flex flex-wrap items-center gap-2 text-xs" style={{ color: SOFT }}>{w("Envoyer au nom de", "Send on behalf of")}
            <select value={serviceId} disabled={sending} onChange={e => setServiceId(e.target.value)} className="min-h-9 rounded-md bg-white px-2 py-1 text-sm" style={{ border: `1px solid ${LINE}`, color: INK }} data-testid="select-send-service">
              <option value="">{w("La Direction (par défaut)", "Management (default)")}</option>
              {services.map(sv => <option key={sv.id} value={sv.id}>{sv.name}</option>)}
            </select>
          </label>
        )}
        <textarea ref={textRef} aria-label={w("Message", "Message")} value={body} maxLength={10000} rows={2} readOnly={sending} aria-readonly={sending}
          onChange={e => setBody(e.target.value)}
          onKeyDown={e => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void send(); } }}
          placeholder={w("Votre message…", "Your message…")} className="block max-h-32 min-h-[44px] w-full sm:max-h-48 sm:min-h-[64px] resize-y rounded-md px-3 py-2 text-sm transition-colors focus:outline-none focus-visible:ring-2 read-only:bg-gray-50"
          style={{ border: `1px solid ${LINE}`, color: INK, ["--tw-ring-color" as any]: COPPER }} data-testid="input-message" />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button type="button" disabled={sending} onClick={() => { if (audioOpen || restoredAudio) removeAudio(); else setAudioOpen(true); }}
            className="flex min-h-10 items-center gap-1.5 rounded-md px-3 py-2 text-sm hover:bg-gray-100 disabled:opacity-50" style={{ color: COPPER }} aria-expanded={audioOpen} data-testid="button-toggle-audio">
            {audioOpen || restoredAudio ? <><X size={15} aria-hidden /> {w("Retirer l’audio", "Remove audio")}</> : <><Mic size={15} aria-hidden /> {audioLabel}</>}
          </button>
          <div className="flex items-center gap-3">
            <span className="hidden text-[11px] sm:inline" style={{ color: FAINT }} aria-live="polite">
              {justSent ? w("Message envoyé", "Message sent") : body.length > 9000 ? `${body.length} / 10000` : w("Ctrl + Entrée pour envoyer", "Ctrl + Enter to send")}
            </span>
            <button type="submit" disabled={!canSend} className="flex min-h-10 items-center gap-2 rounded-md px-4 py-2 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50" style={{ background: COPPER }} data-testid="button-send-message">
              {sending ? <Loader2 size={15} className="animate-spin" aria-hidden /> : <Send size={15} aria-hidden />}
              {phase === "uploading" ? w("Envoi de l’audio…", "Uploading audio…") : phase === "sending" ? w("Envoi…", "Sending…") : w("Envoyer", "Send")}
            </button>
          </div>
        </div>
        {sending && <span className="sr-only" role="status">{w("Envoi en cours, votre saisie est verrouillée.", "Sending, your input is locked.")}</span>}
        {!sending && !error && (body || draft) && <p className="sr-only">{w("Brouillon conservé", "Draft kept")}</p>}
      </form>
    </div>
  );
}

function dayKey(iso: string) { const d = new Date(iso); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; }
function formatDay(iso: string, lang: "fr" | "en") {
  const d = new Date(iso), today = new Date(), y = new Date(); y.setDate(today.getDate() - 1);
  if (dayKey(iso) === dayKey(today.toISOString())) return lang === "en" ? "Today" : "Aujourd’hui";
  if (dayKey(iso) === dayKey(y.toISOString())) return lang === "en" ? "Yesterday" : "Hier";
  return d.toLocaleDateString(lang === "en" ? "en-GB" : "fr-FR", { weekday: "long", day: "numeric", month: "long", year: d.getFullYear() === today.getFullYear() ? undefined : "numeric" });
}

function localizeThreadError(message: string, lang: "fr" | "en"): string {
  const mediaMessage = localizePrivateMediaMessage(message, lang);
  if (mediaMessage !== message) return mediaMessage;
  const apiMessage = localizeApiMessage(message, lang);
  if (apiMessage !== message) return apiMessage;
  if (message === "Envoi impossible. Votre message est conservé." || message === "Unable to send. Your message has been kept.") {
    return lang === "en" ? "Unable to send. Your message has been kept." : "Envoi impossible. Votre message est conservé.";
  }
  return message;
}
