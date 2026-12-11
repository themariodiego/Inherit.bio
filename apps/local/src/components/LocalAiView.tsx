import { useState } from "react";
import { Send } from "lucide-react";
import type { LocalGenomeBundle } from "@engine/analyze";
import { askLocalAi, type ChatTurn, type LocalAiConfig } from "../lib/local-ai";

export function LocalAiView({ bundle }: { bundle: LocalGenomeBundle }) {
  const [config, setConfig] = useState<LocalAiConfig>({
    baseUrl: "http://localhost:11434/v1",
    model: "llama3.2",
    apiKey: "",
  });
  const [question, setQuestion] = useState("");
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = question.trim();
    if (!trimmed || busy) return;
    setError(null);
    setBusy(true);
    const nextHistory = [...turns, { role: "user" as const, content: trimmed }];
    setTurns(nextHistory);
    setQuestion("");
    try {
      const reply = await askLocalAi(config, bundle, turns, trimmed);
      setTurns([...nextHistory, { role: "assistant", content: reply }]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not reach model endpoint.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="report-list">
      <section className="card">
        <h2>Direct local AI assistant (Ollama or BYOK)</h2>
        <p className="muted" style={{ fontSize: 13 }}>
          Requests go directly from your device to your chosen model endpoint. Default uses local Ollama at{" "}
          <span className="mono">http://localhost:11434/v1</span> (100% offline). Your API key stays only in this tab&apos;s memory and is never saved to disk or sent to Inherit.bio.
        </p>

        <div className="controls" style={{ marginTop: 12 }}>
          <input
            className="input mono"
            value={config.baseUrl}
            onChange={(e) => setConfig({ ...config, baseUrl: e.target.value })}
            placeholder="http://localhost:11434/v1 or https://api.openai.com/v1"
            aria-label="OpenAI-compatible API base URL"
          />
          <input
            className="input mono"
            style={{ maxWidth: 200 }}
            value={config.model}
            onChange={(e) => setConfig({ ...config, model: e.target.value })}
            placeholder="llama3.2 / gpt-4o-mini"
            aria-label="Model name"
          />
          <input
            className="input"
            style={{ maxWidth: 240 }}
            type="password"
            value={config.apiKey}
            onChange={(e) => setConfig({ ...config, apiKey: e.target.value })}
            placeholder="API key (blank for local Ollama)"
            aria-label="API key"
          />
        </div>

        <div style={{ display: "grid", gap: 10, marginTop: 14 }}>
          {turns.map((t, idx) => (
            <div
              key={idx}
              className="variant-row"
              style={{
                background: t.role === "user" ? "var(--accent-soft)" : "var(--bg)",
                borderColor: t.role === "user" ? "#b7e1d9" : "var(--border)",
              }}
            >
              <div style={{ fontWeight: 700, fontSize: 12, marginBottom: 4 }}>
                {t.role === "user" ? "You" : "Local AI (educational only)"}
              </div>
              <div style={{ whiteSpace: "pre-wrap" }}>{t.content}</div>
            </div>
          ))}
        </div>

        {error && <div className="error-box">{error}</div>}

        <form onSubmit={onSubmit} className="controls" style={{ marginTop: 14, marginBottom: 0 }}>
          <input
            className="input"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask about your covered reports (e.g. Explain my caffeine metabolism result)..."
            disabled={busy}
          />
          <button type="submit" className="btn btn-primary" disabled={busy || !question.trim()}>
            <Send size={15} /> {busy ? "Thinking..." : "Ask"}
          </button>
        </form>
      </section>
    </div>
  );
}
