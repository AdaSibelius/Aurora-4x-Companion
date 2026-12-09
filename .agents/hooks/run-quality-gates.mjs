import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const CODE_OR_CONFIG_RE =
  /(?:^|\/)(?:package\.json|tsconfig(?:\.[^/]+)?\.json|eslint\.config\.mjs|vitest\.config\.ts)$|\.(?:ts|tsx|js|mjs|cjs)$/i;

function readStdin() {
  return fs.readFileSync(0, "utf8");
}

function hasChangedCodeOrConfig(cwd) {
  try {
    const out = execFileSync("git", ["status", "--porcelain"], {
      cwd,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    }).trim();
    if (!out) {
      return false;
    }
    return out
      .split(/\r?\n/)
      .map((line) => line.slice(3).trim())
      .some((filePath) => CODE_OR_CONFIG_RE.test(filePath));
  } catch {
    return false;
  }
}

function runGate(cmd, args, cwd) {
  try {
    execFileSync(cmd, args, {
      cwd,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
    return null;
  } catch (err) {
    const stdout = typeof err.stdout === "string" ? err.stdout : "";
    const stderr = typeof err.stderr === "string" ? err.stderr : "";
    const combined = `${stdout}\n${stderr}`.trim().split(/\r?\n/).slice(-12).join("\n");
    return combined || err.message || "command failed";
  }
}

function main() {
  let payload = {};
  try {
    const raw = readStdin();
    if (raw.trim()) {
      payload = JSON.parse(raw);
    }
  } catch {
    process.stdout.write("{}");
    return;
  }

  if (payload?.continuationActive === true || payload?.terminationReason !== "NO_TOOL_CALL") {
    process.stdout.write("{}");
    return;
  }

  const cwd = payload?.cwd || path.resolve(import.meta.dirname, "../..");
  if (!fs.existsSync(path.join(cwd, "node_modules"))) {
    process.stdout.write("{}");
    return;
  }

  if (!hasChangedCodeOrConfig(cwd)) {
    process.stdout.write("{}");
    return;
  }

  const gates = [
    ["pnpm", ["lint"]],
    ["pnpm", ["typecheck"]],
    ["pnpm", ["test"]],
  ];

  for (const [cmd, args] of gates) {
    const failure = runGate(cmd, args, cwd);
    if (failure) {
      process.stdout.write(
        JSON.stringify({
          decision: "continue",
          reason: `Quality gate failed (${cmd} ${args.join(" ")}):\n${failure}`,
        }),
      );
      return;
    }
  }

  process.stdout.write("{}");
}

main();
