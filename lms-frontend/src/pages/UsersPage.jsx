import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import AppShell from "../components/AppShell.jsx";
import ErrorBanner from "../components/ErrorBanner.jsx";
import EmptyState from "../components/EmptyState.jsx";
import { useToast } from "../components/Toast.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import api from "../lib/api";

const ROLES = ["ADMIN", "INSTRUCTOR", "STUDENT"];

export default function UsersPage() {
    const { t } = useTranslation();
    const { user: currentUser } = useAuth();
    const { addToast } = useToast();
    const role = currentUser?.role?.toUpperCase() || "STUDENT";

    const [users, setUsers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [editingUser, setEditingUser] = useState(null);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        loadUsers();
    }, []);

    const loadUsers = async () => {
        setLoading(true);
        setError(null);
        try {
            const res = await api.get("/users");
            setUsers(res.data || []);
        } catch (err) {
            setError(err?.response?.data?.error || err.message);
        } finally {
            setLoading(false);
        }
    };

    const handleRoleChange = async (userId, newRole) => {
        try {
            await api.patch(`/users/${userId}`, { role: newRole });
            addToast("Role updated");
            loadUsers();
        } catch (err) {
            addToast(err?.response?.data?.error || "Update failed");
        }
    };

    const handleResetPassword = async (userId) => {
        if (!window.confirm("Reset this user's password to 'Password123!'?")) return;
        try {
            await api.post(`/users/${userId}/reset-password`, { password: "Password123!" });
            addToast("Password reset to: Password123!");
        } catch (err) {
            addToast(err?.response?.data?.error || "Reset failed");
        }
    };

    if (role !== "ADMIN") {
        return (
            <AppShell title={t("nav.users")}>
                <EmptyState title="Access Denied" description="User management is only available for administrators." />
            </AppShell>
        );
    }

    return (
        <AppShell title={t("nav.users")}>
            <div className="stack-lg">
                <div className="row" style={{ justifyContent: "space-between", alignItems: "center" }}>
                    <h2 style={{ margin: 0 }}>{t("nav.users")}</h2>
                    <button className="btn btn-ghost" onClick={loadUsers}>Refresh</button>
                </div>

                {error && <ErrorBanner message={error} />}

                {loading ? (
                    <div className="subtle">Loading...</div>
                ) : users.length === 0 ? (
                    <EmptyState title="No users" description="No users found in the system." />
                ) : (
                    <div className="card panel">
                        <div className="table-wrap">
                            <table className="table sticky">
                                <thead>
                                    <tr>
                                        <th style={{ width: "8%" }}>ID</th>
                                        <th style={{ width: "22%" }}>Name</th>
                                        <th style={{ width: "28%" }}>Email</th>
                                        <th style={{ width: "17%" }}>Role</th>
                                        <th style={{ width: "25%" }}>Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {users.map((u) => (
                                        <tr key={u.id}>
                                            <td>{u.id}</td>
                                            <td className="cell-ellipsis">{u.name}</td>
                                            <td className="cell-ellipsis">{u.email}</td>
                                            <td>
                                                <select
                                                    className="select select-sm"
                                                    value={u.role?.toUpperCase() || "STUDENT"}
                                                    onChange={(e) => handleRoleChange(u.id, e.target.value)}
                                                    disabled={u.id === currentUser?.id}
                                                >
                                                    {ROLES.map((r) => (
                                                        <option key={r} value={r}>{r}</option>
                                                    ))}
                                                </select>
                                            </td>
                                            <td>
                                                <div className="row" style={{ gap: 8 }}>
                                                    <button
                                                        className="btn btn-ghost btn-sm"
                                                        onClick={() => handleResetPassword(u.id)}
                                                        disabled={u.id === currentUser?.id}
                                                    >
                                                        Reset Password
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}
            </div>

            <style>{`
        .select-sm {
          padding: 4px 8px;
          font-size: 0.8rem;
        }
        .btn-sm {
          padding: 4px 8px;
          font-size: 0.75rem;
        }
      `}</style>
        </AppShell>
    );
}
