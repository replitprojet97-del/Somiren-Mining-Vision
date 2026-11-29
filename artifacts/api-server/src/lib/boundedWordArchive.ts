import { inflateRawSync } from "node:zlib";
import { MAX_DOCUMENT_EXPANDED_BYTES } from "../routes/documentImportSecurity";

/**
 * Call only after validateDocumentImport accepts the central directory.
 * Verify actual inflation too: declared ZIP sizes alone cannot bound a hostile deflate stream.
 */
export function boundedWordParts(bytes: Uint8Array): Array<{ name: string; bytes: Uint8Array }> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = bytes.length - 22;
  while (end >= Math.max(0, bytes.length - 22 - 65_535) && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error("ZIP directory not found");
  const centralOffset = view.getUint32(end + 16, true);
  const count = view.getUint16(end + 10, true);
  const parts: Array<{ name: string; bytes: Uint8Array }> = [];
  let cursor = centralOffset;
  let expandedTotal = 0;
  for (let index = 0; index < count; index++) {
    const method = view.getUint16(cursor + 10, true);
    const compressed = view.getUint32(cursor + 20, true);
    const expanded = view.getUint32(cursor + 24, true);
    const nameLength = view.getUint16(cursor + 28, true);
    const extraLength = view.getUint16(cursor + 30, true);
    const commentLength = view.getUint16(cursor + 32, true);
    const localOffset = view.getUint32(cursor + 42, true);
    const name = new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(cursor + 46, cursor + 46 + nameLength));
    if (localOffset + 30 > centralOffset || view.getUint32(localOffset, true) !== 0x04034b50
      || view.getUint16(localOffset + 8, true) !== method) throw new Error("Invalid ZIP local header");
    const localNameLength = view.getUint16(localOffset + 26, true);
    const localExtraLength = view.getUint16(localOffset + 28, true);
    const localName = bytes.subarray(localOffset + 30, localOffset + 30 + localNameLength);
    if (!Buffer.from(localName).equals(Buffer.from(name, "utf8"))) throw new Error("ZIP file name mismatch");
    const offset = localOffset + 30 + localNameLength + localExtraLength;
    if (offset + compressed > centralOffset) throw new Error("ZIP data outside archive");
    const input = bytes.subarray(offset, offset + compressed);
    const output = method === 0 ? input : inflateRawSync(input, { maxOutputLength: Math.max(1, expanded) });
    if (output.length !== expanded) throw new Error("ZIP expanded size mismatch");
    expandedTotal += output.length;
    if (expandedTotal > MAX_DOCUMENT_EXPANDED_BYTES) throw new Error("ZIP expanded size limit exceeded");
    if (/\.(xml|rels)$/i.test(name) && output.length > 8 * 1024 * 1024) throw new Error("XML part size limit exceeded");
    if (!name.endsWith("/")) parts.push({ name, bytes: output });
    cursor += 46 + nameLength + extraLength + commentLength;
  }
  return parts;
}
