import type {
    AdminStats,
    AdminUsersData,
    ApiResponse,
    AuthCredentials,
    AuthUser,
    CreateFolderData,
    CreateFolderPayload,
    FileTreeData,
    FolderContents,
    LoginData,
    RegisterData,
    UpdateFilePayload,
    UpdateFolderPayload,
    UploadFileData,
} from "@/types/api";

const API_BASE = (
    import.meta.env?.VITE_API_BASE_URL || "http://localhost:8080"
).replace(/\/+$/, "");

const TOKEN_KEY = "token";

/* ==========================================================================
   Token Storage Helpers
   ========================================================================== */

export function getToken(): string | null {
    return localStorage.getItem(TOKEN_KEY) ?? sessionStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string, remember = true): void {
    clearToken();
    if (remember) {
        localStorage.setItem(TOKEN_KEY, token);
    } else {
        sessionStorage.setItem(TOKEN_KEY, token);
    }
}

export function clearToken(): void {
    localStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(TOKEN_KEY);
}

/* ==========================================================================
   Error & Core Request Helper
   ========================================================================== */

export class ApiError extends Error {
    readonly status: number;
    readonly code: number;

    constructor(message: string, status: number, code = -1) {
        super(message);
        this.name = "ApiError";
        this.status = status;
        this.code = code;
    }
}

interface RequestOptions {
    method?: "GET" | "POST" | "PATCH" | "DELETE";
    body?: unknown;
    auth?: boolean;
    signal?: AbortSignal;
}

async function parseJsonSafe<T>(res: Response): Promise<ApiResponse<T> | null> {
    try {
        return (await res.json()) as ApiResponse<T>;
    } catch {
        return null;
    }
}

async function request<T>(
    path: string,
    { method = "GET", body, auth = true, signal }: RequestOptions = {}
): Promise<T> {
    const headers: Record<string, string> = {};

    if (auth) {
        const token = getToken();
        if (token) {
            headers.Authorization = `Bearer ${token}`;
        }
    }

    let requestBody: BodyInit | undefined;
    if (body instanceof FormData) {
        requestBody = body;
    } else if (body !== undefined) {
        headers["Content-Type"] = "application/json";
        requestBody = JSON.stringify(body);
    }

    let res: Response;
    try {
        res = await fetch(`${API_BASE}${path}`, {
            method,
            headers,
            body: requestBody,
            signal,
        });
    } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
            throw err;
        }
        throw new ApiError(
            "Unable to reach the server. Please check that the API gateway is running.",
            0,
            -1
        );
    }

    const json = await parseJsonSafe<T>(res);

    if (!res.ok || !json || json.code !== 0) {
        if (res.status === 401 && auth) {
            clearToken();
        }
        throw new ApiError(
            json?.message || `Request failed with status ${res.status}`,
            res.status,
            json?.code ?? -1
        );
    }

    return json.data;
}

/* ==========================================================================
   3.1 Auth API
   ========================================================================== */

export const authApi = {
    register(credentials: AuthCredentials) {
        return request<RegisterData>("/api/auth/register", {
            method: "POST",
            body: credentials,
            auth: false,
        });
    },

    async login(credentials: AuthCredentials, remember = true) {
        const data = await request<LoginData>("/api/auth/login", {
            method: "POST",
            body: credentials,
            auth: false,
        });
        setToken(data.session_token, remember);
        return data;
    },

    async logout() {
        try {
            await request<null>("/api/auth/logout", { method: "POST" });
        } finally {
            clearToken();
        }
    },

    me(signal?: AbortSignal) {
        return request<AuthUser>("/api/auth/me", { signal });
    },
};

/* ==========================================================================
   3.2 Folders & Tree API
   ========================================================================== */

export const folderApi = {
    list(parentId?: number | null, signal?: AbortSignal) {
        const qs =
            parentId !== undefined && parentId !== null
                ? `?parent_id=${encodeURIComponent(parentId)}`
                : "";
        return request<FolderContents>(`/api/folders${qs}`, { signal });
    },

    tree(signal?: AbortSignal) {
        return request<FileTreeData>("/api/files/tree", { signal });
    },

    create(payload: CreateFolderPayload) {
        return request<CreateFolderData>("/api/folders", {
            method: "POST",
            body: payload,
        });
    },

    update(folderId: number, payload: UpdateFolderPayload) {
        return request<null>(`/api/folders/${folderId}`, {
            method: "PATCH",
            body: payload,
        });
    },

    remove(folderId: number) {
        return request<null>(`/api/folders/${folderId}`, {
            method: "DELETE",
        });
    },
};

/* ==========================================================================
   3.3 Files API
   ========================================================================== */

export const fileApi = {
    upload(
        file: File,
        folderId?: number | null,
        onProgress?: (percent: number) => void
    ): Promise<UploadFileData> {
        const form = new FormData();
        if (folderId !== undefined && folderId !== null) {
            form.append("folder_id", String(folderId));
        }
        form.append("file", file);

        if (!onProgress) {
            return request<UploadFileData>("/api/files/upload", {
                method: "POST",
                body: form,
            });
        }

        return new Promise<UploadFileData>((resolve, reject) => {
            const xhr = new XMLHttpRequest();
            xhr.open("POST", `${API_BASE}/api/files/upload`);

            const token = getToken();
            if (token) {
                xhr.setRequestHeader("Authorization", `Bearer ${token}`);
            }

            xhr.upload.onprogress = (event) => {
                if (event.lengthComputable && event.total > 0) {
                    onProgress(Math.round((event.loaded / event.total) * 100));
                }
            };

            xhr.onerror = () => {
                reject(
                    new ApiError(
                        "Unable to reach the server. Please check that the API gateway is running.",
                        0,
                        -1
                    )
                );
            };

            xhr.onload = () => {
                let json: ApiResponse<UploadFileData> | null = null;
                try {
                    json = JSON.parse(xhr.responseText) as ApiResponse<UploadFileData>;
                } catch {
                    json = null;
                }

                if (xhr.status < 200 || xhr.status >= 300 || !json || json.code !== 0) {
                    if (xhr.status === 401) {
                        clearToken();
                    }
                    reject(
                        new ApiError(
                            json?.message || `Upload failed with status ${xhr.status}`,
                            xhr.status,
                            json?.code ?? -1
                        )
                    );
                    return;
                }

                resolve(json.data);
            };

            xhr.send(form);
        });
    },

    async fetchBlob(
        fileId: number,
        signal?: AbortSignal
    ): Promise<{ blob: Blob; contentType: string }> {
        const headers: Record<string, string> = {};
        const token = getToken();
        if (token) {
            headers.Authorization = `Bearer ${token}`;
        }

        let res: Response;
        try {
            res = await fetch(`${API_BASE}/api/files/${fileId}/download`, {
                headers,
                signal,
            });
        } catch (err) {
            if (err instanceof DOMException && err.name === "AbortError") {
                throw err;
            }
            throw new ApiError(
                "Unable to reach the server. Please check that the API gateway is running.",
                0,
                -1
            );
        }

        if (!res.ok) {
            const json = await parseJsonSafe<null>(res);
            if (res.status === 401) {
                clearToken();
            }
            throw new ApiError(
                json?.message || `Download failed with status ${res.status}`,
                res.status,
                json?.code ?? -1
            );
        }

        const blob = await res.blob();
        const contentType = res.headers.get("Content-Type") || blob.type || "";
        return { blob, contentType };
    },

    async download(fileId: number, filename: string): Promise<void> {
        const { blob } = await this.fetchBlob(fileId);
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = filename;
        a.click();
        URL.revokeObjectURL(url);
    },

    update(fileId: number, payload: UpdateFilePayload) {
        return request<null>(`/api/files/${fileId}`, {
            method: "PATCH",
            body: payload,
        });
    },

    remove(fileId: number) {
        return request<null>(`/api/files/${fileId}`, {
            method: "DELETE",
        });
    },
};

/* ==========================================================================
   3.4 Admin API
   ========================================================================== */

export const adminApi = {
    stats(signal?: AbortSignal) {
        return request<AdminStats>("/api/admin/stats", { signal });
    },

    users(signal?: AbortSignal) {
        return request<AdminUsersData>("/api/admin/users", { signal });
    },

    updateUserQuota(userId: number, quotaBytes: number) {
        return request<null>(`/api/admin/users/${userId}/quota`, {
            method: "PATCH",
            body: { quota_bytes: quotaBytes },
        });
    },

    deleteUser(userId: number) {
        return request<null>(`/api/admin/users/${userId}`, {
            method: "DELETE",
        });
    },
};
