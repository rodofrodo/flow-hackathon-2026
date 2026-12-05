export default function StatsGrid({ items }) {
  return (
    <div className="my-stats-grid">
      {items.map((item) => (
        <div
          key={item.label}
          className={`my-stat-card ${item.accent ? `accent-${item.accent}` : ""}`}
        >
          <span className="my-stat-value">{item.value}</span>
          <span className="my-stat-label">{item.label}</span>
        </div>
      ))}
    </div>
  );
}
