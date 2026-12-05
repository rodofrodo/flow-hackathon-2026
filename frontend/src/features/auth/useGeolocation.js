import { useState } from "react";

async function resolveCityLabel(lat, lng) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=10`,
      { signal: controller.signal },
    );
    clearTimeout(timer);
    if (!res.ok) return "";
    const data = await res.json();
    const addr = data?.address || {};
    return addr.city || addr.town || addr.village || addr.municipality || "";
  } catch {
    return "";
  }
}

export function useGeolocation(onCityResolved) {
  const [coords, setCoords] = useState(null);
  const [usingGps, setUsingGps] = useState(false);
  const [geoLoading, setGeoLoading] = useState(false);
  const [geoHint, setGeoHint] = useState({ type: "", text: "" });

  function resetGps() {
    if (usingGps) {
      setUsingGps(false);
      setCoords(null);
      setGeoHint({ type: "", text: "" });
    }
  }

  function selectQuickCity(city) {
    onCityResolved(city);
    setUsingGps(false);
    setCoords(null);
    setGeoHint({ type: "ok", text: `✓ Wybrano lokalizację: ${city}` });
  }

  function detectLocation() {
    if (!navigator.geolocation) {
      setGeoHint({
        type: "error",
        text: "Twoja przeglądarka nie obsługuje geolokalizacji — wpisz miejscowość ręcznie.",
      });
      return;
    }

    setGeoLoading(true);
    setGeoHint({ type: "neutral", text: "Pobieranie bieżącej lokalizacji..." });

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const nextCoords = {
          lat: Number(pos.coords.latitude.toFixed(4)),
          lng: Number(pos.coords.longitude.toFixed(4)),
        };
        const city = await resolveCityLabel(nextCoords.lat, nextCoords.lng);
        setCoords(nextCoords);
        setUsingGps(true);
        onCityResolved(city || "Moja bieżąca lokalizacja (GPS)");
        setGeoHint({
          type: "ok",
          text: city
            ? `✓ Wykryto: ${city} (GPS aktywny)`
            : "✓ Pobrano bieżącą lokalizację z przeglądarki",
        });
        setGeoLoading(false);
      },
      () => {
        setUsingGps(false);
        setGeoLoading(false);
        setGeoHint({
          type: "error",
          text: "Brak zgody lub sygnału GPS — wpisz miejscowość ręcznie.",
        });
      },
      { enableHighAccuracy: false, timeout: 8000 },
    );
  }

  return {
    coords,
    usingGps,
    geoLoading,
    geoHint,
    resetGps,
    selectQuickCity,
    detectLocation,
  };
}
