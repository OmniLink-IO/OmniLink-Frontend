import type { AuthUser } from "@/types/api";
import { formatBytes, getQuotaPercent } from "@/utils/fileHelpers";

interface SettingsViewProps {
    user: AuthUser | null;
    theme: "light" | "dark";
    toggleTheme: () => void;
    onLogout: () => void;
    isLoggingOut: boolean;
}

function SettingsView({
    user,
    theme,
    toggleTheme,
    onLogout,
    isLoggingOut,
}: SettingsViewProps) {
    const usedBytes = user?.used_bytes ?? 0;
    const quotaBytes = user?.quota_bytes ?? 0;
    const percent = getQuotaPercent(usedBytes, quotaBytes);
    const remaining =
        quotaBytes > 0 ? Math.max(0, quotaBytes - usedBytes) : -1;

    return (
        <section className="glass-card dashboard-panel" aria-label="Settings">
            <div>
                <h2 style={{ margin: 0, fontSize: "17px", fontWeight: 700 }}>
                    Account &amp; preferences
                </h2>
                <p
                    className="text-muted"
                    style={{ margin: "4px 0 0", fontSize: "13.5px" }}
                >
                    Review your profile details, storage quota, and workspace appearance.
                </p>
            </div>

            <div className="settings-grid">
                <div className="surface-panel settings-card">
                    <h3 className="settings-card-title">Profile</h3>
                    <div className="settings-kv">
                        <span className="settings-kv-label">Username</span>
                        <span className="settings-kv-value">
                            {user?.username ?? "—"}
                        </span>
                    </div>
                    <div className="settings-kv">
                        <span className="settings-kv-label">Role</span>
                        <span
                            className="settings-kv-value"
                            style={{ textTransform: "capitalize" }}
                        >
                            {user?.role ?? "member"}
                        </span>
                    </div>
                    <div className="settings-kv">
                        <span className="settings-kv-label">User ID</span>
                        <span className="settings-kv-value text-mono">
                            {user ? `#${user.id}` : "—"}
                        </span>
                    </div>
                </div>

                <div className="surface-panel settings-card">
                    <h3 className="settings-card-title">Storage quota</h3>
                    <div className="settings-kv">
                        <span className="settings-kv-label">Used</span>
                        <span className="settings-kv-value text-mono">
                            {formatBytes(usedBytes)}
                        </span>
                    </div>
                    <div className="settings-kv">
                        <span className="settings-kv-label">Limit</span>
                        <span className="settings-kv-value text-mono">
                            {formatBytes(quotaBytes)}
                        </span>
                    </div>
                    <div className="settings-kv">
                        <span className="settings-kv-label">Available</span>
                        <span className="settings-kv-value text-mono">
                            {formatBytes(remaining)}
                        </span>
                    </div>
                    <div className="progress-track">
                        <div
                            className={`progress-fill ${
                                percent >= 95
                                    ? "is-error"
                                    : percent >= 80
                                      ? "is-warning"
                                      : ""
                            }`}
                            style={{ width: `${percent}%` }}
                        />
                    </div>
                </div>

                <div className="surface-panel settings-card">
                    <h3 className="settings-card-title">Appearance</h3>
                    <p
                        className="text-muted"
                        style={{ margin: 0, fontSize: "13.5px" }}
                    >
                        Current theme:{" "}
                        <strong style={{ color: "var(--text)" }}>
                            {theme === "light" ? "Light" : "Dark"}
                        </strong>
                    </p>
                    <div>
                        <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={toggleTheme}
                        >
                            Switch to {theme === "light" ? "Dark" : "Light"} mode
                        </button>
                    </div>
                </div>

                <div className="surface-panel settings-card">
                    <h3 className="settings-card-title">Session</h3>
                    <p
                        className="text-muted"
                        style={{ margin: 0, fontSize: "13.5px" }}
                    >
                        Sign out to revoke your current 24-hour session token immediately.
                    </p>
                    <div>
                        <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={onLogout}
                            disabled={isLoggingOut}
                        >
                            {isLoggingOut ? "Signing out..." : "Sign out"}
                        </button>
                    </div>
                </div>
            </div>
        </section>
    );
}

export default SettingsView;
