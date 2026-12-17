import { ApiError } from "@/services/api";
import type { FolderTreeNode } from "@/types/api";

export const ALLOWED_EXTENSIONS = [".pdf", ".jpg", ".png", ".md", ".txt"] as const;
export const MAX_UPLOAD_BYTES = 64 * 1024 * 1024; // 64 MiB
export const BYTES_PER_GB = 1024 ** 3;

export function gbToBytes(gb: number): number {
    if (!Number.isFinite(gb) || gb < 0) return -1;
    return Math.round(gb * BYTES_PER_GB);
}

export function bytesToGbString(bytes: number): string {
    if (bytes < 0) return "";
    const gb = bytes / BYTES_PER_GB;
    return Number.isInteger(gb) ? String(gb) : gb.toFixed(2);
}

export function formatBytes(bytes: number): string {
    if (bytes < 0) return "Unlimited";
    if (bytes === 0) return "0 B";
    const units = ["B", "KB", "MB", "GB", "TB"];
    const exponent = Math.min(
        Math.floor(Math.log(bytes) / Math.log(1024)),
        units.length - 1
    );
    const value = bytes / 1024 ** exponent;
    const decimals = exponent === 0 ? 0 : value >= 100 ? 0 : 1;
    return `${value.toFixed(decimals)} ${units[exponent]}`;
}

export function getQuotaPercent(usedBytes: number, quotaBytes: number): number {
    if (quotaBytes <= 0) return 0;
    return Math.min(100, Math.max(0, Math.round((usedBytes / quotaBytes) * 100)));
}

export function getFileExtension(filename: string): string {
    const dotIndex = filename.lastIndexOf(".");
    if (dotIndex <= 0 || dotIndex === filename.length - 1) return "";
    return filename.slice(dotIndex).toLowerCase();
}

export function splitFilename(filename: string): { base: string; ext: string } {
    const dotIndex = filename.lastIndexOf(".");
    if (dotIndex <= 0 || dotIndex === filename.length - 1) {
        return { base: filename, ext: "" };
    }
    return {
        base: filename.slice(0, dotIndex),
        ext: filename.slice(dotIndex),
    };
}

export function validateUploadFile(file: { name: string; size: number }): string | null {
    if (!file.name || file.name.includes("..") || file.name.includes("/") || file.name.includes("\\")) {
        return "Invalid filename. Path traversal characters are not allowed.";
    }

    const ext = getFileExtension(file.name);
    if (!ALLOWED_EXTENSIONS.includes(ext as (typeof ALLOWED_EXTENSIONS)[number])) {
        return `Unsupported file type (${ext || "none"}). Allowed: ${ALLOWED_EXTENSIONS.join(", ")}.`;
    }

    if (file.size > MAX_UPLOAD_BYTES) {
        return `File exceeds the 64 MiB upload limit (${formatBytes(file.size)}).`;
    }

    return null;
}

export interface FlatFolderOption {
    id: number | null;
    name: string;
    path: string;
    depth: number;
}

export function flattenFolderTree(
    folders: FolderTreeNode[],
    excludeFolderId?: number
): FlatFolderOption[] {
    const result: FlatFolderOption[] = [
        { id: null, name: "My Drive (Root)", path: "My Drive", depth: 0 },
    ];

    function walk(nodes: FolderTreeNode[], parentPath: string, depth: number) {
        for (const node of nodes) {
            if (excludeFolderId !== undefined && node.id === excludeFolderId) {
                continue;
            }
            const currentPath = `${parentPath} / ${node.name}`;
            result.push({
                id: node.id,
                name: node.name,
                path: currentPath,
                depth,
            });
            if (node.folders.length > 0) {
                walk(node.folders, currentPath, depth + 1);
            }
        }
    }

    walk(folders, "My Drive", 1);
    return result;
}

export interface FolderCrumb {
    id: number | null;
    name: string;
}

export function findFolderBreadcrumbPath(
    folders: FolderTreeNode[],
    targetFolderId: number | null
): FolderCrumb[] {
    const root: FolderCrumb = { id: null, name: "My Drive" };
    if (targetFolderId === null) return [root];

    function search(
        nodes: FolderTreeNode[],
        trail: FolderCrumb[]
    ): FolderCrumb[] | null {
        for (const node of nodes) {
            const nextTrail = [...trail, { id: node.id, name: node.name }];
            if (node.id === targetFolderId) {
                return nextTrail;
            }
            const found = search(node.folders, nextTrail);
            if (found) return found;
        }
        return null;
    }

    return search(folders, [root]) ?? [root];
}

export function getApiErrorMessage(err: unknown, fallback: string): string {
    if (err instanceof ApiError) {
        switch (err.status) {
            case 0:
                return "Unable to reach the server. Please check that the API gateway (:8080) is running.";
            case 400:
                return err.message || "Invalid request. Please check your input.";
            case 401:
                return "Your session has expired. Please sign in again.";
            case 403:
                return err.message || "You do not have permission to perform this action.";
            case 404:
                return err.message || "The requested item could not be found.";
            case 409:
                return err.message || "An item with the same name already exists here.";
            case 413:
                return "File is too large (exceeds the 64 MiB HTTP payload limit).";
            case 415:
                return "Unsupported file type or file signature (Magic Bytes) check failed. Allowed: .pdf, .jpg, .png, .md, .txt.";
            case 507:
                return "Storage quota exceeded. Delete unused files or contact an admin to increase your quota.";
            case 502:
                return "Backend server (:9090) is currently unavailable.";
            case 500:
                return "Server internal error. Please try again later.";
            default:
                return err.message || fallback;
        }
    }
    if (err instanceof Error && err.message) {
        return err.message;
    }
    return fallback;
}
