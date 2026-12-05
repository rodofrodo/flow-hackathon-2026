import { listingsApi } from "../../services/api/index.js";
import { AuthRequiredCard } from "../../shared/ui/index.js";
import { useCatalogItems } from "../../state/catalogContext.js";
import ListingFormFields from "./components/ListingFormFields.jsx";
import { useListingForm } from "./hooks/useListingForm.js";

export default function CreateListingForm({ user, onRequireAuth, onListingCreated }) {
  const { items: catalogItems, loading: loadingCatalog, error: catalogError } = useCatalogItems();
  const form = useListingForm({ user });

  if (!user) {
    return (
      <AuthRequiredCard
        title="Dodaj nowe ogłoszenie"
        message="Aby wystawić ogłoszenie wymiany, musisz być zalogowany."
        buttonLabel="Przejdź do logowania lub rejestracji"
        onRequireAuth={onRequireAuth}
      />
    );
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const payload = form.validateAndBuildPayload({ includeStatus: false });
    if (!payload) return;

    form.setSubmitting(true);
    try {
      const created = await listingsApi.createListing(payload);
      form.resetForm();
      form.setSuccessMsg(`Ogłoszenie „${created.title}” zostało opublikowane.`);
      if (onListingCreated) {
        await onListingCreated(created);
      }
    } catch (err) {
      form.setError(err.message || "Nie udało się utworzyć ogłoszenia.");
    } finally {
      form.setSubmitting(false);
    }
  }

  const displayError = form.error || catalogError;

  return (
    <section className="profile-card">
      <div className="panel-card-header">
        <div>
          <h2>Dodaj nowe ogłoszenie</h2>
          <p className="app-subtitle">
            Określ, co oferujesz, czego szukasz w zamian oraz kiedy możliwa jest wymiana.
          </p>
        </div>

        <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
          <span className={`pill-badge ${form.readinessCount === 4 ? "pill-green" : "pill-gray"}`}>
            Gotowe: {form.readinessCount} / 4
          </span>
          <button
            type="button"
            className="btn btn-sm"
            disabled={loadingCatalog || catalogItems.length === 0}
            onClick={() => form.fillExample(catalogItems)}
          >
            Wypełnij przykład
          </button>
        </div>
      </div>

      {displayError && <div className="alert-box alert-error">{displayError}</div>}
      {form.successMsg && <div className="alert-box alert-success">{form.successMsg}</div>}

      {loadingCatalog ? (
        <div className="alert-box alert-info">Ładowanie słownika zasobów...</div>
      ) : (
        <form onSubmit={handleSubmit}>
          <ListingFormFields
            idPrefix="create-listing"
            form={form}
            catalogItems={catalogItems}
            showSectionHeadings
          />

          <div className="listing-submit-bar">
            <span style={{ fontSize: "13px", color: "#475569" }}>
              Oferujesz: <strong>{form.offeringItems.length}</strong> • Oczekujesz:{" "}
              <strong>{form.wantingItems.length}</strong> • Termin:{" "}
              <strong>
                {form.availabilityMode === "STRICT" ? "Konkretne okno" : "Elastyczny"}
              </strong>
            </span>

            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              <button
                type="button"
                className="btn"
                disabled={form.submitting}
                onClick={form.resetForm}
              >
                Wyczyść
              </button>
              <button type="submit" className="btn btn-primary" disabled={form.submitting}>
                {form.submitting ? "Publikowanie..." : "Opublikuj ogłoszenie"}
              </button>
            </div>
          </div>
        </form>
      )}
    </section>
  );
}
