import { useMemo, useState } from "react";
import {
  CAPABILITY_CODE_LABELS,
  SETTLEMENT_MODE_LABELS,
} from "../../config/constants.js";
import { proposalsApi } from "../../services/api/index.js";
import { Modal } from "../../shared/ui/index.js";
import { formatGroszeToPln } from "../../shared/utils/index.js";
import { getAuthorDisplayName } from "../listings/listingHelpers.js";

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
      : existingProposal?.settlement_mode || "BARTER_WITH_CASH",
  );
  const [cashPln, setCashPln] = useState(() => {
    if (existingProposal) {
      return existingProposal.cash_adjustment_grosze > 0
        ? (existingProposal.cash_adjustment_grosze / 100).toFixed(2)
        : "0";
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

  function handleSettlementChange(nextMode) {
    setSettlementMode(nextMode);
    if (nextMode === "BARTER_ONLY") {
      setCashPln("0");
      setCashPayer("NONE");
    } else if (cashPayer === "NONE" && parsedGrosze > 0) {
      setCashPayer("PROPOSER");
    }
  }

  function handleCashChange(nextVal) {
    setCashPln(nextVal);
    const num = Number(String(nextVal || "0").replace(",", ".").trim());
    if (Number.isFinite(num) && num > 0 && cashPayer === "NONE") {
      setCashPayer("PROPOSER");
    } else if (Number.isFinite(num) && num === 0) {
      setCashPayer("NONE");
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");

    const cleanListingId = offeredListingId ? Number(offeredListingId) : null;
    const cleanCapId = offeredCapabilityId ? Number(offeredCapabilityId) : null;
    const cleanSummary = offeredSummary.trim();

    if (!cleanListingId && !cleanCapId && !cleanSummary) {
      setError("Wybierz własne ogłoszenie, specjalizację warsztatu lub opisz proponowaną wymianę.");
      return;
    }
    if (Number.isNaN(parsedGrosze)) {
      setError("Podaj poprawną kwotę dopłaty w PLN (np. 250 lub 250.00).");
      return;
    }

    const effectivePayer = parsedGrosze === 0 ? "NONE" : cashPayer === "NONE" ? "PROPOSER" : cashPayer;

    const payload = {
      offered_listing_id: cleanListingId,
      offered_capability_id: cleanCapId,
      offered_summary: cleanSummary,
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
      title={isEdit ? "Edytuj warunki propozycji" : "Złóż propozycję wymiany"}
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
          <div className="field-label">Co oferujesz w zamian?</div>

          <div className={showCapabilitySelect ? "auth-grid-2" : ""}>
            <div className="field-group">
              <label className="field-label" htmlFor="prop-offered-listing">
                Twoje aktywne ogłoszenie (opcjonalnie)
              </label>
              <select
                id="prop-offered-listing"
                className="auth-input"
                value={offeredListingId}
                onChange={(e) => setOfferedListingId(e.target.value)}
              >
                <option value="">— Brak wybranego ogłoszenia —</option>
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

            {showCapabilitySelect && (
              <div className="field-group">
                <label className="field-label" htmlFor="prop-offered-cap">
                  Twoja specjalizacja / usługa (opcjonalnie)
                </label>
                <select
                  id="prop-offered-cap"
                  className="auth-input"
                  value={offeredCapabilityId}
                  onChange={(e) => setOfferedCapabilityId(e.target.value)}
                >
                  <option value="">— Brak wybranej usługi —</option>
                  {activeCapabilities.map((cap) => (
                    <option key={cap.capability_id} value={cap.capability_id}>
                      {CAPABILITY_CODE_LABELS[cap.code] || cap.code}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="prop-offered-summary">
              Podsumowanie oferty / dodatkowe szczegóły
            </label>
            <input
              id="prop-offered-summary"
              type="text"
              className="auth-input"
              maxLength={300}
              placeholder="np. Kompletna turbosprężarka 03L253010G do regeneracji + dopłata w rozliczeniu"
              value={offeredSummary}
              onChange={(e) => setOfferedSummary(e.target.value)}
            />
          </div>
        </div>

        <div className="form-section-box stack-sm">
          <div className="field-label">Rozliczenie i dopłata PLN</div>
          <div className="auth-grid-2">
            <div className="field-group">
              <label className="field-label" htmlFor="prop-settlement">
                Tryb rozliczenia
              </label>
              <select
                id="prop-settlement"
                className="auth-input"
                value={settlementMode}
                disabled={isBarterOnlyListing}
                onChange={(e) => handleSettlementChange(e.target.value)}
              >
                <option value="BARTER_WITH_CASH">
                  {SETTLEMENT_MODE_LABELS.BARTER_WITH_CASH}
                </option>
                <option value="BARTER_ONLY">{SETTLEMENT_MODE_LABELS.BARTER_ONLY}</option>
              </select>
              {isBarterOnlyListing && (
                <div className="text-2xs text-muted mt-xs">
                  To ogłoszenie dopuszcza wyłącznie czystą wymianę bez dopłat.
                </div>
              )}
            </div>

            {settlementMode === "BARTER_WITH_CASH" && (
              <div className="field-group">
                <label className="field-label" htmlFor="prop-cash-pln">
                  Dopłata w PLN (0 = bez dopłaty)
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
            )}
          </div>

          {settlementMode === "BARTER_WITH_CASH" && parsedGrosze > 0 && (
            <div className="field-group">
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

        {!isEdit && (
          <div className="field-group">
            <label className="field-label" htmlFor="prop-initial-msg">
              Wiadomość do kontrahenta (opcjonalnie)
            </label>
            <textarea
              id="prop-initial-msg"
              rows={3}
              className="auth-input"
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
                : "Wyślij propozycję wymiany"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
