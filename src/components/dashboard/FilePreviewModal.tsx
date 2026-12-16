import { useEffect, useState } from "react";
import { ApiError, fileApi } from "@/services/api";
import type { FileItem } from "@/types/api";
import {
    formatBytes,
    getApiErrorMessage,
    getFileExtension,
} from "@/utils/fileHelpers";

interface FilePreviewModalProps {
    file: FileItem;
    onClose: () => void;
    onDownload: (file: FileItem) => void;
    onUnauthorized: () => void;
}

type PreviewContent =
    | { kind: "image"; url: string }
    | { kind: "pdf"; url: string }
    | { kind: "text"; text: string }
    | { kind: "unsupported" };

function FilePreviewModal({
    file,
    onClose,
    onDownload,
    onUnauthorized,
}: FilePreviewModalProps) {
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [content, setContent] = useState<PreviewContent | null>(null);

    const ext = getFileExtension(file.filename);

    useEffect(() => {
        function handleKeyDown(e: KeyboardEvent) {
            if (e.key === "Escape") {
                onClose();
            }
        }
        document.addEventListener("keydown", handleKeyDown);
        return () => document.removeEventListener("keydown", handleKeyDown);
    }, [onClose]);

    useEffect(() => {
        const controller = new AbortController();
        let activeObjectUrl: string | null = null;

        setLoading(true);
        setError(null);
        setContent(null);

        fileApi
            .fetchBlob(file.id, controller.signal)
            .then(async ({ blob }) => {
                if (controller.signal.aborted) return;

                if (ext === ".jpg" || ext === ".png") {
                    const mime = ext === ".png" ? "image/png" : "image/jpeg";
                    const typedBlob = blob.type ? blob : new Blob([blob], { type: mime });
                    activeObjectUrl = URL.createObjectURL(typedBlob);
                    setContent({ kind: "image", url: activeObjectUrl });
                } else if (ext === ".pdf") {
                    const pdfBlob = new Blob([blob], { type: "application/pdf" });
                    activeObjectUrl = URL.createObjectURL(pdfBlob);
                    setContent({ kind: "pdf", url: activeObjectUrl });
                } else if (ext === ".txt" || ext === ".md") {
                    const text = await blob.text();
                    if (controller.signal.aborted) return;
                    setContent({ kind: "text", text });
                } else {
                    setContent({ kind: "unsupported" });
                }
            })
            .catch((err) => {
                if (err instanceof DOMException && err.name === "AbortError") return;
                if (err instanceof ApiError && err.status === 401) {
                    onUnauthorized();
                    return;
                }
                setError(getApiErrorMessage(err, "Unable to preview this file."));
            })
            .finally(() => {
                if (!controller.signal.aborted) {
                    setLoading(false);
                }
            });

        return () => {
            controller.abort();
            if (activeObjectUrl) {
                URL.revokeObjectURL(activeObjectUrl);
            }
        };
    }, [file.id, ext, onUnauthorized]);

    return (
        <div
            className="dash-modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label={`Preview ${file.filename}`}
            onClick={onClose}
        >
            <div
                className="glass-card preview-modal"
                onClick={(e) => e.stopPropagation()}
            >
                <header className="preview-modal-header">
                    <div className="preview-modal-title-wrap">
                        <h2 className="preview-modal-title" title={file.filename}>
                            {file.filename}
                        </h2>
                        <span className="text-mono text-muted" style={{ fontSize: "12px" }}>
                            {formatBytes(file.size)}
                        </span>
                    </div>

                    <div className="preview-modal-actions">
                        <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => onDownload(file)}
                        >
                            Download
                        </button>
                        <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={onClose}
                            aria-label="Close preview"
                        >
                            ✕
                        </button>
                    </div>
                </header>

                <div className="preview-modal-body">
                    {loading && (
                        <div className="preview-state">Loading preview...</div>
                    )}

                    {!loading && error && (
                        <div className="preview-state">
                            <p className="login-error" role="alert">
                                {error}
                            </p>
                        </div>
                    )}

                    {!loading && !error && content?.kind === "image" && (
                        <img
                            src={content.url}
                            alt={file.filename}
                            className="preview-image"
                        />
                    )}

                    {!loading && !error && content?.kind === "pdf" && (
                        <iframe
                            src={content.url}
                            title={file.filename}
                            className="preview-pdf"
                        />
                    )}

                    {!loading && !error && content?.kind === "text" && (
                        <pre className="preview-text">{content.text || "(Empty file)"}</pre>
                    )}

                    {!loading && !error && content?.kind === "unsupported" && (
                        <div className="preview-state">
                            <p className="text-muted" style={{ margin: 0 }}>
                                Preview is not available for this file type. Use Download instead.
                            </p>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}

export default FilePreviewModal;
