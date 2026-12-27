/** Original TeemoStillOpen emblem: a blowgun aimed straight into the bullseye. */
export function BlowgunEmblem({ size = 46 }: { size?: number }) {
  return (
    <svg className="brand-emblem" width={size} height={size} viewBox="0 0 64 64" role="img" aria-label="Blowgun aiming at a bullseye">
      <rect width="64" height="64" rx="14" fill="#0b1220" stroke="rgba(56,189,248,0.35)" />
      <circle cx="41" cy="25" r="17" fill="#e8eef8" />
      <circle cx="41" cy="25" r="12.5" fill="#38bdf8" />
      <circle cx="41" cy="25" r="8" fill="#e8eef8" />
      <circle cx="41" cy="25" r="4" fill="#fb7185" />
      <path d="M6 58 L38.5 27.5" stroke="#34d399" strokeWidth="5" strokeLinecap="round" />
      <path d="M4.5 59.5 L10 54" stroke="#fbbf24" strokeWidth="7" strokeLinecap="round" />
      <path d="M36 30 L41 25" stroke="#fbbf24" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M33.5 24.5 L36.5 27.5" stroke="#fbbf24" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}
