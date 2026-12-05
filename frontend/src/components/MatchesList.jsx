import { useMemo, useState } from "react";
import { matchesApi } from "../services/api";
import EditProposalModal from "./EditProposalModal";

const STATUS_BADGE = {
  PENDING: { label: "Oczekuje na odpowiedź", className: "pill-amber", cardClass: "status-pending" },
  ACCEPTED: { label: "Zaakceptowana", className: "pill-green", cardClass: "status-accepted" },
  REJECTED: { label: "Odrzucona", className: "pill-red", cardClass: "status-rejected" },
  WITHDRAWN: { label: "Wycofana", className: "pill-gray", cardClass: "status-withdrawn" },
  COMPLETED: { label: "Zakończona", className: "pill-blue", cardClass: "status-completed" },
};

const FILTER_TABS = [
  { id: "ALL", label: "Wszystkie" },
  { id: "PENDING", label: "Oczekujące" },
  { id: "ACCEPTED", label: "Zaakceptowane" },
  { id: "REJECTED", label: "Odrzucone" },
  { id: "WITHDRAWN", label: "Wycofane" },
  { id: "COMPLETED", label: "Zakończone" },
];

const QUICK_CANDIDATE_REPLIES = [
  {
    label: "👋 Czy oferta jest aktualna?",
    text: "Cześć! Chciałem dopytać, czy ogłoszenie nadal jest aktualne?",
  },
  {
    label: "🕒 Mogę dopasować godzinę",
    text: "Jestem elastyczny co do godziny odbioru — daj znać, kiedy Ci pasuje.",
  },
  {
    label: "📍 Gdzie najlepiej się spotkać?",
    text: "Gdzie dokładnie możemy się spotkać lub przekazać rzeczy?",
  },
  {
    label: "🤝 Potwierdzam wymianę!",
    text: "Super, potwierdzam wszystkie ustalenia i widzimy się na wymianie!",
  },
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

export default function MatchesList({
  user,
  matches,
  listings = [],
  onGoToFeed,
  onRequireAuth,
  onDataChanged,
  onReproposeListing,
}) {
  const [expandedId, setExpandedId] = useState(null);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [replyDrafts, setReplyDrafts] = useState({});
  const [confirmWithdrawId, setConfirmWithdrawId] = useState(null);
  const [editingMatch, setEditingMatch] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const listingsById = useMemo(() => {
    return new Map(listings.map((item) => [item.id, item]));
  }, [listings]);

  const statusCounts = useMemo(() => {
    const counts = {
      ALL: matches.length,
      PENDING: 0,
      ACCEPTED: 0,
      REJECTED: 0,
      WITHDRAWN: 0,
      COMPLETED: 0,
    };
    for (const match of matches) {
      if (counts[match.status] !== undefined) {
        counts[match.status] += 1;
      }
    }
    return counts;
  }, [matches]);

  const filteredMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return matches.filter((match) => {
      if (statusFilter !== "ALL" && match.status !== statusFilter) return false;
      if (q) {
        const hit =
          match.listing_title?.toLowerCase().includes(q) ||
          match.author_name?.toLowerCase().includes(q) ||
          match.note?.toLowerCase().includes(q) ||
          (match.offered_items || []).some((i) => i.name?.toLowerCase().includes(q)) ||
          (match.auto_included_skills || []).some((s) => s.name?.toLowerCase().includes(q));
        if (!hit) return false;
      }
      return true;
    });
  }, [matches, statusFilter, searchQuery]);

  if (!user) {
    return (
      <section className="profile-card">
        <div className="panel-card-header">
          <h2>Zarządzanie wysłanymi propozycjami</h2>
        </div>
        <div className="alert-box alert-info">
          Zaloguj się, aby zarządzać swoimi odpowiedziami na ogłoszenia, edytować oferty i
          rozmawiać z wystawiającymi.
        </div>
        <button type="button" className="btn btn-primary" onClick={onRequireAuth}>
          Przejdź do logowania
        </button>
      </section>
    );
  }

  async function handleSendMessage(match) {
    const text = (replyDrafts[match.id] || "").trim();
    if (!text) return;
    setError("");
    setNotice("");
    setBusyId(match.id);
    try {
      await matchesApi.sendCandidateMessage(match.id, text);
      setReplyDrafts((prev) => ({ ...prev, [match.id]: "" }));
      setNotice(`Wysłano wiadomość w sprawie „${match.listing_title}”.`);
      if (onDataChanged) await onDataChanged();
    } catch (err) {
      setError(err.message || "Nie udało się wysłać wiadomości.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleWithdraw(match) {
    setError("");
    setNotice("");
    setBusyId(match.id);
    try {
      await matchesApi.withdrawMatch(match.id);
      setConfirmWithdrawId(null);
      setNotice(`Wycofano propozycję dla „${match.listing_title}”.`);
      if (onDataChanged) await onDataChanged();
    } catch (err) {
      setError(err.message || "Nie udało się wycofać propozycji.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleComplete(match) {
    setError("");
    setNotice("");
    setBusyId(match.id);
    try {
      await matchesApi.completeMatch(match.id);
      setNotice(`Oznaczono wymianę „${match.listing_title}” jako zakończoną.`);
      if (onDataChanged) await onDataChanged();
    } catch (err) {
      setError(err.message || "Nie udało się oznaczyć wymiany jako zakończonej.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(match) {
    setError("");
    setNotice("");
    setBusyId(match.id);
    try {
      await matchesApi.deleteMatch(match.id);
      setNotice(`Usunięto wpis „${match.listing_title}” z listy.`);
      if (onDataChanged) await onDataChanged();
    } catch (err) {
      setError(err.message || "Nie udało się usunąć propozycji.");
    } finally {
      setBusyId(null);
    }
  }

  const editingTargetListing = editingMatch ? listingsById.get(editingMatch.listing_id) || null : null;

  return (
    <div>
      {/* Górna karta podsumowania i filtrów */}
      <section className="profile-card">
        <div className="panel-card-header">
          <div>
            <h2>Zarządzanie wysłanymi propozycjami</h2>
            <p className="app-subtitle">
              Modyfikuj swoje odpowiedzi na czyjeś ogłoszenia, pisz z autorami, wycofuj zgłoszenia
              lub kończ zrealizowane wymiany.
            </p>
          </div>
          <button type="button" className="btn btn-sm" onClick={onGoToFeed}>
            ← Przeglądaj ogłoszenia
          </button>
        </div>

        <div className="my-stats-grid">
          <div className="my-stat-card">
            <span className="my-stat-value">{statusCounts.ALL}</span>
            <span className="my-stat-label">Wszystkie wysłane</span>
          </div>
          <div className={`my-stat-card ${statusCounts.PENDING > 0 ? "accent-amber" : ""}`}>
            <span className="my-stat-value">{statusCounts.PENDING}</span>
            <span className="my-stat-label">Oczekujące</span>
          </div>
          <div className="my-stat-card accent-green">
            <span className="my-stat-value">{statusCounts.ACCEPTED}</span>
            <span className="my-stat-label">Zaakceptowane</span>
          </div>
          <div className="my-stat-card accent-blue">
            <span className="my-stat-value">{statusCounts.COMPLETED}</span>
            <span className="my-stat-label">Zakończone</span>
          </div>
        </div>

        {matches.length > 0 && (
          <div className="feed-toolbar-row" style={{ marginTop: "14px" }}>
            <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }} role="tablist">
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

            <input
              type="text"
              className="auth-input"
              style={{ flex: "1 1 220px", maxWidth: "280px", height: "36px" }}
              placeholder="Szukaj po ogłoszeniu, autorze lub zasobie..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        )}
      </section>

      {notice && <div className="alert-box alert-success">{notice}</div>}
      {error && <div className="alert-box alert-error">{error}</div>}

      {/* Lista wysłanych propozycji */}
      {matches.length === 0 ? (
        <section
          className="profile-card"
          style={{
            textAlign: "center",
            padding: "40px 20px",
            color: "#475569",
          }}
        >
          <h3 style={{ margin: "0 0 8px 0" }}>Nie wysłałeś jeszcze żadnej propozycji wymiany</h3>
          <p style={{ margin: "0 0 16px 0", fontSize: "14px" }}>
            Wybierz interesujące ogłoszenie na tablicy i kliknij „Zaproponuj wymianę”.
          </p>
          <button type="button" className="btn btn-primary" onClick={onGoToFeed}>
            Przeglądaj dopasowane ogłoszenia
          </button>
        </section>
      ) : filteredMatches.length === 0 ? (
        <section
          className="profile-card"
          style={{
            textAlign: "center",
            padding: "32px 20px",
            color: "#64748b",
          }}
        >
          <p style={{ margin: "0 0 12px 0", fontSize: "14px" }}>
            Brak wysłanych propozycji pasujących do wybranych filtrów.
          </p>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              setStatusFilter("ALL");
              setSearchQuery("");
            }}
          >
            Pokaż wszystkie
          </button>
        </section>
      ) : (
        <div className="match-list">
          {filteredMatches.map((match) => {
            const badge = STATUS_BADGE[match.status] || {
              label: match.status,
              className: "pill-gray",
              cardClass: "",
            };
            const isOpen = expandedId === match.id;
            const sentDate = formatProposalDate(match.created_at);
            const draft = replyDrafts[match.id] || "";
            const isBusy = busyId === match.id;
            const isConfirmingWithdraw = confirmWithdrawId === match.id;
            const canChat = match.status === "PENDING" || match.status === "ACCEPTED";
            const targetListing = listingsById.get(match.listing_id) || null;
            const messages = Array.isArray(match.messages) ? match.messages : [];

            return (
              <article key={match.id} className={`incoming-proposal-card ${badge.cardClass}`}>
                <div className="panel-card-header" style={{ marginBottom: "12px" }}>
                  <div>
                    <h3 style={{ fontSize: "18px", marginBottom: "4px", color: "#0f172a" }}>
                      {match.listing_title}
                    </h3>
                    <div style={{ fontSize: "13px", color: "#475569" }}>
                      Autor ogłoszenia: <strong>{match.author_name || "Wystawiający"}</strong>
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

                {/* Wątek rozmowy z autorem ogłoszenia */}
                {(match.note || messages.length > 0) && (
                  <div className="proposal-thread">
                    {match.note && (
                      <div className="thread-msg mine">
                        <div className="thread-msg-meta">
                          <strong>Ty (zgłoszenie początkowe)</strong>
                          {sentDate ? ` • ${sentDate}` : ""}
                        </div>
                        <div>{match.note}</div>
                      </div>
                    )}

                    {messages.map((msg) => {
                      const isMine = msg.sender === "candidate";
                      const msgTime = formatProposalDate(msg.created_at);
                      return (
                        <div key={msg.id} className={`thread-msg ${isMine ? "mine" : ""}`}>
                          <div className="thread-msg-meta">
                            <strong>
                              {isMine ? "Ty" : msg.sender_name || match.author_name || "Autor"}
                            </strong>
                            {msgTime ? ` • ${msgTime}` : ""}
                          </div>
                          <div>{msg.text}</div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Panel wiadomości kandydata */}
                {canChat && (
                  <div className="proposal-reply-box">
                    <div className="prompt-chip-row" style={{ marginBottom: "8px" }}>
                      {QUICK_CANDIDATE_REPLIES.map((qr) => (
                        <button
                          key={qr.label}
                          type="button"
                          className="prompt-chip"
                          onClick={() =>
                            setReplyDrafts((prev) => ({
                              ...prev,
                              [match.id]: qr.text,
                            }))
                          }
                        >
                          {qr.label}
                        </button>
                      ))}
                    </div>

                    <div className="proposal-reply-row">
                      <input
                        type="text"
                        className="auth-input"
                        style={{ flex: "1 1 220px", height: "38px" }}
                        maxLength={500}
                        placeholder="Napisz wiadomość do autora ogłoszenia..."
                        value={draft}
                        onChange={(e) =>
                          setReplyDrafts((prev) => ({
                            ...prev,
                            [match.id]: e.target.value,
                          }))
                        }
                      />
                      <button
                        type="button"
                        className="btn btn-sm"
                        disabled={isBusy || !draft.trim()}
                        onClick={() => handleSendMessage(match)}
                      >
                        Wyślij wiadomość
                      </button>
                    </div>
                  </div>
                )}

                {/* Pasek akcji zarządzania odpowiedzią */}
                <div className="my-listing-actions">
                  <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
                    {match.status === "PENDING" && (
                      <>
                        <button
                          type="button"
                          className="btn btn-sm"
                          disabled={isBusy}
                          onClick={() => setEditingMatch(match)}
                        >
                          ✏️ Zmień propozycję
                        </button>

                        {!isConfirmingWithdraw ? (
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            disabled={isBusy}
                            onClick={() => setConfirmWithdrawId(match.id)}
                          >
                            ✕ Wycofaj propozycję
                          </button>
                        ) : (
                          <span style={{ display: "inline-flex", gap: "6px", alignItems: "center" }}>
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              disabled={isBusy}
                              onClick={() => handleWithdraw(match)}
                            >
                              {isBusy ? "Wycofywanie..." : "Potwierdź wycofanie"}
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm"
                              disabled={isBusy}
                              onClick={() => setConfirmWithdrawId(null)}
                            >
                              Anuluj
                            </button>
                          </span>
                        )}
                      </>
                    )}

                    {match.status === "ACCEPTED" && (
                      <>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          disabled={isBusy}
                          onClick={() => handleComplete(match)}
                        >
                          ★ Potwierdź zakończenie wymiany
                        </button>

                        {!isConfirmingWithdraw ? (
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            disabled={isBusy}
                            onClick={() => setConfirmWithdrawId(match.id)}
                          >
                            ✕ Wycofaj się z wymiany
                          </button>
                        ) : (
                          <span style={{ display: "inline-flex", gap: "6px", alignItems: "center" }}>
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              disabled={isBusy}
                              onClick={() => handleWithdraw(match)}
                            >
                              {isBusy ? "Wycofywanie..." : "Potwierdź rezygnację"}
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm"
                              disabled={isBusy}
                              onClick={() => setConfirmWithdrawId(null)}
                            >
                              Anuluj
                            </button>
                          </span>
                        )}
                      </>
                    )}

                    {(match.status === "WITHDRAWN" || match.status === "REJECTED") && (
                      <>
                        {targetListing && onReproposeListing && (
                          <button
                            type="button"
                            className="btn btn-success btn-sm"
                            disabled={isBusy}
                            onClick={() => onReproposeListing(targetListing)}
                          >
                            ↺ Wyślij nową propozycję
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-sm"
                          disabled={isBusy}
                          onClick={() => handleDelete(match)}
                        >
                          🗑 Usuń z historii
                        </button>
                      </>
                    )}

                    {match.status === "COMPLETED" && (
                      <button
                        type="button"
                        className="btn btn-sm"
                        disabled={isBusy}
                        onClick={() => handleDelete(match)}
                      >
                        🗑 Usuń z historii
                      </button>
                    )}
                  </div>

                  {match.score_breakdown && (
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => setExpandedId(isOpen ? null : match.id)}
                    >
                      {isOpen ? "Ukryj rozbicie ▲" : "Zobacz rozbicie punktacji ▼"}
                    </button>
                  )}
                </div>

                {match.score_breakdown && (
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
                )}
              </article>
            );
          })}
        </div>
      )}

      {editingMatch && (
        <EditProposalModal
          match={editingMatch}
          listing={editingTargetListing}
          onClose={() => setEditingMatch(null)}
          onSaved={async (updated) => {
            setEditingMatch(null);
            setNotice(
              `Zaktualizowano propozycję dla „${updated.listing_title}” (nowy wynik: ${updated.match_score} pkt).`,
            );
            if (onDataChanged) await onDataChanged();
          }}
        />
      )}
    </div>
  );
}
