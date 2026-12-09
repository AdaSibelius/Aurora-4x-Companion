import {
  MINERAL_NAMES,
  type CampaignOverview,
  type MineralEconomyRow,
  type MineralName,
} from "@aurora4x/shared";
import type { ColumnDef } from "@tanstack/react-table";
import * as echarts from "echarts";
import { AlertTriangle, CheckCircle2, Factory, Ship } from "lucide-react";
import { useMemo, useState } from "react";
import { DataTable } from "../../components/DataTable.js";
import { EChartPanel } from "../../components/EChartPanel.js";

export interface EconomyProductionTabProps {
  overview: CampaignOverview;
}

export function EconomyProductionTab({ overview }: EconomyProductionTabProps) {
  const {
    mineralEconomy,
    surveyedMineralBodies,
    productionPipeline,
    researchProjects,
    researchSummary,
    civilianEconomy,
  } = overview.snapshot;

  const [scatterMineral, setScatterMineral] = useState<MineralName>("Gallicite");

  const runwayColumns = useMemo<ColumnDef<MineralEconomyRow, unknown>[]>(
    () => [
      {
        accessorKey: "name",
        header: "Mineral",
        cell: (info) => (
          <span className="font-medium text-[#f3ebd8]">{String(info.getValue())}</span>
        ),
      },
      {
        accessorKey: "currentStockpile",
        header: "Stockpile (t)",
        cell: (info) => (
          <span className="font-mono">
            {Math.round(Number(info.getValue())).toLocaleString("en-US")}
          </span>
        ),
      },
      {
        accessorKey: "surveyedReserves",
        header: "Surveyed Reserves",
        cell: (info) => {
          const row = info.row.original;
          return (
            <span className="font-mono text-[#b7c7d8]">
              {Math.round(row.surveyedReserves).toLocaleString("en-US")}{" "}
              <span className="text-[#6f859c]">({row.surveyedBodiesCount})</span>
            </span>
          );
        },
      },
      {
        accessorKey: "annualIncome",
        header: "Income / yr",
        cell: (info) => (
          <span className="font-mono text-[#7bc496]">
            +{Math.round(Number(info.getValue())).toLocaleString("en-US")}
          </span>
        ),
      },
      {
        accessorKey: "annualBurn",
        header: "Burn / yr",
        cell: (info) => (
          <span className="font-mono text-[#e08b8b]">
            -{Math.round(Number(info.getValue())).toLocaleString("en-US")}
          </span>
        ),
      },
      {
        accessorKey: "netAnnualFlow",
        header: "Net / yr",
        cell: (info) => {
          const val = Number(info.getValue());
          return (
            <span
              className={`font-mono font-medium ${
                val >= 0 ? "text-[#7bc496]" : "text-[#e08b8b]"
              }`}
            >
              {val >= 0 ? "+" : ""}
              {Math.round(val).toLocaleString("en-US")}
            </span>
          );
        },
      },
      {
        accessorKey: "runwayYears",
        header: "Runway",
        sortingFn: (a, b) => {
          const av = a.original.runwayYears ?? Number.POSITIVE_INFINITY;
          const bv = b.original.runwayYears ?? Number.POSITIVE_INFINITY;
          return av - bv;
        },
        cell: (info) => {
          const yrs = info.row.original.runwayYears;
          if (yrs === null) {
            return (
              <span className="rounded bg-[#172b20] px-2 py-0.5 font-mono text-[11px] text-[#7bc496]">
                Surplus
              </span>
            );
          }
          const critical = yrs < 5;
          return (
            <span
              className={`rounded px-2 py-0.5 font-mono text-[11px] ${
                critical
                  ? "bg-[#3a1a1d] text-[#f09e9e]"
                  : "bg-[#342a18] text-[#e2b86b]"
              }`}
            >
              {yrs.toFixed(1)} yr
            </span>
          );
        },
      },
    ],
    [],
  );

  const flowChartOption = useMemo<echarts.EChartsOption>(() => {
    const names = mineralEconomy.map((m) => m.name);
    const incomes = mineralEconomy.map((m) => Math.round(m.annualIncome));
    const burns = mineralEconomy.map((m) => -Math.round(m.annualBurn));

    return {
      backgroundColor: "transparent",
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "shadow" },
        backgroundColor: "#0f1722",
        borderColor: "#233347",
        textStyle: { color: "#e7dec8", fontSize: 12 },
      },
      legend: {
        top: 0,
        textStyle: { color: "#9fb3c8", fontSize: 11 },
      },
      grid: { left: 60, right: 20, top: 32, bottom: 48 },
      xAxis: {
        type: "category",
        data: names,
        axisLine: { lineStyle: { color: "#2b3e54" } },
        axisLabel: { color: "#d5cbb4", fontSize: 10, rotate: 30 },
      },
      yAxis: {
        type: "value",
        splitLine: { lineStyle: { color: "#1a2737" } },
        axisLabel: { color: "#8ea2b8", fontSize: 11 },
      },
      series: [
        {
          name: "Mining / Income (12m)",
          type: "bar",
          stack: "flow",
          itemStyle: { color: "#589f76", borderRadius: [3, 3, 0, 0] },
          data: incomes,
        },
        {
          name: "Consumption / Burn (12m)",
          type: "bar",
          stack: "flow",
          itemStyle: { color: "#c96262", borderRadius: [0, 0, 3, 3] },
          data: burns,
        },
      ],
    };
  }, [mineralEconomy]);

  const scatterOption = useMemo<echarts.EChartsOption>(() => {
    const points: Array<{
      value: [number, number];
      bodyName: string;
      systemName: string;
      score: number;
    }> = [];

    for (const body of surveyedMineralBodies) {
      const dep = body.minerals.find((m) => m.name === scatterMineral);
      if (dep && dep.amount > 0) {
        points.push({
          value: [Math.round(dep.amount), Number(dep.accessibility.toFixed(2))],
          bodyName: body.name,
          systemName: body.systemName,
          score: Math.round(dep.amount * dep.accessibility),
        });
      }
    }

    return {
      backgroundColor: "transparent",
      tooltip: {
        trigger: "item",
        backgroundColor: "#0f1722",
        borderColor: "#233347",
        textStyle: { color: "#e7dec8", fontSize: 12 },
        formatter: (params: unknown) => {
          const item = (
            params as {
              data?: {
                bodyName: string;
                systemName: string;
                value: [number, number];
                score: number;
              };
            }
          ).data;
          if (!item) {
            return "";
          }
          return [
            `<strong>${item.bodyName}</strong> (${item.systemName})`,
            `${scatterMineral}: ${item.value[0].toLocaleString("en-US")} t`,
            `Accessibility: ${item.value[1].toFixed(2)}`,
            `Score (Amt × Acc): ${item.score.toLocaleString("en-US")}`,
          ].join("<br/>");
        },
      },
      grid: { left: 52, right: 24, top: 20, bottom: 42 },
      xAxis: {
        type: "log",
        name: "Deposit Size (t)",
        nameLocation: "middle",
        nameGap: 26,
        nameTextStyle: { color: "#8ea2b8", fontSize: 11 },
        splitLine: { lineStyle: { color: "#1a2737" } },
        axisLabel: { color: "#8ea2b8", fontSize: 10 },
      },
      yAxis: {
        type: "value",
        name: "Access.",
        min: 0,
        max: 1.05,
        nameTextStyle: { color: "#8ea2b8", fontSize: 11 },
        splitLine: { lineStyle: { color: "#1a2737" } },
        axisLabel: { color: "#8ea2b8", fontSize: 10 },
      },
      series: [
        {
          name: scatterMineral,
          type: "scatter",
          symbolSize: 11,
          itemStyle: { color: "#c89d54", opacity: 0.88 },
          data: points,
        },
      ],
    };
  }, [surveyedMineralBodies, scatterMineral]);

  return (
    <div className="space-y-6">
      <section className="panel-console rounded-lg p-5">
        <div className="mb-3">
          <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#c89d54]">
            Mineral Economy &amp; Depletion Runway (Trailing 12 Months)
          </h3>
          <p className="mt-0.5 text-xs text-[#8ea2b8]">
            Stockpiles + geo-surveyed reserves vs. annual mining &amp; industrial burn
          </p>
        </div>
        <DataTable
          data={mineralEconomy}
          columns={runwayColumns}
          initialSorting={[{ id: "runwayYears", desc: false }]}
          emptyMessage="No mineral ledger data synced yet."
        />
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <EChartPanel
          title="Mineral Income vs. Burn (12m)"
          subtitle="Mining vs. Construction, Shipbuilding & Refining"
          option={flowChartOption}
        />

        <div className="space-y-2">
          <div className="flex items-center justify-end gap-2">
            <label className="text-xs text-[#8ea2b8]">
              Isolate Mineral:
              <select
                value={scatterMineral}
                onChange={(e) => setScatterMineral(e.target.value as MineralName)}
                className="ml-2 rounded border border-[#2b3e54] bg-[#0d141e] px-2.5 py-1 text-xs text-[#f3ebd8]"
              >
                {MINERAL_NAMES.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <EChartPanel
            title={`Accessibility vs. Deposit Size — ${scatterMineral}`}
            subtitle="Strictly geo-surveyed bodies (log scale)"
            option={scatterOption}
          />
        </div>
      </div>

      <section className="panel-console space-y-5 rounded-lg p-5">
        <div className="flex items-center gap-2">
          <Factory className="h-4 w-4 text-[#c89d54]" />
          <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#c89d54]">
            Production, Shipyard &amp; Research Pipeline
          </h3>
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <div className="space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-[#b7c7d8]">
              Colony Construction Queues ({productionPipeline.industrialProjects.length})
            </h4>
            {productionPipeline.industrialProjects.length === 0 ? (
              <p className="text-xs text-[#8ea2b8]">No active industrial projects.</p>
            ) : (
              <div className="space-y-2.5">
                {productionPipeline.industrialProjects.map((proj) => {
                  const pctUnit = Math.min(100, Math.round(proj.partialCompletion * 100));
                  return (
                    <div key={proj.projectId} className="panel-inset rounded p-3 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-[#f3ebd8]">
                          {proj.description}
                          <span className="ml-2 text-[#8ea2b8]">({proj.colonyName})</span>
                        </span>
                        <span className="font-mono text-[#c89d54]">
                          {proj.percentage}% cap · {proj.amountRemaining.toFixed(1)} rem
                        </span>
                      </div>
                      <div className="mt-2 h-1.5 w-full overflow-hidden rounded bg-[#1b293b]">
                        <div
                          className="h-full bg-[#5b89b4]"
                          style={{ width: `${pctUnit}%` }}
                        />
                      </div>
                      <div className="mt-1 flex justify-between text-[11px] text-[#8ea2b8]">
                        <span>Next unit: {pctUnit}%</span>
                        <span>{proj.prodPerUnit} BP / unit</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-[#b7c7d8]">
              Shipyards &amp; Hull Tasks ({productionPipeline.shipyards.length} yards ·{" "}
              {productionPipeline.shipyardTasks.length} tasks)
            </h4>
            <div className="space-y-2.5">
              {productionPipeline.shipyards.map((sy) => {
                const modPct =
                  sy.requiredBp > 0
                    ? Math.min(100, Math.round((sy.completedBp / sy.requiredBp) * 100))
                    : 0;
                return (
                  <div key={sy.shipyardId} className="panel-inset rounded p-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-[#f3ebd8]">
                        {sy.name}{" "}
                        <span className="rounded bg-[#1a2737] px-1.5 py-0.5 text-[10px] uppercase text-[#9fb3c8]">
                          {sy.syType}
                        </span>
                      </span>
                      <span className="font-mono text-[#c89d54]">
                        {sy.slipways} slip · {Math.round(sy.capacity).toLocaleString("en-US")}t
                      </span>
                    </div>
                    <div className="mt-1 text-[11px] text-[#9fb3c8]">
                      Tooled: {sy.buildClassName ?? "None"}
                      {sy.taskType > 0 ? ` · Upgrade active (${Math.round(sy.completedBp)} BP)` : ""}
                    </div>
                    {sy.requiredBp > 0 ? (
                      <div className="mt-2 h-1.5 w-full overflow-hidden rounded bg-[#1b293b]">
                        <div
                          className="h-full bg-[#c89d54]"
                          style={{ width: `${modPct}%` }}
                        />
                      </div>
                    ) : null}
                  </div>
                );
              })}

              {productionPipeline.shipyardTasks.map((task) => {
                const pct =
                  task.totalBp > 0
                    ? Math.min(100, Math.round((task.completedBp / task.totalBp) * 100))
                    : 0;
                return (
                  <div key={task.taskId} className="panel-inset rounded p-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-[#f3ebd8]">
                        {task.unitName} ({task.className})
                      </span>
                      <span className="font-mono text-[#7bc496]">{pct}%</span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded bg-[#1b293b]">
                      <div className="h-full bg-[#589f76]" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="space-y-3 border-t border-[#1d2b3c] pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-[#b7c7d8]">
              Research Pipeline ({researchSummary.activeLabs} / {researchSummary.totalLabs} Labs Active)
            </h4>
            {researchSummary.idleLabs > 0 ? (
              <span className="inline-flex items-center gap-1 rounded bg-[#3a1a1d] px-2.5 py-1 text-xs text-[#f09e9e]">
                <AlertTriangle className="h-3.5 w-3.5" />
                {researchSummary.idleLabs} Idle Research Labs
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded bg-[#172b20] px-2.5 py-1 text-xs text-[#7bc496]">
                <CheckCircle2 className="h-3.5 w-3.5" />
                All Labs Assigned
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {researchProjects.map((rp) => {
              const bonusPct =
                rp.scientistResearchBonus !== null
                  ? `+${Math.round((rp.scientistResearchBonus - 1) * 100)}%`
                  : null;
              return (
                <div key={rp.projectId} className="panel-inset rounded p-3 text-xs">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-medium text-[#f3ebd8]">{rp.techName}</span>
                    <span className="font-mono text-[#c89d54]">
                      {rp.facilities} labs · {Math.round(rp.pointsRequired).toLocaleString("en-US")} RP
                    </span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-[#9fb3c8]">
                    <span>{rp.scientistName}</span>
                    {bonusPct ? <span className="font-mono text-[#d5cbb4]">{bonusPct}</span> : null}
                    {rp.specialtyMatch ? (
                      <span className="rounded bg-[#172b20] px-1.5 py-0.5 text-[10px] text-[#7bc496]">
                        Specialty Match ({rp.techFieldName})
                      </span>
                    ) : (
                      <span className="rounded bg-[#1a2737] px-1.5 py-0.5 text-[10px] text-[#8ea2b8]">
                        {rp.techFieldName}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {researchSummary.queuedProjects.length > 0 ? (
            <div className="text-xs text-[#9fb3c8]">
              Queued Follow-Ups:{" "}
              {researchSummary.queuedProjects.map((q) => q.techName).join(" → ")}
            </div>
          ) : null}
        </div>
      </section>

      <section className="panel-console space-y-4 rounded-lg p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Ship className="h-4 w-4 text-[#c89d54]" />
            <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#c89d54]">
              Civilian Shipping &amp; Infrastructure Economy
            </h3>
          </div>
          <div className="flex flex-wrap gap-3 font-mono text-xs text-[#b7c7d8]">
            <span>Hulls: {civilianEconomy.totalCivilianShips}</span>
            <span>
              Tonnage: {civilianEconomy.totalCivilianTonnage.toLocaleString("en-US")}t
            </span>
            <span>12m Trips: {civilianEconomy.recentTripsCount}</span>
            <span>
              Revenue: {Math.round(civilianEconomy.recentRevenue).toLocaleString("en-US")} WP
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <div>
            <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#b7c7d8]">
              Shipping Lines ({civilianEconomy.shippingLines.length})
            </h4>
            {civilianEconomy.shippingLines.length === 0 ? (
              <p className="text-xs text-[#8ea2b8]">No civilian shipping lines formed yet.</p>
            ) : (
              <div className="space-y-2">
                {civilianEconomy.shippingLines.map((line) => (
                  <div key={line.shippingLineId} className="panel-inset rounded p-3 text-xs">
                    <div className="flex items-baseline justify-between">
                      <span className="font-medium text-[#f3ebd8]">{line.lineName}</span>
                      <span className="font-mono text-[#c89d54]">
                        {Math.round(line.wealthBalance).toLocaleString("en-US")} WP
                      </span>
                    </div>
                    <div className="mt-1 text-[11px] text-[#8ea2b8]">
                      Ships: {line.activeShipsCount} ({line.totalTonnage.toLocaleString("en-US")}t)
                      · Max Assets: {Math.round(line.maxAssets).toLocaleString("en-US")} WP
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#b7c7d8]">
              Active Infrastructure &amp; Installation Contracts (
              {civilianEconomy.installationContracts.length})
            </h4>
            {civilianEconomy.installationContracts.length === 0 ? (
              <p className="text-xs text-[#8ea2b8]">No active supply/demand contracts.</p>
            ) : (
              <div className="space-y-2">
                {civilianEconomy.installationContracts.map((c, idx) => (
                  <div
                    key={`${c.populationId}-${c.installationName}-${idx}`}
                    className="panel-inset flex items-center justify-between rounded px-3 py-2 text-xs"
                  >
                    <div>
                      <span className="font-medium text-[#f3ebd8]">{c.colonyName}</span>
                      <span className="ml-2 text-[#9fb3c8]">{c.installationName}</span>
                    </div>
                    <div className="flex items-center gap-2 font-mono">
                      <span>{Math.round(c.amount).toLocaleString("en-US")}</span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] uppercase ${
                          c.isExport
                            ? "bg-[#172b20] text-[#7bc496]"
                            : "bg-[#1b293b] text-[#9ec5eb]"
                        }`}
                      >
                        {c.isExport ? "Supply" : "Demand"}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
