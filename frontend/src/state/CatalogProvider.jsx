import { useCallback, useEffect, useMemo, useState } from "react";
import { catalogApi } from "../services/api/index.js";
import { CatalogContext } from "./catalogContext.js";

export default function CatalogProvider({ children }) {
  const [allItems, setAllItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchCatalog = useCallback(async () => {
    try {
      const data = await catalogApi.listItems();
      setAllItems(Array.isArray(data) ? data : []);
      setError("");
    } catch (err) {
      setError(err.message || "Nie udało się pobrać słownika zasobów.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    catalogApi
      .listItems()
      .then((data) => {
        if (!active) return;
        setAllItems(Array.isArray(data) ? data : []);
        setError("");
      })
      .catch((err) => {
        if (active) setError(err.message || "Nie udało się pobrać słownika zasobów.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const value = useMemo(
    () => ({
      allItems,
      loading,
      error,
      refreshCatalog: fetchCatalog,
    }),
    [allItems, loading, error, fetchCatalog],
  );

  return <CatalogContext.Provider value={value}>{children}</CatalogContext.Provider>;
}
