import { useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import { ApiError, fileApi, folderApi } from "@/services/api";
import type { FolderTreeNode } from "@/types/api";
import {
    ALLOWED_EXTENSIONS,
    flattenFolderTree,
    formatBytes,
    getApiErrorMessage,
    validateUploadFile,
} from "@/utils/fileHelpers";

interface QueueEntry {
    id: string;
    name: string;
    size: number;
    progress: number;
    status: "uploading" | "success" | "error";
    error?: string;
    uploadedFileId?: number;
    folderId: number | null;
    folderPath: string;
}

interface UploadViewProps {
    initialFolderId: number | null;
    onUploadComplete: () => void;
    onOpenUploadedFile: (folderId: number | null, fileId: number) => void;
    onUnauthorized: () => void;
}

function UploadView({
    initialFolderId,
    onUploadComplete,
    onOpenUploadedFile,
    onUnauthorized,
}: UploadViewProps) {
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [folderTree, setFolderTree] = useState<FolderTreeNode[]>([]);
    const [targetFolderId, setTargetFolderId] = useState<string>(
        initialFolderId !== null ? String(initialFolderId) : ""
    );
    const [isDragging, setIsDragging] = useState(false);
    const [queue, setQueue] = useState<QueueEntry[]>([]);
    const [folderError, setFolderError] = useState<string | null>(null);

    useEffect(() => {
        setTargetFolderId(initialFolderId !== null ? String(initialFolderId) : "");
    }, [initialFolderId]);

    useEffect(() => {
        const controller = new AbortController();
        folderApi
            .tree(controller.signal)
            .then((data) => {
                setFolderTree(data.folders);
                setFolderError(null);
            })
            .catch((err) => {
                if (err instanceof DOMException && err.name === "AbortError") return;
                if (err instanceof ApiError && err.status === 401) {
                    onUnauthorized();
                    return;
                }
                setFolderError(
                    getApiErrorMessage(err, "Unable to load folder list. Uploads will go to Root.")
                );
            });
        return () => controller.abort();
    }, [onUnauthorized]);

    const folderOptions = useMemo(
        () => flattenFolderTree(folderTree),
        [folderTree]
    );

    async function processFiles(fileList: FileList | File[]) {
        const selected = Array.from(fileList);
        if (selected.length === 0) return;

        const destinationId =
            targetFolderId === "" ? null : Number(targetFolderId);
        const destinationPath =
            folderOptions.find((opt) => opt.id === destinationId)?.path ??
            "My Drive";

        for (const file of selected) {
            const entryId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
            const validationError = validateUploadFile(file);

            if (validationError) {
                setQueue((prev) => [
                    {
                        id: entryId,
                        name: file.name,
                        size: file.size,
                        progress: 0,
                        status: "error",
                        error: validationError,
                        folderId: destinationId,
                        folderPath: destinationPath,
                    },
                    ...prev,
                ]);
                continue;
            }

            setQueue((prev) => [
                {
                    id: entryId,
                    name: file.name,
                    size: file.size,
                    progress: 0,
                    status: "uploading",
                    folderId: destinationId,
                    folderPath: destinationPath,
                },
                ...prev,
            ]);

            try {
                const uploaded = await fileApi.upload(
                    file,
                    destinationId,
                    (percent) => {
                        setQueue((prev) =>
                            prev.map((item) =>
                                item.id === entryId
                                    ? { ...item, progress: percent }
                                    : item
                            )
                        );
                    }
                );

                setQueue((prev) =>
                    prev.map((item) =>
                        item.id === entryId
                            ? {
                                  ...item,
                                  progress: 100,
                                  status: "success",
                                  uploadedFileId: uploaded.id,
                              }
                            : item
                    )
                );
                onUploadComplete();
            } catch (err) {
                if (err instanceof ApiError && err.status === 401) {
                    onUnauthorized();
                    return;
                }
                const message = getApiErrorMessage(err, "Upload failed.");
                setQueue((prev) =>
                    prev.map((item) =>
                        item.id === entryId
                            ? { ...item, status: "error", error: message }
                            : item
                    )
                );
            }
        }
    }

    function handleDrop(e: DragEvent<HTMLDivElement>) {
        e.preventDefault();
        setIsDragging(false);
        if (e.dataTransfer.files.length > 0) {
            processFiles(e.dataTransfer.files);
        }
    }

    return (
        <section className="glass-card dashboard-panel" aria-label="Upload files">
            <div className="upload-header-row">
                <div>
                    <h2 style={{ margin: 0, fontSize: "17px", fontWeight: 700 }}>
                        Upload files
                    </h2>
                    <p
                        className="text-muted"
                        style={{ margin: "4px 0 0", fontSize: "13.5px" }}
                    >
                        Allowed formats:{" "}
                        <span className="text-mono">
                            {ALLOWED_EXTENSIONS.join(", ")}
                        </span>{" "}
                        (max 64 MiB per file).
                    </p>
                </div>

                <div className="upload-folder-select">
                    <label htmlFor="upload-destination" className="login-label">
                        Destination folder
                    </label>
                    <select
                        id="upload-destination"
                        className="input-field"
                        value={targetFolderId}
                        onChange={(e) => setTargetFolderId(e.target.value)}
                    >
                        {folderOptions.map((opt) => (
                            <option
                                key={opt.id ?? "root"}
                                value={opt.id === null ? "" : String(opt.id)}
                            >
                                {opt.path}
                            </option>
                        ))}
                    </select>
                </div>
            </div>

            {folderError && (
                <div className="dash-alert is-info" role="status">
                    <span>{folderError}</span>
                </div>
            )}

            <div
                className={`dropzone ${isDragging ? "is-dragging" : ""}`}
                onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
            >
                <p style={{ margin: "0 0 6px", fontWeight: 600 }}>
                    {isDragging
                        ? "Release to start uploading"
                        : "Drag and drop files here, or browse from your device"}
                </p>
                <p
                    className="text-muted"
                    style={{ margin: "0 0 16px", fontSize: "13px" }}
                >
                    Files are verified by extension and Magic Bytes signature on the server.
                </p>
                <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept={ALLOWED_EXTENSIONS.join(",")}
                    style={{ display: "none" }}
                    onChange={(e) => {
                        if (e.target.files) {
                            processFiles(e.target.files);
                            e.target.value = "";
                        }
                    }}
                />
                <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => fileInputRef.current?.click()}
                >
                    Select files
                </button>
            </div>

            {queue.length > 0 && (
                <div>
                    <div
                        style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            marginBottom: "10px",
                        }}
                    >
                        <p className="drive-section-label" style={{ margin: 0 }}>
                            Upload activity ({queue.length})
                        </p>
                        <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() =>
                                setQueue((prev) =>
                                    prev.filter((item) => item.status === "uploading")
                                )
                            }
                        >
                            Clear finished
                        </button>
                    </div>

                    <div className="upload-queue">
                        {queue.map((item) => {
                            const canOpen =
                                item.status === "success" &&
                                item.uploadedFileId !== undefined;
                            return (
                                <div
                                    key={item.id}
                                    className={`upload-queue-row ${
                                        canOpen ? "is-clickable" : ""
                                    }`}
                                    role={canOpen ? "button" : undefined}
                                    tabIndex={canOpen ? 0 : undefined}
                                    onClick={() => {
                                        if (canOpen && item.uploadedFileId !== undefined) {
                                            onOpenUploadedFile(
                                                item.folderId,
                                                item.uploadedFileId
                                            );
                                        }
                                    }}
                                    onKeyDown={(e) => {
                                        if (
                                            canOpen &&
                                            item.uploadedFileId !== undefined &&
                                            (e.key === "Enter" || e.key === " ")
                                        ) {
                                            e.preventDefault();
                                            onOpenUploadedFile(
                                                item.folderId,
                                                item.uploadedFileId
                                            );
                                        }
                                    }}
                                >
                                    <div className="upload-queue-top">
                                        <div style={{ minWidth: 0 }}>
                                            <span
                                                className="drive-file-title"
                                                style={{ display: "block" }}
                                            >
                                                {item.name}
                                            </span>
                                            <span className="drive-file-size">
                                                {formatBytes(item.size)} · {item.folderPath}
                                            </span>
                                        </div>
                                        {item.status === "uploading" && (
                                            <span className="text-mono text-muted">
                                                {item.progress}%
                                            </span>
                                        )}
                                        {item.status === "success" && (
                                            <div
                                                style={{
                                                    display: "inline-flex",
                                                    alignItems: "center",
                                                    gap: "10px",
                                                }}
                                            >
                                                <span className="status-dot status-success">
                                                    Uploaded
                                                </span>
                                                <span
                                                    className="login-link"
                                                    style={{ fontSize: "12.5px" }}
                                                >
                                                    Show in My Files
                                                </span>
                                            </div>
                                        )}
                                        {item.status === "error" && (
                                            <span className="status-dot status-error">
                                                Failed
                                            </span>
                                        )}
                                    </div>

                                    <div className="progress-track">
                                        <div
                                            className={`progress-fill ${
                                                item.status === "success"
                                                    ? "is-success"
                                                    : item.status === "error"
                                                      ? "is-error"
                                                      : ""
                                            }`}
                                            style={{
                                                width: `${
                                                    item.status === "error"
                                                        ? 100
                                                        : item.progress
                                                }%`,
                                            }}
                                        />
                                    </div>

                                    {item.error && (
                                        <p className="upload-queue-error" role="alert">
                                            {item.error}
                                        </p>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}
        </section>
    );
}

export default UploadView;
