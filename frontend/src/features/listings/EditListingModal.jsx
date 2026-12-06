import { useState } from "react";
import { listingsApi } from "../../services/api/index.js";
import { Modal } from "../../shared/ui/index.js";
import ListingForm from "./ListingForm.jsx";

export default function EditListingModal({ listing, user, onClose, onSaved }) {
  const [submitting, setSubmitting] = useState(false);

  async function handleUpdate(payload) {
    setSubmitting(true);
    try {
      const updated = await listingsApi.updateListing(listing.id, payload);
      if (onSaved) {
        await onSaved(updated);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal title="Edytuj ogłoszenie" subtitle={listing.title} wide onClose={onClose}>
      <ListingForm
        initialListing={listing}
        user={user}
        submitting={submitting}
        submitLabel="Zapisz zmiany"
        onCancel={onClose}
        onSubmit={handleUpdate}
      />
    </Modal>
  );
}
