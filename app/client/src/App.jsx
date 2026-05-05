import { Routes, Route, NavLink, Navigate } from 'react-router-dom';
import { useWebSocket } from './hooks/useWebSocket';
import { useLeadsStore } from './store/leadsStore';
import Inbox from './pages/Inbox';
import Leads from './pages/Leads';
import Automations from './pages/Automations';
import Connections from './pages/Connections';
import Settings from './pages/Settings';

const NAV = [
  { to: '/inbox',       label: 'Inbox',          icon: '📥' },
  { to: '/leads',       label: 'Leads',          icon: '👥' },
  { to: '/automations', label: 'Automações',     icon: '⚡' },
  { to: '/connections', label: 'Conexões',       icon: '🔗' },
  { to: '/settings',   label: 'Configurações',  icon: '⚙️' },
];

export default function App() {
  useWebSocket();
  const wsConnected = useLeadsStore(s => s.wsConnected);

  return (
    <div className="min-h-full grid grid-cols-[220px_1fr]">
      <aside className="bg-white border-r border-ink-100 p-4 sticky top-0 h-screen">
        <div className="text-lg font-bold mb-6">⚖️ Captação</div>
        <nav className="flex flex-col gap-1">
          {NAV.map(n => (
            <NavLink
              key={n.to}
              to={n.to}
              className={({ isActive }) =>
                `flex items-center gap-2 px-3 py-2 rounded text-sm transition-colors ${
                  isActive ? 'bg-accent-500 text-white' : 'text-slate-700 hover:bg-ink-100'
                }`
              }
            >
              <span>{n.icon}</span> {n.label}
            </NavLink>
          ))}
        </nav>
        <div className="mt-8 flex items-center gap-2 text-xs">
          <span className={`size-2 rounded-full ${wsConnected ? 'bg-emerald-500 animate-pulse-soft' : 'bg-slate-300'}`} />
          <span className="text-slate-600">{wsConnected ? 'Live' : 'Offline'}</span>
        </div>
      </aside>

      <main className="p-6 max-w-6xl w-full">
        <Routes>
          <Route path="/" element={<Navigate to="/inbox" replace />} />
          <Route path="/inbox" element={<Inbox />} />
          <Route path="/leads" element={<Leads />} />
          <Route path="/automations" element={<Automations />} />
          <Route path="/connections" element={<Connections />} />
          <Route path="/settings" element={<Settings />} />
        </Routes>
      </main>
    </div>
  );
}
