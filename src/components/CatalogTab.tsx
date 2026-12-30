import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Camera,
  CheckSquare,
  Edit3,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { apiFetch, formatToman, toFa } from '../lib/api';
import { ArsamIcon, COLOR_SWATCHES, FIELD_TYPES, ICON_PACK } from '../lib/icons';
import type {
  CatalogPayload,
  CategoryRecord,
  FormFieldRecord,
  OfferRecord,
  ServiceRecord,
} from '../types';
import { ConfirmDialog, Modal } from './Modal';

export function CategoriesTab({
  catalog,
  onRefresh,
  onToast,
}: {
  catalog: CatalogPayload;
  onRefresh: () => void;
  onToast: (msg: string, isError?: boolean) => void;
}) {
  const [editing, setEditing] = useState<CategoryRecord | null | 'new'>(null);
  const [deleting, setDeleting] = useState<CategoryRecord | null>(null);
  const [busy, setBusy] = useState(false);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
          هر تغییر در دسته‌بندی‌ها و آیکون‌ها بلافاصله نسخه کاتالوگ اپلیکیشن اندروید را افزایش می‌دهد.
        </p>
        <button type="button" className="btn-primary" onClick={() => setEditing('new')}>
          <Plus className="w-4 h-4" />
          <span>افزودن دسته‌بندی</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {catalog.categories.map((c) => {
          const count = catalog.services.filter((s) => s.categoryId === c.id).length;
          return (
            <div key={c.id} className="surface-card p-5 flex flex-col gap-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
                    style={{ backgroundColor: `${c.colorHex}1F`, color: c.colorHex }}
                  >
                    <ArsamIcon iconKey={c.iconKey} className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-bold text-sm truncate" style={{ color: 'var(--text)' }}>
                      {c.titleFa}
                    </div>
                    <div className="text-xs mt-0.5 tabular-nums" style={{ color: 'var(--text-muted)' }}>
                      {c.shortTitleFa} · {toFa(count)} خدمت · {c.isActive ? 'فعال' : 'مخفی'}
                    </div>
                  </div>
                </div>
              </div>
              <p className="text-xs leading-6 min-h-[36px]" style={{ color: 'var(--text-secondary)' }}>
                {c.subtitleFa}
              </p>
              <div className="flex items-center gap-2 pt-2" style={{ borderTop: '1px solid var(--border)' }}>
                <button
                  type="button"
                  className="btn-secondary !py-1.5 !px-3 !text-xs flex-1"
                  onClick={() => setEditing(c)}
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>ویرایش</span>
                </button>
                <button
                  type="button"
                  className="btn-danger !py-1.5 !px-3 !text-xs"
                  onClick={() => setDeleting(c)}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {editing && (
        <CategoryModal
          existing={editing === 'new' ? null : editing}
          defaultSort={catalog.categories.length + 1}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            onToast('دسته‌بندی ذخیره و با کاتالوگ همگام‌سازی شد.');
            onRefresh();
          }}
          onError={(msg) => onToast(msg, true)}
        />
      )}

      <ConfirmDialog
        open={Boolean(deleting)}
        title="حذف دسته‌بندی"
        message={
          deleting
            ? `آیا از حذف دسته‌بندی «${deleting.titleFa}» و خدمات زیرمجموعه آن اطمینان دارید؟`
            : ''
        }
        loading={busy}
        onCancel={() => setDeleting(null)}
        onConfirm={async () => {
          if (!deleting) return;
          setBusy(true);
          try {
            await apiFetch('admin/categories', { method: 'DELETE', body: { id: deleting.id } });
            onToast('دسته‌بندی حذف شد.');
            setDeleting(null);
            onRefresh();
          } catch (err) {
            onToast(err instanceof Error ? err.message : 'خطا در حذف', true);
          } finally {
            setBusy(false);
          }
        }}
      />
    </div>
  );
}

function CategoryModal({
  existing,
  defaultSort,
  onClose,
  onSaved,
  onError,
}: {
  existing: CategoryRecord | null;
  defaultSort: number;
  onClose: () => void;
  onSaved: () => void;
  onError: (msg: string) => void;
}) {
  const [titleFa, setTitleFa] = useState(existing?.titleFa || '');
  const [shortTitleFa, setShortTitleFa] = useState(existing?.shortTitleFa || '');
  const [subtitleFa, setSubtitleFa] = useState(existing?.subtitleFa || '');
  const [sortOrder, setSortOrder] = useState(existing?.sortOrder ?? defaultSort);
  const [iconKey, setIconKey] = useState(existing?.iconKey || 'doc');
  const [colorHex, setColorHex] = useState(existing?.colorHex || '#1668F3');
  const [isActive, setIsActive] = useState(existing ? existing.isActive : true);
  const [saving, setSaving] = useState(false);

  return (
    <Modal open onClose={onClose} title={existing ? 'ویرایش دسته‌بندی' : 'افزودن دسته‌بندی جدید'} maxWidth="max-w-2xl">
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setSaving(true);
          try {
            await apiFetch('admin/categories', {
              method: 'POST',
              body: {
                id: existing?.id || `cat_${Date.now().toString(36)}`,
                titleFa: titleFa.trim(),
                shortTitleFa: shortTitleFa.trim() || titleFa.trim(),
                subtitleFa: subtitleFa.trim(),
                sortOrder: Number(sortOrder) || 0,
                iconKey,
                colorHex,
                isActive,
              },
            });
            onSaved();
          } catch (err) {
            onError(err instanceof Error ? err.message : 'خطا در ذخیره');
          } finally {
            setSaving(false);
          }
        }}
      >
        <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
          <div className="md:col-span-8 space-y-3">
            <div>
              <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>نام کامل</label>
              <input className="input-field" value={titleFa} onChange={(e) => setTitleFa(e.target.value)} required />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2">
                <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>نام کوتاه</label>
                <input className="input-field" value={shortTitleFa} onChange={(e) => setShortTitleFa(e.target.value)} />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>ترتیب</label>
                <input type="number" className="input-field font-mono-num" value={sortOrder} onChange={(e) => setSortOrder(Number(e.target.value))} />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>توضیح کوتاه</label>
              <input className="input-field" value={subtitleFa} onChange={(e) => setSubtitleFa(e.target.value)} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-2" style={{ color: 'var(--text-secondary)' }}>انتخاب آیکون</label>
              <div className="grid grid-cols-7 gap-1.5">
                {ICON_PACK.map((item) => {
                  const selected = iconKey === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      title={item.label}
                      onClick={() => setIconKey(item.key)}
                      className="h-9 rounded-lg border flex items-center justify-center transition-colors"
                      style={{
                        backgroundColor: selected ? 'var(--active-nav)' : 'var(--surface)',
                        borderColor: selected ? 'var(--arsam-blue)' : 'var(--border)',
                        color: selected ? 'var(--active-nav-text)' : 'var(--text-secondary)',
                      }}
                    >
                      <item.Icon className="w-4 h-4" />
                    </button>
                  );
                })}
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-2" style={{ color: 'var(--text-secondary)' }}>رنگ شاخص</label>
              <div className="flex flex-wrap gap-2">
                {COLOR_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    aria-label={hex}
                    onClick={() => setColorHex(hex)}
                    className="w-7 h-7 rounded-full transition-transform"
                    style={{
                      backgroundColor: hex,
                      outline: colorHex.toUpperCase() === hex.toUpperCase() ? '2px solid var(--text)' : 'none',
                      outlineOffset: 2,
                    }}
                  />
                ))}
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs cursor-pointer pt-1">
              <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
              نمایش فعال در اپلیکیشن
            </label>
          </div>

          <div className="md:col-span-4 flex flex-col items-center justify-center surface-subtle p-5 text-center">
            <div className="text-[11px] mb-4" style={{ color: 'var(--text-muted)' }}>پیش‌نمایش کاشی در اپلیکیشن</div>
            <div
              className="w-20 h-20 rounded-2xl flex items-center justify-center mb-3"
              style={{ backgroundColor: `${colorHex}1F`, color: colorHex, border: `1px solid ${colorHex}44` }}
            >
              <ArsamIcon iconKey={iconKey} className="w-9 h-9" />
            </div>
            <div className="font-bold text-sm" style={{ color: 'var(--text)' }}>
              {shortTitleFa || titleFa || 'دسته‌بندی'}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 pt-4" style={{ borderTop: '1px solid var(--border)' }}>
          <button type="button" className="btn-secondary" onClick={onClose}>انصراف</button>
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving ? 'در حال ذخیره...' : 'ذخیره دسته‌بندی'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function ServicesTab({
  catalog,
  onRefresh,
  onToast,
}: {
  catalog: CatalogPayload;
  onRefresh: () => void;
  onToast: (msg: string, isError?: boolean) => void;
}) {
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('all');
  const [editing, setEditing] = useState<ServiceRecord | null | 'new'>(null);
  const [deleting, setDeleting] = useState<ServiceRecord | null>(null);
  const [busy, setBusy] = useState(false);

  const filtered = catalog.services.filter((s) => {
    if (catFilter !== 'all' && s.categoryId !== catFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return s.titleFa.toLowerCase().includes(q) || s.shortTitleFa.toLowerCase().includes(q);
    }
    return true;
  });

  return (
    <div className="space-y-5">
      <div className="surface-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[240px]">
          <div className="relative flex-1 max-w-xs min-w-[200px]">
            <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-muted)' }} />
            <input
              className="input-field pr-9 !py-2 !text-xs"
              placeholder="جستجوی خدمت..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select
            className="input-field !w-auto min-w-[180px] !py-2 !text-xs"
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value)}
          >
            <option value="all">همه دسته‌ها ({toFa(catalog.services.length)})</option>
            {catalog.categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.titleFa}
              </option>
            ))}
          </select>
        </div>

        <button type="button" className="btn-primary !text-xs" onClick={() => setEditing('new')}>
          <Plus className="w-4 h-4" />
          <span>افزودن خدمت و فرم اختصاصی</span>
        </button>
      </div>

      <div className="surface-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>خدمت</th>
                <th>تعرفه مشتری</th>
                <th>هزینه اصلی کار</th>
                <th>روش اجرا</th>
                <th>فرم و مدارک</th>
                <th>عملیات</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-10 text-xs" style={{ color: 'var(--text-muted)' }}>
                    خدمتی مطابق فیلتر یافت نشد.
                  </td>
                </tr>
              ) : (
                filtered.map((s) => {
                  const cat = catalog.categories.find((c) => c.id === s.categoryId);
                  return (
                    <tr key={s.id}>
                      <td>
                        <div className="flex items-center gap-3">
                          <div
                            className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
                            style={{ backgroundColor: `${s.accentHex}1F`, color: s.accentHex }}
                          >
                            <ArsamIcon iconKey={s.iconKey || cat?.iconKey || 'doc'} className="w-4 h-4" />
                          </div>
                          <div>
                            <div className="font-semibold" style={{ color: 'var(--text)' }}>
                              {s.titleFa}
                            </div>
                            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                              {cat?.shortTitleFa || s.categoryId} · {s.turnaroundFa}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="font-mono-num text-xs font-semibold">{formatToman(s.feeToman)}</td>
                      <td className="font-mono-num text-xs" style={{ color: 'var(--text-secondary)' }}>
                        {formatToman(s.baseCostToman)}
                      </td>
                      <td className="text-xs font-medium" style={{ color: s.isRemote ? '#0F9F72' : '#D97706' }}>
                        {s.isRemote ? 'غیرحضوری' : 'حضوری'}
                      </td>
                      <td className="text-xs tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                        {toFa(s.formFields.length)} فیلد · {toFa(s.requiredDocs.length)} مدرک
                      </td>
                      <td>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            className="btn-secondary !py-1.5 !px-3 !text-xs"
                            onClick={() => setEditing(s)}
                          >
                            ویرایش و فرم‌ساز
                          </button>
                          <button
                            type="button"
                            className="btn-danger !py-1.5 !px-2.5 !text-xs"
                            onClick={() => setDeleting(s)}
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

      {editing && (
        <ServiceModal
          existing={editing === 'new' ? null : editing}
          categories={catalog.categories}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            onToast('خدمت و فیلدهای فرم با موفقیت ذخیره شد.');
            onRefresh();
          }}
          onError={(msg) => onToast(msg, true)}
        />
      )}

      <ConfirmDialog
        open={Boolean(deleting)}
        title="حذف خدمت"
        message={deleting ? `آیا از حذف خدمت «${deleting.titleFa}» اطمینان دارید؟` : ''}
        loading={busy}
        onCancel={() => setDeleting(null)}
        onConfirm={async () => {
          if (!deleting) return;
          setBusy(true);
          try {
            await apiFetch('admin/services', { method: 'DELETE', body: { id: deleting.id } });
            onToast('خدمت حذف شد.');
            setDeleting(null);
            onRefresh();
          } catch (err) {
            onToast(err instanceof Error ? err.message : 'خطا در حذف', true);
          } finally {
            setBusy(false);
          }
        }}
      />
    </div>
  );
}

function ServiceModal({
  existing,
  categories,
  onClose,
  onSaved,
  onError,
}: {
  existing: ServiceRecord | null;
  categories: CategoryRecord[];
  onClose: () => void;
  onSaved: () => void;
  onError: (msg: string) => void;
}) {
  const [titleFa, setTitleFa] = useState(existing?.titleFa || '');
  const [shortTitleFa, setShortTitleFa] = useState(existing?.shortTitleFa || '');
  const [categoryId, setCategoryId] = useState(existing?.categoryId || categories[0]?.id || 'vehicle');
  const [descriptionFa, setDescriptionFa] = useState(existing?.descriptionFa || '');
  const [simpleTipFa, setSimpleTipFa] = useState(existing?.simpleTipFa || '');
  const [feeToman, setFeeToman] = useState(existing?.feeToman ?? 50000);
  const [baseCostToman, setBaseCostToman] = useState(existing?.baseCostToman ?? 15000);
  const [turnaroundFa, setTurnaroundFa] = useState(existing?.turnaroundFa || '۳۰ دقیقه');
  const [estimatedMinutes, setEstimatedMinutes] = useState(existing?.estimatedMinutes ?? 30);
  const [badgeTextFa, setBadgeTextFa] = useState(existing?.badgeTextFa || '');
  const [accentHex, setAccentHex] = useState(existing?.accentHex || '#1668F3');
  const [iconKey, setIconKey] = useState(existing?.iconKey || 'doc');
  const [isRemote, setIsRemote] = useState(existing ? existing.isRemote : true);
  const [isPopular, setIsPopular] = useState(Boolean(existing?.isPopular));
  const [isActive, setIsActive] = useState(existing ? existing.isActive : true);
  const [requiredDocs, setRequiredDocs] = useState<string[]>(existing?.requiredDocs || []);
  const [stepsFa, setStepsFa] = useState<string[]>(existing?.stepsFa || []);
  const [formFields, setFormFields] = useState<FormFieldRecord[]>(existing?.formFields || []);
  const [saving, setSaving] = useState(false);

  function moveField(idx: number, dir: -1 | 1) {
    const next = formFields.slice();
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    [next[idx], next[target]] = [next[target], next[idx]];
    setFormFields(next);
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={existing ? `ویرایش خدمت: ${existing.shortTitleFa}` : 'افزودن خدمت جدید و فرم‌ساز'}
      subtitle="همگام‌سازی خودکار با فرم پویا در اپلیکیشن اندروید و محاسبه هزینه پایه"
      maxWidth="max-w-5xl"
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setSaving(true);
          try {
            await apiFetch('admin/services', {
              method: 'POST',
              body: {
                id: existing?.id || `srv_${Date.now().toString(36)}`,
                categoryId,
                titleFa: titleFa.trim(),
                shortTitleFa: shortTitleFa.trim() || titleFa.trim(),
                descriptionFa: descriptionFa.trim(),
                simpleTipFa: simpleTipFa.trim(),
                feeToman: Number(feeToman) || 0,
                baseCostToman: Number(baseCostToman) || 0,
                turnaroundFa: turnaroundFa.trim(),
                estimatedMinutes: Number(estimatedMinutes) || 30,
                badgeTextFa: badgeTextFa.trim(),
                accentHex,
                iconKey,
                isRemote,
                isPopular,
                isActive,
                requiredDocs: requiredDocs.map((d) => d.trim()).filter(Boolean),
                stepsFa: stepsFa.map((st) => st.trim()).filter(Boolean),
                formFields,
                sortOrder: existing?.sortOrder || 0,
              },
            });
            onSaved();
          } catch (err) {
            onError(err instanceof Error ? err.message : 'خطا در ذخیره خدمت');
          } finally {
            setSaving(false);
          }
        }}
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>عنوان کامل خدمت</label>
                <input className="input-field" value={titleFa} onChange={(e) => setTitleFa(e.target.value)} required />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>عنوان کوتاه</label>
                <input className="input-field" value={shortTitleFa} onChange={(e) => setShortTitleFa(e.target.value)} />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>دسته‌بندی</label>
                <select className="input-field" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.titleFa}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>برچسب کوتاه (اختیاری)</label>
                <input className="input-field" value={badgeTextFa} onChange={(e) => setBadgeTextFa(e.target.value)} placeholder="مثلاً پرمتقاضی" />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>تعرفه مشتری (تومان)</label>
                <input type="number" min={0} className="input-field font-mono-num" value={feeToman} onChange={(e) => setFeeToman(Number(e.target.value))} />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>هزینه اصلی کار (تومان)</label>
                <input type="number" min={0} className="input-field font-mono-num" value={baseCostToman} onChange={(e) => setBaseCostToman(Number(e.target.value))} />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>متن زمان تحویل</label>
                <input className="input-field" value={turnaroundFa} onChange={(e) => setTurnaroundFa(e.target.value)} />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>زمان استاندارد (دقیقه)</label>
                <input type="number" min={5} className="input-field font-mono-num" value={estimatedMinutes} onChange={(e) => setEstimatedMinutes(Number(e.target.value))} />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>توضیحات</label>
              <textarea className="input-field min-h-[60px]" value={descriptionFa} onChange={(e) => setDescriptionFa(e.target.value)} />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>راهنمای ساده برای مشتری</label>
              <input className="input-field" value={simpleTipFa} onChange={(e) => setSimpleTipFa(e.target.value)} />
            </div>

            <div className="flex flex-wrap gap-5 text-xs">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={isRemote} onChange={(e) => setIsRemote(e.target.checked)} />
                انجام غیرحضوری
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={isPopular} onChange={(e) => setIsPopular(e.target.checked)} />
                خدمت پرمتقاضی
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
                فعال در اپلیکیشن
              </label>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-2" style={{ color: 'var(--text-secondary)' }}>رنگ شاخص</label>
              <div className="flex flex-wrap gap-2">
                {COLOR_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setAccentHex(hex)}
                    className="w-6 h-6 rounded-full"
                    style={{
                      backgroundColor: hex,
                      outline: accentHex.toUpperCase() === hex.toUpperCase() ? '2px solid var(--text)' : 'none',
                      outlineOffset: 2,
                    }}
                  />
                ))}
              </div>
            </div>

            {/* Required docs */}
            <div className="space-y-2 pt-3" style={{ borderTop: '1px solid var(--border)' }}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold">مدارک مورد نیاز</span>
                <button
                  type="button"
                  className="btn-secondary !py-1 !px-2.5 !text-xs"
                  onClick={() => setRequiredDocs([...requiredDocs, ''])}
                >
                  <Plus className="w-3.5 h-3.5" />
                  افزودن مدرک
                </button>
              </div>
              {requiredDocs.map((d, i) => (
                <div key={i} className="flex items-center gap-2">
                  <input
                    className="input-field !py-1.5 !text-xs"
                    value={d}
                    onChange={(e) => {
                      const next = requiredDocs.slice();
                      next[i] = e.target.value;
                      setRequiredDocs(next);
                    }}
                  />
                  <button
                    type="button"
                    className="btn-danger !py-1.5 !px-2"
                    onClick={() => setRequiredDocs(requiredDocs.filter((_, idx) => idx !== i))}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            {/* Steps */}
            <div className="space-y-2 pt-3" style={{ borderTop: '1px solid var(--border)' }}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold">مراحل انجام</span>
                <button
                  type="button"
                  className="btn-secondary !py-1 !px-2.5 !text-xs"
                  onClick={() => setStepsFa([...stepsFa, ''])}
                >
                  <Plus className="w-3.5 h-3.5" />
                  افزودن مرحله
                </button>
              </div>
              {stepsFa.map((st, i) => (
                <div key={i} className="flex items-center gap-2">
                  <span className="text-xs font-mono-num w-5 text-center" style={{ color: 'var(--text-muted)' }}>
                    {toFa(i + 1)}
                  </span>
                  <input
                    className="input-field !py-1.5 !text-xs"
                    value={st}
                    onChange={(e) => {
                      const next = stepsFa.slice();
                      next[i] = e.target.value;
                      setStepsFa(next);
                    }}
                  />
                  <button
                    type="button"
                    className="btn-danger !py-1.5 !px-2"
                    onClick={() => setStepsFa(stepsFa.filter((_, idx) => idx !== i))}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            {/* Dynamic Form Builder */}
            <div className="space-y-2.5 pt-3" style={{ borderTop: '1px solid var(--border)' }}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold">فیلدهای فرم‌ساز پویا</span>
                <button
                  type="button"
                  className="btn-primary !py-1.5 !px-3 !text-xs"
                  onClick={() =>
                    setFormFields([
                      ...formFields,
                      {
                        key: `field_${formFields.length + 1}`,
                        labelFa: 'فیلد جدید',
                        hintFa: '',
                        type: 'TEXT',
                        required: true,
                        options: [],
                      },
                    ])
                  }
                >
                  <Plus className="w-3.5 h-3.5" />
                  افزودن فیلد
                </button>
              </div>
              {formFields.map((f, i) => (
                <div key={i} className="surface-subtle p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                      فیلد {toFa(i + 1)}
                    </span>
                    <div className="flex items-center gap-1">
                      <button type="button" className="btn-secondary !p-1" onClick={() => moveField(i, -1)} aria-label="بالا">
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button type="button" className="btn-secondary !p-1" onClick={() => moveField(i, 1)} aria-label="پایین">
                        <ArrowDown className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        className="btn-danger !p-1"
                        onClick={() => setFormFields(formFields.filter((_, idx) => idx !== i))}
                        aria-label="حذف"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      className="input-field !py-1.5 !text-xs"
                      placeholder="عنوان نمایشی"
                      value={f.labelFa}
                      onChange={(e) => {
                        const next = formFields.slice();
                        next[i] = { ...f, labelFa: e.target.value };
                        setFormFields(next);
                      }}
                    />
                    <select
                      className="input-field !py-1.5 !text-xs"
                      value={f.type}
                      onChange={(e) => {
                        const next = formFields.slice();
                        next[i] = { ...f, type: e.target.value };
                        setFormFields(next);
                      }}
                    >
                      {FIELD_TYPES.map((t) => (
                        <option key={t.value} value={t.value}>{t.label}</option>
                      ))}
                    </select>
                    <input
                      className="input-field font-mono-num text-left !py-1.5 !text-xs"
                      dir="ltr"
                      placeholder="field_key"
                      value={f.key}
                      onChange={(e) => {
                        const next = formFields.slice();
                        next[i] = { ...f, key: e.target.value.replace(/[^a-zA-Z0-9_-]/g, '') };
                        setFormFields(next);
                      }}
                    />
                  </div>
                  <div className="flex items-center gap-3">
                    <input
                      className="input-field !py-1.5 !text-xs flex-1"
                      placeholder="راهنمای فیلد..."
                      value={f.hintFa}
                      onChange={(e) => {
                        const next = formFields.slice();
                        next[i] = { ...f, hintFa: e.target.value };
                        setFormFields(next);
                      }}
                    />
                    <label className="flex items-center gap-1.5 text-xs whitespace-nowrap cursor-pointer">
                      <input
                        type="checkbox"
                        checked={f.required}
                        onChange={(e) => {
                          const next = formFields.slice();
                          next[i] = { ...f, required: e.target.checked };
                          setFormFields(next);
                        }}
                      />
                      الزامی
                    </label>
                  </div>
                  {f.type === 'SELECT' && (
                    <input
                      className="input-field !py-1.5 !text-xs"
                      placeholder="گزینه‌ها با ویرگول انگلیسی (,) جدا شوند"
                      value={(f.options || []).join(', ')}
                      onChange={(e) => {
                        const next = formFields.slice();
                        next[i] = {
                          ...f,
                          options: e.target.value.split(',').map((x) => x.trim()).filter(Boolean),
                        };
                        setFormFields(next);
                      }}
                    />
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Live Mobile Preview */}
          <div className="lg:col-span-4">
            <div className="surface-subtle p-4 sticky top-4 space-y-3">
              <div className="text-[11px] font-semibold text-center" style={{ color: 'var(--text-muted)' }}>
                پیش‌نمایش فرم در اپلیکیشن اندروید
              </div>
              <div
                className="rounded-2xl p-4 space-y-3"
                style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}
              >
                <div className="flex items-center gap-3">
                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                    style={{ backgroundColor: `${accentHex}1F`, color: accentHex }}
                  >
                    <ArsamIcon iconKey={iconKey} className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate" style={{ color: 'var(--text)' }}>
                      {titleFa || 'عنوان خدمت'}
                    </div>
                    <div className="text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                      {isRemote ? 'غیرحضوری' : 'حضوری'} · {formatToman(feeToman)}
                    </div>
                  </div>
                </div>
                <div className="space-y-2 pt-2" style={{ borderTop: '1px solid var(--border)' }}>
                  {formFields.length === 0 ? (
                    <div className="text-[11px] text-center py-4" style={{ color: 'var(--text-muted)' }}>
                      هنوز فیلدی اضافه نشده است.
                    </div>
                  ) : (
                    formFields.map((f, i) => (
                      <div
                        key={i}
                        className="rounded-lg px-3 py-2 text-[11px]"
                        style={{
                          backgroundColor: 'var(--surface-variant)',
                          border: f.type === 'IMAGE' ? '1px dashed var(--border-strong)' : '1px solid var(--border)',
                        }}
                      >
                        {f.type === 'IMAGE' ? (
                          <div className="flex items-center justify-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
                            <Camera className="w-3.5 h-3.5" />
                            <span>{f.labelFa || 'آپلود تصویر'}{f.required ? ' *' : ''}</span>
                          </div>
                        ) : f.type === 'CHECKBOX' ? (
                          <div className="flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
                            <CheckSquare className="w-3.5 h-3.5" />
                            <span>{f.labelFa || 'تأیید'}{f.required ? ' *' : ''}</span>
                          </div>
                        ) : (
                          <div>
                            <div className="font-semibold" style={{ color: 'var(--text)' }}>
                              {f.labelFa || 'فیلد'}{f.required ? ' *' : ''}
                            </div>
                            <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                              {f.hintFa || f.type}
                            </div>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
              <div className="grid grid-cols-7 gap-1 pt-2">
                {ICON_PACK.slice(0, 14).map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    title={item.label}
                    onClick={() => setIconKey(item.key)}
                    className="h-8 rounded-lg border flex items-center justify-center"
                    style={{
                      backgroundColor: iconKey === item.key ? 'var(--active-nav)' : 'var(--surface)',
                      borderColor: iconKey === item.key ? 'var(--arsam-blue)' : 'var(--border)',
                      color: iconKey === item.key ? 'var(--active-nav-text)' : 'var(--text-secondary)',
                    }}
                  >
                    <item.Icon className="w-3.5 h-3.5" />
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 pt-5 mt-5" style={{ borderTop: '1px solid var(--border)' }}>
          <button type="button" className="btn-secondary" onClick={onClose}>انصراف</button>
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving ? 'در حال ذخیره...' : 'ذخیره خدمت و همگام‌سازی'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function OffersTab({
  catalog,
  onRefresh,
  onToast,
}: {
  catalog: CatalogPayload;
  onRefresh: () => void;
  onToast: (msg: string, isError?: boolean) => void;
}) {
  const [editing, setEditing] = useState<OfferRecord | null | 'new'>(null);
  const [deleting, setDeleting] = useState<OfferRecord | null>(null);
  const [busy, setBusy] = useState(false);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
          مدیریت بنرها و پیشنهادهای ویژه صفحه اصلی اپلیکیشن
        </p>
        <button type="button" className="btn-primary" onClick={() => setEditing('new')}>
          <Plus className="w-4 h-4" />
          <span>افزودن بنر جدید</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {catalog.featuredOffers.map((o) => (
          <div
            key={o.id}
            className="rounded-2xl p-6 text-white flex flex-col justify-between min-h-[180px]"
            style={{ background: `linear-gradient(135deg, ${o.colorHex}, ${o.accentHex})` }}
          >
            <div>
              <div className="text-[11px] font-semibold opacity-90">{o.badgeFa}</div>
              <h3 className="text-base font-bold mt-2">{o.titleFa}</h3>
              <p className="text-xs mt-1.5 opacity-90 leading-6">{o.subtitleFa}</p>
            </div>
            <div className="flex items-center gap-2 mt-5">
              <button
                type="button"
                className="px-3 py-1.5 rounded-lg text-xs font-semibold"
                style={{ backgroundColor: 'rgba(0,0,0,0.28)', color: '#FFFFFF' }}
                onClick={() => setEditing(o)}
              >
                ویرایش
              </button>
              <button
                type="button"
                className="px-3 py-1.5 rounded-lg text-xs font-semibold"
                style={{ backgroundColor: 'rgba(0,0,0,0.2)', color: '#FFFFFF' }}
                onClick={() => setDeleting(o)}
              >
                حذف
              </button>
            </div>
          </div>
        ))}
      </div>

      {editing && (
        <OfferModal
          existing={editing === 'new' ? null : editing}
          services={catalog.services}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            onToast('بنر با موفقیت ذخیره شد.');
            onRefresh();
          }}
          onError={(msg) => onToast(msg, true)}
        />
      )}

      <ConfirmDialog
        open={Boolean(deleting)}
        title="حذف بنر"
        message={deleting ? `آیا از حذف بنر «${deleting.titleFa}» اطمینان دارید؟` : ''}
        loading={busy}
        onCancel={() => setDeleting(null)}
        onConfirm={async () => {
          if (!deleting) return;
          setBusy(true);
          try {
            await apiFetch('admin/offers', { method: 'DELETE', body: { id: deleting.id } });
            onToast('بنر حذف شد.');
            setDeleting(null);
            onRefresh();
          } catch (err) {
            onToast(err instanceof Error ? err.message : 'خطا در حذف', true);
          } finally {
            setBusy(false);
          }
        }}
      />
    </div>
  );
}

function OfferModal({
  existing,
  services,
  onClose,
  onSaved,
  onError,
}: {
  existing: OfferRecord | null;
  services: ServiceRecord[];
  onClose: () => void;
  onSaved: () => void;
  onError: (msg: string) => void;
}) {
  const [badgeFa, setBadgeFa] = useState(existing?.badgeFa || 'پیشنهاد ویژه');
  const [titleFa, setTitleFa] = useState(existing?.titleFa || '');
  const [subtitleFa, setSubtitleFa] = useState(existing?.subtitleFa || '');
  const [buttonFa, setButtonFa] = useState(existing?.buttonFa || 'شروع سفارش');
  const [serviceId, setServiceId] = useState(existing?.serviceId || services[0]?.id || '');
  const [colorHex, setColorHex] = useState(existing?.colorHex || '#1668F3');
  const [accentHex, setAccentHex] = useState(existing?.accentHex || '#1FE0A1');
  const [saving, setSaving] = useState(false);

  return (
    <Modal open onClose={onClose} title={existing ? 'ویرایش بنر' : 'افزودن بنر جدید'} maxWidth="max-w-lg">
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setSaving(true);
          try {
            await apiFetch('admin/offers', {
              method: 'POST',
              body: {
                id: existing?.id || `offer_${Date.now().toString(36)}`,
                serviceId,
                badgeFa: badgeFa.trim(),
                titleFa: titleFa.trim(),
                subtitleFa: subtitleFa.trim(),
                buttonFa: buttonFa.trim(),
                colorHex,
                accentHex,
                imageKey: existing?.imageKey || 'car',
                sortOrder: existing?.sortOrder || 0,
                isActive: true,
              },
            });
            onSaved();
          } catch (err) {
            onError(err instanceof Error ? err.message : 'خطا در ذخیره بنر');
          } finally {
            setSaving(false);
          }
        }}
      >
        <div>
          <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>برچسب بالای بنر</label>
          <input className="input-field" value={badgeFa} onChange={(e) => setBadgeFa(e.target.value)} />
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>عنوان بنر</label>
          <input className="input-field" value={titleFa} onChange={(e) => setTitleFa(e.target.value)} required />
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>زیرعنوان</label>
          <input className="input-field" value={subtitleFa} onChange={(e) => setSubtitleFa(e.target.value)} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>متن دکمه</label>
            <input className="input-field" value={buttonFa} onChange={(e) => setButtonFa(e.target.value)} />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>خدمت مقصد</label>
            <select className="input-field" value={serviceId} onChange={(e) => setServiceId(e.target.value)}>
              {services.map((s) => (
                <option key={s.id} value={s.id}>{s.shortTitleFa}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>رنگ شروع</label>
            <input type="color" className="input-field !h-10 !p-1" value={colorHex} onChange={(e) => setColorHex(e.target.value.toUpperCase())} />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>رنگ پایان</label>
            <input type="color" className="input-field !h-10 !p-1" value={accentHex} onChange={(e) => setAccentHex(e.target.value.toUpperCase())} />
          </div>
        </div>
        <div className="flex items-center justify-end gap-3 pt-2">
          <button type="button" className="btn-secondary" onClick={onClose}>انصراف</button>
          <button type="submit" className="btn-primary" disabled={saving}>ذخیره بنر</button>
        </div>
      </form>
    </Modal>
  );
}
