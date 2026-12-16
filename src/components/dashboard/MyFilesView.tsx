import {
    useCallback,
    useEffect,
    useMemo,
    useState,
    type DragEvent,
    type SyntheticEvent,
} from "react";
import {
    CiFileOn,
    CiFolderOn,
    CiImageOn,
    CiSaveUp2,
    CiTextAlignLeft,
} from "react-icons/ci";
import FilePreviewModal from "@/components/dashboard/FilePreviewModal";
import { ApiError, fileApi, folderApi } from "@/services/api";
import type { FileItem, FileTreeData, FolderItem } from "@/types/api";
import {
    findFolderBreadcrumbPath,
    flattenFolderTree,
    formatBytes,
    getApiErrorMessage,
    getFileExtension,
    splitFilename,
    type FolderCrumb,
} from "@/utils/fileHelpers";

type DragPayload =
    | { kind: "file"; id: number; name: string }
    | { kind: "folder"; id: number; name: string };

type ModalState =
    | { type: "new-folder" }
    | { type: "rename-folder"; folder: FolderItem }
    | { type: "move-folder"; folder: FolderItem }
    | { type: "delete-folder"; folder: FolderItem }
    | { type: "rename-file"; file: FileItem }
    | { type: "move-file"; file: FileItem }
    | { type: "delete-file"; file: FileItem }
    | null;

export interface TargetLocation {
    folderId: number | null;
    highlightFileId: number | null;
    nonce: number;
}

interface MyFilesViewProps {
    refreshKey: number;
    targetLocation: TargetLocation | null;
    onDataMutated: () => void;
    onRequestUpload: (folderId: number | null) => void;
    onUnauthorized: () => void;
}

function renderGripIcon() {
    return (
        <svg
            width="14"
            height="14"
            viewBox="0 0 16 16"
            fill="currentColor"
            aria-hidden="true"
        >
            <circle cx="5.5" cy="3.5" r="1.2" />
            <circle cx="10.5" cy="3.5" r="1.2" />
            <circle cx="5.5" cy="8" r="1.2" />
            <circle cx="10.5" cy="8" r="1.2" />
            <circle cx="5.5" cy="12.5" r="1.2" />
            <circle cx="10.5" cy="12.5" r="1.2" />
        </svg>
    );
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
    targetLocation,
    onDataMutated,
    onRequestUpload,
    onUnauthorized,
}: MyFilesViewProps) {
    const [breadcrumbs, setBreadcrumbs] = useState<FolderCrumb[]>([
        { id: null, name: "My Drive" },
    ]);
    const [searchQuery, setSearchQuery] = useState("");

    const [folders, setFolders] = useState<FolderItem[]>([]);
    const [files, setFiles] = useState<FileItem[]>([]);
    const [treeData, setTreeData] = useState<FileTreeData | null>(null);

    const [loading, setLoading] = useState(true);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [successMessage, setSuccessMessage] = useState<string | null>(null);

    const [highlightedFileId, setHighlightedFileId] = useState<number | null>(null);
    const [previewFile, setPreviewFile] = useState<FileItem | null>(null);
    const [dragItem, setDragItem] = useState<DragPayload | null>(null);
    const [dropTargetKey, setDropTargetKey] = useState<string | null>(null);

    const [openMenuKey, setOpenMenuKey] = useState<string | null>(null);
    const [modal, setModal] = useState<ModalState>(null);
    const [modalInput, setModalInput] = useState("");
    const [modalTargetFolderId, setModalTargetFolderId] = useState<string>("");
    const [modalError, setModalError] = useState<string | null>(null);
    const [modalSubmitting, setModalSubmitting] = useState(false);

    const currentFolderId = breadcrumbs[breadcrumbs.length - 1]?.id ?? null;
    const parentCrumb =
        breadcrumbs.length > 1 ? breadcrumbs[breadcrumbs.length - 2] : null;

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

    useEffect(() => {
        const controller = new AbortController();
        loadCurrentFolder(controller.signal);
        return () => controller.abort();
    }, [currentFolderId, refreshKey, loadCurrentFolder]);

    // Jump to a specific folder & highlight an uploaded file when requested
    useEffect(() => {
        if (!targetLocation) return;

        let cancelled = false;
        setSearchQuery("");
        setHighlightedFileId(targetLocation.highlightFileId);

        if (targetLocation.folderId === null) {
            setBreadcrumbs([{ id: null, name: "My Drive" }]);
        } else {
            folderApi
                .tree()
                .then((tree) => {
                    if (cancelled) return;
                    setTreeData(tree);
                    const trail = findFolderBreadcrumbPath(
                        tree.folders,
                        targetLocation.folderId
                    );
                    setBreadcrumbs(trail);
                })
                .catch((err) => {
                    if (cancelled) return;
                    if (err instanceof ApiError && err.status === 401) {
                        onUnauthorized();
                    }
                });
        }

        const timer = window.setTimeout(() => {
            setHighlightedFileId((prev) =>
                prev === targetLocation.highlightFileId ? null : prev
            );
        }, 3500);

        return () => {
            cancelled = true;
            window.clearTimeout(timer);
        };
    }, [targetLocation, onUnauthorized]);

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

    /* ======================================================================
       Drag-and-Drop Move (into folder card OR out onto parent breadcrumb)
       ====================================================================== */

    function handleDragStart(e: DragEvent<HTMLElement>, payload: DragPayload) {
        setOpenMenuKey(null);
        setDragItem(payload);
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("application/x-omnilink-item", JSON.stringify(payload));
        const card = e.currentTarget.closest(".drive-card");
        if (card instanceof HTMLElement) {
            e.dataTransfer.setDragImage(card, 24, 24);
        }
    }

    function handleDragEnd() {
        setDragItem(null);
        setDropTargetKey(null);
    }

    function canDropOnto(targetFolderId: number | null): boolean {
        if (!dragItem) return false;
        if (targetFolderId === currentFolderId) return false;
        if (dragItem.kind === "folder" && dragItem.id === targetFolderId) {
            return false;
        }
        return true;
    }

    async function handleDropMove(
        e: DragEvent,
        targetFolderId: number | null,
        targetFolderName: string
    ) {
        e.preventDefault();
        setDropTargetKey(null);

        let payload = dragItem;
        if (!payload) {
            try {
                const raw = e.dataTransfer.getData("application/x-omnilink-item");
                if (raw) payload = JSON.parse(raw) as DragPayload;
            } catch {
                payload = null;
            }
        }
        setDragItem(null);

        if (!payload) return;
        if (targetFolderId === currentFolderId) return;
        if (payload.kind === "folder" && payload.id === targetFolderId) return;

        setErrorMessage(null);
        setSuccessMessage(null);

        try {
            if (payload.kind === "file") {
                await fileApi.update(payload.id, { folder_id: targetFolderId });
            } else {
                await folderApi.update(payload.id, { parent_id: targetFolderId });
            }
            setSuccessMessage(`Moved "${payload.name}" to ${targetFolderName}.`);
            onDataMutated();
            await loadCurrentFolder();
        } catch (err) {
            if (err instanceof ApiError && err.status === 401) {
                onUnauthorized();
                return;
            }
            setErrorMessage(getApiErrorMessage(err, `Failed to move "${payload.name}".`));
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
            await loadCurrentFolder();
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
                            onClick={() => {
                                setOpenMenuKey(null);
                                setPreviewFile(file);
                            }}
                        >
                            Preview
                        </button>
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

    return (
        <section className="glass-card dashboard-panel" aria-label="My Files">
            <div className="drive-toolbar">
                <nav className="drive-breadcrumbs" aria-label="Folder path">
                    {breadcrumbs.map((crumb, index) => {
                        const isCurrent = index === breadcrumbs.length - 1;
                        const crumbKey = `crumb-${crumb.id ?? "root"}`;
                        const isDroppable = !isCurrent && canDropOnto(crumb.id);
                        return (
                            <span
                                key={`${crumb.id ?? "root"}-${index}`}
                                style={{
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: "4px",
                                }}
                            >
                                {index > 0 && (
                                    <span className="drive-crumb-sep" aria-hidden="true">
                                        /
                                    </span>
                                )}
                                <button
                                    type="button"
                                    className={`drive-crumb ${
                                        isCurrent ? "is-current" : ""
                                    } ${
                                        dropTargetKey === crumbKey ? "is-drop-target" : ""
                                    }`}
                                    disabled={isCurrent}
                                    onClick={() => navigateBreadcrumb(index)}
                                    onDragOver={(e) => {
                                        if (!isDroppable) return;
                                        e.preventDefault();
                                        e.dataTransfer.dropEffect = "move";
                                        setDropTargetKey(crumbKey);
                                    }}
                                    onDragLeave={() => {
                                        if (dropTargetKey === crumbKey) {
                                            setDropTargetKey(null);
                                        }
                                    }}
                                    onDrop={(e) => {
                                        if (!isDroppable) return;
                                        handleDropMove(e, crumb.id, crumb.name);
                                    }}
                                >
                                    {crumb.name}
                                </button>
                            </span>
                        );
                    })}
                </nav>

                <div className="drive-controls">
                    <input
                        type="search"
                        className="input-field drive-search"
                        placeholder="Filter in this folder..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        aria-label="Filter files and folders"
                    />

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
            ) : (
                <>
                    {(parentCrumb || filteredFolders.length > 0) && (
                        <div>
                            <p className="drive-section-label">Folders</p>
                            <div className="drive-grid">
                                {parentCrumb && (
                                    <div
                                        className={`drive-card drive-card-folder drive-card-parent ${
                                            dropTargetKey === "parent-drop"
                                                ? "is-drop-target"
                                                : ""
                                        }`}
                                        onDragOver={(e) => {
                                            if (!canDropOnto(parentCrumb.id)) return;
                                            e.preventDefault();
                                            e.dataTransfer.dropEffect = "move";
                                            setDropTargetKey("parent-drop");
                                        }}
                                        onDragLeave={() => {
                                            if (dropTargetKey === "parent-drop") {
                                                setDropTargetKey(null);
                                            }
                                        }}
                                        onDrop={(e) => {
                                            if (!canDropOnto(parentCrumb.id)) return;
                                            handleDropMove(
                                                e,
                                                parentCrumb.id,
                                                parentCrumb.name
                                            );
                                        }}
                                    >
                                        <button
                                            type="button"
                                            className="drive-folder-trigger"
                                            onClick={() =>
                                                navigateBreadcrumb(breadcrumbs.length - 2)
                                            }
                                            title={`Go up to ${parentCrumb.name}`}
                                        >
                                            <CiFolderOn
                                                className="drive-folder-icon"
                                                aria-hidden="true"
                                            />
                                            <span className="drive-item-name text-mono">
                                                ../
                                            </span>
                                        </button>
                                    </div>
                                )}

                                {filteredFolders.map((folder) => {
                                    const folderDropKey = `folder-drop-${folder.id}`;
                                    const isBeingDragged =
                                        dragItem?.kind === "folder" &&
                                        dragItem.id === folder.id;
                                    const isDroppable = canDropOnto(folder.id);
                                    return (
                                        <div
                                            key={folder.id}
                                            className={`drive-card drive-card-folder ${
                                                isBeingDragged ? "is-dragging" : ""
                                            } ${
                                                dropTargetKey === folderDropKey
                                                    ? "is-drop-target"
                                                    : ""
                                            }`}
                                            onDragOver={(e) => {
                                                if (!isDroppable) return;
                                                e.preventDefault();
                                                e.dataTransfer.dropEffect = "move";
                                                setDropTargetKey(folderDropKey);
                                            }}
                                            onDragLeave={() => {
                                                if (dropTargetKey === folderDropKey) {
                                                    setDropTargetKey(null);
                                                }
                                            }}
                                            onDrop={(e) => {
                                                if (!isDroppable) return;
                                                handleDropMove(e, folder.id, folder.name);
                                            }}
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
                                            <div className="card-controls">
                                                <button
                                                    type="button"
                                                    className="item-drag-handle"
                                                    draggable
                                                    title={`Drag "${folder.name}" to move`}
                                                    aria-label={`Drag folder ${folder.name}`}
                                                    onDragStart={(e) =>
                                                        handleDragStart(e, {
                                                            kind: "folder",
                                                            id: folder.id,
                                                            name: folder.name,
                                                        })
                                                    }
                                                    onDragEnd={handleDragEnd}
                                                >
                                                    {renderGripIcon()}
                                                </button>
                                                {renderFolderMenu(folder)}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    {filteredFiles.length > 0 && (
                        <div>
                            <p className="drive-section-label">Files</p>
                            <div className="drive-grid">
                                {filteredFiles.map((file) => {
                                    const ext = getFileExtension(file.filename).replace(".", "");
                                    const isBeingDragged =
                                        dragItem?.kind === "file" &&
                                        dragItem.id === file.id;
                                    const isHighlighted = highlightedFileId === file.id;
                                    return (
                                        <article
                                            key={file.id}
                                            className={`drive-card ${
                                                isBeingDragged ? "is-dragging" : ""
                                            } ${isHighlighted ? "is-highlighted" : ""}`}
                                        >
                                            <button
                                                type="button"
                                                className="drive-file-preview-btn"
                                                onClick={() => setPreviewFile(file)}
                                                aria-label={`Preview ${file.filename}`}
                                            >
                                                {renderFileIcon(file.filename)}
                                                {ext && (
                                                    <span className="file-ext-badge">
                                                        {ext}
                                                    </span>
                                                )}
                                            </button>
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
                                                <div className="card-controls">
                                                    <button
                                                        type="button"
                                                        className="item-drag-handle"
                                                        draggable
                                                        title={`Drag "${file.filename}" to move`}
                                                        aria-label={`Drag file ${file.filename}`}
                                                        onDragStart={(e) =>
                                                            handleDragStart(e, {
                                                                kind: "file",
                                                                id: file.id,
                                                                name: file.filename,
                                                            })
                                                        }
                                                        onDragEnd={handleDragEnd}
                                                    >
                                                        {renderGripIcon()}
                                                    </button>
                                                    {renderFileMenu(file)}
                                                </div>
                                            </div>
                                        </article>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    {filteredFolders.length === 0 && filteredFiles.length === 0 && (
                        <div className="drive-empty">
                            <p className="drive-empty-title">
                                {normalizedQuery
                                    ? "No matching items"
                                    : "This folder is empty"}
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
                    )}
                </>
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
