import { describe, expect, it } from "vitest";
import { descendantIds, groupChoices, type GroupOption } from "./chart-model";

const o = (id: string, parentId: string | null, nature: string, isActive = true): GroupOption => ({
  id,
  parentId,
  name: id,
  nature,
  isActive,
  label: id,
});

// a (asset) > b > c ; a > d ; x (liability) ; y (asset, inactive)
const groups = [
  o("a", null, "asset"),
  o("b", "a", "asset"),
  o("c", "b", "asset"),
  o("d", "a", "asset"),
  o("x", null, "liability"),
  o("y", null, "asset", false),
];

describe("descendantIds", () => {
  it("finds every level below a group, not the group itself", () => {
    expect([...descendantIds(groups, "a")].sort()).toEqual(["b", "c", "d"]);
    expect([...descendantIds(groups, "b")]).toEqual(["c"]);
    expect(descendantIds(groups, "c").size).toBe(0);
  });

  it("terminates on a corrupt cycle", () => {
    const cyc = [o("p", "q", "asset"), o("q", "p", "asset")];
    expect([...descendantIds(cyc, "p")]).toEqual(["q"]);
  });
});

describe("groupChoices", () => {
  it("lists only active groups, in the given order", () => {
    expect(groupChoices(groups).map((g) => g.id)).toEqual(["a", "b", "c", "d", "x"]);
  });

  it("can restrict to one class and leave out a group and everything below it (a move must not create a cycle)", () => {
    const exclude = new Set(["b", ...descendantIds(groups, "b")]);
    expect(groupChoices(groups, { nature: "asset", exclude }).map((g) => g.id)).toEqual(["a", "d"]);
  });

  it("keeps the current choice even when it is inactive, so an unrelated edit does not move the item", () => {
    expect(groupChoices(groups, { nature: "asset", keep: "y" }).map((g) => g.id)).toEqual(["a", "b", "c", "d", "y"]);
  });
});
