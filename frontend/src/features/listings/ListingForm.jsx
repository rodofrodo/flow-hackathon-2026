import { useState } from "react";
import { LISTING_STATUS_META } from "../../config/constants.js";
import { locationsApi } from "../../services/api/index.js";
import { CollapseReveal } from "../../shared/ui/index.js";
import { useReferenceData } from "../../state/referenceDataContext.js";
import { useWorkspace } from "../../state/workspaceContext.js";
import ConditionChecklistFields from "./components/ConditionChecklistFields.jsx";
import ListingCoreFieldsSection from "./components/ListingCoreFieldsSection.jsx";
import LogisticsUrgencySection from "./components/LogisticsUrgencySection.jsx";
import PhotoUploader from "./components/PhotoUploader.jsx";
import VehicleOemSection from "./components/VehicleOemSection.jsx";
import WantsEditor from "./components/WantsEditor.jsx";
import { useListingForm } from "./useListingForm.js";

export default function ListingForm({
  initialListing = null,
  initialVehiclePreset = null,
  user,
  onSubmit,
  onCancel = null,
  submitting = false,
  submitLabel = "Opublikuj ogłoszenie",
}) {
  const { vehicleMakes, capabilities } = useReferenceData();
  const { myVehicles } = useWorkspace();
  const {
    form,
    isEdit,
    setField,
    applyVehiclePreset,
    handleListingTypeChange,
    handlePartStateChange,
    buildSubmission,
  } = useListingForm(initialListing, user, initialVehiclePreset);

  const [error, setError] = useState("");
  const [showValuation, setShowValuation] = useState(
    () =>
      Boolean(initialListing?.estimated_value_grosze > 0) ||
      Boolean(initialListing?.max_cash_adjustment_grosze > 0),
  );
  const [showWants, setShowWants] = useState(() => (initialListing?.wants?.length || 0) > 0);

  async function submitWithStatus(statusOverride = null) {
    setError("");
    const result = buildSubmission(statusOverride);
    if (result.error) {
      setError(result.error);
      return;
    }

    try {
      const cityCheck = await locationsApi.searchPolishCities(
        result.payload.city,
        1,
        user?.postal_code || "",
      );
      if (!cityCheck?.exact_match) {
        setError(
          cityCheck?.ambiguous
            ? "W Polsce jest kilka miejscowości o tej nazwie — wybierz wariant z województwem z listy."
            : "Podaj istniejącą polską miejscowość (np. Warszawa, Kraków, Gliwice).",
        );
        return;
      }
      await onSubmit({
        ...result.payload,
        city: cityCheck.canonical_city || result.payload.city,
      });
    } catch (err) {
      setError(err.message || "Nie udało się zapisać ogłoszenia.");
    }
  }

  function handleFormSubmit(e) {
    e.preventDefault();
    submitWithStatus(isEdit ? null : "ACTIVE");
  }

  const idPrefix = isEdit ? `edit-listing-${initialListing.id}` : "create-listing";
  const isService = form.listingType === "SERVICE";
  const isCashOnly = form.settlementMode === "CASH_ONLY";
  const valuationOpen = showValuation || isCashOnly;
  const editStatusOptions = ["ACTIVE", "PAUSED", "DRAFT", "ARCHIVED"];

  return (
    <form onSubmit={handleFormSubmit} className="lf-form">
      {error && (
        <div className="alert-box alert-error mb-0" role="alert">
          {error}
        </div>
      )}

      <section className="lf-section">
        <ListingCoreFieldsSection
          form={form}
          capabilities={capabilities}
          isEdit={isEdit}
          idPrefix={idPrefix}
          onFieldChange={setField}
          onListingTypeChange={handleListingTypeChange}
        />
      </section>

      <section className="lf-section">
        <div className="lf-section-head">
          <div>
            <h2 className="lf-section-title">Zdjęcia</h2>
            <p className="lf-section-sub">
              {isService
                ? "Opcjonalne zdjęcia warsztatu, stanowiska lub przykładowych realizacji."
                : "Wyraźne zdjęcia zwiększają szansę na szybką wymianę (pierwsze będzie okładką)."}
            </p>
          </div>
        </div>

        <PhotoUploader
          mediaList={form.mediaList}
          onChange={(next) => setField("mediaList", next)}
          listingId={initialListing?.id ?? null}
        />
      </section>

      <section className="lf-section">
        <div className="lf-section-head">
          <div>
            <h2 className="lf-section-title">
              {isService ? "Zakres pojazdów (opcjonalnie)" : "Pojazd i numer OEM"}
            </h2>
            <p className="lf-section-sub">
              {isService
                ? "Określ marki lub modele, których dotyczy usługa."
                : "Numer OEM i dane auta automatycznie dopasują Twoje ogłoszenie do innych ofert."}
            </p>
          </div>
        </div>

        <VehicleOemSection
          form={form}
          vehicleMakes={vehicleMakes}
          idPrefix={idPrefix}
          onFieldChange={setField}
          myVehicles={myVehicles}
          onApplyVehicle={applyVehiclePreset}
        />
      </section>

      <section className="lf-section">
        <div className="lf-section-head">
          <div>
            <h2 className="lf-section-title">
              {isService ? "Warunki realizacji usługi" : "Stan techniczny"}
            </h2>
          </div>
        </div>

        <ConditionChecklistFields
          listingType={form.listingType}
          condition={form.condition}
          checklist={form.checklist}
          onChange={(next) => setField("checklist", next)}
          onPartStateChange={handlePartStateChange}
          idPrefix={idPrefix}
        />
      </section>

      <section className="lf-section">
        <div className="lf-section-head">
          <div>
            <h2 className="lf-section-title">Wymiana i realizacja</h2>
          </div>
        </div>

        <LogisticsUrgencySection
          form={form}
          idPrefix={idPrefix}
          onFieldChange={setField}
        />

        <div className="lf-accordion-list">
          {!isCashOnly && (
            <div className="lf-accordion-item">
              <button
                type="button"
                className="lf-accordion-row"
                aria-expanded={showWants}
                onClick={() => setShowWants((prev) => !prev)}
              >
                <span className="lf-accordion-title">
                  Czego szukasz w zamian (opcjonalnie)
                </span>
                <span className="lf-accordion-meta">
                  {form.wants.length > 0 && (
                    <span className="pill-badge pill-green">{form.wants.length}</span>
                  )}
                  <span className="lf-accordion-plus" aria-hidden="true">
                    {showWants ? "−" : "+"}
                  </span>
                </span>
              </button>

              <CollapseReveal open={showWants}>
                <div className="lf-accordion-body">
                  <WantsEditor
                    wants={form.wants}
                    capabilities={capabilities}
                    onChange={(next) => setField("wants", next)}
                  />
                </div>
              </CollapseReveal>
            </div>
          )}

          <div className="lf-accordion-item">
            <button
              type="button"
              className="lf-accordion-row"
              aria-expanded={valuationOpen}
              onClick={() => setShowValuation((prev) => !prev)}
            >
              <span className="lf-accordion-title">
                {isCashOnly
                  ? "Cena w gotówce (PLN)"
                  : "Wycena orientacyjna do rozliczeń (opcjonalnie)"}
              </span>
              <span className="lf-accordion-meta">
                {form.estimatedValuePln.trim() && (
                  <span className="pill-badge pill-gray">{form.estimatedValuePln.trim()} zł</span>
                )}
                <span className="lf-accordion-plus" aria-hidden="true">
                  {valuationOpen ? "−" : "+"}
                </span>
              </span>
            </button>

            <CollapseReveal open={valuationOpen}>
              <div className="lf-accordion-body">
                <div className="auth-grid-2">
                  <div className="field-group">
                    <label className="field-label" htmlFor={`${idPrefix}-value-pln`}>
                      {isCashOnly ? "Cena sprzedaży / usługi (PLN)" : "Szacowana wartość"}
                    </label>
                    <div className="lf-input-unit">
                      <input
                        id={`${idPrefix}-value-pln`}
                        type="text"
                        className="auth-input"
                        placeholder={isCashOnly ? "np. 450" : "np. 450 (opcjonalnie)"}
                        value={form.estimatedValuePln}
                        onChange={(e) => setField("estimatedValuePln", e.target.value)}
                      />
                      <span className="lf-input-unit-suffix">zł</span>
                    </div>
                  </div>

                  {form.settlementMode === "BARTER_WITH_CASH" && (
                    <div className="field-group">
                      <label className="field-label" htmlFor={`${idPrefix}-max-cash`}>
                        Maks. dopłata
                      </label>
                      <div className="lf-input-unit">
                        <input
                          id={`${idPrefix}-max-cash`}
                          type="text"
                          className="auth-input"
                          placeholder="np. 600"
                          value={form.maxCashPln}
                          onChange={(e) => setField("maxCashPln", e.target.value)}
                        />
                        <span className="lf-input-unit-suffix">zł</span>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </CollapseReveal>
          </div>
        </div>
      </section>

      <div className="lf-submit-bar">
        {isEdit ? (
          <div className="flex-row flex-center">
            <label className="text-xs font-bold text-muted" htmlFor={`${idPrefix}-status`}>
              Status:
            </label>
            <select
              id={`${idPrefix}-status`}
              className="auth-input auth-input-compact"
              value={form.status}
              onChange={(e) => setField("status", e.target.value)}
            >
              {editStatusOptions.map((st) => (
                <option key={st} value={st}>
                  {LISTING_STATUS_META[st]?.label || st}
                </option>
              ))}
            </select>
          </div>
        ) : (
          <span className="text-xs text-subtle">
            Zdjęcia: {form.mediaList.length}/5
            {form.wants.length > 0 ? ` • Oczekiwania: ${form.wants.length}` : ""}
          </span>
        )}

        <div className="flex-row">
          {onCancel && (
            <button type="button" className="btn btn-sm" disabled={submitting} onClick={onCancel}>
              Anuluj
            </button>
          )}
          {!isEdit && (
            <button
              type="button"
              className="btn btn-sm"
              disabled={submitting}
              onClick={() => submitWithStatus("DRAFT")}
            >
              Zapisz jako szkic
            </button>
          )}
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? "Zapisywanie..." : submitLabel}
          </button>
        </div>
      </div>
    </form>
  );
}
