import { describe, expect, it } from "vitest";
import type { Idea } from "./ideas";
import { applyStatuses } from "./status";

const idea = (key: string): Idea => ({ key, kind: "wait", title: key, impact: 100, impactNote: "", why: "", details: [] });
const ideas = [idea("a"), idea("b"), idea("c"), idea("d")];

describe("applyStatuses", () => {
  it("shows everything when nothing was set aside", () => {
    expect(applyStatuses(ideas, [], "2026-12-02").shown.map((i) => i.key)).toEqual(["a", "b", "c", "d"]);
  });

  it("hides done, dismissed and still-snoozed ideas, and says why", () => {
    const r = applyStatuses(
      ideas,
      [
        { key: "a", status: "done", snoozedUntil: null },
        { key: "b", status: "dismissed", snoozedUntil: null },
        { key: "c", status: "snoozed", snoozedUntil: "2026-12-20" },
      ],
      "2026-12-02",
    );
    expect(r.shown.map((i) => i.key)).toEqual(["d"]);
    expect(r.hidden.map((h) => [h.idea.key, h.status])).toEqual([["a", "done"], ["b", "dismissed"], ["c", "snoozed"]]);
    expect(r.hidden[2].snoozedUntil).toBe("2026-12-20");
  });

  it("brings a snoozed idea back once its date has come", () => {
    const stored = [{ key: "c", status: "snoozed" as const, snoozedUntil: "2026-12-02" }];
    expect(applyStatuses(ideas, stored, "2026-12-02").shown.map((i) => i.key)).toContain("c");
    expect(applyStatuses(ideas, stored, "2026-12-01").shown.map((i) => i.key)).not.toContain("c");
  });

  it("ignores a stored status for an idea that no longer exists", () => {
    const r = applyStatuses([idea("a")], [{ key: "gone", status: "dismissed", snoozedUntil: null }], "2026-12-02");
    expect(r.shown).toHaveLength(1);
    expect(r.hidden).toEqual([]);
  });
});
