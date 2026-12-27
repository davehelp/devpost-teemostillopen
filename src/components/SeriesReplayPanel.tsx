"use client";

import { useEffect, useState } from "react";
import { RoleIcon } from "./RoleIcon";
import {
  CLOUD9_KIA_TEAM_ID,
  formatDate,
  type GridTeamSummary,
  type ProSeriesReplay,
  type ProSeriesSummary,
  type ReplayPick,
} from "./gridTypes";

function PickList({ picks, side }: { picks: ReplayPick[]; side: "blue" | "red" }) {
  return (
    <ul className={"replay-picks " + side}>
      {picks.map((pick) => (
        <li key={pick.playerId + pick.championId}>
          <RoleIcon role={pick.role} />
          <span className="muted-inline">{pick.playerName}</span>
          <strong>{pick.championName}</strong>
        </li>
      ))}
    </ul>
  );
}

import { gridFetch } from "./judgeAccess";
import type { ReactNode } from "react";

export function SeriesReplayPanel({
  teams,
  loaded,
  judgeCode = "",
  locked = false,
  lockNotice,
  onFork,
}: {
  teams: GridTeamSummary[];
  loaded: boolean;
  judgeCode?: string;
  locked?: boolean;
  lockNotice?: ReactNode;
  onFork: (replay: ProSeriesReplay, fromGame: number) => void;
}) {
  const [teamId, setTeamId] = useState(CLOUD9_KIA_TEAM_ID);
  const [event, setEvent] = useState("");
  const [search, setSearch] = useState("");
  const [events, setEvents] = useState<string[]>([]);
  const [series, setSeries] = useState<ProSeriesSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [replay, setReplay] = useState<ProSeriesReplay | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (locked) return;
    gridFetch("/api/grid/teams", judgeCode)
      .then((response) => response.json())
      .then((payload: { events?: string[] }) => setEvents(payload.events ?? []))
      .catch(() => undefined);
  }, [judgeCode, locked]);

  useEffect(() => {
    if (locked) return;
    const params = new URLSearchParams();
    if (teamId) params.set("teamId", teamId);
    if (event) params.set("event", event);
    if (search) params.set("search", search);
    params.set("limit", "40");
    let cancelled = false;
    gridFetch("/api/grid/series?" + params.toString(), judgeCode)
      .then((response) => response.json())
      .then((payload: { total: number; series: ProSeriesSummary[] }) => {
        if (cancelled) return;
        setSeries(payload.series ?? []);
        setTotal(payload.total ?? 0);
        setSelectedId((current) => (current && payload.series?.some((entry) => entry.seriesId === current) ? current : payload.series?.[0]?.seriesId ?? null));
      })
      .catch(() => {
        if (!cancelled) setError("Could not load pro series");
      });
    return () => {
      cancelled = true;
    };
  }, [teamId, event, search, judgeCode, locked]);

  useEffect(() => {
    if (!selectedId || locked) {
      setReplay(null);
      return;
    }
    let cancelled = false;
    gridFetch("/api/grid/series/" + encodeURIComponent(selectedId), judgeCode)
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error("Replay unavailable"))))
      .then((payload: ProSeriesReplay) => {
        if (!cancelled) setReplay(payload);
      })
      .catch(() => {
        if (!cancelled) setReplay(null);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedId, judgeCode, locked]);

  if (locked) {
    return (
      <main className="replay-layout">
        {lockNotice}
        <section className="panel">
          <h2>Real Pro Series What-If Replay</h2>
          <p>
            Unlock with the judge access code above to browse real pro series (Cloud9 Kia first), inspect every game&apos;s picks and fork a
            What-If from any game.
          </p>
        </section>
      </main>
    );
  }

  if (!loaded) {
    return (
      <main className="replay-layout">
        <section className="panel">
          <h2>Real Pro Series What-If Replay</h2>
          <p>
            The official GRID starter dataset is not loaded on this server. Run <code>npm run sync:grid-data</code> to enable real Cloud9 Kia
            series replays. The Fearless Draft board keeps working on the Sample Pro Dataset.
          </p>
        </section>
      </main>
    );
  }

  const gameOne = replay?.games.find((game) => game.gameNumber === 1) ?? replay?.games[0];

  return (
    <main className="replay-layout">
      <section className="panel">
        <div className="panel-head">
          <h2>Real Pro Series What-If Replay</h2>
          <p>
            Load a real pro series from the official GRID starter dataset, inspect every game&apos;s picks and winner, then fork the Fearless
            board from any game with all prior real picks locked.
          </p>
        </div>
        <div className="filter-row">
          <label>
            Team
            <select value={teamId} onChange={(e) => setTeamId(e.target.value)}>
              <option value="">All pro teams · Cloud9 Kia first</option>
              {teams.map((team) => (
                <option key={team.teamId} value={team.teamId}>
                  {team.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Event
            <select value={event} onChange={(e) => setEvent(e.target.value)}>
              <option value="">All events</option>
              {events.map((entry) => (
                <option key={entry} value={entry}>
                  {entry}
                </option>
              ))}
            </select>
          </label>
          <label>
            Search
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Team, event or stage" aria-label="Search series" />
          </label>
        </div>
        {error && <p className="banner error">{error}</p>}
      </section>

      <div className="replay-grid">
        <section className="panel series-list" aria-label="Pro series list">
          <div className="panel-head">
            <h3>
              {series.length} of {total} series
            </h3>
          </div>
          <ul>
            {series.map((entry) => (
              <li key={entry.seriesId}>
                <button
                  type="button"
                  className={"series-item" + (entry.seriesId === selectedId ? " active" : "")}
                  onClick={() => setSelectedId(entry.seriesId)}
                >
                  <span className="series-teams">
                    <strong className={entry.winnerTeamId === entry.team1.teamId ? "winner" : ""}>{entry.team1.name}</strong>{" "}
                    <span className="series-score">{entry.score}</span>{" "}
                    <strong className={entry.winnerTeamId === entry.team2.teamId ? "winner" : ""}>{entry.team2.name}</strong>
                  </span>
                  <small>
                    {entry.format} · {entry.event}
                    {entry.stage ? " · " + entry.stage : ""} · {formatDate(entry.date)}
                    {entry.patches.length ? " · Patch " + entry.patches.join("/") : ""}
                  </small>
                </button>
              </li>
            ))}
          </ul>
        </section>

        <section className="panel replay-detail" aria-label="Series replay">
          {!replay && <p>Select a series to inspect it.</p>}
          {replay && (
            <>
              <div className="panel-head">
                <h2>
                  {replay.teams[0].name} {replay.score} {replay.teams[1].name}
                </h2>
                <p>
                  {replay.format} · {replay.event}
                  {replay.stage ? " · " + replay.stage : ""} · {formatDate(replay.date)} · Patch {replay.patches.join("/") || "—"} ·{" "}
                  {replay.gameCount} games
                </p>
                {replay.repeatedChampions.length > 0 && (
                  <p className="identity-line">Repeated across games in GRID data: {replay.repeatedChampions.join(", ")}</p>
                )}
              </div>
              <div className="replay-games">
                {replay.games.map((game) => (
                  <article key={game.gameNumber} className="replay-game">
                    <header>
                      <strong>Game {game.gameNumber}</strong>
                      <span className="muted-inline">Patch {game.patch || "—"}</span>
                      <span className={"winner-pill " + game.winner}>{game.winnerTeamName} won</span>
                      <button type="button" className="primary" onClick={() => onFork(replay, game.gameNumber)}>
                        Fork What-If from Game {game.gameNumber}
                      </button>
                    </header>
                    <div className="replay-sides">
                      <div>
                        <h4 className="blue-text">Blue · {game.blueTeamName}</h4>
                        <PickList picks={game.bluePicks} side="blue" />
                      </div>
                      <div>
                        <h4 className="red-text">Red · {game.redTeamName}</h4>
                        <PickList picks={game.redPicks} side="red" />
                      </div>
                    </div>
                  </article>
                ))}
              </div>
              {gameOne && replay.games.length < 5 && (
                <button type="button" onClick={() => onFork(replay, replay.games.length + 1)}>
                  Fork What-If after Game {replay.games.length} (next game)
                </button>
              )}
              <p className="pool-footnote">
                GRID metadata lists every player&apos;s champion per game; bans are not part of these tables, so prior-game ban slots stay
                empty. Bans never create Fearless lockouts.
              </p>
            </>
          )}
        </section>
      </div>
    </main>
  );
}
