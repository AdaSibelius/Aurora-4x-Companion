import { MINERAL_NAMES, type CampaignOverview } from "@aurora4x/shared";
import { useMemo, useState } from "react";

export interface SystemsDossierProps {
  overview: CampaignOverview;
}

export function SystemsDossier({ overview }: SystemsDossierProps) {
  const { systems, colonies, surveyedMineralBodies } = overview.snapshot;
  const [bodyQuery, setBodyQuery] = useState("");
  const [mineralFilter, setMineralFilter] = useState<string>("all");

  const filteredMineralBodies = useMemo(() => {
    const q = bodyQuery.trim().toLowerCase();
    return surveyedMineralBodies.filter((body) => {
      if (q && !`${body.name} ${body.systemName}`.toLowerCase().includes(q)) {
        return false;
      }
      if (
        mineralFilter !== "all" &&
        !body.minerals.some((m) => m.name === mineralFilter)
      ) {
        return false;
      }
      return true;
    });
  }, [surveyedMineralBodies, bodyQuery, mineralFilter]);

  return (
    <div className="space-y-6">
      <section className="panel-console rounded-lg p-5">
        <h3 className="mb-3 text-xs font-semibold uppercase tracking-[0.14em] text-[#c89d54]">
          Charted Star Systems ({systems.length})
        </h3>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {systems.map((sys) => (
            <div key={sys.systemId} className="panel-inset rounded-md p-3.5">
              <div className="flex items-baseline justify-between gap-2">
                <h4 className="font-editorial text-base font-bold text-[#f3ebd8]">
                  {sys.name}
                </h4>
                <span className="font-mono text-xs text-[#8ea2b8]">
                  Discovered {sys.discoveredDate || "Start"}
                </span>
              </div>
              <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-[#b7c7d8]">
                <div>Stars: {sys.starsCount}</div>
                <div>Jump Points: {sys.knownJumpPointsCount}</div>
                <div>
                  Geo Survey: {sys.surveyedBodiesCount} / {sys.totalKnownBodiesCount}
                </div>
                <div>Grav Complete: {sys.gravSurveyDone ? "Yes" : "In Progress"}</div>
              </dl>
            </div>
          ))}
        </div>
      </section>

      <section className="panel-console rounded-lg p-5">
        <h3 className="mb-3 text-xs font-semibold uppercase tracking-[0.14em] text-[#c89d54]">
          Colonies &amp; Installations ({colonies.length})
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#233347] text-[11px] uppercase tracking-wider text-[#8ea2b8]">
                <th className="py-2 pr-4">Colony</th>
                <th className="py-2 pr-4">System</th>
                <th className="py-2 pr-4 text-right">Population</th>
                <th className="py-2 pr-4 text-right">Fuel (L)</th>
                <th className="py-2 pr-4 text-right">MSP</th>
                <th className="py-2">Installations</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1a2737]">
              {colonies.map((col) => {
                const instList = Object.entries(col.installations);
                return (
                  <tr key={col.populationId} className="text-[#e7dec8]">
                    <td className="py-2.5 pr-4 font-medium">
                      {col.name}
                      {col.isCapital ? (
                        <span className="ml-2 rounded bg-[#c89d54]/20 px-1.5 py-0.5 text-[10px] uppercase text-[#c89d54]">
                          Capital
                        </span>
                      ) : null}
                    </td>
                    <td className="py-2.5 pr-4 text-[#9fb3c8]">{col.systemName}</td>
                    <td className="py-2.5 pr-4 text-right font-mono">
                      {col.populationMillions.toFixed(3)}M
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono">
                      {Math.round(col.fuelStockpile).toLocaleString("en-US")}
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono">
                      {Math.round(col.maintenanceStockpile).toLocaleString("en-US")}
                    </td>
                    <td className="py-2.5">
                      {instList.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {instList.map(([name, amount]) => (
                            <span
                              key={name}
                              className="rounded bg-[#182434] px-2 py-0.5 text-[11px] text-[#b7c7d8]"
                            >
                              {name}: {Math.round(amount)}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-[#6f859c]">None</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel-console rounded-lg p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#c89d54]">
              Surveyed Mineral Deposits ({filteredMineralBodies.length} of{" "}
              {surveyedMineralBodies.length} bodies)
            </h3>
            <p className="mt-0.5 text-xs text-[#8ea2b8]">
              Strictly filtered to completed geological surveys (FCT_SystemBodySurveys)
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              type="search"
              placeholder="Filter body or system..."
              value={bodyQuery}
              onChange={(e) => setBodyQuery(e.target.value)}
              className="rounded border border-[#2b3e54] bg-[#0d141e] px-2.5 py-1 text-xs text-[#f3ebd8] placeholder:text-[#6f859c]"
            />
            <select
              value={mineralFilter}
              onChange={(e) => setMineralFilter(e.target.value)}
              className="rounded border border-[#2b3e54] bg-[#0d141e] px-2.5 py-1 text-xs text-[#f3ebd8]"
            >
              <option value="all">All Minerals</option>
              {MINERAL_NAMES.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="max-h-96 overflow-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="sticky top-0 bg-[#111a26]">
              <tr className="border-b border-[#233347] text-[11px] uppercase tracking-wider text-[#8ea2b8]">
                <th className="py-2 pr-4">Body</th>
                <th className="py-2 pr-4">System</th>
                <th className="py-2 pr-4 text-right">Gravity</th>
                <th className="py-2">Verified Deposits</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1a2737]">
              {filteredMineralBodies.slice(0, 100).map((body) => (
                <tr key={body.systemBodyId} className="text-[#e7dec8]">
                  <td className="py-2 pr-4 font-medium">{body.name}</td>
                  <td className="py-2 pr-4 text-[#9fb3c8]">{body.systemName}</td>
                  <td className="py-2 pr-4 text-right font-mono">
                    {body.gravity.toFixed(2)}g
                  </td>
                  <td className="py-2">
                    <div className="flex flex-wrap gap-1.5">
                      {body.minerals.map((dep) => (
                        <span
                          key={dep.materialId}
                          className="rounded bg-[#182434] px-2 py-0.5 font-mono text-[11px] text-[#d5cbb4]"
                        >
                          {dep.name} {Math.round(dep.amount).toLocaleString("en-US")} (
                          {dep.accessibility.toFixed(1)})
                        </span>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
