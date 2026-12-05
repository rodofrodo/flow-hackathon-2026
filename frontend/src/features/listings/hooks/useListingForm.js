import { useState } from "react";
import { DEFAULT_LOCATION } from "../../../config/constants.js";
import {
  buildListingItemsPayload,
  getDefaultStrictRange,
  mapListingItemsToSelector,
  toLocalDateTimeInput,
  validateStrictWindow,
} from "../../../shared/utils/index.js";

export function useListingForm({ user = null, listing = null } = {}) {
  const defaultLocation = listing?.location || user?.location || DEFAULT_LOCATION;

  const [title, setTitle] = useState(listing?.title || "");
  const [titleTouched, setTitleTouched] = useState(false);
  const [description, setDescription] = useState(listing?.description || "");
  const [pillar, setPillar] = useState(listing?.pillar || "przedmioty");
  const [status, setStatus] = useState(listing?.status || "ACTIVE");
  const [locationLabel, setLocationLabel] = useState(
    defaultLocation.label || DEFAULT_LOCATION.label,
  );

  const [offeringItems, setOfferingItems] = useState(() =>
    listing ? mapListingItemsToSelector(listing.offering) : [],
  );
  const [wantingItems, setWantingItems] = useState(() =>
    listing ? mapListingItemsToSelector(listing.wanting) : [],
  );

  const [availabilityMode, setAvailabilityMode] = useState(
    listing?.availability_mode === "STRICT" ? "STRICT" : "FLEXIBLE",
  );
  const [availableFrom, setAvailableFrom] = useState(() =>
    listing
      ? toLocalDateTimeInput(listing.available_from_iso, 2)
      : getDefaultStrictRange().from,
  );
  const [availableUntil, setAvailableUntil] = useState(() =>
    listing
      ? toLocalDateTimeInput(listing.available_until_iso, 5)
      : getDefaultStrictRange().until,
  );
  const [strictCheckNow, setStrictCheckNow] = useState(() => Date.now());

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  const cleanTitle = title.trim();
  const titleValid = cleanTitle.length >= 4;
  const strictValidation = validateStrictWindow(
    availabilityMode,
    availableFrom,
    availableUntil,
    strictCheckNow,
  );

  const readinessCount =
    (titleValid ? 1 : 0) +
    (offeringItems.length > 0 ? 1 : 0) +
    (wantingItems.length > 0 ? 1 : 0) +
    (strictValidation.valid ? 1 : 0);

  function selectAvailabilityMode(nextMode) {
    if (nextMode === "STRICT") {
      setStrictCheckNow(Date.now());
    }
    setAvailabilityMode(nextMode);
  }

  function updateAvailableFrom(value) {
    setStrictCheckNow(Date.now());
    setAvailableFrom(value);
  }

  function updateAvailableUntil(value) {
    setStrictCheckNow(Date.now());
    setAvailableUntil(value);
  }

  function resetForm() {
    setTitle("");
    setTitleTouched(false);
    setDescription("");
    setPillar("przedmioty");
    setStatus("ACTIVE");
    setLocationLabel(user?.location?.label || DEFAULT_LOCATION.label);
    setOfferingItems([]);
    setWantingItems([]);
    setAvailabilityMode("FLEXIBLE");
    const range = getDefaultStrictRange();
    setAvailableFrom(range.from);
    setAvailableUntil(range.until);
    setError("");
    setSuccessMsg("");
  }

  function fillExample(catalogItems) {
    const raspberries = catalogItems.find((i) => i.id === 101) || catalogItems[0];
    const electrical = catalogItems.find((i) => i.id === 201) || catalogItems[1];
    const range = getDefaultStrictRange();

    setTitle("8 kg świeżych malin prosto z porannego zbioru");
    setTitleTouched(true);
    setDescription(
      "Odbiór bezpośrednio na miejscu. Szukam pomocy przy drobnych naprawach elektrycznych lub innych pracach.",
    );
    setPillar("przedmioty");
    setLocationLabel(DEFAULT_LOCATION.label);

    if (raspberries) {
      setOfferingItems([
        {
          catalog_item_id: raspberries.id,
          name: raspberries.name,
          type: raspberries.type,
          unit: raspberries.defaultUnit || "kg",
          quantity: 8,
          weight: 1.0,
        },
      ]);
    }
    if (electrical) {
      setWantingItems([
        {
          catalog_item_id: electrical.id,
          name: electrical.name,
          type: electrical.type,
          unit: electrical.defaultUnit || "godz.",
          quantity: 2,
          weight: 1.5,
        },
      ]);
    }

    setStrictCheckNow(Date.now());
    setAvailabilityMode("STRICT");
    setAvailableFrom(range.from);
    setAvailableUntil(range.until);
    setError("");
    setSuccessMsg("");
  }

  function validateAndBuildPayload({ includeStatus = false } = {}) {
    setError("");
    setSuccessMsg("");
    setTitleTouched(true);

    if (!titleValid) {
      setError("Podaj czytelny tytuł ogłoszenia (minimum 4 znaki).");
      return null;
    }
    if (offeringItems.length === 0) {
      setError("Dodaj co najmniej jedną pozycję w sekcji „Co oferujesz”.");
      return null;
    }
    if (wantingItems.length === 0) {
      setError("Dodaj co najmniej jedną pozycję w sekcji „Czego oczekujesz w zamian”.");
      return null;
    }

    let fromIso = null;
    let untilIso = null;
    if (availabilityMode === "STRICT") {
      if (!strictValidation.valid) {
        setError("Popraw daty w wybranym oknie czasowym.");
        return null;
      }
      fromIso = new Date(availableFrom).toISOString();
      untilIso = new Date(availableUntil).toISOString();
    }

    const payload = {
      title: cleanTitle,
      description: description.trim(),
      pillar,
      availability_mode: availabilityMode,
      available_from: fromIso,
      available_until: untilIso,
      location: {
        lat: defaultLocation.lat ?? DEFAULT_LOCATION.lat,
        lng: defaultLocation.lng ?? DEFAULT_LOCATION.lng,
        label: locationLabel.trim() || defaultLocation.label || DEFAULT_LOCATION.label,
      },
      items: buildListingItemsPayload(offeringItems, wantingItems),
    };

    if (includeStatus) {
      payload.status = status;
    }

    return payload;
  }

  return {
    title,
    setTitle,
    titleTouched,
    setTitleTouched,
    cleanTitle,
    titleValid,
    description,
    setDescription,
    pillar,
    setPillar,
    status,
    setStatus,
    locationLabel,
    setLocationLabel,
    offeringItems,
    setOfferingItems,
    wantingItems,
    setWantingItems,
    availabilityMode,
    selectAvailabilityMode,
    availableFrom,
    updateAvailableFrom,
    availableUntil,
    updateAvailableUntil,
    strictValidation,
    readinessCount,
    submitting,
    setSubmitting,
    error,
    setError,
    successMsg,
    setSuccessMsg,
    resetForm,
    fillExample,
    validateAndBuildPayload,
  };
}
