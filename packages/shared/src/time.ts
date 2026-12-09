export function auroraTimeToIso(startYear: number, gameTimeSeconds: number): string {
  const epochMs = Date.UTC(startYear, 0, 1, 0, 0, 0);
  return new Date(epochMs + Math.round(gameTimeSeconds * 1000)).toISOString();
}

export function auroraTimeToDisplayDate(startYear: number, gameTimeSeconds: number): string {
  return auroraTimeToIso(startYear, gameTimeSeconds).slice(0, 10);
}
