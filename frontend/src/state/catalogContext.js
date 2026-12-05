import { createContext, useContext, useMemo } from "react";

export const CatalogContext = createContext(null);

export function useCatalogItems(typeFilter = null) {
  const ctx = useContext(CatalogContext);
  if (!ctx) {
    throw new Error("useCatalogItems must be used within a CatalogProvider");
  }

  const items = useMemo(() => {
    if (!typeFilter || typeFilter === "ALL") {
      return ctx.allItems;
    }
    return ctx.allItems.filter((item) => item.type === typeFilter);
  }, [ctx.allItems, typeFilter]);

  return {
    items,
    loading: ctx.loading,
    error: ctx.error,
  };
}
