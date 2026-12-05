import { useRef, useState } from "react";
import { readImageFileAsDataUrl } from "../utils/files.js";
import Avatar from "./Avatar.jsx";

export default function AvatarDropzone({
  avatarUrl,
  name,
  username,
  onChange,
  onError,
  inlineError = "",
}) {
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef(null);

  async function processFile(file) {
    if (onError) onError("");
    if (!file) return;
    try {
      const dataUrl = await readImageFileAsDataUrl(file);
      if (dataUrl) onChange(dataUrl);
    } catch (err) {
      if (onError) {
        onError(err?.message || "Nie udało się odczytać zdjęcia.");
      }
    }
  }

  function handleFileChange(e) {
    processFile(e.target.files?.[0]);
  }

  function handleDrop(e) {
    e.preventDefault();
    setIsDragging(false);
    processFile(e.dataTransfer.files?.[0]);
  }

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        style={{ display: "none" }}
        onChange={handleFileChange}
      />

      <div
        className={`avatar-dropzone ${isDragging ? "dragging" : ""}`}
        onClick={() => fileInputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
      >
        <Avatar src={avatarUrl} name={name} username={username} size="lg" alt="Podgląd awatara" />

        <div style={{ flex: "1 1 200px" }}>
          <div style={{ fontWeight: 700, fontSize: "14px", marginBottom: "4px" }}>
            {isDragging
              ? "Upuść zdjęcie tutaj..."
              : avatarUrl
                ? "✓ Zdjęcie profilowe gotowe"
                : "Przeciągnij zdjęcie tutaj lub kliknij"}
          </div>
          <div style={{ fontSize: "12px", color: "#475569", marginBottom: "8px" }}>
            PNG, JPG lub WebP do 2 MB
          </div>
          <div
            style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => fileInputRef.current?.click()}
            >
              📷 {avatarUrl ? "Zmień plik" : "Wybierz z dysku"}
            </button>
            {avatarUrl && (
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={() => onChange("")}
              >
                Usuń zdjęcie
              </button>
            )}
          </div>
          {inlineError && (
            <div className="hint-pill hint-error" style={{ marginTop: "6px" }}>
              {inlineError}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
