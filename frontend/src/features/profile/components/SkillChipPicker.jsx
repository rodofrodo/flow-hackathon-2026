export default function SkillChipPicker({
  chips,
  onSelect,
  emptyMessage = "",
}) {
  if (chips.length === 0) {
    return emptyMessage ? (
      <span className="text-sm text-subtle">{emptyMessage}</span>
    ) : null;
  }

  return (
    <div className="skill-chip-grid">
      {chips.map((item) => (
        <button
          key={item.id}
          type="button"
          className="skill-chip"
          onClick={() => onSelect(item)}
        >
          + {item.name}
        </button>
      ))}
    </div>
  );
}
