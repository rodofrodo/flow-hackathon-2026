import { useState } from "react";
import { FUEL_TYPE_LABELS, MAX_USER_VEHICLES } from "../../config/constants.js";
import { authApi } from "../../services/api/index.js";
import { ConfirmActionButton } from "../../shared/ui/index.js";
import { useReferenceData } from "../../state/referenceDataContext.js";
import { useWorkspace } from "../../state/workspaceContext.js";
import VehicleForm from "./components/VehicleForm.jsx";

export default function MyGarageManager({
  onSearchForVehicle = null,
  onCreateListingForVehicle = null,
}) {
  const { vehicleMakes, loadingRefs, refsError, reloadRefs } = useReferenceData();
  const { myVehicles, refreshMyVehicles } = useWorkspace();

  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const limitReached = myVehicles.length >= MAX_USER_VEHICLES;

  async function handleCreate(payload) {
    setSaving(true);
    setNotice("");
    setError("");
    try {
      await authApi.createMyVehicle(payload);
      await refreshMyVehicles();
      setAdding(false);
      setNotice("Dodano pojazd do Twojego garażu.");
    } finally {
      setSaving(false);
    }
  }

  async function handleUpdate(vehicleId, payload) {
    setSaving(true);
    setNotice("");
    setError("");
    try {
      await authApi.updateMyVehicle(vehicleId, payload);
      await refreshMyVehicles();
      setEditingId(null);
      setNotice("Zapisano dane pojazdu.");
    } finally {
      setSaving(false);
    }
  }

  async function handleSetPrimary(vehicleId) {
    setBusyId(vehicleId);
    setNotice("");
    setError("");
    try {
      await authApi.updateMyVehicle(vehicleId, { is_primary: true });
      await refreshMyVehicles();
      setNotice("Zmieniono główne auto w garażu.");
    } catch (err) {
      setError(err.message || "Nie udało się ustawić głównego pojazdu.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(vehicleId) {
    setBusyId(vehicleId);
    setNotice("");
    setError("");
    try {
      await authApi.deleteMyVehicle(vehicleId);
      await refreshMyVehicles();
      if (editingId === vehicleId) {
        setEditingId(null);
      }
      setNotice("Usunięto pojazd z garażu.");
    } catch (err) {
      setError(err.message || "Nie udało się usunąć pojazdu.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="profile-card">
      <div className="panel-card-header">
        <div>
          <h3>
            Mój garaż ({myVehicles.length}/{MAX_USER_VEHICLES})
          </h3>
          <p className="app-subtitle">
            Dodaj swoje auta, aby jednym kliknięciem filtrować pasujące części, szybciej wystawiać
            ogłoszenia i podbijać trafność dopasowań (%).
          </p>
        </div>

        {!adding && (
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={limitReached || loadingRefs || Boolean(refsError)}
            onClick={() => {
              setEditingId(null);
              setNotice("");
              setError("");
              setAdding(true);
            }}
          >
            + Dodaj samochód
          </button>
        )}
      </div>

      {notice && (
        <div className="alert-box alert-success" role="status">
          {notice}
        </div>
      )}
      {error && (
        <div className="alert-box alert-error" role="alert">
          {error}
        </div>
      )}
      {limitReached && (
        <div className="alert-box alert-info mb-sm">
          Osiągnięto limit {MAX_USER_VEHICLES} zapisanych pojazdów w garażu.
        </div>
      )}

      {loadingRefs ? (
        <div className="alert-box alert-info">Ładowanie listy marek pojazdów...</div>
      ) : refsError ? (
        <div className="alert-box alert-error flex-between" role="alert">
          <span>{refsError}</span>
          <button type="button" className="btn btn-sm" onClick={reloadRefs}>
            Spróbuj ponownie
          </button>
        </div>
      ) : (
        <div className="stack-md">
          {adding && (
            <VehicleForm
              vehicleMakes={vehicleMakes}
              submitting={saving}
              onSubmit={handleCreate}
              onCancel={() => setAdding(false)}
            />
          )}

          {myVehicles.length === 0 && !adding ? (
            <div className="profile-bio-box">
              Twój garaż jest pusty. Dodaj swój samochód, żeby wygodniej szukać części i automatycznie
              uzupełniać formularz wystawiania ogłoszenia.
            </div>
          ) : (
            <div className="stack-sm">
              {myVehicles.map((vehicle) => {
                const isEditing = editingId === vehicle.id;
                const isBusy = busyId === vehicle.id;
                const fuelLabel = vehicle.fuel_type
                  ? FUEL_TYPE_LABELS[vehicle.fuel_type] || vehicle.fuel_type
                  : null;

                return (
                  <div key={vehicle.id} className="garage-vehicle-card">
                    {isEditing ? (
                      <VehicleForm
                        key={`edit-veh-${vehicle.id}`}
                        vehicleMakes={vehicleMakes}
                        initialVehicle={vehicle}
                        submitting={saving}
                        onSubmit={(payload) => handleUpdate(vehicle.id, payload)}
                        onCancel={() => setEditingId(null)}
                      />
                    ) : (
                      <div className="garage-vehicle-row">
                        <div className="stack-sm">
                          <div className="flex-row">
                            <strong className="garage-vehicle-title">
                              {vehicle.vehicle_make?.name} {vehicle.model_name} ({vehicle.year})
                            </strong>
                            {vehicle.is_primary && (
                              <span className="pill-badge pill-green">Główne auto</span>
                            )}
                            {vehicle.nickname && (
                              <span className="pill-badge pill-blue">{vehicle.nickname}</span>
                            )}
                          </div>

                          <div className="text-sm text-muted">
                            {[vehicle.engine_spec, fuelLabel].filter(Boolean).join(" • ") ||
                              "Brak dodatkowych danych silnika"}
                          </div>

                          {vehicle.vin && (
                            <div className="text-xs text-subtle">
                              VIN: <code>{vehicle.vin}</code> • widoczny tylko dla Ciebie
                            </div>
                          )}
                        </div>

                        <div className="garage-vehicle-actions">
                          {onSearchForVehicle && (
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() => onSearchForVehicle(vehicle)}
                            >
                              Szukaj części
                            </button>
                          )}
                          {onCreateListingForVehicle && (
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={() => onCreateListingForVehicle(vehicle)}
                            >
                              Wystaw część
                            </button>
                          )}
                          {!vehicle.is_primary && (
                            <button
                              type="button"
                              className="btn btn-sm"
                              disabled={isBusy}
                              onClick={() => handleSetPrimary(vehicle.id)}
                            >
                              Ustaw jako główne
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn btn-sm"
                            disabled={isBusy}
                            onClick={() => {
                              setAdding(false);
                              setEditingId(vehicle.id);
                            }}
                          >
                            Edytuj
                          </button>
                          <ConfirmActionButton
                            label="Usuń"
                            confirmLabel="Potwierdź usunięcie"
                            busyLabel="Usuwanie..."
                            busy={isBusy}
                            onConfirm={() => handleDelete(vehicle.id)}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
