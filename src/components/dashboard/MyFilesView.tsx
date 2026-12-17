import {
    useCallback,
    useEffect,
    useMemo,
    useState,
    type DragEvent,
    type SyntheticEvent,
} from "react";
import { createPortal } from "react-dom";
import {
    CiFileOn,
    CiFolderOn,
    CiImageOn,
    CiSaveDown2,
    CiSaveUp2,
    CiShare2,
    CiTextAlignLeft,
    CiTrash,
} from "react-icons/ci";
import FilePreviewModal from "@/components/dashboard/FilePreviewModal";
import ShareFileModal from "@/components/dashboard/ShareFileModal";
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

interface MoveToastState {
    message: string;
    targetFolderId: number | null;
    targetFolderName: string;
    isDirectChild: boolean;
    sourceFolderId: number | null;
    fileIds: number[];
    folderIds: number[];
}

type ModalState =
    | { type: "new-folder" }
    | { type: "rename-folder"; folder: FolderItem }
    | { type: "move-folder"; folder: FolderItem }
    | { type: "delete-folder"; folder: FolderItem }
    | { type: "rename-file"; file: FileItem }
    | { type: "move-file"; file: FileItem }
    | { type: "delete-file"; file: FileItem }
    | { type: "batch-move"; fileIds: number[]; folderIds: number[] }
    | { type: "batch-delete"; fileIds: number[]; folderIds: number[] }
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
    const [infoMessage, setInfoMessage] = useState<string | null>(null);
    const [moveToast, setMoveToast] = useState<MoveToastState | null>(null);
    const [undoingMove, setUndoingMove] = useState(false);

    const [highlightedFileId, setHighlightedFileId] = useState<number | null>(null);
    const [previewFile, setPreviewFile] = useState<FileItem | null>(null);
    const [shareFiles, setShareFiles] = useState<FileItem[] | null>(null);

    const [selectedFileIds, setSelectedFileIds] = useState<Set<number>>(
        () => new Set()
    );
    const [selectedFolderIds, setSelectedFolderIds] = useState<Set<number>>(
        () => new Set()
    );

    const [dragItem, setDragItem] = useState<DragPayload | null>(null);
    const [dropTargetKey, setDropTargetKey] = useState<string | null>(null);

    const [openMenuKey, setOpenMenuKey] = useState<string | null>(null);
    const [modal, setModal] = useState<ModalState>(null);
    const [modalInput, setModalInput] = useState("");
    const [modalTargetFolderId, setModalTargetFolderId] = useState<string>("");
    const [modalError, setModalError] = useState<string | null>(null);
    const [modalSubmitting, setModalSubmitting] = useState(false);

    const currentFolderId = breadcrumbs[breadcrumbs.length - 1]?.id ?? null;
    const totalSelected = selectedFileIds.size + selectedFolderIds.size;

    const clearSelection = useCallback(() => {
        setSelectedFileIds(new Set());
        setSelectedFolderIds(new Set());
    }, []);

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
        clearSelection();
        loadCurrentFolder(controller.signal);
        return () => controller.abort();
    }, [currentFolderId, refreshKey, loadCurrentFolder, clearSelection]);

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

    useEffect(() => {
        if (totalSelected === 0 || modal || previewFile) return;
        function handleKeyDown(e: KeyboardEvent) {
            if (e.key === "Escape") {
                clearSelection();
            }
        }
        document.addEventListener("keydown", handleKeyDown);
        return () => document.removeEventListener("keydown", handleKeyDown);
    }, [totalSelected, modal, previewFile, clearSelection]);

    useEffect(() => {
        if (!moveToast) return;
        const timer = window.setTimeout(() => {
            setMoveToast(null);
        }, 8000);
        return () => window.clearTimeout(timer);
    }, [moveToast]);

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
        const excludeSet = new Set<number>();
        if (modal?.type === "move-folder") {
            excludeSet.add(modal.folder.id);
        } else if (modal?.type === "batch-move") {
            for (const id of modal.folderIds) excludeSet.add(id);
        }

        const all = flattenFolderTree(treeData?.folders ?? []);
        if (excludeSet.size === 0) return all;

        // Exclude each moved folder and its descendants
        const excludedSubtree = new Set<number>();
        for (const id of excludeSet) {
            const withoutBranch = new Set(
                flattenFolderTree(treeData?.folders ?? [], id).map((o) => o.id)
            );
            for (const opt of all) {
                if (opt.id !== null && !withoutBranch.has(opt.id)) {
                    excludedSubtree.add(opt.id);
                }
            }
        }
        return all.filter((opt) => opt.id === null || !excludedSubtree.has(opt.id));
    }, [treeData, modal]);

    function openFolder(folder: FolderItem) {
        setOpenMenuKey(null);
        setSearchQuery("");
        clearSelection();
        setBreadcrumbs((prev) => [...prev, { id: folder.id, name: folder.name }]);
    }

    function navigateBreadcrumb(index: number) {
        setOpenMenuKey(null);
        setSearchQuery("");
        clearSelection();
        setBreadcrumbs((prev) => prev.slice(0, index + 1));
    }

    async function navigateToFolderId(
        targetFolderId: number | null,
        knownChildName?: string
    ) {
        setSearchQuery("");
        clearSelection();

        if (targetFolderId === null) {
            setBreadcrumbs([{ id: null, name: "My Drive" }]);
            return;
        }

        if (knownChildName) {
            setBreadcrumbs((prev) => [
                ...prev,
                { id: targetFolderId, name: knownChildName },
            ]);
            return;
        }

        try {
            const tree = await folderApi.tree();
            setTreeData(tree);
            setBreadcrumbs(findFolderBreadcrumbPath(tree.folders, targetFolderId));
        } catch (err) {
            if (err instanceof ApiError && err.status === 401) {
                onUnauthorized();
                return;
            }
            setBreadcrumbs([{ id: null, name: "My Drive" }]);
        }
    }

    function toggleFileSelection(fileId: number) {
        setOpenMenuKey(null);
        setSelectedFileIds((prev) => {
            const next = new Set(prev);
            if (next.has(fileId)) {
                next.delete(fileId);
            } else {
                next.add(fileId);
            }
            return next;
        });
    }

    function toggleFolderSelection(folderId: number) {
        setOpenMenuKey(null);
        setSelectedFolderIds((prev) => {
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
        } else if (
            nextModal.type === "move-folder" ||
            nextModal.type === "move-file" ||
            nextModal.type === "batch-move"
        ) {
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

    async function handleBatchDownload() {
        const selectedFiles = files.filter((f) => selectedFileIds.has(f.id));
        if (selectedFiles.length === 0) return;

        setErrorMessage(null);
        for (const file of selectedFiles) {
            try {
                await fileApi.download(file.id, file.filename);
            } catch (err) {
                if (err instanceof ApiError && err.status === 401) {
                    onUnauthorized();
                    return;
                }
                setErrorMessage(
                    getApiErrorMessage(err, `Failed to download "${file.filename}".`)
                );
                break;
            }
        }
    }

    function handleBatchShare() {
        const selectedFiles = files.filter((f) => selectedFileIds.has(f.id));
        if (selectedFiles.length === 0) return;
        setShareFiles(selectedFiles);
    }

    /* ======================================================================
       Drag-and-Drop Move (via dedicated grip handle -> navigates to target)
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

    async function handleUndoMove() {
        if (!moveToast || undoingMove) return;
        setUndoingMove(true);
        setErrorMessage(null);
        try {
            for (const fileId of moveToast.fileIds) {
                await fileApi.update(fileId, { folder_id: moveToast.sourceFolderId });
            }
            for (const folderId of moveToast.folderIds) {
                await folderApi.update(folderId, { parent_id: moveToast.sourceFolderId });
            }
            setMoveToast(null);
            onDataMutated();
            await loadCurrentFolder();
        } catch (err) {
            if (err instanceof ApiError && err.status === 401) {
                onUnauthorized();
                return;
            }
            setErrorMessage(getApiErrorMessage(err, "Failed to undo move."));
        } finally {
            setUndoingMove(false);
        }
    }

    async function handleOpenMovedFolder() {
        if (!moveToast) return;
        const { targetFolderId, targetFolderName, isDirectChild } = moveToast;
        setMoveToast(null);
        await navigateToFolderId(
            targetFolderId,
            isDirectChild ? targetFolderName : undefined
        );
    }

    async function handleDropMove(
        e: DragEvent,
        targetFolderId: number | null,
        targetFolderName: string,
        isDirectChildFolder: boolean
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
        setInfoMessage(null);

        try {
            if (payload.kind === "file") {
                await fileApi.update(payload.id, { folder_id: targetFolderId });
            } else {
                await folderApi.update(payload.id, { parent_id: targetFolderId });
            }
            setMoveToast({
                message: `Moved "${payload.name}" to "${targetFolderName}"`,
                targetFolderId,
                targetFolderName,
                isDirectChild: isDirectChildFolder,
                sourceFolderId: currentFolderId,
                fileIds: payload.kind === "file" ? [payload.id] : [],
                folderIds: payload.kind === "folder" ? [payload.id] : [],
            });
            clearSelection();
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
            let nextToast: MoveToastState | null = null;

            const resolveTargetName = (targetId: number | null) =>
                moveFolderOptions.find((opt) => opt.id === targetId)?.name ??
                "My Drive";

            if (modal.type === "new-folder") {
                const name = modalInput.trim();
                if (!name) {
                    setModalError("Folder name is required.");
                    setModalSubmitting(false);
                    return;
                }
                await folderApi.create({ parent_id: currentFolderId, name });
            } else if (modal.type === "rename-folder") {
                const name = modalInput.trim();
                if (!name) {
                    setModalError("Folder name is required.");
                    setModalSubmitting(false);
                    return;
                }
                await folderApi.update(modal.folder.id, { name });
            } else if (modal.type === "move-folder") {
                const parentId =
                    modalTargetFolderId === "" ? null : Number(modalTargetFolderId);
                await folderApi.update(modal.folder.id, { parent_id: parentId });
                const targetName = resolveTargetName(parentId);
                nextToast = {
                    message: `Moved "${modal.folder.name}" to "${targetName}"`,
                    targetFolderId: parentId,
                    targetFolderName: targetName,
                    isDirectChild: false,
                    sourceFolderId: currentFolderId,
                    fileIds: [],
                    folderIds: [modal.folder.id],
                };
            } else if (modal.type === "delete-folder") {
                await folderApi.remove(modal.folder.id);
            } else if (modal.type === "rename-file") {
                const base = modalInput.trim();
                if (!base) {
                    setModalError("Filename is required.");
                    setModalSubmitting(false);
                    return;
                }
                const { ext } = splitFilename(modal.file.filename);
                await fileApi.update(modal.file.id, { filename: `${base}${ext}` });
            } else if (modal.type === "move-file") {
                const folderId =
                    modalTargetFolderId === "" ? null : Number(modalTargetFolderId);
                await fileApi.update(modal.file.id, { folder_id: folderId });
                const targetName = resolveTargetName(folderId);
                nextToast = {
                    message: `Moved "${modal.file.filename}" to "${targetName}"`,
                    targetFolderId: folderId,
                    targetFolderName: targetName,
                    isDirectChild: false,
                    sourceFolderId: currentFolderId,
                    fileIds: [modal.file.id],
                    folderIds: [],
                };
            } else if (modal.type === "delete-file") {
                await fileApi.remove(modal.file.id);
            } else if (modal.type === "batch-move") {
                const targetId =
                    modalTargetFolderId === "" ? null : Number(modalTargetFolderId);
                for (const fileId of modal.fileIds) {
                    await fileApi.update(fileId, { folder_id: targetId });
                }
                for (const folderId of modal.folderIds) {
                    await folderApi.update(folderId, { parent_id: targetId });
                }
                const targetName = resolveTargetName(targetId);
                const count = modal.fileIds.length + modal.folderIds.length;
                nextToast = {
                    message: `Moved ${count} ${count === 1 ? "item" : "items"} to "${targetName}"`,
                    targetFolderId: targetId,
                    targetFolderName: targetName,
                    isDirectChild: false,
                    sourceFolderId: currentFolderId,
                    fileIds: modal.fileIds,
                    folderIds: modal.folderIds,
                };
            } else if (modal.type === "batch-delete") {
                for (const fileId of modal.fileIds) {
                    await fileApi.remove(fileId);
                }
                for (const folderId of modal.folderIds) {
                    await folderApi.remove(folderId);
                }
            }

            setModal(null);
            clearSelection();
            if (nextToast) {
                setMoveToast(nextToast);
            }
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
                onDoubleClick={(e) => e.stopPropagation()}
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
                onDoubleClick={(e) => e.stopPropagation()}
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
                            onClick={() => {
                                setOpenMenuKey(null);
                                setShareFiles([file]);
                            }}
                        >
                            Share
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
                                        handleDropMove(e, crumb.id, crumb.name, false);
                                    }}
                                >
                                    {crumb.name}
                                </button>
                            </span>
                        );
                    })}
                </nav>

                <div className="drive-action-row">
                    {totalSelected > 0 ? (
                        <div
                            className="drive-selection-bar"
                            role="toolbar"
                            aria-label="Selected items actions"
                        >
                            <div className="drive-selection-left">
                                <button
                                    type="button"
                                    className="drive-icon-btn"
                                    onClick={clearSelection}
                                    title="Clear selection"
                                    aria-label="Clear selection"
                                >
                                    ✕
                                </button>
                                <span className="drive-selection-count">
                                    {totalSelected} selected
                                </span>
                            </div>

                            <div className="drive-selection-actions">
                                <button
                                    type="button"
                                    className="drive-icon-btn"
                                    onClick={handleBatchShare}
                                    disabled={selectedFileIds.size === 0}
                                    title="Share"
                                    aria-label="Share selected files"
                                >
                                    <CiShare2 />
                                </button>
                                <button
                                    type="button"
                                    className="drive-icon-btn"
                                    onClick={handleBatchDownload}
                                    disabled={selectedFileIds.size === 0}
                                    title="Download"
                                    aria-label="Download selected files"
                                >
                                    <CiSaveDown2 />
                                </button>
                                <button
                                    type="button"
                                    className="drive-icon-btn"
                                    onClick={() =>
                                        openModal({
                                            type: "batch-move",
                                            fileIds: Array.from(selectedFileIds),
                                            folderIds: Array.from(selectedFolderIds),
                                        })
                                    }
                                    title="Move"
                                    aria-label="Move selected"
                                >
                                    <CiFolderOn />
                                </button>
                                <button
                                    type="button"
                                    className="drive-icon-btn is-danger"
                                    onClick={() =>
                                        openModal({
                                            type: "batch-delete",
                                            fileIds: Array.from(selectedFileIds),
                                            folderIds: Array.from(selectedFolderIds),
                                        })
                                    }
                                    title="Delete"
                                    aria-label="Delete selected"
                                >
                                    <CiTrash />
                                </button>
                            </div>
                        </div>
                    ) : (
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
                    )}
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

            {infoMessage && (
                <div className="dash-alert is-info" role="status">
                    <span>{infoMessage}</span>
                    <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => setInfoMessage(null)}
                    >
                        Dismiss
                    </button>
                </div>
            )}

            {loading ? (
                <div className="drive-empty">
                    <p className="drive-empty-title">Loading your files...</p>
                </div>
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
            ) : (
                <>
                    {filteredFolders.length > 0 && (
                        <div>
                            <p className="drive-section-label">Folders</p>
                            <div className="drive-grid">
                                {filteredFolders.map((folder) => {
                                    const folderDropKey = `folder-drop-${folder.id}`;
                                    const isBeingDragged =
                                        dragItem?.kind === "folder" &&
                                        dragItem.id === folder.id;
                                    const isDroppable = canDropOnto(folder.id);
                                    const isSelected = selectedFolderIds.has(folder.id);
                                    return (
                                        <div
                                            key={folder.id}
                                            className={`drive-card drive-card-folder drive-card-clickable ${
                                                isBeingDragged ? "is-dragging" : ""
                                            } ${
                                                dropTargetKey === folderDropKey
                                                    ? "is-drop-target"
                                                    : ""
                                            } ${isSelected ? "is-selected" : ""}`}
                                            aria-selected={isSelected}
                                            onClick={() => toggleFolderSelection(folder.id)}
                                            onDoubleClick={() => openFolder(folder)}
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
                                                handleDropMove(
                                                    e,
                                                    folder.id,
                                                    folder.name,
                                                    true
                                                );
                                            }}
                                        >
                                            <div className="drive-folder-trigger">
                                                <CiFolderOn
                                                    className="drive-folder-icon"
                                                    aria-hidden="true"
                                                />
                                                <span className="drive-item-name">
                                                    {folder.name}
                                                </span>
                                            </div>
                                            <div
                                                className="card-controls"
                                                onClick={(e) => e.stopPropagation()}
                                                onDoubleClick={(e) => e.stopPropagation()}
                                            >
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
                                    const isSelected = selectedFileIds.has(file.id);
                                    return (
                                        <article
                                            key={file.id}
                                            className={`drive-card drive-card-clickable ${
                                                isBeingDragged ? "is-dragging" : ""
                                            } ${isHighlighted ? "is-highlighted" : ""} ${
                                                isSelected ? "is-selected" : ""
                                            }`}
                                            aria-selected={isSelected}
                                            onClick={() => toggleFileSelection(file.id)}
                                            onDoubleClick={() => setPreviewFile(file)}
                                        >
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
                                                <div
                                                    className="card-controls"
                                                    onClick={(e) => e.stopPropagation()}
                                                    onDoubleClick={(e) => e.stopPropagation()}
                                                >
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

            {shareFiles && shareFiles.length > 0 && (
                <ShareFileModal
                    files={shareFiles}
                    onClose={() => setShareFiles(null)}
                    onUnauthorized={() => {
                        setShareFiles(null);
                        onUnauthorized();
                    }}
                />
            )}

            {moveToast &&
                createPortal(
                    <div className="drive-toast" role="status" aria-live="polite">
                        <span className="drive-toast-text">
                            {moveToast.message}
                        </span>
                        <div className="drive-toast-actions">
                            <button
                                type="button"
                                className="drive-toast-btn"
                                onClick={handleOpenMovedFolder}
                                disabled={undoingMove}
                            >
                                Open folder
                            </button>
                            <button
                                type="button"
                                className="drive-toast-btn"
                                onClick={handleUndoMove}
                                disabled={undoingMove}
                            >
                                {undoingMove ? "Undoing..." : "Undo"}
                            </button>
                            <button
                                type="button"
                                className="drive-toast-close"
                                onClick={() => setMoveToast(null)}
                                aria-label="Dismiss notification"
                            >
                                ✕
                            </button>
                        </div>
                    </div>,
                    document.body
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

                        {(modal.type === "move-folder" ||
                            modal.type === "move-file" ||
                            modal.type === "batch-move") && (
                            <>
                                <h2 className="dash-modal-title">
                                    {modal.type === "move-folder"
                                        ? `Move "${modal.folder.name}"`
                                        : modal.type === "move-file"
                                          ? `Move "${modal.file.filename}"`
                                          : `Move ${modal.fileIds.length + modal.folderIds.length} items`}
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

                        {modal.type === "batch-delete" && (
                            <>
                                <h2 className="dash-modal-title">
                                    Delete {modal.fileIds.length + modal.folderIds.length} items?
                                </h2>
                                <p className="dash-modal-desc">
                                    Selected files and folders (including any nested contents) will
                                    be permanently deleted and your storage quota will be reclaimed.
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
                                    modal.type === "delete-file" ||
                                    modal.type === "batch-delete"
                                        ? "btn-danger"
                                        : "btn-primary"
                                }`}
                                disabled={modalSubmitting}
                            >
                                {modalSubmitting
                                    ? "Working..."
                                    : modal.type === "delete-folder" ||
                                        modal.type === "delete-file" ||
                                        modal.type === "batch-delete"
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
