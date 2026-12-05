import { MAX_AVATAR_BYTES } from "../../config/constants.js";

export function readImageFileAsDataUrl(file, maxBytes = MAX_AVATAR_BYTES) {
  return new Promise((resolve, reject) => {
    if (!file) {
      resolve("");
      return;
    }

    if (!file.type?.startsWith("image/")) {
      reject(new Error("Wybierz plik graficzny (PNG, JPG, WebP)."));
      return;
    }

    if (file.size > maxBytes) {
      reject(new Error("Zdjęcie nie może przekraczać 2 MB."));
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Nie udało się odczytać zdjęcia."));
      }
    };
    reader.onerror = () => {
      reject(new Error("Nie udało się odczytać zdjęcia."));
    };
    reader.readAsDataURL(file);
  });
}
