import { useState } from "react";
import {
  ALLOWED_CONDITIONS_BY_TYPE,
  DEFAULT_CHECKLIST_BY_TYPE,
  DEFAULT_LOCATION,
  ROTATING_PART_CATEGORIES,
} from "../../config/constants.js";
import {
  groszeToPlnInput,
  isoToLocalInput,
  localInputToIso,
  plnToGrosze,
} from "../../shared/utils/index.js";

export function createInitialListingFormState(
  initialListing = null,
  user = null,
  initialVehiclePreset = null,
) {
  const initialType = initialListing?.listing_type || "PART_WORKING";
  const presetMakeId = initialVehiclePreset?.vehicle_make?.id
    ? String(initialVehiclePreset.vehicle_make.id)
    : "";
  const presetYear = initialVehiclePreset?.year ? String(initialVehiclePreset.year) : "";

  return {
    listingType: initialType,
    partCategory: initialListing?.part_category || "TURBOCHARGER",
    condition: initialListing?.condition || ALLOWED_CONDITIONS_BY_TYPE[initialType][0],
    title: initialListing?.title || "",
    description: initialListing?.description || "",
    status: initialListing?.status || "ACTIVE",
    settlementMode: initialListing?.settlement_mode || "BARTER_WITH_CASH",
    estimatedValuePln:
      initialListing && initialListing.estimated_value_grosze > 0
        ? groszeToPlnInput(initialListing.estimated_value_grosze)
        : "",
    maxCashPln:
      initialListing?.max_cash_adjustment_grosze != null
        ? groszeToPlnInput(initialListing.max_cash_adjustment_grosze)
        : "",
    oemNumber: initialListing?.oem_number || "",
    oemRefs: (initialListing?.oem_refs || []).map((r) => ({
      oem_number: r.oem_number,
      ref_type: r.ref_type,
    })),
    vehicleMakeId: initialListing?.vehicle_make?.id
      ? String(initialListing.vehicle_make.id)
      : presetMakeId,
    modelName: initialListing?.model_name || initialVehiclePreset?.model_name || "",
    engineSpec: initialListing?.engine_spec || initialVehiclePreset?.engine_spec || "",
    yearFrom:
      initialListing?.year_from != null ? String(initialListing.year_from) : presetYear,
    yearTo: initialListing?.year_to != null ? String(initialListing.year_to) : presetYear,
    checklist:
      initialListing?.condition_checklist || { ...DEFAULT_CHECKLIST_BY_TYPE[initialType] },
    urgencyMode: initialListing?.urgency_mode || "FLEXIBLE",
    availableFrom: isoToLocalInput(initialListing?.available_from),
    availableUntil: isoToLocalInput(initialListing?.available_until),
    fulfillmentMode: initialListing?.fulfillment_mode || "BOTH",
    city: initialListing?.city || user?.city || "",
    wants: (initialListing?.wants || []).map((w) => ({
      want_type: w.want_type,
      part_category: w.part_category || null,
      capability_id: w.capability_id || null,
      oem_number: w.oem_normalized || null,
      desired_condition: w.desired_condition || null,
      notes: w.notes || "",
      priority_weight: w.priority_weight || 1.0,
    })),
    mediaList: initialListing?.media || [],
  };
}

export function validateAndBuildListingPayload(
  form,
  { isEdit, fallbackCity, statusOverride = null },
) {
  const cleanTitle = form.title.trim();
  if (cleanTitle.length < 4) {
    return { error: "Tytuł ogłoszenia musi mieć co najmniej 4 znaki." };
  }

  let valueGrosze = 0;
  if (form.estimatedValuePln.trim() !== "") {
    valueGrosze = plnToGrosze(form.estimatedValuePln);
    if (valueGrosze === null) {
      return { error: "Podaj poprawną szacunkową wartość w PLN (np. 450 lub 450,00)." };
    }
  }

  let maxCashGrosze = null;
  if (form.settlementMode === "BARTER_WITH_CASH" && form.maxCashPln.trim() !== "") {
    maxCashGrosze = plnToGrosze(form.maxCashPln);
    if (maxCashGrosze === null) {
      return { error: "Podaj poprawną kwotę maksymalnej dopłaty w PLN." };
    }
  }

  const isService = form.listingType === "SERVICE";
  const yFrom = !isService && form.yearFrom.trim() ? Number(form.yearFrom) : null;
  const yTo = !isService && form.yearTo.trim() ? Number(form.yearTo) : null;
  if (yFrom !== null && yTo !== null && yTo < yFrom) {
    return { error: "Rok końca produkcji nie może być wcześniejszy niż rok początku." };
  }

  const effectiveStatus = statusOverride || form.status;
  let fromIso = form.availableFrom ? localInputToIso(form.availableFrom) : null;
  let untilIso = form.availableUntil ? localInputToIso(form.availableUntil) : null;
  if (form.urgencyMode === "URGENT") {
    if (!untilIso) {
      return { error: "Tryb pilny (auto na podnośniku) wymaga podania terminu końcowego." };
    }
    if (effectiveStatus === "ACTIVE" && new Date(untilIso).getTime() <= Date.now()) {
      return { error: "Dla aktywnego ogłoszenia pilnego termin musi być w przyszłości." };
    }
    if (fromIso && new Date(untilIso).getTime() <= new Date(fromIso).getTime()) {
      return { error: "Data końca okna pilności musi być późniejsza niż data początku." };
    }
  } else {
    fromIso = null;
    untilIso = null;
  }

  let effectiveChecklist = form.checklist;
  if (form.listingType === "PART_CORE" && !ROTATING_PART_CATEGORIES.includes(form.partCategory)) {
    effectiveChecklist = { ...form.checklist, shaft_or_rotor_free: null };
  }

  const basePayload = {
    part_category: isService ? "WORKSHOP_SERVICE" : form.partCategory,
    condition: isService ? "NOT_APPLICABLE" : form.condition,
    title: cleanTitle,
    description: form.description.trim(),
    status: effectiveStatus,
    settlement_mode: form.settlementMode,
    estimated_value_grosze: valueGrosze,
    max_cash_adjustment_grosze: form.settlementMode === "BARTER_ONLY" ? null : maxCashGrosze,
    oem_number: isService ? null : form.oemNumber.trim() || null,
    vehicle_make_id: form.vehicleMakeId ? Number(form.vehicleMakeId) : null,
    model_name: form.modelName.trim() || null,
    engine_spec: isService ? null : form.engineSpec.trim() || null,
    year_from: yFrom,
    year_to: yTo,
    condition_checklist: effectiveChecklist,
    urgency_mode: form.urgencyMode,
    available_from: fromIso,
    available_until: untilIso,
    fulfillment_mode: form.fulfillmentMode,
    city: form.city.trim() || fallbackCity || DEFAULT_LOCATION.city,
    oem_refs: isService ? [] : form.oemRefs,
    wants: form.wants,
    media_ids: form.mediaList.map((m) => m.id),
  };

  return {
    error: "",
    payload: isEdit ? basePayload : { listing_type: form.listingType, ...basePayload },
  };
}

export function useListingForm(
  initialListing = null,
  user = null,
  initialVehiclePreset = null,
) {
  const isEdit = Boolean(initialListing);
  const [form, setForm] = useState(() =>
    createInitialListingFormState(initialListing, user, initialVehiclePreset),
  );

  function setField(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function applyVehiclePreset(vehicle) {
    if (!vehicle) return;
    setForm((prev) => ({
      ...prev,
      vehicleMakeId: vehicle.vehicle_make?.id ? String(vehicle.vehicle_make.id) : "",
      modelName: vehicle.model_name || "",
      engineSpec: vehicle.engine_spec || "",
      yearFrom: vehicle.year ? String(vehicle.year) : "",
      yearTo: vehicle.year ? String(vehicle.year) : "",
    }));
  }

  function handleListingTypeChange(nextType) {
    if (isEdit) return;
    setForm((prev) => {
      const resetServiceCategory = prev.partCategory === "WORKSHOP_SERVICE";
      const nextPartCategory =
        nextType === "SERVICE"
          ? "WORKSHOP_SERVICE"
          : resetServiceCategory
            ? "TURBOCHARGER"
            : prev.partCategory;
      const nextFulfillment =
        nextType === "SERVICE"
          ? "ON_SITE_SERVICE"
          : resetServiceCategory && prev.fulfillmentMode === "ON_SITE_SERVICE"
            ? "BOTH"
            : prev.fulfillmentMode;

      return {
        ...prev,
        listingType: nextType,
        condition: ALLOWED_CONDITIONS_BY_TYPE[nextType][0],
        checklist: { ...DEFAULT_CHECKLIST_BY_TYPE[nextType] },
        partCategory: nextPartCategory,
        fulfillmentMode: nextFulfillment,
        oemNumber: nextType === "SERVICE" ? "" : prev.oemNumber,
        oemRefs: nextType === "SERVICE" ? [] : prev.oemRefs,
      };
    });
  }

  function buildSubmission(statusOverride = null) {
    return validateAndBuildListingPayload(form, {
      isEdit,
      fallbackCity: user?.city || DEFAULT_LOCATION.city,
      statusOverride,
    });
  }

  return {
    form,
    isEdit,
    setField,
    applyVehiclePreset,
    handleListingTypeChange,
    buildSubmission,
  };
}
