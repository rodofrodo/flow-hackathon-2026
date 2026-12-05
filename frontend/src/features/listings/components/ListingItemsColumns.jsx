export default function ListingItemsColumns({
  offering = [],
  wanting = [],
  offeringTitle = "Oferuje",
  wantingTitle = "Oczekuje w zamian",
}) {
  return (
    <div className="listing-columns">
      <div className="listing-col-box offering">
        <div className="listing-col-title">{offeringTitle}</div>
        <ul style={{ margin: 0, paddingLeft: "18px", fontSize: "14px", color: "#0f172a" }}>
          {offering.map((item) => (
            <li key={item.id}>
              <strong>{item.name}</strong> — {item.quantity}
            </li>
          ))}
        </ul>
      </div>

      <div className="listing-col-box wanting">
        <div className="listing-col-title">{wantingTitle}</div>
        <ul style={{ margin: 0, paddingLeft: "18px", fontSize: "14px", color: "#0f172a" }}>
          {wanting.map((item) => (
            <li key={item.id}>
              <strong>{item.name}</strong> — {item.quantity}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
