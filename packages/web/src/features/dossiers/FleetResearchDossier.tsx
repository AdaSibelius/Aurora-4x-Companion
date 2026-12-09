import type { CampaignOverview } from "@aurora4x/shared";
import * as echarts from "echarts";
import { useMemo } from "react";
import { EChartPanel } from "../../components/EChartPanel.js";

export interface FleetResearchDossierProps {
  overview: CampaignOverview;
}

export function FleetResearchDossier({ overview }: FleetResearchDossierProps) {
  const { ships, researchProjects, knownAlienRaces, totals } = overview.snapshot;

  const tonnageOption = useMemo<echarts.EChartsOption>(() => {
    let navalTons = 0;
    let commercialTons = 0;
    for (const s of ships) {
      if (s.isCommercial) {
        commercialTons += s.tonnage;
      } else {
        navalTons += s.tonnage;
      }
    }

    return {
      backgroundColor: "transparent",
      tooltip: {
        trigger: "item",
        backgroundColor: "#0f1722",
        borderColor: "#233347",
        textStyle: { color: "#e7dec8", fontSize: 12 },
      },
      legend: {
        bottom: 0,
        textStyle: { color: "#9fb3c8", fontSize: 11 },
      },
      series: [
        {
          name: "Fleet Tonnage",
          type: "pie",
          radius: ["45%", "72%"],
          center: ["50%", "44%"],
          label: { color: "#e7dec8", fontSize: 12, formatter: "{b}: {c}t" },
          data: [
            { value: navalTons, name: "Naval", itemStyle: { color: "#c89d54" } },
            { value: commercialTons, name: "Commercial", itemStyle: { color: "#5b89b4" } },
          ],
        },
      ],
    };
  }, [ships]);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <EChartPanel
          title="Fleet Tonnage Split"
          subtitle={`${totals.activeShipCount} active hulls`}
          option={tonnageOption}
          heightClass="h-64"
        />

        <section className="panel-console rounded-lg p-5 lg:col-span-2">
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-[0.14em] text-[#c89d54]">
            Active Research Projects ({researchProjects.length})
          </h3>
          <div className="max-h-64 overflow-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#233347] text-[11px] uppercase tracking-wider text-[#8ea2b8]">
                  <th className="py-2 pr-4">Technology</th>
                  <th className="py-2 pr-4">Scientist</th>
                  <th className="py-2 pr-4">Colony</th>
                  <th className="py-2 pr-4 text-right">Labs</th>
                  <th className="py-2 text-right">Remaining RP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1a2737]">
                {researchProjects.map((rp) => (
                  <tr key={rp.projectId} className="text-[#e7dec8]">
                    <td className="py-2 pr-4 font-medium">
                      {rp.techName}
                      {rp.paused ? (
                        <span className="ml-2 rounded bg-[#3b2f1c] px-1.5 py-0.5 text-[10px] text-[#c89d54]">
                          Paused
                        </span>
                      ) : null}
                    </td>
                    <td className="py-2 pr-4 text-[#b7c7d8]">
                      <span>{rp.scientistName}</span>
                      {rp.scientistResearchBonus !== null ? (
                        <span className="ml-1.5 font-mono text-[11px] text-[#c89d54]">
                          +{Math.round((rp.scientistResearchBonus - 1) * 100)}%
                        </span>
                      ) : null}
                      {rp.specialtyMatch ? (
                        <span className="ml-1.5 rounded bg-[#172b20] px-1.5 py-0.5 text-[10px] text-[#7bc496]">
                          Match
                        </span>
                      ) : null}
                    </td>
                    <td className="py-2 pr-4 text-[#9fb3c8]">{rp.colonyName}</td>
                    <td className="py-2 pr-4 text-right font-mono">{rp.facilities}</td>
                    <td className="py-2 text-right font-mono">
                      {Math.round(rp.pointsRequired).toLocaleString("en-US")}
                    </td>
                  </tr>
                ))}
                {researchProjects.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-4 text-center text-[#8ea2b8]">
                      No active research projects.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <section className="panel-console rounded-lg p-5">
        <h3 className="mb-3 text-xs font-semibold uppercase tracking-[0.14em] text-[#c89d54]">
          Active Ship Registry ({ships.length})
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#233347] text-[11px] uppercase tracking-wider text-[#8ea2b8]">
                <th className="py-2 pr-4">Vessel</th>
                <th className="py-2 pr-4">Class / Role</th>
                <th className="py-2 pr-4">Fleet</th>
                <th className="py-2 pr-4 text-right">Tonnage</th>
                <th className="py-2 pr-4 text-right">Speed</th>
                <th className="py-2 pr-4 text-right">Crew</th>
                <th className="py-2">Commissioned</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1a2737]">
              {ships.map((ship) => (
                <tr key={ship.shipId} className="text-[#e7dec8]">
                  <td className="py-2.5 pr-4 font-medium">{ship.shipName}</td>
                  <td className="py-2.5 pr-4 text-[#b7c7d8]">
                    {ship.className} ({ship.hullAbbr || ship.hullDescription})
                  </td>
                  <td className="py-2.5 pr-4 text-[#9fb3c8]">
                    {ship.fleetName} · {ship.systemName}
                  </td>
                  <td className="py-2.5 pr-4 text-right font-mono">
                    {ship.tonnage.toLocaleString("en-US")} t
                  </td>
                  <td className="py-2.5 pr-4 text-right font-mono">
                    {ship.maxSpeed.toLocaleString("en-US")} km/s
                  </td>
                  <td className="py-2.5 pr-4 text-right font-mono">
                    {ship.currentCrew}/{ship.designCrew}
                  </td>
                  <td className="py-2.5 font-mono text-[#8ea2b8]">
                    {ship.constructedDateIso.slice(0, 10)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel-console rounded-lg p-5">
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-[#c89d54]">
          Foreign Intelligence &amp; Verified Contacts ({knownAlienRaces.length})
        </h3>
        {knownAlienRaces.length === 0 ? (
          <p className="text-xs text-[#8ea2b8]">
            No verified foreign contacts recorded for this race under Fog-of-War rules.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {knownAlienRaces.map((alien) => (
              <div key={alien.alienRaceId} className="panel-inset rounded-md p-3.5 text-xs">
                <div className="flex items-baseline justify-between">
                  <span className="font-editorial text-base font-bold text-[#f3ebd8]">
                    {alien.name}
                  </span>
                  <span className="font-mono text-[#c89d54]">{alien.abbrev}</span>
                </div>
                <div className="mt-1.5 text-[#9fb3c8]">
                  First Detected: {alien.firstDetectedDateIso.slice(0, 10)} · Known Classes:{" "}
                  {alien.knownClassesCount} · Known Ships: {alien.knownShipsCount}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
