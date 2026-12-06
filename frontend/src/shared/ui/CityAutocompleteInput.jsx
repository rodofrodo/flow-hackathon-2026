import { useEffect, useRef, useState } from "react";
import { locationsApi } from "../../services/api/index.js";

export default function CityAutocompleteInput({
  id,
  value,
  postalCode = "",
  onChange,
  onValidityChange = null,
  placeholder = "np. Warszawa",
  required = false,
  disabled = false,
  className = "",
  ariaLabel = undefined,
}) {
  const [suggestions, setSuggestions] = useState([]);
  const [open, setOpen] = useState(false);
  const [touched, setTouched] = useState(false);
  const [status, setStatus] = useState({
    checkedKey: "",
    isValid: true,
    ambiguous: false,
  });

  const blurTimerRef = useRef(null);
  const fetchTimerRef = useRef(null);
  const requestIdRef = useRef(0);

  useEffect(() => {
    return () => {
      if (blurTimerRef.current) clearTimeout(blurTimerRef.current);
      if (fetchTimerRef.current) clearTimeout(fetchTimerRef.current);
    };
  }, []);

  const cleanValue = String(value || "").trim();
  const cleanPostal = String(postalCode || "").trim();
  const currentKey = `${cleanValue}|${cleanPostal}`;

  useEffect(() => {
    if (fetchTimerRef.current) clearTimeout(fetchTimerRef.current);

    if (!cleanValue) {
      return undefined;
    }

    const reqId = ++requestIdRef.current;
    const reqKey = `${cleanValue}|${cleanPostal}`;
    fetchTimerRef.current = setTimeout(async () => {
      try {
        const res = await locationsApi.searchPolishCities(cleanValue, 10, cleanPostal);
        if (requestIdRef.current !== reqId) return;
        const items = Array.isArray(res?.items) ? res.items : [];
        const isValid = Boolean(res?.exact_match);
        setSuggestions(items);
        setStatus({
          checkedKey: reqKey,
          isValid,
          ambiguous: Boolean(res?.ambiguous),
        });
        onValidityChange?.(isValid, res?.canonical_city || null);
      } catch {
        if (requestIdRef.current !== reqId) return;
      }
    }, 120);

    return () => {
      if (fetchTimerRef.current) clearTimeout(fetchTimerRef.current);
    };
  }, [cleanValue, cleanPostal, onValidityChange]);

  const activeSuggestions = cleanValue ? suggestions : [];
  const isCheckedForCurrent = Boolean(cleanValue) && status.checkedKey === currentKey;
  const showInvalid = touched && cleanValue.length > 0 && isCheckedForCurrent && !status.isValid;
  const showValid = cleanValue.length > 0 && isCheckedForCurrent && status.isValid;

  function handleSelectSuggestion(cityName) {
    if (blurTimerRef.current) clearTimeout(blurTimerRef.current);
    onChange(cityName);
    setStatus({ checkedKey: `${cityName}|${cleanPostal}`, isValid: true, ambiguous: false });
    onValidityChange?.(true, cityName);
    setOpen(false);
  }

  return (
    <div className="city-autocomplete-wrap">
      <input
        id={id}
        type="text"
        autoComplete="off"
        className={`auth-input ${showInvalid ? "is-invalid" : showValid ? "is-valid" : ""} ${className}`.trim()}
        placeholder={placeholder}
        value={value}
        required={required}
        disabled={disabled}
        aria-label={ariaLabel}
        aria-invalid={showInvalid || undefined}
        onFocus={() => {
          if (blurTimerRef.current) clearTimeout(blurTimerRef.current);
          if (activeSuggestions.length > 0) setOpen(true);
        }}
        onBlur={() => {
          setTouched(true);
          blurTimerRef.current = setTimeout(() => setOpen(false), 150);
        }}
        onChange={(e) => {
          const next = e.target.value;
          onChange(next);
          if (!next.trim()) {
            setSuggestions([]);
            onValidityChange?.(!required, null);
            setOpen(false);
          } else {
            setOpen(true);
          }
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            setOpen(false);
          }
        }}
      />

      {open && activeSuggestions.length > 0 && !showValid && (
        <div
          className="city-autocomplete-menu"
          role="listbox"
          aria-label="Podpowiedzi polskich miejscowości"
        >
          {activeSuggestions.map((cityName) => (
            <button
              key={cityName}
              type="button"
              role="option"
              className="city-autocomplete-option"
              onMouseDown={(e) => {
                e.preventDefault();
                handleSelectSuggestion(cityName);
              }}
            >
              {cityName}
            </button>
          ))}
        </div>
      )}

      {showInvalid && (
        <div className="field-hint-row mt-xs">
          <span className="hint-pill hint-error">
            {status.ambiguous
              ? "Kilka miejscowości ma tę nazwę — wybierz z województwem z listy lub podaj kod pocztowy."
              : "Podaj istniejącą polską miejscowość (np. Warszawa, Kraków, Gliwice)."}
          </span>
        </div>
      )}
    </div>
  );
}
