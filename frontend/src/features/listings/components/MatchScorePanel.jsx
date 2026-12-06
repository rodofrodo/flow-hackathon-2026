import { useState } from "react";
import { SCORE_BREAKDOWN_METRICS } from "../../../config/constants.js";
import { CollapseReveal } from "../../../shared/ui/index.js";
import { formatCashDeltaHint, getMatchScoreTone } from "../listingHelpers.js";

export default function MatchScorePanel({
  matchScore,
  estimatedCashDeltaGrosze = null,
  cashPayerHint = "NONE",
  scoreBreakdown = null,
  myListings = [],
  defaultOpen = false,
  hideCashHint = false,
}) {
  const [expanded, setExpanded] = useState(defaultOpen);

  if (matchScore == null || !scoreBreakdown) {
    return null;
  }

  const isOpen = defaultOpen || expanded;
  const tone = getMatchScoreTone(matchScore);
  const cashHintText = hideCashHint
    ? ""
    : formatCashDeltaHint(estimatedCashDeltaGrosze, cashPayerHint);
  const matchedOwnListing = scoreBreakdown.matched_own_listing_id
    ? myListings.find((item) => item.id === scoreBreakdown.matched_own_listing_id)
    : null;

  return (
    <div className="match-panel">
      <div className="match-panel-header">
        <div className="flex-row flex-center">
          <span className={`match-score-pill tone-${tone}`}>Dopasowanie {matchScore}%</span>
          {cashHintText && <span className="match-cash-hint">{cashHintText}</span>}
        </div>

        {!defaultOpen && (
          <button
            type="button"
            className="btn btn-sm"
            aria-expanded={isOpen}
            onClick={() => setExpanded((prev) => !prev)}
          >
            {isOpen ? "Ukryj rozkład ▴" : "Rozkład dopasowania ▾"}
          </button>
        )}
      </div>

      <CollapseReveal open={isOpen}>
        <div className="match-breakdown-body">
          {matchedOwnListing && (
            <div className="text-xs text-muted">
              Najlepsze dopasowanie z Twoją ofertą: <strong>{matchedOwnListing.title}</strong>
            </div>
          )}

          <div className="match-bar-grid">
            {SCORE_BREAKDOWN_METRICS.map((metric) => {
              const pts = Number(scoreBreakdown[metric.key] ?? 0);
              const pct = Math.max(0, Math.min(100, Math.round((pts / metric.max) * 100)));
              return (
                <div key={metric.key} className="match-bar-row">
                  <div className="match-bar-header">
                    <span>{metric.label}</span>
                    <strong>
                      {pts}/{metric.max} pkt
                    </strong>
                  </div>
                  <div className="match-bar-track" aria-hidden="true">
                    <div className={`match-bar-fill tone-${tone}`} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>

          {scoreBreakdown.reasons?.length > 0 && (
            <div className="match-reasons-list">
              {scoreBreakdown.reasons.map((reason) => (
                <span key={reason} className="pill-badge pill-green">
                  ✓ {reason}
                </span>
              ))}
            </div>
          )}
        </div>
      </CollapseReveal>
    </div>
  );
}
