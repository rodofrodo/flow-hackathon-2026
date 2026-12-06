import { useState } from "react";
import { listingsApi } from "../../services/api/index.js";
import { AuthRequiredCard } from "../../shared/ui/index.js";
import { useReferenceData } from "../../state/referenceDataContext.js";
import ListingForm from "./ListingForm.jsx";

export default function CreateListingView({
  user,
  initialVehiclePreset = null,
  onRequireAuth,
  onListingCreated,
}) {
  const { loadingRefs, refsError, reloadRefs } = useReferenceData();
  const [submitting, setSubmitting] = useState(false);

  if (!user) {
    return (
      <AuthRequiredCard
        title="Dodaj nowe ogłoszenie"
        message="Zaloguj się jako warsztat lub osoba prywatna, aby wystawić rdzeń, część lub usługę."
        buttonLabel="Przejdź do logowania"
        onRequireAuth={onRequireAuth}
      />
    );
  }

  async function handleCreate(payload) {
    setSubmitting(true);
    try {
      const created = await listingsApi.createListing(payload);
      if (onListingCreated) {
        await onListingCreated(created);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="profile-card">
      <div className="panel-card-header">
        <div>
          <h2>Dodaj nowe ogłoszenie</h2>
          <p className="app-subtitle">
            Wystaw rdzeń do regeneracji, sprawną część lub usługę warsztatową z numerem OEM i
            checklistą stanu.
          </p>
        </div>
      </div>

      {refsError && (
        <div className="alert-box alert-error flex-between mb-md" role="alert">
          <span>{refsError}</span>
          <button type="button" className="btn btn-sm" onClick={reloadRefs}>
            Spróbuj ponownie
          </button>
        </div>
      )}
      {loadingRefs ? (
        <div className="alert-box alert-info">Ładowanie katalogu marek i specjalizacji...</div>
      ) : (
        <ListingForm
          user={user}
          initialVehiclePreset={initialVehiclePreset}
          submitting={submitting}
          submitLabel="Opublikuj ogłoszenie"
          onSubmit={handleCreate}
        />
      )}
    </section>
  );
}
