import { useState } from "react";
import { MAX_LISTING_PHOTOS } from "../../config/constants.js";
import { useReferenceData } from "../../state/referenceDataContext.js";
import { useWorkspace } from "../../state/workspaceContext.js";
import ConditionChecklistFields from "./components/ConditionChecklistFields.jsx";
import ListingCoreFieldsSection from "./components/ListingCoreFieldsSection.jsx";
import LogisticsUrgencySection from "./components/LogisticsUrgencySection.jsx";
import OemRefsEditor from "./components/OemRefsEditor.jsx";
import PhotoUploader from "./components/PhotoUploader.jsx";
import VehicleOemSection from "./components/VehicleOemSection.jsx";
import WantsEditor from "./components/WantsEditor.jsx";
import { useListingForm } from "./useListingForm.js";

export default function ListingForm({
  initialListing = null,
  initialVehiclePreset = null,
  user,
  onSubmit,
  onCancel = null,
  submitting = false,
  submitLabel = "Opublikuj ogłoszenie",
}) {
  const { vehicleMakes, capabilities } = useReferenceData();
  const { myVehicles } = useWorkspace();
  const {
    form,
    isEdit,
    setField,
    applyVehiclePreset,
    handleListingTypeChange,
    buildSubmission,
  } = useListingForm(initialListing, user, initialVehiclePreset);
  const [error, setError] = useState("");

  async function handleFormSubmit(e) {
    e.preventDefault();
    setError("");
    const result = buildSubmission();
    if (result.error) {
      setError(result.error);
      return;
    }

    try {
      await onSubmit(result.payload);
    } catch (err) {
      setError(err.message || "Nie udało się zapisać ogłoszenia.");
    }
  }

  const idPrefix = isEdit ? `edit-listing-${initialListing.id}` : "create-listing";

  return (
    <form onSubmit={handleFormSubmit} className="stack-md">
      {error && (
        <div className="alert-box alert-error" role="alert">
          {error}
        </div>
      )}

      <ListingCoreFieldsSection
        form={form}
        isEdit={isEdit}
        idPrefix={idPrefix}
        onFieldChange={setField}
        onListingTypeChange={handleListingTypeChange}
      />

      <VehicleOemSection
        form={form}
        vehicleMakes={vehicleMakes}
        idPrefix={idPrefix}
        onFieldChange={setField}
        myVehicles={myVehicles}
        onApplyVehicle={applyVehiclePreset}
      />

      <OemRefsEditor oemRefs={form.oemRefs} onChange={(next) => setField("oemRefs", next)} />

      <ConditionChecklistFields
        listingType={form.listingType}
        checklist={form.checklist}
        onChange={(next) => setField("checklist", next)}
        idPrefix={idPrefix}
      />

      <LogisticsUrgencySection
        form={form}
        isEdit={isEdit}
        idPrefix={idPrefix}
        onFieldChange={setField}
      />

      <WantsEditor
        wants={form.wants}
        capabilities={capabilities}
        onChange={(next) => setField("wants", next)}
      />

      <PhotoUploader
        mediaList={form.mediaList}
        onChange={(next) => setField("mediaList", next)}
        listingId={initialListing?.id ?? null}
      />

      <div className="listing-submit-bar">
        <span className="text-sm text-muted">
          Zdjęcia:{" "}
          <strong>
            {form.mediaList.length}/{MAX_LISTING_PHOTOS}
          </strong>{" "}
          • Oczekiwania: <strong>{form.wants.length}</strong> • Zamienniki OEM:{" "}
          <strong>{form.oemRefs.length}</strong>
        </span>

        <div className="flex-row">
          {onCancel && (
            <button type="button" className="btn" disabled={submitting} onClick={onCancel}>
              Anuluj
            </button>
          )}
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? "Zapisywanie..." : submitLabel}
          </button>
        </div>
      </div>
    </form>
  );
}
