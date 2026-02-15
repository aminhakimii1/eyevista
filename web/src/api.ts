const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "http://localhost:4000";

export type ApiError = {
  error: string;
};

export async function apiFetch<T>(
  path: string,
  opts?: {
    method?: string;
    body?: unknown;
    token?: string | null;
  }
): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    method: opts?.method ?? (opts?.body ? "POST" : "GET"),
    headers: {
      "content-type": "application/json",
      ...(opts?.token ? { authorization: `Bearer ${opts.token}` } : {}),
    },
    body: opts?.body ? JSON.stringify(opts.body) : undefined,
  });

  const text = await res.text();
  const json = text ? (JSON.parse(text) as unknown) : null;

  if (!res.ok) {
    const message = (json as ApiError | null)?.error ?? `Request failed (${res.status})`;
    throw new Error(message);
  }

  return json as T;
}
