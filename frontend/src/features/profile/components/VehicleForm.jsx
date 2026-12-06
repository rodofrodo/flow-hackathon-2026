import { useId, useState } from "react";
import { FUEL_TYPE_LABELS } from "../../../config/constants.js";

const VIN_REGEX = /^[A-HJ-NPR-Z0-9]{17}$/;

export default function VehicleForm({
  vehicleMakes,
  initialVehicle = null,
  submitting = false,
  onSubmit,
  onCancel,
}) {
  const baseId = useId();
  const concreteMakes = vehicleMakes.filter((m) => m.code !== "UNIVERSAL");

  const [vehicleMakeId, setVehicleMakeId] = useState(
    initialVehicle?.vehicle_make?.id
      ? String(initialVehicle.vehicle_make.id)
      : String(concreteMakes[0]?.id || ""),
  );
  const [modelName, setModelName] = useState(initialVehicle?.model_name || "");
  const [year, setYear] = useState(initialVehicle?.year ? String(initialVehicle.year) : "");
  const [engineSpec, setEngineSpec] = useState(initialVehicle?.engine_spec || "");
  const [fuelType, setFuelType] = useState(initialVehicle?.fuel_type || "");
  const [vin, setVin] = useState(initialVehicle?.vin || "");
  const [nickname, setNickname] = useState(initialVehicle?.nickname || "");
  const [isPrimary, setIsPrimary] = useState(Boolean(initialVehicle?.is_primary));
  const [error, setError] = useState("");

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");

    const makeIdNum = Number(vehicleMakeId);
    if (!makeIdNum) {
      setError("Wybierz markę pojazdu.");
      return;
    }
    const cleanModel = modelName.trim();
    if (!cleanModel) {
      setError("Podaj model pojazdu (np. Seria 3 E90 lub Golf VI).");
      return;
    }
    const parsedYear = Number.parseInt(String(year), 10);
    if (!Number.isInteger(parsedYear) || parsedYear < 1950 || parsedYear > 2100) {
      setError("Podaj poprawny rocznik pojazdu (1950–2100).");
      return;
    }

    const normalizedVin = vin.replace(/[\s-]+/g, "").toUpperCase();
    if (normalizedVin && !VIN_REGEX.test(normalizedVin)) {
      setError("Numer VIN musi składać się z 17 znaków (bez liter I, O, Q).");
      return;
    }

    const payload = {
      vehicle_make_id: makeIdNum,
      model_name: cleanModel,
      year: parsedYear,
      engine_spec: engineSpec.trim() || null,
      fuel_type: fuelType || null,
      vin: normalizedVin || null,
      nickname: nickname.trim() || null,
      is_primary: isPrimary,
    };

    try {
      await onSubmit(payload);
    } catch (err) {
      setError(err.message || "Nie udało się zapisać pojazdu.");
    }
  }

  return (
    <form className="form-section-box stack-md" onSubmit={handleSubmit}>
      <div className="field-label">
        {initialVehicle ? "Edytuj pojazd w garażu" : "Dodaj nowy pojazd do garażu"}
      </div>

      {error && (
        <div className="alert-box alert-error" role="alert">
          {error}
        </div>
      )}

      <div className="auth-grid-3">
        <div className="field-group">
          <label className="field-label" htmlFor={`${baseId}-make`}>
            Marka *
          </label>
          <select
            id={`${baseId}-make`}
            className="auth-input"
            value={vehicleMakeId}
            onChange={(e) => setVehicleMakeId(e.target.value)}
            required
          >
            {concreteMakes.map((make) => (
              <option key={make.id} value={make.id}>
                {make.name}
              </option>
            ))}
          </select>
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor={`${baseId}-model`}>
            Model / generacja *
          </label>
          <input
            id={`${baseId}-model`}
            type="text"
            className="auth-input"
            maxLength={80}
            placeholder="np. Seria 3 E90 / Passat B7"
            value={modelName}
            onChange={(e) => setModelName(e.target.value)}
            required
          />
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor={`${baseId}-year`}>
            Rocznik *
          </label>
          <input
            id={`${baseId}-year`}
            type="number"
            min={1950}
            max={2100}
            className="auth-input"
            placeholder="np. 2011"
            value={year}
            onChange={(e) => setYear(e.target.value)}
            required
          />
        </div>
      </div>

      <div className="auth-grid-3">
        <div className="field-group">
          <label className="field-label" htmlFor={`${baseId}-engine`}>
            Silnik / kod silnika
          </label>
          <input
            id={`${baseId}-engine`}
            type="text"
            className="auth-input"
            maxLength={80}
            placeholder="np. 2.0 TDI CFFB / N47D20"
            value={engineSpec}
            onChange={(e) => setEngineSpec(e.target.value)}
          />
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor={`${baseId}-fuel`}>
            Rodzaj paliwa
          </label>
          <select
            id={`${baseId}-fuel`}
            className="auth-input"
            value={fuelType}
            onChange={(e) => setFuelType(e.target.value)}
          >
            <option value="">— Opcjonalnie —</option>
            {Object.entries(FUEL_TYPE_LABELS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor={`${baseId}-nick`}>
            Nazwa własna (tylko dla Ciebie)
          </label>
          <input
            id={`${baseId}-nick`}
            type="text"
            className="auth-input"
            maxLength={60}
            placeholder="np. Auto żony / Projekt E90"
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
          />
        </div>
      </div>

      <div className="auth-grid-2">
        <div className="field-group">
          <label className="field-label" htmlFor={`${baseId}-vin`}>
            Numer VIN (opcjonalnie, ukryty przed innymi)
          </label>
          <input
            id={`${baseId}-vin`}
            type="text"
            className="auth-input"
            maxLength={32}
            placeholder="17 znaków, np. WBAXXXXXXXXXXXXXX"
            value={vin}
            onChange={(e) => setVin(e.target.value.toUpperCase())}
          />
        </div>

        <div className="field-group profile-checkbox-col">
          <label className="inline-checkbox">
            <input
              type="checkbox"
              checked={isPrimary}
              onChange={(e) => setIsPrimary(e.target.checked)}
            />
            <span>Ustaw jako główne auto</span>
          </label>
        </div>
      </div>

      <div className="flex-row">
        <button type="submit" className="btn btn-primary btn-sm" disabled={submitting}>
          {submitting
            ? "Zapisywanie..."
            : initialVehicle
              ? "Zapisz zmiany pojazdu"
              : "Dodaj do garażu"}
        </button>
        <button type="button" className="btn btn-sm" disabled={submitting} onClick={onCancel}>
          Anuluj
        </button>
      </div>
    </form>
  );
}
