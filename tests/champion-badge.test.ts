import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ChampionBadge } from "../src/components/ChampionBadge";
import { getSampleDataset } from "../src/lib/data/sampleDataset";

const champion = getSampleDataset().champions[0];
if (!champion) throw new Error("missing sample champion");

describe("Fearless-locked champion badges", () => {
  it.each(["G1", "G2", "G3", "G4"])("exposes the Game %s lock explanation", (lockedLabel) => {
    const message = `Picked in Game ${lockedLabel.slice(1)}, locked by Fearless`;
    const markup = renderToStaticMarkup(
      createElement(ChampionBadge, { champion, lockedLabel }),
    );

    expect(markup).toContain(`aria-label="${champion.name}. ${message}"`);
    expect(markup).toContain(`title="${message}"`);
    expect(markup).toContain(`data-tooltip="${message}"`);
    expect(markup).toContain(`class="champ-badge locked"`);
    expect(markup).not.toContain(" disabled=");
  });

  it("keeps locked champions focusable and prevents their click action", () => {
    const onClick = vi.fn();
    const button = ChampionBadge({ champion, lockedLabel: "G2", onClick });
    const props = (button as unknown as {
      props: {
        "aria-disabled"?: boolean;
        disabled?: boolean;
        onClick?: () => void;
      };
    }).props;

    expect(props["aria-disabled"]).toBe(true);
    expect(props.disabled).toBeFalsy();
    props.onClick?.();
    expect(onClick).not.toHaveBeenCalled();
  });

  it("preserves native disabling for other unavailable champions", () => {
    const markup = renderToStaticMarkup(createElement(ChampionBadge, { champion, disabled: true }));

    expect(markup).toContain(" disabled=");
    expect(markup).not.toContain("aria-label=");
    expect(markup).not.toContain("data-tooltip=");
  });
});