import type { ComfortPick, PlayerProfile, Role, TeamProfile } from "../types";

function comfort(entries: Array<[string, number, number, number]>): ComfortPick[] {
  return entries.map(([championId, games, winRate, priority]) => ({
    championId,
    games,
    winRate,
    priority,
  }));
}

function player(id: string, handle: string, role: Role, pool: ComfortPick[]): PlayerProfile {
  return { id, handle, role, comfort: pool };
}

/**
 * Illustrative coaching profiles. Handles and rates are sample-studio values,
 * not official roster statistics.
 */
export const SAMPLE_TEAMS: TeamProfile[] = [
  {
    id: "cloud9",
    name: "Cloud9",
    short: "C9",
    accent: "#38bdf8",
    identity: "Blue-side tempo: early jungle pathing into first Drake, then front-to-back teamfights around a scaling bot lane.",
    players: [
      player("c9-top", "Aegis", "top", comfort([
        ["aatrox", 18, 0.61, 0.95],
        ["ksante", 16, 0.56, 0.88],
        ["gnar", 12, 0.58, 0.74],
        ["gwen", 9, 0.55, 0.62],
        ["ambessa", 8, 0.5, 0.55],
        ["ornn", 7, 0.57, 0.48],
        ["jayce", 6, 0.5, 0.4],
      ])),
      player("c9-jg", "Drift", "jungle", comfort([
        ["vi", 17, 0.59, 0.92],
        ["maokai", 14, 0.57, 0.8],
        ["viego", 11, 0.55, 0.7],
        ["xinzhao", 9, 0.56, 0.6],
        ["wukong", 8, 0.5, 0.52],
        ["skarner", 6, 0.5, 0.42],
      ])),
      player("c9-mid", "Quill", "mid", comfort([
        ["ahri", 16, 0.63, 0.9],
        ["azir", 13, 0.54, 0.78],
        ["hwei", 11, 0.58, 0.72],
        ["orianna", 10, 0.6, 0.68],
        ["aurora", 8, 0.5, 0.55],
        ["taliyah", 7, 0.57, 0.5],
        ["viktor", 6, 0.5, 0.4],
      ])),
      player("c9-bot", "Vesper", "bot", comfort([
        ["kaisa", 19, 0.58, 0.94],
        ["xayah", 14, 0.57, 0.8],
        ["jinx", 12, 0.55, 0.72],
        ["ashe", 10, 0.6, 0.64],
        ["caitlyn", 8, 0.5, 0.5],
        ["ezreal", 7, 0.43, 0.38],
      ])),
      player("c9-sup", "Lumen", "support", comfort([
        ["nautilus", 18, 0.61, 0.93],
        ["rakan", 13, 0.54, 0.76],
        ["rell", 11, 0.55, 0.7],
        ["milio", 10, 0.6, 0.66],
        ["alistar", 8, 0.5, 0.52],
        ["thresh", 7, 0.57, 0.48],
      ])),
    ],
    macro: {
      firstDrakeMedianSec: 398,
      heraldContestRate: 0.62,
      visionPerMin: 1.84,
      earlyAggression: 0.58,
      scalingBias: 0.64,
      notes: "Cloud9 sample profile converts a 15-minute gold lead in 71% of illustrated games and prefers first Drake over a late Herald trade.",
    },
  },
  {
    id: "north-circuit",
    name: "North Circuit",
    short: "NTH",
    accent: "#f59e0b",
    identity: "Red-side punish: target-ban Cloud9 comfort, then dive with early jungle and a lane-bully top.",
    players: [
      player("nth-top", "Rook", "top", comfort([
        ["renekton", 15, 0.6, 0.9],
        ["gnar", 13, 0.54, 0.78],
        ["jax", 11, 0.55, 0.7],
        ["fiora", 9, 0.56, 0.62],
        ["darius", 8, 0.5, 0.5],
        ["rumble", 7, 0.57, 0.46],
      ])),
      player("nth-jg", "Pike", "jungle", comfort([
        ["leesin", 16, 0.56, 0.88],
        ["sejuani", 14, 0.57, 0.8],
        ["jarvaniv", 12, 0.58, 0.74],
        ["nocturne", 9, 0.55, 0.6],
        ["pantheon", 7, 0.43, 0.44],
      ])),
      player("nth-mid", "Sable", "mid", comfort([
        ["orianna", 14, 0.57, 0.86],
        ["sylas", 13, 0.54, 0.8],
        ["yone", 11, 0.55, 0.7],
        ["akali", 9, 0.56, 0.6],
        ["leblanc", 7, 0.43, 0.42],
        ["corki", 6, 0.5, 0.38],
      ])),
      player("nth-bot", "Helio", "bot", comfort([
        ["jinx", 15, 0.6, 0.9],
        ["kalista", 12, 0.58, 0.76],
        ["lucian", 10, 0.5, 0.64],
        ["varus", 9, 0.56, 0.58],
        ["zeri", 7, 0.43, 0.4],
      ])),
      player("nth-sup", "Moth", "support", comfort([
        ["lulu", 16, 0.63, 0.92],
        ["leona", 13, 0.54, 0.78],
        ["rakan", 10, 0.5, 0.62],
        ["braum", 8, 0.5, 0.5],
        ["karma", 7, 0.57, 0.46],
      ])),
    ],
    macro: {
      firstDrakeMedianSec: 430,
      heraldContestRate: 0.71,
      visionPerMin: 1.71,
      earlyAggression: 0.74,
      scalingBias: 0.46,
      notes: "North Circuit sample profile contests Herald more often than Drake and spikes between 8 and 16 minutes.",
    },
  },
  {
    id: "harbor-kings",
    name: "Harbor Kings",
    short: "HBK",
    accent: "#34d399",
    identity: "Control draft: Orianna/Azir mid, Sejuani engage, and a late Xayah-Rakan spike.",
    players: [
      player("hbk-top", "Keel", "top", comfort([
        ["ornn", 14, 0.57, 0.86],
        ["ksante", 13, 0.54, 0.8],
        ["sion", 11, 0.55, 0.7],
        ["camille", 9, 0.56, 0.6],
        ["gwen", 7, 0.43, 0.44],
      ])),
      player("hbk-jg", "Brine", "jungle", comfort([
        ["sejuani", 16, 0.63, 0.92],
        ["maokai", 12, 0.58, 0.76],
        ["skarner", 10, 0.5, 0.64],
        ["wukong", 8, 0.5, 0.5],
        ["viego", 6, 0.5, 0.38],
      ])),
      player("hbk-mid", "Glyph", "mid", comfort([
        ["azir", 15, 0.6, 0.9],
        ["orianna", 14, 0.57, 0.84],
        ["viktor", 11, 0.55, 0.7],
        ["hwei", 8, 0.5, 0.52],
        ["aurora", 6, 0.5, 0.4],
      ])),
      player("hbk-bot", "Tide", "bot", comfort([
        ["xayah", 16, 0.63, 0.92],
        ["ashe", 12, 0.58, 0.74],
        ["jhin", 10, 0.5, 0.62],
        ["ezreal", 9, 0.56, 0.56],
        ["caitlyn", 7, 0.43, 0.4],
      ])),
      player("hbk-sup", "Lantern", "support", comfort([
        ["rakan", 17, 0.65, 0.95],
        ["braum", 12, 0.58, 0.74],
        ["milio", 10, 0.6, 0.64],
        ["renata", 8, 0.5, 0.5],
        ["thresh", 6, 0.5, 0.38],
      ])),
    ],
    macro: {
      firstDrakeMedianSec: 455,
      heraldContestRate: 0.48,
      visionPerMin: 1.96,
      earlyAggression: 0.4,
      scalingBias: 0.78,
      notes: "Harbor Kings sample profile plays for vision control and a 24-minute teamfight window.",
    },
  },
  {
    id: "iron-vale",
    name: "Iron Vale",
    short: "IRV",
    accent: "#fb7185",
    identity: "Fearless specialist: wide champion pools, pocket picks in Games 3–5, and pick-comp drafts.",
    players: [
      player("irv-top", "Forge", "top", comfort([
        ["camille", 12, 0.58, 0.8],
        ["fiora", 11, 0.55, 0.74],
        ["jayce", 10, 0.5, 0.66],
        ["ambessa", 9, 0.56, 0.6],
        ["darius", 8, 0.5, 0.52],
        ["rumble", 8, 0.63, 0.5],
        ["sion", 7, 0.43, 0.4],
      ])),
      player("irv-jg", "Cinder", "jungle", comfort([
        ["nocturne", 13, 0.62, 0.86],
        ["viego", 12, 0.58, 0.8],
        ["leesin", 10, 0.5, 0.64],
        ["pantheon", 9, 0.56, 0.58],
        ["xinzhao", 8, 0.5, 0.5],
        ["wukong", 7, 0.57, 0.46],
      ])),
      player("irv-mid", "Wisp", "mid", comfort([
        ["akali", 13, 0.62, 0.86],
        ["leblanc", 11, 0.55, 0.74],
        ["sylas", 10, 0.5, 0.66],
        ["yone", 9, 0.56, 0.6],
        ["taliyah", 8, 0.5, 0.52],
        ["corki", 7, 0.43, 0.4],
      ])),
      player("irv-bot", "Arrow", "bot", comfort([
        ["lucian", 12, 0.58, 0.8],
        ["kalista", 11, 0.55, 0.74],
        ["varus", 10, 0.6, 0.68],
        ["ezreal", 9, 0.56, 0.6],
        ["jhin", 8, 0.5, 0.5],
        ["zeri", 7, 0.43, 0.42],
      ])),
      player("irv-sup", "Hex", "support", comfort([
        ["thresh", 13, 0.62, 0.86],
        ["nautilus", 11, 0.55, 0.74],
        ["leona", 10, 0.5, 0.66],
        ["karma", 9, 0.56, 0.58],
        ["rell", 8, 0.5, 0.5],
        ["alistar", 7, 0.43, 0.4],
      ])),
    ],
    macro: {
      firstDrakeMedianSec: 412,
      heraldContestRate: 0.66,
      visionPerMin: 1.68,
      earlyAggression: 0.7,
      scalingBias: 0.42,
      notes: "Iron Vale sample profile widens its pool in Fearless games and looks for isolated picks before Drake.",
    },
  },
];

// Drop the placeholder comfort row used only as a drafting note.
for (const team of SAMPLE_TEAMS) {
  for (const rosterPlayer of team.players) {
    rosterPlayer.comfort = rosterPlayer.comfort.filter((pick) => pick.games > 0);
  }
}

export const TEAM_BY_ID: Record<string, TeamProfile> = Object.fromEntries(
  SAMPLE_TEAMS.map((team) => [team.id, team]),
);
