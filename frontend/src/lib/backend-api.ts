export function getBackendBaseUrls(): string[] {
  const candidates = [
    process.env.INTERNAL_API_URL,
    process.env.NEXT_PUBLIC_API_URL,
    "http://127.0.0.1:7001",
    "http://localhost:7001",
    "http://backend:7001",
  ].filter((u): u is string => Boolean(u && u.trim()));

  return Array.from(new Set(candidates.map((u) => u.replace(/\/+$/, ""))));
}

export async function fetchFromBackend(
  path: string,
  init?: RequestInit & { timeoutMs?: number }
): Promise<Response> {
  const { timeoutMs = 8000, ...fetchInit } = init || {};
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  let lastError: unknown;

  for (const baseUrl of getBackendBaseUrls()) {
    try {
      const response = await fetch(`${baseUrl}${normalizedPath}`, {
        ...fetchInit,
        cache: "no-store",
        signal: AbortSignal.timeout(timeoutMs),
      });
      return response;
    } catch (error) {
      lastError = error;
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("Unable to reach backend service");
}
