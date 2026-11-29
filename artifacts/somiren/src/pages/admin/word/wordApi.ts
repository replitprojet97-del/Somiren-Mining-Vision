import { getApiBase } from "@/lib/api";

export type NativeWord = { assetId: string; fileName: string; revision: number; tokens: string[] };

export const isNativeTemplate = (template: any): boolean => Boolean(template?.definition?.nativeWord?.assetId);

export const errorMessage = (error: any) => error?.error || error?.message || "Une erreur est survenue. Réessayez.";

/** Authenticated request returning a binary blob; surfaces backend French errors, dispatches 401. */
export async function fetchBlob(path: string, init: { method?: "GET" | "POST"; body?: unknown; signal?: AbortSignal } = {}): Promise<Blob> {
  const response = await fetch(`${getApiBase()}${path}`, {
    method: init.method || "GET",
    credentials: "include",
    headers: init.body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    signal: init.signal,
  });
  if (!response.ok) {
    if (response.status === 401) window.dispatchEvent(new Event("admin:unauthorized"));
    const failure = await response.json().catch(() => null);
    throw new Error(failure?.error || `La requête a échoué (HTTP ${response.status}).`);
  }
  return response.blob();
}

export function saveBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url; anchor.download = fileName; anchor.style.display = "none";
  document.body.append(anchor); anchor.click(); anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const isDocxFile = (file: File) => /\.docx$/i.test(file.name);
