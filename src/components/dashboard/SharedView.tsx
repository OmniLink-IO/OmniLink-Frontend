import { useCallback, useEffect, useMemo, useState } from "react";
import {
    CiFileOn,
    CiImageOn,
    CiSaveDown2,
    CiTextAlignLeft,
} from "react-icons/ci";
import FilePreviewModal from "@/components/dashboard/FilePreviewModal";
import { ApiError, fileApi, shareApi } from "@/services/api";
import type { FileItem, SharedFileItem } from "@/types/api";
import {
    formatBytes,
    getApiErrorMessage,
    getFileExtension,
} from "@/utils/fileHelpers";

interface SharedViewProps {
    refreshKey: number;
    onUnauthorized: () => void;
}

function renderFileIcon(filename: string) {
    const ext = getFileExtension(filename);
    if (ext === ".jpg" || ext === ".png") {
        return <CiImageOn className="drive-file-icon" aria-hidden="true" />;
    }
    if (ext === ".md" || ext === ".txt") {
        return <CiTextAlignLeft className="drive-file-icon" aria-hidden="true" />;
    }
    return <CiFileOn className="drive-file-icon" aria-hidden="true" />;
}

function SharedView({ refreshKey, onUnauthorized }: SharedViewProps) {
    const [items, setItems] = useState<SharedFileItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [searchQuery, setSearchQuery] = useState("");
    const [previewFile, setPreviewFile] = useState<FileItem | null>(null);

    const loadSharedFiles = useCallback(
        async (signal?: AbortSignal) => {
            setLoading(true);
            setErrorMessage(null);
            try {
                const list = await shareApi.sharedWithMe(signal);
                setItems(list);
            } catch (err) {
                if (err instanceof DOMException && err.name === "AbortError") return;
                if (err instanceof ApiError && err.status === 401) {
                    onUnauthorized();
                    return;
                }
                setErrorMessage(
                    getApiErrorMessage(err, "Failed to load shared files.")
                );
            } finally {
                setLoading(false);
            }
        },
        [onUnauthorized]
    );

    useEffect(() => {
        const controller = new AbortController();
        loadSharedFiles(controller.signal);
        return () => controller.abort();
    }, [refreshKey, loadSharedFiles]);

    const normalizedQuery = searchQuery.trim().toLowerCase();
    const filteredItems = useMemo(
        () =>
            normalizedQuery
                ? items.filter(
                      (item) =>
                          item.filename.toLowerCase().includes(normalizedQuery) ||
                          item.owner_username.toLowerCase().includes(normalizedQuery)
                  )
                : items,
        [items, normalizedQuery]
    );

    async function handleDownload(file: FileItem) {
        setErrorMessage(null);
        try {
            await fileApi.download(file.id, file.filename);
        } catch (err) {
            if (err instanceof ApiError && err.status === 401) {
                onUnauthorized();
                return;
            }
            setErrorMessage(getApiErrorMessage(err, "Failed to download file."));
        }
    }

    return (
        <section className="glass-card dashboard-panel" aria-label="Shared with me">
            <div className="admin-header-row">
                <div>
                    <h2 style={{ margin: 0, fontSize: "17px", fontWeight: 700 }}>
                        Shared with me
                    </h2>
                    <p
                        className="text-muted"
                        style={{ margin: "4px 0 0", fontSize: "13.5px" }}
                    >
                        Files granted to your account or shared with all members. Double-click a
                        card to preview.
                    </p>
                </div>

                <input
                    type="search"
                    className="input-field drive-search"
                    placeholder="Filter by filename or owner..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    aria-label="Filter shared files"
                />
            </div>

            {errorMessage && (
                <div className="dash-alert is-error" role="alert">
                    <span>{errorMessage}</span>
                    <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => loadSharedFiles()}
                    >
                        Retry
                    </button>
                </div>
            )}

            {loading ? (
                <div className="drive-empty">
                    <p className="drive-empty-title">Loading shared files...</p>
                </div>
            ) : filteredItems.length === 0 ? (
                <div className="drive-empty">
                    <p className="drive-empty-title">
                        {normalizedQuery
                            ? "No matching shared files"
                            : "No files shared with you yet"}
                    </p>
                    <p className="drive-empty-desc" style={{ marginBottom: 0 }}>
                        {normalizedQuery
                            ? "Try a different search keyword."
                            : "When another member grants you access to a file, it will appear here."}
                    </p>
                </div>
            ) : (
                <div className="drive-grid">
                    {filteredItems.map((item) => {
                        const ext = getFileExtension(item.filename).replace(".", "");
                        const fileRef: FileItem = {
                            id: item.id,
                            filename: item.filename,
                            size: item.size,
                        };
                        return (
                            <article
                                key={item.id}
                                className="drive-card drive-card-clickable"
                                onDoubleClick={() => setPreviewFile(fileRef)}
                            >
                                <div className="drive-file-preview">
                                    {renderFileIcon(item.filename)}
                                    {ext && (
                                        <span className="file-ext-badge">{ext}</span>
                                    )}
                                </div>
                                <div className="drive-file-meta">
                                    <div className="drive-file-info">
                                        <p
                                            className="drive-file-title"
                                            title={item.filename}
                                        >
                                            {item.filename}
                                        </p>
                                        <p className="drive-file-size">
                                            {formatBytes(item.size)} · {item.owner_username}
                                        </p>
                                    </div>
                                    <div className="card-controls">
                                        <button
                                            type="button"
                                            className="drive-icon-btn"
                                            title={`Download ${item.filename}`}
                                            aria-label={`Download ${item.filename}`}
                                            onClick={() => handleDownload(fileRef)}
                                        >
                                            <CiSaveDown2 />
                                        </button>
                                    </div>
                                </div>
                            </article>
                        );
                    })}
                </div>
            )}

            {previewFile && (
                <FilePreviewModal
                    file={previewFile}
                    onClose={() => setPreviewFile(null)}
                    onDownload={handleDownload}
                    onUnauthorized={() => {
                        setPreviewFile(null);
                        onUnauthorized();
                    }}
                />
            )}
        </section>
    );
}

export default SharedView;
