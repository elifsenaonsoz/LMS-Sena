import AppShell from "../components/AppShell.jsx";

export default function Dashboard() {
  return (
    <AppShell title="Dashboard">
      <div className="card panel stack">
        <div className="pageHeader">
          <div className="h2">Dashboard</div>
          <div className="subtle small">Quick links and system status.</div>
        </div>
        <div className="subtle">Role-based routing is active. Use the sidebar to navigate.</div>
      </div>
    </AppShell>
  );
}
