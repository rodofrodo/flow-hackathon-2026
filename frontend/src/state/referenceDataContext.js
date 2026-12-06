import { createContext, useContext } from "react";

export const ReferenceDataContext = createContext(null);

export function useReferenceData() {
  const ctx = useContext(ReferenceDataContext);
  if (!ctx) {
    throw new Error("useReferenceData must be used inside ReferenceDataProvider");
  }
  return ctx;
}
