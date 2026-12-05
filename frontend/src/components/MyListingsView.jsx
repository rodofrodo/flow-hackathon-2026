import { useMemo, useState } from "react";
import { listingsApi, matchesApi } from "../services/api";
import EditListingModal from "./EditListingModal";

const PILLAR_LABELS = {
  przedmioty: "Przedmioty",
  uslugi: "Usługi",
  spolecznosc: "Społeczność",
};

const LISTING_STATUS_META = {
  ACTIVE: { label: "Aktywne", className: "pill-green" },
  PAUSED: { label: "Wstrzymane", className: "pill-amber" },
  CLOSED: { label: "Zakończone", className: "pill-gray" },
};

const PROPOSAL_STATUS_META = {
  PENDING: { label: "Oczekuje na decyzję", className: "pill-amber", cardClass: "status-pending" },
  ACCEPTED: { label: "Zaakceptowana", className: "pill-green", cardClass: "status-accepted" },
  REJECTED: { label: "Odrzucona", className: "pill-red", cardClass: "status-rejected" },
  COMPLETED: { label: "Wymiana zakończona", className: "pill-blue", cardClass: "status-completed" },
};

const FILTER_TABS = [
  { id: "ALL", label: "Wszystkie" },
  { id: "ACTIVE", label: "Aktywne" },
  { id: "WITH_PENDING", label: "Z oczekującymi" },
  { id: "INACTIVE", label: "Wstrzymane / zakończone" },
];

const QUICK_REPLIES = [
  {
    label: "👍 Pasuje, zapraszam!",
    text: "Cześć! Propozycja bardzo mi odpowiada, chętnie umówię szczegóły wymiany.",
  },
  {
    label: "🕒 Zaproponuj inną godzinę",
    text: "Chętnie się wymienię, ale pasuje mi nieco inna godzina — daj znać, kiedy możesz.",
  },
  {
    label: "📍 Dogadajmy miejsce odbioru",
    text: "Wstępnie super! Potwierdźmy jeszcze dokładny punkt odbioru w Gliwicach.",
  },
  {
    label: "🙏 Dziękuję, tym razem pasuję",
    text: "Dziękuję za wiadomość, ale na ten moment wybieram inną propozycję.",
  },
];

function getInitials(name) {
  const source = (name || "U").trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

function formatDateTime(isoString) {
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

export default function MyListingsView({
  user,
  myListings,
  incomingMatches,
  onRequireAuth,
  onGoToCreate,
  onDataChanged,
}) {
  const [filterTab, setFilterTab] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [openProposalsMap, setOpenProposalsMap] = useState({});
  const [openBreakdownMap, setOpenBreakdownMap] = useState({});
  const [replyDrafts, setReplyDrafts] = useState({});
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [editingListing, setEditingListing] = useState(null);
  const [busyListingId, setBusyListingId] = useState(null);
  const [busyMatchId, setBusyMatchId] = useState(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const matchesByListingId = useMemo(() => {
    const map = new Map();
    for (const match of incomingMatches) {
      const list = map.get(match.listing_id) || [];
      list.push(match);
      map.set(match.listing_id, list);
    }
    return map;
  }, [incomingMatches]);

  const stats = useMemo(() => {
    let activeListings = 0;
    for (const listing of myListings) {
      if ((listing.status || "ACTIVE") === "ACTIVE") activeListings += 1;
    }
    let pendingProposals = 0;
    let acceptedProposals = 0;
    let completedProposals = 0;
    for (const match of incomingMatches) {
      if (match.status === "PENDING") pendingProposals += 1;
      else if (match.status === "ACCEPTED") acceptedProposals += 1;
      else if (match.status === "COMPLETED") completedProposals += 1;
    }
    return { activeListings, pendingProposals, acceptedProposals, completedProposals };
  }, [myListings, incomingMatches]);

  const filterCounts = useMemo(() => {
    let active = 0;
    let withPending = 0;
    let inactive = 0;
    for (const listing of myListings) {
      const st = listing.status || "ACTIVE";
      if (st === "ACTIVE") active += 1;
      else inactive += 1;
      const listMatches = matchesByListingId.get(listing.id) || [];
      if (listMatches.some((m) => m.status === "PENDING")) {
        withPending += 1;
      }
    }
    return {
      ALL: myListings.length,
      ACTIVE: active,
      WITH_PENDING: withPending,
      INACTIVE: inactive,
    };
  }, [myListings, matchesByListingId]);

  const filteredListings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return myListings.filter((listing) => {
      const st = listing.status || "ACTIVE";
      const listMatches = matchesByListingId.get(listing.id) || [];
      const hasPending = listMatches.some((m) => m.status === "PENDING");

      if (filterTab === "ACTIVE" && st !== "ACTIVE") return false;
      if (filterTab === "WITH_PENDING" && !hasPending) return false;
      if (filterTab === "INACTIVE" && st === "ACTIVE") return false;

      if (q) {
        const hit =
          listing.title?.toLowerCase().includes(q) ||
          listing.description?.toLowerCase().includes(q) ||
          (listing.offering || []).some((i) => i.name?.toLowerCase().includes(q)) ||
          (listing.wanting || []).some((i) => i.name?.toLowerCase().includes(q));
        if (!hit) return false;
      }
      return true;
    });
  }, [myListings, matchesByListingId, filterTab, searchQuery]);

  if (!user) {
    return (
      <section className="profile-card">
        <div className="panel-card-header">
          <h2>Moje ogłoszenia i propozycje</h2>
        </div>
        <div className="alert-box alert-info">
          Zaloguj się, aby zarządzać swoimi ogłoszeniami oraz przeglądać propozycje wymiany od
          innych użytkowników.
        </div>
        <button type="button" className="btn btn-primary" onClick={onRequireAuth}>
          Przejdź do logowania
        </button>
      </section>
    );
  }

  async function handleStatusChange(listing, nextStatus) {
    setError("");
    setNotice("");
    setBusyListingId(listing.id);
    try {
      const updated = await listingsApi.updateListing(listing.id, { status: nextStatus });
      const labels = {
        ACTIVE: "wznowiono publikację",
        PAUSED: "wstrzymano",
        CLOSED: "oznaczono jako zakończone",
      };
      const xpNote = updated?.xp_awarded > 0 ? ` (+${updated.xp_awarded} XP!)` : "";
      setNotice(
        `Ogłoszenie „${listing.title}” — ${labels[nextStatus] || "zaktualizowano"}.${xpNote}`,
      );
      if (onDataChanged) await onDataChanged();
    } catch (err) {
      setError(err.message || "Nie udało się zmienić statusu ogłoszenia.");
    } finally {
      setBusyListingId(null);
    }
  }

  async function handleDeleteListing(listing) {
    setError("");
    setNotice("");
    setBusyListingId(listing.id);
    try {
      await listingsApi.deleteListing(listing.id);
      setConfirmDeleteId(null);
      setNotice(`Usunięto ogłoszenie „${listing.title}”.`);
      if (onDataChanged) await onDataChanged();
    } catch (err) {
      setError(err.message || "Nie udało się usunąć ogłoszenia.");
    } finally {
      setBusyListingId(null);
    }
  }

  async function handleRespondToMatch(match, action) {
    setError("");
    setNotice("");
    const messageText = (replyDrafts[match.id] || "").trim();

    if (action === "REPLY" && !messageText) {
      setError("Wpisz odpowiedź lub wybierz szybką podpowiedź przed wysłaniem.");
      return;
    }

    setBusyMatchId(match.id);
    try {
      await matchesApi.respondToMatch(match.id, {
        action,
        message: messageText,
      });
      setReplyDrafts((prev) => ({ ...prev, [match.id]: "" }));

      const feedbackByAction = {
        ACCEPT: `Zaakceptowano propozycję od ${match.candidate_name || "użytkownika"}.`,
        REJECT: `Odrzucono propozycję od ${match.candidate_name || "użytkownika"}.`,
        COMPLETE: `Oznaczono wymianę z ${match.candidate_name || "użytkownikiem"} jako zakończoną!`,
        REPLY: `Wysłano odpowiedź do ${match.candidate_name || "użytkownika"}.`,
      };
      setNotice(feedbackByAction[action] || "Zaktualizowano propozycję.");
      if (onDataChanged) await onDataChanged();
    } catch (err) {
      setError(err.message || "Nie udało się zapisać odpowiedzi na propozycję.");
    } finally {
      setBusyMatchId(null);
    }
  }

  return (
    <div>
      {/* Górna karta podsumowania i filtrów */}
      <section className="profile-card">
        <div className="panel-card-header">
          <div>
            <h2>Moje ogłoszenia i propozycje</h2>
            <p className="app-subtitle">
              Edytuj wystawione oferty, wstrzymuj je lub zamykaj oraz odpowiadaj na zgłoszenia
              wymiany.
            </p>
          </div>
          <button type="button" className="btn btn-primary btn-sm" onClick={onGoToCreate}>
            + Dodaj ogłoszenie
          </button>
        </div>

        <div className="my-stats-grid">
          <div className="my-stat-card">
            <span className="my-stat-value">{stats.activeListings}</span>
            <span className="my-stat-label">Aktywne ogłoszenia</span>
          </div>
          <div className={`my-stat-card ${stats.pendingProposals > 0 ? "accent-amber" : ""}`}>
            <span className="my-stat-value">{stats.pendingProposals}</span>
            <span className="my-stat-label">Oczekujące propozycje</span>
          </div>
          <div className="my-stat-card accent-green">
            <span className="my-stat-value">{stats.acceptedProposals}</span>
            <span className="my-stat-label">Zaakceptowane wymiany</span>
          </div>
          <div className="my-stat-card accent-blue">
            <span className="my-stat-value">{stats.completedProposals}</span>
            <span className="my-stat-label">Zakończone wymiany</span>
          </div>
        </div>

        {myListings.length > 0 && (
          <div className="feed-toolbar-row" style={{ marginTop: "14px" }}>
            <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }} role="tablist">
              {FILTER_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={filterTab === tab.id}
                  className={`btn btn-sm ${filterTab === tab.id ? "btn-primary" : ""}`}
                  onClick={() => setFilterTab(tab.id)}
                >
                  {tab.label} ({filterCounts[tab.id]})
                </button>
              ))}
            </div>

            <input
              type="text"
              className="auth-input"
              style={{ flex: "1 1 220px", maxWidth: "280px", height: "36px" }}
              placeholder="Szukaj w moich ogłoszeniach..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        )}
      </section>

      {notice && <div className="alert-box alert-success">{notice}</div>}
      {error && <div className="alert-box alert-error">{error}</div>}

      {/* Lista własnych ogłoszeń */}
      {myListings.length === 0 ? (
        <section
          className="profile-card"
          style={{ textAlign: "center", padding: "40px 20px", color: "#475569" }}
        >
          <h3 style={{ margin: "0 0 8px 0" }}>Nie masz jeszcze żadnych ogłoszeń</h3>
          <p style={{ margin: "0 0 16px 0", fontSize: "14px" }}>
            Dodaj swoją pierwszą ofertę wymiany, aby inni użytkownicy mogli wysyłać Ci propozycje.
          </p>
          <button type="button" className="btn btn-primary" onClick={onGoToCreate}>
            + Dodaj pierwsze ogłoszenie
          </button>
        </section>
      ) : filteredListings.length === 0 ? (
        <section
          className="profile-card"
          style={{ textAlign: "center", padding: "32px 20px", color: "#64748b" }}
        >
          <p style={{ margin: "0 0 12px 0" }}>
            Brak ogłoszeń spełniających wybrane kryteria filtrowania.
          </p>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              setFilterTab("ALL");
              setSearchQuery("");
            }}
          >
            Pokaż wszystkie
          </button>
        </section>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          {filteredListings.map((listing) => {
            const listingStatus = listing.status || "ACTIVE";
            const statusMeta = LISTING_STATUS_META[listingStatus] || LISTING_STATUS_META.ACTIVE;
            const listMatches = matchesByListingId.get(listing.id) || [];
            const pendingCount = listMatches.filter((m) => m.status === "PENDING").length;
            const isProposalsOpen =
              openProposalsMap[listing.id] !== undefined
                ? openProposalsMap[listing.id]
                : pendingCount > 0;
            const isBusy = busyListingId === listing.id;
            const isConfirmingDelete = confirmDeleteId === listing.id;
            const isStrict = listing.availability_mode === "STRICT";

            return (
              <article
                key={listing.id}
                className={`my-listing-card ${
                  listingStatus === "PAUSED"
                    ? "paused"
                    : listingStatus === "CLOSED"
                      ? "closed"
                      : ""
                }`}
              >
                {/* Tagi statusu i nagłówek */}
                <div className="listing-card-top">
                  <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                    <span className={`pill-badge ${statusMeta.className}`}>{statusMeta.label}</span>
                    <span className="pill-badge pill-gray">
                      {PILLAR_LABELS[listing.pillar] || listing.pillar}
                    </span>
                    <span className={`pill-badge ${isStrict ? "pill-red" : "pill-blue"}`}>
                      {isStrict
                        ? `⏰ Okno: ${listing.available_from} – ${listing.available_until}`
                        : "🕒 Elastyczny termin"}
                    </span>
                    {listing.location?.label && (
                      <span className="pill-badge pill-gray">📍 {listing.location.label}</span>
                    )}
                  </div>

                  <div style={{ display: "flex", gap: "6px", alignItems: "center", flexWrap: "wrap" }}>
                    {pendingCount > 0 && (
                      <span className="pill-badge pill-amber">
                        {pendingCount} {pendingCount === 1 ? "nowa propozycja" : "nowe propozycje"}
                      </span>
                    )}
                    <span className="pill-badge pill-gray">
                      Łącznie zgłoszeń: {listMatches.length}
                    </span>
                  </div>
                </div>

                <div>
                  <h3 style={{ margin: "0 0 6px 0", fontSize: "19px", color: "#0f172a" }}>
                    {listing.title}
                  </h3>
                  <p style={{ margin: 0, color: "#475569", fontSize: "14px", lineHeight: 1.55 }}>
                    {listing.description}
                  </p>
                </div>

                <div className="listing-columns">
                  <div className="listing-col-box offering">
                    <div className="listing-col-title">Oferujesz</div>
                    <ul style={{ margin: 0, paddingLeft: "18px", fontSize: "14px", color: "#0f172a" }}>
                      {(listing.offering || []).map((item) => (
                        <li key={item.id}>
                          <strong>{item.name}</strong> — {item.quantity}
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="listing-col-box wanting">
                    <div className="listing-col-title">Oczekujesz w zamian</div>
                    <ul style={{ margin: 0, paddingLeft: "18px", fontSize: "14px", color: "#0f172a" }}>
                      {(listing.wanting || []).map((item) => (
                        <li key={item.id}>
                          <strong>{item.name}</strong> — {item.quantity}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* Pasek akcji właściciela */}
                <div className="my-listing-actions">
                  <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                    <button
                      type="button"
                      className="btn btn-sm"
                      disabled={isBusy}
                      onClick={() => setEditingListing(listing)}
                    >
                      ✏️ Edytuj ogłoszenie
                    </button>

                    {listingStatus === "ACTIVE" ? (
                      <button
                        type="button"
                        className="btn btn-sm"
                        disabled={isBusy}
                        onClick={() => handleStatusChange(listing, "PAUSED")}
                      >
                        ⏸ Wstrzymaj
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-success btn-sm"
                        disabled={isBusy}
                        onClick={() => handleStatusChange(listing, "ACTIVE")}
                      >
                        ▶ Wznów publikację
                      </button>
                    )}

                    {listingStatus !== "CLOSED" && (
                      <button
                        type="button"
                        className="btn btn-sm"
                        disabled={isBusy}
                        onClick={() => handleStatusChange(listing, "CLOSED")}
                      >
                        ✓ Zakończ
                      </button>
                    )}

                    {!isConfirmingDelete ? (
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        disabled={isBusy}
                        onClick={() => setConfirmDeleteId(listing.id)}
                      >
                        🗑 Usuń
                      </button>
                    ) : (
                      <span style={{ display: "inline-flex", gap: "6px", alignItems: "center" }}>
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          disabled={isBusy}
                          onClick={() => handleDeleteListing(listing)}
                        >
                          {isBusy ? "Usuwanie..." : "Potwierdź usunięcie"}
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm"
                          disabled={isBusy}
                          onClick={() => setConfirmDeleteId(null)}
                        >
                          Anuluj
                        </button>
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    className={`incoming-section-toggle ${isProposalsOpen ? "open" : ""}`}
                    onClick={() =>
                      setOpenProposalsMap((prev) => ({
                        ...prev,
                        [listing.id]: !isProposalsOpen,
                      }))
                    }
                  >
                    {isProposalsOpen
                      ? `Ukryj propozycje (${listMatches.length}) ▲`
                      : `Pokaż propozycje (${listMatches.length}) ▼`}
                  </button>
                </div>

                {/* Sekcja przychodzących propozycji */}
                <div className={`collapse-reveal ${isProposalsOpen ? "open" : ""}`}>
                  <div className="collapse-reveal-inner">
                    <div className="incoming-section">
                      {listMatches.length === 0 ? (
                        <div className="incoming-empty">
                          Brak otrzymanych propozycji dla tego ogłoszenia. Gdy ktoś zaproponuje
                          wymianę, pojawi się w tym miejscu.
                        </div>
                      ) : (
                        <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                          {listMatches.map((match) => {
                            const meta = PROPOSAL_STATUS_META[match.status] || {
                              label: match.status,
                              className: "pill-gray",
                              cardClass: "",
                            };
                            const draft = replyDrafts[match.id] || "";
                            const isMatchBusy = busyMatchId === match.id;
                            const isBreakdownOpen = Boolean(openBreakdownMap[match.id]);
                            const canActOnProposal =
                              match.status === "PENDING" || match.status === "ACCEPTED";
                            const candidateName = match.candidate_name || "Użytkownik platformy";
                            const sentDate = formatDateTime(match.created_at);
                            const messages = Array.isArray(match.messages) ? match.messages : [];

                            return (
                              <div key={match.id} className={`incoming-proposal-card ${meta.cardClass}`}>
                                <div className="panel-card-header" style={{ marginBottom: "10px" }}>
                                  <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                                    <span className="avatar-circle-xs avatar-initials">
                                      {getInitials(candidateName)}
                                    </span>
                                    <div>
                                      <div
                                        style={{
                                          display: "flex",
                                          alignItems: "center",
                                          gap: "6px",
                                          flexWrap: "wrap",
                                          fontWeight: 700,
                                          fontSize: "15px",
                                          color: "#0f172a",
                                        }}
                                      >
                                        <span>{candidateName}</span>
                                        <span className="level-badge level-badge-sm">
                                          Lvl {match.candidate_level ?? 1}
                                        </span>
                                      </div>
                                      <div style={{ fontSize: "12px", color: "#475569" }}>
                                        ★ {match.candidate_reputation ?? 4.8}
                                        {match.candidate_distance_km != null
                                          ? ` • 📍 ${match.candidate_distance_km} km`
                                          : ""}
                                        {sentDate ? ` • Wysłano: ${sentDate}` : ""}
                                      </div>
                                    </div>
                                  </div>

                                  <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
                                    <span className={`pill-badge ${meta.className}`}>{meta.label}</span>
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
                                      Umiejętności kandydata
                                    </div>
                                    {match.auto_included_skills?.length > 0 ? (
                                      <ul style={{ margin: 0, paddingLeft: "18px", fontSize: "13px" }}>
                                        {match.auto_included_skills.map((skill) => (
                                          <li key={skill.catalog_item_id}>
                                            <strong>{skill.name}</strong> (poziom{" "}
                                            {skill.proficiency_level}/5) → +{skill.points} pkt
                                          </li>
                                        ))}
                                      </ul>
                                    ) : (
                                      <span style={{ fontSize: "13px", color: "#475569" }}>
                                        Brak automatycznych umiejętności
                                      </span>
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
                                      Proponowane zasoby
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
                                        Wymiana w oparciu o umiejętności kandydata
                                      </span>
                                    )}
                                  </div>
                                </div>

                                {/* Wątek wiadomości */}
                                {(match.note || messages.length > 0) && (
                                  <div className="proposal-thread">
                                    {match.note && (
                                      <div className="thread-msg">
                                        <div className="thread-msg-meta">
                                          <strong>{candidateName}</strong>
                                          {sentDate ? ` • ${sentDate}` : ""}
                                        </div>
                                        <div>{match.note}</div>
                                      </div>
                                    )}

                                    {messages.map((msg) => {
                                      const isMine = msg.sender === "author";
                                      const msgTime = formatDateTime(msg.created_at);
                                      return (
                                        <div
                                          key={msg.id}
                                          className={`thread-msg ${isMine ? "mine" : ""}`}
                                        >
                                          <div className="thread-msg-meta">
                                            <strong>
                                              {isMine ? "Ty (właściciel)" : msg.sender_name || candidateName}
                                            </strong>
                                            {msgTime ? ` • ${msgTime}` : ""}
                                          </div>
                                          <div>{msg.text}</div>
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}

                                {/* Rozbicie punktacji */}
                                {match.score_breakdown && (
                                  <div style={{ marginTop: "10px" }}>
                                    <button
                                      type="button"
                                      className="btn btn-sm"
                                      onClick={() =>
                                        setOpenBreakdownMap((prev) => ({
                                          ...prev,
                                          [match.id]: !isBreakdownOpen,
                                        }))
                                      }
                                    >
                                      {isBreakdownOpen
                                        ? "Ukryj rozbicie ▲"
                                        : "Zobacz rozbicie punktacji ▼"}
                                    </button>
                                    <div className={`collapse-reveal ${isBreakdownOpen ? "open" : ""}`}>
                                      <div className="collapse-reveal-inner">
                                        <div className="match-breakdown-box">
                                          <div>
                                            • Punkty za zasoby:{" "}
                                            <strong>+{match.score_breakdown.items_points} pkt</strong>
                                          </div>
                                          <div>
                                            • Umiejętności kandydata:{" "}
                                            <strong>
                                              +{match.score_breakdown.passive_skills_points} pkt
                                            </strong>
                                          </div>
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

                                {/* Panel odpowiedzi i decyzji */}
                                {canActOnProposal && (
                                  <div className="proposal-reply-box">
                                    <div className="prompt-chip-row" style={{ marginBottom: "8px" }}>
                                      {QUICK_REPLIES.map((qr) => (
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
                                        placeholder="Napisz odpowiedź do kandydata (opcjonalnie przy decyzji)..."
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
                                        disabled={isMatchBusy || !draft.trim()}
                                        onClick={() => handleRespondToMatch(match, "REPLY")}
                                      >
                                        Wyślij odpowiedź
                                      </button>
                                    </div>

                                    <div className="proposal-decision-row">
                                      {match.status === "PENDING" && (
                                        <>
                                          <button
                                            type="button"
                                            className="btn btn-success btn-sm"
                                            disabled={isMatchBusy}
                                            onClick={() => handleRespondToMatch(match, "ACCEPT")}
                                          >
                                            ✓ Akceptuj propozycję
                                          </button>
                                          <button
                                            type="button"
                                            className="btn btn-danger btn-sm"
                                            disabled={isMatchBusy}
                                            onClick={() => handleRespondToMatch(match, "REJECT")}
                                          >
                                            ✕ Odrzuć
                                          </button>
                                        </>
                                      )}

                                      {match.status === "ACCEPTED" && (
                                        <>
                                          <button
                                            type="button"
                                            className="btn btn-primary btn-sm"
                                            disabled={isMatchBusy}
                                            onClick={() => handleRespondToMatch(match, "COMPLETE")}
                                          >
                                            ★ Oznacz wymianę jako zakończoną
                                          </button>
                                          <button
                                            type="button"
                                            className="btn btn-danger btn-sm"
                                            disabled={isMatchBusy}
                                            onClick={() => handleRespondToMatch(match, "REJECT")}
                                          >
                                            Anuluj wymianę
                                          </button>
                                        </>
                                      )}
                                    </div>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {editingListing && (
        <EditListingModal
          listing={editingListing}
          onClose={() => setEditingListing(null)}
          onSaved={async (updated) => {
            setEditingListing(null);
            setNotice(`Zapisano zmiany w ogłoszeniu „${updated.title}”.`);
            if (onDataChanged) await onDataChanged();
          }}
        />
      )}
    </div>
  );
}
