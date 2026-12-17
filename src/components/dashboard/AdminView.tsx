import { useCallback, useEffect, useMemo, useState, type SyntheticEvent } from "react";
import { ApiError, adminApi } from "@/services/api";
import type { AdminStats, AdminUser, AuditLogEntry } from "@/types/api";
import {
    bytesToGbString,
    formatBytes,
    gbToBytes,
    getApiErrorMessage,
} from "@/utils/fileHelpers";

interface AdminViewProps {
    currentUserId: number | null;
    refreshKey: number;
    onDataMutated: () => void;
    onUnauthorized: () => void;
}

type AdminModal =
    | { type: "quota"; user: AdminUser }
    | { type: "delete-user"; user: AdminUser }
    | null;

const QUOTA_PRESETS = [
    { label: "1 GB", gb: 1 },
    { label: "5 GB", gb: 5 },
    { label: "10 GB", gb: 10 },
    { label: "20 GB", gb: 20 },
    { label: "Unlimited", gb: -1 },
];

const AUDIT_ACTIONS = [
    "",
    "AUTH_LOGIN",
    "AUTH_LOGOUT",
    "FILE_UPLOAD",
    "FILE_UPLOAD_REJECTED",
    "FILE_DOWNLOAD",
    "FILE_DELETE",
    "SHARE_GRANT",
    "SHARE_REVOKE",
    "ADMIN_QUOTA_UPDATE",
    "ADMIN_USER_DELETE",
    "PKT_CHECKSUM_ERR",
] as const;

const LOGS_PAGE_SIZE = 25;

function AdminView({
    currentUserId,
    refreshKey,
    onDataMutated,
    onUnauthorized,
}: AdminViewProps) {
    const [stats, setStats] = useState<AdminStats | null>(null);
    const [users, setUsers] = useState<AdminUser[]>([]);
    const [loading, setLoading] = useState(true);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [successMessage, setSuccessMessage] = useState<string | null>(null);

    const [searchQuery, setSearchQuery] = useState("");
    const [autoRefresh, setAutoRefresh] = useState(false);

    const [logs, setLogs] = useState<AuditLogEntry[]>([]);
    const [logsLoading, setLogsLoading] = useState(true);
    const [logsError, setLogsError] = useState<string | null>(null);
    const [logsPage, setLogsPage] = useState(1);
    const [logsTotal, setLogsTotal] = useState<number | undefined>(undefined);
    const [logActionFilter, setLogActionFilter] = useState("");
    const [logUserIdInput, setLogUserIdInput] = useState("");

    const [modal, setModal] = useState<AdminModal>(null);
    const [quotaGbInput, setQuotaGbInput] = useState("");
    const [quotaUnlimited, setQuotaUnlimited] = useState(false);
    const [modalError, setModalError] = useState<string | null>(null);
    const [modalSubmitting, setModalSubmitting] = useState(false);

    const loadAdminData = useCallback(
        async (signal?: AbortSignal, silent = false) => {
            if (!silent) setLoading(true);
            setErrorMessage(null);
            try {
                const [statsRes, usersRes] = await Promise.all([
                    adminApi.stats(signal),
                    adminApi.users(signal),
                ]);
                setStats(statsRes);
                setUsers(usersRes.users);
            } catch (err) {
                if (err instanceof DOMException && err.name === "AbortError") return;
                if (err instanceof ApiError && err.status === 401) {
                    onUnauthorized();
                    return;
                }
                setErrorMessage(
                    getApiErrorMessage(err, "Failed to load admin monitoring data.")
                );
            } finally {
                if (!silent) setLoading(false);
            }
        },
        [onUnauthorized]
    );

    const loadLogs = useCallback(
        async (signal?: AbortSignal, silent = false) => {
            if (!silent) setLogsLoading(true);
            setLogsError(null);
            try {
                const parsedUserId =
                    logUserIdInput.trim() !== "" && Number.isFinite(Number(logUserIdInput))
                        ? Number(logUserIdInput)
                        : undefined;
                const data = await adminApi.logs(
                    {
                        page: logsPage,
                        limit: LOGS_PAGE_SIZE,
                        action: logActionFilter || undefined,
                        user_id: parsedUserId,
                    },
                    signal
                );
                setLogs(data.logs);
                setLogsTotal(data.total);
            } catch (err) {
                if (err instanceof DOMException && err.name === "AbortError") return;
                if (err instanceof ApiError && err.status === 401) {
                    onUnauthorized();
                    return;
                }
                setLogsError(
                    getApiErrorMessage(err, "Failed to load audit logs.")
                );
            } finally {
                if (!silent) setLogsLoading(false);
            }
        },
        [logsPage, logActionFilter, logUserIdInput, onUnauthorized]
    );

    useEffect(() => {
        const controller = new AbortController();
        loadAdminData(controller.signal);
        return () => controller.abort();
    }, [refreshKey, loadAdminData]);

    useEffect(() => {
        const controller = new AbortController();
        loadLogs(controller.signal);
        return () => controller.abort();
    }, [refreshKey, loadLogs]);

    useEffect(() => {
        if (!autoRefresh) return;
        const interval = window.setInterval(() => {
            loadAdminData(undefined, true);
            loadLogs(undefined, true);
        }, 5000);
        return () => window.clearInterval(interval);
    }, [autoRefresh, loadAdminData, loadLogs]);

    const normalizedQuery = searchQuery.trim().toLowerCase();
    const filteredUsers = useMemo(
        () =>
            normalizedQuery
                ? users.filter(
                      (u) =>
                          u.username.toLowerCase().includes(normalizedQuery) ||
                          u.role.toLowerCase().includes(normalizedQuery)
                  )
                : users,
        [users, normalizedQuery]
    );

    function openQuotaModal(user: AdminUser) {
        setModalError(null);
        setSuccessMessage(null);
        setQuotaUnlimited(user.quota_bytes < 0);
        setQuotaGbInput(bytesToGbString(user.quota_bytes));
        setModal({ type: "quota", user });
    }

    function openDeleteModal(user: AdminUser) {
        setModalError(null);
        setSuccessMessage(null);
        setModal({ type: "delete-user", user });
    }

    async function handleModalSubmit(e: SyntheticEvent<HTMLFormElement>) {
        e.preventDefault();
        if (!modal || modalSubmitting) return;

        setModalError(null);
        setModalSubmitting(true);

        try {
            if (modal.type === "quota") {
                let targetBytes: number;
                if (quotaUnlimited) {
                    targetBytes = -1;
                } else {
                    const parsedGb = Number(quotaGbInput);
                    if (!Number.isFinite(parsedGb) || parsedGb <= 0) {
                        setModalError("Please enter a valid positive number in GB, or choose Unlimited.");
                        setModalSubmitting(false);
                        return;
                    }
                    targetBytes = gbToBytes(parsedGb);
                }

                await adminApi.updateUserQuota(modal.user.id, targetBytes);
                setSuccessMessage(
                    `Updated quota for "${modal.user.username}" to ${formatBytes(targetBytes)}.`
                );
            } else if (modal.type === "delete-user") {
                await adminApi.deleteUser(modal.user.id);
                setSuccessMessage(`Deleted user "${modal.user.username}" and purged all files.`);
            }

            setModal(null);
            onDataMutated();
            await loadAdminData(undefined, true);
        } catch (err) {
            if (err instanceof ApiError && err.status === 401) {
                setModal(null);
                onUnauthorized();
                return;
            }
            setModalError(getApiErrorMessage(err, "Admin action failed."));
        } finally {
            setModalSubmitting(false);
        }
    }

    return (
        <section className="glass-card dashboard-panel" aria-label="Admin Console">
            <div className="admin-header-row">
                <div>
                    <h2 style={{ margin: 0, fontSize: "17px", fontWeight: 700 }}>
                        System overview &amp; user control
                    </h2>
                    <p
                        className="text-muted"
                        style={{ margin: "4px 0 0", fontSize: "13.5px" }}
                    >
                        Live IPC metrics, storage monitoring, and member quota management.
                    </p>
                </div>

                <label className="login-checkbox" style={{ fontSize: "13px" }}>
                    <input
                        type="checkbox"
                        checked={autoRefresh}
                        onChange={(e) => setAutoRefresh(e.target.checked)}
                    />
                    <span>Live refresh (5s)</span>
                </label>
            </div>

            {errorMessage && (
                <div className="dash-alert is-error" role="alert">
                    <span>{errorMessage}</span>
                    <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => loadAdminData()}
                    >
                        Retry
                    </button>
                </div>
            )}

            {successMessage && (
                <div className="dash-alert is-success" role="status">
                    <span>{successMessage}</span>
                    <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => setSuccessMessage(null)}
                    >
                        Dismiss
                    </button>
                </div>
            )}

            {/* Live IPC & Storage Telemetry */}
            <div className="admin-stats-grid">
                <div className="surface-panel admin-stat-card">
                    <span className="admin-stat-label">Online users</span>
                    <span className="admin-stat-value">
                        {stats ? stats.online_users : "—"}
                    </span>
                    <span className="status-dot status-success" style={{ fontSize: "12px" }}>
                        Active sessions
                    </span>
                </div>

                <div className="surface-panel admin-stat-card">
                    <span className="admin-stat-label">Active connections</span>
                    <span className="admin-stat-value">
                        {stats ? stats.active_connections : "—"}
                    </span>
                    <span className="admin-stat-sub">Live TCP sockets</span>
                </div>

                <div className="surface-panel admin-stat-card">
                    <span className="admin-stat-label">Total requests</span>
                    <span className="admin-stat-value">
                        {stats ? stats.total_requests.toLocaleString() : "—"}
                    </span>
                    <span className="admin-stat-sub">
                        Transferred: {stats ? formatBytes(stats.total_bytes_transferred) : "—"}
                    </span>
                </div>

                <div className="surface-panel admin-stat-card">
                    <span className="admin-stat-label">Site storage</span>
                    <span className="admin-stat-value">
                        {stats ? formatBytes(stats.total_used_bytes) : "—"}
                    </span>
                    <span className="admin-stat-sub">
                        {stats ? `${stats.total_files} files total` : "—"}
                    </span>
                </div>
            </div>

            {/* User Management Table */}
            <div>
                <div
                    className="admin-header-row"
                    style={{ marginBottom: "12px" }}
                >
                    <p className="drive-section-label" style={{ margin: 0 }}>
                        Registered users ({filteredUsers.length})
                    </p>
                    <input
                        type="search"
                        className="input-field drive-search"
                        placeholder="Search username or role..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        aria-label="Search users"
                    />
                </div>

                {loading ? (
                    <div className="drive-empty">
                        <p className="drive-empty-title">Loading users...</p>
                    </div>
                ) : filteredUsers.length === 0 ? (
                    <div className="drive-empty">
                        <p className="drive-empty-title">No users found</p>
                    </div>
                ) : (
                    <div className="admin-table-wrap">
                        <table className="admin-table">
                            <thead>
                                <tr>
                                    <th>User</th>
                                    <th>Role</th>
                                    <th>Storage usage</th>
                                    <th>Created</th>
                                    <th>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredUsers.map((u) => {
                                    const isSelf = currentUserId === u.id;
                                    const isAdminUser = u.role === "admin";
                                    const pct =
                                        u.usage_percent !== null
                                            ? Math.min(100, Math.max(0, u.usage_percent))
                                            : 0;
                                    return (
                                        <tr key={u.id}>
                                            <td>
                                                <strong>{u.username}</strong>
                                                {isSelf && (
                                                    <span
                                                        className="text-muted"
                                                        style={{ marginLeft: "6px", fontSize: "12px" }}
                                                    >
                                                        (You)
                                                    </span>
                                                )}
                                            </td>
                                            <td>
                                                <span
                                                    className={`admin-role-badge ${
                                                        isAdminUser ? "is-admin" : ""
                                                    }`}
                                                >
                                                    {u.role}
                                                </span>
                                            </td>
                                            <td>
                                                <div className="admin-quota-cell">
                                                    <span
                                                        className="text-mono"
                                                        style={{ fontSize: "12px" }}
                                                    >
                                                        {formatBytes(u.used_bytes)} /{" "}
                                                        {formatBytes(u.quota_bytes)}
                                                        {u.usage_percent !== null
                                                            ? ` (${u.usage_percent}%)`
                                                            : ""}
                                                    </span>
                                                    {u.usage_percent !== null && (
                                                        <div className="progress-track">
                                                            <div
                                                                className={`progress-fill ${
                                                                    pct >= 95
                                                                        ? "is-error"
                                                                        : pct >= 80
                                                                          ? "is-warning"
                                                                          : ""
                                                                }`}
                                                                style={{ width: `${pct}%` }}
                                                            />
                                                        </div>
                                                    )}
                                                </div>
                                            </td>
                                            <td
                                                className="text-mono text-muted"
                                                style={{ fontSize: "12px", whiteSpace: "nowrap" }}
                                            >
                                                {u.created_at}
                                            </td>
                                            <td>
                                                <div className="admin-row-actions">
                                                    <button
                                                        type="button"
                                                        className="btn btn-secondary btn-sm"
                                                        disabled={isAdminUser}
                                                        title={
                                                            isAdminUser
                                                                ? "Admin quota cannot be modified"
                                                                : `Adjust quota for ${u.username}`
                                                        }
                                                        onClick={() => openQuotaModal(u)}
                                                    >
                                                        Quota
                                                    </button>
                                                    <button
                                                        type="button"
                                                        className="btn btn-ghost btn-sm"
                                                        style={{
                                                            color: isSelf
                                                                ? undefined
                                                                : "var(--status-error)",
                                                        }}
                                                        disabled={isSelf}
                                                        title={
                                                            isSelf
                                                                ? "You cannot delete your own account"
                                                                : `Delete ${u.username}`
                                                        }
                                                        onClick={() => openDeleteModal(u)}
                                                    >
                                                        Delete
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {/* Live Audit Logs Table */}
            <div>
                <div
                    className="admin-header-row"
                    style={{ marginBottom: "12px" }}
                >
                    <p className="drive-section-label" style={{ margin: 0 }}>
                        Audit logs{logsTotal !== undefined ? ` (${logsTotal})` : ""}
                    </p>
                    <div className="admin-logs-filters">
                        <select
                            className="input-field"
                            style={{ width: "auto", minWidth: "170px" }}
                            value={logActionFilter}
                            onChange={(e) => {
                                setLogActionFilter(e.target.value);
                                setLogsPage(1);
                            }}
                            aria-label="Filter logs by action"
                        >
                            <option value="">All actions</option>
                            {AUDIT_ACTIONS.filter(Boolean).map((act) => (
                                <option key={act} value={act}>
                                    {act}
                                </option>
                            ))}
                        </select>
                        <input
                            type="number"
                            min="1"
                            className="input-field"
                            style={{ width: "120px" }}
                            placeholder="User ID"
                            value={logUserIdInput}
                            onChange={(e) => {
                                setLogUserIdInput(e.target.value);
                                setLogsPage(1);
                            }}
                            aria-label="Filter logs by user ID"
                        />
                        <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => loadLogs()}
                        >
                            Refresh logs
                        </button>
                    </div>
                </div>

                {logsError && (
                    <div className="dash-alert is-error" role="alert" style={{ marginBottom: "12px" }}>
                        <span>{logsError}</span>
                        <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => loadLogs()}
                        >
                            Retry
                        </button>
                    </div>
                )}

                {logsLoading ? (
                    <div className="drive-empty">
                        <p className="drive-empty-title">Loading audit logs...</p>
                    </div>
                ) : logs.length === 0 ? (
                    <div className="drive-empty">
                        <p className="drive-empty-title">No audit logs matched</p>
                    </div>
                ) : (
                    <>
                        <div className="admin-table-wrap">
                            <table className="admin-table">
                                <thead>
                                    <tr>
                                        <th>Time</th>
                                        <th>User</th>
                                        <th>Action</th>
                                        <th>Target</th>
                                        <th>Detail</th>
                                        <th>IP</th>
                                        <th>Status</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {logs.map((log) => {
                                        const isOk =
                                            log.status.toUpperCase() === "SUCCESS" ||
                                            log.status.toUpperCase() === "OK";
                                        return (
                                            <tr key={log.id}>
                                                <td
                                                    className="text-mono text-muted"
                                                    style={{ fontSize: "12px", whiteSpace: "nowrap" }}
                                                >
                                                    {log.created_at}
                                                </td>
                                                <td>
                                                    {log.username || (log.user_id ? `#${log.user_id}` : "—")}
                                                </td>
                                                <td>
                                                    <span className="file-ext-badge">
                                                        {log.action}
                                                    </span>
                                                </td>
                                                <td className="text-mono" style={{ fontSize: "12px" }}>
                                                    {log.target_type
                                                        ? `${log.target_type}${
                                                              log.target_id !== null
                                                                  ? ` #${log.target_id}`
                                                                  : ""
                                                          }`
                                                        : "—"}
                                                </td>
                                                <td style={{ maxWidth: "240px", wordBreak: "break-word" }}>
                                                    {log.detail || "—"}
                                                </td>
                                                <td
                                                    className="text-mono text-muted"
                                                    style={{ fontSize: "12px", whiteSpace: "nowrap" }}
                                                >
                                                    {log.ip_addr || "—"}
                                                </td>
                                                <td>
                                                    <span
                                                        className={`status-dot ${
                                                            isOk ? "status-success" : "status-error"
                                                        }`}
                                                    >
                                                        {log.status}
                                                    </span>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>

                        <div className="admin-pagination">
                            <span>Page {logsPage}</span>
                            <div className="admin-row-actions">
                                <button
                                    type="button"
                                    className="btn btn-secondary btn-sm"
                                    disabled={logsPage <= 1}
                                    onClick={() => setLogsPage((p) => Math.max(1, p - 1))}
                                >
                                    Previous
                                </button>
                                <button
                                    type="button"
                                    className="btn btn-secondary btn-sm"
                                    disabled={
                                        logsTotal !== undefined
                                            ? logsPage * LOGS_PAGE_SIZE >= logsTotal
                                            : logs.length < LOGS_PAGE_SIZE
                                    }
                                    onClick={() => setLogsPage((p) => p + 1)}
                                >
                                    Next
                                </button>
                            </div>
                        </div>
                    </>
                )}
            </div>

            {modal && (
                <div
                    className="dash-modal-backdrop"
                    role="dialog"
                    aria-modal="true"
                    onClick={() => !modalSubmitting && setModal(null)}
                >
                    <form
                        className="glass-card dash-modal"
                        onClick={(e) => e.stopPropagation()}
                        onSubmit={handleModalSubmit}
                    >
                        {modal.type === "quota" && (
                            <>
                                <h2 className="dash-modal-title">
                                    Adjust quota for &ldquo;{modal.user.username}&rdquo;
                                </h2>
                                <p className="dash-modal-desc">
                                    Currently using {formatBytes(modal.user.used_bytes)} of{" "}
                                    {formatBytes(modal.user.quota_bytes)}.
                                </p>

                                <div className="admin-quota-presets">
                                    {QUOTA_PRESETS.map((preset) => (
                                        <button
                                            key={preset.label}
                                            type="button"
                                            className="btn btn-secondary btn-sm"
                                            onClick={() => {
                                                if (preset.gb < 0) {
                                                    setQuotaUnlimited(true);
                                                    setQuotaGbInput("");
                                                } else {
                                                    setQuotaUnlimited(false);
                                                    setQuotaGbInput(String(preset.gb));
                                                }
                                            }}
                                        >
                                            {preset.label}
                                        </button>
                                    ))}
                                </div>

                                <div className="login-field">
                                    <label htmlFor="admin-quota-gb" className="login-label">
                                        Quota limit (GB)
                                    </label>
                                    <input
                                        id="admin-quota-gb"
                                        type="number"
                                        step="0.5"
                                        min="0.5"
                                        className="input-field"
                                        placeholder="e.g. 10"
                                        disabled={quotaUnlimited}
                                        required={!quotaUnlimited}
                                        value={quotaGbInput}
                                        onChange={(e) => setQuotaGbInput(e.target.value)}
                                    />
                                </div>

                                <label className="login-checkbox">
                                    <input
                                        type="checkbox"
                                        checked={quotaUnlimited}
                                        onChange={(e) => setQuotaUnlimited(e.target.checked)}
                                    />
                                    <span>Unlimited storage (-1)</span>
                                </label>
                            </>
                        )}

                        {modal.type === "delete-user" && (
                            <>
                                <h2 className="dash-modal-title">
                                    Delete user &ldquo;{modal.user.username}&rdquo;?
                                </h2>
                                <p className="dash-modal-desc">
                                    This permanently removes all files in MinIO (
                                    {formatBytes(modal.user.used_bytes)}), all folders and database
                                    records, and revokes all active sessions immediately.
                                </p>
                            </>
                        )}

                        {modalError && (
                            <p className="login-error" role="alert">
                                {modalError}
                            </p>
                        )}

                        <div className="dash-modal-actions">
                            <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                disabled={modalSubmitting}
                                onClick={() => setModal(null)}
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                className={`btn btn-sm ${
                                    modal.type === "delete-user"
                                        ? "btn-danger"
                                        : "btn-primary"
                                }`}
                                disabled={modalSubmitting}
                            >
                                {modalSubmitting
                                    ? "Working..."
                                    : modal.type === "delete-user"
                                      ? "Delete user"
                                      : "Save quota"}
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </section>
    );
}

export default AdminView;
