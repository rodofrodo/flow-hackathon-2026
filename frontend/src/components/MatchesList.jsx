import { useState } from "react";

const STATUS_BADGE = {
  PENDING: { label: "Oczekuje (PENDING)", className: "pill-amber" },
  ACCEPTED: { label: "Zaakceptowana (ACCEPTED)", className: "pill-green" },
  COMPLETED: { label: "Zakończona (COMPLETED)", className: "pill-blue" },
};

export default function MatchesList({ user, matches, onGoToFeed, onRequireAuth }) {
  const [expandedId, setExpandedId] = useState(null);

  if (!user) {
    return (
      <section className="panel-card">
        <div className="panel-card-header">
          <h2>Moje propozycje wymiany</h2>
        </div>
        <div className="alert-box alert-info">
          Zaloguj się, aby zobaczyć wysłane propozycje wymiany i ich statusy.
        </div>
        <button type="button" className="btn btn-primary" onClick={onRequireAuth}>
          Przejdź do logowania
        </button>
      </section>
    );
  }

  return (
    <div>
      <section className="panel-card">
        <div className="panel-card-header">
          <div>
            <h2>Moje propozycje wymiany</h2>
            <p className="app-subtitle">
              Podgląd wysłanych propozycji wraz z automatycznie wliczonymi umiejętnościami i
              wyliczonym przez backend <code>match_score</code>.
            </p>
          </div>
          <button type="button" className="btn btn-sm" onClick={onGoToFeed}>
            ← Wróć do feedu ogłoszeń
          </button>
        </div>

        {matches.length === 0 ? (
          <div style={{ textAlign: "center", padding: "24px 12px", color: "#475569" }}>
            <p style={{ marginBottom: "12px" }}>Nie wysłałeś jeszcze żadnej propozycji wymiany.</p>
            <button type="button" className="btn btn-primary" onClick={onGoToFeed}>
              Przeglądaj dopasowane ogłoszenia
            </button>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
            {matches.map((match) => {
              const badge = STATUS_BADGE[match.status] || {
                label: match.status,
                className: "pill-gray",
              };
              const isOpen = expandedId === match.id;

              return (
                <article
                  key={match.id}
                  style={{
                    border: "1px solid #e2e8f0",
                    borderRadius: "10px",
                    padding: "16px",
                    backgroundColor: "#f8fafc",
                  }}
                >
                  <div className="panel-card-header" style={{ marginBottom: "10px" }}>
                    <div>
                      <h3 style={{ fontSize: "17px", marginBottom: "4px" }}>
                        {match.listing_title}
                      </h3>
                      <div style={{ fontSize: "13px", color: "#475569" }}>
                        Autor: <strong>{match.author_name || "Wystawiający"}</strong>
                      </div>
                    </div>

                    <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
                      <span className={`pill-badge ${badge.className}`}>{badge.label}</span>
                      <span className="pill-badge pill-blue">{match.match_score} pkt</span>
                    </div>
                  </div>

                  <div className="grid-2" style={{ marginBottom: "10px" }}>
                    <div className="selector-box offering" style={{ padding: "10px" }}>
                      <div
                        style={{
                          fontSize: "11px",
                          fontWeight: 700,
                          color: "#166534",
                          textTransform: "uppercase",
                          marginBottom: "6px",
                        }}
                      >
                        Wliczone umiejętności z profilu
                      </div>
                      {match.auto_included_skills?.length > 0 ? (
                        <ul style={{ margin: 0, paddingLeft: "18px", fontSize: "13px" }}>
                          {match.auto_included_skills.map((skill) => (
                            <li key={skill.catalog_item_id}>
                              <strong>{skill.name}</strong> (poziom {skill.proficiency_level}/5) → +
                              {skill.points} pkt
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <span style={{ fontSize: "13px", color: "#475569" }}>Brak</span>
                      )}
                    </div>

                    <div className="selector-box wanting" style={{ padding: "10px" }}>
                      <div
                        style={{
                          fontSize: "11px",
                          fontWeight: 700,
                          color: "#1e40af",
                          textTransform: "uppercase",
                          marginBottom: "6px",
                        }}
                      >
                        Zaproponowane zasoby z katalogu
                      </div>
                      {match.offered_items?.length > 0 ? (
                        <ul style={{ margin: 0, paddingLeft: "18px", fontSize: "13px" }}>
                          {match.offered_items.map((item) => (
                            <li key={item.catalog_item_id}>
                              <strong>{item.name}</strong> — {item.quantity} {item.unit}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <span style={{ fontSize: "13px", color: "#475569" }}>
                          Sama wartość umiejętności z profilu
                        </span>
                      )}
                    </div>
                  </div>

                  {match.note && (
                    <p style={{ fontSize: "13px", color: "#334155", margin: "0 0 10px 0" }}>
                      💬 <em>„{match.note}”</em>
                    </p>
                  )}

                  {match.score_breakdown && (
                    <div>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => setExpandedId(isOpen ? null : match.id)}
                      >
                        {isOpen ? "Ukryj rozbicie punktów ▲" : "Zobacz rozbicie punktów ▼"}
                      </button>

                      {isOpen && (
                        <div
                          style={{
                            marginTop: "10px",
                            backgroundColor: "#ffffff",
                            border: "1px dashed #cbd5e1",
                            borderRadius: "8px",
                            padding: "10px",
                            fontSize: "13px",
                          }}
                        >
                          <div>
                            • Przedmioty: <strong>+{match.score_breakdown.items_points} pkt</strong>
                          </div>
                          <div>
                            • Umiejętności:{" "}
                            <strong>+{match.score_breakdown.passive_skills_points} pkt</strong>
                          </div>
                          {match.score_breakdown.sponsor_bonus > 0 && (
                            <div>
                              • Bonus partnera:{" "}
                              <strong>+{match.score_breakdown.sponsor_bonus} pkt</strong>
                            </div>
                          )}
                          <div>
                            • Czas / dystans:{" "}
                            <strong>×{match.score_breakdown.time_factor}</strong> /{" "}
                            <strong>×{match.score_breakdown.geo_factor}</strong>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
