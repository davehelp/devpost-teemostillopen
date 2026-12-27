"use client";

import type { DraftDebtReport, SideDebt } from "@/lib/draft/draftDebt";

function pct(value: number): string {
  return Math.round(value * 100) + "%";
}

function DebtMeter({ debt }: { debt: SideDebt }) {
  return (
    <div className={"debt-card " + debt.side}>
      <div className="debt-top">
        <span>
          {debt.side === "blue" ? "Blue" : "Red"} · {debt.teamName}
        </span>
        <span className={"debt-level level-" + debt.level}>{debt.level}</span>
      </div>
      <div className="debt-score">
        <strong>{debt.debtScore}</strong>
        <span>/ 100 draft debt</span>
      </div>
      <div className="debt-track" aria-hidden="true">
        <span className={"level-" + debt.level} style={{ width: debt.debtScore + "%" }} />
      </div>
      <dl className="debt-stats">
        <div>
          <dt>Proven pool left</dt>
          <dd>
            {debt.provenLeft}/{debt.provenTotal}
          </dd>
        </div>
        <div>
          <dt>Comfort core left</dt>
          <dd>
            {debt.top3Left}/{debt.top3Total}
          </dd>
        </div>
        <div>
          <dt>Pool burned</dt>
          <dd>{pct(debt.burnedShare)}</dd>
        </div>
      </dl>
      <span className={"stance stance-" + debt.stance}>
        {debt.stance === "force" ? "Force early" : debt.stance === "protect" ? "Protect for late games" : "Balanced"}
      </span>
    </div>
  );
}

function CollapseCurve({ report }: { report: DraftDebtReport }) {
  const width = 520;
  const height = 190;
  const padL = 34;
  const padR = 14;
  const padT = 14;
  const padB = 28;
  const maxY = Math.max(5, ...report.blue.curve, ...report.red.curve);
  const x = (game: number) => padL + ((game - 1) / 4) * (width - padL - padR);
  const y = (value: number) => padT + (1 - value / maxY) * (height - padT - padB);
  const path = (curve: number[]) => curve.map((value, index) => (index === 0 ? "M" : "L") + x(index + 1).toFixed(1) + " " + y(value).toFixed(1)).join(" ");
  const ticks = [0, Math.round(maxY / 2), Math.ceil(maxY)];
  return (
    <svg className="collapse-curve" viewBox={"0 0 " + width + " " + height} role="img" aria-label="Pool collapse curve, Games 1 to 5">
      {ticks.map((tick) => (
        <g key={tick}>
          <line x1={padL} x2={width - padR} y1={y(tick)} y2={y(tick)} stroke="rgba(148,163,184,0.18)" />
          <text x={padL - 6} y={y(tick) + 4} textAnchor="end" className="curve-label">
            {tick}
          </text>
        </g>
      ))}
      {[1, 2, 3, 4, 5].map((game) => (
        <g key={game}>
          {game === report.gameNumber && (
            <rect x={x(game) - 16} y={padT - 6} width={32} height={height - padT - padB + 12} rx={6} fill="rgba(56,189,248,0.08)" />
          )}
          <text x={x(game)} y={height - 8} textAnchor="middle" className="curve-label">
            G{game}
          </text>
        </g>
      ))}
      <path d={path(report.blue.curve)} fill="none" stroke="#38bdf8" strokeWidth={3} strokeLinejoin="round" />
      <path d={path(report.red.curve)} fill="none" stroke="#fb7185" strokeWidth={3} strokeLinejoin="round" />
      {report.blue.curve.map((value, index) => (
        <circle key={"b" + index} cx={x(index + 1)} cy={y(value)} r={index + 1 > report.gamesCompleted + 1 ? 3 : 5} fill="#38bdf8" />
      ))}
      {report.red.curve.map((value, index) => (
        <circle key={"r" + index} cx={x(index + 1)} cy={y(value)} r={index + 1 > report.gamesCompleted + 1 ? 3 : 5} fill="#fb7185" />
      ))}
    </svg>
  );
}

export function DraftDebtPanel({
  report,
  poolSourceLabel,
  controls,
}: {
  report: DraftDebtReport;
  poolSourceLabel: string;
  controls?: React.ReactNode;
}) {
  return (
    <section className="panel debt-panel" aria-label="Bo5 Draft Debt">
      <div className="panel-head debt-head">
        <div>
          <h2>Bo5 Draft Debt &amp; Series Traps</h2>
          <p>
            How much proven champion pool each side has burned versus the games still owed in the Bo5. Pools: {poolSourceLabel}. Game{" "}
            {report.gameNumber} · {report.gamesLeft} game{report.gamesLeft === 1 ? "" : "s"} left · {report.fearlessLocked} Fearless lockouts.
          </p>
        </div>
        {controls}
      </div>
      <div className="debt-grid">
        <DebtMeter debt={report.blue} />
        <div className="curve-card">
          <div className="debt-top">
            <span>Pool Collapse Curve · proven picks left at the start of each game</span>
          </div>
          <CollapseCurve report={report} />
          <p className="pool-footnote">
            Solid points: actual Fearless lockouts. Small points: projection from each side&apos;s observed burn rate.{" "}
            <span className="legend blue">■ {report.blue.teamName}</span> <span className="legend red">■ {report.red.teamName}</span>
          </p>
        </div>
        <DebtMeter debt={report.red} />
      </div>
      <div className="trap-list">
        {report.traps.map((trap) => (
          <article key={trap.id} className={"trap-card stance-" + trap.stance}>
            <strong>{trap.title}</strong>
            <p>{trap.detail}</p>
          </article>
        ))}
      </div>
      <div className="table-wrap">
        <table className="debt-players">
          <thead>
            <tr>
              <th>Side</th>
              <th>Player</th>
              <th>Proven left</th>
              <th>Comfort core left</th>
              <th>G1 → G5 proven left</th>
            </tr>
          </thead>
          <tbody>
            {[report.blue, report.red].flatMap((side) =>
              side.players.map((player) => (
                <tr key={side.side + player.playerId}>
                  <td>
                    <span className={"side-dot " + side.side} /> {side.teamName}
                  </td>
                  <td>
                    {player.handle} <small className="muted-inline">{player.role}</small>
                  </td>
                  <td>
                    {player.provenLeft}/{player.provenTotal}
                  </td>
                  <td className={player.top3Total > 0 && player.top3Left === 0 ? "danger-text" : ""}>
                    {player.top3Left}/{player.top3Total}
                  </td>
                  <td className="muted-inline">{player.curve.join(" → ")}</td>
                </tr>
              )),
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
