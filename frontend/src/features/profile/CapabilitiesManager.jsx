import { useMemo, useState } from "react";
import {
  CAPABILITY_CATEGORY_LABELS,
  CAPABILITY_CODE_LABELS,
  PROFICIENCY_LEVEL_LABELS,
} from "../../config/constants.js";
import { authApi } from "../../services/api/index.js";
import { useReferenceData } from "../../state/referenceDataContext.js";
import { useWorkspace } from "../../state/workspaceContext.js";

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
  const { capabilities: allCapabilities, vehicleMakes, loadingRefs } = useReferenceData();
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

        <button
          type="button"
          className="btn btn-primary btn-sm"
          disabled={saving || loadingRefs}
          onClick={handleSave}
        >
          {saving ? "Zapisywanie..." : "Zapisz specjalizacje i marki"}
        </button>
      </div>

      {notice && <div className="alert-box alert-success">{notice}</div>}
      {error && <div className="alert-box alert-error">{error}</div>}

      {loadingRefs ? (
        <div className="alert-box alert-info">Ładowanie katalogu specjalizacji i marek...</div>
      ) : (
        <>
          <div className="mb-md">
            <div className="field-label mb-sm">
              Specjalizacje i usługi ({Object.keys(selectedCaps).length})
            </div>
            <div className="stack-md">
              {groupedCapabilities.map(([category, caps]) => (
                <div key={category} className="capability-group-box">
                  <div className="text-sm font-bold mb-xs">
                    {CAPABILITY_CATEGORY_LABELS[category] || category}
                  </div>
                  <div className="chip-grid">
                    {caps.map((cap) => {
                      const activeEntry = selectedCaps[cap.id];
                      const isSelected = Boolean(activeEntry);
                      return (
                        <div
                          key={cap.id}
                          className={`capability-item-card ${isSelected ? "selected" : ""}`}
                        >
                          <div className="flex-between">
                            <button
                              type="button"
                              className={`chip-toggle-btn ${isSelected ? "active" : ""}`}
                              onClick={() => toggleCapability(cap.id)}
                            >
                              {isSelected ? "✓ " : "+ "}
                              {CAPABILITY_CODE_LABELS[cap.code] || cap.code}
                            </button>
                          </div>

                          {isSelected && (
                            <div className="capability-controls-row">
                              <select
                                className="auth-input auth-input-compact"
                                aria-label={`Poziom biegłości dla ${CAPABILITY_CODE_LABELS[cap.code] || cap.code}`}
                                value={activeEntry.proficiency_level}
                                onChange={(e) =>
                                  updateCapabilityField(cap.id, {
                                    proficiency_level: Number(e.target.value),
                                  })
                                }
                              >
                                {[1, 2, 3, 4, 5].map((lvl) => (
                                  <option key={lvl} value={lvl}>
                                    {PROFICIENCY_LEVEL_LABELS[lvl]}
                                  </option>
                                ))}
                              </select>

                              <label className="inline-checkbox">
                                <input
                                  type="checkbox"
                                  checked={activeEntry.is_active}
                                  onChange={(e) =>
                                    updateCapabilityField(cap.id, { is_active: e.target.checked })
                                  }
                                />
                                <span>Aktywna w tle</span>
                              </label>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div>
            <div className="field-label mb-sm">
              Obsługiwane marki pojazdów ({selectedMakeIds.length})
            </div>
            <div className="chip-grid">
              {vehicleMakes.map((make) => {
                const selected = selectedMakeIds.includes(make.id);
                return (
                  <button
                    key={make.id}
                    type="button"
                    className={`chip-toggle-btn ${selected ? "active" : ""}`}
                    onClick={() => toggleBrand(make.id)}
                  >
                    {selected ? "✓ " : ""}
                    {make.name}
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
