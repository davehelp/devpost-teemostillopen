#!/usr/bin/env node
/**
 * Downloads the official GRID starter dataset metadata (Sky's The Limit 2026,
 * Cloud9 x JetBrains hackathon) into a git-ignored directory.
 *
 * GRID data is licensed for the hackathon only and must NEVER be committed to
 * this repository (see the starter repo AGENTS.md). The destination defaults to
 * .grid-data/ which is listed in .gitignore; override with GRID_DATA_DIR.
 *
 * Usage: npm run sync:grid-data
 */
import fs from "node:fs";
import path from "node:path";

const BASE_URL =
  process.env.GRID_STARTER_BASE_URL ||
  "https://raw.githubusercontent.com/cloud9esports/stl-hackathon-2026-grid-starter/main/";

const FILES = [
  "meta/teams.csv",
  "meta/players.csv",
  "meta/characters.csv",
  "meta/tournaments.csv",
  "meta/games.csv",
  "meta/rosters.csv",
  "lol/series.csv",
];

const targetDir = process.env.GRID_DATA_DIR || path.join(process.cwd(), ".grid-data");
const force = process.argv.includes("--force");

async function download(relative) {
  const destination = path.join(targetDir, relative);
  if (!force && fs.existsSync(destination) && fs.statSync(destination).size > 0) {
    return { relative, bytes: fs.statSync(destination).size, skipped: true };
  }
  const response = await fetch(new URL(relative, BASE_URL));
  if (!response.ok) {
    throw new Error(`Failed to download ${relative}: HTTP ${response.status}`);
  }
  const body = Buffer.from(await response.arrayBuffer());
  if (body.length === 0) throw new Error(`Downloaded ${relative} is empty`);
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  const temp = `${destination}.tmp`;
  fs.writeFileSync(temp, body);
  fs.renameSync(temp, destination);
  return { relative, bytes: body.length, skipped: false };
}

async function main() {
  fs.mkdirSync(targetDir, { recursive: true });
  let total = 0;
  for (const relative of FILES) {
    const result = await download(relative);
    total += result.bytes;
    console.log(
      `${result.skipped ? "cached " : "fetched"} ${relative.padEnd(22)} ${(result.bytes / 1024).toFixed(1)} KB`,
    );
  }
  console.log(
    `GRID starter metadata ready in ${targetDir} (${(total / 1024 / 1024).toFixed(2)} MB). This directory is git-ignored: never commit GRID data.`,
  );
}

main().catch((error) => {
  console.error(`sync:grid-data failed: ${error instanceof Error ? error.message : String(error)}`);
  console.error("TeemoStillOpen still runs on the Sample Pro Dataset without GRID data.");
  process.exitCode = 1;
});
