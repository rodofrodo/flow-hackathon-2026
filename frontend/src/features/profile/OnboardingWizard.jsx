import { useEffect, useMemo, useState } from "react";
import { BIO_TEMPLATES, LEVEL_DESCRIPTIONS } from "../../config/constants.js";
import { authApi, skillsApi } from "../../services/api/index.js";
import { Avatar, AvatarDropzone, BioField } from "../../shared/ui/index.js";
import { estimateSkillsBonus } from "../../shared/utils/index.js";
import { useCatalogItems } from "../../state/catalogContext.js";
import SkillChipPicker from "./components/SkillChipPicker.jsx";
import SkillImpactBanner from "./components/SkillImpactBanner.jsx";
import SkillLevelButtons from "./components/SkillLevelButtons.jsx";

const STEPS = [
  { id: "welcome", label: "Start" },
  { id: "profile", label: "Opis i zdjęcie" },
  { id: "skills", label: "Umiejętności" },
  { id: "summary", label: "Gotowe" },
];

const FEATURE_TILES = [
  {
    icon: "⚡",
    title: "Wbudowane umiejętności",
    desc: "Twoje stałe kompetencje (poziom 1–5) działają w tle przy każdym ogłoszeniu i automatycznie podbijają wynik dopasowania.",
  },
  {
    icon: "🕒",
    title: "Elastyczne terminy i okna czasowe",
    desc: "Ogłoszenia mogą mieć konkretne okno odbioru albo elastyczny termin wymiany w ciągu tygodnia.",
  },
  {
    icon: "📊",
    title: "Przejrzyste punkty dopasowania",
    desc: "Zawsze widzisz dokładnie, ile punktów dają oferowane przedmioty, Twoje umiejętności oraz bliskość lokalna.",
  },
];

export default function OnboardingWizard({ user, onSkip, onComplete }) {
  const { items: catalogSkills, loading: loadingCatalog } = useCatalogItems("SKILL");

  const [stepIndex, setStepIndex] = useState(0);
  const [direction, setDirection] = useState("forward");

  const [bio, setBio] = useState(user?.bio || "");
  const [avatarUrl, setAvatarUrl] = useState(user?.avatar_url || "");
  const [avatarError, setAvatarError] = useState("");

  const [skills, setSkills] = useState([]);
  const [loadingSkills, setLoadingSkills] = useState(true);
  const [skillSearch, setSkillSearch] = useState("");

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  useEffect(() => {
    let active = true;
    skillsApi
      .getMySkills()
      .then((mySkillsData) => {
        if (active) setSkills(Array.isArray(mySkillsData) ? mySkillsData : []);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingSkills(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const availableChips = useMemo(() => {
    const selectedIds = new Set(skills.map((s) => Number(s.catalog_item_id)));
    const q = skillSearch.trim().toLowerCase();
    return catalogSkills.filter((item) => {
      if (selectedIds.has(item.id)) return false;
      if (q && !item.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [catalogSkills, skills, skillSearch]);

  const estimatedSkillBonus = useMemo(
    () => estimateSkillsBonus(skills, catalogSkills),
    [skills, catalogSkills],
  );

  function goToStep(nextIndex) {
    if (nextIndex === stepIndex) return;
    setDirection(nextIndex > stepIndex ? "forward" : "backward");
    setStepIndex(nextIndex);
  }

  function handleAddSkillChip(item) {
    setSkills((prev) => {
      if (prev.some((s) => Number(s.catalog_item_id) === item.id)) return prev;
      return [
        ...prev,
        {
          catalog_item_id: item.id,
          name: item.name,
          base_market_points: item.base_market_points,
          proficiency_level: 3,
          is_active: true,
        },
      ];
    });
  }

  function handleSkillLevel(catalogItemId, level) {
    setSkills((prev) =>
      prev.map((skill) =>
        skill.catalog_item_id === catalogItemId ? { ...skill, proficiency_level: level } : skill,
      ),
    );
  }

  function handleRemoveSkill(catalogItemId) {
    setSkills((prev) => prev.filter((skill) => skill.catalog_item_id !== catalogItemId));
  }

  async function handleFinish() {
    setSaveError("");
    setSaving(true);
    try {
      const updatedUser = await authApi.updateProfile({
        bio: bio.trim(),
        avatar_url: avatarUrl,
      });

      const skillsPayload = skills.map((s) => ({
        catalog_item_id: Number(s.catalog_item_id),
        proficiency_level: Number(s.proficiency_level) || 3,
        is_active: s.is_active !== false,
      }));
      await skillsApi.updateMySkills(skillsPayload);

      onComplete(updatedUser);
    } catch (err) {
      setSaveError(err.message || "Nie udało się zapisać konfiguracji profilu.");
    } finally {
      setSaving(false);
    }
  }

  const currentStep = STEPS[stepIndex];
  const progressPercent = Math.round(((stepIndex + 1) / STEPS.length) * 100);
  const trimmedBioLen = bio.trim().length;
  const bioStatus =
    trimmedBioLen === 0
      ? { type: "neutral", text: "Wybierz gotowy szablon poniżej lub napisz własny opis" }
      : trimmedBioLen < 30
        ? { type: "warn", text: "Dobry początek — dopisz jeszcze w czym możesz pomóc" }
        : { type: "ok", text: "✓ Świetny, czytelny opis budujący zaufanie" };

  const checklist = [
    { id: "account", label: "Dane konta", done: true, targetStep: 0 },
    { id: "avatar", label: "Zdjęcie profilowe", done: Boolean(avatarUrl), targetStep: 1 },
    { id: "bio", label: "Opis profilu", done: trimmedBioLen > 0, targetStep: 1 },
    { id: "skills", label: "Umiejętności", done: skills.length > 0, targetStep: 2 },
  ];
  const completenessPercent = Math.round(
    (checklist.filter((item) => item.done).length / checklist.length) * 100,
  );

  return (
    <div className="wizard-wrapper">
      <section className="wizard-card" aria-label="Samouczek konfiguracji profilu">
        <div className="wizard-steps-meta">
          <div className="wizard-step-pills" role="tablist" aria-label="Kroki konfiguracji">
            {STEPS.map((step, idx) => (
              <button
                key={step.id}
                type="button"
                className={`wizard-step-pill ${
                  idx === stepIndex ? "active" : idx < stepIndex ? "done" : ""
                }`}
                onClick={() => goToStep(idx)}
              >
                {idx < stepIndex ? "✓ " : `${idx + 1}. `}
                {step.label}
              </button>
            ))}
          </div>

          <button type="button" className="auth-link-btn" onClick={onSkip}>
            Pomiń
          </button>
        </div>

        <div className="wizard-progress-bar" aria-hidden="true">
          <div className="wizard-progress-fill" style={{ width: `${progressPercent}%` }} />
        </div>

        <div
          key={currentStep.id}
          className={`wizard-step-body ${direction === "backward" ? "dir-backward" : "dir-forward"}`}
        >
          {currentStep.id === "welcome" && (
            <div>
              <h2 className="auth-heading">Cześć, {user?.name || "nowy użytkowniku"}!</h2>
              <p className="auth-lead">
                Konto jest gotowe. W 3 krótkich krokach skonfigurujemy profil, który od razu
                podniesie Twoją pozycję w dopasowaniach.
              </p>

              <div className="wizard-feature-grid">
                {FEATURE_TILES.map((tile) => (
                  <div key={tile.title} className="wizard-feature-tile">
                    <div className="wizard-feature-icon">{tile.icon}</div>
                    <div>
                      <div style={{ fontWeight: 700, marginBottom: "3px" }}>{tile.title}</div>
                      <div style={{ fontSize: "13px", color: "#475569" }}>{tile.desc}</div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="wizard-actions">
                <button type="button" className="btn" onClick={onSkip}>
                  Przejdź od razu do ogłoszeń
                </button>
                <button type="button" className="btn btn-primary" onClick={() => goToStep(1)}>
                  Konfiguruj profil →
                </button>
              </div>
            </div>
          )}

          {currentStep.id === "profile" && (
            <div>
              <h2 className="auth-heading">Przedstaw się społeczności</h2>
              <p className="auth-lead">
                Dodaj zdjęcie i krótki opis — kompletne profile zdobywają odpowiedzi znacznie
                szybciej.
              </p>

              <AvatarDropzone
                avatarUrl={avatarUrl}
                name={user?.name}
                username={user?.username}
                onChange={setAvatarUrl}
                onError={setAvatarError}
                inlineError={avatarError}
              />

              <BioField
                id="wizard-bio"
                label="Kilka słów o Tobie"
                value={bio}
                onChange={setBio}
                placeholder="Czym się zajmujesz, w czym chętnie pomagasz i czego szukasz lokalnie..."
                templates={BIO_TEMPLATES}
                statusHint={bioStatus}
              />

              <div className="wizard-actions">
                <button type="button" className="btn" onClick={() => goToStep(0)}>
                  ← Wstecz
                </button>
                <div style={{ display: "flex", gap: "8px" }}>
                  <button type="button" className="btn" onClick={() => goToStep(2)}>
                    Pomiń krok
                  </button>
                  <button type="button" className="btn btn-primary" onClick={() => goToStep(2)}>
                    Dalej →
                  </button>
                </div>
              </div>
            </div>
          )}

          {currentStep.id === "skills" && (
            <div>
              <h2 className="auth-heading">Dodaj swoje umiejętności</h2>
              <p className="auth-lead">
                Wybierz kompetencje i ustaw poziom 1–5. Zobaczysz od razu, jaki bonus punktowy
                wnoszą do Twoich dopasowań.
              </p>

              <SkillImpactBanner
                title="⚡ Aktywny potencjał profilu"
                badgeText={
                  skills.length === 0
                    ? "Wybierz min. 1 umiejętność"
                    : `+${estimatedSkillBonus} pkt potencjału dopasowania`
                }
                points={estimatedSkillBonus}
                maxPoints={150}
              />

              {loadingSkills || loadingCatalog ? (
                <div className="alert-box alert-info">Ładowanie katalogu umiejętności...</div>
              ) : (
                <>
                  <div className="field-group" style={{ marginBottom: "10px" }}>
                    <input
                      type="text"
                      className="auth-input"
                      placeholder="Filtruj umiejętności (np. elektryka, transport, ogród)..."
                      value={skillSearch}
                      onChange={(e) => setSkillSearch(e.target.value)}
                    />
                  </div>

                  <SkillChipPicker chips={availableChips} onSelect={handleAddSkillChip} />

                  {skills.length === 0 ? (
                    <div className="alert-box alert-info" style={{ marginTop: "12px" }}>
                      Kliknij dowolny kafelek powyżej, aby dodać swoją pierwszą umiejętność.
                    </div>
                  ) : (
                    <div
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        gap: "8px",
                        marginTop: "14px",
                      }}
                    >
                      {skills.map((skill) => (
                        <div key={skill.catalog_item_id} className="skill-row">
                          <div style={{ flex: "1 1 180px" }}>
                            <div style={{ fontWeight: 700, fontSize: "14px" }}>{skill.name}</div>
                            <div className="hint-pill hint-ok" style={{ fontSize: "12px" }}>
                              {LEVEL_DESCRIPTIONS[skill.proficiency_level]}
                            </div>
                          </div>

                          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                            <SkillLevelButtons
                              skillName={skill.name}
                              value={skill.proficiency_level}
                              onChange={(lvl) => handleSkillLevel(skill.catalog_item_id, lvl)}
                            />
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
                </>
              )}

              <div className="wizard-actions" style={{ marginTop: "20px" }}>
                <button type="button" className="btn" onClick={() => goToStep(1)}>
                  ← Wstecz
                </button>
                <button type="button" className="btn btn-primary" onClick={() => goToStep(3)}>
                  Podsumowanie →
                </button>
              </div>
            </div>
          )}

          {currentStep.id === "summary" && (
            <div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: "8px",
                  marginBottom: "4px",
                }}
              >
                <h2 className="auth-heading" style={{ margin: 0 }}>
                  Wszystko gotowe!
                </h2>
                <span className="pill-badge pill-green">
                  Kompletność profilu: {completenessPercent}%
                </span>
              </div>
              <p className="auth-lead">
                Sprawdź podgląd swojego profilu. Kliknij brakujący element, jeśli chcesz go od razu
                uzupełnić.
              </p>

              {saveError && <div className="alert-box alert-error">{saveError}</div>}

              <div className="wizard-summary-card">
                <div style={{ display: "flex", alignItems: "center", gap: "14px", flexWrap: "wrap" }}>
                  <Avatar
                    src={avatarUrl}
                    name={user?.name}
                    username={user?.username}
                    size="sm"
                  />

                  <div>
                    <div style={{ fontWeight: 700, fontSize: "16px" }}>
                      {user?.name}{" "}
                      {user?.username && (
                        <span style={{ color: "#64748b", fontWeight: 500 }}>@{user.username}</span>
                      )}
                    </div>
                    <div style={{ fontSize: "13px", color: "#475569" }}>
                      📍 {user?.location?.label || "Lokalizacja ustawiona"} • {user?.email}
                    </div>
                  </div>
                </div>

                <div className="profile-bio-box" style={{ marginTop: "12px" }}>
                  {bio.trim() ? (
                    bio.trim()
                  ) : (
                    <span style={{ color: "#64748b" }}>
                      Brak opisu — kliknij „Opis profilu” poniżej, aby dodać.
                    </span>
                  )}
                </div>

                <div style={{ marginTop: "12px" }}>
                  <div
                    style={{
                      fontSize: "12px",
                      fontWeight: 700,
                      color: "#475569",
                      marginBottom: "6px",
                      textTransform: "uppercase",
                    }}
                  >
                    Wbudowane umiejętności ({skills.length})
                  </div>
                  {skills.length === 0 ? (
                    <span style={{ fontSize: "13px", color: "#64748b" }}>
                      Brak dodanych umiejętności na start
                    </span>
                  ) : (
                    <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                      {skills.map((skill) => (
                        <span key={skill.catalog_item_id} className="pill-badge pill-green">
                          {skill.name} • {skill.proficiency_level}/5
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="completeness-list">
                {checklist.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={`completeness-item ${item.done ? "done" : ""}`}
                    onClick={() => {
                      if (!item.done) goToStep(item.targetStep);
                    }}
                  >
                    <span>
                      {item.done ? "✓ " : "○ "}
                      {item.label}
                    </span>
                    {!item.done && (
                      <span style={{ fontSize: "11px", color: "#0f172a" }}>Uzupełnij →</span>
                    )}
                  </button>
                ))}
              </div>

              <div className="wizard-actions" style={{ marginTop: "20px" }}>
                <button
                  type="button"
                  className="btn"
                  disabled={saving}
                  onClick={() => goToStep(2)}
                >
                  ← Wstecz
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={saving}
                  onClick={handleFinish}
                >
                  {saving ? "Zapisywanie..." : "Zapisz i przejdź do ogłoszeń"}
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
