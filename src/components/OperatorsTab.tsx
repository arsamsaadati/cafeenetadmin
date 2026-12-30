import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Clock, Edit3, Plus, Power, Trash2 } from 'lucide-react';
import {
  apiFetch,
  formatDurationMinutes,
  formatElapsedTimer,
  formatToman,
  toFa,
} from '../lib/api';
import { OPERATOR_STATE_META } from '../lib/icons';
import type {
  CategoryRecord,
  DispatchRecommendation,
  OperatorCommissionRule,
  OperatorMetrics,
  ServiceRecord,
} from '../types';
import { ConfirmDialog, Modal } from './Modal';

export function OperatorsTab({
  operators,
  categories,
  services,
  onRefresh,
  onToast,
}: {
  operators: OperatorMetrics[];
  categories: CategoryRecord[];
  services: ServiceRecord[];
  onRefresh: () => void;
  onToast: (msg: string, isError?: boolean) => void;
}) {
  const [stateFilter, setStateFilter] = useState<'all' | 'working' | 'idle' | 'offline'>('all');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [editing, setEditing] = useState<OperatorMetrics | null | 'new'>(null);
  const [deleting, setDeleting] = useState<OperatorMetrics | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  // Smart Dispatch Simulator
  const [simCategoryId, setSimCategoryId] = useState(categories[0]?.id || 'vehicle');
  const [simServiceId, setSimServiceId] = useState('');
  const [recommendations, setRecommendations] = useState<DispatchRecommendation[]>([]);
  const [simLoading, setSimLoading] = useState(false);

  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    let active = true;
    setSimLoading(true);
    apiFetch<{ ok: boolean; recommendations: DispatchRecommendation[] }>('admin/dispatch/recommend', {
      query: { categoryId: simCategoryId, serviceId: simServiceId || undefined },
    })
      .then((res) => {
        if (active) setRecommendations(res.recommendations || []);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setSimLoading(false);
      });
    return () => {
      active = false;
    };
  }, [simCategoryId, simServiceId, operators]);

  const filtered = operators.filter((o) =>
    stateFilter === 'all' ? true : o.state === stateFilter
  );

  const chartData = operators.map((o) => ({
    name: o.displayName,
    completedMonth: o.completedMonth,
    failedMonth: o.failedMonth,
    avgMinutes: o.avgMinutes,
  }));

  const categoryServices = services.filter((s) => s.categoryId === simCategoryId);

  function ruleSummary(rule: OperatorCommissionRule): string {
    if (rule.mode === 'global') return 'تبعیت از تنظیمات سراسری';
    if (rule.mode === 'gross_percent') return `${toFa(rule.ratePercent)}٪ از کل مبلغ`;
    if (rule.mode === 'profit_percent') return `${toFa(rule.ratePercent)}٪ از سود خالص`;
    if (rule.mode === 'fixed_per_order') return `ثابت ${formatToman(rule.fixedAmountToman)}`;
    return `ثابت ${formatToman(rule.fixedAmountToman)} + ${toFa(rule.ratePercent)}٪ سود`;
  }

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="flex items-center gap-1 p-1 rounded-lg overflow-x-auto"
          style={{ backgroundColor: 'var(--surface-variant)' }}
        >
          {(
            [
              ['all', `همه (${toFa(operators.length)})`],
              ['working', `در حال کار (${toFa(operators.filter((o) => o.state === 'working').length)})`],
              ['idle', `آزاد (${toFa(operators.filter((o) => o.state === 'idle').length)})`],
              ['offline', `آفلاین (${toFa(operators.filter((o) => o.state === 'offline').length)})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setStateFilter(key)}
              className="px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap transition-colors"
              style={{
                backgroundColor: stateFilter === key ? 'var(--surface)' : 'transparent',
                color: stateFilter === key ? 'var(--text)' : 'var(--text-secondary)',
                boxShadow: stateFilter === key ? 'var(--shadow-sm)' : 'none',
              }}
            >
              {label}
            </button>
          ))}
        </div>

        <button type="button" className="btn-primary" onClick={() => setEditing('new')}>
          <Plus className="w-4 h-4" />
          <span>افزودن اپراتور جدید</span>
        </button>
      </div>

      {/* Live Operators Board Table */}
      <div className="surface-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>اپراتور</th>
                <th>وضعیت لحظه‌ای</th>
                <th>سفارش جاری / مدت بیکاری</th>
                <th>امروز (موفق/ناموفق)</th>
                <th>ماه جاری (موفق/ناموفق)</th>
                <th>میانگین زمان</th>
                <th>سریع‌ترین دسته</th>
                <th>روش پورسانت</th>
                <th>مانده تسویه</th>
                <th>عملیات</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={10} className="text-center py-10 text-xs" style={{ color: 'var(--text-muted)' }}>
                    اپراتوری در این وضعیت یافت نشد.
                  </td>
                </tr>
              ) : (
                filtered.map((op) => {
                  const st = OPERATOR_STATE_META[op.state];
                  return (
                    <tr key={op.id}>
                      <td>
                        <div className="font-semibold" style={{ color: 'var(--text)' }}>
                          {op.displayName}
                        </div>
                        <div className="text-[11px] font-mono-num" dir="ltr" style={{ color: 'var(--text-muted)', textAlign: 'right' }}>
                          {op.username}
                          {!op.isActive ? ' · غیرفعال' : ''}
                        </div>
                      </td>
                      <td>
                        <div className="text-xs font-semibold" style={{ color: st.color }}>
                          {st.label}
                        </div>
                        <div className="text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                          {toFa(op.successRate)}٪ موفقیت
                        </div>
                      </td>
                      <td>
                        {op.activeOrder ? (
                          <div className="space-y-0.5">
                            <div className="text-xs font-medium truncate max-w-[180px]" style={{ color: 'var(--text)' }}>
                              {op.activeOrder.serviceTitle}
                            </div>
                            <div className="flex items-center gap-1.5 text-[11px] font-mono-num" style={{ color: '#1668F3' }}>
                              <Clock className="w-3 h-3" />
                              <span>{formatElapsedTimer(op.activeOrder.startedAtMs, nowMs)}</span>
                              {op.activeOrdersCount > 1 && (
                                <span style={{ color: 'var(--text-muted)' }}>
                                  (+{toFa(op.activeOrdersCount - 1)})
                                </span>
                              )}
                            </div>
                          </div>
                        ) : op.state === 'idle' ? (
                          <div className="text-xs font-mono-num" style={{ color: '#0F9F72' }}>
                            {formatDurationMinutes(op.idleMinutes)} آزاد
                          </div>
                        ) : (
                          <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                            خارج از شیفت
                          </span>
                        )}
                      </td>
                      <td className="font-mono-num text-xs tabular-nums">
                        {toFa(op.completedToday)} / {toFa(op.failedToday)}
                      </td>
                      <td className="font-mono-num text-xs tabular-nums">
                        {toFa(op.completedMonth)} / {toFa(op.failedMonth)}
                      </td>
                      <td className="font-mono-num text-xs tabular-nums">
                        {formatDurationMinutes(op.avgMinutes)}
                      </td>
                      <td className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                        {op.topCategoryTitle || '—'}
                      </td>
                      <td className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                        {ruleSummary(op.commissionRule)}
                      </td>
                      <td className="font-mono-num text-xs font-semibold" style={{ color: op.unpaidCommissionToman > 0 ? '#0F9F72' : 'var(--text-muted)' }}>
                        {formatToman(op.unpaidCommissionToman)}
                      </td>
                      <td>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            className="btn-secondary !p-1.5"
                            title={op.presenceStatus === 'online' ? 'تغییر به آفلاین' : 'تغییر به آنلاین'}
                            onClick={async () => {
                              try {
                                await apiFetch('admin/operators/status', {
                                  method: 'PATCH',
                                  body: {
                                    id: op.id,
                                    presenceStatus: op.presenceStatus === 'online' ? 'offline' : 'online',
                                  },
                                });
                                onToast(`وضعیت ${op.displayName} به‌روزرسانی شد.`);
                                onRefresh();
                              } catch (err) {
                                onToast(err instanceof Error ? err.message : 'خطا در تغییر وضعیت', true);
                              }
                            }}
                          >
                            <Power className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            className="btn-secondary !p-1.5"
                            title="ویرایش و پورسانت"
                            onClick={() => setEditing(op)}
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            className="btn-danger !p-1.5"
                            title="حذف اپراتور"
                            onClick={() => setDeleting(op)}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Charts + Smart Dispatch Simulator */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Efficiency Comparison Chart */}
        <div className="surface-card p-5 xl:col-span-6">
          <h3 className="text-sm font-bold" style={{ color: 'var(--text)' }}>
            مقایسه عملکرد ماهانه اپراتورها
          </h3>
          <p className="text-xs mt-1 mb-4" style={{ color: 'var(--text-secondary)' }}>
            تعداد سفارش‌های تکمیل‌شده و ناموفق در ماه جاری
          </p>
          <div className="h-[260px] w-full" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="name" tick={{ fill: 'var(--text-secondary)', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip
                  formatter={(val: unknown, name: unknown) => [toFa(String(val ?? 0)), String(name ?? '')]}
                  contentStyle={{
                    backgroundColor: 'var(--surface)',
                    borderColor: 'var(--border)',
                    borderRadius: 10,
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="completedMonth" name="موفق ماه جاری" fill="#16C98F" radius={[5, 5, 0, 0]} maxBarSize={28} />
                <Bar dataKey="failedMonth" name="ناموفق / لغو" fill="#FF4D6D" radius={[5, 5, 0, 0]} maxBarSize={28} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Speed Chart */}
        <div className="surface-card p-5 xl:col-span-6">
          <h3 className="text-sm font-bold" style={{ color: 'var(--text)' }}>
            مقایسه میانگین زمان انجام سفارش
          </h3>
          <p className="text-xs mt-1 mb-4" style={{ color: 'var(--text-secondary)' }}>
            زمان کمتر نشان‌دهنده سرعت بالاتر اپراتور در تکمیل سفارش است (دقیقه)
          </p>
          <div className="h-[260px] w-full" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="name" tick={{ fill: 'var(--text-secondary)', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip
                  formatter={(val: unknown) => [formatDurationMinutes(Number(val)), 'میانگین زمان']}
                  contentStyle={{
                    backgroundColor: 'var(--surface)',
                    borderColor: 'var(--border)',
                    borderRadius: 10,
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="avgMinutes" name="میانگین دقیقه" fill="#1668F3" radius={[5, 5, 0, 0]} maxBarSize={32} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Smart Dispatch Recommendation Simulator */}
      <div className="surface-card p-5">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-5">
          <div>
            <h3 className="text-sm font-bold" style={{ color: 'var(--text)' }}>
              تحلیلگر هوشمند پیشنهاد اپراتور
            </h3>
            <p className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>
              دسته‌بندی یا خدمت مورد نظر را انتخاب کنید تا سیستم بهترین اپراتور را بر اساس مدت بیکاری، سرعت در آن دسته و نرخ موفقیت رتبه‌بندی کند.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="min-w-[170px]">
              <label className="block text-[11px] mb-1" style={{ color: 'var(--text-muted)' }}>
                دسته‌بندی
              </label>
              <select
                className="input-field !py-2 !text-xs"
                value={simCategoryId}
                onChange={(e) => {
                  setSimCategoryId(e.target.value);
                  setSimServiceId('');
                }}
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.titleFa}
                  </option>
                ))}
              </select>
            </div>
            <div className="min-w-[210px]">
              <label className="block text-[11px] mb-1" style={{ color: 'var(--text-muted)' }}>
                خدمت خاص (اختیاری)
              </label>
              <select
                className="input-field !py-2 !text-xs"
                value={simServiceId}
                onChange={(e) => setSimServiceId(e.target.value)}
              >
                <option value="">تحلیل کلی دسته‌بندی</option>
                {categoryServices.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.titleFa}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>رتبه</th>
                <th>اپراتور</th>
                <th>وضعیت</th>
                <th>میانگین زمان این دسته</th>
                <th>سفارش امروز</th>
                <th>امتیاز آمادگی</th>
                <th>دلایل اولویت‌بندی</th>
              </tr>
            </thead>
            <tbody>
              {simLoading ? (
                <tr>
                  <td colSpan={7} className="text-center py-6 text-xs" style={{ color: 'var(--text-muted)' }}>
                    در حال محاسبه رتبه‌بندی...
                  </td>
                </tr>
              ) : (
                recommendations.map((rec, idx) => (
                  <tr key={rec.operatorId}>
                    <td className="font-mono-num font-bold">{toFa(idx + 1)}</td>
                    <td>
                      <div className="font-semibold" style={{ color: 'var(--text)' }}>
                        {rec.displayName}
                      </div>
                      <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        {rec.username}
                      </div>
                    </td>
                    <td className="text-xs font-semibold" style={{ color: OPERATOR_STATE_META[rec.state].color }}>
                      {OPERATOR_STATE_META[rec.state].label}
                    </td>
                    <td className="font-mono-num text-xs">
                      {formatDurationMinutes(rec.categoryAvgMinutes)}
                    </td>
                    <td className="font-mono-num text-xs">
                      {toFa(rec.completedToday)} موفق / {toFa(rec.failedToday)} ناموفق
                    </td>
                    <td className="min-w-[140px]">
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-2 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--surface-variant)' }}>
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${rec.score}%`,
                              backgroundColor: idx === 0 ? '#16C98F' : '#1668F3',
                            }}
                          />
                        </div>
                        <span className="font-mono-num text-xs font-semibold w-8">
                          {toFa(rec.score)}
                        </span>
                      </div>
                    </td>
                    <td className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                      {rec.reasons.join(' · ')}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Operator Modal */}
      {editing && (
        <OperatorFormModal
          existing={editing === 'new' ? null : editing}
          categories={categories}
          onClose={() => setEditing(null)}
          onSaved={(msg) => {
            setEditing(null);
            onToast(msg);
            onRefresh();
          }}
          onError={(msg) => onToast(msg, true)}
        />
      )}

      <ConfirmDialog
        open={Boolean(deleting)}
        title="حذف حساب اپراتور"
        message={
          deleting
            ? `آیا از حذف حساب «${deleting.displayName}» اطمینان دارید؟ سفارش‌های فعال او به صف انتظار بازگردانده می‌شوند و سوابق مالی قبلی محفوظ می‌ماند.`
            : ''
        }
        loading={deleteBusy}
        onCancel={() => setDeleting(null)}
        onConfirm={async () => {
          if (!deleting) return;
          setDeleteBusy(true);
          try {
            await apiFetch('admin/operators', {
              method: 'DELETE',
              body: { id: deleting.id },
            });
            onToast(`حساب ${deleting.displayName} حذف شد.`);
            setDeleting(null);
            onRefresh();
          } catch (err) {
            onToast(err instanceof Error ? err.message : 'خطا در حذف اپراتور', true);
          } finally {
            setDeleteBusy(false);
          }
        }}
      />
    </div>
  );
}

function OperatorFormModal({
  existing,
  categories,
  onClose,
  onSaved,
  onError,
}: {
  existing: OperatorMetrics | null;
  categories: CategoryRecord[];
  onClose: () => void;
  onSaved: (msg: string) => void;
  onError: (msg: string) => void;
}) {
  const [displayName, setDisplayName] = useState(existing?.displayName || '');
  const [username, setUsername] = useState(existing?.username || '');
  const [phone, setPhone] = useState(existing?.phone || '');
  const [password, setPassword] = useState('');
  const [isActive, setIsActive] = useState(existing ? existing.isActive : true);
  const [specialties, setSpecialties] = useState<string[]>(existing?.specialtyCategories || []);
  const [ruleMode, setRuleMode] = useState<OperatorCommissionRule['mode']>(
    existing?.commissionRule.mode || 'global'
  );
  const [ratePercent, setRatePercent] = useState(existing?.commissionRule.ratePercent ?? 40);
  const [fixedAmountToman, setFixedAmountToman] = useState(
    existing?.commissionRule.fixedAmountToman ?? 20000
  );
  const [saving, setSaving] = useState(false);

  function toggleCategory(catId: string) {
    setSpecialties((prev) =>
      prev.includes(catId) ? prev.filter((x) => x !== catId) : [...prev, catId]
    );
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('admin/operators', {
        method: existing ? 'PUT' : 'POST',
        body: {
          id: existing?.id,
          displayName: displayName.trim(),
          username: username.trim(),
          phone: phone.trim(),
          password: password || undefined,
          isActive,
          specialtyCategories: specialties,
          commissionRule: {
            mode: ruleMode,
            ratePercent: Number(ratePercent) || 0,
            fixedAmountToman: Number(fixedAmountToman) || 0,
          },
        },
      });
      onSaved(existing ? 'مشخصات اپراتور به‌روزرسانی شد.' : 'اپراتور جدید با موفقیت ایجاد شد.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'خطا در ذخیره اپراتور');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={existing ? `ویرایش اپراتور: ${existing.displayName}` : 'ایجاد حساب اپراتور جدید'}
      subtitle="نام کاربری و رمز عبور اختصاصی و تنظیمات پورسانت فردی"
      maxWidth="max-w-2xl"
    >
      <form onSubmit={handleSave} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
              نام و نام خانوادگی
            </label>
            <input
              className="input-field"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
              شماره تماس
            </label>
            <input
              className="input-field font-mono-num text-left"
              dir="ltr"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="0912..."
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
              نام کاربری ورود
            </label>
            <input
              className="input-field font-mono-num text-left"
              dir="ltr"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="operator.name"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
              {existing ? 'رمز عبور جدید (در صورت نیاز به تغییر)' : 'رمز عبور (حداقل ۶ کاراکتر)'}
            </label>
            <input
              className="input-field font-mono-num text-left"
              dir="ltr"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required={!existing}
              minLength={existing ? undefined : 6}
              placeholder={existing ? 'بدون تغییر بگذارید' : 'حداقل ۶ کاراکتر'}
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold mb-2" style={{ color: 'var(--text-secondary)' }}>
            تخصص‌های اصلی (برای اولویت در پیشنهاد هوشمند)
          </label>
          <div className="flex flex-wrap gap-2">
            {categories.map((c) => {
              const active = specialties.includes(c.id);
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => toggleCategory(c.id)}
                  className="px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--active-nav)' : 'var(--surface)',
                    borderColor: active ? 'var(--arsam-blue)' : 'var(--border)',
                    color: active ? 'var(--active-nav-text)' : 'var(--text-secondary)',
                  }}
                >
                  {c.shortTitleFa}
                </button>
              );
            })}
          </div>
        </div>

        <div className="pt-4 space-y-3" style={{ borderTop: '1px solid var(--border)' }}>
          <div className="text-xs font-bold" style={{ color: 'var(--text)' }}>
            قانون پورسانت اختصاصی این اپراتور
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-3">
              <select
                className="input-field"
                value={ruleMode}
                onChange={(e) => setRuleMode(e.target.value as OperatorCommissionRule['mode'])}
              >
                <option value="global">تبعیت از تنظیمات سراسری حسابداری</option>
                <option value="profit_percent">درصد اختصاصی از سود خالص</option>
                <option value="gross_percent">درصد اختصاصی از مبلغ کل سفارش</option>
                <option value="fixed_per_order">مبلغ ثابت اختصاصی به ازای هر سفارش</option>
                <option value="hybrid">ترکیبی اختصاصی (ثابت + درصدی از سود)</option>
              </select>
            </div>
            {(ruleMode === 'profit_percent' || ruleMode === 'gross_percent' || ruleMode === 'hybrid') && (
              <div>
                <label className="block text-[11px] mb-1" style={{ color: 'var(--text-muted)' }}>
                  درصد پورسانت (۰ تا ۱۰۰)
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  className="input-field font-mono-num"
                  value={ratePercent}
                  onChange={(e) => setRatePercent(Number(e.target.value))}
                />
              </div>
            )}
            {(ruleMode === 'fixed_per_order' || ruleMode === 'hybrid') && (
              <div>
                <label className="block text-[11px] mb-1" style={{ color: 'var(--text-muted)' }}>
                  مبلغ ثابت (تومان)
                </label>
                <input
                  type="number"
                  min={0}
                  step={1000}
                  className="input-field font-mono-num"
                  value={fixedAmountToman}
                  onChange={(e) => setFixedAmountToman(Number(e.target.value))}
                />
              </div>
            )}
          </div>
        </div>

        <label className="flex items-center gap-2 text-xs pt-2 cursor-pointer" style={{ color: 'var(--text)' }}>
          <input
            type="checkbox"
            checked={isActive}
            onChange={(e) => setIsActive(e.target.checked)}
          />
          حساب کاربری فعال و مجاز به ورود به سیستم باشد
        </label>

        <div className="flex items-center justify-end gap-3 pt-4" style={{ borderTop: '1px solid var(--border)' }}>
          <button type="button" className="btn-secondary" onClick={onClose}>
            انصراف
          </button>
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving ? 'در حال ذخیره...' : 'ذخیره اطلاعات اپراتور'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
