import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const FORBIDDEN_PATH_RE = /(?:^|[\\/])\.(?:db|sqlite)|(?:^|[\\/])[^\\/]+\.(?:db|db-wal|db-shm|sqlite\d*)(?:$|[\\/])|(?:^|[\\/])data(?:[\\/]|$)|(?:^|[\\/])assets[\\/]generated(?:[\\/]|$)/i;
const FORBIDDEN_FILE_RE = /\.(?:db|db-wal|db-shm|sqlite\d*)$|^(?:data|assets\/generated)(?:\/|$)/i;

function readStdin() {
  return fs.readFileSync(0, "utf8");
}

function runGit(args, cwd) {
  return execFileSync("git", args, {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

function stripQuotes(token) {
  return token.replace(/^['"]|['"]$/g, "");
}

function matchesForbiddenArg(arg) {
  const clean = stripQuotes(arg);
  if (!clean || clean.startsWith("-")) {
    return false;
  }
  return FORBIDDEN_FILE_RE.test(clean) || FORBIDDEN_PATH_RE.test(clean);
}

function checkGitAdd(cmd, cwd) {
  const gitAddMatch = cmd.match(/\bgit(?:\s+[^\n;|&]*?)?\s+add\b([^\n;|&]*)/);
  if (!gitAddMatch) {
    return null;
  }

  const rawArgs = (gitAddMatch[1] ?? "").trim();
  const tokens = rawArgs.match(/(?:[^\s"']+|"[^"]*"|'[^']*')+/g) ?? [];

  for (const token of tokens) {
    if (matchesForbiddenArg(token)) {
      return {
        decision: "deny",
        reason: `Blocked staging forbidden database or generated asset path (${token}). See .gitignore and AGENTS.md.`,
      };
    }
  }

  const isBroadAdd = tokens.some((t) => {
    const clean = stripQuotes(t);
    return clean === "." || clean === "./" || clean === "-A" || clean === "--all" || clean === "*";
  });

  if (isBroadAdd) {
    const hasForce = tokens.some((t) => /^-(?:[a-zA-Z]*f|--force)$/.test(stripQuotes(t)));
    if (hasForce) {
      return {
        decision: "deny",
        reason: "Blocked forced broad `git add` because it can stage ignored .db/.sqlite/data/assets files.",
      };
    }

    try {
      const statusOut = runGit(["status", "--porcelain"], cwd);
      const lines = statusOut ? statusOut.split(/\r?\n/) : [];
      for (const line of lines) {
        const filePath = line.slice(3).trim();
        if (FORBIDDEN_FILE_RE.test(filePath)) {
          return {
            decision: "deny",
            reason: `Blocked broad \`git add\` while forbidden file exists in git status: ${filePath}`,
          };
        }
      }
    } catch {
      // Not a git repository yet; allow initial checks without blocking.
    }
  }

  return null;
}

function checkGitCommit(cmd, cwd) {
  if (!/\bgit(?:\s+[^\n;|&]*?)?\s+commit\b/.test(cmd)) {
    return null;
  }

  try {
    const staged = runGit(["diff", "--cached", "--name-only"], cwd);
    const files = staged ? staged.split(/\r?\n/).filter(Boolean) : [];
    const forbidden = files.filter((f) => FORBIDDEN_FILE_RE.test(f));
    if (forbidden.length > 0) {
      return {
        decision: "deny",
        reason: `Blocked commit containing forbidden database/asset files: ${forbidden.join(", ")}`,
      };
    }

    const branch = runGit(["branch", "--show-current"], cwd);
    if (branch === "main") {
      let hasHead = false;
      try {
        runGit(["rev-parse", "--verify", "HEAD"], cwd);
        hasHead = true;
      } catch {
        hasHead = false;
      }
      if (hasHead) {
        return {
          decision: "ask",
          reason:
            "Governance rule: never commit directly to main after initial scaffolding. Use a feat/..., fix/..., or chore/... branch or explicitly approve.",
        };
      }
    }
  } catch {
    // Not initialized or no commits yet.
  }

  return null;
}

function main() {
  let payload = {};
  try {
    const raw = readStdin();
    if (raw.trim()) {
      payload = JSON.parse(raw);
    }
  } catch {
    process.stdout.write(JSON.stringify({ decision: "allow" }));
    return;
  }

  const cmd = payload?.toolCall?.args?.CommandLine ?? "";
  const cwd = payload?.cwd || path.resolve(import.meta.dirname, "../..");

  const addResult = checkGitAdd(cmd, cwd);
  if (addResult) {
    process.stdout.write(JSON.stringify(addResult));
    return;
  }

  const commitResult = checkGitCommit(cmd, cwd);
  if (commitResult) {
    process.stdout.write(JSON.stringify(commitResult));
    return;
  }

  process.stdout.write(JSON.stringify({ decision: "allow" }));
}

main();
