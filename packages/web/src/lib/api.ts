import type {
  CampaignOverview,
  NarrateRequest,
  NarrativeRunResult,
  StoredCampaign,
  SyncResult,
} from "@aurora4x/shared";

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const text = await res.text();
  const data = text ? (JSON.parse(text) as unknown) : {};
  if (!res.ok) {
    const msg =
      typeof data === "object" &&
      data !== null &&
      "error" in data &&
      typeof (data as { error: unknown }).error === "string"
        ? (data as { error: string }).error
        : `HTTP ${res.status}`;
    throw new Error(msg);
  }
  return data as T;
}

export async function fetchCampaigns(): Promise<StoredCampaign[]> {
  const res = await requestJson<{ campaigns: StoredCampaign[] }>("/api/campaigns");
  return res.campaigns;
}

export async function fetchOverview(
  gameId: number,
  raceId: number,
): Promise<CampaignOverview> {
  return requestJson<CampaignOverview>(`/api/campaigns/${gameId}/${raceId}/overview`);
}

export async function triggerSync(gameId: number, raceId: number): Promise<SyncResult> {
  return requestJson<SyncResult>(`/api/campaigns/${gameId}/${raceId}/sync`, {
    method: "POST",
  });
}

export async function triggerNarrate(
  gameId: number,
  raceId: number,
  body: NarrateRequest,
): Promise<NarrativeRunResult> {
  return requestJson<NarrativeRunResult>(`/api/campaigns/${gameId}/${raceId}/narrate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export function assetUrl(filename: string): string {
  return `/api/assets/${encodeURIComponent(filename)}`;
}
