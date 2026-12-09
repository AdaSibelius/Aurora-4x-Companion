import type {
  CampaignOverview,
  NarrateRequest,
  StoredCampaign,
} from "@aurora4x/shared";
import { BarChart3, Compass, Newspaper, RefreshCw, Rocket, ShieldCheck } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { DispatchesTab } from "./features/dispatches/DispatchesTab.js";
import { FleetResearchDossier } from "./features/dossiers/FleetResearchDossier.js";
import { SystemsDossier } from "./features/dossiers/SystemsDossier.js";
import { EconomyProductionTab } from "./features/economy/EconomyProductionTab.js";
import { OverviewTab } from "./features/timeline/OverviewTab.js";
import {
  fetchCampaigns,
  fetchOverview,
  triggerNarrate,
  triggerSync,
} from "./lib/api.js";

type TabId = "overview" | "economy" | "dispatches" | "systems" | "fleet";

const DEFAULT_TARGET = { gameId: 161, raceId: 909 };

export function App() {
  const [campaigns, setCampaigns] = useState<StoredCampaign[]>([]);
  const [selected, setSelected] = useState<{ gameId: number; raceId: number }>(
    DEFAULT_TARGET,
  );
  const [overview, setOverview] = useState<CampaignOverview | null>(null);
  const [activeTab, setActiveTab] = useState<TabId>("overview");
  const [loading, setLoading] = useState<boolean>(true);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [isNarrating, setIsNarrating] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadCampaignData = useCallback(async (gameId: number, raceId: number) => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const list = await fetchCampaigns();
      setCampaigns(list);
      const data = await fetchOverview(gameId, raceId);
      setOverview(data);
    } catch (err) {
      setOverview(null);
      setErrorMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCampaignData(selected.gameId, selected.raceId);
  }, [selected, loadCampaignData]);

  const handleSync = async () => {
    setIsSyncing(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const res = await triggerSync(selected.gameId, selected.raceId);
      setStatusMessage(
        res.isDuplicateTurn
          ? `Turn already synced (${res.gameDateIso.slice(0, 10)}).`
          : `Synced turn ${res.gameDateIso.slice(0, 10)} (+${res.newMilestonesCount} milestones).`,
      );
      await loadCampaignData(selected.gameId, selected.raceId);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setIsSyncing(false);
    }
  };

  const handleNarrate = async (request: NarrateRequest) => {
    setIsNarrating(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const res = await triggerNarrate(selected.gameId, selected.raceId, request);
      setStatusMessage(
        `Newsroom run: ${res.generatedCount} generated, ${res.cachedCount} cached, ${res.failedCount} failed.`,
      );
      await loadCampaignData(selected.gameId, selected.raceId);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setIsNarrating(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0b1118] text-[#e7dec8]">
      <header className="border-b border-[#233347] bg-[#0f1722]">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div>
            <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-[0.18em] text-[#c89d54]">
              <ShieldCheck className="h-4 w-4" />
              <span>Aurora 4X Admiralty Chronicle · Read-Only FoW</span>
            </div>
            <h1 className="font-editorial mt-1 text-2xl font-bold text-[#f5efe0]">
              {overview
                ? `${overview.snapshot.anchor.raceTitle} — ${overview.snapshot.anchor.gameName}`
                : "Aurora 4X Companion"}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {campaigns.length > 0 ? (
              <select
                value={`${selected.gameId}:${selected.raceId}`}
                onChange={(e) => {
                  const [gStr, rStr] = e.target.value.split(":");
                  if (gStr && rStr) {
                    setSelected({ gameId: Number(gStr), raceId: Number(rStr) });
                  }
                }}
                className="rounded border border-[#2b3e54] bg-[#0d141e] px-2.5 py-1.5 text-xs text-[#f3ebd8]"
              >
                {campaigns.map((c) => (
                  <option
                    key={`${c.gameId}:${c.raceId}`}
                    value={`${c.gameId}:${c.raceId}`}
                  >
                    {c.gameName} · {c.raceTitle} (#{c.gameId})
                  </option>
                ))}
              </select>
            ) : null}

            {overview ? (
              <span className="rounded border border-[#233347] bg-[#0d141e] px-3 py-1.5 font-mono text-xs text-[#c89d54]">
                {overview.snapshot.anchor.gameDateIso.slice(0, 10)}
              </span>
            ) : null}

            <button
              type="button"
              disabled={isSyncing}
              onClick={() => void handleSync()}
              className="inline-flex items-center gap-1.5 rounded border border-[#c89d54] bg-[#c89d54]/20 px-3 py-1.5 text-xs font-medium text-[#f3ebd8] transition hover:bg-[#c89d54]/30 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? "animate-spin" : ""}`} />
              {isSyncing ? "Syncing..." : "Sync Save"}
            </button>
          </div>
        </div>

        <nav className="mx-auto flex max-w-7xl flex-wrap gap-1 px-4 sm:px-6">
          {(
            [
              ["overview", "Overview & Timelines", Compass],
              ["economy", "Economy & Production", BarChart3],
              ["dispatches", "Newsroom Dispatches", Newspaper],
              ["systems", "Systems & Colonies", Compass],
              ["fleet", "Fleet & Research", Rocket],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`inline-flex items-center gap-1.5 border-b-2 px-3.5 py-2.5 text-xs font-medium uppercase tracking-[0.1em] transition ${
                activeTab === id
                  ? "border-[#c89d54] text-[#f5efe0]"
                  : "border-transparent text-[#8ea2b8] hover:text-[#e7dec8]"
              }`}
            >
              <Icon className="h-3.5 w-3.5 text-[#c89d54]" />
              {label}
            </button>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-7xl space-y-4 px-4 py-6 sm:px-6">
        {statusMessage ? (
          <div className="rounded border border-[#3a5c44] bg-[#14251c] px-4 py-2.5 text-xs text-[#b8e2c4]">
            {statusMessage}
          </div>
        ) : null}
        {errorMessage ? (
          <div className="rounded border border-[#6e3535] bg-[#2a1416] px-4 py-2.5 text-xs text-[#f0b4b4]">
            {errorMessage}
          </div>
        ) : null}

        {loading && !overview ? (
          <div className="panel-console rounded-lg p-10 text-center text-sm text-[#8ea2b8]">
            Loading chronicle telemetry...
          </div>
        ) : !overview ? (
          <div className="panel-console rounded-lg p-10 text-center">
            <p className="text-sm text-[#b7c7d8]">
              No snapshot synced yet for Game #{selected.gameId} / Race #{selected.raceId}.
            </p>
            <button
              type="button"
              onClick={() => void handleSync()}
              className="mt-4 rounded border border-[#c89d54] bg-[#c89d54]/20 px-4 py-2 text-xs font-medium text-[#f3ebd8]"
            >
              Run Initial Read-Only Sync
            </button>
          </div>
        ) : activeTab === "overview" ? (
          <OverviewTab overview={overview} />
        ) : activeTab === "economy" ? (
          <EconomyProductionTab overview={overview} />
        ) : activeTab === "dispatches" ? (
          <DispatchesTab
            dispatches={overview.dispatches}
            isNarrating={isNarrating}
            onGenerate={handleNarrate}
          />
        ) : activeTab === "systems" ? (
          <SystemsDossier overview={overview} />
        ) : (
          <FleetResearchDossier overview={overview} />
        )}
      </main>
    </div>
  );
}
