import { useEffect, useMemo, useState } from "react";
import { catalogApi, skillsApi } from "../services/api";

const LEVEL_LABELS = {
  1: "Podstawowy",
  2: "Początkujący",
  3: "Średni",
  4: "Zaawansowany",
  5: "Ekspert",
};

export default function SkillsManager({ onSkillsSaved }) {
  const [skills, setSkills] = useState([]);
  const [catalogSkills, setCatalogSkills] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCatalogId, setSelectedCatalogId] = useState("");
  const [newLevel, setNewLevel] = useState(3);

  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([skillsApi.getMySkills(), catalogApi.listItems({ type: "SKILL" })])
      .then(([mySkillsData, catalogData]) => {
        if (!active) return;
        const mySkills = Array.isArray(mySkillsData) ? mySkillsData : [];
        const catalog = Array.isArray(catalogData) ? catalogData : [];
        setSkills(mySkills);
        setCatalogSkills(catalog);
        setHasUnsavedChanges(false);
      })
      .catch((err) => {
        if (active) setError(err.message || "Nie udało się pobrać umiejętności.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const availableToAdd = useMemo(() => {
    const existingIds = new Set(skills.map((s) => Number(s.catalog_item_id)));
    const q = searchQuery.trim().toLowerCase();
    return catalogSkills.filter((item) => {
      if (existingIds.has(item.id)) return false;
      if (q && !item.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [skills, catalogSkills, searchQuery]);

  const effectiveSelectedId = useMemo(() => {
    if (availableToAdd.some((item) => String(item.id) === selectedCatalogId)) {
      return selectedCatalogId;
    }
    return availableToAdd.length > 0 ? String(availableToAdd[0].id) : "";
  }, [availableToAdd, selectedCatalogId]);

  function handleLevelChange(catalogItemId, level) {
    setSkills((prev) =>
      prev.map((skill) =>
        skill.catalog_item_id === catalogItemId
          ? { ...skill, proficiency_level: level }
          : skill,
      ),
    );
    setHasUnsavedChanges(true);
    setSuccessMsg("");
  }

  function handleToggleActive(catalogItemId) {
    setSkills((prev) =>
      prev.map((skill) =>
        skill.catalog_item_id === catalogItemId
          ? { ...skill, is_active: !skill.is_active }
          : skill,
      ),
    );
    setHasUnsavedChanges(true);
    setSuccessMsg("");
  }

  function handleRemoveSkill(catalogItemId) {
    setSkills((prev) => prev.filter((skill) => skill.catalog_item_id !== catalogItemId));
    setHasUnsavedChanges(true);
    setSuccessMsg("");
  }

  function handleAddSkill() {
    const id = Number(effectiveSelectedId);
    if (!id) return;
    const item = catalogSkills.find((entry) => entry.id === id);
    if (!item) return;

    setSkills((prev) => [
      ...prev,
      {
        catalog_item_id: item.id,
        name: item.name,
        type: item.type,
        defaultUnit: item.defaultUnit,
        base_market_points: item.base_market_points,
        proficiency_level: newLevel,
        is_active: true,
      },
    ]);
    setHasUnsavedChanges(true);
    setSuccessMsg("");
  }

  async function handleSave() {
    setError("");
    setSuccessMsg("");
    setSaving(true);
    try {
      const payload = skills.map((skill) => ({
        catalog_item_id: Number(skill.catalog_item_id),
        proficiency_level: Number(skill.proficiency_level),
        is_active: Boolean(skill.is_active),
      }));
      const saved = await skillsApi.updateMySkills(payload);
      setSkills(Array.isArray(saved) ? saved : []);
      setHasUnsavedChanges(false);
      setSuccessMsg(
        "Zapisano umiejętności! Wynik dopasowania w feedzie został automatycznie przeliczony.",
      );
      if (onSkillsSaved) {
        await onSkillsSaved(saved);
      }
    } catch (err) {
      setError(err.message || "Nie udało się zapisać umiejętności.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <section className="panel-card">Ładowanie Twoich umiejętności...</section>;
  }

  return (
    <section className="panel-card">
      <div className="panel-card-header">
        <div>
          <h2>Wbudowane umiejętności (Passive Profile Value)</h2>
          <p className="app-subtitle">
            Aktywne umiejętności działają w tle przy każdym ogłoszeniu i automatycznie podbijają
            Twój wynik dopasowania.
          </p>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          {hasUnsavedChanges && (
            <span className="pill-badge pill-amber">Niezapisane zmiany</span>
          )}
          <button
            type="button"
            className="btn btn-primary"
            disabled={saving || !hasUnsavedChanges}
            onClick={handleSave}
          >
            {saving ? "Zapisywanie..." : "Zapisz umiejętności"}
          </button>
        </div>
      </div>

      {error && <div className="alert-box alert-error">{error}</div>}
      {successMsg && <div className="alert-box alert-success">{successMsg}</div>}

      {/* Lista umiejętności użytkownika */}
      {skills.length === 0 ? (
        <div
          className="alert-box alert-info"
          style={{ textAlign: "center", padding: "20px" }}
        >
          Nie masz jeszcze żadnych wbudowanych umiejętności. Dodaj pierwszą poniżej, aby
          zwiększyć swój wynik dopasowania.
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "10px", marginBottom: "18px" }}>
          {skills.map((skill) => (
            <div key={skill.catalog_item_id} className="skill-row">
              <div style={{ flex: "1 1 220px" }}>
                <div style={{ fontWeight: 700, fontSize: "15px", marginBottom: "4px" }}>
                  {skill.name}
                </div>
                <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
                  <span className={`pill-badge ${skill.is_active ? "pill-green" : "pill-gray"}`}>
                    {skill.is_active ? "Aktywna w tle" : "Wyciszona"}
                  </span>
                  <span style={{ fontSize: "12px", color: "#475569" }}>
                    Poziom {skill.proficiency_level}/5 ({LEVEL_LABELS[skill.proficiency_level]})
                  </span>
                </div>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
                <div>
                  <div style={{ fontSize: "11px", color: "#64748b", marginBottom: "3px" }}>
                    Poziom biegłości (1–5)
                  </div>
                  <div className="level-buttons" role="group" aria-label={`Poziom dla ${skill.name}`}>
                    {[1, 2, 3, 4, 5].map((lvl) => (
                      <button
                        key={lvl}
                        type="button"
                        title={LEVEL_LABELS[lvl]}
                        className={`level-btn ${skill.proficiency_level === lvl ? "active" : ""}`}
                        onClick={() => handleLevelChange(skill.catalog_item_id, lvl)}
                      >
                        {lvl}
                      </button>
                    ))}
                  </div>
                </div>

                <label
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "6px",
                    fontSize: "13px",
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  <input
                    type="checkbox"
                    checked={Boolean(skill.is_active)}
                    onChange={() => handleToggleActive(skill.catalog_item_id)}
                  />
                  Aktywna
                </label>

                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={() => handleRemoveSkill(skill.catalog_item_id)}
                >
                  Usuń
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Dodawanie nowej umiejętności ze słownika catalog_items */}
      <div className="selector-box offering">
        <div
          style={{
            fontSize: "12px",
            fontWeight: 700,
            color: "#166534",
            textTransform: "uppercase",
            marginBottom: "10px",
          }}
        >
          Dodaj umiejętność ze słownika (catalog_items)
        </div>

        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
          <input
            type="text"
            className="field-input"
            style={{ flex: "1 1 160px" }}
            placeholder="Szukaj umiejętności..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />

          <select
            className="field-select"
            style={{ flex: "2 1 220px" }}
            value={effectiveSelectedId}
            onChange={(e) => setSelectedCatalogId(e.target.value)}
            disabled={availableToAdd.length === 0}
          >
            {availableToAdd.length === 0 ? (
              <option value="">Brak pasujących umiejętności do dodania</option>
            ) : (
              availableToAdd.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} (baza {item.base_market_points} pkt)
                </option>
              ))
            )}
          </select>

          <select
            className="field-select"
            style={{ width: "165px" }}
            value={newLevel}
            onChange={(e) => setNewLevel(Number(e.target.value))}
          >
            {[1, 2, 3, 4, 5].map((lvl) => (
              <option key={lvl} value={lvl}>
                Poziom {lvl} — {LEVEL_LABELS[lvl]}
              </option>
            ))}
          </select>

          <button
            type="button"
            className="btn btn-success"
            disabled={!effectiveSelectedId}
            onClick={handleAddSkill}
          >
            + Dodaj do profilu
          </button>
        </div>
      </div>
    </section>
  );
}
