import { useState } from "react";
import {
  ALLOWED_CONDITIONS_BY_TYPE,
  DEFAULT_CHECKLIST_BY_TYPE,
  FULFILLMENT_MODE_LABELS,
  LISTING_STATUS_META,
  LISTING_TYPE_LABELS,
  MAX_DESCRIPTION_LENGTH,
  PART_CATEGORY_LABELS,
  PART_CONDITION_LABELS,
  SETTLEMENT_MODE_LABELS,
  URGENCY_MODE_LABELS,
} from "../../config/constants.js";
import { groszeToPlnInput, plnToGrosze } from "../../shared/utils/index.js";
import { useReferenceData } from "../../state/referenceDataContext.js";
import ConditionChecklistFields from "./components/ConditionChecklistFields.jsx";
import OemRefsEditor from "./components/OemRefsEditor.jsx";
import PhotoUploader from "./components/PhotoUploader.jsx";
import WantsEditor from "./components/WantsEditor.jsx";

function isoToLocalInput(isoString) {
  if (!isoString) return "";
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function localInputToIso(localStr) {
  if (!localStr) return null;
  const d = new Date(localStr);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}

export default function ListingForm({
  initialListing = null,
  user,
  onSubmit,
  onCancel = null,
  submitting = false,
  submitLabel = "Opublikuj ogłoszenie",
}) {
  const isEdit = Boolean(initialListing);
  const { vehicleMakes, capabilities } = useReferenceData();

  const initialType = initialListing?.listing_type || "PART_CORE";
  const [listingType, setListingType] = useState(initialType);
  const [partCategory, setPartCategory] = useState(
    initialListing?.part_category || "TURBOCHARGER",
  );
  const [condition, setCondition] = useState(
    initialListing?.condition || ALLOWED_CONDITIONS_BY_TYPE[initialType][0],
  );
  const [title, setTitle] = useState(initialListing?.title || "");
  const [description, setDescription] = useState(initialListing?.description || "");
  const [status, setStatus] = useState(initialListing?.status || "ACTIVE");

  const [settlementMode, setSettlementMode] = useState(
    initialListing?.settlement_mode || "BARTER_WITH_CASH",
  );
  const [estimatedValuePln, setEstimatedValuePln] = useState(
    initialListing ? groszeToPlnInput(initialListing.estimated_value_grosze) : "",
  );
  const [maxCashPln, setMaxCashPln] = useState(
    initialListing?.max_cash_adjustment_grosze != null
      ? groszeToPlnInput(initialListing.max_cash_adjustment_grosze)
      : "",
  );

  const [oemNumber, setOemNumber] = useState(initialListing?.oem_number || "");
  const [oemRefs, setOemRefs] = useState(
    (initialListing?.oem_refs || []).map((r) => ({
      oem_number: r.oem_number,
      ref_type: r.ref_type,
    })),
  );
  const [vehicleMakeId, setVehicleMakeId] = useState(
    initialListing?.vehicle_make?.id ? String(initialListing.vehicle_make.id) : "",
  );
  const [modelName, setModelName] = useState(initialListing?.model_name || "");
  const [engineSpec, setEngineSpec] = useState(initialListing?.engine_spec || "");
  const [yearFrom, setYearFrom] = useState(
    initialListing?.year_from != null ? String(initialListing.year_from) : "",
  );
  const [yearTo, setYearTo] = useState(
    initialListing?.year_to != null ? String(initialListing.year_to) : "",
  );

  const [checklist, setChecklist] = useState(
    initialListing?.condition_checklist || { ...DEFAULT_CHECKLIST_BY_TYPE[initialType] },
  );

  const [urgencyMode, setUrgencyMode] = useState(initialListing?.urgency_mode || "FLEXIBLE");
  const [availableFrom, setAvailableFrom] = useState(
    isoToLocalInput(initialListing?.available_from),
  );
  const [availableUntil, setAvailableUntil] = useState(
    isoToLocalInput(initialListing?.available_until),
  );
  const [fulfillmentMode, setFulfillmentMode] = useState(
    initialListing?.fulfillment_mode || "BOTH",
  );
  const [city, setCity] = useState(initialListing?.city || user?.city || "");

  const [wants, setWants] = useState(
    (initialListing?.wants || []).map((w) => ({
      want_type: w.want_type,
      part_category: w.part_category || null,
      capability_id: w.capability_id || null,
      oem_number: w.oem_normalized || null,
      desired_condition: w.desired_condition || null,
      notes: w.notes || "",
      priority_weight: w.priority_weight || 1.0,
    })),
  );
  const [mediaList, setMediaList] = useState(initialListing?.media || []);
  const [error, setError] = useState("");

  function handleListingTypeChange(nextType) {
    if (isEdit) return;
    setListingType(nextType);
    setCondition(ALLOWED_CONDITIONS_BY_TYPE[nextType][0]);
    setChecklist({ ...DEFAULT_CHECKLIST_BY_TYPE[nextType] });
    if (nextType === "SERVICE") {
      setPartCategory("WORKSHOP_SERVICE");
      setFulfillmentMode("ON_SITE_SERVICE");
    } else if (partCategory === "WORKSHOP_SERVICE") {
      setPartCategory("TURBOCHARGER");
      if (fulfillmentMode === "ON_SITE_SERVICE") {
        setFulfillmentMode("BOTH");
      }
    }
  }

  async function handleFormSubmit(e) {
    e.preventDefault();
    setError("");

    const cleanTitle = title.trim();
    if (cleanTitle.length < 4) {
      setError("Tytuł ogłoszenia musi mieć co najmniej 4 znaki.");
      return;
    }

    const valueGrosze = plnToGrosze(estimatedValuePln);
    if (valueGrosze === null) {
      setError("Podaj poprawną szacunkową wartość w PLN (np. 450 lub 450,00).");
      return;
    }

    let maxCashGrosze = null;
    if (settlementMode === "BARTER_WITH_CASH" && maxCashPln.trim() !== "") {
      maxCashGrosze = plnToGrosze(maxCashPln);
      if (maxCashGrosze === null) {
        setError("Podaj poprawną kwotę maksymalnej dopłaty w PLN.");
        return;
      }
    }

    const yFrom = yearFrom.trim() ? Number(yearFrom) : null;
    const yTo = yearTo.trim() ? Number(yearTo) : null;
    if (yFrom !== null && yTo !== null && yTo < yFrom) {
      setError("Rok końca produkcji nie może być wcześniejszy niż rok początku.");
      return;
    }

    let fromIso = availableFrom ? localInputToIso(availableFrom) : null;
    let untilIso = availableUntil ? localInputToIso(availableUntil) : null;
    if (urgencyMode === "URGENT") {
      if (!untilIso) {
        setError("Tryb pilny (auto na podnośniku) wymaga podania terminu końcowego.");
        return;
      }
      if (status === "ACTIVE" && new Date(untilIso).getTime() <= Date.now()) {
        setError("Dla aktywnego ogłoszenia pilnego termin musi być w przyszłości.");
        return;
      }
      if (fromIso && new Date(untilIso).getTime() <= new Date(fromIso).getTime()) {
        setError("Data końca okna pilności musi być późniejsza niż data początku.");
        return;
      }
    } else {
      fromIso = null;
      untilIso = null;
    }

    const basePayload = {
      part_category: partCategory,
      condition,
      title: cleanTitle,
      description: description.trim(),
      status,
      settlement_mode: settlementMode,
      estimated_value_grosze: valueGrosze,
      max_cash_adjustment_grosze: settlementMode === "BARTER_ONLY" ? null : maxCashGrosze,
      oem_number: oemNumber.trim() || null,
      vehicle_make_id: vehicleMakeId ? Number(vehicleMakeId) : null,
      model_name: modelName.trim() || null,
      engine_spec: engineSpec.trim() || null,
      year_from: yFrom,
      year_to: yTo,
      condition_checklist: checklist,
      urgency_mode: urgencyMode,
      available_from: fromIso,
      available_until: untilIso,
      fulfillment_mode: fulfillmentMode,
      city: city.trim() || user?.city || "Gliwice",
      oem_refs: oemRefs,
      wants,
      media_ids: mediaList.map((m) => m.id),
    };

    const payload = isEdit ? basePayload : { listing_type: listingType, ...basePayload };

    try {
      await onSubmit(payload);
    } catch (err) {
      setError(err.message || "Nie udało się zapisać ogłoszenia.");
    }
  }

  const allowedConditions = ALLOWED_CONDITIONS_BY_TYPE[listingType] || [];
  const statusOptions = isEdit ? ["ACTIVE", "DRAFT", "PAUSED", "ARCHIVED"] : ["ACTIVE", "DRAFT"];
  const idPrefix = isEdit ? `edit-listing-${initialListing.id}` : "create-listing";

  return (
    <form onSubmit={handleFormSubmit} className="stack-md">
      {error && <div className="alert-box alert-error">{error}</div>}

      <div className="form-section-box">
        <div className="field-label mb-xs">Typ ogłoszenia</div>
        <div className="flex-row">
          {Object.entries(LISTING_TYPE_LABELS).map(([typeKey, label]) => (
            <button
              key={typeKey}
              type="button"
              disabled={isEdit}
              className={`btn btn-sm ${listingType === typeKey ? "btn-primary" : ""}`}
              onClick={() => handleListingTypeChange(typeKey)}
            >
              {label}
            </button>
          ))}
        </div>
        {isEdit && (
          <div className="text-xs text-muted mt-xs">
            Typ ogłoszenia jest zablokowany po utworzeniu.
          </div>
        )}
      </div>

      <div className="auth-grid-2">
        <div className="field-group" style={{ marginBottom: 0 }}>
          <label className="field-label" htmlFor={`${idPrefix}-category`}>
            Kategoria podzespołu / usługi
          </label>
          <select
            id={`${idPrefix}-category`}
            className="auth-input"
            value={partCategory}
            onChange={(e) => setPartCategory(e.target.value)}
          >
            {Object.entries(PART_CATEGORY_LABELS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </div>

        <div className="field-group" style={{ marginBottom: 0 }}>
          <label className="field-label" htmlFor={`${idPrefix}-condition`}>
            Stan części / typ realizacji
          </label>
          <select
            id={`${idPrefix}-condition`}
            className="auth-input"
            value={condition}
            onChange={(e) => setCondition(e.target.value)}
          >
            {allowedConditions.map((condKey) => (
              <option key={condKey} value={condKey}>
                {PART_CONDITION_LABELS[condKey] || condKey}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="field-group" style={{ marginBottom: 0 }}>
        <label className="field-label" htmlFor={`${idPrefix}-title`}>
          Tytuł ogłoszenia (min. 4 znaki)
        </label>
        <input
          id={`${idPrefix}-title`}
          type="text"
          className="auth-input"
          maxLength={160}
          placeholder="np. Rdzeń turbosprężarki 2.0 TDI CFFB (Garrett / 03L253016T)"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
        />
      </div>

      <div className="field-group" style={{ marginBottom: 0 }}>
        <label className="field-label" htmlFor={`${idPrefix}-description`}>
          Opis szczegółowy
        </label>
        <textarea
          id={`${idPrefix}-description`}
          className="field-textarea"
          maxLength={MAX_DESCRIPTION_LENGTH}
          placeholder="Opisz stan części, przebieg, powód demontażu lub zakres usługi warsztatowej..."
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
      </div>

      <div className="auth-grid-3">
        <div className="field-group" style={{ marginBottom: 0 }}>
          <label className="field-label" htmlFor={`${idPrefix}-settlement`}>
            Tryb rozliczenia
          </label>
          <select
            id={`${idPrefix}-settlement`}
            className="auth-input"
            value={settlementMode}
            onChange={(e) => setSettlementMode(e.target.value)}
          >
            {Object.entries(SETTLEMENT_MODE_LABELS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </div>

        <div className="field-group" style={{ marginBottom: 0 }}>
          <label className="field-label" htmlFor={`${idPrefix}-value-pln`}>
            Szacowana wartość (PLN)
          </label>
          <input
            id={`${idPrefix}-value-pln`}
            type="text"
            className="auth-input"
            placeholder="np. 450"
            value={estimatedValuePln}
            onChange={(e) => setEstimatedValuePln(e.target.value)}
            required
          />
        </div>

        <div className="field-group" style={{ marginBottom: 0 }}>
          <label className="field-label" htmlFor={`${idPrefix}-max-cash`}>
            Maks. dopłata PLN (opcjonalnie)
          </label>
          <input
            id={`${idPrefix}-max-cash`}
            type="text"
            className="auth-input"
            disabled={settlementMode === "BARTER_ONLY"}
            placeholder={settlementMode === "BARTER_ONLY" ? "Brak przy czystym barterze" : "np. 600"}
            value={settlementMode === "BARTER_ONLY" ? "" : maxCashPln}
            onChange={(e) => setMaxCashPln(e.target.value)}
          />
        </div>
      </div>

      <div className="form-section-box stack-md">
        <div className="field-label">Dane pojazdu i numer katalogowy OEM</div>

        <div className="auth-grid-3">
          <div className="field-group" style={{ marginBottom: 0 }}>
            <label className="field-label" htmlFor={`${idPrefix}-oem`}>
              Główny numer OEM
            </label>
            <input
              id={`${idPrefix}-oem`}
              type="text"
              className="auth-input"
              maxLength={64}
              placeholder="np. 03L253016T"
              value={oemNumber}
              onChange={(e) => setOemNumber(e.target.value)}
            />
          </div>

          <div className="field-group" style={{ marginBottom: 0 }}>
            <label className="field-label" htmlFor={`${idPrefix}-make`}>
              Marka pojazdu
            </label>
            <select
              id={`${idPrefix}-make`}
              className="auth-input"
              value={vehicleMakeId}
              onChange={(e) => setVehicleMakeId(e.target.value)}
            >
              <option value="">Wybierz markę (opcjonalnie)</option>
              {vehicleMakes.map((make) => (
                <option key={make.id} value={make.id}>
                  {make.name}
                </option>
              ))}
            </select>
          </div>

          <div className="field-group" style={{ marginBottom: 0 }}>
            <label className="field-label" htmlFor={`${idPrefix}-model`}>
              Model
            </label>
            <input
              id={`${idPrefix}-model`}
              type="text"
              className="auth-input"
              maxLength={80}
              placeholder="np. Passat B7 / Octavia II"
              value={modelName}
              onChange={(e) => setModelName(e.target.value)}
            />
          </div>
        </div>

        <div className="auth-grid-3">
          <div className="field-group" style={{ marginBottom: 0 }}>
            <label className="field-label" htmlFor={`${idPrefix}-engine`}>
              Silnik / kod silnika
            </label>
            <input
              id={`${idPrefix}-engine`}
              type="text"
              className="auth-input"
              maxLength={80}
              placeholder="np. 2.0 TDI CFFB"
              value={engineSpec}
              onChange={(e) => setEngineSpec(e.target.value)}
            />
          </div>

          <div className="field-group" style={{ marginBottom: 0 }}>
            <label className="field-label" htmlFor={`${idPrefix}-year-from`}>
              Rocznik od
            </label>
            <input
              id={`${idPrefix}-year-from`}
              type="number"
              min={1950}
              max={2100}
              className="auth-input"
              placeholder="np. 2010"
              value={yearFrom}
              onChange={(e) => setYearFrom(e.target.value)}
            />
          </div>

          <div className="field-group" style={{ marginBottom: 0 }}>
            <label className="field-label" htmlFor={`${idPrefix}-year-to`}>
              Rocznik do
            </label>
            <input
              id={`${idPrefix}-year-to`}
              type="number"
              min={1950}
              max={2100}
              className="auth-input"
              placeholder="np. 2015"
              value={yearTo}
              onChange={(e) => setYearTo(e.target.value)}
            />
          </div>
        </div>
      </div>

      <OemRefsEditor oemRefs={oemRefs} onChange={setOemRefs} />

      <ConditionChecklistFields
        listingType={listingType}
        checklist={checklist}
        onChange={setChecklist}
        idPrefix={idPrefix}
      />

      <div className="form-section-box stack-md">
        <div className="auth-grid-3">
          <div className="field-group" style={{ marginBottom: 0 }}>
            <label className="field-label" htmlFor={`${idPrefix}-fulfillment`}>
              Sposób realizacji
            </label>
            <select
              id={`${idPrefix}-fulfillment`}
              className="auth-input"
              value={fulfillmentMode}
              onChange={(e) => setFulfillmentMode(e.target.value)}
            >
              {Object.entries(FULFILLMENT_MODE_LABELS).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div className="field-group" style={{ marginBottom: 0 }}>
            <label className="field-label" htmlFor={`${idPrefix}-city`}>
              Miejscowość
            </label>
            <input
              id={`${idPrefix}-city`}
              type="text"
              className="auth-input"
              maxLength={100}
              value={city}
              onChange={(e) => setCity(e.target.value)}
            />
          </div>

          <div className="field-group" style={{ marginBottom: 0 }}>
            <label className="field-label" htmlFor={`${idPrefix}-status`}>
              Status publikacji
            </label>
            <select
              id={`${idPrefix}-status`}
              className="auth-input"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              {statusOptions.map((st) => (
                <option key={st} value={st}>
                  {LISTING_STATUS_META[st]?.label || st}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="auth-grid-3">
          <div className="field-group" style={{ marginBottom: 0 }}>
            <label className="field-label" htmlFor={`${idPrefix}-urgency`}>
              Pilność terminu
            </label>
            <select
              id={`${idPrefix}-urgency`}
              className="auth-input"
              value={urgencyMode}
              onChange={(e) => setUrgencyMode(e.target.value)}
            >
              {Object.entries(URGENCY_MODE_LABELS).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          {urgencyMode === "URGENT" && (
            <>
              <div className="field-group" style={{ marginBottom: 0 }}>
                <label className="field-label" htmlFor={`${idPrefix}-from`}>
                  Okno od (opcjonalnie)
                </label>
                <input
                  id={`${idPrefix}-from`}
                  type="datetime-local"
                  className="auth-input"
                  value={availableFrom}
                  onChange={(e) => setAvailableFrom(e.target.value)}
                />
              </div>

              <div className="field-group" style={{ marginBottom: 0 }}>
                <label className="field-label" htmlFor={`${idPrefix}-until`}>
                  Ważne do (wymagane)
                </label>
                <input
                  id={`${idPrefix}-until`}
                  type="datetime-local"
                  className="auth-input"
                  value={availableUntil}
                  onChange={(e) => setAvailableUntil(e.target.value)}
                  required
                />
              </div>
            </>
          )}
        </div>
      </div>

      <WantsEditor wants={wants} capabilities={capabilities} onChange={setWants} />

      <PhotoUploader
        mediaList={mediaList}
        onChange={setMediaList}
        listingId={initialListing?.id ?? null}
      />

      <div className="listing-submit-bar">
        <span className="text-sm text-muted">
          Zdjęcia: <strong>{mediaList.length}/5</strong> • Oczekiwania:{" "}
          <strong>{wants.length}</strong> • Zamienniki OEM: <strong>{oemRefs.length}</strong>
        </span>

        <div className="flex-row">
          {onCancel && (
            <button type="button" className="btn" disabled={submitting} onClick={onCancel}>
              Anuluj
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
