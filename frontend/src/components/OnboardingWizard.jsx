import { useEffect, useMemo, useRef, useState } from "react";
import { authApi, catalogApi, skillsApi } from "../services/api";

const STEPS = [
  { id: "welcome", label: "Start" },
  { id: "profile", label: "Opis i zdjęcie" },
  { id: "skills", label: "Umiejętności" },
  { id: "summary", label: "Gotowe" },
];

const LEVEL_LABELS = {
  1: "Podstawowy",
  2: "Początkujący",
  3: "Średni",
  4: "Zaawansowany",
  5: "Ekspert",
};

const MAX_AVATAR_BYTES = 2 * 1024 * 1024;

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

  const [bio, setBio] = useState(user?.bio || "");
  const [avatarUrl, setAvatarUrl] = useState(user?.avatar_url || "");
  const [avatarError, setAvatarError] = useState("");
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

  function handleAvatarFileChange(e) {
    setAvatarError("");
    const file = e.target.files?.[0];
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

  function handleAddSkillChip(item) {
    setSkills((prev) => {
      if (prev.some((s) => Number(s.catalog_item_id) === item.id)) return prev;
      return [
        ...prev,
        {
          catalog_item_id: item.id,
          name: item.name,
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

  return (
    <div className="wizard-wrapper">
      <section className="wizard-card" aria-label="Samouczek konfiguracji profilu">
        {/* Pasek postępu */}
        <div className="wizard-steps-meta">
          <span>
            Krok {stepIndex + 1} z {STEPS.length} • <strong>{currentStep.label}</strong>
          </span>
          <button type="button" className="auth-link-btn" onClick={onSkip}>
            Pomiń samouczek
          </button>
        </div>

        <div className="wizard-progress-bar" aria-hidden="true">
          <div className="wizard-progress-fill" style={{ width: `${progressPercent}%` }} />
        </div>

        {/* Karta 1: Powitanie */}
        {currentStep.id === "welcome" && (
          <div>
            <h2 className="auth-heading">Cześć, {user?.name || "nowy użytkowniku"}!</h2>
            <p className="auth-lead">
              Konto jest gotowe. W 3 krótkich krokach pokażemy Ci jak działa platforma i
              uzupełnimy Twój profil pod wyższe dopasowania.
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
                    Tryby STRICT i FLEXIBLE
                  </div>
                  <div style={{ fontSize: "13px", color: "#475569" }}>
                    Ogłoszenia mogą mieć konkretne okno odbioru (np. świeże plony) albo elastyczny
                    termin wymiany w ciągu tygodnia.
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
                onClick={() => setStepIndex(1)}
              >
                Konfiguruj profil →
              </button>
            </div>
          </div>
        )}

        {/* Karta 2: Opis i zdjęcie */}
        {currentStep.id === "profile" && (
          <div>
            <h2 className="auth-heading">Przedstaw się społeczności</h2>
            <p className="auth-lead">
              Dodaj zdjęcie profilowe i krótki opis — inni użytkownicy chętniej wymieniają się z
              uzupełnionymi profilami.
            </p>

            <div className="wizard-avatar-row">
              {avatarUrl ? (
                <img src={avatarUrl} alt="Podgląd zdjęcia profilowego" className="avatar-circle" />
              ) : (
                <div className="avatar-circle avatar-initials">{initials}</div>
              )}

              <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    style={{ display: "none" }}
                    onChange={handleAvatarFileChange}
                  />
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    📷 {avatarUrl ? "Zmień zdjęcie" : "Wybierz zdjęcie"}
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
                <span style={{ fontSize: "12px", color: "#64748b" }}>
                  PNG, JPG lub WebP do 2 MB (opcjonalnie).
                </span>
                {avatarError && (
                  <span style={{ fontSize: "12px", color: "#991b1b" }}>{avatarError}</span>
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
                <span style={{ fontSize: "12px", color: "#64748b" }}>{bio.length} / 280</span>
              </div>
              <textarea
                id="wizard-bio"
                className="field-textarea"
                maxLength={280}
                placeholder="Np. Zajmuję się drobnymi naprawami elektryki i majsterkowaniem. Chętnie wymienię pomoc na lokalne warzywa lub narzędzia."
                value={bio}
                onChange={(e) => setBio(e.target.value)}
              />
            </div>

            <div className="wizard-actions">
              <button type="button" className="btn" onClick={() => setStepIndex(0)}>
                ← Wstecz
              </button>
              <div style={{ display: "flex", gap: "8px" }}>
                <button type="button" className="btn" onClick={() => setStepIndex(2)}>
                  Pomiń ten krok
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setStepIndex(2)}
                >
                  Dalej →
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Karta 3: Umiejętności i poziomy 1-5 */}
        {currentStep.id === "skills" && (
          <div>
            <h2 className="auth-heading">Dodaj swoje umiejętności</h2>
            <p className="auth-lead">
              Kliknij umiejętności, które posiadasz i określ swój poziom biegłości od 1 do 5. Będą
              automatycznie podnosić Twoje dopasowanie w ogłoszeniach.
            </p>

            {loadingSkills ? (
              <div className="alert-box alert-info">Ładowanie katalogu umiejętności...</div>
            ) : (
              <>
                <div className="field-group" style={{ marginBottom: "10px" }}>
                  <input
                    type="text"
                    className="auth-input"
                    placeholder="Szukaj umiejętności (np. elektryka, transport, ogród)..."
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
                    Nie wybrałeś jeszcze żadnej umiejętności — kliknij wybrany kafelek powyżej,
                    albo przejdź dalej.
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
                          <div style={{ fontSize: "12px", color: "#475569" }}>
                            Poziom {skill.proficiency_level}/5 —{" "}
                            {LEVEL_LABELS[skill.proficiency_level]}
                          </div>
                        </div>

                        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                          <div className="level-buttons">
                            {[1, 2, 3, 4, 5].map((lvl) => (
                              <button
                                key={lvl}
                                type="button"
                                title={LEVEL_LABELS[lvl]}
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
              <button type="button" className="btn" onClick={() => setStepIndex(1)}>
                ← Wstecz
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setStepIndex(3)}
              >
                Dalej →
              </button>
            </div>
          </div>
        )}

        {/* Karta 4: Podsumowanie */}
        {currentStep.id === "summary" && (
          <div>
            <h2 className="auth-heading">Wszystko gotowe!</h2>
            <p className="auth-lead">
              Tak wygląda Twój profil startowy. Zapisz konfigurację, aby przejść do
              dopasowanych ogłoszeń.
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
                {bio.trim() ? bio.trim() : "Brak opisu — możesz go dodać później w zakładce Profil."}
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

            <div className="wizard-actions" style={{ marginTop: "20px" }}>
              <button
                type="button"
                className="btn"
                disabled={saving}
                onClick={() => setStepIndex(2)}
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
      </section>
    </div>
  );
}
