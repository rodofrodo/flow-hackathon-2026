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
        <div
          style={{
            fontSize: "11px",
            fontWeight: 700,
            color: "#166534",
            textTransform: "uppercase",
            marginBottom: "6px",
          }}
        >
          {skillsTitle}
        </div>
        {match.auto_included_skills?.length > 0 ? (
          <ul style={{ margin: 0, paddingLeft: "18px", fontSize: "13px" }}>
            {match.auto_included_skills.map((skill) => (
              <li key={skill.catalog_item_id}>
                <strong>{skill.name}</strong> (poziom {skill.proficiency_level}/5) → +{skill.points}{" "}
                pkt
              </li>
            ))}
          </ul>
        ) : (
          <span style={{ fontSize: "13px", color: "#475569" }}>{emptySkillsText}</span>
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
          {itemsTitle}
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
          <span style={{ fontSize: "13px", color: "#475569" }}>{emptyItemsText}</span>
        )}
      </div>
    </div>
  );
}
