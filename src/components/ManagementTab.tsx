import { useCallback, useEffect, useState } from 'react';
import { Bell, Search, Trash2 } from 'lucide-react';
import { apiFetch, formatDateFa } from '../lib/api';
import type { AppUserRecord, AuthSession, NotificationRecord } from '../types';

export function UsersTab({
  onToast,
}: {
  onToast: (msg: string, isError?: boolean) => void;
}) {
  const [users, setUsers] = useState<AppUserRecord[]>([]);
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ ok: boolean; users: AppUserRecord[] }>('admin/users', {
        query: { q: q.trim() || undefined },
      });
      setUsers(res.users || []);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'خطا در دریافت کاربران', true);
    } finally {
      setLoading(false);
    }
  }, [q, onToast]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-5">
      <div className="surface-card p-4">
        <div className="relative max-w-sm">
          <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-muted)' }} />
          <input
            className="input-field pr-9 !py-2 !text-xs"
            placeholder="جستجو با نام، موبایل یا کد ملی..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
      </div>

      <div className="surface-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>نام و نام خانوادگی</th>
                <th>موبایل</th>
                <th>کد ملی</th>
                <th>استان / شهر</th>
                <th>جنسیت</th>
                <th>تاریخ ثبت</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} className="text-center py-10 text-xs" style={{ color: 'var(--text-muted)' }}>
                    در حال بارگذاری...
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-10 text-xs" style={{ color: 'var(--text-muted)' }}>
                    کاربری یافت نشد.
                  </td>
                </tr>
              ) : (
                users.map((u) => (
                  <tr key={u.id}>
                    <td className="font-semibold">{u.first_name} {u.last_name}</td>
                    <td className="font-mono-num text-xs" dir="ltr" style={{ textAlign: 'right' }}>{u.phone}</td>
                    <td className="font-mono-num text-xs">{u.national_code || '—'}</td>
                    <td className="text-xs">{u.province} / {u.city}</td>
                    <td className="text-xs">{u.gender === 'female' ? 'خانم' : 'آقا'}</td>
                    <td className="text-xs" style={{ color: 'var(--text-muted)' }}>{formatDateFa(u.created_at)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function NotificationsTab({
  onToast,
}: {
  onToast: (msg: string, isError?: boolean) => void;
}) {
  const [list, setList] = useState<NotificationRecord[]>([]);
  const [userPhone, setUserPhone] = useState('*');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await apiFetch<{ ok: boolean; notifications: NotificationRecord[] }>('admin/notifications');
      setList(res.notifications || []);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'خطا در دریافت اعلان‌ها', true);
    }
  }, [onToast]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <div className="surface-card p-5 lg:col-span-5 h-fit">
        <h3 className="text-sm font-bold mb-4" style={{ color: 'var(--text)' }}>
          ارسال اعلان جدید
        </h3>
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            setSending(true);
            try {
              await apiFetch('admin/notifications', {
                method: 'POST',
                body: { userPhone: userPhone.trim() || '*', title: title.trim(), body: body.trim() },
              });
              setTitle('');
              setBody('');
              onToast('اعلان با موفقیت ثبت شد.');
              await load();
            } catch (err) {
              onToast(err instanceof Error ? err.message : 'خطا در ارسال اعلان', true);
            } finally {
              setSending(false);
            }
          }}
        >
          <div>
            <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
              مخاطب (* برای همه یا شماره موبایل)
            </label>
            <input className="input-field font-mono-num text-left" dir="ltr" value={userPhone} onChange={(e) => setUserPhone(e.target.value)} />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
              عنوان اعلان
            </label>
            <input className="input-field" value={title} onChange={(e) => setTitle(e.target.value)} required />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
              متن پیام
            </label>
            <textarea className="input-field min-h-[100px]" value={body} onChange={(e) => setBody(e.target.value)} required />
          </div>
          <button type="submit" className="btn-primary w-full" disabled={sending}>
            <Bell className="w-4 h-4" />
            <span>{sending ? 'در حال ثبت...' : 'ارسال اعلان'}</span>
          </button>
        </form>
      </div>

      <div className="surface-card lg:col-span-7 overflow-hidden">
        <div className="px-5 py-4" style={{ borderBottom: '1px solid var(--border)' }}>
          <h3 className="text-sm font-bold">اعلان‌های ارسال‌شده</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>اعلان</th>
                <th>مخاطب</th>
                <th>حذف</th>
              </tr>
            </thead>
            <tbody>
              {list.length === 0 ? (
                <tr>
                  <td colSpan={3} className="text-center py-8 text-xs" style={{ color: 'var(--text-muted)' }}>
                    اعلانی ثبت نشده است.
                  </td>
                </tr>
              ) : (
                list.map((n) => (
                  <tr key={n.id}>
                    <td>
                      <div className="font-semibold text-xs">{n.title}</div>
                      <div className="text-xs mt-1 leading-5" style={{ color: 'var(--text-secondary)' }}>{n.body}</div>
                    </td>
                    <td className="text-xs whitespace-nowrap">{n.user_phone === '*' ? 'همه کاربران' : n.user_phone}</td>
                    <td>
                      <button
                        type="button"
                        className="btn-danger !p-1.5"
                        onClick={async () => {
                          try {
                            await apiFetch('admin/notifications', { method: 'DELETE', body: { id: n.id } });
                            await load();
                          } catch (err) {
                            onToast(err instanceof Error ? err.message : 'خطا در حذف', true);
                          }
                        }}
                        aria-label="حذف اعلان"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function SettingsTab({
  session,
  storeNoticeFa,
  supportPhone,
  onRefresh,
  onPasswordChanged,
  onToast,
}: {
  session: AuthSession;
  storeNoticeFa: string;
  supportPhone: string;
  onRefresh: () => void;
  onPasswordChanged: () => void;
  onToast: (msg: string, isError?: boolean) => void;
}) {
  const isAdmin = session.role === 'super_admin';
  const [notice, setNotice] = useState(storeNoticeFa);
  const [phone, setPhone] = useState(supportPhone);
  const [savingSet, setSavingSet] = useState(false);

  const [newUsername, setNewUsername] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingPass, setSavingPass] = useState(false);

  useEffect(() => {
    setNotice(storeNoticeFa);
    setPhone(supportPhone);
  }, [storeNoticeFa, supportPhone]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      {isAdmin && (
        <div className="surface-card p-6">
          <h3 className="text-sm font-bold mb-4">تنظیمات عمومی اپلیکیشن</h3>
          <form
            className="space-y-4"
            onSubmit={async (e) => {
              e.preventDefault();
              setSavingSet(true);
              try {
                await apiFetch('admin/settings', {
                  method: 'POST',
                  body: { storeNoticeFa: notice.trim(), supportPhone: phone.trim() },
                });
                onToast('تنظیمات عمومی ذخیره و نسخه کاتالوگ به‌روز شد.');
                onRefresh();
              } catch (err) {
                onToast(err instanceof Error ? err.message : 'خطا در ذخیره تنظیمات', true);
              } finally {
                setSavingSet(false);
              }
            }}
          >
            <div>
              <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                اطلاعیه بالای کاتالوگ در اپلیکیشن
              </label>
              <textarea className="input-field min-h-[100px]" value={notice} onChange={(e) => setNotice(e.target.value)} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                شماره تماس پشتیبانی
              </label>
              <input className="input-field font-mono-num text-left" dir="ltr" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </div>
            <button type="submit" className="btn-primary" disabled={savingSet}>
              {savingSet ? 'در حال ذخیره...' : 'ذخیره تنظیمات'}
            </button>
          </form>
        </div>
      )}

      <div className="surface-card p-6">
        <h3 className="text-sm font-bold mb-4">تغییر اطلاعات ورود و رمز عبور</h3>
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            setSavingPass(true);
            try {
              await apiFetch('admin/change-password', {
                method: 'POST',
                body: {
                  newUsername: isAdmin ? newUsername.trim() : undefined,
                  currentPassword,
                  newPassword,
                },
              });
              setCurrentPassword('');
              setNewPassword('');
              onPasswordChanged();
              onToast('رمز عبور با موفقیت تغییر یافت.');
            } catch (err) {
              onToast(err instanceof Error ? err.message : 'خطا در تغییر رمز عبور', true);
            } finally {
              setSavingPass(false);
            }
          }}
        >
          {isAdmin && (
            <div>
              <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                نام کاربری جدید (اختیاری)
              </label>
              <input
                className="input-field font-mono-num text-left"
                dir="ltr"
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value)}
                placeholder={session.username}
              />
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
              رمز عبور فعلی
            </label>
            <input
              type="password"
              className="input-field font-mono-num text-left"
              dir="ltr"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
              رمز عبور جدید (حداقل ۶ کاراکتر)
            </label>
            <input
              type="password"
              minLength={6}
              className="input-field font-mono-num text-left"
              dir="ltr"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
            />
          </div>
          <button type="submit" className="btn-primary" disabled={savingPass}>
            {savingPass ? 'در حال به‌روزرسانی...' : 'به‌روزرسانی رمز عبور'}
          </button>
        </form>
      </div>
    </div>
  );
}
