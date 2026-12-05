export default function FilterToolbar({
  tabs,
  activeTab,
  onTabChange,
  counts,
  searchQuery,
  onSearchChange,
  searchPlaceholder = "Szukaj...",
}) {
  return (
    <div className="feed-toolbar-row" style={{ marginTop: "14px" }}>
      <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }} role="tablist">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            className={`btn btn-sm ${activeTab === tab.id ? "btn-primary" : ""}`}
            onClick={() => onTabChange(tab.id)}
          >
            {tab.label}
            {counts && counts[tab.id] !== undefined ? ` (${counts[tab.id]})` : ""}
          </button>
        ))}
      </div>

      <input
        type="text"
        className="auth-input"
        style={{ flex: "1 1 220px", maxWidth: "280px", height: "36px" }}
        placeholder={searchPlaceholder}
        value={searchQuery}
        onChange={(e) => onSearchChange(e.target.value)}
      />
    </div>
  );
}
