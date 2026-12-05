import { useEffect, useMemo, useState } from "react";
import { LEVEL_DESCRIPTIONS } from "../../config/constants.js";
import { skillsApi } from "../../services/api/index.js";
import { CollapseReveal } from "../../shared/ui/index.js";
import { calculateSkillPoints, estimateSkillsBonus } from "../../shared/utils/index.js";
import { useCatalogItems } from "../../state/catalogContext.js";
import SkillChipPicker from "./components/SkillChipPicker.jsx";
import SkillImpactBanner from "./components/SkillImpactBanner.jsx";
import SkillLevelButtons from "./components/SkillLevelButtons.jsx";

function cloneSkills(list) {
  return (Array.isArray(list) ? list : []).map((item) => ({ ...item }));
}

export default function SkillsManager({ onSkillsSaved }) {
  const { items: catalogSkills, loading: loadingCatalog, error: catalogError } =
    useCatalogItems("SKILL");

  const [skills, setSkills] = useState([]);
  const [savedSnapshot, setSavedSnapshot] = useState([]);
  const [loadingSkills, setLoadingSkills] = useState(true);
  const [saving, setSaving] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [newLevel, setNewLevel] = useState(3);

  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  useEffect(() => {
    let active = true;
    skillsApi
      .getMySkills()
      .then((mySkillsData) => {
        if (!active) return;
        const mySkills = cloneSkills(mySkillsData);
        setSkills(mySkills);
        setSavedSnapshot(cloneSkills(mySkills));
        setHasUnsavedChanges(false);
      })
      .catch((err) => {
        if (active) setError(err.message || "Nie udało się pobrać umiejętności.");
      })
      .finally(() => {
        if (active) setLoadingSkills(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const availableChips = useMemo(() => {
    const existingIds = new Set(skills.map((s) => Number(s.catalog_item_id)));
    const q = searchQuery.trim().toLowerCase();
    return catalogSkills.filter((item) => {
      if (existingIds.has(item.id)) return false;
      if (q && !item.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [skills, catalogSkills, searchQuery]);

  const activeSkillsCount = useMemo(
    () => skills.filter((s) => s.is_active !== false).length,
    [skills],
  );

  const estimatedBonus = useMemo(
    () => estimateSkillsBonus(skills, catalogSkills),
    [skills, catalogSkills],
  );

  function markDirty() {
    setHasUnsavedChanges(true);
    setSuccessMsg("");
  }

  function handleLevelChange(catalogItemId, level) {
    setSkills((prev) =>
      prev.map((skill) =>
        skill.catalog_item_id === catalogItemId ? { ...skill, proficiency_level: level } : skill,
      ),
    );
    markDirty();
  }

  function handleToggleActive(catalogItemId) {
    setSkills((prev) =>
      prev.map((skill) =>
        skill.catalog_item_id === catalogItemId ? { ...skill, is_active: !skill.is_active } : skill,
      ),
    );
    markDirty();
  }

  function handleRemoveSkill(catalogItemId) {
    setSkills((prev) => prev.filter((skill) => skill.catalog_item_id !== catalogItemId));
    markDirty();
  }

  function handleAddChip(item) {
    setSkills((prev) => {
      if (prev.some((s) => Number(s.catalog_item_id) === item.id)) return prev;
      return [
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
      ];
    });
    markDirty();
  }

  function handleDiscardChanges() {
    setSkills(cloneSkills(savedSnapshot));
    setHasUnsavedChanges(false);
    setError("");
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
      const nextSaved = cloneSkills(saved);
      setSkills(nextSaved);
      setSavedSnapshot(cloneSkills(nextSaved));
      setHasUnsavedChanges(false);
      setSuccessMsg(
        "Zapisano umiejętności! Wynik dopasowania w tablicy ogłoszeń został automatycznie przeliczony.",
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

  if (loadingSkills || loadingCatalog) {
    return <section className="profile-card">Ładowanie Twoich umiejętności...</section>;
  }

  const displayError = error || catalogError;

  return (
    <section className="profile-card">
      <div className="panel-card-header">
        <div>
          <h2>Wbudowane umiejętności</h2>
          <p className="app-subtitle">
            Aktywne umiejętności działają w tle przy każdym ogłoszeniu i podnoszą Twój wynik
            dopasowania.
          </p>
        </div>

        <button
          type="button"
          className="btn btn-primary"
          disabled={saving || !hasUnsavedChanges}
          onClick={handleSave}
        >
          {saving ? "Zapisywanie..." : "Zapisz umiejętności"}
        </button>
      </div>

      <SkillImpactBanner
        title={`⚡ Aktywne w tle: ${activeSkillsCount} z ${skills.length} umiejętności`}
        badgeText={
          activeSkillsCount === 0
            ? "Brak aktywnych bonusów"
            : `+${estimatedBonus} pkt potencjału dopasowania`
        }
        points={estimatedBonus}
      />

      <CollapseReveal open={hasUnsavedChanges}>
        <div className="skills-unsaved-bar">
          <span style={{ fontSize: "13px", fontWeight: 600, color: "#92400e" }}>
            Masz niezapisane zmiany w umiejętnościach.
          </span>
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            <button
              type="button"
              className="btn btn-sm"
              disabled={saving}
              onClick={handleDiscardChanges}
            >
              Cofnij zmiany
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={saving}
              onClick={handleSave}
            >
              {saving ? "Zapisywanie..." : "Zapisz teraz"}
            </button>
          </div>
        </div>
      </CollapseReveal>

      {displayError && <div className="alert-box alert-error">{displayError}</div>}
      {successMsg && <div className="alert-box alert-success">{successMsg}</div>}

      {skills.length === 0 ? (
        <div className="alert-box alert-info" style={{ textAlign: "center", padding: "20px" }}>
          Nie masz jeszcze żadnych wbudowanych umiejętności. Kliknij wybraną pozycję poniżej, aby ją
          dodać.
        </div>
      ) : (
        <div className="skills-list">
          {skills.map((skill) => {
            const isActive = skill.is_active !== false;
            const skillPoints = calculateSkillPoints(
              skill.base_market_points,
              skill.proficiency_level,
            );

            return (
              <div
                key={skill.catalog_item_id}
                className={`skill-card ${isActive ? "" : "muted"}`}
              >
                <div style={{ flex: "1 1 220px" }}>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                      flexWrap: "wrap",
                      marginBottom: "4px",
                    }}
                  >
                    <strong style={{ fontSize: "15px", color: "#0f172a" }}>{skill.name}</strong>
                    <span className={`pill-badge ${isActive ? "pill-green" : "pill-gray"}`}>
                      {isActive ? `+${skillPoints} pkt` : "Wyciszona"}
                    </span>
                  </div>
                  <div className="hint-pill hint-neutral" style={{ fontSize: "12px" }}>
                    {LEVEL_DESCRIPTIONS[skill.proficiency_level]}
                  </div>
                </div>

                <div className="skill-card-controls">
                  <div>
                    <div style={{ fontSize: "11px", color: "#64748b", marginBottom: "3px" }}>
                      Poziom (1–5)
                    </div>
                    <SkillLevelButtons
                      skillName={skill.name}
                      value={skill.proficiency_level}
                      onChange={(lvl) => handleLevelChange(skill.catalog_item_id, lvl)}
                    />
                  </div>

                  <div className="toggle-switch-wrap">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={isActive}
                      aria-label={`Aktywuj umiejętność ${skill.name} w tle`}
                      className={`toggle-switch ${isActive ? "on" : ""}`}
                      onClick={() => handleToggleActive(skill.catalog_item_id)}
                    >
                      <span className="toggle-switch-knob" />
                    </button>
                    <span>{isActive ? "Aktywna" : "Wyłączona"}</span>
                  </div>

                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    onClick={() => handleRemoveSkill(skill.catalog_item_id)}
                  >
                    Usuń
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="skill-add-panel">
        <div
          style={{
            fontSize: "12px",
            fontWeight: 700,
            color: "#334155",
            textTransform: "uppercase",
            marginBottom: "10px",
          }}
        >
          Dodaj umiejętność ze słownika
        </div>

        <div className="skill-add-toolbar">
          <input
            type="text"
            className="auth-input"
            style={{ flex: "1 1 220px" }}
            placeholder="Szukaj umiejętności (np. elektryka, transport)..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />

          <select
            className="auth-input"
            style={{ width: "220px" }}
            aria-label="Startowy poziom biegłości"
            value={newLevel}
            onChange={(e) => setNewLevel(Number(e.target.value))}
          >
            {[1, 2, 3, 4, 5].map((lvl) => (
              <option key={lvl} value={lvl}>
                Startowy poziom: {LEVEL_DESCRIPTIONS[lvl]}
              </option>
            ))}
          </select>
        </div>

        <SkillChipPicker
          chips={availableChips}
          onSelect={handleAddChip}
          emptyMessage={
            searchQuery.trim()
              ? "Brak pasujących umiejętności do dodania."
              : "Wszystkie umiejętności ze słownika zostały już dodane do Twojego profilu."
          }
        />
      </div>
    </section>
  );
}
