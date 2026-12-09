import path from "node:path";
import { generateDispatches } from "./pipeline.js";
import {
  MockIllustrationProvider,
  MockNarrativeProvider,
  NoneIllustrationProvider,
  OllamaNarrativeProvider,
  OpenAICompatibleNarrativeProvider,
  OpenAIImageProvider,
  type IllustrationProvider,
  type NarrativeProvider,
} from "./providers.js";

function parseArgs(argv: string[]): {
  gameId: number;
  raceId: number;
  chroniclePath: string;
  assetsDir: string;
  loreFilePath: string;
  provider: "mock" | "ollama" | "openai";
  illustrations: "mock" | "openai" | "none";
  model: string | undefined;
  limit: number | undefined;
  minScore: number | undefined;
  onlyUncovered: boolean;
} {
  let gameId = 161;
  let raceId = 909;
  let chroniclePath = path.resolve("data/chronicle.db");
  let assetsDir = path.resolve("assets/generated");
  let loreFilePath = path.resolve("LORE_STYLE.md");
  let provider: "mock" | "ollama" | "openai" = "mock";
  let illustrations: "mock" | "openai" | "none" = "mock";
  let model: string | undefined;
  let limit: number | undefined;
  let minScore: number | undefined;
  let onlyUncovered = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const next = argv[i + 1];
    if (arg === "--game" && next) {
      gameId = Number.parseInt(next, 10);
      i += 1;
    } else if (arg === "--race" && next) {
      raceId = Number.parseInt(next, 10);
      i += 1;
    } else if (arg === "--chronicle" && next) {
      chroniclePath = path.resolve(next);
      i += 1;
    } else if (arg === "--assets" && next) {
      assetsDir = path.resolve(next);
      i += 1;
    } else if (arg === "--lore" && next) {
      loreFilePath = path.resolve(next);
      i += 1;
    } else if (arg === "--provider" && (next === "mock" || next === "ollama" || next === "openai")) {
      provider = next;
      i += 1;
    } else if (arg === "--illustrations" && (next === "mock" || next === "openai" || next === "none")) {
      illustrations = next;
      i += 1;
    } else if (arg === "--model" && next) {
      model = next;
      i += 1;
    } else if (arg === "--limit" && next) {
      limit = Number.parseInt(next, 10);
      i += 1;
    } else if (arg === "--min-score" && next) {
      minScore = Number.parseInt(next, 10);
      i += 1;
    } else if (arg === "--next") {
      onlyUncovered = true;
    }
  }

  return {
    gameId,
    raceId,
    chroniclePath,
    assetsDir,
    loreFilePath,
    provider,
    illustrations,
    model,
    limit,
    minScore,
    onlyUncovered,
  };
}

function createNarrativeProvider(
  kind: "mock" | "ollama" | "openai",
  model?: string,
): NarrativeProvider {
  if (kind === "ollama") {
    return new OllamaNarrativeProvider({
      model: model ?? process.env.OLLAMA_MODEL ?? "llama3.1:8b",
      ...(process.env.OLLAMA_BASE_URL ? { baseUrl: process.env.OLLAMA_BASE_URL } : {}),
    });
  }
  if (kind === "openai") {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      throw new Error("OPENAI_API_KEY environment variable is required for --provider openai.");
    }
    return new OpenAICompatibleNarrativeProvider({
      apiKey,
      model: model ?? process.env.OPENAI_MODEL ?? "gpt-4o-mini",
      ...(process.env.OPENAI_BASE_URL ? { baseUrl: process.env.OPENAI_BASE_URL } : {}),
    });
  }
  return new MockNarrativeProvider();
}

function createIllustrationProvider(
  kind: "mock" | "openai" | "none",
): IllustrationProvider {
  if (kind === "openai") {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      throw new Error(
        "OPENAI_API_KEY environment variable is required for --illustrations openai.",
      );
    }
    return new OpenAIImageProvider({
      apiKey,
      ...(process.env.OPENAI_IMAGE_MODEL ? { model: process.env.OPENAI_IMAGE_MODEL } : {}),
      ...(process.env.OPENAI_BASE_URL ? { baseUrl: process.env.OPENAI_BASE_URL } : {}),
    });
  }
  if (kind === "none") {
    return new NoneIllustrationProvider();
  }
  return new MockIllustrationProvider();
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const narrativeProvider = createNarrativeProvider(args.provider, args.model);
  const illustrationProvider = createIllustrationProvider(args.illustrations);

  const result = await generateDispatches({
    chronicleDbPath: args.chroniclePath,
    assetsDir: args.assetsDir,
    loreFilePath: args.loreFilePath,
    gameId: args.gameId,
    raceId: args.raceId,
    narrativeProvider,
    illustrationProvider,
    onlyUncovered: args.onlyUncovered,
    ...(args.limit !== undefined ? { maxDispatches: args.limit } : {}),
    ...(args.minScore !== undefined ? { minSignalScore: args.minScore } : {}),
  });

  const summary = {
    gameId: result.gameId,
    raceId: result.raceId,
    candidateCount: result.candidateCount,
    generatedCount: result.generatedCount,
    cachedCount: result.cachedCount,
    failedCount: result.failedCount,
    dispatches: result.dispatches.map((d) => ({
      dispatchKey: d.dispatchKey,
      status: d.status,
      outletName: d.outletName,
      headline: d.headline,
      gameDateIso: d.gameDateIso,
      illustrationPath: d.illustrationPath,
    })),
  };

  process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
}

await main();
