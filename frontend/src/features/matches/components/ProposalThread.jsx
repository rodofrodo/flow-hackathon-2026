import { formatDateTime } from "../../../shared/utils/index.js";

export default function ProposalThread({
  match,
  viewerRole,
  sentDate,
  authorName,
  candidateName,
}) {
  const messages = Array.isArray(match.messages) ? match.messages : [];
  if (!match.note && messages.length === 0) {
    return null;
  }

  const isCandidateViewer = viewerRole === "candidate";

  return (
    <div className="proposal-thread">
      {match.note && (
        <div className={`thread-msg ${isCandidateViewer ? "mine" : ""}`}>
          <div className="thread-msg-meta">
            <strong>{isCandidateViewer ? "Ty (zgłoszenie początkowe)" : candidateName}</strong>
            {sentDate ? ` • ${sentDate}` : ""}
          </div>
          <div>{match.note}</div>
        </div>
      )}

      {messages.map((msg) => {
        const isMine = msg.sender === viewerRole;
        const msgTime = formatDateTime(msg.created_at);
        const senderLabel = isMine
          ? isCandidateViewer
            ? "Ty"
            : "Ty (właściciel)"
          : msg.sender_name || (isCandidateViewer ? authorName : candidateName);

        return (
          <div key={msg.id} className={`thread-msg ${isMine ? "mine" : ""}`}>
            <div className="thread-msg-meta">
              <strong>{senderLabel}</strong>
              {msgTime ? ` • ${msgTime}` : ""}
            </div>
            <div>{msg.text}</div>
          </div>
        );
      })}
    </div>
  );
}
