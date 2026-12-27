import type { RolePoolDropoff } from "@/lib/types";
import { ROLE_LABEL } from "@/lib/types";
import { RoleIcon } from "./RoleIcon";

export function DropoffChart({ rows }: { rows: RolePoolDropoff[] }) {
  return (
    <div className="dropoff-chart">
      {rows.map((row) => (
        <div key={row.role} className={`dropoff-row ${row.cliff ? "cliff" : ""}`}>
          <div className="dropoff-role">
            <RoleIcon role={row.role} />
            <span>{ROLE_LABEL[row.role]}</span>
            {row.cliff && <em>Comfort cliff</em>}
          </div>
          <div className="dropoff-bars">
            <div className="bar-track">
              <span className="bar early" style={{ width: `${Math.round(row.earlyComfortRate * 100)}%` }} />
              <small>
                G1–2 comfort-pick rate {Math.round(row.earlyComfortRate * 100)}% · {row.earlyUnique} unique · n = {row.earlyGames}
              </small>
            </div>
            <div className="bar-track">
              <span className="bar fearless" style={{ width: `${Math.round(row.fearlessComfortRate * 100)}%` }} />
              <small>
                G3–5 comfort-pick rate {Math.round(row.fearlessComfortRate * 100)}% · {row.fearlessUnique} unique · n = {row.fearlessGames}
              </small>
            </div>
          </div>
          {row.pocketPicks.length > 0 && (
            <p className="pocket-alert">Pocket-pick alert: {row.pocketPicks.join(", ")}</p>
          )}
        </div>
      ))}
    </div>
  );
}
