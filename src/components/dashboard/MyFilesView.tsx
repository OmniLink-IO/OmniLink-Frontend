import { useCallback, useEffect, useMemo, useState, type SyntheticEvent } from "react";
import {
    CiFileOn,
    CiFolderOn,
    CiImageOn,
    CiSaveUp2,
    CiTextAlignLeft,
} from "react-icons/ci";
import { ApiError, fileApi, folderApi } from "@/services/api";
import type { FileItem, FileTreeData, FolderItem, FolderTreeNode } from "@/types/api";
import {
    flattenFolderTree,
    formatBytes,
    getApiErrorMessage,
    getFileExtension,
    splitFilename,
} from "@/utils/fileHelpers";

type ViewMode = "grid" | "list" | "tree";

interface BreadcrumbItem {
    id: number | null;
    name: string;
}

type ModalState =
    | { type: "new-folder" }
    | { type: "rename-folder"; folder: FolderItem }
    | { type: "move-folder"; folder: FolderItem }
    | { type: "delete-folder"; folder: FolderItem }
    | { type: "rename-file"; file: FileItem }
    | { type: "move-file"; file: FileItem }
    | { type: "delete-file"; file: FileItem }
    | null;

interface MyFilesViewProps {
    refreshKey: number;
    onDataMutated: () => void;
    onRequestUpload: (folderId: number | null) => void;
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

function MyFilesView({
    refreshKey,
    onDataMutated,
    onRequestUpload,
    onUnauthorized,
}: MyFilesViewProps) {
    const [viewMode, setViewMode] = useState<ViewMode>("grid");
    const [breadcrumbs, setBreadcrumbs] = useState<BreadcrumbItem[]>([
        { id: null, name: "My Drive" },
    ]);
    const [searchQuery, setSearchQuery] = useState("");

    const [folders, setFolders] = useState<FolderItem[]>([]);
    const [files, setFiles] = useState<FileItem[]>([]);
    const [treeData, setTreeData] = useState<FileTreeData | null>(null);
    const [expandedIds, setExpandedIds] = useState<Set<number>>(() => new Set());

    const [loading, setLoading] = useState(true);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [successMessage, setSuccessMessage] = useState<string | null>(null);

    const [openMenuKey, setOpenMenuKey] = useState<string | null>(null);
    const [modal, setModal] = useState<ModalState>(null);
    const [modalInput, setModalInput] = useState("");
    const [modalTargetFolderId, setModalTargetFolderId] = useState<string>("");
    const [modalError, setModalError] = useState<string | null>(null);
    const [modalSubmitting, setModalSubmitting] = useState(false);

    const currentFolderId = breadcrumbs[breadcrumbs.length - 1]?.id ?? null;

    const loadCurrentFolder = useCallback(
        async (signal?: AbortSignal) => {
            setLoading(true);
            setErrorMessage(null);
            try {
                const data = await folderApi.list(currentFolderId, signal);
                setFolders(data.folders);
                setFiles(data.files);
            } catch (err) {
                if (err instanceof DOMException && err.name === "AbortError") return;
                if (err instanceof ApiError && err.status === 401) {
                    onUnauthorized();
                    return;
                }
                setErrorMessage(getApiErrorMessage(err, "Failed to load folder contents."));
            } finally {
                setLoading(false);
            }
        },
        [currentFolderId, onUnauthorized]
    );

    const loadTree = useCallback(
        async (signal?: AbortSignal) => {
            setLoading(true);
            setErrorMessage(null);
            try {
                const data = await folderApi.tree(signal);
                setTreeData(data);
            } catch (err) {
                if (err instanceof DOMException && err.name === "AbortError") return;
                if (err instanceof ApiError && err.status === 401) {
                    onUnauthorized();
                    return;
                }
                setErrorMessage(getApiErrorMessage(err, "Failed to load file tree."));
            } finally {
                setLoading(false);
            }
        },
        [onUnauthorized]
    );

    useEffect(() => {
        const controller = new AbortController();
        if (viewMode === "tree") {
            loadTree(controller.signal);
        } else {
            loadCurrentFolder(controller.signal);
        }
        return () => controller.abort();
    }, [viewMode, currentFolderId, refreshKey, loadCurrentFolder, loadTree]);

    useEffect(() => {
        if (!openMenuKey) return;
        function closeMenus() {
            setOpenMenuKey(null);
        }
        document.addEventListener("click", closeMenus);
        return () => document.removeEventListener("click", closeMenus);
    }, [openMenuKey]);

    const normalizedQuery = searchQuery.trim().toLowerCase();

    const filteredFolders = useMemo(
        () =>
            normalizedQuery
                ? folders.filter((f) => f.name.toLowerCase().includes(normalizedQuery))
                : folders,
        [folders, normalizedQuery]
    );

    const filteredFiles = useMemo(
        () =>
            normalizedQuery
                ? files.filter((f) => f.filename.toLowerCase().includes(normalizedQuery))
                : files,
        [files, normalizedQuery]
    );

    const moveFolderOptions = useMemo(() => {
        const excludeId =
            modal?.type === "move-folder" ? modal.folder.id : undefined;
        return flattenFolderTree(treeData?.folders ?? [], excludeId);
    }, [treeData, modal]);

    function openFolder(folder: FolderItem) {
        setOpenMenuKey(null);
        setSearchQuery("");
        setBreadcrumbs((prev) => [...prev, { id: folder.id, name: folder.name }]);
    }

    function navigateBreadcrumb(index: number) {
        setOpenMenuKey(null);
        setSearchQuery("");
        setBreadcrumbs((prev) => prev.slice(0, index + 1));
    }

    function toggleTreeNode(folderId: number) {
        setExpandedIds((prev) => {
            const next = new Set(prev);
            if (next.has(folderId)) {
                next.delete(folderId);
            } else {
                next.add(folderId);
            }
            return next;
        });
    }

    async function ensureTreeLoadedForMove() {
        try {
            const data = await folderApi.tree();
            setTreeData(data);
        } catch (err) {
            if (err instanceof ApiError && err.status === 401) {
                onUnauthorized();
                return;
            }
            setModalError(getApiErrorMessage(err, "Failed to load destination folders."));
        }
    }

    function openModal(nextModal: ModalState) {
        setOpenMenuKey(null);
        setModalError(null);
        setModal(nextModal);

        if (!nextModal) return;

        if (nextModal.type === "new-folder") {
            setModalInput("");
        } else if (nextModal.type === "rename-folder") {
            setModalInput(nextModal.folder.name);
        } else if (nextModal.type === "rename-file") {
            setModalInput(splitFilename(nextModal.file.filename).base);
        } else if (nextModal.type === "move-folder" || nextModal.type === "move-file") {
            setModalTargetFolderId("");
            ensureTreeLoadedForMove();
        }
    }

    async function handleDownload(file: FileItem) {
        setOpenMenuKey(null);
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

    async function handleModalSubmit(e: SyntheticEvent<HTMLFormElement>) {
        e.preventDefault();
        if (!modal || modalSubmitting) return;

        setModalError(null);
        setModalSubmitting(true);

        try {
            if (modal.type === "new-folder") {
                const name = modalInput.trim();
                if (!name) {
                    setModalError("Folder name is required.");
                    setModalSubmitting(false);
                    return;
                }
                await folderApi.create({ parent_id: currentFolderId, name });
                setSuccessMessage(`Folder "${name}" created.`);
            } else if (modal.type === "rename-folder") {
                const name = modalInput.trim();
                if (!name) {
                    setModalError("Folder name is required.");
                    setModalSubmitting(false);
                    return;
                }
                await folderApi.update(modal.folder.id, { name });
                setSuccessMessage(`Folder renamed to "${name}".`);
            } else if (modal.type === "move-folder") {
                const parentId =
                    modalTargetFolderId === "" ? null : Number(modalTargetFolderId);
                await folderApi.update(modal.folder.id, { parent_id: parentId });
                setSuccessMessage(`Moved folder "${modal.folder.name}".`);
            } else if (modal.type === "delete-folder") {
                await folderApi.remove(modal.folder.id);
                setSuccessMessage(`Deleted folder "${modal.folder.name}".`);
            } else if (modal.type === "rename-file") {
                const base = modalInput.trim();
                if (!base) {
                    setModalError("Filename is required.");
                    setModalSubmitting(false);
                    return;
                }
                const { ext } = splitFilename(modal.file.filename);
                const nextFilename = `${base}${ext}`;
                await fileApi.update(modal.file.id, { filename: nextFilename });
                setSuccessMessage(`File renamed to "${nextFilename}".`);
            } else if (modal.type === "move-file") {
                const folderId =
                    modalTargetFolderId === "" ? null : Number(modalTargetFolderId);
                await fileApi.update(modal.file.id, { folder_id: folderId });
                setSuccessMessage(`Moved file "${modal.file.filename}".`);
            } else if (modal.type === "delete-file") {
                await fileApi.remove(modal.file.id);
                setSuccessMessage(`Deleted file "${modal.file.filename}".`);
            }

            setModal(null);
            onDataMutated();
            if (viewMode === "tree") {
                await loadTree();
            } else {
                await loadCurrentFolder();
            }
        } catch (err) {
            if (err instanceof ApiError && err.status === 401) {
                setModal(null);
                onUnauthorized();
                return;
            }
            setModalError(getApiErrorMessage(err, "Action failed. Please try again."));
        } finally {
            setModalSubmitting(false);
        }
    }

    function renderFolderMenu(folder: FolderItem) {
        const key = `folder-${folder.id}`;
        const isOpen = openMenuKey === key;
        return (
            <div
                className="item-menu-wrap"
                onClick={(e) => e.stopPropagation()}
            >
                <button
                    type="button"
                    className="item-menu-btn"
                    aria-label={`Actions for folder ${folder.name}`}
                    aria-expanded={isOpen}
                    onClick={() => setOpenMenuKey(isOpen ? null : key)}
                >
                    ⋯
                </button>
                {isOpen && (
                    <div className="item-menu-dropdown" role="menu">
                        <button
                            type="button"
                            role="menuitem"
                            className="item-menu-action"
                            onClick={() => openFolder(folder)}
                        >
                            Open
                        </button>
                        <button
                            type="button"
                            role="menuitem"
                            className="item-menu-action"
                            onClick={() => openModal({ type: "rename-folder", folder })}
                        >
                            Rename
                        </button>
                        <button
                            type="button"
                            role="menuitem"
                            className="item-menu-action"
                            onClick={() => openModal({ type: "move-folder", folder })}
                        >
                            Move
                        </button>
                        <button
                            type="button"
                            role="menuitem"
                            className="item-menu-action is-danger"
                            onClick={() => openModal({ type: "delete-folder", folder })}
                        >
                            Delete
                        </button>
                    </div>
                )}
            </div>
        );
    }

    function renderFileMenu(file: FileItem) {
        const key = `file-${file.id}`;
        const isOpen = openMenuKey === key;
        return (
            <div
                className="item-menu-wrap"
                onClick={(e) => e.stopPropagation()}
            >
                <button
                    type="button"
                    className="item-menu-btn"
                    aria-label={`Actions for file ${file.filename}`}
                    aria-expanded={isOpen}
                    onClick={() => setOpenMenuKey(isOpen ? null : key)}
                >
                    ⋯
                </button>
                {isOpen && (
                    <div className="item-menu-dropdown" role="menu">
                        <button
                            type="button"
                            role="menuitem"
                            className="item-menu-action"
                            onClick={() => handleDownload(file)}
                        >
                            Download
                        </button>
                        <button
                            type="button"
                            role="menuitem"
                            className="item-menu-action"
                            onClick={() => openModal({ type: "rename-file", file })}
                        >
                            Rename
                        </button>
                        <button
                            type="button"
                            role="menuitem"
                            className="item-menu-action"
                            onClick={() => openModal({ type: "move-file", file })}
                        >
                            Move
                        </button>
                        <button
                            type="button"
                            role="menuitem"
                            className="item-menu-action is-danger"
                            onClick={() => openModal({ type: "delete-file", file })}
                        >
                            Delete
                        </button>
                    </div>
                )}
            </div>
        );
    }

    function renderTreeBranch(node: FolderTreeNode) {
        const isExpanded = expandedIds.has(node.id);
        return (
            <li key={`tree-folder-${node.id}`}>
                <div className="drive-tree-row">
                    <button
                        type="button"
                        className="drive-tree-toggle"
                        onClick={() => toggleTreeNode(node.id)}
                        aria-expanded={isExpanded}
                    >
                        <span>{isExpanded ? "▾" : "▸"}</span>
                        <CiFolderOn className="drive-folder-icon" aria-hidden="true" />
                        <span className="drive-item-name">{node.name}</span>
                    </button>
                    {renderFolderMenu({ id: node.id, name: node.name })}
                </div>
                {isExpanded && (
                    <ul className="drive-tree-children">
                        {node.folders.map((child) => renderTreeBranch(child))}
                        {node.files.map((file) => (
                            <li key={`tree-file-${file.id}`}>
                                <div className="drive-tree-row">
                                    <div className="drive-list-main">
                                        {renderFileIcon(file.filename)}
                                        <span className="drive-item-name">
                                            {file.filename}
                                        </span>
                                        <span className="text-mono text-muted">
                                            {formatBytes(file.size)}
                                        </span>
                                    </div>
                                    <div className="drive-list-actions">
                                        <button
                                            type="button"
                                            className="btn btn-ghost btn-sm"
                                            onClick={() => handleDownload(file)}
                                        >
                                            Download
                                        </button>
                                        {renderFileMenu(file)}
                                    </div>
                                </div>
                            </li>
                        ))}
                        {node.folders.length === 0 && node.files.length === 0 && (
                            <li className="text-muted" style={{ fontSize: "13px", padding: "4px 8px" }}>
                                Empty folder
                            </li>
                        )}
                    </ul>
                )}
            </li>
        );
    }

    return (
        <section className="glass-card dashboard-panel" aria-label="My Files">
            <div className="drive-toolbar">
                <nav className="drive-breadcrumbs" aria-label="Folder path">
                    {viewMode === "tree" ? (
                        <span className="drive-crumb is-current">All Files (Tree)</span>
                    ) : (
                        breadcrumbs.map((crumb, index) => {
                            const isCurrent = index === breadcrumbs.length - 1;
                            return (
                                <span
                                    key={`${crumb.id ?? "root"}-${index}`}
                                    style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}
                                >
                                    {index > 0 && (
                                        <span className="drive-crumb-sep" aria-hidden="true">
                                            /
                                        </span>
                                    )}
                                    <button
                                        type="button"
                                        className={`drive-crumb ${isCurrent ? "is-current" : ""}`}
                                        disabled={isCurrent}
                                        onClick={() => navigateBreadcrumb(index)}
                                    >
                                        {crumb.name}
                                    </button>
                                </span>
                            );
                        })
                    )}
                </nav>

                <div className="drive-controls">
                    {viewMode !== "tree" && (
                        <input
                            type="search"
                            className="input-field drive-search"
                            placeholder="Filter in this folder..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            aria-label="Filter files and folders"
                        />
                    )}

                    <div className="view-switcher" role="group" aria-label="View mode">
                        <button
                            type="button"
                            className={`view-switch-btn ${viewMode === "grid" ? "is-active" : ""}`}
                            onClick={() => setViewMode("grid")}
                        >
                            Grid
                        </button>
                        <button
                            type="button"
                            className={`view-switch-btn ${viewMode === "list" ? "is-active" : ""}`}
                            onClick={() => setViewMode("list")}
                        >
                            List
                        </button>
                        <button
                            type="button"
                            className={`view-switch-btn ${viewMode === "tree" ? "is-active" : ""}`}
                            onClick={() => setViewMode("tree")}
                        >
                            Tree
                        </button>
                    </div>

                    <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => openModal({ type: "new-folder" })}
                    >
                        + New Folder
                    </button>

                    <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => onRequestUpload(currentFolderId)}
                    >
                        <CiSaveUp2 size={16} />
                        <span>Upload</span>
                    </button>
                </div>
            </div>

            {errorMessage && (
                <div className="dash-alert is-error" role="alert">
                    <span>{errorMessage}</span>
                    <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => setErrorMessage(null)}
                    >
                        Dismiss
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

            {loading ? (
                <div className="drive-empty">
                    <p className="drive-empty-title">Loading your files...</p>
                </div>
            ) : viewMode === "tree" ? (
                treeData &&
                (treeData.folders.length > 0 || treeData.files.length > 0) ? (
                    <ul className="drive-tree">
                        {treeData.folders.map((folder) => renderTreeBranch(folder))}
                        {treeData.files.map((file) => (
                            <li key={`root-file-${file.id}`}>
                                <div className="drive-tree-row">
                                    <div className="drive-list-main">
                                        {renderFileIcon(file.filename)}
                                        <span className="drive-item-name">
                                            {file.filename}
                                        </span>
                                        <span className="text-mono text-muted">
                                            {formatBytes(file.size)}
                                        </span>
                                    </div>
                                    <div className="drive-list-actions">
                                        <button
                                            type="button"
                                            className="btn btn-ghost btn-sm"
                                            onClick={() => handleDownload(file)}
                                        >
                                            Download
                                        </button>
                                        {renderFileMenu(file)}
                                    </div>
                                </div>
                            </li>
                        ))}
                    </ul>
                ) : (
                    <div className="drive-empty">
                        <p className="drive-empty-title">No files or folders yet</p>
                        <p className="drive-empty-desc">
                            Create a folder or upload your first file to get started.
                        </p>
                        <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => onRequestUpload(null)}
                        >
                            Upload files
                        </button>
                    </div>
                )
            ) : filteredFolders.length === 0 && filteredFiles.length === 0 ? (
                <div className="drive-empty">
                    <p className="drive-empty-title">
                        {normalizedQuery ? "No matching items" : "This folder is empty"}
                    </p>
                    <p className="drive-empty-desc">
                        {normalizedQuery
                            ? "Try a different search keyword."
                            : "Upload files here or create a subfolder to organize your drive."}
                    </p>
                    {!normalizedQuery && (
                        <div style={{ display: "inline-flex", gap: "8px" }}>
                            <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => openModal({ type: "new-folder" })}
                            >
                                + New Folder
                            </button>
                            <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                onClick={() => onRequestUpload(currentFolderId)}
                            >
                                Upload files
                            </button>
                        </div>
                    )}
                </div>
            ) : viewMode === "grid" ? (
                <>
                    {filteredFolders.length > 0 && (
                        <div>
                            <p className="drive-section-label">Folders</p>
                            <div className="drive-grid">
                                {filteredFolders.map((folder) => (
                                    <div
                                        key={folder.id}
                                        className="drive-card drive-card-folder"
                                    >
                                        <button
                                            type="button"
                                            className="drive-folder-trigger"
                                            onClick={() => openFolder(folder)}
                                        >
                                            <CiFolderOn
                                                className="drive-folder-icon"
                                                aria-hidden="true"
                                            />
                                            <span className="drive-item-name">
                                                {folder.name}
                                            </span>
                                        </button>
                                        {renderFolderMenu(folder)}
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {filteredFiles.length > 0 && (
                        <div>
                            <p className="drive-section-label">Files</p>
                            <div className="drive-grid">
                                {filteredFiles.map((file) => {
                                    const ext = getFileExtension(file.filename).replace(".", "");
                                    return (
                                        <article key={file.id} className="drive-card">
                                            <div className="drive-file-preview">
                                                {renderFileIcon(file.filename)}
                                                {ext && (
                                                    <span className="file-ext-badge">
                                                        {ext}
                                                    </span>
                                                )}
                                            </div>
                                            <div className="drive-file-meta">
                                                <div className="drive-file-info">
                                                    <p
                                                        className="drive-file-title"
                                                        title={file.filename}
                                                    >
                                                        {file.filename}
                                                    </p>
                                                    <p className="drive-file-size">
                                                        {formatBytes(file.size)}
                                                    </p>
                                                </div>
                                                {renderFileMenu(file)}
                                            </div>
                                        </article>
                                    );
                                })}
                            </div>
                        </div>
                    )}
                </>
            ) : (
                <div className="drive-list">
                    {filteredFolders.map((folder) => (
                        <div key={`list-folder-${folder.id}`} className="drive-list-row">
                            <button
                                type="button"
                                className="drive-folder-trigger"
                                onClick={() => openFolder(folder)}
                            >
                                <CiFolderOn
                                    className="drive-folder-icon"
                                    aria-hidden="true"
                                />
                                <span className="drive-item-name">{folder.name}</span>
                            </button>
                            <div className="drive-list-actions">
                                <span className="text-muted" style={{ fontSize: "12.5px" }}>
                                    Folder
                                </span>
                                {renderFolderMenu(folder)}
                            </div>
                        </div>
                    ))}
                    {filteredFiles.map((file) => (
                        <div key={`list-file-${file.id}`} className="drive-list-row">
                            <div className="drive-list-main">
                                {renderFileIcon(file.filename)}
                                <span className="drive-item-name">{file.filename}</span>
                            </div>
                            <div className="drive-list-actions">
                                <span className="text-mono text-muted">
                                    {formatBytes(file.size)}
                                </span>
                                <button
                                    type="button"
                                    className="btn btn-ghost btn-sm"
                                    onClick={() => handleDownload(file)}
                                >
                                    Download
                                </button>
                                {renderFileMenu(file)}
                            </div>
                        </div>
                    ))}
                </div>
            )}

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
                        {modal.type === "new-folder" && (
                            <>
                                <h2 className="dash-modal-title">New folder</h2>
                                <input
                                    type="text"
                                    className="input-field"
                                    placeholder="Folder name"
                                    autoFocus
                                    required
                                    value={modalInput}
                                    onChange={(e) => setModalInput(e.target.value)}
                                />
                            </>
                        )}

                        {modal.type === "rename-folder" && (
                            <>
                                <h2 className="dash-modal-title">Rename folder</h2>
                                <input
                                    type="text"
                                    className="input-field"
                                    autoFocus
                                    required
                                    value={modalInput}
                                    onChange={(e) => setModalInput(e.target.value)}
                                />
                            </>
                        )}

                        {modal.type === "rename-file" && (
                            <>
                                <h2 className="dash-modal-title">Rename file</h2>
                                <p className="dash-modal-desc">
                                    File extension (
                                    <span className="text-mono">
                                        {splitFilename(modal.file.filename).ext || "none"}
                                    </span>
                                    ) is preserved automatically.
                                </p>
                                <input
                                    type="text"
                                    className="input-field"
                                    autoFocus
                                    required
                                    value={modalInput}
                                    onChange={(e) => setModalInput(e.target.value)}
                                />
                            </>
                        )}

                        {(modal.type === "move-folder" || modal.type === "move-file") && (
                            <>
                                <h2 className="dash-modal-title">
                                    Move{" "}
                                    {modal.type === "move-folder"
                                        ? `"${modal.folder.name}"`
                                        : `"${modal.file.filename}"`}
                                </h2>
                                <select
                                    className="input-field"
                                    value={modalTargetFolderId}
                                    onChange={(e) => setModalTargetFolderId(e.target.value)}
                                    aria-label="Destination folder"
                                >
                                    {moveFolderOptions.map((opt) => (
                                        <option
                                            key={opt.id ?? "root"}
                                            value={opt.id === null ? "" : String(opt.id)}
                                        >
                                            {opt.path}
                                        </option>
                                    ))}
                                </select>
                            </>
                        )}

                        {modal.type === "delete-folder" && (
                            <>
                                <h2 className="dash-modal-title">Delete folder?</h2>
                                <p className="dash-modal-desc">
                                    This permanently deletes &ldquo;{modal.folder.name}&rdquo; and
                                    all subfolders and files inside it. Your storage quota will be
                                    reclaimed.
                                </p>
                            </>
                        )}

                        {modal.type === "delete-file" && (
                            <>
                                <h2 className="dash-modal-title">Delete file?</h2>
                                <p className="dash-modal-desc">
                                    This permanently deletes &ldquo;{modal.file.filename}&rdquo; (
                                    {formatBytes(modal.file.size)}) and reclaims your storage quota.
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
                                    modal.type === "delete-folder" ||
                                    modal.type === "delete-file"
                                        ? "btn-danger"
                                        : "btn-primary"
                                }`}
                                disabled={modalSubmitting}
                            >
                                {modalSubmitting
                                    ? "Working..."
                                    : modal.type === "delete-folder" ||
                                        modal.type === "delete-file"
                                      ? "Delete"
                                      : "Save"}
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </section>
    );
}

export default MyFilesView;
