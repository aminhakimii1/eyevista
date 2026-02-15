import { Link, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "../auth";

export function AdminLayout() {
  const { user, logout } = useAuth();
  const nav = useNavigate();

  return (
    <div style={{ display: "grid", gridTemplateColumns: "240px 1fr", minHeight: "100vh" }}>
      <aside style={{ padding: 16, borderRight: "1px solid #eee" }}>
        <div style={{ fontWeight: 700, marginBottom: 8 }}>EyeVista Admin</div>
        <div style={{ fontSize: 12, opacity: 0.75, marginBottom: 16 }}>{user?.email}</div>

        <nav style={{ display: "grid", gap: 8 }}>
          <Link to="/admin/users">Users</Link>
          <Link to="/admin/settings">Settings</Link>
          <Link to="/admin/audit-logs">Audit Logs</Link>
        </nav>

        <div style={{ marginTop: 24 }}>
          <button
            onClick={() => {
              logout();
              nav("/login");
            }}
          >
            Logout
          </button>
        </div>
      </aside>

      <main style={{ padding: 20 }}>
        <Outlet />
      </main>
    </div>
  );
}
