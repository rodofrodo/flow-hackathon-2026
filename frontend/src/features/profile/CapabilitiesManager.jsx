import { useMemo, useState } from "react";
import {
  BUSINESS_SEGMENT_OPTIONS,
  LEGACY_HIDDEN_CAPABILITY_CODES,
} from "../../config/constants.js";
import { authApi } from "../../services/api/index.js";
import { CollapseReveal } from "../../shared/ui/index.js";
import { useReferenceData } from "../../state/referenceDataContext.js";
import { useWorkspace } from "../../state/workspaceContext.js";
import BrandSpecializationsPicker from "./components/BrandSpecializationsPicker.jsx";
import CapabilityCategoryGroup from "./components/CapabilityCategoryGroup.jsx";
import PartSpecializationsPicker from "./components/PartSpecializationsPicker.jsx";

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

  const [draftSegments, setDraftSegments] = useState(null);
  const [draftParts, setDraftParts] = useState(null);
  const [draftCaps, setDraftCaps] = useState(null);
  const [draftMakeIds, setDraftMakeIds] = useState(null);
  const [showExtraServices, setShowExtraServices] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const savedSegments = useMemo(
    () => myCapabilities?.business_segments || [],
    [myCapabilities?.business_segments],
  );
  const savedParts = useMemo(
    () => myCapabilities?.part_specializations || [],
    [myCapabilities?.part_specializations],
  );
  const savedCaps = useMemo(
    () => toCapMap(myCapabilities?.capabilities),
    [myCapabilities?.capabilities],
  );
  const savedMakeIds = useMemo(
    () => (myCapabilities?.brand_specializations || []).map((b) => b.vehicle_make_id),
    [myCapabilities?.brand_specializations],
  );

  const selectedSegments = draftSegments ?? savedSegments;
  const selectedParts = draftParts ?? savedParts;
  const selectedCaps = draftCaps ?? savedCaps;
  const selectedMakeIds = draftMakeIds ?? savedMakeIds;
  const isDirty =
    draftSegments !== null ||
    draftParts !== null ||
    draftCaps !== null ||
    draftMakeIds !== null;

  const groupedCapabilities = useMemo(() => {
    const groups = new Map();
    for (const cap of allCapabilities) {
      if (
        LEGACY_HIDDEN_CAPABILITY_CODES.includes(cap.code) &&
        !selectedCaps[cap.id]
      ) {
        continue;
      }
      const list = groups.get(cap.category) || [];
      list.push(cap);
      groups.set(cap.category, list);
    }
    return Array.from(groups.entries());
  }, [allCapabilities, selectedCaps]);

  function toggleSegment(segCode) {
    setNotice("");
    setError("");
    setDraftSegments((prev) => {
      const base = prev ?? savedSegments;
      return base.includes(segCode)
        ? base.filter((code) => code !== segCode)
        : [...base, segCode];
    });
  }

  function togglePartSpecialization(partCategory) {
    setNotice("");
    setError("");
    setDraftParts((prev) => {
      const base = prev ?? savedParts;
      return base.includes(partCategory)
        ? base.filter((cat) => cat !== partCategory)
        : [...base, partCategory];
    });
  }

  function togglePartGroup(categories, shouldSelect) {
    setNotice("");
    setError("");
    setDraftParts((prev) => {
      const base = prev ?? savedParts;
      if (shouldSelect) {
        return Array.from(new Set([...base, ...categories]));
      }
      return base.filter((cat) => !categories.includes(cat));
    });
  }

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

  function toggleBrand(makeId) {
    setNotice("");
    setError("");
    setDraftMakeIds((prev) => {
      const base = prev ?? savedMakeIds;
      return base.includes(makeId) ? base.filter((id) => id !== makeId) : [...base, makeId];
    });
  }

  function setGroupBrands(makeIds, shouldSelect) {
    setNotice("");
    setError("");
    setDraftMakeIds((prev) => {
      const base = prev ?? savedMakeIds;
      if (shouldSelect) {
        return Array.from(new Set([...base, ...makeIds]));
      }
      return base.filter((id) => !makeIds.includes(id));
    });
  }

  function handleResetDraft() {
    setDraftSegments(null);
    setDraftParts(null);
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
        business_segments: selectedSegments,
        part_specializations: selectedParts,
        capabilities: Object.entries(selectedCaps).map(([capId, cfg]) => ({
          capability_id: Number(capId),
          proficiency_level: cfg.proficiency_level ?? 3,
          is_active: cfg.is_active !== false,
        })),
        vehicle_make_ids: selectedMakeIds,
      };
      const updated = await authApi.updateMyCapabilities(payload);
      setMyCapabilities(updated);
      setDraftSegments(null);
      setDraftParts(null);
      setDraftCaps(null);
      setDraftMakeIds(null);
      setNotice("Zapisano profil specjalizacji warsztatu.");
    } catch (err) {
      setError(err.message || "Nie udało się zapisać profilu specjalizacji.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="profile-card">
      <div className="panel-card-header">
        <div>
          <h3>Profil specjalizacji warsztatu</h3>
          <p className="app-subtitle">
            Określ profil działalności, obsługiwane marki i grupy podzespołów — te dane budują
            wiarygodność firmy i automatycznie dopasowują oferty na giełdzie.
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
            {saving ? "Zapisywanie..." : "Zapisz profil specjalizacji"}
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
        <div className="stack-lg">
          <div>
            <div className="field-label mb-xs">
              1. Profil działalności / segment firmy ({selectedSegments.length})
            </div>
            <div className="segment-card-grid">
              {BUSINESS_SEGMENT_OPTIONS.map((seg) => {
                const active = selectedSegments.includes(seg.code);
                return (
                  <button
                    key={seg.code}
                    type="button"
                    className={`segment-choice-card ${active ? "active" : ""}`}
                    aria-pressed={active}
                    onClick={() => toggleSegment(seg.code)}
                  >
                    <div className="segment-choice-title">
                      <span>{active ? "✓ " : ""}</span>
                      <span>{seg.label}</span>
                    </div>
                    <div className="text-xs text-muted">{seg.description}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="field-label mb-xs">2. Segment marek pojazdów</div>
            <BrandSpecializationsPicker
              vehicleMakes={vehicleMakes}
              selectedMakeIds={selectedMakeIds}
              onToggleBrand={toggleBrand}
              onSetGroupBrands={setGroupBrands}
            />
          </div>

          <div>
            <div className="field-label mb-xs">3. Specjalizacje części i podzespołów</div>
            <PartSpecializationsPicker
              selectedCategories={selectedParts}
              onToggleCategory={togglePartSpecialization}
              onToggleGroup={togglePartGroup}
            />
          </div>

          <div className="capability-group-box">
            <div className="flex-between">
              <div>
                <div className="text-sm font-bold">
                  4. Dodatkowe usługi warsztatowe (opcjonalnie) • wybrane:{" "}
                  {Object.keys(selectedCaps).length}
                </div>
                <div className="text-xs text-muted">
                  Przydatne, jeśli oferujesz podwykonawstwo lub rozliczenia usługą w propozycjach
                  wymiany.
                </div>
              </div>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setShowExtraServices((prev) => !prev)}
              >
                {showExtraServices ? "Zwiń usługi" : "Rozwiń usługi"}
              </button>
            </div>

            <CollapseReveal open={showExtraServices || Object.keys(selectedCaps).length > 0}>
              <div className="stack-md mt-md">
                {groupedCapabilities.map(([category, caps]) => (
                  <CapabilityCategoryGroup
                    key={category}
                    category={category}
                    capabilities={caps}
                    selectedCaps={selectedCaps}
                    onToggleCapability={toggleCapability}
                  />
                ))}
              </div>
            </CollapseReveal>
          </div>
        </div>
      )}
    </section>
  );
}
