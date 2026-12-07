import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { ChevronLeft, ChevronRight, ExternalLink } from "lucide-react";

/** Renders the real saved PDF without depending on a browser PDF plugin. */
export default function PdfPreview({ url, title, className = "" }: {
  url: string; title: string; className?: string;
}) {
  const [document, setDocument] = useState<PDFDocumentProxy | null>(null);
  const [page, setPage] = useState(1);
  const [width, setWidth] = useState(600);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const regionRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    let task: ReturnType<typeof import("pdfjs-dist")["getDocument"]> | undefined;
    setDocument(null); setPage(1); setLoading(true); setError("");
    void import("pdfjs-dist").then(pdf => {
      if (!active) return;
      pdf.GlobalWorkerOptions.workerSrc = workerUrl;
      task = pdf.getDocument({ url, useWasm: false, enableXfa: false });
      return task.promise;
    }).then(pdf => {
      if (active && pdf) setDocument(pdf);
    }).catch(() => {
      if (active) { setError("L’aperçu ne peut pas être affiché. Vous pouvez ouvrir le PDF original."); setLoading(false); }
    });
    return () => { active = false; void task?.destroy().catch(() => {}); };
  }, [url, retry]);

  useEffect(() => {
    const region = regionRef.current;
    if (!region) return;
    const observer = new ResizeObserver(() => setWidth(Math.max(150, region.clientWidth - 24)));
    observer.observe(region);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!document) return;
    let active = true;
    let render: RenderTask | undefined;
    setLoading(true); setError("");
    void document.getPage(page).then(async pdfPage => {
      const canvas = canvasRef.current;
      if (!active || !canvas) return;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Canvas unavailable");
      const base = pdfPage.getViewport({ scale: 1 });
      const viewport = pdfPage.getViewport({ scale: Math.min(width / base.width, 1.7) });
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.ceil(viewport.width * ratio);
      canvas.height = Math.ceil(viewport.height * ratio);
      canvas.style.width = `${viewport.width}px`;
      canvas.style.height = `${viewport.height}px`;
      render = pdfPage.render({ canvas, canvasContext: context, viewport, transform: [ratio, 0, 0, ratio, 0, 0] });
      await render.promise;
      if (active) { setLoading(false); regionRef.current?.scrollTo({ top: 0 }); }
    }).catch(() => {
      if (active) { setError("Cette page ne peut pas être affichée. Ouvrez le PDF original pour la consulter."); setLoading(false); }
    });
    return () => { active = false; render?.cancel(); };
  }, [document, page, width]);

  const buttonClass = "inline-flex min-h-10 items-center justify-center rounded border border-slate-300 bg-white px-2 text-slate-800 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-40";
  return <div className={`flex min-h-0 flex-col overflow-hidden rounded-md border border-slate-300 bg-slate-100 ${className}`}>
    <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-white px-3 py-2 text-sm text-slate-700">
      <div className="flex items-center gap-2" aria-label="Pagination du PDF">
        <button type="button" className={buttonClass} aria-label="Page précédente" disabled={!document || loading || page <= 1} onClick={() => setPage(p => p - 1)}><ChevronLeft size={16} /></button>
        <span aria-live="polite">{document ? `Page ${page} / ${document.numPages}` : "Chargement du PDF…"}</span>
        <button type="button" className={buttonClass} aria-label="Page suivante" disabled={!document || loading || page >= document.numPages} onClick={() => setPage(p => p + 1)}><ChevronRight size={16} /></button>
      </div>
      <a href={url} target="_blank" rel="noopener noreferrer" className={`${buttonClass} gap-1.5`}><ExternalLink size={14} />Ouvrir le PDF</a>
    </div>
    <div ref={regionRef} className="relative min-h-0 flex-1 overflow-auto p-3">
      {loading && !error && <p role="status" className="absolute left-4 top-4 rounded bg-white px-3 py-2 text-sm text-slate-700 shadow">Affichage de la page…</p>}
      {error && <div role="alert" className="rounded border border-red-200 bg-white p-4 text-sm text-red-800">{error}<button type="button" className="ml-2 underline" onClick={() => setRetry(n => n + 1)}>Réessayer</button></div>}
      <canvas ref={canvasRef} role="img" aria-label={`${title}, page ${page}`} className="mx-auto max-w-full bg-white shadow-sm" style={{ visibility: loading || error ? "hidden" : "visible" }} />
    </div>
  </div>;
}
