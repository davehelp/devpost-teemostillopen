import type { DraftActionType, Side } from "../types";

export interface DraftStep {
  step: number;
  side: Side;
  type: DraftActionType;
  phase: "Ban Phase 1" | "Pick Phase 1" | "Ban Phase 2" | "Pick Phase 2";
  slot: number;
}

/** Standard competitive 20-action draft order. */
export const DRAFT_ORDER: DraftStep[] = [
  { step: 1, side: "blue", type: "ban", phase: "Ban Phase 1", slot: 1 },
  { step: 2, side: "red", type: "ban", phase: "Ban Phase 1", slot: 1 },
  { step: 3, side: "blue", type: "ban", phase: "Ban Phase 1", slot: 2 },
  { step: 4, side: "red", type: "ban", phase: "Ban Phase 1", slot: 2 },
  { step: 5, side: "blue", type: "ban", phase: "Ban Phase 1", slot: 3 },
  { step: 6, side: "red", type: "ban", phase: "Ban Phase 1", slot: 3 },
  { step: 7, side: "blue", type: "pick", phase: "Pick Phase 1", slot: 1 },
  { step: 8, side: "red", type: "pick", phase: "Pick Phase 1", slot: 1 },
  { step: 9, side: "red", type: "pick", phase: "Pick Phase 1", slot: 2 },
  { step: 10, side: "blue", type: "pick", phase: "Pick Phase 1", slot: 2 },
  { step: 11, side: "blue", type: "pick", phase: "Pick Phase 1", slot: 3 },
  { step: 12, side: "red", type: "pick", phase: "Pick Phase 1", slot: 3 },
  { step: 13, side: "red", type: "ban", phase: "Ban Phase 2", slot: 4 },
  { step: 14, side: "blue", type: "ban", phase: "Ban Phase 2", slot: 4 },
  { step: 15, side: "red", type: "ban", phase: "Ban Phase 2", slot: 5 },
  { step: 16, side: "blue", type: "ban", phase: "Ban Phase 2", slot: 5 },
  { step: 17, side: "red", type: "pick", phase: "Pick Phase 2", slot: 4 },
  { step: 18, side: "blue", type: "pick", phase: "Pick Phase 2", slot: 4 },
  { step: 19, side: "blue", type: "pick", phase: "Pick Phase 2", slot: 5 },
  { step: 20, side: "red", type: "pick", phase: "Pick Phase 2", slot: 5 },
];

export function currentStep(actionCount: number): DraftStep | null {
  if (actionCount < 0 || actionCount >= DRAFT_ORDER.length) return null;
  return DRAFT_ORDER[actionCount];
}

export function isDraftComplete(actionCount: number): boolean {
  return actionCount >= DRAFT_ORDER.length;
}
