import { useMemo, useState } from "react";

const STATUS_BADGE = {
  PENDING: { label: "Oczekuje na odpowiedź", className: "pill-amber" },
  ACCEPTED: { label: "Zaakceptowana", className: "pill-green" },
  REJECTED: { label: "Odrzucona", className: "pill-red" },
  COMPLETED: { label: "Zakończona", className: "pill-blue" },
};

const FILTER_TABS = [
  { id: "ALL", label: "Wszystkie" },
  { id: "PENDING", label: "Oczekujące" },
  { id: "ACCEPTED", label: "Zaakceptowane" },
  { id: "REJECTED", label: "Odrzucone" },
  { id: "COMPLETED", label: "Zakończone" },
];

function formatProposalDate(isoString) {
  if (!isoString) return "";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("pl-PL", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function MatchesList({ user, matches, onGoToFeed, onRequireAuth }) {
  const [expandedId, setExpandedId] = useState(null);
  const [statusFilter, setStatusFilter] = useState("ALL");

  const statusCounts = useMemo(() => {
    const counts = { ALL: matches.length, PENDING: 0, ACCEPTED: 0, REJECTED: 0, COMPLETED: 0 };
    for (const match of matches) {
      if (counts[match.status] !== undefined) {
        counts[match.status] += 1;
      }
    }
    return counts;
  }, [matches]);

  const filteredMatches = useMemo(() => {
    if (statusFilter === "ALL") return matches;
    return matches.filter((match) => match.status === statusFilter);
  }, [matches, statusFilter]);

  if (!user) {
    return (
      <section className="profile-card">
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
    <section className="profile-card">
      <div className="panel-card-header">
        <div>
          <h2>Moje propozycje wymiany</h2>
          <p className="app-subtitle">
            Śledź wysłane propozycje, wliczone umiejętności z profilu oraz status odpowiedzi.
          </p>
        </div>
        <button type="button" className="btn btn-sm" onClick={onGoToFeed}>
          ← Wróć do ogłoszeń
        </button>
      </div>

      {matches.length > 0 && (
        <div className="match-filter-bar" role="tablist" aria-label="Filtruj po statusie">
          {FILTER_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={statusFilter === tab.id}
              className={`btn btn-sm ${statusFilter === tab.id ? "btn-primary" : ""}`}
              onClick={() => setStatusFilter(tab.id)}
            >
              {tab.label} ({statusCounts[tab.id]})
            </button>
          ))}
        </div>
      )}

      {matches.length === 0 ? (
        <div
          style={{
            textAlign: "center",
            padding: "32px 16px",
            borderRadius: "12px",
            border: "1px dashed #cbd5e1",
            backgroundColor: "#f8fafc",
            color: "#475569",
          }}
        >
          <p style={{ margin: "0 0 12px 0", fontSize: "14px" }}>
            Nie wysłałeś jeszcze żadnej propozycji wymiany.
          </p>
          <button type="button" className="btn btn-primary" onClick={onGoToFeed}>
            Przeglądaj dopasowane ogłoszenia
          </button>
        </div>
      ) : filteredMatches.length === 0 ? (
        <div
          style={{
            textAlign: "center",
            padding: "28px 16px",
            borderRadius: "12px",
            border: "1px dashed #cbd5e1",
            backgroundColor: "#f8fafc",
            color: "#475569",
          }}
        >
          <p style={{ margin: "0 0 10px 0", fontSize: "14px" }}>
            Brak propozycji w wybranym statusie.
          </p>
          <button type="button" className="btn btn-sm" onClick={() => setStatusFilter("ALL")}>
            Pokaż wszystkie
          </button>
        </div>
      ) : (
        <div className="match-list">
          {filteredMatches.map((match) => {
            const badge = STATUS_BADGE[match.status] || {
              label: match.status,
              className: "pill-gray",
            };
            const isOpen = expandedId === match.id;
            const sentDate = formatProposalDate(match.created_at);

            return (
              <article key={match.id} className="match-card">
                <div className="panel-card-header" style={{ marginBottom: "12px" }}>
                  <div>
                    <h3 style={{ fontSize: "17px", marginBottom: "4px" }}>
                      {match.listing_title}
                    </h3>
                    <div style={{ fontSize: "13px", color: "#475569" }}>
                      Autor: <strong>{match.author_name || "Wystawiający"}</strong>
                      {sentDate ? ` • Wysłano: ${sentDate}` : ""}
                    </div>
                  </div>

                  <div
                    style={{
                      display: "flex",
                      gap: "8px",
                      alignItems: "center",
                      flexWrap: "wrap",
                    }}
                  >
                    <span className={`pill-badge ${badge.className}`}>{badge.label}</span>
                    <span className="match-score-pill">{match.match_score} pkt</span>
                  </div>
                </div>

                <div className="auth-grid-2">
                  <div className="match-detail-box skills">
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
                      <span style={{ fontSize: "13px", color: "#475569" }}>Brak dopasowań</span>
                    )}
                  </div>

                  <div className="match-detail-box items">
                    <div
                      style={{
                        fontSize: "11px",
                        fontWeight: 700,
                        color: "#1e40af",
                        textTransform: "uppercase",
                        marginBottom: "6px",
                      }}
                    >
                      Zaproponowane zasoby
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
                        Wymiana w oparciu o umiejętności z profilu
                      </span>
                    )}
                  </div>
                </div>

                {match.note && <blockquote className="match-note-quote">💬 „{match.note}”</blockquote>}

                {Array.isArray(match.messages) && match.messages.length > 0 && (
                  <div className="proposal-thread" style={{ marginTop: "10px" }}>
                    {match.messages.map((msg) => (
                      <div key={msg.id} className="thread-msg mine">
                        <div className="thread-msg-meta">
                          <strong>{msg.sender_name || match.author_name || "Autor"}</strong>
                          {formatProposalDate(msg.created_at)
                            ? ` • ${formatProposalDate(msg.created_at)}`
                            : ""}
                        </div>
                        <div>{msg.text}</div>
                      </div>
                    ))}
                  </div>
                )}

                {match.score_breakdown && (
                  <div style={{ marginTop: "12px" }}>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => setExpandedId(isOpen ? null : match.id)}
                    >
                      {isOpen ? "Ukryj rozbicie ▲" : "Zobacz rozbicie punktacji ▼"}
                    </button>

                    <div className={`collapse-reveal ${isOpen ? "open" : ""}`}>
                      <div className="collapse-reveal-inner">
                        <div className="match-breakdown-box">
                          <div>
                            • Punkty za zasoby:{" "}
                            <strong>+{match.score_breakdown.items_points} pkt</strong>
                          </div>
                          <div>
                            • Twoje umiejętności:{" "}
                            <strong>+{match.score_breakdown.passive_skills_points} pkt</strong>
                          </div>
                          {match.score_breakdown.sponsor_bonus > 0 && (
                            <div>
                              • Bonus partnera:{" "}
                              <strong>+{match.score_breakdown.sponsor_bonus} pkt</strong>
                            </div>
                          )}
                          <div>
                            • Zgodność terminu i odległości:{" "}
                            <strong>×{match.score_breakdown.time_factor}</strong> /{" "}
                            <strong>×{match.score_breakdown.geo_factor}</strong>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
