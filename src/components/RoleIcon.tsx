import type { Role } from "@/lib/types";

const PATHS: Record<Role, string> = {
  top: "M12 3 L20 8 V16 L12 21 L4 16 V8 Z",
  jungle: "M12 2 L15 9 L22 9 L16.5 13.5 L18.5 21 L12 16.8 L5.5 21 L7.5 13.5 L2 9 L9 9 Z",
  mid: "M12 2 L21 12 L12 22 L3 12 Z",
  bot: "M4 7 H20 V11 H16 V17 H8 V11 H4 Z",
  support: "M12 3 C16 3 19 6 19 10 C19 15 12 21 12 21 C12 21 5 15 5 10 C5 6 8 3 12 3 Z",
};

export function RoleIcon({ role, size = 16 }: { role: Role; size?: number }) {
  return (
    <svg
      className={`role-icon role-${role}`}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <path d={PATHS[role]} fill="currentColor" />
    </svg>
  );
}
