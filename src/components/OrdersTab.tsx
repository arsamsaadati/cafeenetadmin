import { useCallback, useEffect, useState } from 'react';
import { ArrowLeftRight, Plus, RefreshCw, Search, Send, UserCheck } from 'lucide-react';
import {
  apiFetch,
  formatDateTimeFa,
  formatDurationMinutes,
  formatToman,
  toFa,
} from '../lib/api';
import { OPERATOR_STATE_META, STATUS_META } from '../lib/icons';
import type {
  AuthSession,
  DispatchRecommendation,
  OperatorMetrics,
  OrderMessageRecord,
  OrderRecord,
  ServiceRecord,
} from '../types';
import { Modal } from './Modal';

export function OrdersTab({
  session,
  operators,
  services,
  onOpenOrder,
  onRefreshDashboard,
  onToast,
}: {
  session: AuthSession;
  operators: OperatorMetrics[];
  services: ServiceRecord[];
  onOpenOrder: (orderId: number) => void;
  onRefreshDashboard: () => void;
  onToast: (msg: string, isError?: boolean) => void;
}) {
  const isAdmin = session.role === 'super_admin';
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all');
  const [operatorFilter, setOperatorFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [autoBusy, setAutoBusy] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ ok: boolean; orders: OrderRecord[] }>('admin/orders', {
        query: {
          status: statusFilter,
          operatorId: isAdmin ? operatorFilter : undefined,
          q: search.trim() || undefined,
        },
      });
      setOrders(res.orders || []);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'خطا در دریافت سفارش‌ها', true);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, operatorFilter, search, isAdmin, onToast]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  async function handleAutoDispatch() {
    setAutoBusy(true);
    try {
      const res = await apiFetch<{ ok: boolean; count: number }>('admin/dispatch/auto-assign', {
        method: 'POST',
        body: {},
      });
      if (res.count > 0) {
        onToast(`${toFa(res.count)} سفارش بدون اپراتور به صورت هوشمند تخصیص داده شد.`);
      } else {
        onToast('سفارش بدون اپراتور یا اپراتور آنلاین در صف وجود ندارد.');
      }
      await loadOrders();
      onRefreshDashboard();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'خطا در تخصیص خودکار', true);
    } finally {
      setAutoBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="surface-card p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[240px]">
            <div className="relative flex-1 max-w-xs min-w-[200px]">
              <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-muted)' }} />
              <input
                className="input-field pr-9 !py-2 !text-xs"
                placeholder="جستجو با کد پیگیری، مشتری یا خدمت..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            {isAdmin && (
              <select
                className="input-field !w-auto min-w-[170px] !py-2 !text-xs"
                value={operatorFilter}
                onChange={(e) => setOperatorFilter(e.target.value)}
              >
                <option value="all">همه اپراتورها</option>
                <option value="unassigned">بدون اپراتور (صف)</option>
                {operators.map((op) => (
                  <option key={op.id} value={String(op.id)}>
                    {op.displayName}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button type="button" className="btn-secondary !py-2 !text-xs" onClick={loadOrders}>
              <RefreshCw className="w-3.5 h-3.5" />
              <span>بروزرسانی</span>
            </button>
            {isAdmin && (
              <>
                <button
                  type="button"
                  className="btn-secondary !py-2 !text-xs"
                  disabled={autoBusy}
                  onClick={handleAutoDispatch}
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>{autoBusy ? 'در حال تخصیص...' : 'تخصیص خودکار صف'}</span>
                </button>
                <button
                  type="button"
                  className="btn-primary !py-2 !text-xs"
                  onClick={() => setCreateOpen(true)}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>ثبت سفارش جدید</span>
                </button>
              </>
            )}
          </div>
        </div>

        <div
          className="flex items-center gap-1 p-1 rounded-lg overflow-x-auto"
          style={{ backgroundColor: 'var(--surface-variant)' }}
        >
          {[
            ['all', 'همه وضعیت‌ها'],
            ['pending', 'در انتظار'],
            ['reviewing', 'بررسی مدارک'],
            ['in_progress', 'در حال انجام'],
            ['completed', 'تکمیل‌شده'],
            ['failed_all', 'ناموفق / لغو'],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setStatusFilter(key)}
              className="px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap transition-colors"
              style={{
                backgroundColor: statusFilter === key ? 'var(--surface)' : 'transparent',
                color: statusFilter === key ? 'var(--text)' : 'var(--text-secondary)',
                boxShadow: statusFilter === key ? 'var(--shadow-sm)' : 'none',
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="surface-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>کد پیگیری</th>
                <th>خدمت و تاریخ</th>
                <th>مشتری</th>
                {isAdmin && <th>اپراتور مسئول</th>}
                <th>مبلغ / هزینه اصلی</th>
                <th>{isAdmin ? 'پورسانت / سود دفتر' : 'سهم شما'}</th>
                <th>وضعیت</th>
                <th>عملیات</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={isAdmin ? 8 : 7} className="text-center py-10 text-xs" style={{ color: 'var(--text-muted)' }}>
                    در حال بارگذاری سفارش‌ها...
                  </td>
                </tr>
              ) : orders.length === 0 ? (
                <tr>
                  <td colSpan={isAdmin ? 8 : 7} className="text-center py-10 text-xs" style={{ color: 'var(--text-muted)' }}>
                    سفارشی مطابق فیلتر انتخاب‌شده یافت نشد.
                  </td>
                </tr>
              ) : (
                orders.map((o) => {
                  const meta = STATUS_META[o.status_code] || STATUS_META.pending;
                  return (
                    <tr key={o.id}>
                      <td>
                        <div className="font-mono-num font-semibold" dir="ltr">
                          {o.tracking_code}
                        </div>
                        {o.duration_minutes ? (
                          <div className="text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                            {formatDurationMinutes(o.duration_minutes)}
                          </div>
                        ) : null}
                      </td>
                      <td>
                        <div className="font-medium max-w-[230px] truncate" style={{ color: 'var(--text)' }}>
                          {o.service_title}
                        </div>
                        <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          {formatDateTimeFa(o.created_at)}
                        </div>
                      </td>
                      <td>
                        <div>{o.user_name || '—'}</div>
                        <div className="text-[11px] font-mono-num" dir="ltr" style={{ color: 'var(--text-muted)', textAlign: 'right' }}>
                          {o.user_phone}
                        </div>
                      </td>
                      {isAdmin && (
                        <td>
                          <span
                            className="text-xs font-medium"
                            style={{ color: o.assigned_operator_name ? 'var(--text)' : '#D97706' }}
                          >
                            {o.assigned_operator_name || 'تخصیص داده نشده'}
                          </span>
                        </td>
                      )}
                      <td className="font-mono-num text-xs">
                        <div>{formatToman(o.fee_toman)}</div>
                        <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          هزینه: {formatToman(o.base_cost_toman)}
                        </div>
                      </td>
                      <td className="font-mono-num text-xs">
                        <div style={{ color: '#0F9F72', fontWeight: 600 }}>
                          {formatToman(o.operator_commission_toman)}
                        </div>
                        {isAdmin && (
                          <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                            دفتر: {formatToman(o.office_net_profit_toman)}
                          </div>
                        )}
                      </td>
                      <td>
                        <div className="text-xs font-semibold" style={{ color: meta.color }}>
                          {meta.label}
                        </div>
                        {o.settlement_status === 'settled' && (
                          <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                            تسویه‌شده
                          </div>
                        )}
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn-secondary !py-1.5 !px-3 !text-xs"
                          onClick={() => onOpenOrder(o.id)}
                        >
                          {isAdmin ? 'مدیریت و انتقال' : 'بررسی و پاسخ'}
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

      {createOpen && (
        <CreateOrderModal
          services={services}
          operators={operators}
          onClose={() => setCreateOpen(false)}
          onCreated={async (tracking) => {
            setCreateOpen(false);
            onToast(`سفارش ${tracking} با موفقیت ثبت شد.`);
            await loadOrders();
            onRefreshDashboard();
          }}
          onError={(msg) => onToast(msg, true)}
        />
      )}
    </div>
  );
}

function CreateOrderModal({
  services,
  operators,
  onClose,
  onCreated,
  onError,
}: {
  services: ServiceRecord[];
  operators: OperatorMetrics[];
  onClose: () => void;
  onCreated: (tracking: string) => void;
  onError: (msg: string) => void;
}) {
  const [serviceId, setServiceId] = useState(services[0]?.id || '');
  const selectedSrv = services.find((s) => s.id === serviceId);
  const [userName, setUserName] = useState('');
  const [userPhone, setUserPhone] = useState('');
  const [feeToman, setFeeToman] = useState(selectedSrv?.feeToman || 50000);
  const [baseCostToman, setBaseCostToman] = useState(selectedSrv?.baseCostToman || 15000);
  const [assignMode, setAssignMode] = useState<'auto' | 'manual' | 'none'>('auto');
  const [operatorId, setOperatorId] = useState(String(operators[0]?.id || ''));
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  return (
    <Modal open onClose={onClose} title="ثبت سفارش جدید" subtitle="ثبت سفارش حضوری یا تلفنی همراه با محاسبه هزینه و تخصیص" maxWidth="max-w-lg">
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setSaving(true);
          try {
            const res = await apiFetch<{ ok: boolean; order: OrderRecord }>('admin/orders/create', {
              method: 'POST',
              body: {
                serviceId,
                userName: userName.trim(),
                userPhone: userPhone.trim(),
                feeToman: Number(feeToman) || 0,
                baseCostToman: Number(baseCostToman) || 0,
                assignMode,
                operatorId: assignMode === 'manual' ? Number(operatorId) || null : null,
                notes: notes.trim(),
              },
            });
            onCreated(res.order.tracking_code);
          } catch (err) {
            onError(err instanceof Error ? err.message : 'خطا در ثبت سفارش');
          } finally {
            setSaving(false);
          }
        }}
      >
        <div>
          <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
            انتخاب خدمت
          </label>
          <select
            className="input-field"
            value={serviceId}
            onChange={(e) => {
              const id = e.target.value;
              setServiceId(id);
              const srv = services.find((s) => s.id === id);
              if (srv) {
                setFeeToman(srv.feeToman || 50000);
                setBaseCostToman(srv.baseCostToman || 0);
              }
            }}
          >
            {services.map((s) => (
              <option key={s.id} value={s.id}>
                {s.titleFa}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
              نام مشتری
            </label>
            <input className="input-field" value={userName} onChange={(e) => setUserName(e.target.value)} required />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
              شماره موبایل
            </label>
            <input
              className="input-field font-mono-num text-left"
              dir="ltr"
              value={userPhone}
              onChange={(e) => setUserPhone(e.target.value)}
              placeholder="0912..."
              required
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
              مبلغ دریافتی از مشتری (تومان)
            </label>
            <input
              type="number"
              min={0}
              className="input-field font-mono-num"
              value={feeToman}
              onChange={(e) => setFeeToman(Number(e.target.value))}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
              هزینه اصلی کار (تومان)
            </label>
            <input
              type="number"
              min={0}
              className="input-field font-mono-num"
              value={baseCostToman}
              onChange={(e) => setBaseCostToman(Number(e.target.value))}
            />
          </div>
        </div>

        <div className="space-y-2">
          <label className="block text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
            روش تخصیص به اپراتور
          </label>
          <select
            className="input-field"
            value={assignMode}
            onChange={(e) => setAssignMode(e.target.value as 'auto' | 'manual' | 'none')}
          >
            <option value="auto">تخصیص خودکار به بهترین اپراتور پیشنهادی</option>
            <option value="manual">انتخاب دستی اپراتور</option>
            <option value="none">قرار گرفتن در صف انتظار</option>
          </select>
          {assignMode === 'manual' && (
            <select
              className="input-field"
              value={operatorId}
              onChange={(e) => setOperatorId(e.target.value)}
            >
              {operators.map((op) => (
                <option key={op.id} value={String(op.id)}>
                  {op.displayName} ({OPERATOR_STATE_META[op.state].label})
                </option>
              ))}
            </select>
          )}
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
            توضیحات سفارش
          </label>
          <textarea
            className="input-field min-h-[70px]"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>

        <div className="flex items-center justify-end gap-3 pt-3" style={{ borderTop: '1px solid var(--border)' }}>
          <button type="button" className="btn-secondary" onClick={onClose}>
            انصراف
          </button>
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving ? 'در حال ثبت...' : 'ثبت سفارش'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function OrderDetailModal({
  orderId,
  session,
  operators,
  onClose,
  onUpdated,
  onToast,
}: {
  orderId: number;
  session: AuthSession;
  operators: OperatorMetrics[];
  onClose: () => void;
  onUpdated: () => void;
  onToast: (msg: string, isError?: boolean) => void;
}) {
  const isAdmin = session.role === 'super_admin';
  const [order, setOrder] = useState<OrderRecord | null>(null);
  const [messages, setMessages] = useState<OrderMessageRecord[]>([]);
  const [recs, setRecs] = useState<DispatchRecommendation[]>([]);
  const [loading, setLoading] = useState(true);

  const [status, setStatus] = useState('pending');
  const [estMin, setEstMin] = useState(30);
  const [feeToman, setFeeToman] = useState(0);
  const [baseCostToman, setBaseCostToman] = useState(0);
  const [adminNote, setAdminNote] = useState('');
  const [replyMessage, setReplyMessage] = useState('');

  const [targetOpId, setTargetOpId] = useState('');
  const [transferNote, setTransferNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [transferring, setTransferring] = useState(false);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{
        ok: boolean;
        order: OrderRecord;
        messages: OrderMessageRecord[];
        recommendations: DispatchRecommendation[];
      }>('admin/order-detail', { query: { id: orderId } });
      setOrder(res.order);
      setMessages(res.messages || []);
      setRecs(res.recommendations || []);
      setStatus(res.order.status_code);
      setEstMin(res.order.estimated_minutes || 30);
      setFeeToman(res.order.fee_toman);
      setBaseCostToman(res.order.base_cost_toman);
      setAdminNote(res.order.admin_note || '');
      setTargetOpId(res.order.assigned_operator_id ? String(res.order.assigned_operator_id) : '');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'خطا در دریافت جزئیات سفارش', true);
      onClose();
    } finally {
      setLoading(false);
    }
  }, [orderId, onClose, onToast]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  let submittedFields: Record<string, string> = {};
  if (order) {
    try {
      submittedFields = JSON.parse(order.submitted_fields_json || '{}');
    } catch {
      submittedFields = {};
    }
  }

  async function handleTransfer(overrideOpId?: number | null, customNote?: string) {
    if (!order) return;
    setTransferring(true);
    try {
      const opVal =
        overrideOpId !== undefined
          ? overrideOpId
          : targetOpId === ''
            ? null
            : Number(targetOpId);
      await apiFetch('admin/orders/assign', {
        method: 'POST',
        body: {
          orderId: order.id,
          operatorId: opVal,
          note: customNote || transferNote.trim(),
        },
      });
      setTransferNote('');
      onToast('انتقال سفارش با موفقیت انجام و ثبت شد.');
      await loadDetail();
      onUpdated();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'خطا در انتقال سفارش', true);
    } finally {
      setTransferring(false);
    }
  }

  async function handleSaveOrder() {
    if (!order) return;
    setSaving(true);
    try {
      await apiFetch('admin/orders', {
        method: 'PATCH',
        body: {
          id: order.id,
          status,
          estimatedMinutes: Number(estMin) || 30,
          adminNote: adminNote.trim(),
          replyMessage: replyMessage.trim(),
          feeToman: isAdmin && order.settlement_status !== 'settled' ? Number(feeToman) : undefined,
          baseCostToman: isAdmin && order.settlement_status !== 'settled' ? Number(baseCostToman) : undefined,
        },
      });
      setReplyMessage('');
      onToast('تغییرات سفارش ذخیره شد.');
      await loadDetail();
      onUpdated();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'خطا در ذخیره تغییرات', true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={order ? `سفارش ${order.tracking_code}` : 'بارگذاری سفارش'}
      subtitle={order ? `${order.service_title} · ${order.user_name || order.user_phone}` : undefined}
      maxWidth="max-w-4xl"
    >
      {loading || !order ? (
        <div className="py-16 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
          در حال بارگذاری جزئیات...
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Right column: Details, financial breakdown, controls */}
          <div className="lg:col-span-7 space-y-5">
            {/* Financial summary */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 rounded-xl" style={{ backgroundColor: 'var(--surface-variant)', border: '1px solid var(--border)' }}>
              <div>
                <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>مبلغ کل</div>
                <div className="text-xs font-mono-num font-bold mt-1">{formatToman(order.fee_toman)}</div>
              </div>
              <div>
                <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>هزینه اصلی</div>
                <div className="text-xs font-mono-num font-bold mt-1">{formatToman(order.base_cost_toman)}</div>
              </div>
              <div>
                <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>سهم اپراتور</div>
                <div className="text-xs font-mono-num font-bold mt-1" style={{ color: '#0F9F72' }}>
                  {formatToman(order.operator_commission_toman)}
                </div>
              </div>
              {isAdmin && (
                <div>
                  <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>سود خالص دفتر</div>
                  <div className="text-xs font-mono-num font-bold mt-1" style={{ color: '#1668F3' }}>
                    {formatToman(order.office_net_profit_toman)}
                  </div>
                </div>
              )}
              <div className="col-span-2 sm:col-span-4 text-[11px] pt-2" style={{ borderTop: '1px solid var(--border)', color: 'var(--text-secondary)' }}>
                قاعده محاسبه: {order.commission_rule_label} · وضعیت تسویه: {order.settlement_status === 'settled' ? 'تسویه‌شده' : 'تسویه‌نشده'}
              </div>
            </div>

            {/* Form fields submitted by user */}
            <div>
              <h4 className="text-xs font-bold mb-2" style={{ color: 'var(--text)' }}>
                اطلاعات ارسالی مشتری
              </h4>
              <div className="surface-subtle px-4 py-2">
                {Object.keys(submittedFields).length === 0 ? (
                  <div className="text-xs py-2" style={{ color: 'var(--text-muted)' }}>
                    فیلد اختصاصی ارسال نشده است.
                  </div>
                ) : (
                  Object.entries(submittedFields).map(([k, v]) => (
                    <div
                      key={k}
                      className="flex items-center justify-between py-2 text-xs"
                      style={{ borderBottom: '1px solid var(--border)' }}
                    >
                      <span style={{ color: 'var(--text-secondary)' }}>{k}</span>
                      <span className="font-semibold">{v === 'true' ? 'تأیید شده' : v}</span>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Order Status & Financial Override */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                  وضعیت سفارش
                </label>
                <select className="input-field" value={status} onChange={(e) => setStatus(e.target.value)}>
                  {Object.entries(STATUS_META).map(([k, m]) => (
                    <option key={k} value={k}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                  زمان تخمینی انجام (دقیقه)
                </label>
                <input
                  type="number"
                  min={1}
                  className="input-field font-mono-num"
                  value={estMin}
                  onChange={(e) => setEstMin(Number(e.target.value))}
                />
              </div>
              {isAdmin && order.settlement_status !== 'settled' && (
                <>
                  <div>
                    <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                      اصلاح مبلغ کل (تومان)
                    </label>
                    <input
                      type="number"
                      min={0}
                      className="input-field font-mono-num"
                      value={feeToman}
                      onChange={(e) => setFeeToman(Number(e.target.value))}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                      اصلاح هزینه اصلی کار (تومان)
                    </label>
                    <input
                      type="number"
                      min={0}
                      className="input-field font-mono-num"
                      value={baseCostToman}
                      onChange={(e) => setBaseCostToman(Number(e.target.value))}
                    />
                  </div>
                </>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                یادداشت داخلی
              </label>
              <input
                className="input-field"
                value={adminNote}
                onChange={(e) => setAdminNote(e.target.value)}
                placeholder="یادداشت برای تیم پشتیبانی..."
              />
            </div>

            {/* Chat history */}
            <div>
              <h4 className="text-xs font-bold mb-2" style={{ color: 'var(--text)' }}>
                گفتگوی سفارش
              </h4>
              <div
                className="rounded-xl p-3 max-h-[200px] overflow-y-auto space-y-2 mb-3"
                style={{ backgroundColor: 'var(--surface-variant)', border: '1px solid var(--border)' }}
              >
                {messages.length === 0 ? (
                  <div className="text-xs text-center py-4" style={{ color: 'var(--text-muted)' }}>
                    پیامی ثبت نشده است.
                  </div>
                ) : (
                  messages.map((m) => (
                    <div
                      key={m.id}
                      className={`p-2.5 rounded-lg text-xs max-w-[88%] ${
                        m.is_from_user ? 'ml-auto' : 'mr-auto'
                      }`}
                      style={{
                        backgroundColor: m.is_from_user ? 'var(--surface)' : 'var(--active-nav)',
                        border: '1px solid var(--border)',
                        color: 'var(--text)',
                      }}
                    >
                      <div className="text-[10px] mb-1 flex items-center justify-between gap-3" style={{ color: 'var(--text-muted)' }}>
                        <span>{m.sender_name || (m.is_from_user ? 'مشتری' : 'پشتیبانی')}</span>
                        <span className="font-mono-num">{formatDateTimeFa(m.created_at)}</span>
                      </div>
                      <div className="leading-6">{m.message_text}</div>
                    </div>
                  ))
                )}
              </div>
              <textarea
                className="input-field min-h-[68px]"
                placeholder="نوشتن پاسخ جدید برای مشتری..."
                value={replyMessage}
                onChange={(e) => setReplyMessage(e.target.value)}
              />
            </div>

            <div className="flex items-center justify-end gap-3">
              <button type="button" className="btn-secondary" onClick={onClose}>
                بستن
              </button>
              <button type="button" className="btn-primary" disabled={saving} onClick={handleSaveOrder}>
                <Send className="w-3.5 h-3.5" />
                <span>{saving ? 'در حال ذخیره...' : 'ذخیره وضعیت و پیام'}</span>
              </button>
            </div>
          </div>

          {/* Left column: Admin assignment/transfer + smart recs + audit trail */}
          <div className="lg:col-span-5 space-y-4">
            {isAdmin && (
              <div className="surface-subtle p-4 space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold" style={{ color: 'var(--text)' }}>
                  <ArrowLeftRight className="w-4 h-4" />
                  <span>انتقال و تخصیص بین اپراتورها</span>
                </div>
                <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                  اپراتور فعلی: <strong>{order.assigned_operator_name || 'بدون اپراتور (صف انتظار)'}</strong>
                </div>

                <select
                  className="input-field !text-xs"
                  value={targetOpId}
                  onChange={(e) => setTargetOpId(e.target.value)}
                >
                  <option value="">بازگشت به صف انتظار</option>
                  {operators.map((op) => (
                    <option key={op.id} value={String(op.id)}>
                      {op.displayName} ({OPERATOR_STATE_META[op.state].label})
                    </option>
                  ))}
                </select>
                <input
                  className="input-field !text-xs"
                  placeholder="علت انتقال (اختیاری)..."
                  value={transferNote}
                  onChange={(e) => setTransferNote(e.target.value)}
                />
                <button
                  type="button"
                  className="btn-primary w-full !text-xs"
                  disabled={transferring}
                  onClick={() => handleTransfer()}
                >
                  {transferring ? 'در حال انتقال...' : 'ثبت انتقال سفارش'}
                </button>
              </div>
            )}

            {isAdmin && recs.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-bold" style={{ color: 'var(--text)' }}>
                  پیشنهاد هوشمند برای این سفارش
                </h4>
                <div className="space-y-2">
                  {recs.slice(0, 3).map((rec, idx) => (
                    <div
                      key={rec.operatorId}
                      className="p-3 rounded-xl text-xs space-y-1.5"
                      style={{
                        border: `1px solid ${idx === 0 ? 'var(--arsam-mint)' : 'var(--border)'}`,
                        backgroundColor: 'var(--surface)',
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold" style={{ color: 'var(--text)' }}>
                          {toFa(idx + 1)}. {rec.displayName}
                        </span>
                        <span className="font-mono-num font-bold" style={{ color: idx === 0 ? '#0F9F72' : '#1668F3' }}>
                          {toFa(rec.score)} / ۱۰۰
                        </span>
                      </div>
                      <div className="text-[11px] leading-5" style={{ color: 'var(--text-secondary)' }}>
                        {rec.reasons.join(' · ')}
                      </div>
                      {order.assigned_operator_id !== rec.operatorId && (
                        <button
                          type="button"
                          className="btn-secondary !py-1 !px-2.5 !text-[11px] mt-1"
                          disabled={transferring}
                          onClick={() =>
                            handleTransfer(rec.operatorId, `انتقال طبق پیشنهاد هوشمند (امتیاز ${rec.score})`)
                          }
                        >
                          واگذاری به {rec.displayName}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Transfer audit history */}
            <div>
              <h4 className="text-xs font-bold mb-2" style={{ color: 'var(--text)' }}>
                تاریخچه تخصیص و انتقال
              </h4>
              <div className="space-y-2">
                {(order.assignment_history || []).length === 0 ? (
                  <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    هنوز انتقالی ثبت نشده است.
                  </div>
                ) : (
                  order.assignment_history
                    .slice()
                    .reverse()
                    .map((h, i) => (
                      <div
                        key={`${h.at}-${i}`}
                        className="text-[11px] pb-2"
                        style={{ borderBottom: '1px solid var(--border)', color: 'var(--text-secondary)' }}
                      >
                        <div className="font-medium" style={{ color: 'var(--text)' }}>
                          {h.fromOperatorName} ← {h.toOperatorName}
                        </div>
                        <div className="mt-0.5">
                          توسط {h.byAdminName} · {formatDateTimeFa(h.at)}
                        </div>
                        {h.note && <div style={{ color: 'var(--text-muted)' }}>{h.note}</div>}
                      </div>
                    ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
