// Web-standard streaming I/O, gzip decompression, liftover loading, and SHA-256
// for local-first browser and desktop (Tauri) execution. Zero Node.js imports.

import { buildLiftoverFromText, type Liftover } from "../genome/liftover-core";

export function isGzipBytes(bytes: Uint8Array): boolean {
  return bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;
}

/** Decompress a complete gzip byte array using Web DecompressionStream. */
export async function gunzipBytes(bytes: Uint8Array): Promise<Uint8Array> {
  if (!isGzipBytes(bytes)) return bytes;
  const stream = new Blob([bytes as BlobPart])
    .stream()
    .pipeThrough(new DecompressionStream("gzip"));
  const chunks: Uint8Array[] = [];
  let total = 0;
  const reader = stream.getReader();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      total += value.byteLength;
    }
  } finally {
    reader.releaseLock();
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

/**
 * Stream lines from raw or gzipped bytes using Web ReadableStream,
 * DecompressionStream, and TextDecoderStream.
 */
export async function* bytesToLines(bytes: Uint8Array): AsyncGenerator<string> {
  const baseStream = new Blob([bytes as BlobPart]).stream();
  const decodedStream = (
    isGzipBytes(bytes)
      ? baseStream.pipeThrough(new DecompressionStream("gzip"))
      : baseStream
  ).pipeThrough(new TextDecoderStream("utf-8"));

  const reader = decodedStream.getReader();
  let carry = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      carry += value;
      let start = 0;
      for (;;) {
        const nl = carry.indexOf("\n", start);
        if (nl === -1) break;
        const line = carry.slice(start, nl);
        yield line.endsWith("\r") ? line.slice(0, -1) : line;
        start = nl + 1;
      }
      carry = start > 0 ? carry.slice(start) : carry;
    }
    if (carry.length > 0) {
      yield carry.endsWith("\r") ? carry.slice(0, -1) : carry;
    }
  } finally {
    reader.releaseLock();
  }
}

/** Build a GRCh37 -> GRCh38 point liftover from plain or gzipped chain bytes. */
export async function buildBrowserLiftover(chainBytes: Uint8Array): Promise<Liftover> {
  const plain = await gunzipBytes(chainBytes);
  return buildLiftoverFromText(new TextDecoder("utf-8").decode(plain));
}

/** Lowercase hex SHA-256 via Web Crypto API. */
export async function sha256Hex(text: string): Promise<string> {
  const encoded = new TextEncoder().encode(text);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", encoded);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}
