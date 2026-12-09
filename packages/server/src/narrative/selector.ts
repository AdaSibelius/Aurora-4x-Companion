import crypto from "node:crypto";
import type { LoreOutlet, LoreProfile, MilestoneCategory, MilestoneEvent } from "@aurora4x/shared";
import { selectOutletForCategory } from "./lore-config.js";

export interface NarrativeCandidate {
  dispatchKey: string;
  primaryEvent: MilestoneEvent;
  relatedEvents: MilestoneEvent[];
  category: MilestoneCategory;
  signalScore: number;
  outlet: LoreOutlet;
}

export interface SelectCandidatesOptions {
  minSignalScore?: number;
  clusterWindowSeconds?: number;
  maxCandidates?: number;
}

const DEFAULT_CLUSTER_WINDOW_SECONDS = 90 * 86_400; // 90 in-game days
const BURST_DISCOVERY_EVENT_TYPES = new Set([43, 141]); // Minerals Located, New Mineral Deposit

function buildClusterKey(events: MilestoneEvent[]): string {
  const first = events[0];
  if (!first) {
    throw new Error("Cannot build cluster key for empty event list.");
  }
  const sortedKeys = events.map((e) => e.eventKey).sort();
  const digest = crypto
    .createHash("sha256")
    .update(sortedKeys.join("|"))
    .digest("hex")
    .slice(0, 20);
  return `dispatch:cluster:${first.gameId}:${first.raceId}:${digest}`;
}

function isBurstDiscovery(event: MilestoneEvent): boolean {
  return event.category === "discovery" && BURST_DISCOVERY_EVENT_TYPES.has(event.eventTypeId);
}

export function selectNarrativeCandidates(
  milestones: MilestoneEvent[],
  coveredEventKeys: Set<string>,
  profile: LoreProfile,
  options: SelectCandidatesOptions = {},
): NarrativeCandidate[] {
  const minSignalScore = options.minSignalScore ?? 60;
  const clusterWindowSeconds = options.clusterWindowSeconds ?? DEFAULT_CLUSTER_WINDOW_SECONDS;

  const eligible = milestones.filter(
    (event) => event.signalScore >= minSignalScore && !coveredEventKeys.has(event.eventKey),
  );

  const standalone: MilestoneEvent[] = [];
  const burstDiscoveries: MilestoneEvent[] = [];

  for (const event of eligible) {
    if (isBurstDiscovery(event)) {
      burstDiscoveries.push(event);
    } else {
      standalone.push(event);
    }
  }

  const candidates: NarrativeCandidate[] = standalone.map((event) => ({
    dispatchKey: `dispatch:event:${event.eventKey}`,
    primaryEvent: event,
    relatedEvents: [],
    category: event.category,
    signalScore: event.signalScore,
    outlet: selectOutletForCategory(profile, event.category),
  }));

  // Group burst mineral discoveries by systemId and cluster within clusterWindowSeconds
  const bySystem = new Map<number, MilestoneEvent[]>();
  for (const event of burstDiscoveries) {
    const sysKey = event.systemId ?? 0;
    const list = bySystem.get(sysKey) ?? [];
    list.push(event);
    bySystem.set(sysKey, list);
  }

  for (const group of bySystem.values()) {
    group.sort((a, b) => a.gameTime - b.gameTime || a.eventKey.localeCompare(b.eventKey));

    let currentCluster: MilestoneEvent[] = [];
    let clusterStartTime = 0;

    const flushCluster = () => {
      if (currentCluster.length === 0) {
        return;
      }
      const ordered = [...currentCluster].sort(
        (a, b) => b.signalScore - a.signalScore || b.gameTime - a.gameTime,
      );
      const primary = ordered[0];
      if (!primary) {
        return;
      }
      const related = ordered.slice(1);
      const clusterScore = Math.min(95, primary.signalScore + Math.min(10, related.length * 2));
      candidates.push({
        dispatchKey: buildClusterKey(ordered),
        primaryEvent: primary,
        relatedEvents: related,
        category: primary.category,
        signalScore: clusterScore,
        outlet: selectOutletForCategory(profile, primary.category),
      });
    };

    for (const event of group) {
      if (currentCluster.length === 0) {
        currentCluster = [event];
        clusterStartTime = event.gameTime;
      } else if (event.gameTime - clusterStartTime <= clusterWindowSeconds) {
        currentCluster.push(event);
      } else {
        flushCluster();
        currentCluster = [event];
        clusterStartTime = event.gameTime;
      }
    }
    flushCluster();
  }

  candidates.sort(
    (a, b) =>
      b.signalScore - a.signalScore ||
      b.primaryEvent.gameTime - a.primaryEvent.gameTime ||
      a.dispatchKey.localeCompare(b.dispatchKey),
  );

  if (options.maxCandidates !== undefined) {
    return candidates.slice(0, Math.max(0, options.maxCandidates));
  }
  return candidates;
}
