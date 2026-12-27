import type { CompletedGame, Role, SeriesDraftState } from "../types";
import { ROLES } from "../types";

/**
 * Bo5 Draft Debt & Series Traps.
 *
 * Pure and deterministic: works on real GRID comfort pools and on the bundled
 * Sample Pro Dataset alike. No Node APIs, so the draft board recomputes it on
 * every ban and pick in the browser.
 */

export interface PoolChampionStat {
  championId: string;
  championName: string;
  games: number;
  wins: number;
  /** 0..1 */
  winRate: number;
}

export interface PoolPlayer {
  playerId: string;
  handle: string;
  role: Role;
  /** Proven champions, most played first. */
  pool: PoolChampionStat[];
}

export interface TeamPool {
  teamId: string;
  teamName: string;
  source: "grid-starter" | "sample";
  players: PoolPlayer[];
}

export type DebtLevel = "low" | "building" | "high" | "critical";
export type TrapStance = "force" | "protect" | "balanced";

export interface PlayerDebt {
  playerId: string;
  handle: string;
  role: Role;
  provenTotal: number;
  /** Proven champions still available for the current game (Fearless lockouts + current-game bans/picks). */
  provenLeft: number;
  top3Total: number;
  top3Left: number;
  burnedByFearless: string[];
  burnedThisGame: string[];
  /** Proven picks still available at the start of each game 1..5 (projected after the current game). */
  curve: number[];
}

export interface SideDebt {
  side: "blue" | "red";
  teamId: string;
  teamName: string;
  /** 0..100 */
  debtScore: number;
  level: DebtLevel;
  provenTotal: number;
  provenLeft: number;
  burnedShare: number;
  top3Total: number;
  top3Left: number;
  comfortBurnedShare: number;
  players: PlayerDebt[];
  curve: number[];
  stance: TrapStance;
}

export interface SeriesTrapCallout {
  id: string;
  stance: TrapStance;
  side: "blue" | "red" | "both";
  title: string;
  detail: string;
}

export interface DraftDebtReport {
  gameNumber: number;
  gamesCompleted: number;
  /** Games still to be played, including the current one. */
  gamesLeft: number;
  fearlessLocked: number;
  blue: SideDebt;
  red: SideDebt;
  traps: SeriesTrapCallout[];
}

export interface DraftDebtOptions {
  /** Extra champions treated as unavailable (e.g. What-If scenarios). */
  extraLocked?: string[];
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const round1 = (value: number) => Math.round(value * 10) / 10;

export function debtLevel(score: number): DebtLevel {
  if (score >= 70) return "critical";
  if (score >= 50) return "high";
  if (score >= 28) return "building";
  return "low";
}

function picksOf(game: CompletedGame): string[] {
  return [...game.bluePicks, ...game.redPicks];
}

function provenIds(player: PoolPlayer): string[] {
  return player.pool.map((entry) => entry.championId);
}

function top3Ids(player: PoolPlayer): string[] {
  return player.pool.slice(0, 3).map((entry) => entry.championId);
}

function computeSide(
  side: "blue" | "red",
  team: TeamPool,
  state: SeriesDraftState,
  lockedBefore: Map<number, Set<string>>,
  fearlessLocked: Set<string>,
  unavailableNow: Set<string>,
): SideDebt {
  const players: PlayerDebt[] = team.players.map((player) => {
    const proven = provenIds(player);
    const top3 = top3Ids(player);
    return {
      playerId: player.playerId,
      handle: player.handle,
      role: player.role,
      provenTotal: proven.length,
      provenLeft: proven.filter((id) => !unavailableNow.has(id)).length,
      top3Total: top3.length,
      top3Left: top3.filter((id) => !unavailableNow.has(id)).length,
      burnedByFearless: proven.filter((id) => fearlessLocked.has(id)),
      burnedThisGame: proven.filter((id) => !fearlessLocked.has(id) && unavailableNow.has(id)),
      curve: [],
    };
  });

  const provenTotal = players.reduce((sum, player) => sum + player.provenTotal, 0);
  const provenLeft = players.reduce((sum, player) => sum + player.provenLeft, 0);
  const top3Total = players.reduce((sum, player) => sum + player.top3Total, 0);
  const top3Left = players.reduce((sum, player) => sum + player.top3Left, 0);
  const burnedShare = provenTotal ? (provenTotal - provenLeft) / provenTotal : 0;
  const comfortBurnedShare = top3Total ? (top3Total - top3Left) / top3Total : 0;

  const gamesCompleted = state.completedGames.length;
  const gamesLeft = Math.max(0, 5 - gamesCompleted);
  const urgency = gamesLeft / 5;

  // Debt grows with the share of proven pool already burned, weighted toward the
  // comfort core, and with how many games are still owed in the Bo5.
  const raw = 100 * (0.55 * burnedShare + 0.45 * comfortBurnedShare) * (0.5 + 0.5 * urgency);
  const debtScore = Math.round(clamp(raw, 0, 100));

  // Observed burn rate: share of the proven pool lost per completed game.
  let burnRate = 0.1;
  if (gamesCompleted > 0 && provenTotal > 0) {
    const burnedByFearless = players.reduce((sum, player) => sum + player.burnedByFearless.length, 0);
    burnRate = clamp(burnedByFearless / provenTotal / gamesCompleted, 0.03, 0.35);
  }

  // Pool collapse curve: actual remaining proven picks at the start of each
  // played game, then a projection using the observed burn rate.
  const curve: number[] = [];
  for (let game = 1; game <= 5; game++) {
    if (game <= gamesCompleted + 1) {
      const locked = lockedBefore.get(game) ?? new Set<string>();
      curve.push(team.players.reduce((sum, player) => sum + provenIds(player).filter((id) => !locked.has(id)).length, 0));
      players.forEach((entry, index) => {
        entry.curve.push(provenIds(team.players[index]).filter((id) => !locked.has(id)).length);
      });
    } else {
      const previous = curve[curve.length - 1];
      curve.push(round1(Math.max(0, previous * (1 - burnRate))));
      players.forEach((entry) => {
        const prev = entry.curve[entry.curve.length - 1];
        entry.curve.push(round1(Math.max(0, prev * (1 - burnRate))));
      });
    }
  }

  return {
    side,
    teamId: team.teamId,
    teamName: team.teamName,
    debtScore,
    level: debtLevel(debtScore),
    provenTotal,
    provenLeft,
    burnedShare: Math.round(burnedShare * 1000) / 1000,
    top3Total,
    top3Left,
    comfortBurnedShare: Math.round(comfortBurnedShare * 1000) / 1000,
    players,
    curve,
    stance: "balanced",
  };
}

function stanceFor(self: SideDebt, opponent: SideDebt, gamesLeft: number): TrapStance {
  if (gamesLeft <= 1) return "balanced";
  if (self.debtScore - opponent.debtScore >= 12) return "protect";
  if (opponent.debtScore - self.debtScore >= 12) return "force";
  const oppCoreLeft = opponent.top3Total ? opponent.top3Left / opponent.top3Total : 1;
  const selfCoreLeft = self.top3Total ? self.top3Left / self.top3Total : 1;
  if (oppCoreLeft <= 0.4 && selfCoreLeft > 0.5) return "force";
  if (selfCoreLeft <= 0.4 && oppCoreLeft > 0.5) return "protect";
  return "balanced";
}

function sideLabel(side: "blue" | "red"): string {
  return side === "blue" ? "Blue" : "Red";
}

function callouts(blue: SideDebt, red: SideDebt, gameNumber: number, gamesLeft: number): SeriesTrapCallout[] {
  const traps: SeriesTrapCallout[] = [];
  const lateLabel = gameNumber >= 4 ? "the rest of the series" : "Games 4–5";
  for (const [self, opponent] of [
    [blue, red],
    [red, blue],
  ] as Array<[SideDebt, SideDebt]>) {
    if (self.stance === "force") {
      traps.push({
        id: "force-" + self.side,
        stance: "force",
        side: self.side,
        title: sideLabel(self.side) + " · " + self.teamName + ": Force early to suffocate " + lateLabel,
        detail:
          opponent.teamName +
          " has burned " + Math.round(opponent.burnedShare * 100) + "% of its proven pool and " +
          (opponent.top3Total - opponent.top3Left) + "/" + opponent.top3Total +
          " comfort-core picks (debt " + opponent.debtScore +
          "). Keep drafting proactively, deny their remaining comfort picks, and make them spend deep-pool picks before Game 4.",
      });
    } else if (self.stance === "protect") {
      traps.push({
        id: "protect-" + self.side,
        stance: "protect",
        side: self.side,
        title: sideLabel(self.side) + " · " + self.teamName + ": Protect for " + lateLabel,
        detail:
          self.teamName + " carries draft debt " + self.debtScore + " vs " + opponent.debtScore + ": " +
          self.provenLeft + "/" + self.provenTotal + " proven picks and " + self.top3Left + "/" + self.top3Total +
          " comfort-core picks remain with " + gamesLeft + " games left. Avoid spending remaining comfort picks on low-leverage games; save flex and pocket picks for the close-out.",
      });
    }
  }
  if (traps.length === 0) {
    traps.push({
      id: "balanced",
      stance: "balanced",
      side: "both",
      title: gamesLeft <= 1 ? "Final game: spend everything" : "Balanced debt: no series trap yet",
      detail:
        gamesLeft <= 1
          ? "No future games remain, so draft debt no longer matters: pick the best available composition."
          : "Both sides carry similar draft debt (Blue " + blue.debtScore + " · Red " + red.debtScore + "). Watch which side burns its comfort core first; the gap becomes a trap from Game 3 onward.",
    });
  }

  // Player-level suffocation callouts: comfort core gone while games remain.
  if (gamesLeft >= 2) {
    for (const sideDebt of [blue, red]) {
      const otherSide = sideDebt.side === "blue" ? "red" : "blue";
      for (const player of sideDebt.players) {
        if (player.top3Total > 0 && player.top3Left === 0) {
          traps.push({
            id: "suffocated-" + sideDebt.side + "-" + player.playerId,
            stance: "force",
            side: otherSide,
            title: player.handle + " (" + player.role + ") is out of comfort picks",
            detail:
              sideDebt.teamName + "'s " + player.handle + " has none of the Top 3 comfort picks left with " +
              gamesLeft + " games to play. Target this role in the next drafts.",
          });
        }
      }
    }
  }
  return traps;
}

export function computeDraftDebt(
  state: SeriesDraftState,
  blueTeam: TeamPool,
  redTeam: TeamPool,
  options: DraftDebtOptions = {},
): DraftDebtReport {
  const lockedBefore = new Map<number, Set<string>>();
  const running = new Set<string>(options.extraLocked ?? []);
  const completed = [...state.completedGames].sort((a, b) => a.gameNumber - b.gameNumber);
  lockedBefore.set(1, new Set(running));
  for (const game of completed) {
    for (const id of picksOf(game)) running.add(id);
    lockedBefore.set(game.gameNumber + 1, new Set(running));
  }
  const fearlessLocked = new Set(running);

  const unavailableNow = new Set(fearlessLocked);
  for (const action of state.actions) unavailableNow.add(action.championId);

  const blue = computeSide("blue", blueTeam, state, lockedBefore, fearlessLocked, unavailableNow);
  const red = computeSide("red", redTeam, state, lockedBefore, fearlessLocked, unavailableNow);

  const gamesCompleted = completed.length;
  const gamesLeft = Math.max(0, 5 - gamesCompleted);
  blue.stance = stanceFor(blue, red, gamesLeft);
  red.stance = stanceFor(red, blue, gamesLeft);

  return {
    gameNumber: state.gameNumber,
    gamesCompleted,
    gamesLeft,
    fearlessLocked: fearlessLocked.size,
    blue,
    red,
    traps: callouts(blue, red, state.gameNumber, gamesLeft),
  };
}

/** Builds a TeamPool from a Sample Pro Dataset team profile. */
export function teamPoolFromProfile(
  team: {
    id: string;
    name: string;
    players: Array<{
      id: string;
      handle: string;
      role: Role;
      comfort: Array<{ championId: string; games: number; winRate: number }>;
    }>;
  },
  championName: (id: string) => string = (id) => id,
): TeamPool {
  return {
    teamId: team.id,
    teamName: team.name,
    source: "sample",
    players: ROLES.map((role) => team.players.find((player) => player.role === role))
      .filter((player): player is NonNullable<typeof player> => Boolean(player))
      .map((player) => ({
        playerId: player.id,
        handle: player.handle,
        role: player.role,
        pool: [...player.comfort]
          .sort((a, b) => b.games - a.games)
          .map((pick) => ({
            championId: pick.championId,
            championName: championName(pick.championId),
            games: pick.games,
            wins: Math.round(pick.games * pick.winRate),
            winRate: pick.winRate,
          })),
      })),
  };
}
