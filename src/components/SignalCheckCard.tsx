"use client";

import { useEffect, useState } from "react";
import { gridFetch } from "./judgeAccess";

export interface SignalCheckPayload {
  loaded: boolean;
  definition: string;
  gamesConsidered: number;
  seriesConsidered: number;
  decidedGames: number;
  decidedSeries: number;
  tiedGames: number;
  advantage: { teamGames: number; wins: number; winRate: number | null };
  disadvantage: { teamGames: number; wins: number; winRate: number | null };
  byGameNumber: Array<{ gameNumber: number; decidedGames: number; advantageWins: number; advantageWinRate: number | null; tiedGames: number }>;
  verdict: string;
}

/** Empirical Signal Check (GRID Pro Games 3–5): real measured win rates, never estimated. */
export function SignalCheckCard({ judgeCode = "", enabled = true }: { judgeCode?: string; enabled?: boolean }) {
  const [data, setData] = useState<SignalCheckPayload | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    gridFetch("/api/grid/signal-check", judgeCode)
      .then((response) => (response.ok ? (response.json() as Promise<SignalCheckPayload>) : null))
      .then((payload) => {
        if (!cancelled) setData(payload && payload.loaded ? payload : null);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [judgeCode, enabled]);

  if (!enabled || !data) return null;
  const fmt = (value: number | null) => (value === null ? "—" : value.toFixed(1) + "%");

  return (
    <section className="panel signal-check" aria-label="Empirical Signal Check on GRID pro games 3 to 5">
      <div className="panel-head">
        <h3>Empirical Signal Check (GRID Pro Games 3–5)</h3>
        <p>{data.definition}</p>
      </div>
      <div className="signal-grid">
        <div className="signal-stat advantage">
          <small>Comfort Reserve Advantage won</small>
          <strong>{fmt(data.advantage.winRate)}</strong>
          <small className="muted-inline">
            {data.advantage.wins} / {data.advantage.teamGames} decided games
          </small>
        </div>
        <div className="signal-stat">
          <small>Comfort Reserve Disadvantage won</small>
          <strong>{fmt(data.disadvantage.winRate)}</strong>
          <small className="muted-inline">
            {data.disadvantage.wins} / {data.disadvantage.teamGames} decided games
          </small>
        </div>
        <div className="signal-stat">
          <small>Sample</small>
          <strong>n = {data.decidedGames}</strong>
          <small className="muted-inline">
            decided games · {data.decidedSeries} series · {data.tiedGames} ties excluded ({data.gamesConsidered} games from Game 3 on)
          </small>
        </div>
      </div>
      {data.byGameNumber.length > 0 && (
        <p className="signal-by-game muted-inline">
          Advantage win rate by game:{" "}
          {data.byGameNumber
            .map((entry) => "G" + entry.gameNumber + " " + fmt(entry.advantageWinRate) + " (n=" + entry.decidedGames + ")")
            .join(" · ")}
        </p>
      )}
      <p className="signal-verdict">{data.verdict}</p>
    </section>
  );
}
