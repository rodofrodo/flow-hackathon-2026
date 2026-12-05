import { useEffect, useMemo, useRef, useState } from "react";
import { authApi, catalogApi, skillsApi } from "../services/api";

const STEPS = [
  { id: "welcome", label: "Start" },
  { id: "profile", label: "Opis i zdjęcie" },
  { id: "skills", label: "Umiejętności" },
  { id: "summary", label: "Gotowe" },
];

const LEVEL_DESCRIPTIONS = {
  1: "1 — Podstawowa pomoc",
  2: "2 — Podstawowe zlecenia",
  3: "3 — Samodzielna realizacja",
  4: "4 — Zaawansowane zadania",
  5: "5 — Poziom ekspercki",
};

const BIO_TEMPLATES = [
  {
    label: "🔧 Majsterkowanie i naprawy",
    text: "Pomagam w drobnych naprawach domowych, elektryce i montażu. Chętnie wymienię się za świeże produkty lokalne lub pomoc w ogrodzie.",
  },
  {
    label: "🚐 Transport i pomoc",
    text: "Dysponuję autem z większym bagażnikiem i mogę pomóc w transporcie lub przeprowadzce na terenie okolicy.",
  },
  {
    label: "🌱 Ogród i lokalne produkty",
    text: "Uwielbiam prace w ogrodzie oraz lokalne przetwory. Szukam narzędzi lub wsparcia technicznego w zamian za pomoc.",
  },
  {
    label: "💻 IT i korepetycje",
    text: "Tworzę proste strony WWW i udzielam korepetycji z matematyki. W zamian chętnie przyjmę lokalne wyroby lub sprzęt.",
  },
];

const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
const SKILL_WEIGHT_ALPHA = 0.22;

function getInitials(name, username) {
  const source = (name || username || "U").trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export default function OnboardingWizard({ user, onSkip, onComplete }) {
  const [stepIndex, setStepIndex] = useState(0);
  const [direction, setDirection] = useState("forward");

  const [bio, setBio] = useState(user?.bio || "");
  const [avatarUrl, setAvatarUrl] = useState(user?.avatar_url || "");
  const [avatarError, setAvatarError] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef(null);

  const [catalogSkills, setCatalogSkills] = useState([]);
  const [skills, setSkills] = useState([]);
  const [loadingSkills, setLoadingSkills] = useState(true);
  const [skillSearch, setSkillSearch] = useState("");

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([catalogApi.listItems({ type: "SKILL" }), skillsApi.getMySkills()])
      .then(([catalogData, mySkillsData]) => {
        if (!active) return;
        setCatalogSkills(Array.isArray(catalogData) ? catalogData : []);
        setSkills(Array.isArray(mySkillsData) ? mySkillsData : []);
      })
      .catch(() => {
        if (active) {
          setCatalogSkills([]);
        }
      })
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

  const estimatedSkillBonus = useMemo(() => {
    const catalogMap = new Map(catalogSkills.map((item) => [item.id, item]));
    return skills.reduce((sum, skill) => {
      const cat = catalogMap.get(Number(skill.catalog_item_id));
      const base = cat?.base_market_points || skill.base_market_points || 50;
      const lvl = Number(skill.proficiency_level) || 3;
      return sum + Math.round(base * lvl * SKILL_WEIGHT_ALPHA);
    }, 0);
  }, [skills, catalogSkills]);

  function goToStep(nextIndex) {
    if (nextIndex === stepIndex) return;
    setDirection(nextIndex > stepIndex ? "forward" : "backward");
    setStepIndex(nextIndex);
  }

  function processAvatarFile(file) {
    setAvatarError("");
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setAvatarError("Wybierz plik graficzny (PNG, JPG, WebP).");
      return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
      setAvatarError("Zdjęcie nie może przekraczać 2 MB.");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setAvatarUrl(reader.result);
      }
    };
    reader.onerror = () => {
      setAvatarError("Nie udało się odczytać wybranego zdjęcia.");
    };
    reader.readAsDataURL(file);
  }

  function handleAvatarFileChange(e) {
    processAvatarFile(e.target.files?.[0]);
  }

  function handleDrop(e) {
    e.preventDefault();
    setIsDragging(false);
    processAvatarFile(e.dataTransfer.files?.[0]);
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
        skill.catalog_item_id === catalogItemId
          ? { ...skill, proficiency_level: level }
          : skill,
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
  const initials = getInitials(user?.name, user?.username);

  const trimmedBioLen = bio.trim().length;
  const bioPercent = Math.min(100, Math.round((trimmedBioLen / 120) * 100));
  const bioStatus =
    trimmedBioLen === 0
      ? { type: "neutral", text: "Wybierz gotowy szablon poniżej lub napisz własny opis" }
      : trimmedBioLen < 30
        ? { type: "warn", text: "Dobry początek — dopisz jeszcze w czym możesz pomóc" }
        : { type: "ok", text: "✓ Świetny, czytelny opis budujący zaufanie" };

  const impactPercent = Math.min(100, Math.round((estimatedSkillBonus / 150) * 100));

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
        {/* Klikalny pasek kroków i postępu */}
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
          {/* Karta 1: Powitanie */}
          {currentStep.id === "welcome" && (
            <div>
              <h2 className="auth-heading">Cześć, {user?.name || "nowy użytkowniku"}!</h2>
              <p className="auth-lead">
                Konto jest gotowe. W 3 krótkich krokach skonfigurujemy profil, który od razu
                podniesie Twoją pozycję w dopasowaniach.
              </p>

              <div className="wizard-feature-grid">
                <div className="wizard-feature-tile">
                  <div className="wizard-feature-icon">⚡</div>
                  <div>
                    <div style={{ fontWeight: 700, marginBottom: "3px" }}>
                      Wbudowane umiejętności
                    </div>
                    <div style={{ fontSize: "13px", color: "#475569" }}>
                      Twoje stałe kompetencje (poziom 1–5) działają w tle przy każdym ogłoszeniu i
                      automatycznie podbijają wynik dopasowania.
                    </div>
                  </div>
                </div>

                <div className="wizard-feature-tile">
                  <div className="wizard-feature-icon">🕒</div>
                  <div>
                    <div style={{ fontWeight: 700, marginBottom: "3px" }}>
                      Elastyczne terminy i okna czasowe
                    </div>
                    <div style={{ fontSize: "13px", color: "#475569" }}>
                      Ogłoszenia mogą mieć konkretne okno odbioru albo elastyczny termin wymiany w
                      ciągu tygodnia.
                    </div>
                  </div>
                </div>

                <div className="wizard-feature-tile">
                  <div className="wizard-feature-icon">📊</div>
                  <div>
                    <div style={{ fontWeight: 700, marginBottom: "3px" }}>
                      Przejrzyste punkty dopasowania
                    </div>
                    <div style={{ fontSize: "13px", color: "#475569" }}>
                      Zawsze widzisz dokładnie, ile punktów dają oferowane przedmioty, Twoje
                      umiejętności oraz bliskość lokalna.
                    </div>
                  </div>
                </div>
              </div>

              <div className="wizard-actions">
                <button type="button" className="btn" onClick={onSkip}>
                  Przejdź od razu do ogłoszeń
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => goToStep(1)}
                >
                  Konfiguruj profil →
                </button>
              </div>
            </div>
          )}

          {/* Karta 2: Opis i zdjęcie (Drag & Drop + szablony bio) */}
          {currentStep.id === "profile" && (
            <div>
              <h2 className="auth-heading">Przedstaw się społeczności</h2>
              <p className="auth-lead">
                Dodaj zdjęcie i krótki opis — kompletne profile zdobywają odpowiedzi znacznie
                szybciej.
              </p>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                style={{ display: "none" }}
                onChange={handleAvatarFileChange}
              />

              <div
                className={`avatar-dropzone ${isDragging ? "dragging" : ""}`}
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
              >
                {avatarUrl ? (
                  <img src={avatarUrl} alt="Podgląd zdjęcia profilowego" className="avatar-circle" />
                ) : (
                  <div className="avatar-circle avatar-initials">{initials}</div>
                )}

                <div style={{ flex: "1 1 200px" }}>
                  <div style={{ fontWeight: 700, fontSize: "14px", marginBottom: "4px" }}>
                    {isDragging
                      ? "Upuść zdjęcie tutaj..."
                      : avatarUrl
                        ? "✓ Zdjęcie profilowe gotowe"
                        : "Przeciągnij zdjęcie tutaj lub kliknij"}
                  </div>
                  <div style={{ fontSize: "12px", color: "#475569", marginBottom: "8px" }}>
                    PNG, JPG lub WebP do 2 MB
                  </div>
                  <div
                    style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      📷 {avatarUrl ? "Zmień plik" : "Wybierz z dysku"}
                    </button>
                    {avatarUrl && (
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        onClick={() => setAvatarUrl("")}
                      >
                        Usuń zdjęcie
                      </button>
                    )}
                  </div>
                  {avatarError && (
                    <div className="hint-pill hint-error" style={{ marginTop: "6px" }}>
                      {avatarError}
                    </div>
                  )}
                </div>
              </div>

              <div className="field-group">
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  <label className="field-label" htmlFor="wizard-bio">
                    Kilka słów o Tobie
                  </label>
                  <span className="hint-pill hint-neutral" style={{ fontSize: "12px" }}>
                    {bio.length} / 280
                  </span>
                </div>

                <textarea
                  id="wizard-bio"
                  className="field-textarea"
                  maxLength={280}
                  placeholder="Czym się zajmujesz, w czym chętnie pomagasz i czego szukasz lokalnie..."
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                />

                <div className="bio-meter-track" aria-hidden="true">
                  <div
                    className={`bio-meter-fill ${trimmedBioLen >= 30 ? "good" : ""}`}
                    style={{ width: `${bioPercent}%` }}
                  />
                </div>

                <div className="field-hint-row">
                  <span className={`hint-pill hint-${bioStatus.type}`}>{bioStatus.text}</span>
                </div>

                <div className="prompt-chip-row">
                  {BIO_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.label}
                      type="button"
                      className="prompt-chip"
                      onClick={() => setBio(tpl.text)}
                    >
                      {tpl.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="wizard-actions">
                <button type="button" className="btn" onClick={() => goToStep(0)}>
                  ← Wstecz
                </button>
                <div style={{ display: "flex", gap: "8px" }}>
                  <button type="button" className="btn" onClick={() => goToStep(2)}>
                    Pomiń krok
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => goToStep(2)}
                  >
                    Dalej →
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Karta 3: Umiejętności + żywy baner potencjału */}
          {currentStep.id === "skills" && (
            <div>
              <h2 className="auth-heading">Dodaj swoje umiejętności</h2>
              <p className="auth-lead">
                Wybierz kompetencje i ustaw poziom 1–5. Zobaczysz od razu, jaki bonus punktowy
                wnoszą do Twoich dopasowań.
              </p>

              <div className="impact-banner">
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: "8px",
                  }}
                >
                  <span style={{ fontSize: "13px", fontWeight: 700, color: "#166534" }}>
                    ⚡ Aktywny potencjał profilu
                  </span>
                  <span className="pill-badge pill-green">
                    {skills.length === 0
                      ? "Wybierz min. 1 umiejętność"
                      : `+${estimatedSkillBonus} pkt potencjału dopasowania`}
                  </span>
                </div>
                <div className="impact-meter-track" aria-hidden="true">
                  <div className="impact-meter-fill" style={{ width: `${impactPercent}%` }} />
                </div>
              </div>

              {loadingSkills ? (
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

                  {availableChips.length > 0 && (
                    <div className="skill-chip-grid">
                      {availableChips.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          className="skill-chip"
                          onClick={() => handleAddSkillChip(item)}
                        >
                          + {item.name}
                        </button>
                      ))}
                    </div>
                  )}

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
                            <div className="level-buttons">
                              {[1, 2, 3, 4, 5].map((lvl) => (
                                <button
                                  key={lvl}
                                  type="button"
                                  title={LEVEL_DESCRIPTIONS[lvl]}
                                  className={`level-btn ${
                                    skill.proficiency_level === lvl ? "active" : ""
                                  }`}
                                  onClick={() => handleSkillLevel(skill.catalog_item_id, lvl)}
                                >
                                  {lvl}
                                </button>
                              ))}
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
                      ))}
                    </div>
                  )}
                </>
              )}

              <div className="wizard-actions" style={{ marginTop: "20px" }}>
                <button type="button" className="btn" onClick={() => goToStep(1)}>
                  ← Wstecz
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => goToStep(3)}
                >
                  Podsumowanie →
                </button>
              </div>
            </div>
          )}

          {/* Karta 4: Podsumowanie + klikalna kompletność profilu */}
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
                  {avatarUrl ? (
                    <img src={avatarUrl} alt={user?.name} className="avatar-circle-sm" />
                  ) : (
                    <div className="avatar-circle-sm avatar-initials">{initials}</div>
                  )}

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
