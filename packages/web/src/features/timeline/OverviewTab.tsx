import {
  MINERAL_NAMES,
  type CampaignOverview,
  type MilestoneCategory,
} from "@aurora4x/shared";
import * as echarts from "echarts";
import { Compass, Coins, FlaskConical, Globe2, Rocket, Users } from "lucide-react";
import { useMemo, useState } from "react";
import { EChartPanel } from "../../components/EChartPanel.js";
import { KpiCard } from "../../components/KpiCard.js";

export interface OverviewTabProps {
  overview: CampaignOverview;
}

const CATEGORY_LABELS: Readonly<Record<MilestoneCategory, string>> = {
  ship_commissioning: "Commissioning",
  research: "Research",
  exploration: "Exploration",
  discovery: "Discovery",
  colony: "Colonies",
  combat: "Combat",
  first_contact: "First Contact",
  diplomacy: "Diplomacy",
  commander: "Commanders",
  economy: "Economy",
  other: "Other",
};

export function OverviewTab({ overview }: OverviewTabProps) {
  const { snapshot, wealthHistory, milestones } = overview;
  const { totals } = snapshot;
  const [selectedCategory, setSelectedCategory] = useState<string>("all");

  const wealthOption = useMemo<echarts.EChartsOption>(() => {
    const dates = wealthHistory.map((p) => p.gameDateIso.slice(0, 10));
    const values = wealthHistory.map((p) => Math.round(p.wealthAmount));
    return {
      backgroundColor: "transparent",
      tooltip: {
        trigger: "axis",
        backgroundColor: "#0f1722",
        borderColor: "#233347",
        textStyle: { color: "#e7dec8", fontSize: 12 },
      },
      grid: { left: 56, right: 20, top: 18, bottom: 54 },
      dataZoom: [
        { type: "inside", start: 0, end: 100 },
        {
          type: "slider",
          height: 18,
          bottom: 6,
          borderColor: "#233347",
          backgroundColor: "#0d141e",
          fillerColor: "rgba(200, 157, 84, 0.2)",
          handleStyle: { color: "#c89d54" },
          textStyle: { color: "#8ea2b8", fontSize: 10 },
        },
      ],
      xAxis: {
        type: "category",
        data: dates,
        axisLine: { lineStyle: { color: "#2b3e54" } },
        axisLabel: { color: "#8ea2b8", fontSize: 11 },
      },
      yAxis: {
        type: "value",
        splitLine: { lineStyle: { color: "#1a2737" } },
        axisLabel: { color: "#8ea2b8", fontSize: 11 },
      },
      series: [
        {
          name: "Wealth",
          type: "line",
          smooth: true,
          symbol: "circle",
          symbolSize: 6,
          lineStyle: { color: "#c89d54", width: 2.5 },
          itemStyle: { color: "#c89d54" },
          areaStyle: {
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: "rgba(200, 157, 84, 0.28)" },
              { offset: 1, color: "rgba(200, 157, 84, 0.02)" },
            ]),
          },
          data: values,
        },
      ],
    };
  }, [wealthHistory]);

  const mineralOption = useMemo<echarts.EChartsOption>(() => {
    const ordered = [...MINERAL_NAMES].reverse();
    const values = ordered.map((name) => Math.round(totals.totalMinerals[name]));
    return {
      backgroundColor: "transparent",
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "shadow" },
        backgroundColor: "#0f1722",
        borderColor: "#233347",
        textStyle: { color: "#e7dec8", fontSize: 12 },
      },
      grid: { left: 90, right: 24, top: 12, bottom: 24 },
      xAxis: {
        type: "value",
        splitLine: { lineStyle: { color: "#1a2737" } },
        axisLabel: { color: "#8ea2b8", fontSize: 11 },
      },
      yAxis: {
        type: "category",
        data: ordered,
        axisLine: { lineStyle: { color: "#2b3e54" } },
        axisLabel: { color: "#d5cbb4", fontSize: 11 },
      },
      series: [
        {
          name: "Stockpile (t)",
          type: "bar",
          barWidth: 14,
          itemStyle: { color: "#5b89b4", borderRadius: [0, 3, 3, 0] },
          data: values,
        },
      ],
    };
  }, [totals.totalMinerals]);

  const categories = useMemo(() => {
    const counts = new Map<MilestoneCategory, number>();
    for (const m of milestones) {
      counts.set(m.category, (counts.get(m.category) ?? 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [milestones]);

  const filteredMilestones = useMemo(() => {
    const list =
      selectedCategory === "all"
        ? milestones
        : milestones.filter((m) => m.category === selectedCategory);
    return list.slice(0, 40);
  }, [milestones, selectedCategory]);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <KpiCard
          label="Population"
          value={`${totals.totalPopulationMillions.toFixed(2)}M`}
          sublabel={`${totals.colonyCount} active colonies`}
          icon={<Users className="h-4 w-4" />}
        />
        <KpiCard
          label="Treasury"
          value={Math.round(totals.wealthPoints).toLocaleString("en-US")}
          sublabel={`${Math.round(snapshot.anchor.annualWealth).toLocaleString("en-US")} / yr`}
          icon={<Coins className="h-4 w-4" />}
        />
        <KpiCard
          label="Active Fleet"
          value={`${totals.totalFleetTonnage.toLocaleString("en-US")} t`}
          sublabel={`${totals.activeShipCount} ships (${totals.navalShipCount} naval / ${totals.commercialShipCount} comm)`}
          icon={<Rocket className="h-4 w-4" />}
        />
        <KpiCard
          label="Surveyed Space"
          value={`${totals.surveyedBodyCount}`}
          sublabel={`${totals.knownSystemCount} systems · ${totals.surveyedMineralBodyCount} mineral bodies`}
          icon={<Compass className="h-4 w-4" />}
        />
        <KpiCard
          label="Research"
          value={`${totals.researchedTechCount} techs`}
          sublabel={`${totals.activeResearchProjectsCount} active projects`}
          icon={<FlaskConical className="h-4 w-4" />}
        />
        <KpiCard
          label="Known Contacts"
          value={`${totals.knownAlienRaceCount}`}
          sublabel="Fog-of-War verified intel"
          icon={<Globe2 className="h-4 w-4" />}
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <EChartPanel
          title="Treasury & Wealth Trajectory"
          subtitle={
            wealthHistory.length > 0
              ? `${wealthHistory.length} historical points`
              : "No wealth history rows recorded yet"
          }
          option={wealthOption}
        />
        <EChartPanel
          title="Empire Mineral Stockpiles"
          subtitle="Aggregated across all colonies"
          option={mineralOption}
        />
      </div>

      <section className="panel-console rounded-lg p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#c89d54]">
              Milestone Chronicle Timeline
            </h3>
            <p className="mt-1 text-xs text-[#8ea2b8]">
              High-signal events extracted from player-scoped logs &amp; snapshot diffs
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedCategory("all")}
              className={`rounded border px-2.5 py-1 text-xs transition ${
                selectedCategory === "all"
                  ? "border-[#c89d54] bg-[#c89d54]/15 text-[#f3ebd8]"
                  : "border-[#233347] bg-[#0d141e] text-[#8ea2b8] hover:text-[#e7dec8]"
              }`}
            >
              All ({milestones.length})
            </button>
            {categories.map(([cat, count]) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`rounded border px-2.5 py-1 text-xs transition ${
                  selectedCategory === cat
                    ? "border-[#c89d54] bg-[#c89d54]/15 text-[#f3ebd8]"
                    : "border-[#233347] bg-[#0d141e] text-[#8ea2b8] hover:text-[#e7dec8]"
                }`}
              >
                {CATEGORY_LABELS[cat]} ({count})
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2.5">
          {filteredMilestones.map((m) => (
            <div
              key={m.eventKey}
              className="panel-inset flex flex-col justify-between gap-2 rounded-md px-3.5 py-2.5 sm:flex-row sm:items-center"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-mono text-[#c89d54]">
                    {m.gameDateIso.slice(0, 10)}
                  </span>
                  <span className="rounded bg-[#1a2737] px-2 py-0.5 text-[11px] uppercase tracking-wider text-[#b7c7d8]">
                    {CATEGORY_LABELS[m.category]}
                  </span>
                  {m.systemName ? (
                    <span className="text-[#8ea2b8]">{m.systemName}</span>
                  ) : null}
                </div>
                <p className="text-sm text-[#e7dec8]">{m.messageText}</p>
              </div>
              <div className="shrink-0 font-mono text-xs text-[#8ea2b8]">
                SIG {m.signalScore}
              </div>
            </div>
          ))}
          {filteredMilestones.length === 0 ? (
            <p className="text-sm text-[#8ea2b8]">No milestones match this filter.</p>
          ) : null}
        </div>
      </section>
    </div>
  );
}
