export type UserRole = "admin" | "member";

export interface ApiResponse<T> {
    code: number;
    message: string;
    data: T;
}

/* ==========================================================================
   3.1 Auth
   ========================================================================== */

export interface AuthCredentials {
    username: string;
    password: string;
}

export interface RegisterData {
    user_id: number;
}

export interface AuthUser {
    id: number;
    username: string;
    role: UserRole;
    used_bytes: number;
    quota_bytes: number;
}

export interface LoginData {
    session_token: string;
    user: AuthUser;
}

/* ==========================================================================
   3.2 Folders & Tree
   ========================================================================== */

export interface FolderItem {
    id: number;
    name: string;
}

export interface FileItem {
    id: number;
    filename: string;
    size: number;
}

export interface FolderContents {
    folders: FolderItem[];
    files: FileItem[];
}

export interface FolderTreeNode {
    id: number;
    name: string;
    files: FileItem[];
    folders: FolderTreeNode[];
}

export interface FileTreeData {
    files: FileItem[];
    folders: FolderTreeNode[];
}

export interface CreateFolderPayload {
    parent_id?: number | null;
    name: string;
}

export interface CreateFolderData {
    id: number;
}

export interface UpdateFolderPayload {
    name?: string;
    parent_id?: number | null;
}

/* ==========================================================================
   3.3 Files
   ========================================================================== */

export interface UploadFileData {
    id: number;
    filename: string;
    size: number;
    mime_type: string;
}

export interface UpdateFilePayload {
    filename?: string;
    folder_id?: number | null;
}

/* ==========================================================================
   3.4 Admin
   ========================================================================== */

export interface AdminStats {
    total_used_bytes: number;
    total_files: number;
    online_users: number;
    active_connections: number;
    total_requests: number;
    total_bytes_transferred: number;
}

export interface AdminUser {
    id: number;
    username: string;
    role: UserRole;
    created_at: string;
    used_bytes: number;
    quota_bytes: number;
    usage_percent: number | null;
}

export interface AdminUsersData {
    users: AdminUser[];
}

export interface UpdateQuotaPayload {
    quota_bytes: number;
}

/* ==========================================================================
   3.5 File Sharing ACL
   ========================================================================== */

export type FileVisibility = "private" | "shared" | "public_members";

export interface FilePermissionEntry {
    user_id: number;
    username: string;
    permission: string;
    created_at?: string;
}

export interface FilePermissionsData {
    visibility?: FileVisibility;
    permissions: FilePermissionEntry[];
}

export interface GrantPermissionPayload {
    username: string;
    permission?: "viewer";
}

export interface UpdateVisibilityPayload {
    visibility: FileVisibility;
}

export interface SharedFileItem {
    id: number;
    filename: string;
    size: number;
    owner_username: string;
    visibility?: FileVisibility;
    shared_at?: string;
}

/* ==========================================================================
   3.6 Admin Audit Logs
   ========================================================================== */

export interface AuditLogEntry {
    id: number;
    user_id: number | null;
    username: string;
    action: string;
    target_type: string;
    target_id: number | null;
    detail: string;
    ip_addr: string;
    status: string;
    created_at: string;
}

export interface AuditLogsQuery {
    page?: number;
    limit?: number;
    action?: string;
    user_id?: number;
}

export interface AuditLogsData {
    logs: AuditLogEntry[];
    page: number;
    limit: number;
    total?: number;
}
