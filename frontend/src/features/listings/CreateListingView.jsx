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
        title="Dodaj ogłoszenie"
        message="Zaloguj się jako warsztat lub osoba prywatna, aby wystawić część lub usługę."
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

  const isBusiness = user.account_type === "BUSINESS";

  return (
    <div className="create-listing-shell">
      <div className="create-listing-header">
        <h1 className="create-listing-title">Dodaj ogłoszenie</h1>
        <p className="create-listing-subtitle">
          {isBusiness
            ? "Wystaw część sprawną, część do regeneracji lub usługę warsztatową."
            : "Wystaw część na wymianę z numerem OEM i zdjęciami."}
        </p>
      </div>

      <section className="profile-card create-listing-card">
        {refsError && (
          <div className="alert-box alert-error flex-between mb-md" role="alert">
            <span>{refsError}</span>
            <button type="button" className="btn btn-sm" onClick={reloadRefs}>
              Spróbuj ponownie
            </button>
          </div>
        )}
        {loadingRefs ? (
          <div className="alert-box alert-info mb-0">
            Ładowanie katalogu marek i specjalizacji...
          </div>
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
    </div>
  );
}
