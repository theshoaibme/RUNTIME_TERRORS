const rawApiBase = (import.meta.env.VITE_API_BASE_URL || "").trim()
export const API_BASE_URL = !rawApiBase
  ? "/api"
  : rawApiBase.startsWith("http://") || rawApiBase.startsWith("https://") || rawApiBase.startsWith("/")
    ? rawApiBase.replace(/\/+$/, "")
    : `https://${rawApiBase.replace(/\/+$/, "")}`
export const USE_FIXTURES = import.meta.env.VITE_USE_FIXTURES === "true"

export class ApiError extends Error {
  status: number
  code: string

  constructor(status: number, code: string, message: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit & { timeoutMs?: number } = {}
): Promise<T> {
  const { timeoutMs = 8000, ...init } = options
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)

  try {
    const res = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        ...init.headers,
      },
    })

    if (!res.ok) {
      let code = "HTTP_ERROR"
      let message = res.statusText
      try {
        const body = (await res.json()) as { error?: string; message?: string }
        code = body.error ?? code
        message = body.message ?? message
      } catch {
        // non-JSON error body
      }
      throw new ApiError(res.status, code, message)
    }

    return (await res.json()) as T
  } finally {
    clearTimeout(timer)
  }
}
