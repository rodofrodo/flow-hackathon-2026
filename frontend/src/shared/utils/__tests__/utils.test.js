import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildListingsSearchParams,
  countAdvancedFilters,
  DEFAULT_FEED_FILTERS,
  formatCashDeltaHint,
  formatVehicleSummary,
  formatWantLabel,
  getAuthorDisplayName,
  getMatchScoreTone,
  hasAnyActiveFilter,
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

  it("formats Stage 2 match tones and cash delta hints", () => {
    assert.equal(getMatchScoreTone(82), "high");
    assert.equal(getMatchScoreTone(50), "mid");
    assert.equal(getMatchScoreTone(25), "low");

    assert.equal(formatCashDeltaHint(null, "NONE"), "");
    assert.equal(formatCashDeltaHint(0, "NONE"), "Równa wartość — bez dopłaty PLN");
    assert.equal(
      formatCashDeltaHint(95000, "PROPOSER"),
      "Szac. dopłata z Twojej strony: ~950,00 zł",
    );
    assert.equal(
      formatCashDeltaHint(40000, "LISTING_AUTHOR"),
      "Szac. dopłata dla Ciebie: ~400,00 zł",
    );
  });

  it("builds query parameters and counts Stage 2 filters accurately", () => {
    assert.equal(countAdvancedFilters(DEFAULT_FEED_FILTERS), 0);
    assert.equal(hasAnyActiveFilter(DEFAULT_FEED_FILTERS), false);

    const guestParams = buildListingsSearchParams(
      { ...DEFAULT_FEED_FILTERS, sort: "MATCH", excludeMine: true, year: "1800" },
      { user: null, page: 1, pageSize: 10 },
    );
    assert.equal(guestParams.sort, "NEWEST");
    assert.equal(guestParams.exclude_mine, null);
    assert.equal(guestParams.year, null);
    assert.equal(guestParams.lat, null);

    const authFilters = {
      ...DEFAULT_FEED_FILTERS,
      q: " 03L253010G ",
      b2bOnly: true,
      partCategory: "TURBOCHARGER",
      year: "2012",
      maxDistanceKm: "50",
      excludeMine: true,
    };
    assert.equal(countAdvancedFilters(authFilters), 3);
    assert.equal(hasAnyActiveFilter(authFilters), true);

    const authParams = buildListingsSearchParams(authFilters, {
      user: { id: 2, location_lat: 50.2945, location_lng: 18.6714 },
      page: 2,
      pageSize: 10,
    });
    assert.equal(authParams.q, "03L253010G");
    assert.equal(authParams.account_type, "BUSINESS");
    assert.equal(authParams.part_category, "TURBOCHARGER");
    assert.equal(authParams.year, 2012);
    assert.equal(authParams.max_distance_km, 50);
    assert.equal(authParams.lat, 50.2945);
    assert.equal(authParams.lng, 18.6714);
    assert.equal(authParams.exclude_mine, true);
    assert.equal(authParams.sort, "MATCH");
    assert.equal(authParams.page, 2);
  });
});
