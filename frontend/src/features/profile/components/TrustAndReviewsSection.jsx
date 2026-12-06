import { useEffect, useState } from "react";
import { TRUST_BREAKDOWN_METRICS, TRUST_EVENT_LABELS } from "../../../config/constants.js";
import { reputationApi } from "../../../services/api/index.js";
import { formatDateTime } from "../../../shared/utils/index.js";

export default function TrustAndReviewsSection({ userId }) {
  const [trustSummary, setTrustSummary] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([
      reputationApi.getMyTrust(),
      reputationApi.getUserReviews(userId),
    ])
      .then(([trustData, reviewsData]) => {
        if (!active) return;
        setTrustSummary(trustData);
        setReviews(Array.isArray(reviewsData) ? reviewsData : []);
        setError("");
      })
      .catch((err) => {
        if (active) setError(err.message || "Nie udało się pobrać historii zaufania i ocen.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [userId]);

  return (
    <section className="profile-card mt-md">
      <div className="panel-card-header">
        <div>
          <h3>Wskaźnik zaufania i historia ocen</h3>
          <p className="app-subtitle">
            Wynik wyliczany deterministycznie po stronie serwera na podstawie weryfikacji, ocen oraz
            zakończonych wymian z bazy danych.
          </p>
        </div>
      </div>

      {loading ? (
        <div className="alert-box alert-info">Ładowanie danych zaufania z bazy danych...</div>
      ) : error ? (
        <div className="alert-box alert-error" role="alert">
          {error}
        </div>
      ) : trustSummary ? (
        <div className="stack-md">
          <div className="match-bar-grid">
            {TRUST_BREAKDOWN_METRICS.map((metric) => {
              const val = Number(trustSummary.breakdown?.[metric.key] || 0);
              const pct = Math.max(0, Math.min(100, Math.round((val / metric.max) * 100)));
              return (
                <div key={metric.key} className="match-bar-row">
                  <div className="match-bar-header">
                    <span>{metric.label}</span>
                    <strong>
                      {val} / {metric.max} pkt
                    </strong>
                  </div>
                  <div className="match-bar-track">
                    <div className="match-bar-fill tone-high" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex-row text-xs text-muted">
            <span>
              Unikalni kontrahenci: <strong>{trustSummary.breakdown?.unique_counterparties ?? 0}</strong>
            </span>
            <span>
              • Recenzenci: <strong>{trustSummary.breakdown?.unique_reviewers ?? 0}</strong>
            </span>
            {trustSummary.breakdown?.penalty_points > 0 && (
              <span className="text-danger">
                • Kary: -{trustSummary.breakdown.penalty_points} pkt
              </span>
            )}
          </div>

          {trustSummary.recent_events?.length > 0 && (
            <div className="stack-sm">
              <div className="field-label">Ostatnie zdarzenia zaufania</div>
              {trustSummary.recent_events.slice(0, 5).map((ev) => (
                <div key={ev.id} className="trust-event-row">
                  <span>{TRUST_EVENT_LABELS[ev.event_type] || ev.event_type}</span>
                  <span className="text-xs text-muted">
                    <strong>{ev.score_after}/100</strong> ({ev.tier_after}) •{" "}
                    {formatDateTime(ev.created_at)}
                  </span>
                </div>
              ))}
            </div>
          )}

          <div className="stack-sm">
            <div className="field-label">Otrzymane oceny ({reviews.length})</div>
            {reviews.length === 0 ? (
              <div className="text-sm text-muted">
                Brak wystawionych ocen po zakończonych wymianach.
              </div>
            ) : (
              reviews.map((rev) => (
                <div key={rev.id} className="form-section-box stack-sm text-sm">
                  <div className="flex-between">
                    <strong>
                      {"★".repeat(rev.rating)}
                      {"☆".repeat(Math.max(0, 5 - rev.rating))} ({rev.rating}/5) —{" "}
                      {rev.reviewer?.company_name || rev.reviewer?.display_name}
                    </strong>
                    <span className="text-xs text-muted">{formatDateTime(rev.created_at)}</span>
                  </div>
                  {rev.comment && <div>{rev.comment}</div>}
                </div>
              ))
            )}
          </div>
        </div>
      ) : null}
    </section>
  );
}
