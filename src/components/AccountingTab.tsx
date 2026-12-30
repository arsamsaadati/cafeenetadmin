import { useCallback, useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Check, Download, Edit3, Plus, Trash2 } from 'lucide-react';
import {
  apiFetch,
  formatCompactToman,
  formatDateTimeFa,
  formatToman,
  toFa,
} from '../lib/api';
import { ACCOUNTING_METHOD_META, STATUS_META } from '../lib/icons';
import type {
  AccountingSettings,
  AuthSession,
  CommissionMode,
  DailySeriesPoint,
  OperatorCommissionRule,
  OperatorMetrics,
  OrderRecord,
  SettlementRecord,
  TierRule,
} from '../types';
import { Modal } from './Modal';

interface AdminAccountingResponse {
  ok: boolean;
  role: 'super_admin';
  settings: AccountingSettings;
  summary: {
    completedCount: number;
    totalRevenue: number;
    totalBaseCost: number;
    totalGrossProfit: number;
    totalCommission: number;
    totalOfficeNet: number;
    unpaidCommission: number;
    settledCommission: number;
  };
  operators: OperatorMetrics[];
  byCategory: Array<{
    categoryId: string;
    title: string;
    orders: number;
    revenue: number;
    baseCost: number;
    commission: number;
    officeNet: number;
  }>;
  dailySeries: DailySeriesPoint[];
  settlements: SettlementRecord[];
}

interface OperatorAccountingResponse {
  ok: boolean;
  role: 'operator';
  metrics: OperatorMetrics;
  orders: OrderRecord[];
  settlements: SettlementRecord[];
  dailySeries: DailySeriesPoint[];
}

export function AccountingTab({
  session,
  onRefreshDashboard,
  onToast,
}: {
  session: AuthSession;
  onRefreshDashboard: () => void;
  onToast: (msg: string, isError?: boolean) => void;
}) {
  const isAdmin = session.role === 'super_admin';
  const [adminData, setAdminData] = useState<AdminAccountingResponse | null>(null);
  const [opData, setOpData] = useState<OperatorAccountingResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const [draftSettings, setDraftSettings] = useState<AccountingSettings | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);

  const [ruleModalOp, setRuleModalOp] = useState<OperatorMetrics | null>(null);
  const [settleModalOp, setSettleModalOp] = useState<OperatorMetrics | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      if (isAdmin) {
        const res = await apiFetch<AdminAccountingResponse>('admin/accounting/overview');
        setAdminData(res);
        setDraftSettings(res.settings);
      } else {
        const res = await apiFetch<OperatorAccountingResponse>('admin/accounting/overview');
        setOpData(res);
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'خطا در دریافت اطلاعات حسابداری', true);
    } finally {
      setLoading(false);
    }
  }, [isAdmin, onToast]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) {
    return (
      <div className="surface-card py-16 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
        در حال بارگذاری اطلاعات مالی و حسابداری...
      </div>
    );
  }

  if (!isAdmin && opData) {
    return <OperatorAccountingView data={opData} />;
  }

  if (!adminData || !draftSettings) return null;

  const { summary, operators, byCategory, dailySeries, settlements } = adminData;

  function ruleSummary(r: OperatorCommissionRule): string {
    if (r.mode === 'global') return 'سراسری';
    if (r.mode === 'gross_percent') return `اختصاصی · ${toFa(r.ratePercent)}٪ کل`;
    if (r.mode === 'profit_percent') return `اختصاصی · ${toFa(r.ratePercent)}٪ سود`;
    if (r.mode === 'fixed_per_order') return `اختصاصی · ثابت ${formatToman(r.fixedAmountToman)}`;
    return `اختصاصی · ${formatToman(r.fixedAmountToman)} + ${toFa(r.ratePercent)}٪ سود`;
  }

  // Live preview example on 100,000 toman order with 30,000 base cost
  const sampleFee = 100000;
  const sampleCost = Math.round((sampleFee * draftSettings.defaultCostRatioPercent) / 100);
  const sampleProfit = Math.max(0, sampleFee - sampleCost);
  let sampleComm = 0;
  if (draftSettings.globalMethod === 'gross_percent') {
    sampleComm = Math.round((sampleFee * draftSettings.grossPercent) / 100);
  } else if (draftSettings.globalMethod === 'profit_percent') {
    sampleComm = Math.round((sampleProfit * draftSettings.profitPercent) / 100);
  } else if (draftSettings.globalMethod === 'fixed_per_order') {
    sampleComm = draftSettings.fixedAmountToman;
  } else if (draftSettings.globalMethod === 'tiered_monthly') {
    const t = draftSettings.tiers[0] || { percent: 30 };
    sampleComm = Math.round((sampleProfit * t.percent) / 100);
  } else if (draftSettings.globalMethod === 'hybrid') {
    sampleComm = Math.round(
      draftSettings.hybridFixedToman + (sampleProfit * draftSettings.hybridProfitPercent) / 100
    );
  }
  sampleComm = Math.min(sampleFee, Math.max(0, sampleComm));
  const sampleNet = sampleFee - sampleCost - sampleComm;

  async function saveGlobalSettings() {
    if (!draftSettings) return;
    setSavingSettings(true);
    try {
      await apiFetch('admin/accounting/settings', {
        method: 'POST',
        body: draftSettings,
      });
      onToast('روش حسابداری ذخیره و تمام سفارش‌های تسویه‌نشده بازمحاسبه شد.');
      await load();
      onRefreshDashboard();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'خطا در ذخیره تنظیمات مالی', true);
    } finally {
      setSavingSettings(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
          تقسیم درآمد بین هزینه اصلی کار، پورسانت اپراتور و سود خالص دفتر به همراه تسویه و خروجی اکسل
        </p>
        <a
          href="/api.php?route=admin/accounting/export"
          className="btn-secondary !text-xs"
          download="arsam-accounting.csv"
        >
          <Download className="w-3.5 h-3.5" />
          <span>خروجی CSV گزارش مالی</span>
        </a>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        <FinKpi label="درآمد کل (موفق)" value={formatToman(summary.totalRevenue)} meta={`${toFa(summary.completedCount)} سفارش`} />
        <FinKpi label="هزینه اصلی خدمات" value={formatToman(summary.totalBaseCost)} meta="پرداختی به سامانه‌ها" />
        <FinKpi label="پورسانت اپراتورها" value={formatToman(summary.totalCommission)} meta={`تسویه‌شده: ${formatToman(summary.settledCommission)}`} color="#7C4DFF" />
        <FinKpi label="سود خالص دفتر" value={formatToman(summary.totalOfficeNet)} meta={`سود ناخالص: ${formatToman(summary.totalGrossProfit)}`} color="#1668F3" />
        <FinKpi label="مانده تسویه‌نشده" value={formatToman(summary.unpaidCommission)} meta="قابل پرداخت به اپراتورها" color="#0F9F72" />
      </div>

      {/* Revenue Split Stacked Chart + Category Profitability */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="surface-card p-5 xl:col-span-7">
          <h3 className="text-sm font-bold" style={{ color: 'var(--text)' }}>
            تقسیم سهم درآمد در ۱۴ روز اخیر
          </h3>
          <p className="text-xs mt-1 mb-4" style={{ color: 'var(--text-secondary)' }}>
            تفکیک هزینه اصلی، پورسانت اپراتور و سود خالص دفتر
          </p>
          <div className="h-[270px] w-full" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dailySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis
                  tickFormatter={(v) => formatCompactToman(Number(v))}
                  tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={48}
                />
                <Tooltip
                  formatter={(v: unknown, name: unknown) => [formatToman(Number(v)), String(name ?? '')]}
                  contentStyle={{
                    backgroundColor: 'var(--surface)',
                    borderColor: 'var(--border)',
                    borderRadius: 10,
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="baseCost" stackId="a" name="هزینه اصلی کار" fill="#94A3B8" maxBarSize={26} />
                <Bar dataKey="commission" stackId="a" name="پورسانت اپراتور" fill="#7C4DFF" maxBarSize={26} />
                <Bar dataKey="officeNet" stackId="a" name="سود خالص دفتر" fill="#1668F3" radius={[5, 5, 0, 0]} maxBarSize={26} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="surface-card xl:col-span-5 overflow-hidden">
          <div className="px-5 py-4" style={{ borderBottom: '1px solid var(--border)' }}>
            <h3 className="text-sm font-bold" style={{ color: 'var(--text)' }}>
              سودآوری به تفکیک دسته‌بندی
            </h3>
          </div>
          <div className="overflow-x-auto max-h-[300px]">
            <table className="data-table">
              <thead>
                <tr>
                  <th>دسته‌بندی</th>
                  <th>سفارش</th>
                  <th>درآمد</th>
                  <th>سود دفتر</th>
                </tr>
              </thead>
              <tbody>
                {byCategory.filter((c) => c.orders > 0).length === 0 ? (
                  <tr>
                    <td colSpan={4} className="text-center py-8 text-xs" style={{ color: 'var(--text-muted)' }}>
                      داده‌ای ثبت نشده است.
                    </td>
                  </tr>
                ) : (
                  byCategory
                    .filter((c) => c.orders > 0)
                    .map((c) => (
                      <tr key={c.categoryId}>
                        <td className="font-medium">{c.title}</td>
                        <td className="font-mono-num text-xs">{toFa(c.orders)}</td>
                        <td className="font-mono-num text-xs">{formatToman(c.revenue)}</td>
                        <td className="font-mono-num text-xs font-semibold" style={{ color: '#1668F3' }}>
                          {formatToman(c.officeNet)}
                        </td>
                      </tr>
                    ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Global Commission Engine Switcher */}
      <div className="surface-card p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold" style={{ color: 'var(--text)' }}>
              روش محاسبه سراسری پورسانت و تقسیم سهم
            </h3>
            <p className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>
              با تغییر این روش، سهم تمام سفارش‌های تسویه‌نشده (برای اپراتورهایی که قانون اختصاصی ندارند) بلافاصله بازمحاسبه می‌شود.
            </p>
          </div>
          <button
            type="button"
            className="btn-primary"
            disabled={savingSettings}
            onClick={saveGlobalSettings}
          >
            <Check className="w-4 h-4" />
            <span>{savingSettings ? 'در حال ذخیره...' : 'ذخیره و بازمحاسبه'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {(Object.keys(ACCOUNTING_METHOD_META) as CommissionMode[]).map((mode) => {
            const active = draftSettings.globalMethod === mode;
            const meta = ACCOUNTING_METHOD_META[mode];
            return (
              <button
                key={mode}
                type="button"
                onClick={() => setDraftSettings({ ...draftSettings, globalMethod: mode })}
                className="text-right p-3.5 rounded-xl border transition-colors"
                style={{
                  backgroundColor: active ? 'var(--active-nav)' : 'var(--surface)',
                  borderColor: active ? 'var(--arsam-blue)' : 'var(--border)',
                }}
              >
                <div className="text-xs font-bold" style={{ color: active ? 'var(--active-nav-text)' : 'var(--text)' }}>
                  {meta.label}
                </div>
                <div className="text-[11px] mt-1.5 leading-5" style={{ color: 'var(--text-secondary)' }}>
                  {meta.description}
                </div>
              </button>
            );
          })}
        </div>

        {/* Dynamic Method Controls + Live Simulation */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-4" style={{ borderTop: '1px solid var(--border)' }}>
          <div className="lg:col-span-7 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {draftSettings.globalMethod === 'gross_percent' && (
                <div>
                  <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                    درصد از مبلغ کل سفارش
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    className="input-field font-mono-num"
                    value={draftSettings.grossPercent}
                    onChange={(e) => setDraftSettings({ ...draftSettings, grossPercent: Number(e.target.value) })}
                  />
                </div>
              )}

              {draftSettings.globalMethod === 'profit_percent' && (
                <div>
                  <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                    درصد سهم اپراتور از سود خالص
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    className="input-field font-mono-num"
                    value={draftSettings.profitPercent}
                    onChange={(e) => setDraftSettings({ ...draftSettings, profitPercent: Number(e.target.value) })}
                  />
                </div>
              )}

              {draftSettings.globalMethod === 'fixed_per_order' && (
                <div>
                  <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                    مبلغ ثابت به ازای هر سفارش (تومان)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={1000}
                    className="input-field font-mono-num"
                    value={draftSettings.fixedAmountToman}
                    onChange={(e) => setDraftSettings({ ...draftSettings, fixedAmountToman: Number(e.target.value) })}
                  />
                </div>
              )}

              {draftSettings.globalMethod === 'hybrid' && (
                <>
                  <div>
                    <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                      مبلغ پایه ثابت (تومان)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={1000}
                      className="input-field font-mono-num"
                      value={draftSettings.hybridFixedToman}
                      onChange={(e) => setDraftSettings({ ...draftSettings, hybridFixedToman: Number(e.target.value) })}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                      درصد اضافی از سود خالص
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      className="input-field font-mono-num"
                      value={draftSettings.hybridProfitPercent}
                      onChange={(e) => setDraftSettings({ ...draftSettings, hybridProfitPercent: Number(e.target.value) })}
                    />
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                  نسبت پیش‌فرض هزینه اصلی کار (درصد)
                </label>
                <input
                  type="number"
                  min={0}
                  max={95}
                  className="input-field font-mono-num"
                  value={draftSettings.defaultCostRatioPercent}
                  onChange={(e) => setDraftSettings({ ...draftSettings, defaultCostRatioPercent: Number(e.target.value) })}
                />
              </div>
            </div>

            {draftSettings.globalMethod === 'tiered_monthly' && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                    پله‌های عملکرد ماهانه (درصد از سود خالص)
                  </label>
                  <button
                    type="button"
                    className="btn-secondary !py-1 !px-2.5 !text-xs"
                    onClick={() =>
                      setDraftSettings({
                        ...draftSettings,
                        tiers: [
                          ...draftSettings.tiers,
                          { minOrders: 30, maxOrders: null, percent: 50 },
                        ],
                      })
                    }
                  >
                    <Plus className="w-3.5 h-3.5" />
                    افزودن پله
                  </button>
                </div>
                {draftSettings.tiers.map((t, idx) => (
                  <div key={idx} className="grid grid-cols-4 gap-2 items-center">
                    <input
                      type="number"
                      min={0}
                      className="input-field font-mono-num !py-1.5 !text-xs"
                      placeholder="از"
                      value={t.minOrders}
                      onChange={(e) => {
                        const next: TierRule[] = draftSettings.tiers.map((item, i) =>
                          i === idx ? { ...item, minOrders: Number(e.target.value) } : item
                        );
                        setDraftSettings({ ...draftSettings, tiers: next });
                      }}
                    />
                    <input
                      type="number"
                      min={0}
                      className="input-field font-mono-num !py-1.5 !text-xs"
                      placeholder="تا (خالی=نامحدود)"
                      value={t.maxOrders ?? ''}
                      onChange={(e) => {
                        const next: TierRule[] = draftSettings.tiers.map((item, i) =>
                          i === idx
                            ? { ...item, maxOrders: e.target.value === '' ? null : Number(e.target.value) }
                            : item
                        );
                        setDraftSettings({ ...draftSettings, tiers: next });
                      }}
                    />
                    <input
                      type="number"
                      min={0}
                      max={100}
                      className="input-field font-mono-num !py-1.5 !text-xs"
                      placeholder="درصد سود"
                      value={t.percent}
                      onChange={(e) => {
                        const next: TierRule[] = draftSettings.tiers.map((item, i) =>
                          i === idx ? { ...item, percent: Number(e.target.value) } : item
                        );
                        setDraftSettings({ ...draftSettings, tiers: next });
                      }}
                    />
                    <button
                      type="button"
                      className="btn-danger !py-1.5 !text-xs"
                      disabled={draftSettings.tiers.length <= 1}
                      onClick={() =>
                        setDraftSettings({
                          ...draftSettings,
                          tiers: draftSettings.tiers.filter((_, i) => i !== idx),
                        })
                      }
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Live Calculation Preview */}
          <div className="lg:col-span-5 surface-subtle p-4 space-y-2.5 text-xs">
            <div className="font-bold" style={{ color: 'var(--text)' }}>
              نمونه محاسبه روی سفارش ۱۰۰,۰۰۰ تومانی
            </div>
            <div className="flex justify-between">
              <span style={{ color: 'var(--text-secondary)' }}>مبلغ پرداختی مشتری</span>
              <span className="font-mono-num">{formatToman(sampleFee)}</span>
            </div>
            <div className="flex justify-between">
              <span style={{ color: 'var(--text-secondary)' }}>هزینه اصلی کار ({toFa(draftSettings.defaultCostRatioPercent)}٪)</span>
              <span className="font-mono-num">{formatToman(sampleCost)}</span>
            </div>
            <div className="flex justify-between">
              <span style={{ color: 'var(--text-secondary)' }}>سود ناخالص قابل تقسیم</span>
              <span className="font-mono-num">{formatToman(sampleProfit)}</span>
            </div>
            <div className="flex justify-between pt-2" style={{ borderTop: '1px solid var(--border)' }}>
              <span style={{ color: '#0F9F72', fontWeight: 600 }}>سهم اپراتور</span>
              <span className="font-mono-num font-bold" style={{ color: '#0F9F72' }}>
                {formatToman(sampleComm)}
              </span>
            </div>
            <div className="flex justify-between">
              <span style={{ color: '#1668F3', fontWeight: 600 }}>سود خالص دفتر</span>
              <span className="font-mono-num font-bold" style={{ color: '#1668F3' }}>
                {formatToman(sampleNet)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Operator Commissions & Settlements Table */}
      <div className="surface-card overflow-hidden">
        <div className="px-5 py-4" style={{ borderBottom: '1px solid var(--border)' }}>
          <h3 className="text-sm font-bold" style={{ color: 'var(--text)' }}>
            تنظیم پورسانت فردی و تسویه حساب اپراتورها
          </h3>
          <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
            برای هر اپراتور می‌توانید پورسانت متغیر اختصاصی تعریف کنید یا مانده تسویه‌نشده را تسویه نمایید.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>اپراتور</th>
                <th>سفارش موفق (ماه / کل)</th>
                <th>فروش کل</th>
                <th>قاعده پورسانت</th>
                <th>تسویه‌شده</th>
                <th>مانده قابل پرداخت</th>
                <th>عملیات</th>
              </tr>
            </thead>
            <tbody>
              {operators.map((op) => (
                <tr key={op.id}>
                  <td>
                    <div className="font-semibold">{op.displayName}</div>
                    <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      {op.username}
                    </div>
                  </td>
                  <td className="font-mono-num text-xs">
                    {toFa(op.completedMonth)} / {toFa(op.completedTotal)}
                  </td>
                  <td className="font-mono-num text-xs">{formatToman(op.totalRevenueHandledToman)}</td>
                  <td className="text-xs" style={{ color: op.commissionRule.mode === 'global' ? 'var(--text-secondary)' : 'var(--arsam-purple)' }}>
                    {ruleSummary(op.commissionRule)}
                  </td>
                  <td className="font-mono-num text-xs">{formatToman(op.settledCommissionToman)}</td>
                  <td className="font-mono-num text-xs font-bold" style={{ color: op.unpaidCommissionToman > 0 ? '#0F9F72' : 'var(--text-muted)' }}>
                    {formatToman(op.unpaidCommissionToman)}
                  </td>
                  <td>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        className="btn-secondary !py-1.5 !px-2.5 !text-xs"
                        onClick={() => setRuleModalOp(op)}
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>پورسانت</span>
                      </button>
                      <button
                        type="button"
                        className="btn-primary !py-1.5 !px-3 !text-xs"
                        disabled={op.unpaidCommissionToman <= 0}
                        onClick={() => setSettleModalOp(op)}
                      >
                        تسویه حساب
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Settlement Ledger */}
      <div className="surface-card overflow-hidden">
        <div className="px-5 py-4" style={{ borderBottom: '1px solid var(--border)' }}>
          <h3 className="text-sm font-bold" style={{ color: 'var(--text)' }}>
            تاریخچه اسناد تسویه حساب
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>شماره سند</th>
                <th>اپراتور</th>
                <th>تعداد سفارش</th>
                <th>مبلغ پورسانت</th>
                <th>تاریخ</th>
                <th>توضیحات</th>
              </tr>
            </thead>
            <tbody>
              {settlements.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-8 text-xs" style={{ color: 'var(--text-muted)' }}>
                    هنوز سند تسویه‌ای ثبت نشده است.
                  </td>
                </tr>
              ) : (
                settlements.map((s) => (
                  <tr key={s.id}>
                    <td className="font-mono-num font-semibold" dir="ltr">{s.reference_code}</td>
                    <td className="font-medium">{s.operator_name}</td>
                    <td className="font-mono-num text-xs">{toFa(s.order_count)}</td>
                    <td className="font-mono-num text-xs font-bold" style={{ color: '#0F9F72' }}>
                      {formatToman(s.commission_toman)}
                    </td>
                    <td className="text-xs">{formatDateTimeFa(s.created_at)}</td>
                    <td className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                      {s.note || `توسط ${s.settled_by}`}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modals */}
      {ruleModalOp && (
        <OperatorRuleModal
          operator={ruleModalOp}
          onClose={() => setRuleModalOp(null)}
          onSaved={async () => {
            setRuleModalOp(null);
            onToast(`قاعده پورسانت ${ruleModalOp.displayName} به‌روزرسانی شد.`);
            await load();
            onRefreshDashboard();
          }}
          onError={(msg) => onToast(msg, true)}
        />
      )}

      {settleModalOp && (
        <SettleModal
          operator={settleModalOp}
          onClose={() => setSettleModalOp(null)}
          onSettled={async () => {
            setSettleModalOp(null);
            onToast(`تسویه حساب ${settleModalOp.displayName} ثبت شد.`);
            await load();
            onRefreshDashboard();
          }}
          onError={(msg) => onToast(msg, true)}
        />
      )}
    </div>
  );
}

function OperatorAccountingView({ data }: { data: OperatorAccountingResponse }) {
  const { metrics, orders, settlements, dailySeries } = data;
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <FinKpi label="پورسانت تسویه‌نشده" value={formatToman(metrics.unpaidCommissionToman)} meta="قابل دریافت" color="#0F9F72" />
        <FinKpi label="تسویه‌شده تاکنون" value={formatToman(metrics.settledCommissionToman)} meta={`${toFa(settlements.length)} سند تسویه`} />
        <FinKpi label="مجموع کل درآمد" value={formatToman(metrics.totalEarnedToman)} meta={`${toFa(metrics.completedTotal)} سفارش موفق`} color="#1668F3" />
      </div>

      <div className="surface-card p-5">
        <h3 className="text-sm font-bold mb-4" style={{ color: 'var(--text)' }}>
          روند درآمد ۱۲ روز اخیر شما
        </h3>
        <div className="h-[240px] w-full" dir="ltr">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={dailySeries}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
              <XAxis dataKey="label" tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis tickFormatter={(v) => formatCompactToman(Number(v))} tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} width={48} />
              <Tooltip formatter={(v: unknown) => [formatToman(Number(v)), 'پورسانت']} />
              <Bar dataKey="commission" fill="#16C98F" radius={[5, 5, 0, 0]} maxBarSize={28} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="surface-card overflow-hidden">
        <div className="px-5 py-4" style={{ borderBottom: '1px solid var(--border)' }}>
          <h3 className="text-sm font-bold">ریز محاسبه سفارش‌های شما</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>کد</th>
                <th>خدمت</th>
                <th>وضعیت</th>
                <th>سهم شما</th>
                <th>قاعده محاسبه</th>
                <th>تسویه</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.id}>
                  <td className="font-mono-num" dir="ltr">{o.tracking_code}</td>
                  <td>{o.service_title}</td>
                  <td className="text-xs font-semibold" style={{ color: STATUS_META[o.status_code]?.color || 'var(--text)' }}>
                    {STATUS_META[o.status_code]?.label || o.status_code}
                  </td>
                  <td className="font-mono-num text-xs font-semibold" style={{ color: '#0F9F72' }}>
                    {formatToman(o.operator_commission_toman)}
                  </td>
                  <td className="text-xs" style={{ color: 'var(--text-secondary)' }}>{o.commission_rule_label}</td>
                  <td className="text-xs">{o.settlement_status === 'settled' ? 'تسویه‌شده' : 'تسویه‌نشده'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function FinKpi({ label, value, meta, color }: { label: string; value: string; meta: string; color?: string }) {
  return (
    <div className="surface-card p-4 space-y-1.5">
      <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>{label}</div>
      <div className="text-lg font-bold font-mono-num truncate" style={{ color: color || 'var(--text)' }}>
        {value}
      </div>
      <div className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>{meta}</div>
    </div>
  );
}

function OperatorRuleModal({
  operator,
  onClose,
  onSaved,
  onError,
}: {
  operator: OperatorMetrics;
  onClose: () => void;
  onSaved: () => void;
  onError: (msg: string) => void;
}) {
  const [mode, setMode] = useState<OperatorCommissionRule['mode']>(operator.commissionRule.mode);
  const [ratePercent, setRatePercent] = useState(operator.commissionRule.ratePercent);
  const [fixedAmountToman, setFixedAmountToman] = useState(operator.commissionRule.fixedAmountToman);
  const [saving, setSaving] = useState(false);

  return (
    <Modal open onClose={onClose} title={`پورسانت اختصاصی: ${operator.displayName}`} maxWidth="max-w-md">
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setSaving(true);
          try {
            await apiFetch('admin/accounting/operator-rule', {
              method: 'POST',
              body: { operatorId: operator.id, mode, ratePercent, fixedAmountToman },
            });
            onSaved();
          } catch (err) {
            onError(err instanceof Error ? err.message : 'خطا در ذخیره قاعده پورسانت');
          } finally {
            setSaving(false);
          }
        }}
      >
        <div>
          <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
            روش محاسبه
          </label>
          <select
            className="input-field"
            value={mode}
            onChange={(e) => setMode(e.target.value as OperatorCommissionRule['mode'])}
          >
            <option value="global">تبعیت از تنظیمات سراسری</option>
            <option value="profit_percent">درصد از سود خالص</option>
            <option value="gross_percent">درصد از مبلغ کل</option>
            <option value="fixed_per_order">مبلغ ثابت به ازای هر سفارش</option>
            <option value="hybrid">ترکیبی (ثابت + درصدی از سود)</option>
          </select>
        </div>

        {(mode === 'profit_percent' || mode === 'gross_percent' || mode === 'hybrid') && (
          <div>
            <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
              درصد پورسانت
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

        {(mode === 'fixed_per_order' || mode === 'hybrid') && (
          <div>
            <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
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

        <div className="flex items-center justify-end gap-3 pt-2">
          <button type="button" className="btn-secondary" onClick={onClose}>انصراف</button>
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving ? 'در حال ذخیره...' : 'ذخیره و بازمحاسبه'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function SettleModal({
  operator,
  onClose,
  onSettled,
  onError,
}: {
  operator: OperatorMetrics;
  onClose: () => void;
  onSettled: () => void;
  onError: (msg: string) => void;
}) {
  const [referenceCode, setReferenceCode] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  return (
    <Modal open onClose={onClose} title={`تسویه حساب با ${operator.displayName}`} maxWidth="max-w-md">
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setSaving(true);
          try {
            await apiFetch('admin/accounting/settle', {
              method: 'POST',
              body: {
                operatorId: operator.id,
                referenceCode: referenceCode.trim(),
                note: note.trim(),
              },
            });
            onSettled();
          } catch (err) {
            onError(err instanceof Error ? err.message : 'خطا در ثبت تسویه');
          } finally {
            setSaving(false);
          }
        }}
      >
        <div className="surface-subtle p-3.5 text-xs space-y-1.5">
          <div className="flex justify-between">
            <span style={{ color: 'var(--text-secondary)' }}>مبلغ قابل تسویه</span>
            <span className="font-mono-num font-bold" style={{ color: '#0F9F72' }}>
              {formatToman(operator.unpaidCommissionToman)}
            </span>
          </div>
          <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
            تمام سفارش‌های تکمیل‌شده و تسویه‌نشده این اپراتور با ثبت این سند بسته می‌شوند.
          </div>
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
            شماره پیگیری پرداخت / سند (اختیاری)
          </label>
          <input
            className="input-field font-mono-num text-left"
            dir="ltr"
            placeholder="PAY-1405-..."
            value={referenceCode}
            onChange={(e) => setReferenceCode(e.target.value)}
          />
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
            توضیحات (اختیاری)
          </label>
          <input className="input-field" value={note} onChange={(e) => setNote(e.target.value)} placeholder="مثلاً واریز به شماره شبا..." />
        </div>
        <div className="flex items-center justify-end gap-3 pt-2">
          <button type="button" className="btn-secondary" onClick={onClose}>انصراف</button>
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving ? 'در حال ثبت...' : 'تأیید و ثبت تسویه'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
