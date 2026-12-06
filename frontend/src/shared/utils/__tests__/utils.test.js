import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { validateStrictWindow } from "../date.js";
import {
  formatGroszeToPln,
  getInitials,
  groszeToPlnInput,
  normalizeOemInput,
  plnToGrosze,
} from "../formatters.js";

describe("formatters", () => {
  it("computes initials for full names, single names, usernames, and empty fallback", () => {
    assert.equal(getInitials("Marek Kowalski", "marek_k"), "MK");
    assert.equal(getInitials("Anna", "anna_n"), "AN");
    assert.equal(getInitials("", "kacper_dev"), "KA");
    assert.equal(getInitials("", ""), "U");
  });

  it("formats grosze and parses PLN input cleanly", () => {
    assert.equal(formatGroszeToPln(25000), "250,00 zł");
    assert.equal(formatGroszeToPln(0), "0,00 zł");
    assert.equal(formatGroszeToPln(12345), "123,45 zł");

    assert.equal(plnToGrosze("250"), 25000);
    assert.equal(plnToGrosze("123,45"), 12345);
    assert.equal(plnToGrosze("99.9"), 9990);
    assert.equal(plnToGrosze(""), null);
    assert.equal(plnToGrosze("-10"), null);

    assert.equal(groszeToPlnInput(25000), "250");
    assert.equal(groszeToPlnInput(12345), "123,45");
    assert.equal(groszeToPlnInput(null), "");
  });

  it("normalizes OEM numbers", () => {
    assert.equal(normalizeOemInput("03L 253-016 T"), "03L253016T");
    assert.equal(normalizeOemInput("  "), "");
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
