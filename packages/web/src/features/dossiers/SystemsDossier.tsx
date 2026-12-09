import { MINERAL_NAMES, type CampaignOverview } from "@aurora4x/shared";
import type { ColumnDef } from "@tanstack/react-table";
import { useMemo, useState } from "react";
import { DataTable } from "../../components/DataTable.js";

export interface SystemsDossierProps {
  overview: CampaignOverview;
}

interface MineralMatrixRow {
  systemBodyId: number;
  bodyName: string;
  systemName: string;
  gravity: number;
  mineralLabel: string;
  amount: number;
  accessibility: number;
  score: number;
  depositCount: number;
}

export function SystemsDossier({ overview }: SystemsDossierProps) {
  const { systems, colonies, surveyedMineralBodies } = overview.snapshot;
  const [mineralFilter, setMineralFilter] = useState<string>("all");

  const matrixRows = useMemo<MineralMatrixRow[]>(() => {
    const rows: MineralMatrixRow[] = [];

    for (const body of surveyedMineralBodies) {
      if (mineralFilter === "all") {
        let totalAmount = 0;
        let weightedScore = 0;
        let maxAcc = 0;
        for (const dep of body.minerals) {
          totalAmount += dep.amount;
          weightedScore += dep.amount * dep.accessibility;
          if (dep.accessibility > maxAcc) {
            maxAcc = dep.accessibility;
          }
        }
        rows.push({
          systemBodyId: body.systemBodyId,
          bodyName: body.name,
          systemName: body.systemName,
          gravity: body.gravity,
          mineralLabel: body.minerals.map((m) => m.name).join(", "),
          amount: Math.round(totalAmount),
          accessibility: Number(maxAcc.toFixed(2)),
          score: Math.round(weightedScore),
          depositCount: body.minerals.length,
        });
      } else {
        const dep = body.minerals.find((m) => m.name === mineralFilter);
        if (dep) {
          rows.push({
            systemBodyId: body.systemBodyId,
            bodyName: body.name,
            systemName: body.systemName,
            gravity: body.gravity,
            mineralLabel: dep.name,
            amount: Math.round(dep.amount),
            accessibility: Number(dep.accessibility.toFixed(2)),
            score: Math.round(dep.amount * dep.accessibility),
            depositCount: 1,
          });
        }
      }
    }

    return rows;
  }, [surveyedMineralBodies, mineralFilter]);

  const matrixColumns = useMemo<ColumnDef<MineralMatrixRow, unknown>[]>(
    () => [
      {
        accessorKey: "bodyName",
        header: "Body",
        cell: (info) => (
          <span className="font-medium text-[#f3ebd8]">{String(info.getValue())}</span>
        ),
      },
      {
        accessorKey: "systemName",
        header: "System",
        cell: (info) => <span className="text-[#9fb3c8]">{String(info.getValue())}</span>,
      },
      {
        accessorKey: "gravity",
        header: "Gravity",
        cell: (info) => (
          <span className="font-mono">{Number(info.getValue()).toFixed(2)}g</span>
        ),
      },
      {
        accessorKey: "amount",
        header: mineralFilter === "all" ? "Total Tonnage" : `${mineralFilter} (t)`,
        cell: (info) => (
          <span className="font-mono">
            {Number(info.getValue()).toLocaleString("en-US")}
          </span>
        ),
      },
      {
        accessorKey: "accessibility",
        header: mineralFilter === "all" ? "Peak Acc." : "Accessibility",
        cell: (info) => (
          <span className="font-mono">{Number(info.getValue()).toFixed(2)}</span>
        ),
      },
      {
        accessorKey: "score",
        header: "Amt × Acc",
        cell: (info) => (
          <span className="font-mono font-medium text-[#c89d54]">
            {Number(info.getValue()).toLocaleString("en-US")}
          </span>
        ),
      },
      {
        accessorKey: "mineralLabel",
        header: "Verified Deposits",
        enableSorting: false,
        cell: (info) => (
          <span className="text-[11px] text-[#b7c7d8]">{String(info.getValue())}</span>
        ),
      },
    ],
    [mineralFilter],
  );

  return (
    <div className="space-y-6">
      <section className="panel-console rounded-lg p-5">
        <h3 className="mb-3 text-xs font-semibold uppercase tracking-[0.14em] text-[#c89d54]">
          Charted Star Systems ({systems.length})
        </h3>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {systems.map((sys) => {
            const gravLabel = sys.gravSurveyDone
              ? "Complete"
              : sys.gravSurveyedLocationsCount > 0
                ? `${sys.gravSurveyedLocationsCount} locations`
                : "Not Started";
            return (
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
                  <div>Charted Jump Points: {sys.knownJumpPointsCount}</div>
                  <div>
                    Geo Survey: {sys.surveyedBodiesCount} / {sys.totalKnownBodiesCount}
                  </div>
                  <div>Grav Survey: {gravLabel}</div>
                </dl>
              </div>
            );
          })}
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
              Surveyed Mineral Deposits Matrix ({matrixRows.length} bodies)
            </h3>
            <p className="mt-0.5 text-xs text-[#8ea2b8]">
              Strictly filtered to completed geological surveys — click column headers to sort by Amt × Acc
            </p>
          </div>
          <select
            value={mineralFilter}
            onChange={(e) => setMineralFilter(e.target.value)}
            className="rounded border border-[#2b3e54] bg-[#0d141e] px-2.5 py-1 text-xs text-[#f3ebd8]"
          >
            <option value="all">All Minerals (Aggregated)</option>
            {MINERAL_NAMES.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>

        <DataTable
          data={matrixRows}
          columns={matrixColumns}
          initialSorting={[{ id: "score", desc: true }]}
          searchPlaceholder="Filter body, system, or mineral..."
          emptyMessage="No geo-surveyed bodies match this mineral filter."
        />
      </section>
    </div>
  );
}
