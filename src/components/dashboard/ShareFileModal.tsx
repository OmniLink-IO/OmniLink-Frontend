import { useCallback, useEffect, useState, type SyntheticEvent } from "react";
import { ApiError, shareApi } from "@/services/api";
import type {
    FileItem,
    FilePermissionEntry,
    FileVisibility,
} from "@/types/api";
import { getApiErrorMessage } from "@/utils/fileHelpers";

interface ShareFileModalProps {
    files: FileItem[];
    onClose: () => void;
    onUnauthorized: () => void;
}

const VISIBILITY_OPTIONS: {
    value: FileVisibility;
    label: string;
    desc: string;
}[] = [
    {
        value: "private",
        label: "Private",
        desc: "Only you and admins can view or download.",
    },
    {
        value: "shared",
        label: "Shared",
        desc: "Invited viewers below can view and download.",
    },
    {
        value: "public_members",
        label: "All members",
        desc: "Any signed-in OmniLink member can view and download.",
    },
];

function ShareFileModal({
    files,
    onClose,
    onUnauthorized,
}: ShareFileModalProps) {
    const isSingle = files.length === 1;
    const singleFile = isSingle ? files[0] : null;

    const [visibility, setVisibility] = useState<FileVisibility>("private");
    const [permissions, setPermissions] = useState<FilePermissionEntry[]>([]);
    const [loading, setLoading] = useState(isSingle);

    const [grantUsername, setGrantUsername] = useState("");
    const [busy, setBusy] = useState(false);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [statusMessage, setStatusMessage] = useState<string | null>(null);

    useEffect(() => {
        function handleKeyDown(e: KeyboardEvent) {
            if (e.key === "Escape" && !busy) {
                onClose();
            }
        }
        document.addEventListener("keydown", handleKeyDown);
        return () => document.removeEventListener("keydown", handleKeyDown);
    }, [busy, onClose]);

    const loadPermissions = useCallback(
        async (signal?: AbortSignal) => {
            if (!singleFile) return;
            setLoading(true);
            setErrorMessage(null);
            try {
                const data = await shareApi.listPermissions(singleFile.id, signal);
                setPermissions(data.permissions);
                if (data.visibility) {
                    setVisibility(data.visibility);
                } else if (data.permissions.length > 0) {
                    setVisibility("shared");
                } else {
                    setVisibility("private");
                }
            } catch (err) {
                if (err instanceof DOMException && err.name === "AbortError") return;
                if (err instanceof ApiError && err.status === 401) {
                    onUnauthorized();
                    return;
                }
                setErrorMessage(
                    getApiErrorMessage(err, "Failed to load file permissions.")
                );
            } finally {
                setLoading(false);
            }
        },
        [singleFile, onUnauthorized]
    );

    useEffect(() => {
        if (!singleFile) return;
        const controller = new AbortController();
        loadPermissions(controller.signal);
        return () => controller.abort();
    }, [singleFile, loadPermissions]);

    async function handleVisibilityChange(nextVisibility: FileVisibility) {
        if (busy) return;
        setBusy(true);
        setErrorMessage(null);
        setStatusMessage(null);
        try {
            for (const file of files) {
                await shareApi.updateVisibility(file.id, nextVisibility);
            }
            setVisibility(nextVisibility);
            setStatusMessage(
                isSingle
                    ? `Visibility updated to "${nextVisibility}".`
                    : `Updated visibility for ${files.length} files.`
            );
        } catch (err) {
            if (err instanceof ApiError && err.status === 401) {
                onUnauthorized();
                return;
            }
            setErrorMessage(
                getApiErrorMessage(err, "Failed to update visibility.")
            );
        } finally {
            setBusy(false);
        }
    }

    async function handleGrant(e: SyntheticEvent<HTMLFormElement>) {
        e.preventDefault();
        if (busy) return;

        const targetUser = grantUsername.trim();
        if (!targetUser) {
            setErrorMessage("Please enter a username.");
            return;
        }

        setBusy(true);
        setErrorMessage(null);
        setStatusMessage(null);
        try {
            for (const file of files) {
                await shareApi.grantPermission(file.id, {
                    username: targetUser,
                    permission: "viewer",
                });
            }
            setGrantUsername("");
            setStatusMessage(
                isSingle
                    ? `Granted viewer access to "${targetUser}".`
                    : `Granted "${targetUser}" access to ${files.length} files.`
            );
            if (singleFile) {
                await loadPermissions();
            } else {
                setVisibility("shared");
            }
        } catch (err) {
            if (err instanceof ApiError && err.status === 401) {
                onUnauthorized();
                return;
            }
            setErrorMessage(
                getApiErrorMessage(err, `Failed to share with "${targetUser}".`)
            );
        } finally {
            setBusy(false);
        }
    }

    async function handleRevoke(entry: FilePermissionEntry) {
        if (!singleFile || busy) return;
        setBusy(true);
        setErrorMessage(null);
        setStatusMessage(null);
        try {
            await shareApi.revokePermission(singleFile.id, entry.user_id);
            setStatusMessage(`Revoked access for "${entry.username}".`);
            await loadPermissions();
        } catch (err) {
            if (err instanceof ApiError && err.status === 401) {
                onUnauthorized();
                return;
            }
            setErrorMessage(
                getApiErrorMessage(
                    err,
                    `Failed to revoke access for "${entry.username}".`
                )
            );
        } finally {
            setBusy(false);
        }
    }

    return (
        <div
            className="dash-modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label="Share file permissions"
            onClick={() => !busy && onClose()}
        >
            <div
                className="glass-card dash-modal share-modal"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="share-modal-header">
                    <h2 className="dash-modal-title">
                        {singleFile
                            ? `Share "${singleFile.filename}"`
                            : `Share ${files.length} files`}
                    </h2>
                    <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={onClose}
                        disabled={busy}
                        aria-label="Close share dialog"
                    >
                        ✕
                    </button>
                </div>

                {errorMessage && (
                    <p className="login-error" role="alert">
                        {errorMessage}
                    </p>
                )}

                {statusMessage && (
                    <div className="dash-alert is-success" role="status">
                        <span>{statusMessage}</span>
                    </div>
                )}

                <div>
                    <p className="drive-section-label">Visibility</p>
                    <div className="share-visibility-list">
                        {VISIBILITY_OPTIONS.map((opt) => (
                            <button
                                key={opt.value}
                                type="button"
                                className={`share-visibility-option ${
                                    visibility === opt.value ? "is-active" : ""
                                }`}
                                disabled={busy || loading}
                                onClick={() => handleVisibilityChange(opt.value)}
                            >
                                <span className="share-visibility-title">
                                    {opt.label}
                                </span>
                                <span className="share-visibility-desc">
                                    {opt.desc}
                                </span>
                            </button>
                        ))}
                    </div>
                </div>

                <form className="share-grant-form" onSubmit={handleGrant}>
                    <input
                        type="text"
                        className="input-field"
                        placeholder="Grant viewer access by username..."
                        value={grantUsername}
                        disabled={busy}
                        onChange={(e) => setGrantUsername(e.target.value)}
                        aria-label="Username to share with"
                    />
                    <button
                        type="submit"
                        className="btn btn-primary btn-sm"
                        disabled={busy || !grantUsername.trim()}
                    >
                        Grant
                    </button>
                </form>

                {isSingle && (
                    <div>
                        <p className="drive-section-label">
                            People with access ({permissions.length})
                        </p>
                        {loading ? (
                            <p className="text-muted" style={{ fontSize: "13px", margin: 0 }}>
                                Loading permissions...
                            </p>
                        ) : permissions.length === 0 ? (
                            <p className="text-muted" style={{ fontSize: "13px", margin: 0 }}>
                                No individual users granted access yet.
                            </p>
                        ) : (
                            <ul className="share-perm-list">
                                {permissions.map((entry) => (
                                    <li
                                        key={entry.user_id}
                                        className="share-perm-row"
                                    >
                                        <div>
                                            <span className="share-perm-user">
                                                {entry.username}
                                            </span>
                                            <span className="share-perm-role">
                                                {entry.permission}
                                            </span>
                                        </div>
                                        <button
                                            type="button"
                                            className="btn btn-ghost btn-sm"
                                            style={{ color: "var(--status-error)" }}
                                            disabled={busy}
                                            onClick={() => handleRevoke(entry)}
                                        >
                                            Revoke
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                )}

                <div className="dash-modal-actions">
                    <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        disabled={busy}
                        onClick={onClose}
                    >
                        Done
                    </button>
                </div>
            </div>
        </div>
    );
}

export default ShareFileModal;
