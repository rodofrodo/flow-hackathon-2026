import { useMemo, useState } from "react";
import { CAPABILITY_CODE_LABELS } from "../../config/constants.js";
import { proposalsApi } from "../../services/api/index.js";
import { Modal } from "../../shared/ui/index.js";
import { formatGroszeToPln } from "../../shared/utils/index.js";
import { getAuthorDisplayName } from "../listings/listingHelpers.js";

const SETTLEMENT_MODE_OPTIONS = [
  { key: "BARTER_WITH_CASH", label: "Wymiana z dopłatą PLN" },
  { key: "BARTER_ONLY", label: "Tylko czysta wymiana" },
  { key: "CASH_ONLY", label: "Tylko gotówka (PLN)" },
];

export default function ProposeExchangeModal({
  listing,
  existingProposal = null,
  myListings = [],
  myCapabilities = { capabilities: [] },
  onClose,
  onSuccess,
}) {
  const isEdit = Boolean(existingProposal);
  const targetTitle = listing?.title || existingProposal?.listing?.title || "Ogłoszenie";
  const targetSettlement =
    listing?.settlement_mode ||
    existingProposal?.listing?.settlement_mode ||
    "BARTER_WITH_CASH";
  const isBarterOnlyListing = targetSettlement === "BARTER_ONLY";
  const isCashOnlyListing = targetSettlement === "CASH_ONLY";
  const isSettlementLocked = isBarterOnlyListing || isCashOnlyListing;

  const activeMyListings = useMemo(
    () =>
      (myListings || []).filter(
        (item) =>
          item.status === "ACTIVE" &&
          item.id !== (listing?.id || existingProposal?.listing_id),
      ),
    [myListings, listing?.id, existingProposal?.listing_id],
  );

  const activeCapabilities = useMemo(
    () => (myCapabilities?.capabilities || []).filter((cap) => cap.is_active !== false),
    [myCapabilities?.capabilities],
  );
  const showCapabilitySelect =
    activeCapabilities.length > 0 || Boolean(existingProposal?.offered_capability_id);

  const [offerMode, setOfferMode] = useState(() => {
    if (existingProposal?.offered_listing_id) return "listing";
    if (existingProposal?.offered_capability_id) return "capability";
    return "custom";
  });

  const [offeredListingId, setOfferedListingId] = useState(
    existingProposal?.offered_listing_id ? String(existingProposal.offered_listing_id) : "",
  );
  const [offeredCapabilityId, setOfferedCapabilityId] = useState(
    existingProposal?.offered_capability_id
      ? String(existingProposal.offered_capability_id)
      : "",
  );
  const [offeredSummary, setOfferedSummary] = useState(
    existingProposal?.offered_summary || "",
  );
  const [settlementMode, setSettlementMode] = useState(
    isBarterOnlyListing
      ? "BARTER_ONLY"
      : isCashOnlyListing
        ? "CASH_ONLY"
        : existingProposal?.settlement_mode || "BARTER_WITH_CASH",
  );
  const [cashPln, setCashPln] = useState(() => {
    if (existingProposal) {
      return existingProposal.cash_adjustment_grosze > 0
        ? (existingProposal.cash_adjustment_grosze / 100).toFixed(2)
        : "0";
    }
    if (isCashOnlyListing && listing?.estimated_value_grosze > 0) {
      return (listing.estimated_value_grosze / 100).toFixed(2);
    }
    if (
      !isBarterOnlyListing &&
      listing?.estimated_cash_delta_grosze > 0 &&
      listing?.cash_payer_hint &&
      listing.cash_payer_hint !== "NONE"
    ) {
      return (listing.estimated_cash_delta_grosze / 100).toFixed(2);
    }
    return "0";
  });
  const [cashPayer, setCashPayer] = useState(() => {
    if (existingProposal) return existingProposal.cash_payer || "NONE";
    if (isCashOnlyListing) return "PROPOSER";
    if (
      !isBarterOnlyListing &&
      listing?.estimated_cash_delta_grosze > 0 &&
      listing?.cash_payer_hint &&
      listing.cash_payer_hint !== "NONE"
    ) {
      return listing.cash_payer_hint;
    }
    return "NONE";
  });
  const [initialMessage, setInitialMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const parsedGrosze = useMemo(() => {
    if (settlementMode === "BARTER_ONLY") return 0;
    const normalized = String(cashPln || "0").replace(",", ".").trim();
    const num = Number(normalized);
    if (!Number.isFinite(num) || num < 0) return NaN;
    return Math.round(num * 100);
  }, [cashPln, settlementMode]);

  function handleOfferModeChange(nextMode) {
    setError("");
    setOfferMode(nextMode);
    if (nextMode === "listing" && !offeredListingId && activeMyListings.length === 1) {
      setOfferedListingId(String(activeMyListings[0].id));
    }
    if (nextMode === "capability" && !offeredCapabilityId && activeCapabilities.length === 1) {
      setOfferedCapabilityId(String(activeCapabilities[0].capability_id));
    }
  }

  function handleSettlementChange(nextMode) {
    setSettlementMode(nextMode);
    if (nextMode === "BARTER_ONLY") {
      setCashPln("0");
      setCashPayer("NONE");
    } else if (nextMode === "CASH_ONLY") {
      setCashPayer("PROPOSER");
      if ((!cashPln || cashPln === "0") && targetValueGrosze > 0) {
        setCashPln((targetValueGrosze / 100).toFixed(2));
      }
    } else if (cashPayer === "NONE" && parsedGrosze > 0) {
      setCashPayer("PROPOSER");
    }
  }

  function handleCashChange(nextVal) {
    setCashPln(nextVal);
    const num = Number(String(nextVal || "0").replace(",", ".").trim());
    if (Number.isFinite(num) && num > 0 && cashPayer === "NONE") {
      setCashPayer("PROPOSER");
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");

    const cleanSummary = offeredSummary.trim();
    let cleanListingId = null;
    let cleanCapId = null;

    if (settlementMode !== "CASH_ONLY") {
      if (offerMode === "listing") {
        cleanListingId = offeredListingId ? Number(offeredListingId) : null;
        if (!cleanListingId) {
          setError("Wybierz własne ogłoszenie z listy albo przełącz na „Wpisz własną ofertę”.");
          return;
        }
      } else if (offerMode === "capability") {
        cleanCapId = offeredCapabilityId ? Number(offeredCapabilityId) : null;
        if (!cleanCapId) {
          setError("Wybierz specjalizację warsztatu albo przełącz na „Wpisz własną ofertę”.");
          return;
        }
      } else if (cleanSummary.length < 3) {
        setError("Wpisz, co oferujesz w zamian (minimum 3 znaki).");
        return;
      }
    }

    if (Number.isNaN(parsedGrosze)) {
      setError("Podaj poprawną kwotę w PLN (np. 250 lub 250.00).");
      return;
    }

    if (settlementMode === "CASH_ONLY" && parsedGrosze <= 0) {
      setError("Dla rozliczenia gotówkowego podaj kwotę większą niż 0 zł.");
      return;
    }

    const effectivePayer =
      settlementMode === "CASH_ONLY"
        ? "PROPOSER"
        : parsedGrosze === 0
          ? "NONE"
          : cashPayer === "NONE"
            ? "PROPOSER"
            : cashPayer;

    const payload = {
      offered_listing_id: cleanListingId,
      offered_capability_id: cleanCapId,
      offered_summary: settlementMode === "CASH_ONLY" ? "" : cleanSummary,
      settlement_mode: settlementMode,
      cash_adjustment_grosze: parsedGrosze,
      cash_payer: effectivePayer,
    };

    if (!isEdit && initialMessage.trim()) {
      payload.initial_message = initialMessage.trim();
    }

    setSubmitting(true);
    try {
      const saved = isEdit
        ? await proposalsApi.updateProposal(existingProposal.id, payload)
        : await proposalsApi.createProposal(listing.id, payload);
      onSuccess?.(saved);
    } catch (err) {
      setError(err.message || "Nie udało się zapisać propozycji wymiany.");
    } finally {
      setSubmitting(false);
    }
  }

  const targetValueGrosze =
    listing?.estimated_value_grosze ?? existingProposal?.listing?.estimated_value_grosze ?? 0;
  const authorLabel = listing?.author
    ? getAuthorDisplayName(listing.author)
    : existingProposal?.listing_author
      ? getAuthorDisplayName(existingProposal.listing_author)
      : "";
  const modalSubtitle = [
    targetTitle,
    targetValueGrosze > 0 ? `Wartość orientacyjna: ${formatGroszeToPln(targetValueGrosze)}` : "",
    authorLabel,
  ]
    .filter(Boolean)
    .join(" • ");

  return (
    <Modal
      title={
        isEdit
          ? "Edytuj warunki propozycji"
          : settlementMode === "CASH_ONLY"
            ? "Złóż ofertę zakupu za gotówkę"
            : "Złóż propozycję wymiany"
      }
      subtitle={modalSubtitle}
      wide
      onClose={onClose}
    >
      <form className="stack-md" onSubmit={handleSubmit}>
        {error && (
          <div className="alert-box alert-error" role="alert">
            {error}
          </div>
        )}

        <div className="form-section-box stack-sm">
          <div className="field-label">Rozliczenie i płatność PLN</div>

          <div className="field-group mb-0">
            <div className="lf-segmented" role="group" aria-label="Tryb rozliczenia">
              {SETTLEMENT_MODE_OPTIONS.map((opt) => {
                const active = settlementMode === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    disabled={isSettlementLocked}
                    aria-pressed={active}
                    className={`lf-segmented-btn ${active ? "active" : ""}`}
                    onClick={() => handleSettlementChange(opt.key)}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            {isBarterOnlyListing && (
              <div className="text-2xs text-muted mt-xs">
                To ogłoszenie dopuszcza wyłącznie czystą wymianę bez dopłat.
              </div>
            )}
            {isCashOnlyListing && (
              <div className="text-2xs text-muted mt-xs">
                To ogłoszenie dotyczy wyłącznie zakupu za gotówkę w PLN.
              </div>
            )}
          </div>

          {settlementMode !== "BARTER_ONLY" && (
            <div className="auth-grid-2">
              <div className="field-group mb-0">
                <label className="field-label" htmlFor="prop-cash-pln">
                  {settlementMode === "CASH_ONLY"
                    ? "Oferowana kwota zakupu w PLN *"
                    : "Dopłata w PLN (0 = bez dopłaty)"}
                </label>
                <input
                  id="prop-cash-pln"
                  type="number"
                  min="0"
                  step="0.01"
                  className="auth-input"
                  value={cashPln}
                  onChange={(e) => handleCashChange(e.target.value)}
                />
              </div>

              {settlementMode === "BARTER_WITH_CASH" && parsedGrosze > 0 && (
                <div className="field-group mb-0">
                  <label className="field-label" htmlFor="prop-cash-payer">
                    Kto dopłaca różnicę ({formatGroszeToPln(parsedGrosze)})?
                  </label>
                  <select
                    id="prop-cash-payer"
                    className="auth-input"
                    value={cashPayer === "NONE" ? "PROPOSER" : cashPayer}
                    onChange={(e) => setCashPayer(e.target.value)}
                  >
                    <option value="PROPOSER">Ja dopłacam (składający propozycję)</option>
                    <option value="LISTING_AUTHOR">Dopłaca autor ogłoszenia</option>
                  </select>
                </div>
              )}
            </div>
          )}
        </div>

        {settlementMode !== "CASH_ONLY" && (
          <div className="form-section-box stack-sm">
            <div className="field-label">Co oferujesz w zamian?</div>

            <div className="lf-segmented" role="tablist" aria-label="Sposób wskazania oferty w zamian">
              <button
                type="button"
                role="tab"
                aria-selected={offerMode === "custom"}
                className={`lf-segmented-btn ${offerMode === "custom" ? "active" : ""}`}
                onClick={() => handleOfferModeChange("custom")}
              >
                Wpisz własną ofertę
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={offerMode === "listing"}
                disabled={activeMyListings.length === 0}
                title={
                  activeMyListings.length === 0
                    ? "Nie masz obecnie innych aktywnych ogłoszeń"
                    : undefined
                }
                className={`lf-segmented-btn ${offerMode === "listing" ? "active" : ""}`}
                onClick={() => handleOfferModeChange("listing")}
              >
                Moje ogłoszenie ({activeMyListings.length})
              </button>
              {showCapabilitySelect && (
                <button
                  type="button"
                  role="tab"
                  aria-selected={offerMode === "capability"}
                  className={`lf-segmented-btn ${offerMode === "capability" ? "active" : ""}`}
                  onClick={() => handleOfferModeChange("capability")}
                >
                  Specjalizacja warsztatu
                </button>
              )}
            </div>

            {offerMode === "custom" ? (
              <div className="field-group mb-0">
                <div className="flex-between">
                  <label className="field-label" htmlFor="prop-offered-summary">
                    Opis proponowanego przedmiotu, części lub usługi *
                  </label>
                  <span className="text-2xs text-subtle">{offeredSummary.length} / 300</span>
                </div>
                <textarea
                  id="prop-offered-summary"
                  rows={3}
                  className="field-textarea"
                  maxLength={300}
                  placeholder="Wpisz dowolną rzecz lub usługę w zamian — np. Komplet felg 17&quot;, turbosprężarka 03L253010G po regeneracji, usługa montażu lub inny przedmiot..."
                  value={offeredSummary}
                  onChange={(e) => setOfferedSummary(e.target.value)}
                />
                <div className="text-2xs text-muted">
                  Nie musisz mieć wcześniej dodanego ogłoszenia — wpisz dowolną rzecz lub usługę na wymianę.
                </div>
              </div>
            ) : offerMode === "listing" ? (
              <div className="stack-sm">
                <div className="field-group mb-0">
                  <label className="field-label" htmlFor="prop-offered-listing">
                    Wybierz swoje aktywne ogłoszenie *
                  </label>
                  <select
                    id="prop-offered-listing"
                    className="auth-input"
                    value={offeredListingId}
                    onChange={(e) => setOfferedListingId(e.target.value)}
                  >
                    <option value="">— Wybierz ogłoszenie —</option>
                    {activeMyListings.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.title}
                        {item.estimated_value_grosze > 0
                          ? ` (${formatGroszeToPln(item.estimated_value_grosze)})`
                          : ""}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field-group mb-0">
                  <label className="field-label" htmlFor="prop-offered-summary">
                    Dodatkowe szczegóły do oferty (opcjonalnie)
                  </label>
                  <input
                    id="prop-offered-summary"
                    type="text"
                    className="auth-input"
                    maxLength={300}
                    placeholder="np. Możliwa wysyłka kurierem jeszcze dziś lub dorzucenie kompletu uszczelek"
                    value={offeredSummary}
                    onChange={(e) => setOfferedSummary(e.target.value)}
                  />
                </div>
              </div>
            ) : (
              <div className="stack-sm">
                <div className="field-group mb-0">
                  <label className="field-label" htmlFor="prop-offered-cap">
                    Wybierz specjalizację / usługę warsztatu *
                  </label>
                  <select
                    id="prop-offered-cap"
                    className="auth-input"
                    value={offeredCapabilityId}
                    onChange={(e) => setOfferedCapabilityId(e.target.value)}
                  >
                    <option value="">— Wybierz specjalizację —</option>
                    {activeCapabilities.map((cap) => (
                      <option key={cap.capability_id} value={cap.capability_id}>
                        {CAPABILITY_CODE_LABELS[cap.code] || cap.code}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field-group mb-0">
                  <label className="field-label" htmlFor="prop-offered-summary">
                    Zakres i termin usługi (opcjonalnie)
                  </label>
                  <input
                    id="prop-offered-summary"
                    type="text"
                    className="auth-input"
                    maxLength={300}
                    placeholder="np. Pełna diagnostyka i wykonanie usługi w terminie 48h"
                    value={offeredSummary}
                    onChange={(e) => setOfferedSummary(e.target.value)}
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {!isEdit && (
          <div className="field-group">
            <label className="field-label" htmlFor="prop-initial-msg">
              Wiadomość do kontrahenta (opcjonalnie)
            </label>
            <textarea
              id="prop-initial-msg"
              rows={3}
              className="field-textarea"
              maxLength={2000}
              placeholder="Opisz termin wysyłki/odbioru, stan części lub preferowany sposób realizacji..."
              value={initialMessage}
              onChange={(e) => setInitialMessage(e.target.value)}
            />
          </div>
        )}

        <div className="listing-submit-bar">
          <button type="button" className="btn btn-sm" disabled={submitting} onClick={onClose}>
            Anuluj
          </button>
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting
              ? "Zapisywanie..."
              : isEdit
                ? "Zapisz zmienione warunki"
                : settlementMode === "CASH_ONLY"
                  ? "Wyślij ofertę zakupu"
                  : "Wyślij propozycję wymiany"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
