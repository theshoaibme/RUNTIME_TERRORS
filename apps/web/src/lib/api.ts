const API_BASE = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:4001';

export function formatUtcPlus6(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleString('en-GB', {
      timeZone: 'Asia/Dhaka',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }) + ' +06:00';
  } catch {
    return iso;
  }
}

export async function apiFetch<T>(
  path: string,
  options?: RequestInit & { lang?: 'en' | 'bn' }
): Promise<T> {
  const sep = path.includes('?') ? '&' : '?';
  const langParam = options?.lang ? `${sep}lang=${options.lang}` : '';
  const res = await fetch(`${API_BASE}${path}${langParam}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers ?? {}),
    },
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.message ?? `HTTP ${res.status}`);
  }
  return data as T;
}
