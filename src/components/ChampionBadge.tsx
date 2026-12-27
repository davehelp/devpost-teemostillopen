import type { Champion } from "@/lib/types";

export function ChampionBadge({
  champion,
  lockedLabel,
  selected,
  disabled,
  compact,
  displayOnly,
  onClick,
}: {
  champion: Champion;
  lockedLabel?: string | null;
  selected?: boolean;
  disabled?: boolean;
  compact?: boolean;
  displayOnly?: boolean;
  onClick?: () => void;
}) {
  const className = [
    "champ-badge",
    compact ? "compact" : "",
    selected ? "selected" : "",
    disabled ? "disabled" : "",
    lockedLabel ? "locked" : "",
  ]
    .filter(Boolean)
    .join(" ");
  const fearlessLockMessage = lockedLabel
    ? `Picked in Game ${lockedLabel.slice(1)}, locked by Fearless`
    : undefined;

  const content = (
    <>
      <span className="champ-mark">{champion.short}</span>
      {!compact && <span className="champ-name">{champion.name}</span>}
      <span className={`dmg-pip dmg-${champion.damage.toLowerCase()}`}>{champion.damage}</span>
      {lockedLabel && <span className="lock-badge">{lockedLabel}</span>}
    </>
  );

  if (displayOnly) {
    return (
      <span
        className={className}
        style={{ ["--champ-hue" as string]: String(champion.hue) }}
        title={`${champion.name} · ${champion.damage} · ${champion.primaryRole}`}
      >
        {content}
      </span>
    );
  }

  return (
    <button
      type="button"
      className={className}
      style={{ ["--champ-hue" as string]: String(champion.hue) }}
      aria-label={fearlessLockMessage ? `${champion.name}. ${fearlessLockMessage}` : undefined}
      aria-disabled={lockedLabel ? true : undefined}
      data-tooltip={fearlessLockMessage}
      onClick={() => {
        if (disabled || lockedLabel) return;
        onClick?.();
      }}
      disabled={disabled && !lockedLabel}
      title={fearlessLockMessage ?? `${champion.name} · ${champion.damage} · ${champion.primaryRole}`}
    >
      {content}
    </button>
  );
}
