import fs from "node:fs";
import {
  LoreProfileSchema,
  type LoreOutlet,
  type LoreProfile,
  type MilestoneCategory,
} from "@aurora4x/shared";

function cleanFieldValue(raw: string | undefined): string | null {
  if (!raw) {
    return null;
  }
  const trimmed = raw.trim();
  if (!trimmed || /^_?TBD(?:_|\b)/i.test(trimmed)) {
    return null;
  }
  return trimmed;
}

function extractBulletField(markdown: string, label: string): string | null {
  const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`^-\\s*\\*\\*${escaped}:\\*\\*\\s*(.+)$`, "im");
  const match = markdown.match(re);
  return cleanFieldValue(match?.[1]);
}

function parseOutletTable(markdown: string): LoreOutlet[] {
  const outlets: LoreOutlet[] = [];
  const lines = markdown.split(/\r?\n/);

  for (const line of lines) {
    if (!line.trim().startsWith("|")) {
      continue;
    }
    const cells = line
      .split("|")
      .slice(1, -1)
      .map((cell) => cell.trim());
    if (cells.length < 3) {
      continue;
    }
    const [nameRaw, beatRaw, formatRaw] = cells;
    if (!nameRaw || /^Outlet Name$/i.test(nameRaw) || /^[-:\s]+$/.test(nameRaw)) {
      continue;
    }
    const name = cleanFieldValue(nameRaw);
    const beat = cleanFieldValue(beatRaw) ?? "General dispatches";
    const formatHint = cleanFieldValue(formatRaw) ?? "Headline, dateline, concise archival report";
    if (!name) {
      continue;
    }

    const lower = `${name} ${beat}`.toLowerCase();
    const categories: MilestoneCategory[] = [];
    if (/naval|survey|fleet|combat|admiralty|gazette/.test(lower)) {
      categories.push("ship_commissioning", "combat", "exploration", "first_contact", "commander");
    } else if (/frontier|civilian|mining|wire|colony|trade/.test(lower)) {
      categories.push("discovery", "colony", "economy");
    } else {
      categories.push("research", "diplomacy", "colony", "first_contact", "other");
    }

    outlets.push({ name, beat, formatHint, categories });
  }

  return outlets;
}

export function defaultLoreProfile(empireName: string): LoreProfile {
  return LoreProfileSchema.parse({
    empireName,
    politicalTone: "Pragmatic archival technocracy; measured, institutional, matter-of-fact.",
    linguisticRegister: "Crisp mid-century broadsheet and sober admiralty telemetry prose.",
    outlets: [
      {
        name: `${empireName} Chronicle`,
        beat: "State policy, scientific breakthroughs, diplomacy, and colonial charters",
        formatHint: "Headline, subheadline, dateline, 2-3 concise factual paragraphs",
        categories: ["research", "diplomacy", "colony", "first_contact", "other"],
      },
      {
        name: "Naval & Survey Gazette",
        beat: "Ship commissioning, deep-space surveys, fleet actions, and officer citations",
        formatHint: "Operational masthead, dateline, technical commissioning/survey report",
        categories: ["ship_commissioning", "exploration", "combat", "commander"],
      },
      {
        name: "Orbital & Frontier Wire",
        beat: "Mineral surveys, shipyard expansions, and industrial logistics",
        formatHint: "Short resource & infrastructure wire bulletin",
        categories: ["discovery", "economy"],
      },
    ],
    artDirection:
      "Retro-futurist hard-sci-fi archival plate; muted slate, brass ochre, and warm cream tones; clean orthographic vessel silhouettes and astronomical chart geometry.",
    negativePrompts:
      "No neon cyberpunk clutter, no unreadable gibberish UI overlays, no fantasy tropes, no fabricated ship classes or alien emblems.",
  });
}

export function loadLoreProfile(
  loreFilePath: string | undefined,
  fallbackEmpireName: string,
): LoreProfile {
  const defaults = defaultLoreProfile(fallbackEmpireName);
  if (!loreFilePath || !fs.existsSync(loreFilePath)) {
    return defaults;
  }

  const markdown = fs.readFileSync(loreFilePath, "utf8");
  const empireName = extractBulletField(markdown, "Empire Name") ?? defaults.empireName;
  const politicalTone =
    extractBulletField(markdown, "Government / Cultural Voice") ?? defaults.politicalTone;
  const linguisticRegister =
    extractBulletField(markdown, "Linguistic Register") ?? defaults.linguisticRegister;

  const medium = extractBulletField(markdown, "Medium & Aesthetic");
  const palette = extractBulletField(markdown, "Color Palette");
  const motifs = extractBulletField(markdown, "Recurring Motifs");
  const artParts = [medium, palette, motifs].filter((v): v is string => v !== null);
  const artDirection = artParts.length > 0 ? artParts.join(" | ") : defaults.artDirection;

  const negativePrompts =
    extractBulletField(markdown, "Negative Prompts / Exclusions") ?? defaults.negativePrompts;
  const parsedOutlets = parseOutletTable(markdown);

  return LoreProfileSchema.parse({
    empireName,
    politicalTone,
    linguisticRegister,
    outlets: parsedOutlets.length > 0 ? parsedOutlets : defaults.outlets,
    artDirection,
    negativePrompts,
  });
}

export function selectOutletForCategory(
  profile: LoreProfile,
  category: MilestoneCategory,
): LoreOutlet {
  const matched = profile.outlets.find((outlet) => outlet.categories.includes(category));
  if (matched) {
    return matched;
  }
  const fallback = profile.outlets[0];
  if (!fallback) {
    throw new Error("LoreProfile must contain at least one outlet.");
  }
  return fallback;
}
