export const MAX_DOCUMENT_IMPORT_BYTES = 20 * 1024 * 1024;
export const MAX_DOCUMENT_EXPANDED_BYTES = 80 * 1024 * 1024;

const fileTypes = {
  pdf: { contentType: "application/pdf", signature: "%PDF-" },
  docx: { contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" },
  xlsx: { contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" },
} as const;

type SupportedExtension = keyof typeof fileTypes;

function findEndOfCentralDirectory(bytes: Uint8Array): number {
  const minimum = Math.max(0, bytes.length - 22 - 65_535);
  for (let index = bytes.length - 22; index >= minimum; index -= 1) {
    if (bytes[index] === 0x50 && bytes[index + 1] === 0x4b && bytes[index + 2] === 0x05 && bytes[index + 3] === 0x06) {
      return index;
    }
  }
  return -1;
}

function inspectOfficeArchive(bytes: Uint8Array, extension: "docx" | "xlsx"): boolean {
  if (bytes.length < 22 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) return false;
  const endOffset = findEndOfCentralDirectory(bytes);
  if (endOffset < 0) return false;

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const diskNumber = view.getUint16(endOffset + 4, true);
  const centralDisk = view.getUint16(endOffset + 6, true);
  const diskEntries = view.getUint16(endOffset + 8, true);
  const totalEntries = view.getUint16(endOffset + 10, true);
  const centralSize = view.getUint32(endOffset + 12, true);
  const centralOffset = view.getUint32(endOffset + 16, true);
  const commentLength = view.getUint16(endOffset + 20, true);
  if (
    diskNumber !== 0 || centralDisk !== 0 || diskEntries !== totalEntries
    || totalEntries === 0 || totalEntries > 1500
    || totalEntries === 0xffff || centralSize === 0xffffffff || centralOffset === 0xffffffff
    || centralOffset + centralSize > endOffset
    || endOffset + 22 + commentLength > bytes.length
  ) return false;

  let cursor = centralOffset;
  let expandedTotal = 0;
  const names = new Set<string>();
  for (let entryNumber = 0; entryNumber < totalEntries; entryNumber += 1) {
    if (cursor + 46 > endOffset || view.getUint32(cursor, true) !== 0x02014b50) return false;
    const flags = view.getUint16(cursor + 8, true);
    const compressionMethod = view.getUint16(cursor + 10, true);
    const compressedSize = view.getUint32(cursor + 20, true);
    const expandedSize = view.getUint32(cursor + 24, true);
    const nameLength = view.getUint16(cursor + 28, true);
    const extraLength = view.getUint16(cursor + 30, true);
    const entryCommentLength = view.getUint16(cursor + 32, true);
    const entryDisk = view.getUint16(cursor + 34, true);
    const entryEnd = cursor + 46 + nameLength + extraLength + entryCommentLength;
    if (
      entryEnd > endOffset || entryDisk !== 0 || (flags & 0x0001) !== 0
      || (compressionMethod !== 0 && compressionMethod !== 8)
      || expandedSize > MAX_DOCUMENT_EXPANDED_BYTES
      || compressedSize === 0xffffffff || expandedSize === 0xffffffff
    ) return false;
    let name: string;
    try {
      name = new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(cursor + 46, cursor + 46 + nameLength));
    } catch {
      return false;
    }
    if (name.startsWith("/") || name.includes("\\") || name.split("/").includes("..")) return false;
    const lowerName = name.toLowerCase();
    if (lowerName.endsWith("vbaproject.bin") || lowerName.includes("/activex/") || lowerName.includes("/embeddings/")) return false;
    if (names.has(lowerName)) return false;
    names.add(lowerName);
    expandedTotal += expandedSize;
    if (expandedTotal > MAX_DOCUMENT_EXPANDED_BYTES) return false;
    if (expandedSize > 1_000_000 && compressedSize > 0 && expandedSize / compressedSize > 1000) return false;
    cursor = entryEnd;
  }
  if (cursor !== centralOffset + centralSize) return false;

  const requiredParts = extension === "docx"
    ? ["[Content_Types].xml", "_rels/.rels", "word/document.xml"]
    : ["[Content_Types].xml", "_rels/.rels", "xl/workbook.xml"];
  return requiredParts.every(part => names.has(part.toLowerCase()));
}

export function validateDocumentImport(
  fileName: string,
  contentType: string,
  bytes: Uint8Array,
): { extension: SupportedExtension; contentType: string } | undefined {
  if (!fileName || fileName.length > 255 || bytes.byteLength === 0 || bytes.byteLength > MAX_DOCUMENT_IMPORT_BYTES) return undefined;
  const match = /\.([a-z0-9]+)$/i.exec(fileName);
  const extension = match?.[1]?.toLowerCase() as SupportedExtension | undefined;
  if (!extension || !Object.hasOwn(fileTypes, extension)) return undefined;

  const expected = fileTypes[extension];
  const normalizedContentType = contentType.toLowerCase().split(";")[0]?.trim();
  if (
    normalizedContentType !== expected.contentType
    && normalizedContentType !== "application/octet-stream"
  ) return undefined;

  if (extension === "pdf") {
    const prefix = new TextDecoder().decode(bytes.subarray(0, 5));
    const tailStart = Math.max(0, bytes.length - 4096);
    const tail = new TextDecoder().decode(bytes.subarray(tailStart));
    if (prefix !== "%PDF-" || !tail.includes("%%EOF")) return undefined;
  } else if (!inspectOfficeArchive(bytes, extension)) {
    return undefined;
  }
  return { extension, contentType: expected.contentType };
}
