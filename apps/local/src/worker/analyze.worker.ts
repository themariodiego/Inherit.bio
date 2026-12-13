/// <reference lib="webworker" />

import {
  analyzeLocalGenome,
  LocalAnalysisError,
  type LocalAnalysisProgress,
  type LocalGenomeBundle,
} from "@engine/analyze";

export type WorkerRequest = {
  type: "analyze";
  fileName: string;
  file?: Blob;
  buffer?: ArrayBuffer;
  chainUrl: string;
};

export type WorkerResponse =
  | { type: "progress"; progress: LocalAnalysisProgress }
  | { type: "result"; bundle: LocalGenomeBundle }
  | { type: "error"; code: string; message: string };

let cachedChain: Uint8Array | null = null;

async function loadChainBytes(chainUrl: string): Promise<Uint8Array> {
  if (cachedChain) return cachedChain;
  const response = await fetch(chainUrl);
  if (!response.ok) {
    throw new Error(`Could not load local liftover chain (${response.status}).`);
  }
  cachedChain = new Uint8Array(await response.arrayBuffer());
  return cachedChain;
}

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const payload = event.data;
  if (payload.type !== "analyze") return;
  try {
    const chainBytes = await loadChainBytes(payload.chainUrl);
    const source = payload.file ?? (payload.buffer ? new Uint8Array(payload.buffer) : undefined);
    const bundle = await analyzeLocalGenome(
      {
        fileName: payload.fileName,
        source,
        chainBytes,
      },
      (progress) => {
        self.postMessage({ type: "progress", progress } satisfies WorkerResponse);
      },
    );
    self.postMessage({ type: "result", bundle } satisfies WorkerResponse);
  } catch (error) {
    if (error instanceof LocalAnalysisError) {
      self.postMessage({
        type: "error",
        code: error.code,
        message: error.message,
      } satisfies WorkerResponse);
      return;
    }
    self.postMessage({
      type: "error",
      code: "unexpected_error",
      message: error instanceof Error ? error.message : "Local analysis failed.",
    } satisfies WorkerResponse);
  }
};
