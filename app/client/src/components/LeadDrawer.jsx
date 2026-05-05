import LeadPanel from './LeadPanel';

export default function LeadDrawer({ leadId, onClose }) {
  if (!leadId) return null;

  return (
    <div className="fixed inset-0 z-40 flex" onClick={onClose}>
      <div className="flex-1 bg-black/30" />
      <aside
        className="w-full max-w-xl bg-white shadow-xl overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <LeadPanel leadId={leadId} onClose={onClose} />
      </aside>
    </div>
  );
}
