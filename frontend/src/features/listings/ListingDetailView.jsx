import { useEffect, useState } from "react";
import {
  ACCOUNT_TYPE_SHORT_LABELS,
  CAPABILITY_CODE_LABELS,
  CHECKLIST_FIELD_LABELS,
  DEFAULT_TRUST_SCORE,
  FULFILLMENT_MODE_LABELS,
  LISTING_TYPE_LABELS,
  OEM_REF_TYPE_LABELS,
  PART_CATEGORY_LABELS,
  PART_CONDITION_LABELS,
  SETTLEMENT_MODE_LABELS,
} from "../../config/constants.js";
import { getMediaUrl } from "../../services/api/index.js";
import { useEscapeKey } from "../../shared/hooks/index.js";
import { Avatar } from "../../shared/ui/index.js";
import { formatDateTime, formatGroszeToPln, haversineKm } from "../../shared/utils/index.js";
import { useReferenceData } from "../../state/referenceDataContext.js";
import { useWorkspace } from "../../state/workspaceContext.js";
import MatchScorePanel from "./components/MatchScorePanel.jsx";
import {
  formatWantLabel,
  getAuthorDisplayName,
  getListingStatusMeta,
  getMediaAssetUrl,
} from "./listingHelpers.js";

function formatChecklistBadge(key, val) {
  if (val === true) return { symbol: "✓", text: "Tak", tone: "yes" };
  if (val === false) return { symbol: "✕", text: "Nie", tone: "no" };
  if (val === null || val === undefined) return { symbol: "—", text: "Nie podano", tone: "muted" };
  if (key === "warranty_days" || key === "estimated_lead_time_days") {
    return { symbol: "•", text: `${val} dni`, tone: "value" };
  }
  if (key === "warranty_months") {
    return { symbol: "•", text: `${val} mies.`, tone: "value" };
  }
  return { symbol: "•", text: String(val), tone: "value" };
}

export default function ListingDetailView({
  listing,
  myListings = [],
  currentUserId = null,
  currentUser = null,
  hasOpenModal = false,
  onBack,
  onOpenAuthor,
  onPropose,
  onEditListing,
  onManageListing,
}) {
  const { capabilities } = useReferenceData();
  const { user: workspaceUser } = useWorkspace();
  const activeUser = currentUser || workspaceUser;
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  useEscapeKey(onBack, !hasOpenModal);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [listing.id]);

  const media = listing.media || [];
  const activeAsset = media[activeImageIdx] || media[0] || null;
  const author = listing.author || {};
  const authorName = getAuthorDisplayName(author);
  const isOwnListing = currentUserId !== null && currentUserId === listing.author_id;
  const statusMeta = getListingStatusMeta(listing.status);
  const resolvedDistanceKm =
    activeUser?.location_lat != null &&
    activeUser?.location_lng != null &&
    listing.location_lat != null &&
    listing.location_lng != null
      ? haversineKm(
          activeUser.location_lat,
          activeUser.location_lng,
          listing.location_lat,
          listing.location_lng,
        )
      : (listing.distance_km ?? null);

  const vehicleName = [listing.vehicle_make?.name, listing.model_name].filter(Boolean).join(" ");
  const yearRange =
    listing.year_from || listing.year_to
      ? `${listing.year_from || "?"} – ${listing.year_to || "?"}`
      : "";
  const specRows = [
    listing.oem_number ? { label: "Numer OEM", value: listing.oem_number, isOem: true } : null,
    vehicleName ? { label: "Pojazd", value: vehicleName } : null,
    listing.engine_spec ? { label: "Silnik", value: listing.engine_spec } : null,
    yearRange ? { label: "Rocznik", value: yearRange } : null,
  ].filter(Boolean);

  const checklist = listing.condition_checklist || {};
  const conditionNotes = checklist.condition_notes || "";
  const serviceTypeCode = checklist.service_type || "";
  const categoryDisplay =
    listing.listing_type === "SERVICE" && serviceTypeCode
      ? CAPABILITY_CODE_LABELS[serviceTypeCode] || serviceTypeCode
      : PART_CATEGORY_LABELS[listing.part_category] || listing.part_category;
  const checklistEntries = Object.entries(checklist).filter(
    ([key, val]) =>
      key !== "condition_notes" &&
      key !== "service_type" &&
      val !== null &&
      val !== undefined,
  );
  const isUrgent = listing.urgency_mode === "URGENT";

  return (
    <div className="detail-view-wrap">
      <div className="detail-page-topbar">
        <button type="button" className="btn btn-sm btn-ghost" onClick={onBack}>
          ← Wróć do listy
        </button>

        <div className="flex-row flex-center">
          {listing.status !== "ACTIVE" && (
            <span className={`pill-badge ${statusMeta.className}`}>{statusMeta.label}</span>
          )}
          <span className="text-xs text-subtle">
            Dodano {formatDateTime(listing.created_at)}
          </span>
        </div>
      </div>

      <div className="detail-layout">
        <article className="profile-card detail-main-card">
          <header className="detail-header">
            <div className="detail-kicker">
              {LISTING_TYPE_LABELS[listing.listing_type] || listing.listing_type} ·{" "}
              {categoryDisplay}
            </div>
            <h1 className="detail-page-title">{listing.title}</h1>
            <div className="detail-tags-row">
              <span className="pill-badge pill-gray">
                {PART_CONDITION_LABELS[listing.condition] || listing.condition}
              </span>
              {isUrgent && (
                <span className="pill-badge pill-red">
                  Pilne do {formatDateTime(listing.available_until)}
                </span>
              )}
            </div>
          </header>

          {media.length > 0 && activeAsset ? (
            <div className="detail-gallery">
              <img
                src={getMediaAssetUrl(activeAsset)}
                alt={listing.title}
                className="detail-gallery-main detail-gallery-full"
              />
              {media.length > 1 && (
                <div className="detail-gallery-thumbs">
                  {media.map((asset, idx) => (
                    <button
                      key={asset.id}
                      type="button"
                      className={`detail-thumb-btn ${idx === activeImageIdx ? "active" : ""}`}
                      aria-label={`Pokaż zdjęcie ${idx + 1}`}
                      onClick={() => setActiveImageIdx(idx)}
                    >
                      <img
                        src={getMediaAssetUrl(asset)}
                        alt={`Miniatura ${idx + 1}`}
                        className="detail-thumb-img"
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="detail-gallery-empty">
              {PART_CATEGORY_LABELS[listing.part_category] || listing.part_category} • Brak dodanych zdjęć
            </div>
          )}

          {listing.description && (
            <section className="detail-section">
              <h2 className="detail-section-title">Opis</h2>
              <p className="detail-description">{listing.description}</p>
            </section>
          )}

          <section className="detail-section">
            <h2 className="detail-section-title">Specyfikacja i pojazd</h2>
            {specRows.length > 0 ? (
              <dl className="detail-spec-grid">
                {specRows.map((row) => (
                  <div key={row.label} className="detail-spec-item">
                    <dt className="detail-spec-label">{row.label}</dt>
                    <dd className={row.isOem ? "detail-oem-code" : "detail-spec-value"}>
                      {row.value}
                    </dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="text-sm text-subtle mb-0">
                Brak szczegółowych danych pojazdu i numeru OEM.
              </p>
            )}

            {listing.oem_refs?.length > 0 && (
              <div className="detail-oem-refs">
                <span className="detail-spec-label">Zamienniki OEM</span>
                <div className="flex-row">
                  {listing.oem_refs.map((ref) => (
                    <span key={ref.id} className="pill-badge pill-blue">
                      {ref.oem_number} ({OEM_REF_TYPE_LABELS[ref.ref_type] || ref.ref_type})
                    </span>
                  ))}
                </div>
              </div>
            )}
          </section>

          {(conditionNotes || checklistEntries.length > 0) && (
            <section className="detail-section">
              <h2 className="detail-section-title">
                {listing.listing_type === "SERVICE" ? "Warunki realizacji usługi" : "Stan techniczny"}
              </h2>
              {conditionNotes && <p className="detail-description mb-sm">{conditionNotes}</p>}
              {checklistEntries.length > 0 && (
                <div className="detail-checklist-grid">
                  {checklistEntries.map(([key, val]) => {
                    const badge = formatChecklistBadge(key, val);
                    return (
                      <div key={key} className="detail-checklist-item">
                        <span className="detail-checklist-label">
                          {CHECKLIST_FIELD_LABELS[key] || key}
                        </span>
                        <span className={`detail-checklist-val tone-${badge.tone}`}>
                          <span aria-hidden="true">{badge.symbol}</span> {badge.text}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {listing.wants?.length > 0 && (
            <section className="detail-section">
              <h2 className="detail-section-title">Oczekiwania w zamian</h2>
              <ul className="detail-wants-list">
                {listing.wants.map((w) => (
                  <li key={w.id} className="detail-want-item">
                    <div className="detail-want-title">{formatWantLabel(w, capabilities)}</div>
                    {w.notes && <div className="detail-want-notes">{w.notes}</div>}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </article>

        <aside className="detail-sidebar">
          <div className="profile-card detail-sidebar-card">
            <div className="detail-author-row">
              <Avatar
                src={getMediaUrl(author.avatar_media_id)}
                name={authorName}
                size="sm"
                verificationStatus={author.verification_status}
              />
              <div className="min-w-0">
                <div className="detail-author-heading">
                  <strong className="detail-author-name">{authorName}</strong>
                </div>
                <div className="text-xs text-muted">
                  {ACCOUNT_TYPE_SHORT_LABELS[author.account_type] || author.account_type} • Zaufanie{" "}
                  {author.trust_score ?? DEFAULT_TRUST_SCORE}/100
                </div>
              </div>
            </div>

            <dl className="detail-meta-list">
              <div className="detail-meta-row">
                <dt>Lokalizacja</dt>
                <dd>{listing.city}</dd>
              </div>
              {!isOwnListing && resolvedDistanceKm != null && (
                <div className="detail-meta-row">
                  <dt>Odległość</dt>
                  <dd>
                    {resolvedDistanceKm} km
                    {activeUser?.city ? ` (od: ${activeUser.city})` : ""}
                  </dd>
                </div>
              )}
              <div className="detail-meta-row">
                <dt>Realizacja</dt>
                <dd>
                  {FULFILLMENT_MODE_LABELS[listing.fulfillment_mode] || listing.fulfillment_mode}
                </dd>
              </div>
              <div className="detail-meta-row">
                <dt>Rozliczenie</dt>
                <dd>{SETTLEMENT_MODE_LABELS[listing.settlement_mode] || listing.settlement_mode}</dd>
              </div>
              {listing.settlement_mode === "CASH_ONLY" && listing.estimated_value_grosze > 0 && (
                <div className="detail-meta-row">
                  <dt>Cena</dt>
                  <dd>
                    <strong>{formatGroszeToPln(listing.estimated_value_grosze)}</strong>
                  </dd>
                </div>
              )}
              <div className="detail-meta-row">
                <dt>Termin</dt>
                <dd className={isUrgent ? "detail-meta-urgent" : ""}>
                  {isUrgent
                    ? `Pilne do ${formatDateTime(listing.available_until)}`
                    : "Elastyczny termin"}
                </dd>
              </div>
            </dl>

            <div className="detail-cta-stack">
              {isOwnListing ? (
                listing.status !== "COMPLETED" && onEditListing ? (
                  <button
                    type="button"
                    className="btn btn-primary btn-full"
                    onClick={() => onEditListing(listing)}
                  >
                    Edytuj ogłoszenie
                  </button>
                ) : (
                  onManageListing && (
                    <button
                      type="button"
                      className="btn btn-full"
                      onClick={() => {
                        onBack();
                        onManageListing();
                      }}
                    >
                      Moje ogłoszenia
                    </button>
                  )
                )
              ) : (
                <>
                  {onPropose && (
                    <button
                      type="button"
                      className="btn btn-primary btn-full"
                      onClick={() => onPropose(listing)}
                    >
                      {listing.settlement_mode === "CASH_ONLY"
                        ? "Kup za gotówkę / Złóż ofertę"
                        : "Złóż propozycję wymiany"}
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-full"
                    onClick={() => onOpenAuthor?.(author.id)}
                  >
                    Zobacz profil kontrahenta
                  </button>
                </>
              )}
            </div>
          </div>

          {!isOwnListing && listing.match_score != null && (
            <MatchScorePanel
              matchScore={listing.match_score}
              estimatedCashDeltaGrosze={listing.estimated_cash_delta_grosze}
              cashPayerHint={listing.cash_payer_hint}
              scoreBreakdown={listing.score_breakdown}
              myListings={myListings}
              defaultOpen={false}
              hideCashHint
            />
          )}
        </aside>
      </div>
    </div>
  );
}
