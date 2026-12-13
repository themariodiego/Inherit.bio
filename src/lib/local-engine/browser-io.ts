// Web-standard streaming I/O, gzip + BGZF multi-member decompression, liftover
// loading, and SHA-256 for local-first browser and desktop (Tauri) execution.
// Zero Node.js imports.

import { buildLiftoverFromText, type Liftover } from "../genome/liftover-core";
import { bgzfBlocks, blobChunks, gunzipMember, isBgzf } from "../genome/reads/bgzf";
import { concatBytes } from "../genome/reads/binary";

export type ByteSource = Uint8Array | Blob;

export function isGzipBytes(bytes: Uint8Array): boolean {
  return bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;
}

export function sourceByteLength(source: ByteSource): number {
  return source instanceof Blob ? source.size : source.byteLength;
}

export async function readSourceSlice(
  source: ByteSource,
  start: number,
  end: number,
): Promise<Uint8Array> {
  if (source instanceof Blob) {
    return new Uint8Array(await source.slice(start, Math.min(end, source.size)).arrayBuffer());
  }
  return source.subarray(start, Math.min(end, source.byteLength));
}

async function* sourceChunks(
  source: ByteSource,
  chunkBytes = 4 * 1024 * 1024,
): AsyncGenerator<Uint8Array> {
  if (source instanceof Blob) {
    yield* blobChunks(source, chunkBytes);
    return;
  }
  for (let start = 0; start < source.byteLength; start += chunkBytes) {
    yield source.subarray(start, Math.min(source.byteLength, start + chunkBytes));
  }
}

/**
 * Decompress a complete gzip or multi-member BGZF byte array using Web
 * DecompressionStream (and per-member BGZF inflation for BGZF streams).
 */
export async function gunzipBytes(bytes: Uint8Array): Promise<Uint8Array> {
  if (!isGzipBytes(bytes)) return bytes;
  if (isBgzf(bytes)) {
    const parts: Uint8Array[] = [];
    for await (const block of bgzfBlocks(sourceChunks(bytes))) {
      parts.push(block);
    }
    return concatBytes(parts);
  }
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
 * Decompress up to `maxBytes` from the head of a plain, gzip, or BGZF source
 * without loading the full file into memory. Tolerates truncated trailing
 * members at the slice boundary.
 */
export async function readDecompressedHead(
  source: ByteSource,
  maxBytes = 262_144,
): Promise<{ head: Uint8Array; compressed: boolean }> {
  const rawHead = await readSourceSlice(source, 0, maxBytes);
  const compressed = isGzipBytes(rawHead);
  if (!compressed) return { head: rawHead, compressed: false };

  if (isBgzf(rawHead)) {
    const parts: Uint8Array[] = [];
    let total = 0;
    let offset = 0;
    while (rawHead.length - offset >= 18 && total < maxBytes) {
      if (!isBgzf(rawHead.subarray(offset, offset + 18))) break;
      const blockSize = (rawHead[offset + 16] | (rawHead[offset + 17] << 8)) + 1;
      if (blockSize < 26 || rawHead.length - offset < blockSize) break;
      const member = rawHead.subarray(offset, offset + blockSize);
      offset += blockSize;
      try {
        const payload = await gunzipMember(member);
        if (payload.length > 0) {
          parts.push(payload);
          total += payload.length;
        }
      } catch {
        break;
      }
    }
    const merged = concatBytes(parts);
    return {
      head: merged.length > maxBytes ? merged.subarray(0, maxBytes) : merged,
      compressed: true,
    };
  }

  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    const stream = new Blob([rawHead as BlobPart])
      .stream()
      .pipeThrough(new DecompressionStream("gzip"));
    const reader = stream.getReader();
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        total += value.byteLength;
        if (total >= maxBytes) {
          void reader.cancel().catch(() => {});
          break;
        }
      }
    } finally {
      reader.releaseLock();
    }
  } catch {
    // Truncated trailing member: keep whatever decompressed before the error.
  }
  const merged = concatBytes(chunks);
  return {
    head: merged.length > maxBytes ? merged.subarray(0, maxBytes) : merged,
    compressed: true,
  };
}

/**
 * Stream UTF-8 lines from a plain, single-member gzip, or multi-member BGZF
 * source (Blob/File or Uint8Array) with bounded memory.
 */
export async function* sourceToLines(source: ByteSource): AsyncGenerator<string> {
  const head18 = await readSourceSlice(source, 0, 18);

  if (isBgzf(head18)) {
    const decoder = new TextDecoder("utf-8");
    let carry = "";
    for await (const block of bgzfBlocks(sourceChunks(source))) {
      carry += decoder.decode(block, { stream: true });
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
    carry += decoder.decode();
    if (carry.length > 0) {
      let start = 0;
      for (;;) {
        const nl = carry.indexOf("\n", start);
        if (nl === -1) break;
        const line = carry.slice(start, nl);
        yield line.endsWith("\r") ? line.slice(0, -1) : line;
        start = nl + 1;
      }
      const tail = start > 0 ? carry.slice(start) : carry;
      if (tail.length > 0) {
        yield tail.endsWith("\r") ? tail.slice(0, -1) : tail;
      }
    }
    return;
  }

  const baseStream =
    source instanceof Blob
      ? source.stream()
      : new Blob([source as BlobPart]).stream();
  const decodedStream = (
    isGzipBytes(head18)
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

/** Stream lines from a raw, gzipped, or BGZF Uint8Array. */
export async function* bytesToLines(bytes: Uint8Array): AsyncGenerator<string> {
  yield* sourceToLines(bytes);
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
