export default function ProposalDetailsGrid({
  match,
  skillsTitle = "Wliczone umiejętności z profilu",
  itemsTitle = "Zaproponowane zasoby",
  emptySkillsText = "Brak dopasowań",
  emptyItemsText = "Wymiana w oparciu o umiejętności z profilu",
}) {
  return (
    <div className="auth-grid-2">
      <div className="match-detail-box skills">
        <div className="section-eyebrow" style={{ color: "var(--color-success)" }}>
          {skillsTitle}
        </div>
        {match.auto_included_skills?.length > 0 ? (
          <ul className="item-list-sm">
            {match.auto_included_skills.map((skill) => (
              <li key={skill.catalog_item_id}>
                <strong>{skill.name}</strong> (poziom {skill.proficiency_level}/5) → +{skill.points}{" "}
                pkt
              </li>
            ))}
          </ul>
        ) : (
          <span className="text-sm text-muted">{emptySkillsText}</span>
        )}
      </div>

      <div className="match-detail-box items">
        <div className="section-eyebrow" style={{ color: "var(--color-info)" }}>
          {itemsTitle}
        </div>
        {match.offered_items?.length > 0 ? (
          <ul className="item-list-sm">
            {match.offered_items.map((item) => (
              <li key={item.catalog_item_id}>
                <strong>{item.name}</strong> — {item.quantity} {item.unit}
              </li>
            ))}
          </ul>
        ) : (
          <span className="text-sm text-muted">{emptyItemsText}</span>
        )}
      </div>
    </div>
  );
}
