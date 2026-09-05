const TOKEN_KEY = "monitoring_shop_token";

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}
export function setToken(token: string) {
  localStorage.setItem(TOKEN_KEY, token);
}
export function clearToken() {
  localStorage.removeItem(TOKEN_KEY);
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

// Wird vom AuthProvider gesetzt: bei 401 Token verwerfen und zum Login navigieren,
// ohne die ganze Seite neu zu laden.
let onUnauthorized: (() => void) | null = null;
export function setUnauthorizedHandler(handler: (() => void) | null) {
  onUnauthorized = handler;
}

function handleUnauthorized(): never {
  clearToken();
  onUnauthorized?.();
  throw new ApiError(401, "Nicht angemeldet.");
}

async function parseError(res: Response, fallback: string): Promise<never> {
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  throw new ApiError(res.status, data.error || fallback);
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`/api${path}`, { signal: AbortSignal.timeout(20_000), ...options, headers });
  // 401 beim Login selbst ist "Passwort falsch", keine abgelaufene Sitzung.
  if (res.status === 401 && !path.startsWith("/auth/login")) handleUnauthorized();
  if (!res.ok) await parseError(res, "Unbekannter Fehler.");
  return (await res.json().catch(() => ({}))) as T;
}

// Binärdaten (Provisionierungs-Bild) - kein JSON.
async function requestBlob(
  path: string
): Promise<{ blob: Blob; updatedAt: string | null; imageHash: string | null }> {
  const token = getToken();
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`/api${path}`, { headers });
  if (res.status === 401) handleUnauthorized();
  if (!res.ok) await parseError(res, "Bild konnte nicht geladen werden.");
  return {
    blob: await res.blob(),
    updatedAt: res.headers.get("X-Updated-At"),
    imageHash: res.headers.get("X-Image-Hash"),
  };
}

async function putBlob(path: string, file: Blob): Promise<void> {
  const token = getToken();
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (file.type) headers["Content-Type"] = file.type;
  const res = await fetch(`/api${path}`, { method: "PUT", headers, body: file });
  if (res.status === 401) handleUnauthorized();
  if (!res.ok) await parseError(res, "Unbekannter Fehler.");
}

export const api = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: "POST", body: body ? JSON.stringify(body) : undefined }),
  put: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: "PUT", body: body ? JSON.stringify(body) : undefined }),
  patch: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: "PATCH", body: body ? JSON.stringify(body) : undefined }),
  del: <T>(path: string) => request<T>(path, { method: "DELETE" }),
  getBlob: requestBlob,
  putBlob,
};

export function errorMessage(err: unknown, fallback = "Etwas ist schiefgelaufen."): string {
  return err instanceof Error && err.message ? err.message : fallback;
}
