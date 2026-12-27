"use client";

import { useEffect, useState } from "react";
import { RoleIcon } from "./RoleIcon";
import { gridFetch } from "./judgeAccess";
import type { ReactNode } from "react";
import {
  CLOUD9_KIA_TEAM_ID,
  pct,
  type GridTeamSummary,
  type PlayerComfortCliff,
  type PoolChampionStat,
  type TeamComfortCliff,
} from "./gridTypes";

function ChampChips({ list, tone }: { list: PoolChampionStat[]; tone: "core" | "deep" }) {
  if (list.length === 0) return <span className="muted-inline">No picks recorded</span>;
  return (
    <div className="chip-row">
      {list.map((champion) => (
        <span key={champion.championId} className={"champ-chip " + tone} title={champion.wins + " wins in " + champion.games + " games"}>
          <strong>{champion.championName}</strong>
          <small>
            {champion.games}g · {pct(champion.winRate)}
          </small>
        </span>
      ))}
    </div>
  );
}

function PlayerCliffCard({ player, opponent }: { player: PlayerComfortCliff; opponent?: PlayerComfortCliff }) {
  const delta = player.cliffDelta;
  return (
    <article className={"cliff-player vuln-" + player.vulnerability}>
      <div className="cliff-player-head">
        <span>
          <RoleIcon role={player.role} /> <strong>{player.handle}</strong> <small className="muted-inline">{player.role}</small>
        </span>
        <span className={"vuln-badge vuln-" + player.vulnerability}>{player.vulnerability}</span>
      </div>
      <div className="cliff-metrics">
        <div>
          <small>Top 3 WR</small>
          <strong>{pct(player.top3WinRate)}</strong>
          <small className="muted-inline">n = {player.top3Games}</small>
        </div>
        <div>
          <small>Picks 4+ WR</small>
          <strong>{pct(player.deepWinRate)}</strong>
          <small className="muted-inline">n = {player.deepGames}</small>
        </div>
        <div>
          <small>Cliff delta</small>
          <strong className={delta !== null && delta >= 10 ? "danger-text" : ""}>
            {delta === null ? "—" : (delta > 0 ? "−" : "+") + Math.abs(delta).toFixed(1) + " pts"}
          </strong>
        </div>
        <div>
          <small>Projected cliff</small>
          <strong>Game {player.projectedCliffGame}</strong>
        </div>
      </div>
      <p className="cliff-note">
        {player.note} {player.games} valid pro games · {player.distinctChampions} distinct champions ·{" "}
        {Math.round(player.comfortShare * 100)}% of games on Top 3.
        {opponent && opponent.projectedCliffGame < player.projectedCliffGame
          ? " Falls off earlier than " + opponent.handle + " (Game " + opponent.projectedCliffGame + ")."
          : ""}
      </p>
      <h4>Top 3 comfort picks</h4>
      <ChampChips list={player.top3} tone="core" />
      <h4>Deep pool · picks 4+</h4>
      <ChampChips list={player.deepPool.slice(0, 8)} tone="deep" />
      {player.deepPool.length > 8 && <small className="muted-inline">+{player.deepPool.length - 8} more deep picks</small>}
    </article>
  );
}

function TeamColumn({ cliff, other }: { cliff: TeamComfortCliff | null; other: TeamComfortCliff | null }) {
  if (!cliff) return <div className="panel">Loading team…</div>;
  const earliest = [...cliff.players].sort((a, b) => a.projectedCliffGame - b.projectedCliffGame || (b.cliffDelta ?? -99) - (a.cliffDelta ?? -99))[0];
  return (
    <section className="panel cliff-team">
      <div className="panel-head">
        <h2>{cliff.teamName}</h2>
        <p>
          {cliff.rosterBasis} · {cliff.source === "grid-starter" ? "Official GRID starter dataset" : "Sample Pro Dataset fallback"}
        </p>
        {earliest && (
          <p className="identity-line">
            First projected cliff: <strong>{earliest.handle}</strong> ({earliest.role}) in Game {earliest.projectedCliffGame}.
          </p>
        )}
      </div>
      <div className="cliff-players">
        {cliff.players.map((player) => (
          <PlayerCliffCard key={player.playerId} player={player} opponent={other?.players.find((entry) => entry.role === player.role)} />
        ))}
      </div>
    </section>
  );
}

export function ComfortCliffPanel({
  teams,
  loaded,
  judgeCode = "",
  locked = false,
  lockNotice,
  signalCheck,
  onUseForDraftDebt,
}: {
  teams: GridTeamSummary[];
  loaded: boolean;
  judgeCode?: string;
  locked?: boolean;
  lockNotice?: ReactNode;
  signalCheck?: ReactNode;
  onUseForDraftDebt?: (teamId: string, opponentId: string) => void;
}) {
  const [teamId, setTeamId] = useState(CLOUD9_KIA_TEAM_ID);
  const [opponentId, setOpponentId] = useState("");
  const [team, setTeam] = useState<TeamComfortCliff | null>(null);
  const [opponent, setOpponent] = useState<TeamComfortCliff | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!opponentId && teams.length > 0) {
      const rival = teams.find((entry) => entry.teamId !== CLOUD9_KIA_TEAM_ID && /LYON/i.test(entry.name)) ?? teams.find((entry) => entry.teamId !== CLOUD9_KIA_TEAM_ID);
      if (rival) setOpponentId(rival.teamId);
    }
  }, [teams, opponentId]);

  useEffect(() => {
    if (locked) return;
    let cancelled = false;
    gridFetch("/api/grid/comfort-cliff?teamId=" + encodeURIComponent(teamId), judgeCode)
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error("Comfort Cliff unavailable"))))
      .then((payload: TeamComfortCliff) => {
        if (!cancelled) setTeam(payload);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Comfort Cliff unavailable");
      });
    return () => {
      cancelled = true;
    };
  }, [teamId, judgeCode, locked]);

  useEffect(() => {
    if (!opponentId || locked) return;
    let cancelled = false;
    gridFetch("/api/grid/comfort-cliff?teamId=" + encodeURIComponent(opponentId), judgeCode)
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error("Comfort Cliff unavailable"))))
      .then((payload: TeamComfortCliff) => {
        if (!cancelled) setOpponent(payload);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [opponentId, judgeCode, locked]);

  const options = teams.length
    ? teams
    : [
        { teamId: "cloud9", name: "Cloud9 (sample)" },
        { teamId: "north-circuit", name: "North Circuit (sample)" },
        { teamId: "harbor-kings", name: "Harbor Kings (sample)" },
        { teamId: "iron-vale", name: "Iron Vale (sample)" },
      ];

  if (locked) {
    return (
      <main className="cliff-layout">
        {lockNotice}
        <section className="panel">
          <div className="panel-head">
            <h2>Comfort Cliff Scouting</h2>
            <p>
              Player-level Top 3 comfort versus picks 4+ on the official GRID starter dataset. Unlock with the judge access code above to
              compare real pro teams such as Cloud9 Kia against their opponents.
            </p>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="cliff-layout">
      <section className="panel">
        <div className="panel-head">
          <h2>Comfort Cliff Scouting</h2>
          <p>
            For each player: Top 3 comfort picks versus picks 4+, the win-rate drop (cliff delta), and the Bo5 game where Fearless lockouts
            plus 2 targeted bans are projected to push the player past the Top 3.{" "}
            {loaded ? "Computed from real valid pro games in the official GRID starter dataset." : "GRID starter data is not loaded, showing Sample Pro Dataset profiles."}
          </p>
        </div>
        <div className="filter-row">
          <label>
            Team
            <select value={teamId} onChange={(event) => setTeamId(event.target.value)}>
              {options.map((entry) => (
                <option key={entry.teamId} value={entry.teamId}>
                  {entry.name}
                  {entry.teamId === CLOUD9_KIA_TEAM_ID ? " · featured" : ""}
                </option>
              ))}
            </select>
          </label>
          <label>
            Opponent
            <select value={opponentId} onChange={(event) => setOpponentId(event.target.value)}>
              {options.map((entry) => (
                <option key={entry.teamId} value={entry.teamId}>
                  {entry.name}
                </option>
              ))}
            </select>
          </label>
          {onUseForDraftDebt && (
            <button type="button" className="primary" onClick={() => onUseForDraftDebt(teamId, opponentId)}>
              Use these pools on the Draft Debt board
            </button>
          )}
        </div>
        {error && <p className="banner error">{error}</p>}
      </section>
      {signalCheck}
      <div className="cliff-compare">
        <TeamColumn cliff={team} other={opponent} />
        <TeamColumn cliff={opponent} other={team} />
      </div>
    </main>
  );
}
