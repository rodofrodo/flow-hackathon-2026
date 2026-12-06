import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  formatVehicleSummary,
  formatWantLabel,
  getAuthorDisplayName,
} from "../../../features/listings/listingHelpers.js";
import { isoToLocalInput, localInputToIso } from "../date.js";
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

describe("date helpers", () => {
  it("converts ISO timestamps and datetime-local strings reversibly", () => {
    assert.equal(isoToLocalInput(""), "");
    assert.equal(isoToLocalInput("not-a-date"), "");
    assert.equal(localInputToIso(""), null);
    assert.equal(localInputToIso("invalid"), null);

    const localStr = "2026-12-06T14:30";
    const iso = localInputToIso(localStr);
    assert.ok(iso);
    assert.equal(isoToLocalInput(iso), localStr);
  });
});

describe("listingHelpers", () => {
  it("formats want labels in Polish including capabilities lookup", () => {
    assert.equal(
      formatWantLabel({ want_type: "PART_CATEGORY", part_category: "TURBOCHARGER" }),
      "Turbosprężarki",
    );
    assert.equal(
      formatWantLabel({ want_type: "OEM", oem_normalized: "03L253010G" }),
      "OEM: 03L253010G",
    );
    assert.equal(
      formatWantLabel({ want_type: "CAPABILITY", capability_code: "REGEN_TURBO" }),
      "Regeneracja turbosprężarek",
    );
    assert.equal(
      formatWantLabel(
        { want_type: "CAPABILITY", capability_id: 7 },
        [{ id: 7, code: "DPF_CLEANING" }],
      ),
      "Czyszczenie i regeneracja DPF/FAP",
    );
  });

  it("builds vehicle summary and author display name", () => {
    assert.equal(
      formatVehicleSummary({
        vehicle_make: { name: "Volkswagen" },
        model_name: "Passat B7",
        engine_spec: "2.0 TDI",
        year_from: 2010,
        year_to: 2015,
      }),
      "Volkswagen · Passat B7 · 2.0 TDI · 2010–2015",
    );
    assert.equal(
      getAuthorDisplayName({ company_name: "TurboSilesia", display_name: "Marek" }),
      "TurboSilesia",
    );
    assert.equal(getAuthorDisplayName({ display_name: "Piotr" }), "Piotr");
  });
});
