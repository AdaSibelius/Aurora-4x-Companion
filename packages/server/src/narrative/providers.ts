import {
  GeneratedDispatchDraftSchema,
  type GeneratedDispatchDraft,
  type GroundedNarrativeFacts,
} from "@aurora4x/shared";

export interface NarrativeProvider {
  readonly name: string;
  readonly model: string;
  generate(facts: GroundedNarrativeFacts): Promise<GeneratedDispatchDraft>;
}

export interface IllustrationRequest {
  dispatchKey: string;
  headline: string;
  dateline: string;
  outletName: string;
  category: string;
  prompt: string;
  negativePrompts: string;
}

export interface IllustrationResult {
  buffer: Buffer;
  extension: "svg" | "png" | "webp";
  providerName: string;
}

export interface IllustrationProvider {
  readonly name: string;
  generate(req: IllustrationRequest): Promise<IllustrationResult | null>;
}

export type FetchLike = typeof fetch;

const SYSTEM_GROUNDING_PROMPT = [
  "You are an in-universe archival journalist writing dispatches for a grand-strategy space empire.",
  "STRICT RULE: Use ONLY the verified facts provided in the user's GroundedNarrativeFacts JSON.",
  "Never invent ships, systems, dates, mineral counts, species names, or military outcomes.",
  "Return ONLY a single JSON object matching this exact schema:",
  JSON.stringify({
    headline: "string",
    subheadline: "string",
    dateline: "string",
    outletName: "string",
    bodyMarkdown: "string",
    citedFacts: ["string"],
    illustrationPrompt: "string",
    tags: ["string"],
  }),
].join("\n");

function parseJsonDraft(rawContent: string): GeneratedDispatchDraft {
  const trimmed = rawContent.trim();
  const withoutFences = trimmed
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  const parsed: unknown = JSON.parse(withoutFences);
  return GeneratedDispatchDraftSchema.parse(parsed);
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function formatHeadlineFromEvent(facts: GroundedNarrativeFacts): {
  headline: string;
  subheadline: string;
} {
  const { primaryEvent, relatedEvents, campaign } = facts;
  if (relatedEvents.length > 0) {
    const sysLabel = primaryEvent.systemName ?? "Known Space";
    return {
      headline: `${sysLabel} Geological Survey Confirms ${relatedEvents.length + 1} New Mineral Deposits`,
      subheadline: `Survey telemetry logged for ${campaign.raceTitle} archives (${primaryEvent.gameDateIso.slice(0, 10)})`,
    };
  }

  switch (primaryEvent.category) {
    case "ship_commissioning":
      return {
        headline: `Fleet Commissioning: ${primaryEvent.messageText}`,
        subheadline: `${campaign.raceTitle} naval strength stands at ${facts.empireContext.activeShipCount} active vessels (${facts.empireContext.totalFleetTonnage.toLocaleString("en-US")}t)`,
      };
    case "research":
      return {
        headline: `Scientific Breakthrough: ${primaryEvent.eventTypeName}`,
        subheadline: `${facts.empireContext.researchedTechCount} technologies now catalogued by ${campaign.raceTitle}`,
      };
    case "first_contact":
      return {
        headline: `Priority Signal: ${primaryEvent.eventTypeName}`,
        subheadline: `${campaign.raceTitle} intelligence records verified sensor contact`,
      };
    case "combat":
      return {
        headline: `Fleet Action Bulletin: ${primaryEvent.eventTypeName}`,
        subheadline: primaryEvent.messageText,
      };
    default:
      return {
        headline: `${primaryEvent.eventTypeName}: ${primaryEvent.systemName ?? campaign.raceTitle}`,
        subheadline: primaryEvent.messageText,
      };
  }
}

export class MockNarrativeProvider implements NarrativeProvider {
  readonly name = "mock";
  readonly model = "deterministic-template-v1";

  async generate(facts: GroundedNarrativeFacts): Promise<GeneratedDispatchDraft> {
    const dateLabel = facts.primaryEvent.gameDateIso.slice(0, 10);
    const location = facts.primaryEvent.systemName ?? facts.campaign.raceTitle;
    const { headline, subheadline } = formatHeadlineFromEvent(facts);

    const paragraphs: string[] = [
      `**${location.toUpperCase()} (${dateLabel})** — ${facts.primaryEvent.messageText}`,
    ];

    if (facts.relatedEvents.length > 0) {
      const digestItems = facts.relatedEvents
        .slice(0, 6)
        .map((ev) => `- ${ev.gameDateIso.slice(0, 10)}: ${ev.messageText}`);
      if (facts.relatedEvents.length > 6) {
        digestItems.push(`- Plus ${facts.relatedEvents.length - 6} additional survey entries.`);
      }
      paragraphs.push(`Additional findings logged in the same survey window:\n${digestItems.join("\n")}`);
    }

    paragraphs.push(
      `As of ${facts.campaign.currentDateIso.slice(0, 10)}, ${facts.campaign.raceTitle} maintains ${facts.empireContext.colonyCount} colonies (${facts.empireContext.totalPopulationMillions.toFixed(2)}M citizens), ${facts.empireContext.activeShipCount} active vessels totaling ${facts.empireContext.totalFleetTonnage.toLocaleString("en-US")} tons, and ${facts.empireContext.knownSystemCount} charted star systems.`,
    );

    const citedFacts = [
      `event:${facts.primaryEvent.eventKey}`,
      ...facts.relatedEvents.map((ev) => `event:${ev.eventKey}`),
      `empire:ships=${facts.empireContext.activeShipCount}`,
      `empire:tonnage=${facts.empireContext.totalFleetTonnage}`,
    ];

    const illustrationPrompt = `${facts.lore.artDirection} Subject: ${headline}. Location context: ${location}.`;

    return GeneratedDispatchDraftSchema.parse({
      headline,
      subheadline,
      dateline: `${location.toUpperCase()} — ${dateLabel}`,
      outletName: facts.outlet.name,
      bodyMarkdown: paragraphs.join("\n\n"),
      citedFacts,
      illustrationPrompt,
      tags: [facts.primaryEvent.category, facts.primaryEvent.eventTypeName, location].filter(Boolean),
    });
  }
}

export interface OllamaProviderOptions {
  baseUrl?: string;
  model: string;
  fetchImpl?: FetchLike;
}

export class OllamaNarrativeProvider implements NarrativeProvider {
  readonly name = "ollama";
  readonly model: string;
  private readonly baseUrl: string;
  private readonly fetchImpl: FetchLike;

  constructor(options: OllamaProviderOptions) {
    this.model = options.model;
    this.baseUrl = (options.baseUrl ?? "http://127.0.0.1:11434").replace(/\/+$/, "");
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  async generate(facts: GroundedNarrativeFacts): Promise<GeneratedDispatchDraft> {
    const res = await this.fetchImpl(`${this.baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: this.model,
        stream: false,
        format: "json",
        messages: [
          { role: "system", content: SYSTEM_GROUNDING_PROMPT },
          { role: "user", content: JSON.stringify(facts) },
        ],
      }),
    });

    if (!res.ok) {
      throw new Error(`Ollama API error ${res.status}: ${await res.text()}`);
    }

    const data = (await res.json()) as { message?: { content?: string } };
    const content = data?.message?.content;
    if (typeof content !== "string" || !content.trim()) {
      throw new Error("Ollama returned empty message content.");
    }
    return parseJsonDraft(content);
  }
}

export interface OpenAICompatibleProviderOptions {
  baseUrl?: string;
  apiKey: string;
  model: string;
  fetchImpl?: FetchLike;
}

export class OpenAICompatibleNarrativeProvider implements NarrativeProvider {
  readonly name = "openai-compatible";
  readonly model: string;
  private readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly fetchImpl: FetchLike;

  constructor(options: OpenAICompatibleProviderOptions) {
    this.model = options.model;
    this.baseUrl = (options.baseUrl ?? "https://api.openai.com/v1").replace(/\/+$/, "");
    this.apiKey = options.apiKey;
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  async generate(facts: GroundedNarrativeFacts): Promise<GeneratedDispatchDraft> {
    const res = await this.fetchImpl(`${this.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: this.model,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: SYSTEM_GROUNDING_PROMPT },
          { role: "user", content: JSON.stringify(facts) },
        ],
      }),
    });

    if (!res.ok) {
      throw new Error(`OpenAI-compatible API error ${res.status}: ${await res.text()}`);
    }

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = data?.choices?.[0]?.message?.content;
    if (typeof content !== "string" || !content.trim()) {
      throw new Error("OpenAI-compatible API returned empty message content.");
    }
    return parseJsonDraft(content);
  }
}

export class MockIllustrationProvider implements IllustrationProvider {
  readonly name = "mock-svg";

  async generate(req: IllustrationRequest): Promise<IllustrationResult> {
    const safeHeadline = escapeXml(req.headline.slice(0, 72));
    const safeDateline = escapeXml(req.dateline.slice(0, 64));
    const safeOutlet = escapeXml(req.outletName.toUpperCase());
    const safeCategory = escapeXml(req.category.replace(/_/g, " ").toUpperCase());

    const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 675" width="1200" height="675">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0f1722" />
      <stop offset="100%" stop-color="#1c2a3a" />
    </linearGradient>
  </defs>
  <rect width="1200" height="675" fill="url(#bg)" />
  <rect x="28" y="28" width="1144" height="619" fill="none" stroke="#c89d54" stroke-width="2" opacity="0.65" />
  <circle cx="880" cy="310" r="190" fill="none" stroke="#476685" stroke-width="1.5" stroke-dasharray="6 6" />
  <circle cx="880" cy="310" r="115" fill="none" stroke="#c89d54" stroke-width="1.5" opacity="0.8" />
  <circle cx="880" cy="310" r="24" fill="#c89d54" opacity="0.9" />
  <circle cx="995" cy="310" r="8" fill="#e7dec8" />
  <text x="64" y="96" fill="#c89d54" font-family="monospace" font-size="22" letter-spacing="3">${safeOutlet}</text>
  <text x="64" y="136" fill="#9fb3c8" font-family="monospace" font-size="16">${safeCategory} // ${safeDateline}</text>
  <text x="64" y="545" fill="#f3ebd8" font-family="Georgia, serif" font-size="30" font-weight="bold">${safeHeadline}</text>
  <text x="64" y="592" fill="#829ab1" font-family="monospace" font-size="14">ARCHIVAL TELEMETRY PLATE // ${escapeXml(req.dispatchKey)}</text>
</svg>
`;

    return {
      buffer: Buffer.from(svg, "utf8"),
      extension: "svg",
      providerName: this.name,
    };
  }
}

export interface OpenAIImageProviderOptions {
  baseUrl?: string;
  apiKey: string;
  model?: string;
  size?: string;
  fetchImpl?: FetchLike;
}

export class OpenAIImageProvider implements IllustrationProvider {
  readonly name = "openai-image";
  private readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly model: string;
  private readonly size: string;
  private readonly fetchImpl: FetchLike;

  constructor(options: OpenAIImageProviderOptions) {
    this.baseUrl = (options.baseUrl ?? "https://api.openai.com/v1").replace(/\/+$/, "");
    this.apiKey = options.apiKey;
    this.model = options.model ?? "gpt-image-1";
    this.size = options.size ?? "1024x1024";
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  async generate(req: IllustrationRequest): Promise<IllustrationResult> {
    const prompt = `${req.prompt}\nAvoid: ${req.negativePrompts}`;
    const res = await this.fetchImpl(`${this.baseUrl}/images/generations`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: this.model,
        prompt,
        size: this.size,
        response_format: "b64_json",
      }),
    });

    if (!res.ok) {
      throw new Error(`Image API error ${res.status}: ${await res.text()}`);
    }

    const data = (await res.json()) as {
      data?: Array<{ b64_json?: string; url?: string }>;
    };
    const item = data?.data?.[0];
    if (item?.b64_json) {
      return {
        buffer: Buffer.from(item.b64_json, "base64"),
        extension: "png",
        providerName: this.name,
      };
    }
    if (item?.url) {
      const imgRes = await this.fetchImpl(item.url);
      if (!imgRes.ok) {
        throw new Error(`Failed downloading image URL ${imgRes.status}`);
      }
      const buf = Buffer.from(await imgRes.arrayBuffer());
      return {
        buffer: buf,
        extension: "png",
        providerName: this.name,
      };
    }

    throw new Error("Image API returned neither b64_json nor url.");
  }
}

export class NoneIllustrationProvider implements IllustrationProvider {
  readonly name = "none";

  async generate(): Promise<null> {
    return null;
  }
}
