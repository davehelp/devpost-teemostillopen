import { describe, expect, it, vi } from "vitest";
import { handleDraftShortcut } from "../src/components/TeemoStillOpenApp";

type ShortcutContext = Parameters<typeof handleDraftShortcut>[1];

function makeEvent(overrides: {
  key?: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
  defaultPrevented?: boolean;
  target?: EventTarget | null;
} = {}): KeyboardEvent {
  return {
    key: "/",
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    defaultPrevented: false,
    target: null,
    preventDefault: vi.fn(),
    ...overrides,
  } as unknown as KeyboardEvent;
}

function makeContext(overrides: Partial<ShortcutContext> = {}): ShortcutContext {
  return {
    datasetLoaded: true,
    view: "draft",
    seriesComplete: false,
    onUndo: vi.fn(),
    focusSearch: vi.fn(),
    ...overrides,
  };
}

describe("draft room keyboard shortcuts", () => {
  it.each([
    { key: "z", ctrlKey: true },
    { key: "z", metaKey: true },
    { key: "Z", ctrlKey: true },
  ])("uses the existing undo action for Ctrl/Cmd+Z", (shortcut) => {
    const event = makeEvent(shortcut);
    const context = makeContext();

    expect(handleDraftShortcut(event, context)).toBe(true);
    expect(context.onUndo).toHaveBeenCalledOnce();
    expect(context.focusSearch).not.toHaveBeenCalled();
    expect(event.preventDefault).toHaveBeenCalledOnce();
  });

  it("focuses the champion search input for slash", () => {
    const event = makeEvent();
    const context = makeContext();

    expect(handleDraftShortcut(event, context)).toBe(true);
    expect(context.focusSearch).toHaveBeenCalledOnce();
    expect(context.onUndo).not.toHaveBeenCalled();
    expect(event.preventDefault).toHaveBeenCalledOnce();
  });

  it.each(["INPUT", "TEXTAREA", "SELECT"])("ignores shortcuts from %s elements", (tagName) => {
    const target = { tagName } as unknown as EventTarget;
    for (const shortcut of [{ key: "z", ctrlKey: true }, { key: "/" }]) {
      const event = makeEvent({ ...shortcut, target });
      const context = makeContext();

      expect(handleDraftShortcut(event, context)).toBe(false);
      expect(context.onUndo).not.toHaveBeenCalled();
      expect(context.focusSearch).not.toHaveBeenCalled();
      expect(event.preventDefault).not.toHaveBeenCalled();
    }
  });

  it("ignores shortcuts from contenteditable elements and their descendants", () => {
    const editable = { tagName: "DIV", isContentEditable: true } as unknown as EventTarget;
    const child = {
      tagName: "SPAN",
      closest: vi.fn(() => ({})),
    } as unknown as EventTarget;

    for (const target of [editable, child]) {
      const event = makeEvent({ key: "/", target });
      const context = makeContext();
      expect(handleDraftShortcut(event, context)).toBe(false);
      expect(context.focusSearch).not.toHaveBeenCalled();
      expect(event.preventDefault).not.toHaveBeenCalled();
    }
  });

  it.each([
    { key: "z" },
    { key: "z", ctrlKey: true, shiftKey: true },
    { key: "z", ctrlKey: true, altKey: true },
    { key: "z", ctrlKey: true, metaKey: true },
    { key: "/", ctrlKey: true },
    { key: "x", metaKey: true },
  ])("does not consume unrelated or modified keys", (shortcut) => {
    const event = makeEvent(shortcut);
    const context = makeContext();

    expect(handleDraftShortcut(event, context)).toBe(false);
    expect(context.onUndo).not.toHaveBeenCalled();
    expect(context.focusSearch).not.toHaveBeenCalled();
    expect(event.preventDefault).not.toHaveBeenCalled();
  });

  it("blocks undo for a completed series but keeps search available", () => {
    const context = makeContext({ seriesComplete: true });
    const undoEvent = makeEvent({ key: "z", ctrlKey: true });
    const searchEvent = makeEvent();

    expect(handleDraftShortcut(undoEvent, context)).toBe(false);
    expect(handleDraftShortcut(searchEvent, context)).toBe(true);
    expect(context.onUndo).not.toHaveBeenCalled();
    expect(context.focusSearch).toHaveBeenCalledOnce();
  });

  it.each([
    { view: "scout" as const, datasetLoaded: true },
    { view: "brief" as const, datasetLoaded: true },
    { view: "draft" as const, datasetLoaded: false },
  ])("scopes shortcuts to the loaded draft room", (scope) => {
    const event = makeEvent({ key: "z", ctrlKey: true });
    const context = makeContext(scope);

    expect(handleDraftShortcut(event, context)).toBe(false);
    expect(context.onUndo).not.toHaveBeenCalled();
    expect(event.preventDefault).not.toHaveBeenCalled();
  });

  it("leaves already-handled keyboard events alone", () => {
    const event = makeEvent({ key: "/", defaultPrevented: true });
    const context = makeContext();

    expect(handleDraftShortcut(event, context)).toBe(false);
    expect(context.focusSearch).not.toHaveBeenCalled();
  });
});