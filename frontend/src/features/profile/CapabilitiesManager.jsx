import { useMemo, useState } from "react";
import { authApi } from "../../services/api/index.js";
import { useReferenceData } from "../../state/referenceDataContext.js";
import { useWorkspace } from "../../state/workspaceContext.js";
import BrandSpecializationsPicker from "./components/BrandSpecializationsPicker.jsx";
import CapabilityCategoryGroup from "./components/CapabilityCategoryGroup.jsx";

function toCapMap(capabilitiesList) {
  const capMap = {};
  for (const item of capabilitiesList || []) {
    capMap[item.capability_id] = {
      proficiency_level: item.proficiency_level ?? 3,
      is_active: item.is_active !== false,
    };
  }
  return capMap;
}

export default function CapabilitiesManager() {
  const {
    capabilities: allCapabilities,
    vehicleMakes,
    loadingRefs,
    refsError,
    reloadRefs,
  } = useReferenceData();
  const { myCapabilities, setMyCapabilities } = useWorkspace();

  const [draftCaps, setDraftCaps] = useState(null);
  const [draftMakeIds, setDraftMakeIds] = useState(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const savedCaps = useMemo(
    () => toCapMap(myCapabilities?.capabilities),
    [myCapabilities?.capabilities],
  );
  const savedMakeIds = useMemo(
    () => (myCapabilities?.brand_specializations || []).map((b) => b.vehicle_make_id),
    [myCapabilities?.brand_specializations],
  );

  const selectedCaps = draftCaps ?? savedCaps;
  const selectedMakeIds = draftMakeIds ?? savedMakeIds;
  const isDirty = draftCaps !== null || draftMakeIds !== null;

  const groupedCapabilities = useMemo(() => {
    const groups = new Map();
    for (const cap of allCapabilities) {
      const list = groups.get(cap.category) || [];
      list.push(cap);
      groups.set(cap.category, list);
    }
    return Array.from(groups.entries());
  }, [allCapabilities]);

  function toggleCapability(capId) {
    setNotice("");
    setError("");
    setDraftCaps((prev) => {
      const base = prev ?? savedCaps;
      const next = { ...base };
      if (next[capId]) {
        delete next[capId];
      } else {
        next[capId] = { proficiency_level: 3, is_active: true };
      }
      return next;
    });
  }

  function updateCapabilityField(capId, patch) {
    setNotice("");
    setDraftCaps((prev) => {
      const base = prev ?? savedCaps;
      return {
        ...base,
        [capId]: {
          ...(base[capId] || { proficiency_level: 3, is_active: true }),
          ...patch,
        },
      };
    });
  }

  function toggleBrand(makeId) {
    setNotice("");
    setError("");
    setDraftMakeIds((prev) => {
      const base = prev ?? savedMakeIds;
      return base.includes(makeId) ? base.filter((id) => id !== makeId) : [...base, makeId];
    });
  }

  function handleResetDraft() {
    setDraftCaps(null);
    setDraftMakeIds(null);
    setError("");
    setNotice("");
  }

  async function handleSave() {
    setSaving(true);
    setNotice("");
    setError("");
    try {
      const payload = {
        capabilities: Object.entries(selectedCaps).map(([capId, cfg]) => ({
          capability_id: Number(capId),
          proficiency_level: cfg.proficiency_level,
          is_active: cfg.is_active,
        })),
        vehicle_make_ids: selectedMakeIds,
      };
      const updated = await authApi.updateMyCapabilities(payload);
      setMyCapabilities(updated);
      setDraftCaps(null);
      setDraftMakeIds(null);
      setNotice("Zapisano specjalizacje warsztatu oraz obsługiwane marki.");
    } catch (err) {
      setError(err.message || "Nie udało się zapisać specjalizacji.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="profile-card">
      <div className="panel-card-header">
        <div>
          <h3>Specjalizacje i obsługiwane marki</h3>
          <p className="app-subtitle">
            Określ zaplecze usługowe oraz marki pojazdów — automatycznie podbija to trafność
            dopasowań w wymianach B2B i C2B.
          </p>
        </div>

        <div className="flex-row-sm">
          {isDirty && (
            <button
              type="button"
              className="btn btn-sm"
              disabled={saving}
              onClick={handleResetDraft}
            >
              Cofnij zmiany
            </button>
          )}
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={saving || loadingRefs || Boolean(refsError) || !isDirty}
            onClick={handleSave}
          >
            {saving ? "Zapisywanie..." : "Zapisz specjalizacje i marki"}
          </button>
        </div>
      </div>

      {notice && (
        <div className="alert-box alert-success" role="status">
          {notice}
        </div>
      )}
      {error && (
        <div className="alert-box alert-error" role="alert">
          {error}
        </div>
      )}

      {loadingRefs ? (
        <div className="alert-box alert-info">Ładowanie katalogu specjalizacji i marek...</div>
      ) : refsError ? (
        <div className="alert-box alert-error flex-between" role="alert">
          <span>{refsError}</span>
          <button type="button" className="btn btn-sm" onClick={reloadRefs}>
            Spróbuj ponownie
          </button>
        </div>
      ) : (
        <>
          <div className="mb-md">
            <div className="field-label mb-sm">
              Specjalizacje i usługi ({Object.keys(selectedCaps).length})
            </div>
            <div className="stack-md">
              {groupedCapabilities.map(([category, caps]) => (
                <CapabilityCategoryGroup
                  key={category}
                  category={category}
                  capabilities={caps}
                  selectedCaps={selectedCaps}
                  onToggleCapability={toggleCapability}
                  onUpdateCapabilityField={updateCapabilityField}
                />
              ))}
            </div>
          </div>

          <BrandSpecializationsPicker
            vehicleMakes={vehicleMakes}
            selectedMakeIds={selectedMakeIds}
            onToggleBrand={toggleBrand}
          />
        </>
      )}
    </section>
  );
}
