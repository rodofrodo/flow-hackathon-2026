export default function CollapseReveal({ open, children }) {
  return (
    <div className={`collapse-reveal ${open ? "open" : ""}`}>
      <div className="collapse-reveal-inner">{children}</div>
    </div>
  );
}
