import type { NarrateRequest, StoredDispatch } from "@aurora4x/shared";
import { Newspaper, Sparkles } from "lucide-react";
import { useMemo, useState } from "react";
import { assetUrl } from "../../lib/api.js";

export interface DispatchesTabProps {
  dispatches: StoredDispatch[];
  isNarrating: boolean;
  onGenerate: (request: NarrateRequest) => Promise<void>;
}

function renderParagraphs(markdown: string) {
  return markdown
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block, idx) => {
      const lines = block.split(/\r?\n/);
      if (lines.every((l) => l.trim().startsWith("- "))) {
        return (
          <ul key={idx} className="list-disc space-y-1 pl-5 text-sm text-[#d9d0bb]">
            {lines.map((line, lIdx) => (
              <li key={lIdx}>{line.trim().slice(2)}</li>
            ))}
          </ul>
        );
      }
      return (
        <p key={idx} className="text-sm leading-relaxed text-[#d9d0bb]">
          {block.replace(/\*\*(.+?)\*\*/g, "$1")}
        </p>
      );
    });
}

export function DispatchesTab({
  dispatches,
  isNarrating,
  onGenerate,
}: DispatchesTabProps) {
  const [provider, setProvider] = useState<"mock" | "ollama" | "openai">("mock");
  const [limit, setLimit] = useState<number>(3);
  const [onlyUncovered, setOnlyUncovered] = useState<boolean>(true);
  const [categoryFilter, setCategoryFilter] = useState<string>("all");

  const completed = useMemo(
    () => dispatches.filter((d) => d.status === "completed"),
    [dispatches],
  );

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const d of completed) {
      set.add(d.category);
    }
    return Array.from(set).sort();
  }, [completed]);

  const visible = useMemo(() => {
    if (categoryFilter === "all") {
      return completed;
    }
    return completed.filter((d) => d.category === categoryFilter);
  }, [completed, categoryFilter]);

  return (
    <div className="space-y-6">
      <section className="panel-console flex flex-wrap items-center justify-between gap-4 rounded-lg p-4">
        <div className="flex items-center gap-3">
          <Newspaper className="h-5 w-5 text-[#c89d54]" />
          <div>
            <h2 className="text-sm font-semibold uppercase tracking-[0.14em] text-[#f3ebd8]">
              Admiralty &amp; Broadsheet Newsroom
            </h2>
            <p className="text-xs text-[#8ea2b8]">
              Grounded dispatches generated strictly from verified snapshot JSON &amp; cached in chronicle.db
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <label className="flex items-center gap-1.5 text-xs text-[#b7c7d8]">
            <span>Provider</span>
            <select
              value={provider}
              onChange={(e) =>
                setProvider(e.target.value as "mock" | "ollama" | "openai")
              }
              className="rounded border border-[#2b3e54] bg-[#0d141e] px-2 py-1 text-xs text-[#f3ebd8]"
            >
              <option value="mock">Mock (Offline)</option>
              <option value="ollama">Ollama (Local)</option>
              <option value="openai">OpenAI Compatible</option>
            </select>
          </label>

          <label className="flex items-center gap-1.5 text-xs text-[#b7c7d8]">
            <span>Batch</span>
            <input
              type="number"
              min={1}
              max={20}
              value={limit}
              onChange={(e) =>
                setLimit(Math.max(1, Math.min(20, Number(e.target.value) || 3)))
              }
              className="w-14 rounded border border-[#2b3e54] bg-[#0d141e] px-2 py-1 font-mono text-xs text-[#f3ebd8]"
            />
          </label>

          <label className="flex items-center gap-1.5 text-xs text-[#b7c7d8]">
            <input
              type="checkbox"
              checked={onlyUncovered}
              onChange={(e) => setOnlyUncovered(e.target.checked)}
              className="accent-[#c89d54]"
            />
            <span>Next uncovered</span>
          </label>

          <button
            type="button"
            disabled={isNarrating}
            onClick={() =>
              void onGenerate({
                provider,
                illustrations: provider === "openai" ? "openai" : "mock",
                limit,
                onlyUncovered,
              })
            }
            className="inline-flex items-center gap-1.5 rounded border border-[#c89d54] bg-[#c89d54]/20 px-3 py-1.5 text-xs font-medium text-[#f3ebd8] transition hover:bg-[#c89d54]/30 disabled:opacity-50"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#c89d54]" />
            {isNarrating ? "Generating..." : "Generate Dispatches"}
          </button>
        </div>
      </section>

      {categories.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setCategoryFilter("all")}
            className={`rounded border px-2.5 py-1 text-xs ${
              categoryFilter === "all"
                ? "border-[#c89d54] bg-[#c89d54]/15 text-[#f3ebd8]"
                : "border-[#233347] bg-[#111a26] text-[#8ea2b8]"
            }`}
          >
            All ({completed.length})
          </button>
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`rounded border px-2.5 py-1 text-xs ${
                categoryFilter === cat
                  ? "border-[#c89d54] bg-[#c89d54]/15 text-[#f3ebd8]"
                  : "border-[#233347] bg-[#111a26] text-[#8ea2b8]"
              }`}
            >
              {cat.replace(/_/g, " ")}
            </button>
          ))}
        </div>
      ) : null}

      {visible.length === 0 ? (
        <div className="panel-console rounded-lg p-8 text-center text-sm text-[#8ea2b8]">
          No dispatches generated yet. Click{" "}
          <span className="text-[#c89d54]">Generate Dispatches</span> above to publish the
          first archival editions.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {visible.map((dispatch) => (
            <article
              key={dispatch.dispatchKey}
              className="panel-console flex flex-col overflow-hidden rounded-lg"
            >
              {dispatch.illustrationPath ? (
                <div className="border-b border-[#233347] bg-[#0d141e]">
                  <img
                    src={assetUrl(dispatch.illustrationPath)}
                    alt={dispatch.headline}
                    className="h-52 w-full object-cover"
                  />
                </div>
              ) : null}

              <div className="flex flex-1 flex-col justify-between p-5">
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-mono uppercase tracking-[0.14em] text-[#c89d54]">
                      {dispatch.outletName}
                    </span>
                    <span className="font-mono text-[#8ea2b8]">{dispatch.dateline}</span>
                  </div>

                  <header className="space-y-1 border-b border-[#1d2b3c] pb-3">
                    <h3 className="font-editorial text-xl font-bold leading-snug text-[#f5efe0]">
                      {dispatch.headline}
                    </h3>
                    <p className="text-xs italic text-[#a8bacd]">{dispatch.subheadline}</p>
                  </header>

                  <div className="space-y-2.5">{renderParagraphs(dispatch.bodyMarkdown)}</div>
                </div>

                <div className="mt-4 space-y-3 border-t border-[#1d2b3c] pt-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#8ea2b8]">
                    <div className="flex flex-wrap gap-1.5">
                      {dispatch.tags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded bg-[#182434] px-2 py-0.5 text-[#b7c7d8]"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                    <span className="font-mono">
                      {dispatch.providerName} · SIG {dispatch.signalScore}
                    </span>
                  </div>

                  <details className="panel-inset rounded p-2.5 text-xs text-[#9fb3c8]">
                    <summary className="cursor-pointer font-mono text-[11px] uppercase tracking-wider text-[#c89d54]">
                      Verified Grounded Facts ({dispatch.facts.relatedEvents.length + 1} event
                      {dispatch.facts.relatedEvents.length > 0 ? "s" : ""})
                    </summary>
                    <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap font-mono text-[11px] text-[#b7c7d8]">
                      {JSON.stringify(
                        {
                          primaryEvent: dispatch.facts.primaryEvent.messageText,
                          relatedCount: dispatch.facts.relatedEvents.length,
                          empireContext: dispatch.facts.empireContext,
                        },
                        null,
                        2,
                      )}
                    </pre>
                  </details>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
