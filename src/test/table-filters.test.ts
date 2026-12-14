import { describe, expect, it } from "vitest";
import { defaultFilterKeys, resolveFilterKeys } from "@/lib/tableFilters";

describe("tableFilters", () => {
  it("defaults the dashboard distribution to segment, método and configuración", () => {
    expect(defaultFilterKeys("dashboard.distribution")).toEqual([
      "segment",
      "resolution_method",
      "configuration_id",
    ]);
  });

  it("uses the configured keys and ignores ones the catalog no longer offers", () => {
    expect(
      resolveFilterKeys("dashboard.distribution", {
        "dashboard.distribution": ["origin", "channel", "gone"],
      }),
    ).toEqual(["origin", "channel"]);
  });

  it("an empty list hides every filter, an absent entry shows the defaults", () => {
    expect(resolveFilterKeys("queue", { queue: [] })).toEqual([]);
    expect(resolveFilterKeys("queue", {})).toEqual(["segment", "rules"]);
    expect(resolveFilterKeys("unknown-table", undefined)).toEqual([]);
  });
});
