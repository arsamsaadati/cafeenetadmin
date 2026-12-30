let currentCsrfToken = '';
let onUnauthorizedCallback: (() => void) | null = null;

export function setCsrfToken(token: string) {
  currentCsrfToken = token;
}

export function setUnauthorizedHandler(cb: () => void) {
  onUnauthorizedCallback = cb;
}

export async function apiFetch<T = unknown>(
  route: string,
  options: {
    method?: string;
    body?: unknown;
    query?: Record<string, string | number | undefined>;
    suppressUnauthorized?: boolean;
  } = {}
): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  const params = new URLSearchParams();
  params.set('route', route);
  if (options.query) {
    for (const [k, v] of Object.entries(options.query)) {
      if (v !== undefined && v !== '') params.set(k, String(v));
    }
  }

  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (currentCsrfToken && method !== 'GET') {
    headers['X-CSRF-Token'] = currentCsrfToken;
  }

  const res = await fetch(`/api.php?${params.toString()}`, {
    method,
    headers,
    credentials: 'same-origin',
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  let data: { ok?: boolean; error?: string } | null = null;
  try {
    data = (await res.json()) as { ok?: boolean; error?: string };
  } catch {
    data = null;
  }

  if (res.status === 401 && !options.suppressUnauthorized && route !== 'admin/login') {
    onUnauthorizedCallback?.();
    throw new Error('نشست کاربری منقضی شده است. لطفاً دوباره وارد شوید.');
  }

  if (!res.ok) {
    throw new Error(data?.error || 'خطا در برقراری ارتباط با سرور');
  }

  return data as T;
}

const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

export function toFa(value: number | string | null | undefined): string {
  return String(value ?? '').replace(/\d/g, (d) => FA_DIGITS[Number(d)]);
}

export function formatToman(value: number | string | null | undefined): string {
  const n = Math.round(Number(value) || 0);
  const abs = Math.abs(n).toLocaleString('en-US');
  const sign = n < 0 ? '-' : '';
  return `${sign}${toFa(abs)} تومان`;
}

export function formatCompactToman(value: number): string {
  if (value >= 1_000_000) {
    return `${toFa((value / 1_000_000).toFixed(1).replace('.0', ''))} م`;
  }
  if (value >= 1_000) {
    return `${toFa(Math.round(value / 1_000))} ه`;
  }
  return toFa(value);
}

export function formatDurationMinutes(minutes: number | null | undefined): string {
  const m = Math.max(0, Math.round(Number(minutes) || 0));
  if (m < 60) return `${toFa(m)} دقیقه`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  if (rem === 0) return `${toFa(h)} ساعت`;
  return `${toFa(h)} ساعت و ${toFa(rem)} دقیقه`;
}

export function formatElapsedTimer(startedAtMs: number, nowMs: number): string {
  const diffSec = Math.max(0, Math.floor((nowMs - startedAtMs) / 1000));
  const h = Math.floor(diffSec / 3600);
  const m = Math.floor((diffSec % 3600) / 60);
  const s = diffSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (h > 0) return toFa(`${pad(h)}:${pad(m)}:${pad(s)}`);
  return toFa(`${pad(m)}:${pad(s)}`);
}

export function formatDateFa(sqlDate: string | null | undefined): string {
  if (!sqlDate) return '—';
  const iso = sqlDate.includes('T') ? sqlDate : `${sqlDate.replace(' ', 'T')}Z`;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return sqlDate;
  return d.toLocaleDateString('fa-IR', {
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  });
}

export function formatDateTimeFa(sqlDate: string | null | undefined): string {
  if (!sqlDate) return '—';
  const iso = sqlDate.includes('T') ? sqlDate : `${sqlDate.replace(' ', 'T')}Z`;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return sqlDate;
  return d.toLocaleDateString('fa-IR', {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
