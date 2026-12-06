import { useCallback, useEffect, useMemo, useState } from "react";
import { authApi, listingsApi } from "../services/api/index.js";
import { ReferenceDataContext } from "./referenceDataContext.js";

async function fetchReferenceCatalogs() {
  const [makesData, capsData] = await Promise.all([
    listingsApi.getVehicleMakes(),
    authApi.listCapabilities(),
  ]);
  return {
    vehicleMakes: Array.isArray(makesData) ? makesData : [],
    capabilities: Array.isArray(capsData) ? capsData : [],
  };
}

export default function ReferenceDataProvider({ children }) {
  const [vehicleMakes, setVehicleMakes] = useState([]);
  const [capabilities, setCapabilities] = useState([]);
  const [loadingRefs, setLoadingRefs] = useState(true);
  const [refsError, setRefsError] = useState("");

  const reloadRefs = useCallback(async () => {
    setLoadingRefs(true);
    setRefsError("");
    try {
      const data = await fetchReferenceCatalogs();
      setVehicleMakes(data.vehicleMakes);
      setCapabilities(data.capabilities);
    } catch (err) {
      setRefsError(err.message || "Nie udało się pobrać słowników marek i specjalizacji.");
    } finally {
      setLoadingRefs(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetchReferenceCatalogs()
      .then((data) => {
        if (!active) return;
        setVehicleMakes(data.vehicleMakes);
        setCapabilities(data.capabilities);
        setRefsError("");
      })
      .catch((err) => {
        if (active) {
          setRefsError(err.message || "Nie udało się pobrać słowników marek i specjalizacji.");
        }
      })
      .finally(() => {
        if (active) setLoadingRefs(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const value = useMemo(
    () => ({
      vehicleMakes,
      capabilities,
      loadingRefs,
      refsError,
      reloadRefs,
    }),
    [vehicleMakes, capabilities, loadingRefs, refsError, reloadRefs],
  );

  return <ReferenceDataContext.Provider value={value}>{children}</ReferenceDataContext.Provider>;
}
