import { listingsApi } from "../../services/api/index.js";
import { Modal } from "../../shared/ui/index.js";
import { useCatalogItems } from "../../state/catalogContext.js";
import ListingFormFields from "./components/ListingFormFields.jsx";
import { useListingForm } from "./hooks/useListingForm.js";

export default function EditListingModal({ listing, onClose, onSaved }) {
  const { items: catalogItems, loading: loadingCatalog, error: catalogError } = useCatalogItems();
  const form = useListingForm({ listing });

  async function handleSubmit(e) {
    e.preventDefault();
    const payload = form.validateAndBuildPayload({ includeStatus: true });
    if (!payload) return;

    form.setSubmitting(true);
    try {
      const updated = await listingsApi.updateListing(listing.id, payload);
      await onSaved(updated);
    } catch (err) {
      form.setError(err.message || "Nie udało się zapisać zmian ogłoszenia.");
    } finally {
      form.setSubmitting(false);
    }
  }

  const displayError = form.error || catalogError;

  return (
    <Modal title="Edytuj ogłoszenie" subtitle={listing.title} wide onClose={onClose}>
      {displayError && <div className="alert-box alert-error">{displayError}</div>}

      {loadingCatalog ? (
        <div className="alert-box alert-info">Ładowanie słownika zasobów...</div>
      ) : (
        <form onSubmit={handleSubmit}>
          <ListingFormFields
            idPrefix="edit-listing"
            form={form}
            catalogItems={catalogItems}
            showStatus
          />

          <div className="modal-footer-bar">
            <span className="hint-pill hint-neutral">Zmiany odświeżą tablicę ogłoszeń</span>
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              <button type="button" className="btn" disabled={form.submitting} onClick={onClose}>
                Anuluj
              </button>
              <button type="submit" className="btn btn-primary" disabled={form.submitting}>
                {form.submitting ? "Zapisywanie..." : "Zapisz zmiany"}
              </button>
            </div>
          </div>
        </form>
      )}
    </Modal>
  );
}
