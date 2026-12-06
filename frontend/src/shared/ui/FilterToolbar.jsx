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
    <div className="feed-toolbar-row mt-md">
      <div className="flex-row-sm" role="tablist">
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
        className="auth-input flex-grow-md"
        style={{ maxWidth: "280px", height: "36px" }}
        aria-label={searchPlaceholder}
        placeholder={searchPlaceholder}
        value={searchQuery}
        onChange={(e) => onSearchChange(e.target.value)}
      />
    </div>
  );
}
