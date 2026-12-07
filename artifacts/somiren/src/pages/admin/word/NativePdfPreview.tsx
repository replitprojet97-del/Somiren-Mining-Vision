import { useCallback, useEffect, useRef, useState } from "react";
import PdfPreview from "@/components/documents/PdfPreview";
import { FileText, RefreshCw } from "lucide-react";
import { C, Pill } from "../shared";
import { errorMessage, fetchBlob } from "./wordApi";

type Props = { templateId: number; draft: unknown; blockedReason: string; native?: boolean };

export default function NativePdfPreview({ templateId, draft, blockedReason, native = true }: Props) {
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [nonce, setNonce] = useState(0);
  const controllerRef = useRef<AbortController | null>(null);
  const inFlightRef = useRef<Promise<void> | null>(null);
  const urlRef = useRef("");
  const body = JSON.stringify(draft);

  const setBlobUrl = useCallback((next: string) => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = next; setUrl(next);
  }, []);

  useEffect(() => () => { controllerRef.current?.abort(); if (urlRef.current) URL.revokeObjectURL(urlRef.current); }, []);

  useEffect(() => {
    if (blockedReason) { setLoading(false); setError(""); setBlobUrl(""); return; }
    let cancelled = false;
    setLoading(true); setError("");
    const timer = window.setTimeout(async () => {
      // Let the previous conversion finish, then render only the latest settled draft.
      // Aborting HTTP on each keystroke does not stop LibreOffice and would cause busy errors.
      if (inFlightRef.current) await inFlightRef.current;
      if (cancelled) return;
      const controller = new AbortController();
      controllerRef.current = controller;
      const task = fetchBlob(`/admin/document-management/templates/${templateId}/render?format=pdf&preview=1`, {
        method: "POST", body: JSON.parse(body), signal: controller.signal,
      }).then(blob => {
        if (!cancelled && !controller.signal.aborted) setBlobUrl(URL.createObjectURL(blob));
      }).catch((e: any) => {
        if (!cancelled && !controller.signal.aborted && e?.name !== "AbortError") setError(errorMessage(e));
      }).finally(() => {
        if (inFlightRef.current === task) inFlightRef.current = null;
        if (!cancelled) setLoading(false);
      });
      inFlightRef.current = task;
      await task;
    }, 1200);
    return () => { window.clearTimeout(timer); cancelled = true; };
  }, [templateId, body, blockedReason, nonce, setBlobUrl]);

  return <section className="min-w-0 rounded-lg border bg-white" style={{ borderColor: C.line }} aria-live="polite">
    <div className="flex items-center justify-between gap-3 border-b px-5 py-4" style={{ borderColor: C.line }}>
      <div><p className="text-[10px] font-bold uppercase tracking-[.17em]" style={{ color: C.accent }}>APERÇU RÉEL</p><h2 className="mt-1 text-[15px] font-semibold" style={{ color: C.navy }}>{native ? "Rendu PDF du modèle Word" : "Rendu PDF du document"}</h2><p className="mt-1 text-[11px]" style={{ color: C.inkSoft }}>{native ? "Généré par le serveur à partir du fichier Word source et du brouillon." : "Véritable PDF actualisé à partir de votre saisie, avec sa pagination finale."}</p></div>
      <div className="flex items-center gap-2"><Pill tone="moyenne">{native ? "WORD NATIF" : "PDF"}</Pill>
        <button type="button" data-testid="button-refresh-native-preview" aria-label="Actualiser l’aperçu" title="Actualiser l’aperçu" disabled={!!blockedReason} onClick={() => setNonce(n => n + 1)} className="rounded-md border p-2 disabled:opacity-40" style={{ borderColor: C.line, color: C.ink }}><RefreshCw size={14} className={loading ? "animate-spin" : ""} /></button>
      </div>
    </div>
    <div className="relative bg-[#E9EEF4] p-3 sm:p-5">
      {blockedReason ? <div className="py-14 text-center"><FileText className="mx-auto mb-3" size={28} style={{ color: C.inkFaint }} /><p className="text-sm" style={{ color: C.inkSoft }}>{blockedReason}</p></div> :
        error ? <div role="alert" className="rounded-md border p-4 text-sm" style={{ color: C.red, background: "#FFF8F6", borderColor: "#E7C9C4" }}>{error}<button type="button" className="ml-2 underline" onClick={() => setNonce(n => n + 1)}>Réessayer</button></div> :
          url ? <div style={{ opacity: loading ? 0.55 : 1, transition: "opacity .2s" }}><PdfPreview url={url} title="Aperçu PDF du document" className="h-[75vh]" /></div> :
            <div className="mx-auto h-[60vh] max-w-[620px] animate-pulse rounded bg-white/70" aria-label="Génération de l’aperçu" />}
      {loading && url && <p className="absolute right-6 top-6 rounded bg-white px-2 py-1 text-[11px] shadow" style={{ color: C.inkSoft }}>Actualisation…</p>}
    </div>
  </section>;
}
