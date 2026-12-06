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
  { fallbackCity, statusOverride = null },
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

  const notes = (form.checklist?.condition_notes || "").trim() || null;
  let effectiveChecklist;
  if (isService) {
    effectiveChecklist = {
      service_type: (form.checklist?.service_type || "").trim() || null,
      provides_invoice: Boolean(form.checklist?.provides_invoice),
      mobile_service: Boolean(form.checklist?.mobile_service),
      estimated_lead_time_days: form.checklist?.estimated_lead_time_days ?? null,
      warranty_months: form.checklist?.warranty_months ?? null,
    };
  } else if (form.listingType === "PART_CORE") {
    effectiveChecklist = {
      housing_intact: form.checklist?.housing_intact ?? true,
      is_complete: form.checklist?.is_complete ?? true,
      shaft_or_rotor_free: ROTATING_PART_CATEGORIES.includes(form.partCategory)
        ? (form.checklist?.shaft_or_rotor_free ?? null)
        : null,
      removed_from_running_vehicle: form.checklist?.removed_from_running_vehicle ?? null,
      oil_or_water_contamination: form.checklist?.oil_or_water_contamination ?? null,
      condition_notes: notes,
    };
  } else {
    effectiveChecklist = {
      tested_on_bench: Boolean(form.checklist?.tested_on_bench),
      warranty_days: form.checklist?.warranty_days ?? null,
      original_packaging: Boolean(form.checklist?.original_packaging),
      minor_cosmetic_wear: Boolean(form.checklist?.minor_cosmetic_wear),
      condition_notes: notes,
    };
  }

  const payload = {
    listing_type: form.listingType,
    part_category: isService ? "WORKSHOP_SERVICE" : form.partCategory,
    condition: isService ? "NOT_APPLICABLE" : form.condition,
    title: cleanTitle,
    description: form.description.trim(),
    status: effectiveStatus,
    settlement_mode: form.settlementMode,
    estimated_value_grosze: valueGrosze,
    max_cash_adjustment_grosze: form.settlementMode === "BARTER_WITH_CASH" ? maxCashGrosze : null,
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
    wants: form.settlementMode === "CASH_ONLY" ? [] : form.wants,
    media_ids: form.mediaList.map((m) => m.id),
  };

  return {
    error: "",
    payload,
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

  function handleListingTypeChange(nextKind) {
    if (isEdit) return;
    setForm((prev) => {
      if (nextKind === "SERVICE") {
        if (prev.listingType === "SERVICE") return prev;
        return {
          ...prev,
          listingType: "SERVICE",
          condition: "NOT_APPLICABLE",
          checklist: {
            ...DEFAULT_CHECKLIST_BY_TYPE.SERVICE,
            provides_invoice: user?.account_type === "BUSINESS",
          },
          partCategory: "WORKSHOP_SERVICE",
          fulfillmentMode: "ON_SITE_SERVICE",
          oemNumber: "",
          oemRefs: [],
        };
      }

      if (prev.listingType !== "SERVICE") return prev;
      return {
        ...prev,
        listingType: "PART_WORKING",
        condition: "USED_WORKING",
        checklist: { ...DEFAULT_CHECKLIST_BY_TYPE.PART_WORKING },
        partCategory: prev.partCategory === "WORKSHOP_SERVICE" ? "TURBOCHARGER" : prev.partCategory,
        fulfillmentMode: prev.fulfillmentMode === "ON_SITE_SERVICE" ? "BOTH" : prev.fulfillmentMode,
      };
    });
  }

  function handlePartStateChange(nextListingType, nextCondition) {
    setForm((prev) => {
      const preservedNotes = prev.checklist?.condition_notes ?? "";
      const nextChecklist =
        nextListingType === "PART_WORKING"
          ? {
              ...DEFAULT_CHECKLIST_BY_TYPE.PART_WORKING,
              warranty_days:
                prev.listingType === "PART_WORKING"
                  ? (prev.checklist?.warranty_days ?? null)
                  : null,
              condition_notes: preservedNotes,
            }
          : {
              ...DEFAULT_CHECKLIST_BY_TYPE.PART_CORE,
              condition_notes: preservedNotes,
            };

      return {
        ...prev,
        listingType: nextListingType,
        condition: nextCondition,
        checklist: nextChecklist,
      };
    });
  }

  function buildSubmission(statusOverride = null) {
    return validateAndBuildListingPayload(form, {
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
    handlePartStateChange,
    buildSubmission,
  };
}
