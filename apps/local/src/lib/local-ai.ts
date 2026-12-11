import type { LocalGenomeBundle } from "@engine/analyze";

export interface LocalAiConfig {
  baseUrl: string;
  model: string;
  apiKey: string;
}

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

/**
 * Builds a concise, grounded context summary from the user's local bundle so
 * an offline Ollama model or user-supplied OpenAI-compatible API can answer
 * educational questions without ever uploading raw genome files to Inherit.bio.
 */
export function buildGroundedContext(bundle: LocalGenomeBundle): string {
  const coveredLines: string[] = [];
  for (const report of bundle.reports) {
    if (!report.covered) continue;
    const calls = report.variants
      .filter((v) => v.outcome.status === "genotyped")
      .map((v) => {
        const out = v.outcome;
        if (out.status !== "genotyped") return "";
        return `rs${v.variant.rsid} (${v.variant.gene}): ${out.genotype} — ${out.interpretation}`;
      })
      .filter(Boolean);
    if (calls.length > 0) {
      coveredLines.push(
        `- ${report.template.title} [${report.template.evidence}]: ${calls.join("; ")}`,
      );
    }
  }

  const prsLines = bundle.prs.map((p) => {
    const pct = p.result.percentile !== null ? `${Math.round(p.result.percentile * 100)}th pct` : "n/a";
    return `- ${p.pgsId} (${p.trait}): matched ${p.result.matched}/${p.result.coverage > 0 ? Math.round(p.result.matched / p.result.coverage) : 0}, raw=${p.result.raw.toFixed(3)}, ref=${pct}`;
  });

  return [
    "You are an educational genetics assistant running locally for the user.",
    "Rules: Never diagnose medical conditions, never prescribe or advise changing medications, and cite only the covered variant results below. If a variant or number is not listed below, say it is not covered in this summary.",
    "",
    `File: ${bundle.file.name} (${bundle.file.format}, ${bundle.file.effectiveBuild}, ${bundle.file.liftedVariants} variants)`,
    `mtDNA haplogroup: ${bundle.haplogroups.mtDNA.haplogroup ?? "insufficient"} (${bundle.haplogroups.mtDNA.support})`,
    `Y haplogroup: ${bundle.haplogroups.Y.haplogroup ?? "insufficient"} (${bundle.haplogroups.Y.support})`,
    "",
    "Polygenic scores:",
    ...prsLines,
    "",
    `Covered report findings (${coveredLines.length} of ${bundle.reportStats.totalTemplates} templates):`,
    ...coveredLines.slice(0, 80),
  ].join("\n");
}

export async function askLocalAi(
  config: LocalAiConfig,
  bundle: LocalGenomeBundle,
  history: ChatTurn[],
  question: string,
): Promise<string> {
  const endpoint = `${config.baseUrl.replace(/\/+$/, "")}/chat/completions`;
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (config.apiKey.trim()) {
    headers.Authorization = `Bearer ${config.apiKey.trim()}`;
  }

  const response = await fetch(endpoint, {
    method: "POST",
    headers,
    body: JSON.stringify({
      model: config.model.trim() || "llama3.2",
      temperature: 0.2,
      messages: [
        { role: "system", content: buildGroundedContext(bundle) },
        ...history,
        { role: "user", content: question },
      ],
    }),
  });

  if (!response.ok) {
    throw new Error(`Model endpoint returned HTTP ${response.status}. Check your local Ollama server or API key.`);
  }
  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const reply = data.choices?.[0]?.message?.content?.trim();
  if (!reply) throw new Error("Model returned an empty response.");
  return reply;
}
