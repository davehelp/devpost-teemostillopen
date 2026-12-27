"use client";

import { useState, type FormEvent } from "react";

export function JudgeAccessBar({
  onUnlock,
  message,
  context,
}: {
  onUnlock: (code: string) => Promise<boolean>;
  message?: string | null;
  context?: string;
}) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!code.trim() || busy) return;
    setBusy(true);
    try {
      const ok = await onUnlock(code.trim());
      if (ok) setCode("");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="judge-bar" aria-label="Judge access to the official GRID dataset">
      <div className="judge-bar-copy">
        <strong>
          <span aria-hidden="true">🔒</span> Judge Access — Official GRID Dataset
        </strong>
        <p>
          {context ? context + " " : ""}
          The public demo runs on the Sample Pro Dataset, in line with the GRID starter dataset license. Judges can enter their access code
          (or open <code>?judge=&lt;code&gt;</code>) to unlock the 728 real pro series, including 53 Cloud9 Kia series.
        </p>
        {message && (
          <p className="judge-bar-error" role="alert">
            {message}
          </p>
        )}
      </div>
      <form className="judge-bar-form" onSubmit={submit}>
        <input
          type="password"
          value={code}
          onChange={(event) => setCode(event.target.value)}
          placeholder="Judge access code"
          aria-label="Judge access code"
          autoComplete="off"
        />
        <button type="submit" className="primary" disabled={busy || !code.trim()}>
          {busy ? "Checking…" : "Unlock"}
        </button>
      </form>
    </section>
  );
}
