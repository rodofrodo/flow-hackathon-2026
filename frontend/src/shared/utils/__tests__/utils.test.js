import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { validateStrictWindow } from "../date.js";
import {
  buildListingItemsPayload,
  calculateSkillPoints,
  estimateSkillsBonus,
  getInitials,
  mapListingItemsToSelector,
} from "../formatters.js";

describe("formatters", () => {
  it("computes initials for full names, single names, usernames, and empty fallback", () => {
    assert.equal(getInitials("Marek Kowalski", "marek_k"), "MK");
    assert.equal(getInitials("Anna", "anna_n"), "AN");
    assert.equal(getInitials("", "kacper_dev"), "KA");
    assert.equal(getInitials("", ""), "U");
  });

  it("calculates skill points and estimates bonus ignoring muted skills", () => {
    assert.equal(calculateSkillPoints(100, 3), 66);
    const catalog = [
      { id: 201, base_market_points: 60 },
      { id: 203, base_market_points: 50 },
    ];
    const skills = [
      { catalog_item_id: 201, proficiency_level: 4, is_active: true },
      { catalog_item_id: 203, proficiency_level: 5, is_active: false },
    ];
    assert.equal(estimateSkillsBonus(skills, catalog), 53);
  });

  it("maps listing items using quantity_value or string fallback and builds payload", () => {
    const mapped = mapListingItemsToSelector([
      { id: 101, name: "Maliny", quantity_value: 8, unit: "kg", type: "PRODUCE", weight: 1.0 },
      { id: 201, name: "Elektryka", quantity: "2 godz.", type: "SKILL", weight: 1.5 },
    ]);
    assert.deepEqual(mapped, [
      { catalog_item_id: 101, name: "Maliny", type: "PRODUCE", unit: "kg", quantity: 8, weight: 1.0 },
      { catalog_item_id: 201, name: "Elektryka", type: "SKILL", unit: "godz.", quantity: 2, weight: 1.5 },
    ]);

    const payload = buildListingItemsPayload([mapped[0]], [mapped[1]]);
    assert.deepEqual(payload, [
      { catalog_item_id: 101, direction: "OFFERING", quantity: 8, unit: "kg", weight: 1.0 },
      { catalog_item_id: 201, direction: "WANTING", quantity: 2, unit: "godz.", weight: 1.5 },
    ]);
  });
});

describe("validateStrictWindow", () => {
  it("always allows FLEXIBLE mode", () => {
    const res = validateStrictWindow("FLEXIBLE", "", "");
    assert.equal(res.valid, true);
  });

  it("rejects missing, past, or inverted windows in STRICT mode", () => {
    const now = new Date("2026-12-05T12:00:00").getTime();

    const missing = validateStrictWindow("STRICT", "", "", now);
    assert.equal(missing.valid, false);
    assert.equal(missing.message.type, "warn");

    const past = validateStrictWindow("STRICT", "2026-12-05T10:00", "2026-12-05T14:00", now);
    assert.equal(past.valid, false);
    assert.equal(past.message.type, "error");

    const inverted = validateStrictWindow("STRICT", "2026-12-05T16:00", "2026-12-05T14:00", now);
    assert.equal(inverted.valid, false);
    assert.equal(inverted.message.type, "error");
  });

  it("accepts a valid future STRICT window", () => {
    const now = new Date("2026-12-05T12:00:00").getTime();
    const valid = validateStrictWindow("STRICT", "2026-12-05T14:00", "2026-12-05T17:00", now);
    assert.equal(valid.valid, true);
    assert.equal(valid.message.type, "ok");
  });
});
