import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { CiDark, CiLight } from "react-icons/ci";
import defaultAvatar from "@/assets/default_avatar.png";
import Sidebar from "@/components/Sidebar";
import MyFilesView, {
    type TargetLocation,
} from "@/components/dashboard/MyFilesView";
import UploadView from "@/components/dashboard/UploadView";
import SharedView from "@/components/dashboard/SharedView";
import SettingsView from "@/components/dashboard/SettingsView";
import AdminView from "@/components/dashboard/AdminView";
import { useTheme } from "@/context/ThemeContext";
import { ApiError, authApi, getToken } from "@/services/api";
import type { AuthUser } from "@/types/api";
import type { ProfileProps } from "@/types/ProfileProps";
import {
    formatBytes,
    getApiErrorMessage,
    getQuotaPercent,
} from "@/utils/fileHelpers";

type DashboardTab = "files" | "upload" | "shared" | "settings" | "admin";

const TAB_TITLES: Record<DashboardTab, string> = {
    files: "My Files",
    upload: "Upload",
    shared: "Shared",
    settings: "Settings",
    admin: "Admin Console",
};

function Dashboard() {
    const navigate = useNavigate();
    const { theme, toggleTheme } = useTheme();
    const [activeTab, setActiveTab] = useState<DashboardTab>("files");
    const [uploadTargetFolderId, setUploadTargetFolderId] = useState<number | null>(
        null
    );
    const [filesTargetLocation, setFilesTargetLocation] =
        useState<TargetLocation | null>(null);
    const [user, setUser] = useState<AuthUser | null>(null);
    const [authError, setAuthError] = useState<string | null>(null);
    const [isLoggingOut, setIsLoggingOut] = useState(false);
    const [refreshKey, setRefreshKey] = useState(0);

    const handleUnauthorized = useCallback(() => {
        navigate("/login", { replace: true });
    }, [navigate]);

    const loadProfile = useCallback(
        async (signal?: AbortSignal) => {
            if (!getToken()) {
                handleUnauthorized();
                return;
            }
            try {
                const me = await authApi.me(signal);
                setUser(me);
                setAuthError(null);
            } catch (err) {
                if (err instanceof DOMException && err.name === "AbortError") return;
                if (err instanceof ApiError && err.status === 401) {
                    handleUnauthorized();
                    return;
                }
                setAuthError(
                    getApiErrorMessage(err, "Unable to load account details.")
                );
            }
        },
        [handleUnauthorized]
    );

    useEffect(() => {
        const controller = new AbortController();
        loadProfile(controller.signal);
        return () => controller.abort();
    }, [loadProfile]);

    async function handleLogout() {
        if (isLoggingOut) return;
        setIsLoggingOut(true);
        try {
            await authApi.logout();
        } catch {
            // Token is already cleared in authApi.logout()'s finally block
        } finally {
            setIsLoggingOut(false);
            navigate("/");
        }
    }

    function handleDataMutated() {
        loadProfile();
        setRefreshKey((prev) => prev + 1);
    }

    function handleRequestUpload(folderId: number | null) {
        setUploadTargetFolderId(folderId);
        setActiveTab("upload");
    }

    function handleOpenUploadedFile(folderId: number | null, fileId: number) {
        setFilesTargetLocation({
            folderId,
            highlightFileId: fileId,
            nonce: Date.now(),
        });
        setActiveTab("files");
    }

    const profile: ProfileProps = {
        avatar: defaultAvatar,
        userName: user?.username ?? "Member",
        role: user?.role ?? "member",
    };

    const storageUsed = formatBytes(user?.used_bytes ?? 0);
    const storageTotal = formatBytes(user?.quota_bytes ?? 5368709120);
    const storagePercent = getQuotaPercent(
        user?.used_bytes ?? 0,
        user?.quota_bytes ?? 5368709120
    );

    return (
        <div className="theme-bg" data-theme={theme}>
            <div className="theme-overlay">
                <div className="dashboard-layout">
                    <Sidebar
                        profile={profile}
                        activeKey={activeTab}
                        onSelect={(key) => setActiveTab(key as DashboardTab)}
                        storageUsed={storageUsed}
                        storageTotal={storageTotal}
                        storagePercent={storagePercent}
                        isAdmin={user?.role === "admin"}
                    />

                    <div className="dashboard-content">
                        <header className="dashboard-topbar">
                            <h1 className="dashboard-topbar-title">
                                {TAB_TITLES[activeTab]}
                            </h1>

                            <div className="dashboard-topbar-actions">
                                <button
                                    type="button"
                                    className="btn btn-ghost btn-sm"
                                    onClick={handleDataMutated}
                                >
                                    Refresh
                                </button>
                                <button
                                    type="button"
                                    className="btn btn-ghost btn-sm"
                                    onClick={toggleTheme}
                                    aria-label={
                                        theme === "light"
                                            ? "Switch to dark mode"
                                            : "Switch to light mode"
                                    }
                                >
                                    {theme === "light" ? (
                                        <CiDark size={18} />
                                    ) : (
                                        <CiLight size={18} />
                                    )}
                                </button>
                                <button
                                    type="button"
                                    className="btn btn-secondary btn-sm"
                                    onClick={handleLogout}
                                    disabled={isLoggingOut}
                                >
                                    {isLoggingOut ? "Signing out..." : "Sign out"}
                                </button>
                            </div>
                        </header>

                        <main className="dashboard-main">
                            {authError && (
                                <div className="dash-alert is-error" role="alert">
                                    <span>{authError}</span>
                                    <button
                                        type="button"
                                        className="btn btn-ghost btn-sm"
                                        onClick={() => loadProfile()}
                                    >
                                        Retry
                                    </button>
                                </div>
                            )}

                            {activeTab === "files" && (
                                <MyFilesView
                                    refreshKey={refreshKey}
                                    targetLocation={filesTargetLocation}
                                    onDataMutated={handleDataMutated}
                                    onRequestUpload={handleRequestUpload}
                                    onUnauthorized={handleUnauthorized}
                                />
                            )}

                            {activeTab === "upload" && (
                                <UploadView
                                    initialFolderId={uploadTargetFolderId}
                                    onUploadComplete={handleDataMutated}
                                    onOpenUploadedFile={handleOpenUploadedFile}
                                    onUnauthorized={handleUnauthorized}
                                />
                            )}

                            {activeTab === "shared" && (
                                <SharedView
                                    refreshKey={refreshKey}
                                    onUnauthorized={handleUnauthorized}
                                />
                            )}

                            {activeTab === "settings" && (
                                <SettingsView
                                    user={user}
                                    theme={theme}
                                    toggleTheme={toggleTheme}
                                    onLogout={handleLogout}
                                    isLoggingOut={isLoggingOut}
                                />
                            )}

                            {activeTab === "admin" && user?.role === "admin" && (
                                <AdminView
                                    currentUserId={user.id}
                                    refreshKey={refreshKey}
                                    onDataMutated={handleDataMutated}
                                    onUnauthorized={handleUnauthorized}
                                />
                            )}
                        </main>
                    </div>
                </div>
            </div>
        </div>
    );
}

export default Dashboard;
