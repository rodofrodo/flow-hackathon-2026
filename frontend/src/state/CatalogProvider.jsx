import { useEffect, useMemo, useState } from "react";
import { catalogApi } from "../services/api/index.js";
import { CatalogContext } from "./catalogContext.js";

export default function CatalogProvider({ children }) {
  const [allItems, setAllItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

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
    }),
    [allItems, loading, error],
  );

  return <CatalogContext.Provider value={value}>{children}</CatalogContext.Provider>;
}
