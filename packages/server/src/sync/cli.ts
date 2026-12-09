import path from "node:path";
import { listPlayerCampaigns, openAuroraReadOnly } from "./aurora-reader.js";
import { syncCampaign } from "./sync-engine.js";

function parseArgs(argv: string[]): {
  list: boolean;
  auroraPath: string;
  chroniclePath: string;
  gameId: number;
  raceId: number | null;
} {
  let list = false;
  let auroraPath = path.resolve("data/AuroraDB.db");
  let chroniclePath = path.resolve("data/chronicle.db");
  let gameId = 161;
  let raceId: number | null = null;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const next = argv[i + 1];
    if (arg === "--list") {
      list = true;
    } else if (arg === "--aurora" && next) {
      auroraPath = path.resolve(next);
      i += 1;
    } else if (arg === "--chronicle" && next) {
      chroniclePath = path.resolve(next);
      i += 1;
    } else if (arg === "--game" && next) {
      gameId = Number.parseInt(next, 10);
      i += 1;
    } else if (arg === "--race" && next) {
      raceId = Number.parseInt(next, 10);
      i += 1;
    }
  }

  return { list, auroraPath, chroniclePath, gameId, raceId };
}

function main(): void {
  const args = parseArgs(process.argv.slice(2));
  const db = openAuroraReadOnly(args.auroraPath);
  let campaigns;
  try {
    campaigns = listPlayerCampaigns(db);
  } finally {
    db.close();
  }

  if (args.list) {
    process.stdout.write(`${JSON.stringify(campaigns, null, 2)}\n`);
    return;
  }

  let resolvedRaceId = args.raceId;
  if (resolvedRaceId === null) {
    const matches = campaigns.filter((c) => c.gameId === args.gameId);
    if (matches.length === 1 && matches[0]) {
      resolvedRaceId = matches[0].raceId;
    } else if (args.gameId === 161 && matches.some((c) => c.raceId === 909)) {
      resolvedRaceId = 909;
    } else {
      throw new Error(
        `Could not uniquely resolve player RaceID for GameID=${args.gameId}. Pass --race <id>.`,
      );
    }
  }

  const result = syncCampaign({
    auroraDbPath: args.auroraPath,
    chronicleDbPath: args.chroniclePath,
    gameId: args.gameId,
    raceId: resolvedRaceId,
  });

  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
}

main();
