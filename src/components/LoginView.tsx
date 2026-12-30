import { Eye, EyeOff, Moon, Sun, ArrowLeft } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { apiFetch, setCsrfToken } from '../lib/api';
import { ArsamBrandMark } from '../lib/icons';
import type { AuthSession } from '../types';

export function LoginView({
  onSuccess,
  dark,
  onToggleTheme,
}: {
  onSuccess: (session: AuthSession) => void;
  dark: boolean;
  onToggleTheme: () => void;
}) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const data = await apiFetch<AuthSession & { ok: boolean }>('admin/login', {
        method: 'POST',
        body: { username: username.trim(), password },
        suppressUnauthorized: true,
      });
      setCsrfToken(data.csrfToken || '');
      onSuccess({
        id: data.id,
        username: data.username,
        displayName: data.displayName,
        role: data.role,
        presenceStatus: data.presenceStatus,
        csrfToken: data.csrfToken,
        defaultWarn: data.defaultWarn,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ورود ناموفق بود.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="min-h-screen flex flex-col justify-between px-4 py-6"
      style={{
        background: dark
          ? 'linear-gradient(160deg, #081226 0%, #0B1A35 55%, #060E1D 100%)'
          : 'linear-gradient(160deg, #EAF1FD 0%, #F1F5FE 55%, #F6F9FF 100%)',
      }}
    >
      <div className="max-w-5xl w-full mx-auto flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <ArsamBrandMark size={34} />
          <span className="text-base font-bold whitespace-nowrap" style={{ color: 'var(--text)' }}>
            کافی نت آرسام
          </span>
        </div>
        <button
          type="button"
          onClick={onToggleTheme}
          className="btn-secondary !p-2.5"
          aria-label={dark ? 'حالت روشن' : 'حالت تاریک'}
        >
          {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
      </div>

      <main className="max-w-[440px] w-full mx-auto my-8">
        <div className="surface-card p-7 sm:p-8" style={{ boxShadow: 'var(--shadow-md)' }}>
          <div className="mb-7">
            <h1 className="text-2xl font-bold tracking-tight" style={{ color: 'var(--text)', textWrap: 'balance' }}>
              ورود به مرکز مدیریت
            </h1>
            <p className="text-sm mt-2 leading-6" style={{ color: 'var(--text-secondary)' }}>
              مدیر کل و اپراتورها با نام کاربری و رمز عبور اختصاصی خود وارد داشبورد می‌شوند.
            </p>
          </div>

          {error && (
            <div
              className="mb-5 px-3.5 py-2.5 rounded-lg text-xs leading-6"
              style={{
                backgroundColor: 'rgba(255, 77, 109, 0.09)',
                border: '1px solid rgba(255, 77, 109, 0.3)',
                color: dark ? '#FF8DA1' : '#C81E3E',
              }}
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="login-username"
                className="block text-xs font-semibold mb-1.5"
                style={{ color: 'var(--text-secondary)' }}
              >
                نام کاربری
              </label>
              <input
                id="login-username"
                type="text"
                className="input-field font-mono-num text-left"
                dir="ltr"
                autoComplete="username"
                placeholder="admin"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
              />
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-xs font-semibold mb-1.5"
                style={{ color: 'var(--text-secondary)' }}
              >
                رمز عبور
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPass ? 'text' : 'password'}
                  className="input-field font-mono-num text-left pl-10"
                  dir="ltr"
                  autoComplete="current-password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 p-1 rounded hover:bg-[var(--hover)]"
                  style={{ color: 'var(--text-muted)' }}
                  aria-label={showPass ? 'مخفی کردن رمز' : 'نمایش رمز'}
                >
                  {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="btn-primary w-full !py-2.5 !mt-6"
            >
              <span>{submitting ? 'در حال بررسی...' : 'ورود به داشبورد'}</span>
              {!submitting && <ArrowLeft className="w-4 h-4" />}
            </button>
          </form>

          <div
            className="mt-6 pt-5 text-xs leading-6"
            style={{ borderTop: '1px solid var(--border)', color: 'var(--text-muted)' }}
          >
            دسترسی‌ها بر اساس نقش کاربری (مدیر کل یا اپراتور) به صورت خودکار اعمال می‌شود.
          </div>
        </div>
      </main>

      <footer className="max-w-5xl w-full mx-auto text-xs text-center" style={{ color: 'var(--text-muted)' }}>
        سامانه عملیات و مدیریت سفارش‌های کافی نت آرسام
      </footer>
    </div>
  );
}
