import { useRef, useState } from "react";
import { MAX_LISTING_PHOTOS, MAX_MEDIA_BYTES } from "../../../config/constants.js";
import { mediaApi } from "../../../services/api/index.js";
import { getMediaAssetUrl } from "../listingHelpers.js";

export default function PhotoUploader({ mediaList, onChange, listingId = null }) {
  const fileInputRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [error, setError] = useState("");
  const maxMb = MAX_MEDIA_BYTES / (1024 * 1024);

  async function processFiles(rawFiles) {
    const files = Array.from(rawFiles || []);
    if (files.length === 0) return;

    setError("");
    const remainingSlots = MAX_LISTING_PHOTOS - mediaList.length;
    if (remainingSlots <= 0) {
      setError(`Maksymalna liczba zdjęć w ogłoszeniu to ${MAX_LISTING_PHOTOS}.`);
      return;
    }

    const toUpload = files.slice(0, remainingSlots);
    if (files.length > remainingSlots) {
      setError(`Dodano tylko pierwsze ${remainingSlots} zdjęć (limit ${MAX_LISTING_PHOTOS}).`);
    }

    setUploading(true);
    const nextMedia = [...mediaList];
    try {
      for (const file of toUpload) {
        if (file.size > MAX_MEDIA_BYTES) {
          setError(`Plik „${file.name}” przekracza limit ${maxMb} MB.`);
          continue;
        }
        const uploaded = await mediaApi.uploadMedia(file, {
          listingId,
          sortOrder: nextMedia.length,
        });
        nextMedia.push(uploaded);
      }
      onChange(nextMedia);
    } catch (err) {
      setError(err.message || "Nie udało się wgrać zdjęcia.");
      onChange(nextMedia);
    } finally {
      setUploading(false);
    }
  }

  async function handleFilesSelected(e) {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    await processFiles(files);
  }

  async function handleDrop(e) {
    e.preventDefault();
    setDragActive(false);
    if (uploading || mediaList.length >= MAX_LISTING_PHOTOS) return;
    await processFiles(e.dataTransfer?.files);
  }

  async function handleRemove(asset) {
    setError("");
    try {
      await mediaApi.deleteMedia(asset.id);
    } catch {
      // Odpinamy zdjęcie z formularza nawet jeśli backend zgłosi brak zasobu.
    }
    onChange(mediaList.filter((item) => item.id !== asset.id));
  }

  function handleMove(index, direction) {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= mediaList.length) return;
    const copy = [...mediaList];
    const [moved] = copy.splice(index, 1);
    copy.splice(targetIndex, 0, moved);
    onChange(copy);
  }

  const limitReached = mediaList.length >= MAX_LISTING_PHOTOS;

  return (
    <div className="stack-sm">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        className="sr-only"
        disabled={uploading || limitReached}
        onChange={handleFilesSelected}
      />

      {!limitReached && (
        <button
          type="button"
          className={`lf-photo-dropzone ${dragActive ? "drag-active" : ""}`}
          disabled={uploading}
          onClick={() => fileInputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            if (!uploading) setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={handleDrop}
        >
          <span className="lf-dropzone-title">
            {uploading
              ? "Wgrywanie i optymalizacja zdjęć..."
              : `+ Dodaj zdjęcia (${mediaList.length}/${MAX_LISTING_PHOTOS})`}
          </span>
          <span className="lf-dropzone-sub">
            Przeciągnij pliki tutaj lub kliknij • JPEG, PNG, WebP do {maxMb} MB
          </span>
        </button>
      )}

      {error && (
        <div className="alert-box alert-error mb-0" role="alert">
          {error}
        </div>
      )}

      {mediaList.length > 0 && (
        <div className="media-thumb-grid">
          {mediaList.map((asset, idx) => (
            <div key={asset.id} className="media-thumb-card">
              <img
                src={getMediaAssetUrl(asset)}
                alt={`Zdjęcie ${idx + 1}`}
                className="media-thumb-img"
              />
              <div className="media-thumb-footer">
                <span className="text-2xs font-bold text-muted">
                  {idx === 0 ? "Okładka" : `#${idx + 1}`}
                </span>
                <div className="flex-row-sm">
                  {idx > 0 && (
                    <button
                      type="button"
                      className="btn btn-sm"
                      title="Przesuń w lewo"
                      aria-label={`Przesuń zdjęcie ${idx + 1} w lewo`}
                      onClick={() => handleMove(idx, -1)}
                    >
                      ←
                    </button>
                  )}
                  {idx < mediaList.length - 1 && (
                    <button
                      type="button"
                      className="btn btn-sm"
                      title="Przesuń w prawo"
                      aria-label={`Przesuń zdjęcie ${idx + 1} w prawo`}
                      onClick={() => handleMove(idx, 1)}
                    >
                      →
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    title="Usuń zdjęcie"
                    aria-label={`Usuń zdjęcie ${idx + 1}`}
                    onClick={() => handleRemove(asset)}
                  >
                    ✕
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
