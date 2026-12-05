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
        <ul className="item-list">
          {offering.map((item) => (
            <li key={item.id}>
              <strong>{item.name}</strong> — {item.quantity}
            </li>
          ))}
        </ul>
      </div>

      <div className="listing-col-box wanting">
        <div className="listing-col-title">{wantingTitle}</div>
        <ul className="item-list">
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
