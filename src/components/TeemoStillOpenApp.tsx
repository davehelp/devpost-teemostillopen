"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ChampionBadge } from "./ChampionBadge";
import { DropoffChart } from "./DropoffChart";
import { RoleIcon } from "./RoleIcon";
import { WinRateSparkline } from "./WinRateSparkline";
import { ComfortCliffPanel } from "./ComfortCliffPanel";
import { DraftDebtPanel } from "./DraftDebtPanel";
import { SeriesReplayPanel } from "./SeriesReplayPanel";
import { JudgeAccessBar } from "./JudgeAccessBar";
import { BlowgunEmblem } from "./BlowgunEmblem";
import { SignalCheckCard } from "./SignalCheckCard";
import { teemoStatus } from "@/lib/draft/teemoStatus";
import { consumeJudgeCodeFromUrl, gridFetch, storeJudgeCode } from "./judgeAccess";
import { CLOUD9_KIA_TEAM_ID, type GridStatus, type GridTeamSummary, type ProSeriesReplay, type TeamComfortCliff } from "./gridTypes";
import { computeDraftDebt, teamPoolFromProfile, type TeamPool } from "@/lib/draft/draftDebt";
import { forkReplayAtGame } from "@/lib/draft/replayFork";
import { applyPreset, SERIES_PRESETS, type PresetId } from "@/lib/draft/presets";
import {
  assignRole,
  availableChampions,
  bansForSide,
  commitCurrentGame,
  draftProgressLabel,
  isSeriesComplete,
  picksForSide,
  applyAction,
  resetCurrentGame,
  swapSides,
  undoAction,
} from "@/lib/draft/engine";
import { fearlessLockedChampions, lockedBadge, remainingComfortGauges } from "@/lib/draft/fearless";
import { currentStep, DRAFT_ORDER, isDraftComplete } from "@/lib/draft/order";
import { briefToMarkdown, buildPrepBrief } from "@/lib/export/brief";
import { recommendNextActions } from "@/lib/model/recommend";
import { championTendencies, howToWinCards, rolePoolDropoff, type ScoutFilters } from "@/lib/model/scouting";
import { evaluateWinRate, formatWinRate, momentumSeries } from "@/lib/model/winrate";
import type { Role, SeriesDraftState, Side, StudioDataset } from "@/lib/types";
import { ROLE_LABEL, ROLES } from "@/lib/types";

type ViewId = "draft" | "cliff" | "replay" | "scout" | "brief";

interface ForkContext {
  replay: ProSeriesReplay;
  fromGame: number;
  lockedChampions: number;
  labels: Record<string, string>;
}

type DraftShortcutContext = {
  datasetLoaded: boolean;
  view: ViewId;
  seriesComplete: boolean;
  onUndo: () => void;
  focusSearch: () => void;
};

function isEditableTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== "object") return false;
  const element = target as EventTarget & {
    closest?: (selectors: string) => unknown;
    isContentEditable?: boolean;
    tagName?: string;
  };
  const tagName = element.tagName?.toUpperCase();
  return (
    tagName === "INPUT" ||
    tagName === "TEXTAREA" ||
    tagName === "SELECT" ||
    Boolean(element.isContentEditable || element.closest?.('[contenteditable]:not([contenteditable="false"])'))
  );
}

export function handleDraftShortcut(event: KeyboardEvent, context: DraftShortcutContext): boolean {
  if (
    event.defaultPrevented ||
    !context.datasetLoaded ||
    context.view !== "draft" ||
    isEditableTarget(event.target)
  ) {
    return false;
  }

  if (event.key === "/" && !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey) {
    event.preventDefault();
    context.focusSearch();
    return true;
  }

  if (
    event.key.toLowerCase() === "z" &&
    event.ctrlKey !== event.metaKey &&
    !event.altKey &&
    !event.shiftKey &&
    !context.seriesComplete
  ) {
    event.preventDefault();
    context.onUndo();
    return true;
  }

  return false;
}

function downloadFile(filename: string, contents: string, type: string) {
  const blob = new Blob([contents], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function TeemoStillOpenApp() {
  const championSearchRef = useRef<HTMLInputElement>(null);
  const [dataset, setDataset] = useState<StudioDataset | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<ViewId>("draft");
  const [series, setSeries] = useState<SeriesDraftState>(() => applyPreset("fresh-g1"));
  const [roleFilter, setRoleFilter] = useState<Role | "all">("all");
  const [query, setQuery] = useState("");
  const [hoverStep, setHoverStep] = useState<number | null>(null);
  const [filters, setFilters] = useState<ScoutFilters>({
    teamId: "cloud9",
    patch: "all",
    side: "all",
    stage: "all",
  });
  const seriesComplete = isSeriesComplete(series);
  const [gridStatus, setGridStatus] = useState<GridStatus | null>(null);
  const [gridTeams, setGridTeams] = useState<GridTeamSummary[]>([]);
  const [cliffCache, setCliffCache] = useState<Record<string, TeamComfortCliff>>({});
  const [debtBluePoolId, setDebtBluePoolId] = useState(CLOUD9_KIA_TEAM_ID);
  const [debtRedPoolId, setDebtRedPoolId] = useState("");
  const [fork, setFork] = useState<ForkContext | null>(null);
  const [judgeReady, setJudgeReady] = useState(false);
  const [judgeCode, setJudgeCode] = useState("");
  const [judgeMessage, setJudgeMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/dataset")
      .then(async (response) => {
        if (!response.ok) throw new Error("Failed to load studio dataset");
        return response.json() as Promise<StudioDataset>;
      })
      .then((payload) => {
        if (!cancelled) setDataset(payload);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Dataset load failed");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    setJudgeCode(consumeJudgeCodeFromUrl());
    setJudgeReady(true);
  }, []);

  useEffect(() => {
    if (!judgeReady) return;
    gridFetch("/api/status", judgeCode)
      .then((response) => response.json() as Promise<GridStatus>)
      .then((payload) => setGridStatus(payload))
      .catch(() => undefined);
    gridFetch("/api/grid/teams", judgeCode)
      .then((response) => (response.ok ? response.json() : { teams: [] }))
      .then((payload: { teams?: GridTeamSummary[] }) => {
        setGridTeams(payload.teams ?? []);
        const rival =
          (payload.teams ?? []).find((team) => team.teamId !== CLOUD9_KIA_TEAM_ID && /LYON/i.test(team.name)) ??
          (payload.teams ?? []).find((team) => team.teamId !== CLOUD9_KIA_TEAM_ID);
        if (rival) setDebtRedPoolId((current) => current || rival.teamId);
      })
      .catch(() => undefined);
  }, [judgeReady, judgeCode]);

  useEffect(() => {
    if (!judgeReady) return;
    const ids = [debtBluePoolId, debtRedPoolId].filter((id) => id && !cliffCache[id]);
    if (ids.length === 0) return;
    let cancelled = false;
    Promise.all(
      ids.map((id) =>
        gridFetch("/api/grid/comfort-cliff?teamId=" + encodeURIComponent(id), judgeCode)
          .then((response) => (response.ok ? (response.json() as Promise<TeamComfortCliff>) : null))
          .catch(() => null),
      ),
    ).then((results) => {
      if (cancelled) return;
      setCliffCache((current) => {
        const next = { ...current };
        results.forEach((cliff, index) => {
          if (cliff) next[ids[index]] = cliff;
        });
        return next;
      });
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debtBluePoolId, debtRedPoolId, judgeReady, judgeCode]);

  useEffect(() => {
    if (!dataset || view !== "draft") return;
    const handleKeyDown = (event: KeyboardEvent) => {
      handleDraftShortcut(event, {
        datasetLoaded: true,
        view,
        seriesComplete,
        onUndo: () => setSeries((current) => undoAction(current)),
        focusSearch: () => championSearchRef.current?.focus(),
      });
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [dataset, seriesComplete, view]);

  const championMap = useMemo(() => {
    return new Map((dataset?.champions ?? []).map((champion) => [champion.id, champion]));
  }, [dataset]);

  const snapshot = dataset ? evaluateWinRate(series, dataset) : null;
  const momentum = dataset ? momentumSeries(series, dataset) : [];
  const recommendations = dataset ? recommendNextActions(series, dataset, 5) : [];
  const step = currentStep(series.actions.length);
  const locked = fearlessLockedChampions(series);
  const blueTeam = dataset?.teams.find((team) => team.id === series.blueTeamId);
  const redTeam = dataset?.teams.find((team) => team.id === series.redTeamId);
  const blueGauges = blueTeam ? remainingComfortGauges(blueTeam, series) : [];
  const redGauges = redTeam ? remainingComfortGauges(redTeam, series) : [];
  const tendencies = dataset ? championTendencies(dataset, filters) : [];
  const dropoff = dataset ? rolePoolDropoff(dataset, filters.teamId, filters.patch) : [];
  const cards = dataset ? howToWinCards(dataset, filters) : [];
  const brief = dataset ? buildPrepBrief(series, dataset, filters) : null;

  const champLabel = (id: string) => championMap.get(id)?.name ?? id;
  function poolFor(poolId: string, boardTeamId: string): TeamPool | null {
    const cliff = cliffCache[poolId];
    if (cliff?.pool?.players?.length) return cliff.pool;
    const boardTeam = dataset?.teams.find((team) => team.id === boardTeamId);
    return boardTeam ? teamPoolFromProfile(boardTeam, champLabel) : null;
  }
  const bluePool = poolFor(debtBluePoolId, series.blueTeamId);
  const redPool = poolFor(debtRedPoolId, series.redTeamId);
  const debtReport = bluePool && redPool ? computeDraftDebt(series, bluePool, redPool) : null;
  const poolSourceLabel =
    bluePool && redPool
      ? bluePool.teamName + " vs " + redPool.teamName + " · " + (bluePool.source === "grid-starter" || redPool.source === "grid-starter" ? "real GRID comfort pools" : "Sample Pro Dataset comfort pools")
      : "";

  function handleFork(replay: ProSeriesReplay, fromGame: number) {
    const gameOne = replay.games.find((game) => game.gameNumber === 1) ?? replay.games[0];
    if (!gameOne) return;
    const blueIsC9 = /cloud9/i.test(gameOne.blueTeamName);
    const redIsC9 = /cloud9/i.test(gameOne.redTeamName);
    const gameOneBlue = blueIsC9 ? "cloud9" : redIsC9 ? "north-circuit" : "cloud9";
    const gameOneRed = gameOneBlue === "cloud9" ? "north-circuit" : "cloud9";
    const result = forkReplayAtGame(replay, fromGame, gameOneBlue, gameOneRed);
    setSeries(result.state);
    setFork({
      replay,
      fromGame: result.fromGame,
      lockedChampions: result.lockedChampions,
      labels: {
        [gameOneBlue]: gameOne.blueTeamName,
        [gameOneRed]: gameOne.redTeamName,
      },
    });
    if (gridStatus?.gridStarterLoaded) {
      const blueRealId = gameOne.blueTeamId;
      const redRealId = gameOne.redTeamId;
      setDebtBluePoolId(result.state.blueTeamId === gameOneBlue ? blueRealId : redRealId);
      setDebtRedPoolId(result.state.blueTeamId === gameOneBlue ? redRealId : blueRealId);
    }
    setView("draft");
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const visibleChampions = (dataset?.champions ?? []).filter((champion) => {
    if (roleFilter !== "all" && !champion.roles.includes(roleFilter)) return false;
    if (query && !champion.name.toLowerCase().includes(query.toLowerCase())) return false;
    return true;
  });

  function champName(id: string) {
    return championMap.get(id)?.name ?? id;
  }

  function teamName(id: string) {
    if (fork?.labels[id]) return fork.labels[id];
    return dataset?.teams.find((team) => team.id === id)?.name ?? id;
  }

  function onChampionClick(championId: string) {
    if (!dataset) return;
    try {
      setSeries((current) => applyAction(current, championId, dataset.champions));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Illegal draft action");
    }
  }

  if (!dataset) {
    return (
      <main className="boot-screen">
        <div className="boot-card">
          <p className="eyebrow">TeemoStillOpen</p>
          <h1>Loading the coaching studio</h1>
          <p>{error ?? "Pulling the sample pro dataset or live GRID feed…"}</p>
        </div>
      </main>
    );
  }

  const teemo = teemoStatus(series, dataset?.champions ?? []);

  const gridLocked = gridStatus?.gridAccessMode === "judge-gated" && !gridStatus.gridAuthorized;
  const gridJudgeUnlocked = gridStatus?.gridAccessMode === "judge-gated" && Boolean(gridStatus.gridAuthorized);

  async function unlockJudgeAccess(code: string): Promise<boolean> {
    try {
      const response = await gridFetch("/api/status", code);
      const payload = (await response.json()) as GridStatus;
      if (payload.gridAccessMode === "judge-gated" && !payload.gridAuthorized) {
        setJudgeMessage("That judge access code is not valid.");
        return false;
      }
      storeJudgeCode(code);
      setCliffCache({});
      setJudgeMessage(null);
      setJudgeCode(code);
      return true;
    } catch {
      setJudgeMessage("Could not verify the judge access code. Please retry.");
      return false;
    }
  }

  function lockJudgeAccess() {
    storeJudgeCode("");
    setCliffCache({});
    setGridTeams([]);
    setJudgeMessage(null);
    setJudgeCode("");
  }

  const judgeBar = gridLocked ? <JudgeAccessBar onUnlock={unlockJudgeAccess} message={judgeMessage} /> : null;

  const sourceClass =
    dataset.meta.source === "grid" ? "badge live" : dataset.meta.source === "grid-fallback" ? "badge warn" : "badge sample";

  return (
    <div className="studio">
      <header className="topbar">
        <div className="brand">
          <BlowgunEmblem />
          <div>
            <p className="eyebrow">Fearless Draft &amp; Macro Scouting War Room — Because by Game 5, Teemo might actually be open.</p>
            <h1>TeemoStillOpen</h1>
          </div>
        </div>
        <div className="topbar-meta">
          <span className={sourceClass}>{dataset.meta.sourceLabel}</span>
          {gridStatus?.gridStarterLoaded && !gridLocked && !gridJudgeUnlocked && (
            <span className="badge live" title="Official GRID starter dataset: valid pro LoL series">
              GRID Starter · {gridStatus.series} series · {gridStatus.games} games · {gridStatus.cloud9Series} Cloud9 Kia
            </span>
          )}
          {gridLocked && (
            <span className="badge judge-locked" title="Official GRID data is judge-gated on this deployment. Public demo runs on the Sample Pro Dataset.">
              🔒 GRID · Judge access
            </span>
          )}
          {gridJudgeUnlocked && (
            <>
              <span className="badge judge-unlocked" title="Official GRID starter dataset unlocked with the judge access code">
                Official GRID · Judge Unlocked · {gridStatus?.series} series · {gridStatus?.cloud9Series} Cloud9 Kia
              </span>
              <button type="button" className="judge-lock-btn" onClick={lockJudgeAccess} title="Forget the judge code in this tab">
                Lock
              </button>
            </>
          )}
          <span
            className={"badge teemo-status" + (teemo.locked ? " locked" : "")}
            title="Champions still available: not Fearless-locked from earlier games and not banned or picked in the current game."
            aria-live="polite"
          >
            {teemo.label}
          </span>
          <span className="badge mute">Patch {dataset.meta.patchFocus}</span>
          <span className="badge mute">{seriesComplete ? "Series complete" : `Game ${series.gameNumber} / 5`}</span>
        </div>
        <nav className="view-nav" aria-label="Studio views">
          {(
            [
              ["draft", "Fearless Draft Board & Draft Debt"],
              ["cliff", "Comfort Cliff Scouting"],
              ["replay", "Real Pro Series What-If Replay"],
              ["scout", "Macro Scouting"],
              ["brief", "Prep Brief"],
            ] as Array<[ViewId, string]>
          ).map(([id, label]) => (
            <button key={id} type="button" className={view === id ? "active" : ""} onClick={() => setView(id)}>
              {label}
            </button>
          ))}
        </nav>
      </header>

      {error && (
        <div className="banner error" role="alert">
          {error}
          <button type="button" onClick={() => setError(null)}>
            Dismiss
          </button>
        </div>
      )}

      <p className="disclaimer">{dataset.meta.disclaimer}</p>
      {dataset.meta.gridDetail && <p className="disclaimer">{dataset.meta.gridDetail}</p>}

      {view === "draft" && (
        <main className="draft-layout">
          {fork && (
            <section className="panel fork-banner" aria-label="What-If fork">
              <div>
                <p className="eyebrow">What-If Replay · real GRID series</p>
                <strong>
                  {fork.replay.teams[0].name} {fork.replay.score} {fork.replay.teams[1].name}
                </strong>{" "}
                <span className="muted-inline">
                  {fork.replay.event} · forked from Game {fork.fromGame} · {fork.lockedChampions} real picks Fearless-locked from earlier games
                </span>
              </div>
              <div className="series-controls">
                <button type="button" onClick={() => setView("replay")}>
                  Back to replay
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFork(null);
                    setSeries(applyPreset("fresh-g1"));
                  }}
                >
                  Exit What-If
                </button>
              </div>
            </section>
          )}
          <section className="panel presets">
            <div className="panel-head">
              <h2>Bo5 Fearless series</h2>
              <p>1-click presets load prior-game lockouts so Games 3–5 pressure is visible immediately.</p>
            </div>
            <div className="preset-row">
              {SERIES_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  className="preset-btn"
                  onClick={() => {
                    const gameOne = series.completedGames.find((game) => game.gameNumber === 1);
                    const gameOneBlue = gameOne?.blueTeamId ?? series.blueTeamId;
                    const gameOneRed = gameOne?.redTeamId ?? series.redTeamId;
                    setSeries(applyPreset(preset.id as PresetId, gameOneBlue, gameOneRed));
                  }}
                >
                  <strong>{preset.label}</strong>
                  <span>{preset.detail}</span>
                </button>
              ))}
            </div>
            <div className="series-controls">
              <label>
                Blue team
                <select
                  value={series.blueTeamId}
                  onChange={(event) =>
                    setSeries(applyPreset("fresh-g1", event.target.value, series.redTeamId === event.target.value ? "north-circuit" : series.redTeamId))
                  }
                >
                  {dataset.teams.map((team) => (
                    <option key={team.id} value={team.id}>
                      {team.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Red team
                <select
                  value={series.redTeamId}
                  onChange={(event) =>
                    setSeries(applyPreset("fresh-g1", series.blueTeamId === event.target.value ? "cloud9" : series.blueTeamId, event.target.value))
                  }
                >
                  {dataset.teams.map((team) => (
                    <option key={team.id} value={team.id}>
                      {team.name}
                    </option>
                  ))}
                </select>
              </label>
              <button type="button" disabled={seriesComplete} onClick={() => setSeries((current) => swapSides(current))}>
                Swap Blue / Red
              </button>
              <button
                type="button"
                title="Undo (Ctrl+Z / Cmd+Z)"
                disabled={seriesComplete}
                onClick={() => setSeries((current) => undoAction(current))}
              >
                Undo
              </button>
              <button type="button" disabled={seriesComplete} onClick={() => setSeries((current) => resetCurrentGame(current))}>
                Reset game
              </button>
              <button
                type="button"
                className="primary"
                disabled={!isDraftComplete(series.actions.length) || seriesComplete}
                onClick={() => {
                  try {
                    setSeries((current) => commitCurrentGame(current));
                  } catch (err) {
                    setError(err instanceof Error ? err.message : "Could not lock game");
                  }
                }}
              >
                {seriesComplete ? "Series complete" : "Lock game & advance"}
              </button>
            </div>
            <ol className="game-track">
              {[1, 2, 3, 4, 5].map((gameNumber) => {
                const done = series.completedGames.find((game) => game.gameNumber === gameNumber);
                return (
                  <li key={gameNumber} className={done ? "done" : series.gameNumber === gameNumber ? "current" : ""}>
                    <strong>G{gameNumber}</strong>
                    <span>{done ? `${done.bluePicks.length + done.redPicks.length} picks locked` : series.gameNumber === gameNumber ? "Live draft" : "Upcoming"}</span>
                  </li>
                );
              })}
            </ol>
          </section>

          <section className="board-grid">
            <aside className="panel side-panel blue">
              <h2>Blue · {teamName(series.blueTeamId)}</h2>
              <SideBoard
                side="blue"
                series={series}
                champName={champName}
                championMap={championMap}
                disabled={seriesComplete}
                onAssign={(championId, role) => setSeries((current) => assignRole(current, championId, role))}
              />
              <ComfortGauges gauges={blueGauges} champName={champName} />
            </aside>

            <section className="panel draft-center">
              <div className="panel-head">
                <h2>{draftProgressLabel(series)}</h2>
                <p>
                  Step {Math.min(series.actions.length + 1, 20)} of 20 · {locked.size} Fearless lockouts
                </p>
              </div>
              <div className="step-strip">
                {DRAFT_ORDER.map((draftStep) => {
                  const action = series.actions[draftStep.step - 1];
                  return (
                    <div
                      key={draftStep.step}
                      className={`step-pip ${draftStep.side} ${action ? "filled" : ""} ${step?.step === draftStep.step ? "current" : ""}`}
                      title={`${draftStep.phase} · ${draftStep.side} ${draftStep.type}`}
                    >
                      {action ? champName(action.championId).slice(0, 3) : draftStep.step}
                    </div>
                  );
                })}
              </div>
              <div className="pool-toolbar">
                <input
                  ref={championSearchRef}
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search champions"
                  aria-label="Search champions"
                  title="Search champions (/)"
                />
                <div className="role-filters">
                  <button type="button" className={roleFilter === "all" ? "active" : ""} onClick={() => setRoleFilter("all")}>
                    All
                  </button>
                  {ROLES.map((role) => (
                    <button
                      key={role}
                      type="button"
                      className={roleFilter === role ? "active" : ""}
                      onClick={() => setRoleFilter(role)}
                    >
                      <RoleIcon role={role} />
                      {ROLE_LABEL[role]}
                    </button>
                  ))}
                </div>
              </div>
              <div className="champ-grid">
                {visibleChampions.map((champion) => {
                  const lock = lockedBadge(series, champion.id);
                  const used = series.actions.some((action) => action.championId === champion.id);
                  return (
                    <ChampionBadge
                      key={champion.id}
                      champion={champion}
                      lockedLabel={lock}
                      disabled={used || !step}
                      onClick={() => onChampionClick(champion.id)}
                    />
                  );
                })}
              </div>
              <p className="pool-footnote">
                {seriesComplete
                  ? "Series complete. All champions picked in Games 1–5 stay locked."
                  : `Available now: ${availableChampions(series, dataset.champions).length} champions. Fearless lockouts stay visible with G1–G4 badges and cannot be banned or picked.`}
              </p>
            </section>

            <aside className="panel side-panel red">
              <h2>Red · {teamName(series.redTeamId)}</h2>
              <SideBoard
                side="red"
                series={series}
                champName={champName}
                championMap={championMap}
                disabled={seriesComplete}
                onAssign={(championId, role) => setSeries((current) => assignRole(current, championId, role))}
              />
              <ComfortGauges gauges={redGauges} champName={champName} />
            </aside>
          </section>

          <section className="analytics-grid">
            <article className="panel">
              <div className="panel-head">
                <h2>Live win-rate estimator</h2>
                <p>Recalculated on every ban and pick.</p>
              </div>
              {snapshot && (
                <div className="wr-hero">
                  <div>
                    <span>Blue</span>
                    <strong>{formatWinRate(snapshot.blueWinRate)}</strong>
                  </div>
                  <div className="wr-bar" aria-hidden="true">
                    <span style={{ width: `${snapshot.blueWinRate * 100}%` }} />
                  </div>
                  <div>
                    <span>Red</span>
                    <strong>{formatWinRate(snapshot.redWinRate)}</strong>
                  </div>
                </div>
              )}
              <WinRateSparkline
                points={momentum}
                activeStep={hoverStep ?? series.actions.length}
                onHover={setHoverStep}
              />
              <p className="spark-caption">
                {(momentum.find((point) => point.step === (hoverStep ?? series.actions.length)) ?? snapshot)?.label}
              </p>
            </article>

            <article className="panel">
              <div className="panel-head">
                <h2>Coach-readable factors</h2>
                <p>Every factor carries an explicit sample-size badge.</p>
              </div>
              <div className="factor-list">
                {snapshot?.factors.map((factor) => (
                  <div key={factor.id} className="factor-card">
                    <div className="factor-top">
                      <strong>{factor.label}</strong>
                      <span className="n-badge">{factor.sample.label}</span>
                    </div>
                    <p>{factor.summary}</p>
                    <small>
                      Blue {(factor.blue * 100).toFixed(1)} · Red {(factor.red * 100).toFixed(1)} · delta{" "}
                      {(factor.delta * 100).toFixed(1)}
                    </small>
                  </div>
                ))}
              </div>
            </article>

            <article className="panel">
              <div className="panel-head">
                <h2>Recommended next {step?.type ?? "actions"}</h2>
                <p>Ranked by predicted win-rate delta for the side on the clock.</p>
              </div>
              <div className="recommend-list">
                {recommendations.map((entry) => {
                  const champion = championMap.get(entry.championId);
                  if (!champion) return null;
                  return (
                    <button
                      key={entry.championId}
                      type="button"
                      className="recommend-card"
                      onClick={() => onChampionClick(entry.championId)}
                    >
                      <ChampionBadge champion={champion} compact displayOnly />
                      <div>
                        <strong>
                          {entry.type} {champion.name}
                        </strong>
                        <p>{entry.rationale}</p>
                        <span className="n-badge">{entry.sample.label}</span>
                      </div>
                    </button>
                  );
                })}
                {recommendations.length === 0 && (
                  <p>{seriesComplete ? "Series complete." : "Draft complete. Lock the game to carry Fearless picks forward."}</p>
                )}
              </div>
            </article>
          </section>

          {judgeBar}
          <SignalCheckCard judgeCode={judgeCode} enabled={Boolean(gridStatus?.gridStarterLoaded) && !gridLocked} />
          {debtReport && (
            <DraftDebtPanel
              report={debtReport}
              poolSourceLabel={poolSourceLabel}
              controls={
                gridTeams.length > 0 ? (
                  <div className="filter-row debt-controls">
                    <label>
                      Blue pool
                      <select value={debtBluePoolId} onChange={(event) => setDebtBluePoolId(event.target.value)}>
                        {gridTeams.map((team) => (
                          <option key={team.teamId} value={team.teamId}>
                            {team.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Red pool
                      <select value={debtRedPoolId} onChange={(event) => setDebtRedPoolId(event.target.value)}>
                        {gridTeams.map((team) => (
                          <option key={team.teamId} value={team.teamId}>
                            {team.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                ) : undefined
              }
            />
          )}
        </main>
      )}

      {view === "cliff" && (
        <ComfortCliffPanel
          teams={gridTeams}
          loaded={Boolean(gridStatus?.gridStarterLoaded)}
          judgeCode={judgeCode}
          locked={gridLocked}
          lockNotice={judgeBar}
          signalCheck={<SignalCheckCard judgeCode={judgeCode} enabled={Boolean(gridStatus?.gridStarterLoaded) && !gridLocked} />}
          onUseForDraftDebt={(teamId, opponentId) => {
            setDebtBluePoolId(teamId);
            if (opponentId) setDebtRedPoolId(opponentId);
            setView("draft");
          }}
        />
      )}

      {view === "replay" && <SeriesReplayPanel
          teams={gridTeams}
          loaded={Boolean(gridStatus?.gridStarterLoaded)}
          judgeCode={judgeCode}
          locked={gridLocked}
          lockNotice={judgeBar}
          onFork={handleFork}
        />}

      {view === "scout" && (
        <main className="scout-layout">
          <section className="panel">
            <div className="panel-head">
              <h2>Automated macro scouting</h2>
              <p>Self-scout Cloud9 or open a rival book. Filters recompute every chart.</p>
            </div>
            <div className="filter-row">
              <label>
                Team
                <select
                  value={filters.teamId}
                  onChange={(event) => setFilters((current) => ({ ...current, teamId: event.target.value }))}
                >
                  {dataset.teams.map((team) => (
                    <option key={team.id} value={team.id}>
                      {team.name}
                      {team.id === "cloud9" ? " · self-scout" : ""}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Patch
                <select
                  value={filters.patch}
                  onChange={(event) => setFilters((current) => ({ ...current, patch: event.target.value }))}
                >
                  <option value="all">All patches</option>
                  {dataset.meta.patches.map((patch) => (
                    <option key={patch} value={patch}>
                      {patch}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Side
                <select
                  value={filters.side}
                  onChange={(event) => setFilters((current) => ({ ...current, side: event.target.value as Side | "all" }))}
                >
                  <option value="all">All</option>
                  <option value="blue">Blue</option>
                  <option value="red">Red</option>
                </select>
              </label>
              <label>
                Series stage
                <select
                  value={filters.stage}
                  onChange={(event) =>
                    setFilters((current) => ({ ...current, stage: event.target.value as ScoutFilters["stage"] }))
                  }
                >
                  <option value="all">All games</option>
                  <option value="early">Games 1–2</option>
                  <option value="fearless">Fearless Games 3–5</option>
                </select>
              </label>
            </div>
            <p className="identity-line">{dataset.teams.find((team) => team.id === filters.teamId)?.identity}</p>
          </section>

          <section className="panel">
            <div className="panel-head">
              <h2>Repeating pick / ban tendencies</h2>
              <p>Presence, win rate, blind-pick rate, and target-ban vulnerability.</p>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Champion</th>
                    <th>Presence</th>
                    <th>Win rate</th>
                    <th>Blind-pick</th>
                    <th>Target-ban</th>
                    <th>Sample</th>
                  </tr>
                </thead>
                <tbody>
                  {tendencies.slice(0, 14).map((row) => (
                    <tr key={row.championId}>
                      <td>{champName(row.championId)}</td>
                      <td>
                        <Meter value={row.presence} />
                        {Math.round(row.presence * 100)}%
                      </td>
                      <td>
                        {Math.round(row.winRate * 100)}%
                        <small className="muted-inline"> · {row.picks} picks</small>
                      </td>
                      <td>{Math.round(row.blindPickRate * 100)}%</td>
                      <td>{Math.round(row.targetBanRate * 100)}%</td>
                      <td>
                        <span className="n-badge">n = {row.games} games</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="panel">
            <div className="panel-head">
              <h2>Fearless Games 3–5 adaptation</h2>
              <p>Side-by-side comfort-pick rate per role for Games 1–2 versus Games 3–5, with comfort cliffs and pocket-pick alerts.</p>
            </div>
            <DropoffChart
              rows={dropoff.map((row) => ({
                ...row,
                pocketPicks: row.pocketPicks.map((championId) => champName(championId)),
              }))}
            />
            <p className="pool-footnote table-scroll-hint">On narrow screens, swipe the tendency table sideways to see blind-pick, target-ban, and sample columns.</p>
          </section>

          <section className="card-grid">
            {cards.map((card) => (
              <article key={card.id} className="panel how-card">
                <div className="factor-top">
                  <h3>{card.title}</h3>
                  <span className="n-badge">{card.sample.label}</span>
                </div>
                <strong>{card.metric}</strong>
                <p>{card.detail}</p>
                <ul>
                  {card.checklist.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </article>
            ))}
          </section>
        </main>
      )}

      {view === "brief" && brief && (
        <main className="brief-layout">
          <section className="panel">
            <div className="panel-head">
              <h2>Exportable coach prep brief</h2>
              <p>One click writes the current Fearless series state and scouting summary.</p>
            </div>
            <div className="series-controls">
              <button
                type="button"
                className="primary"
                onClick={() => downloadFile("teemostillopen-prep-brief.md", briefToMarkdown(brief, dataset), "text/markdown")}
              >
                Export Markdown
              </button>
              <button
                type="button"
                onClick={() => downloadFile("teemostillopen-prep-brief.json", JSON.stringify(brief, null, 2), "application/json")}
              >
                Export JSON
              </button>
            </div>
            <pre className="brief-preview">{briefToMarkdown(brief, dataset)}</pre>
          </section>
        </main>
      )}
    </div>
  );
}

function SideBoard({
  side,
  series,
  champName,
  championMap,
  disabled,
  onAssign,
}: {
  side: Side;
  series: SeriesDraftState;
  champName: (id: string) => string;
  championMap: Map<string, { id: string; name: string; short: string; hue: number; damage: string; primaryRole: Role }>;
  disabled: boolean;
  onAssign: (championId: string, role: Role) => void;
}) {
  const picks = picksForSide(series, side);
  const bans = bansForSide(series, side);
  return (
    <div className="side-board">
      <h3>Bans</h3>
      <div className="slot-row">
        {Array.from({ length: 5 }).map((_, index) => (
          <span key={`${side}-ban-${index}`} className="slot ban">
            {bans[index] ? champName(bans[index].championId) : "—"}
          </span>
        ))}
      </div>
      <h3>Picks & roles</h3>
      <div className="pick-stack">
        {picks.map((pick) => {
          const champion = championMap.get(pick.championId);
          return (
            <div key={pick.championId} className="pick-row">
              <span
                className="mini-mark"
                style={{ ["--champ-hue" as string]: String(champion?.hue ?? 200) }}
              >
                {champion?.short ?? "???"}
              </span>
              <strong>{champName(pick.championId)}</strong>
              <select
                value={series.roleByChampion[pick.championId] ?? pick.role ?? "mid"}
                onChange={(event) => onAssign(pick.championId, event.target.value as Role)}
                aria-label={`Assign role for ${champName(pick.championId)}`}
                disabled={disabled}
              >
                {ROLES.map((role) => (
                  <option key={role} value={role}>
                    {ROLE_LABEL[role]}
                  </option>
                ))}
              </select>
            </div>
          );
        })}
        {picks.length === 0 && <p className="empty-slot">No picks yet</p>}
      </div>
    </div>
  );
}

function ComfortGauges({
  gauges,
  champName,
}: {
  gauges: ReturnType<typeof remainingComfortGauges>;
  champName: (id: string) => string;
}) {
  return (
    <div className="gauge-stack">
      <h3>Remaining comfort pool</h3>
      {gauges.map((gauge) => (
        <div key={gauge.playerId} className={`gauge ${gauge.pinched ? "pinched" : ""}`}>
          <div className="gauge-top">
            <span>
              <RoleIcon role={gauge.role} /> {gauge.handle}
            </span>
            <strong>
              {gauge.remaining}/{gauge.total}
            </strong>
          </div>
          <div className="gauge-track">
            <span style={{ width: `${gauge.total ? (gauge.remaining / gauge.total) * 100 : 0}%` }} />
          </div>
          {gauge.pinched && <em>Pinched · {gauge.remainingIds.map(champName).join(", ") || "no comfort left"}</em>}
        </div>
      ))}
    </div>
  );
}

function Meter({ value }: { value: number }) {
  return (
    <span className="meter" aria-hidden="true">
      <span style={{ width: `${Math.round(value * 100)}%` }} />
    </span>
  );
}
