import { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Check, ArrowUpLeft, Clock, Power, UserCheck } from 'lucide-react';
import {
  apiFetch,
  formatCompactToman,
  formatDurationMinutes,
  formatElapsedTimer,
  formatToman,
  toFa,
} from '../lib/api';
import { OPERATOR_STATE_META, STATUS_META } from '../lib/icons';
import { Modal } from './Modal';
import type {
  AdminDashboardResponse,
  DashboardResponse,
  DispatchRecommendation,
  OperatorDashboardResponse,
  OperatorMetrics,
  OrderRecord,
} from '../types';

function ChartTooltip({
  active,
  payload,
  label,
  isCurrency,
}: {
  active?: boolean;
  payload?: Array<{ name: string; value: number; color: string }>;
  label?: string;
  isCurrency?: boolean;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div
      className="surface-card px-3.5 py-2.5 text-xs space-y-1.5"
      style={{ boxShadow: 'var(--shadow-md)' }}
    >
      {label && (
        <div className="font-semibold pb-1" style={{ borderBottom: '1px solid var(--border)', color: 'var(--text)' }}>
          {label}
        </div>
      )}
      {payload.map((entry) => (
        <div key={entry.name} className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
            <span
              className="inline-block w-2 h-2 rounded-full"
              style={{ backgroundColor: entry.color }}
            />
            {entry.name}
          </span>
          <span className="font-mono-num font-semibold" style={{ color: 'var(--text)' }}>
            {isCurrency ? formatToman(entry.value) : toFa(entry.value)}
          </span>
        </div>
      ))}
    </div>
  );
}

export function OverviewTab({
  dashboard,
  onRefresh,
  onNavigate,
  onOpenOrder,
  onToast,
  onPresenceToggle,
}: {
  dashboard: DashboardResponse;
  onRefresh: () => void;
  onNavigate: (tab: string) => void;
  onOpenOrder: (orderId: number) => void;
  onToast: (msg: string, isError?: boolean) => void;
  onPresenceToggle?: (next: 'online' | 'offline') => void;
}) {
  const [chartMode, setChartMode] = useState<'finance' | 'orders'>('finance');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [assignModalOrder, setAssignModalOrder] = useState<
    (OrderRecord & { topRecommendation?: DispatchRecommendation | null }) | null
  >(null);
  const [assigningId, setAssigningId] = useState<number | null>(null);

  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  if (dashboard.role === 'operator') {
    return (
      <OperatorOverview
        data={dashboard}
        nowMs={nowMs}
        onNavigate={onNavigate}
        onOpenOrder={onOpenOrder}
        onPresenceToggle={onPresenceToggle}
      />
    );
  }

  return (
    <>
      <AdminOverview
        data={dashboard}
        chartMode={chartMode}
        setChartMode={setChartMode}
        nowMs={nowMs}
        onOpenAssignModal={(order) => setAssignModalOrder(order)}
        onNavigate={onNavigate}
        onOpenOrder={onOpenOrder}
      />

      {assignModalOrder && (
        <AssignOrderModal
          order={assignModalOrder}
          operators={dashboard.operators}
          submitting={assigningId === assignModalOrder.id}
          onClose={() => setAssignModalOrder(null)}
          onConfirm={async (operatorId, operatorName, note) => {
            const target = assignModalOrder;
            setAssigningId(target.id);
            try {
              const isManual =
                !target.topRecommendation || target.topRecommendation.operatorId !== operatorId;
              const finalNote =
                note.trim() ||
                (isManual
                  ? target.assigned_operator_id
                    ? 'انتقال دستی سفارش از داشبورد'
                    : 'واگذاری دستی سفارش از داشبورد'
                  : 'تخصیص بر اساس پیشنهاد هوشمند داشبورد');
              await apiFetch('admin/orders/assign', {
                method: 'POST',
                body: { orderId: target.id, operatorId, note: finalNote },
              });
              onToast(`سفارش ${target.tracking_code} به ${operatorName} واگذار شد.`);
              setAssignModalOrder(null);
              onRefresh();
            } catch (err) {
              onToast(err instanceof Error ? err.message : 'خطا در تخصیص سفارش', true);
            } finally {
              setAssigningId(null);
            }
          }}
        />
      )}
    </>
  );
}

function OperatorOverview({
  data,
  nowMs,
  onNavigate,
  onOpenOrder,
  onPresenceToggle,
}: {
  data: OperatorDashboardResponse;
  nowMs: number;
  onNavigate: (tab: string) => void;
  onOpenOrder: (orderId: number) => void;
  onPresenceToggle?: (next: 'online' | 'offline') => void;
}) {
  const m = data.operatorMetrics;
  const isOnline = m.presenceStatus === 'online';

  return (
    <div className="space-y-6">
      <div className="surface-card p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-bold" style={{ color: 'var(--text)' }}>
            خوش آمدید، {m.displayName}
          </h3>
          <p className="text-xs mt-1 tabular-nums" style={{ color: 'var(--text-secondary)' }}>
            وضعیت فعلی: {OPERATOR_STATE_META[m.state].label} · نرخ موفقیت: {toFa(m.successRate)}٪ · میانگین زمان انجام: {formatDurationMinutes(m.avgMinutes)}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onPresenceToggle?.(isOnline ? 'offline' : 'online')}
          className={isOnline ? 'btn-secondary' : 'btn-primary'}
        >
          <Power className="w-4 h-4" />
          <span>{isOnline ? 'تغییر وضعیت به آفلاین' : 'شروع شیفت (آنلاین)'}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label="سفارش‌های فعال شما"
          value={toFa(m.activeOrdersCount)}
          meta={m.activeOrder ? `در حال انجام: ${m.activeOrder.trackingCode}` : 'صف فعال شما خالی است'}
        />
        <KpiCard
          label="موفق امروز / این ماه"
          value={`${toFa(m.completedToday)} / ${toFa(m.completedMonth)}`}
          meta={`ناموفق ماه جاری: ${toFa(m.failedMonth)} سفارش`}
        />
        <KpiCard
          label="پورسانت تسویه‌نشده"
          value={formatToman(m.unpaidCommissionToman)}
          meta={`تسویه‌شده تاکنون: ${formatToman(m.settledCommissionToman)}`}
          accent="#16C98F"
        />
        <KpiCard
          label="کل درآمد شما"
          value={formatToman(m.totalEarnedToman)}
          meta={`برترین دسته: ${m.topCategoryTitle || 'ثبت نشده'}`}
          accent="#1668F3"
        />
      </div>

      {m.activeOrder && (
        <div className="surface-card p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              سفارش فعال جاری · {m.activeOrder.trackingCode}
            </div>
            <div className="text-sm font-bold" style={{ color: 'var(--text)' }}>
              {m.activeOrder.serviceTitle}
            </div>
          </div>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2 font-mono-num text-sm font-semibold" style={{ color: '#1668F3' }}>
              <Clock className="w-4 h-4" />
              <span>{formatElapsedTimer(m.activeOrder.startedAtMs, nowMs)}</span>
            </div>
            <button
              type="button"
              className="btn-primary"
              onClick={() => onOpenOrder(m.activeOrder!.id)}
            >
              مدیریت و پاسخ
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="surface-card p-5 lg:col-span-7">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold" style={{ color: 'var(--text)' }}>
              روند عملکرد ۱۲ روز اخیر شما
            </h3>
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>موفق در برابر ناموفق</span>
          </div>
          <div className="h-[260px] w-full" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.dailySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip content={<ChartTooltip />} />
                <Bar dataKey="completed" name="موفق" fill="#16C98F" radius={[5, 5, 0, 0]} maxBarSize={26} />
                <Bar dataKey="failed" name="ناموفق / لغو" fill="#FF4D6D" radius={[5, 5, 0, 0]} maxBarSize={26} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="surface-card p-5 lg:col-span-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold" style={{ color: 'var(--text)' }}>
              عملکرد به تفکیک دسته‌بندی
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('accounting')}
              className="text-xs font-medium flex items-center gap-1 hover:underline"
              style={{ color: 'var(--arsam-blue)' }}
            >
              جزئیات مالی
              <ArrowUpLeft className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="space-y-3">
            {m.categoryStats.length === 0 ? (
              <p className="text-xs py-10 text-center" style={{ color: 'var(--text-muted)' }}>
                هنوز سفارشی برای تحلیل دسته‌بندی ثبت نشده است.
              </p>
            ) : (
              m.categoryStats.map((cat) => (
                <div
                  key={cat.categoryId}
                  className="flex items-center justify-between pb-3 text-xs"
                  style={{ borderBottom: '1px solid var(--border)' }}
                >
                  <div>
                    <div className="font-semibold" style={{ color: 'var(--text)' }}>
                      {cat.categoryTitle}
                    </div>
                    <div className="mt-0.5 tabular-nums" style={{ color: 'var(--text-muted)' }}>
                      {toFa(cat.completed)} موفق · {toFa(cat.failed)} ناموفق
                    </div>
                  </div>
                  <div className="text-left tabular-nums">
                    <div className="font-semibold" style={{ color: 'var(--text)' }}>
                      {cat.avgMinutes > 0 ? formatDurationMinutes(cat.avgMinutes) : '—'}
                    </div>
                    <div style={{ color: '#0F9F72' }}>{toFa(cat.successRate)}٪ موفقیت</div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      <div className="surface-card overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4" style={{ borderBottom: '1px solid var(--border)' }}>
          <h3 className="text-sm font-bold" style={{ color: 'var(--text)' }}>
            آخرین سفارش‌های شما
          </h3>
          <button
            type="button"
            className="text-xs font-medium hover:underline"
            style={{ color: 'var(--arsam-blue)' }}
            onClick={() => onNavigate('orders')}
          >
            مشاهده همه
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>کد پیگیری</th>
                <th>خدمت</th>
                <th>مشتری</th>
                <th>سهم شما</th>
                <th>وضعیت</th>
                <th>عملیات</th>
              </tr>
            </thead>
            <tbody>
              {data.recentOrders.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-8 text-xs" style={{ color: 'var(--text-muted)' }}>
                    سفارشی به شما اختصاص داده نشده است.
                  </td>
                </tr>
              ) : (
                data.recentOrders.map((o) => {
                  const meta = STATUS_META[o.status_code] || STATUS_META.pending;
                  return (
                    <tr key={o.id}>
                      <td className="font-mono-num font-semibold" dir="ltr">
                        {o.tracking_code}
                      </td>
                      <td>{o.service_title}</td>
                      <td>{o.user_name || o.user_phone}</td>
                      <td className="font-mono-num font-semibold" style={{ color: '#0F9F72' }}>
                        {formatToman(o.operator_commission_toman)}
                      </td>
                      <td className="text-xs font-semibold" style={{ color: meta.color }}>
                        {meta.label}
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn-secondary !py-1.5 !px-3 !text-xs"
                          onClick={() => onOpenOrder(o.id)}
                        >
                          باز کردن
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function AdminOverview({
  data,
  chartMode,
  setChartMode,
  nowMs,
  onOpenAssignModal,
  onNavigate,
  onOpenOrder,
}: {
  data: AdminDashboardResponse;
  chartMode: 'finance' | 'orders';
  setChartMode: (m: 'finance' | 'orders') => void;
  nowMs: number;
  onOpenAssignModal: (order: OrderRecord & { topRecommendation?: DispatchRecommendation | null }) => void;
  onNavigate: (tab: string) => void;
  onOpenOrder: (orderId: number) => void;
}) {
  const { stats, dailySeries, statusBreakdown, categoryStats, operators, pendingQueue } = data;
  const totalStatusCount = statusBreakdown.reduce((s, x) => s + x.count, 0) || 1;
  const donutColors: Record<string, string> = {
    pending: '#FFB020',
    reviewing: '#1668F3',
    in_progress: '#7C4DFF',
    completed: '#16C98F',
    failed: '#FF4D6D',
  };

  const activeCategories = categoryStats
    .filter((c) => c.ordersCount > 0)
    .sort((a, b) => b.ordersCount - a.ordersCount)
    .slice(0, 6);

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          label="درآمد کل سفارش‌های موفق"
          value={formatToman(stats.totalRevenue)}
          meta={`سود خالص دفتر: ${formatToman(stats.totalOfficeNet)}`}
          accent="#1668F3"
        />
        <KpiCard
          label="پورسانت اپراتورها"
          value={formatToman(stats.totalCommission)}
          meta={`تسویه‌نشده: ${formatToman(stats.unpaidCommission)}`}
          accent="#16C98F"
        />
        <KpiCard
          label="سفارش‌های فعال و صف"
          value={toFa(stats.activeOrdersCount)}
          meta={`بدون اپراتور: ${toFa(stats.unassignedCount)} · امروز: ${toFa(stats.todayOrdersCount)}`}
          accent="#FFB020"
        />
        <KpiCard
          label="وضعیت اپراتورها"
          value={`${toFa(stats.operatorsWorking)} مشغول / ${toFa(stats.operatorsIdle)} آزاد`}
          meta={`آفلاین: ${toFa(stats.operatorsOffline)} · میانگین انجام: ${formatDurationMinutes(stats.avgTurnaroundMin)}`}
        />
      </div>

      {/* Primary Charts Row */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        <div className="surface-card p-5 xl:col-span-8 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div>
              <h3 className="text-sm font-bold" style={{ color: 'var(--text)' }}>
                {chartMode === 'finance' ? 'تحلیل جریان مالی ۱۲ روز اخیر' : 'حجم سفارش‌های موفق و ناموفق'}
              </h3>
              <p className="text-xs mt-1 tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                {chartMode === 'finance'
                  ? `هزینه اصلی کل: ${formatToman(stats.totalBaseCost)} · کل تکمیل‌شده: ${toFa(stats.completedCount)} سفارش`
                  : `تکمیل‌شده: ${toFa(stats.completedCount)} · ناموفق / لغو: ${toFa(stats.failedCount)}`}
              </p>
            </div>
            <div
              className="flex items-center gap-1 p-1 rounded-lg"
              style={{ backgroundColor: 'var(--surface-variant)' }}
            >
              <button
                type="button"
                onClick={() => setChartMode('finance')}
                className="px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap"
                style={{
                  backgroundColor: chartMode === 'finance' ? 'var(--surface)' : 'transparent',
                  color: chartMode === 'finance' ? 'var(--text)' : 'var(--text-secondary)',
                  boxShadow: chartMode === 'finance' ? 'var(--shadow-sm)' : 'none',
                }}
              >
                نمودار مالی
              </button>
              <button
                type="button"
                onClick={() => setChartMode('orders')}
                className="px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap"
                style={{
                  backgroundColor: chartMode === 'orders' ? 'var(--surface)' : 'transparent',
                  color: chartMode === 'orders' ? 'var(--text)' : 'var(--text-secondary)',
                  boxShadow: chartMode === 'orders' ? 'var(--shadow-sm)' : 'none',
                }}
              >
                تعداد سفارش
              </button>
            </div>
          </div>

          <div className="h-[290px] w-full flex-1" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              {chartMode === 'finance' ? (
                <AreaChart data={dailySeries} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#1668F3" stopOpacity={0.22} />
                      <stop offset="100%" stopColor="#1668F3" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="netGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#16C98F" stopOpacity={0.22} />
                      <stop offset="100%" stopColor="#16C98F" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis
                    tickFormatter={(v) => formatCompactToman(Number(v))}
                    tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    width={48}
                  />
                  <Tooltip content={<ChartTooltip isCurrency />} />
                  <Area
                    type="monotone"
                    dataKey="revenue"
                    name="درآمد کل"
                    stroke="#1668F3"
                    strokeWidth={2.2}
                    fill="url(#revGrad)"
                  />
                  <Area
                    type="monotone"
                    dataKey="officeNet"
                    name="سود خالص دفتر"
                    stroke="#16C98F"
                    strokeWidth={2.2}
                    fill="url(#netGrad)"
                  />
                  <Area
                    type="monotone"
                    dataKey="commission"
                    name="پورسانت اپراتور"
                    stroke="#7C4DFF"
                    strokeWidth={1.8}
                    fill="transparent"
                    strokeDasharray="4 4"
                  />
                </AreaChart>
              ) : (
                <BarChart data={dailySeries} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} width={32} />
                  <Tooltip content={<ChartTooltip />} />
                  <Bar dataKey="completed" name="موفق" fill="#16C98F" radius={[5, 5, 0, 0]} maxBarSize={24} />
                  <Bar dataKey="failed" name="ناموفق / لغو" fill="#FF4D6D" radius={[5, 5, 0, 0]} maxBarSize={24} />
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
        </div>

        {/* Status Distribution Donut */}
        <div className="surface-card p-5 xl:col-span-4 flex flex-col">
          <div className="mb-3">
            <h3 className="text-sm font-bold" style={{ color: 'var(--text)' }}>
              تفکیک وضعیت سفارش‌ها
            </h3>
            <p className="text-xs mt-1 tabular-nums" style={{ color: 'var(--text-secondary)' }}>
              مجموع {toFa(stats.ordersCount)} سفارش ثبت‌شده
            </p>
          </div>
          <div className="h-[190px] w-full my-1" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={statusBreakdown.filter((s) => s.count > 0)}
                  dataKey="count"
                  nameKey="label"
                  cx="50%"
                  cy="50%"
                  innerRadius={52}
                  outerRadius={78}
                  paddingAngle={2}
                  stroke="none"
                >
                  {statusBreakdown
                    .filter((s) => s.count > 0)
                    .map((entry) => (
                      <Cell key={entry.key} fill={donutColors[entry.key] || '#1668F3'} />
                    ))}
                </Pie>
                <Tooltip content={<ChartTooltip />} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-auto space-y-2 pt-3" style={{ borderTop: '1px solid var(--border)' }}>
            {statusBreakdown.map((item) => (
              <div key={item.key} className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-2" style={{ color: 'var(--text-secondary)' }}>
                  <span
                    className="inline-block w-2.5 h-2.5 rounded-sm shrink-0"
                    style={{ backgroundColor: donutColors[item.key] || '#1668F3' }}
                  />
                  {item.label}
                </span>
                <span className="font-mono-num" style={{ color: 'var(--text)' }}>
                  {toFa(item.count)} · {toFa(Math.round((item.count / totalStatusCount) * 100))}٪
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Live Operators + Smart Dispatch Queue */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Live Operator Monitor */}
        <div className="surface-card xl:col-span-6 overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4" style={{ borderBottom: '1px solid var(--border)' }}>
            <div>
              <h3 className="text-sm font-bold" style={{ color: 'var(--text)' }}>
                وضعیت لحظه‌ای اپراتورها
              </h3>
              <p className="text-xs mt-0.5 tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                {toFa(stats.operatorsWorking)} در حال کار · {toFa(stats.operatorsIdle)} بیکار و آماده
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('operators')}
              className="text-xs font-medium flex items-center gap-1 hover:underline"
              style={{ color: 'var(--arsam-blue)' }}
            >
              مدیریت و آنالیز
              <ArrowUpLeft className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>اپراتور</th>
                  <th>وضعیت</th>
                  <th>مدت کار / بیکاری</th>
                  <th>امروز</th>
                  <th>راندمان</th>
                </tr>
              </thead>
              <tbody>
                {operators.map((op) => {
                  const st = OPERATOR_STATE_META[op.state];
                  return (
                    <tr key={op.id}>
                      <td>
                        <div className="font-semibold" style={{ color: 'var(--text)' }}>
                          {op.displayName}
                        </div>
                        <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                          {op.topCategoryTitle ? `تخصص برتر: ${op.topCategoryTitle}` : op.username}
                        </div>
                      </td>
                      <td>
                        <span className="text-xs font-semibold" style={{ color: st.color }}>
                          {st.label}
                        </span>
                        {op.activeOrdersCount > 0 && (
                          <div className="text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                            {toFa(op.activeOrdersCount)} سفارش فعال
                          </div>
                        )}
                      </td>
                      <td className="font-mono-num text-xs">
                        {op.activeOrder ? (
                          <span style={{ color: '#1668F3' }}>
                            {formatElapsedTimer(op.activeOrder.startedAtMs, nowMs)}
                          </span>
                        ) : op.state === 'idle' ? (
                          <span style={{ color: '#0F9F72' }}>
                            {formatDurationMinutes(op.idleMinutes)} آزاد
                          </span>
                        ) : (
                          <span style={{ color: 'var(--text-muted)' }}>—</span>
                        )}
                      </td>
                      <td className="font-mono-num text-xs tabular-nums">
                        {toFa(op.completedToday)} موفق / {toFa(op.failedToday)} ناموفق
                      </td>
                      <td className="font-mono-num text-xs font-semibold" style={{ color: 'var(--text)' }}>
                        {toFa(op.successRate)}٪
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Category Performance */}
        <div className="surface-card p-5 xl:col-span-6 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold" style={{ color: 'var(--text)' }}>
                پرفروش‌ترین دسته‌بندی‌ها و سرعت انجام
              </h3>
              <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                تعداد سفارش ثبت‌شده و میانگین دقیقه تکمیل
              </p>
            </div>
          </div>
          <div className="h-[240px] w-full flex-1" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={activeCategories.length ? activeCategories : categoryStats.slice(0, 6)}
                layout="vertical"
                margin={{ top: 0, right: 16, left: 0, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" horizontal={false} />
                <XAxis type="number" allowDecimals={false} tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis
                  type="category"
                  dataKey="title"
                  width={84}
                  tick={{ fill: 'var(--text-secondary)', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip content={<ChartTooltip />} />
                <Bar
                  dataKey={activeCategories.length ? 'ordersCount' : 'servicesCount'}
                  name={activeCategories.length ? 'تعداد سفارش' : 'تعداد خدمت'}
                  radius={[0, 6, 6, 0]}
                  barSize={18}
                >
                  {(activeCategories.length ? activeCategories : categoryStats.slice(0, 6)).map((c) => (
                    <Cell key={c.id} fill={c.colorHex || '#1668F3'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Actionable Pending Queue with Smart Operator Recommendations */}
      <div className="surface-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4" style={{ borderBottom: '1px solid var(--border)' }}>
          <div>
            <h3 className="text-sm font-bold" style={{ color: 'var(--text)' }}>
              صف سفارش‌های فعال و پیشنهاد هوشمند تخصیص
            </h3>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
              بر اساس مدت بیکاری، حجم کار جاری، سرعت انجام در هر دسته و نرخ موفقیت اپراتورها
            </p>
          </div>
          <button
            type="button"
            className="btn-secondary !text-xs"
            onClick={() => onNavigate('orders')}
          >
            مدیریت کامل سفارش‌ها
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>کد پیگیری</th>
                <th>خدمت</th>
                <th>وضعیت / مجری فعلی</th>
                <th>پیشنهاد هوشمند</th>
                <th>دلیل پیشنهاد</th>
                <th>عملیات</th>
              </tr>
            </thead>
            <tbody>
              {pendingQueue.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-8 text-xs" style={{ color: 'var(--text-muted)' }}>
                    تمام سفارش‌ها تکمیل شده‌اند و صف فعالی وجود ندارد.
                  </td>
                </tr>
              ) : (
                pendingQueue.map((o) => {
                  const meta = STATUS_META[o.status_code] || STATUS_META.pending;
                  const rec = o.topRecommendation;
                  return (
                    <tr key={o.id}>
                      <td>
                        <button
                          type="button"
                          onClick={() => onOpenOrder(o.id)}
                          className="font-mono-num font-semibold hover:underline"
                          dir="ltr"
                          style={{ color: 'var(--arsam-blue)' }}
                        >
                          {o.tracking_code}
                        </button>
                      </td>
                      <td>
                        <div className="font-medium" style={{ color: 'var(--text)' }}>
                          {o.service_title}
                        </div>
                        <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                          {o.user_name || o.user_phone} · {formatToman(o.fee_toman)}
                        </div>
                      </td>
                      <td>
                        <div className="text-xs font-semibold" style={{ color: meta.color }}>
                          {meta.label}
                        </div>
                        <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                          {o.assigned_operator_name || 'بدون اپراتور'}
                        </div>
                      </td>
                      <td>
                        {rec ? (
                          <div>
                            <div className="font-semibold text-xs" style={{ color: 'var(--text)' }}>
                              {rec.displayName}
                            </div>
                            <div className="text-[11px] font-mono-num" style={{ color: '#0F9F72' }}>
                              امتیاز {toFa(rec.score)} از ۱۰۰
                            </div>
                          </div>
                        ) : (
                          <span className="text-xs" style={{ color: 'var(--text-muted)' }}>اپراتور فعالی نیست</span>
                        )}
                      </td>
                      <td className="text-xs max-w-[260px]" style={{ color: 'var(--text-secondary)' }}>
                        {rec?.reasons.slice(0, 2).join(' · ') || '—'}
                      </td>
                      <td>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            className={o.assigned_operator_id ? 'btn-secondary !py-1.5 !px-3 !text-xs' : 'btn-primary !py-1.5 !px-3 !text-xs'}
                            onClick={() => onOpenAssignModal(o)}
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                            <span>{o.assigned_operator_id ? 'تغییر مجری' : 'واگذاری'}</span>
                          </button>
                          <button
                            type="button"
                            className="btn-secondary !py-1.5 !px-3 !text-xs"
                            onClick={() => onOpenOrder(o.id)}
                          >
                            جزئیات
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
    </div>
  );
}

function AssignOrderModal({
  order,
  operators,
  submitting,
  onClose,
  onConfirm,
}: {
  order: OrderRecord & { topRecommendation?: DispatchRecommendation | null };
  operators: OperatorMetrics[];
  submitting: boolean;
  onClose: () => void;
  onConfirm: (operatorId: number, operatorName: string, note: string) => void;
}) {
  const [recs, setRecs] = useState<DispatchRecommendation[]>([]);
  const [loadingRecs, setLoadingRecs] = useState(true);
  const [selectedId, setSelectedId] = useState<number | null>(
    order.assigned_operator_id || order.topRecommendation?.operatorId || null
  );
  const [note, setNote] = useState('');

  useEffect(() => {
    let active = true;
    setLoadingRecs(true);
    apiFetch<{ ok: boolean; recommendations: DispatchRecommendation[] }>(
      `admin/dispatch/recommend?categoryId=${encodeURIComponent(order.category_id || '')}&orderId=${order.id}`
    )
      .then((res) => {
        if (!active) return;
        const list = res.recommendations || [];
        setRecs(list);
        if (!order.assigned_operator_id && list.length > 0 && selectedId === null) {
          setSelectedId(list[0].operatorId);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingRecs(false);
      });
    return () => {
      active = false;
    };
  }, [order.category_id, order.id, order.assigned_operator_id]);

  const activeOps = operators.filter((op) => op.isActive);
  const recMap = new Map<number, DispatchRecommendation>(recs.map((r) => [r.operatorId, r]));
  const topRec = recs[0] || order.topRecommendation || null;

  const sortedOps = activeOps.slice().sort((a, b) => {
    const ra = recMap.get(a.id)?.score ?? -1;
    const rb = recMap.get(b.id)?.score ?? -1;
    if (rb !== ra) return rb - ra;
    return a.activeOrdersCount - b.activeOrdersCount;
  });

  const selectedOp = activeOps.find((o) => o.id === selectedId) || null;

  return (
    <Modal
      open
      onClose={onClose}
      title={order.assigned_operator_id ? 'تغییر مجری یا انتقال سفارش' : 'واگذاری سفارش به اپراتور'}
      subtitle={`${order.tracking_code} · ${order.service_title}`}
      maxWidth="max-w-xl"
    >
      <div className="space-y-4">
        <div
          className="rounded-xl px-4 py-3 text-xs flex flex-wrap items-center justify-between gap-2"
          style={{ backgroundColor: 'var(--surface-variant)', border: '1px solid var(--border)' }}
        >
          <div style={{ color: 'var(--text-secondary)' }}>
            مشتری: <strong style={{ color: 'var(--text)' }}>{order.user_name || order.user_phone}</strong>
            {' · '}
            مبلغ: <strong className="font-mono-num" style={{ color: 'var(--text)' }}>{formatToman(order.fee_toman)}</strong>
          </div>
          {order.assigned_operator_name && (
            <div style={{ color: 'var(--text-secondary)' }}>
              مجری فعلی: <strong style={{ color: 'var(--arsam-blue)' }}>{order.assigned_operator_name}</strong>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-3">
          <div className="text-xs font-semibold" style={{ color: 'var(--text)' }}>
            یک اپراتور را به‌صورت دستی انتخاب کنید:
          </div>
          {topRec && (
            <button
              type="button"
              className="text-xs font-semibold hover:underline"
              style={{ color: 'var(--arsam-blue)' }}
              onClick={() => setSelectedId(topRec.operatorId)}
            >
              انتخاب پیشنهاد هوشمند ({topRec.displayName})
            </button>
          )}
        </div>

        {loadingRecs && sortedOps.length === 0 ? (
          <div className="py-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
            در حال دریافت لیست اپراتورها...
          </div>
        ) : sortedOps.length === 0 ? (
          <div className="py-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
            اپراتور فعالی در سیستم ثبت نشده است.
          </div>
        ) : (
          <div className="space-y-2 max-h-[320px] overflow-y-auto pl-1">
            {sortedOps.map((op) => {
              const rec = recMap.get(op.id);
              const isSelected = selectedId === op.id;
              const isTop = topRec?.operatorId === op.id;
              const isCurrent = order.assigned_operator_id === op.id;
              const st = OPERATOR_STATE_META[op.state];

              return (
                <button
                  key={op.id}
                  type="button"
                  onClick={() => setSelectedId(op.id)}
                  className="w-full text-right rounded-xl px-4 py-3 transition-colors flex items-start justify-between gap-3"
                  style={{
                    backgroundColor: isSelected ? 'var(--active-nav)' : 'var(--surface)',
                    border: `1.5px solid ${isSelected ? 'var(--arsam-blue)' : 'var(--border)'}`,
                  }}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <span
                      className="mt-0.5 w-4 h-4 rounded-full flex items-center justify-center shrink-0"
                      style={{
                        border: `1.5px solid ${isSelected ? 'var(--arsam-blue)' : 'var(--text-muted)'}`,
                        backgroundColor: isSelected ? 'var(--arsam-blue)' : 'transparent',
                        color: '#FFFFFF',
                      }}
                    >
                      {isSelected && <Check className="w-2.5 h-2.5" strokeWidth={3} />}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold" style={{ color: 'var(--text)' }}>
                          {op.displayName}
                        </span>
                        <span className="text-[11px] font-semibold" style={{ color: st.color }}>
                          {st.label}
                        </span>
                        {isTop && (
                          <span className="text-[11px] font-semibold" style={{ color: '#0F9F72' }}>
                            پیشنهاد هوشمند
                          </span>
                        )}
                        {isCurrent && (
                          <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                            (مجری فعلی)
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] mt-1 tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                        {op.state === 'idle'
                          ? `${formatDurationMinutes(op.idleMinutes)} آزاد`
                          : op.activeOrdersCount > 0
                            ? `${toFa(op.activeOrdersCount)} سفارش فعال`
                            : 'آفلاین'}
                        {' · '}
                        امروز: {toFa(op.completedToday)} موفق / {toFa(op.failedToday)} ناموفق
                        {' · '}
                        موفقیت: {toFa(op.successRate)}٪
                      </div>
                      {rec && rec.reasons.length > 0 && (
                        <div className="text-[11px] mt-1" style={{ color: 'var(--text-muted)' }}>
                          {rec.reasons.slice(0, 2).join(' · ')}
                        </div>
                      )}
                    </div>
                  </div>
                  {rec && (
                    <div className="text-left shrink-0">
                      <div className="font-mono-num text-sm font-bold" style={{ color: isTop ? '#0F9F72' : 'var(--text)' }}>
                        {toFa(rec.score)}
                      </div>
                      <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                        از ۱۰۰
                      </div>
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        )}

        <div>
          <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
            یادداشت تخصیص یا انتقال (اختیاری)
          </label>
          <input
            type="text"
            className="input-field !text-xs"
            placeholder="مثال: اولویت بالا یا تخصص در خدمات خودرو"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={200}
          />
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-2" style={{ borderTop: '1px solid var(--border)' }}>
          <button type="button" className="btn-secondary" onClick={onClose} disabled={submitting}>
            انصراف
          </button>
          <button
            type="button"
            className="btn-primary"
            disabled={!selectedOp || submitting}
            onClick={() => selectedOp && onConfirm(selectedOp.id, selectedOp.displayName, note)}
          >
            <UserCheck className="w-4 h-4" />
            <span>
              {submitting
                ? 'در حال ثبت...'
                : selectedOp
                  ? `تایید و واگذاری به ${selectedOp.displayName}`
                  : 'تایید و واگذاری'}
            </span>
          </button>
        </div>
      </div>
    </Modal>
  );
}

function KpiCard({
  label,
  value,
  meta,
  accent,
}: {
  label: string;
  value: string;
  meta: string;
  accent?: string;
}) {
  return (
    <div className="surface-card p-5 flex flex-col gap-2">
      <div className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
        {label}
      </div>
      <div
        className="text-xl sm:text-2xl font-bold tabular-nums tracking-tight truncate"
        style={{ color: accent || 'var(--text)' }}
      >
        {value}
      </div>
      <div className="text-xs tabular-nums truncate" style={{ color: 'var(--text-muted)' }}>
        {meta}
      </div>
    </div>
  );
}
