import { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  Calculator,
  Download,
  FolderKanban,
  LayoutDashboard,
  Layers,
  LogOut,
  Megaphone,
  Menu,
  Moon,
  Package,
  RefreshCw,
  Settings,
  Sun,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { apiFetch, setCsrfToken, setUnauthorizedHandler, toFa } from './lib/api';
import { ArsamBrandMark } from './lib/icons';
import { LoginView } from './components/LoginView';
import { OverviewTab } from './components/OverviewTab';
import { OperatorsTab } from './components/OperatorsTab';
import { OrderDetailModal, OrdersTab } from './components/OrdersTab';
import { AccountingTab } from './components/AccountingTab';
import { CategoriesTab, OffersTab, ServicesTab } from './components/CatalogTab';
import { NotificationsTab, SettingsTab, UsersTab } from './components/ManagementTab';
import type { AuthSession, DashboardResponse } from './types';

type TabKey =
  | 'overview'
  | 'operators'
  | 'orders'
  | 'accounting'
  | 'services'
  | 'categories'
  | 'offers'
  | 'users'
  | 'notifications'
  | 'security';

const TAB_TITLES: Record<TabKey, string> = {
  overview: 'داشبورد مدیریتی',
  operators: 'مدیریت و رصد اپراتورها',
  orders: 'سفارش‌ها و گفتگو',
  accounting: 'حسابداری و پورسانت',
  services: 'خدمات و فرم‌ساز پویا',
  categories: 'دسته‌بندی‌ها',
  offers: 'بنرها و پیشنهادهای ویژه',
  users: 'کاربران اپلیکیشن',
  notifications: 'اعلان‌ها',
  security: 'تنظیمات و امنیت',
};

export default function App() {
  const [dark, setDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem('arsam_theme') === 'dark';
    } catch {
      return false;
    }
  });
  const [session, setSession] = useState<AuthSession | null>(null);
  const [booting, setBooting] = useState(true);
  const [activeTab, setActiveTab] = useState<TabKey>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [dashboard, setDashboard] = useState<DashboardResponse | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [openOrderId, setOpenOrderId] = useState<number | null>(null);
  const [toast, setToast] = useState<{ msg: string; isError: boolean } | null>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    try {
      localStorage.setItem('arsam_theme', dark ? 'dark' : 'light');
    } catch {}
  }, [dark]);

  const showToast = useCallback((msg: string, isError = false) => {
    setToast({ msg, isError });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3400);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setSession(null);
      setDashboard(null);
    });
  }, []);

  // Restore session silently on mount
  useEffect(() => {
    let active = true;
    apiFetch<AuthSession & { ok: boolean }>('admin/me', { suppressUnauthorized: true })
      .then((res) => {
        if (active && res && res.ok) {
          setCsrfToken(res.csrfToken || '');
          setSession(res);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setBooting(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const loadDashboard = useCallback(async (quiet = false) => {
    if (!quiet) setRefreshing(true);
    try {
      const res = await apiFetch<DashboardResponse>('admin/dashboard');
      setDashboard(res);
    } catch (err) {
      if (!quiet) {
        showToast(err instanceof Error ? err.message : 'خطا در دریافت اطلاعات داشبورد', true);
      }
    } finally {
      if (!quiet) setRefreshing(false);
    }
  }, [showToast]);

  useEffect(() => {
    if (session) {
      loadDashboard(false);
    }
  }, [session, loadDashboard]);

  // Periodic live refresh for operator monitoring & timers
  useEffect(() => {
    if (!session || !autoRefresh) return;
    const t = setInterval(() => loadDashboard(true), 20000);
    return () => clearInterval(t);
  }, [session, autoRefresh, loadDashboard]);

  if (booting) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm" style={{ color: 'var(--text-secondary)' }}>
        در حال بارگذاری سامانه...
      </div>
    );
  }

  if (!session) {
    return (
      <LoginView
        dark={dark}
        onToggleTheme={() => setDark((d) => !d)}
        onSuccess={(s) => {
          setSession(s);
          setActiveTab('overview');
        }}
      />
    );
  }

  const isAdmin = session.role === 'super_admin';

  const navItems: Array<{ key: TabKey; label: string; Icon: typeof LayoutDashboard; adminOnly?: boolean }> = [
    { key: 'overview', label: 'داشبورد', Icon: LayoutDashboard },
    { key: 'operators', label: 'اپراتورها و رصد', Icon: UserCog, adminOnly: true },
    { key: 'orders', label: 'سفارش‌ها و گفتگو', Icon: Package },
    { key: 'accounting', label: 'حسابداری و پورسانت', Icon: Calculator },
    { key: 'services', label: 'خدمات و فرم‌ساز', Icon: Layers, adminOnly: true },
    { key: 'categories', label: 'دسته‌بندی‌ها', Icon: FolderKanban, adminOnly: true },
    { key: 'offers', label: 'بنرها و پیشنهادها', Icon: Megaphone, adminOnly: true },
    { key: 'users', label: 'کاربران اپ', Icon: Users, adminOnly: true },
    { key: 'notifications', label: 'اعلان‌ها', Icon: Bell, adminOnly: true },
    { key: 'security', label: 'تنظیمات و امنیت', Icon: Settings },
  ];

  const visibleNav = navItems.filter((n) => !n.adminOnly || isAdmin);
  const operatorsList = dashboard && dashboard.role === 'super_admin' ? dashboard.operators : [];
  const catalogVersion = dashboard?.catalog.version || 1;

  async function handleLogout() {
    try {
      await apiFetch('admin/logout', { method: 'POST', body: {} });
    } catch {}
    setCsrfToken('');
    setSession(null);
    setDashboard(null);
  }

  async function handlePresenceToggle(next: 'online' | 'offline') {
    try {
      await apiFetch('admin/operators/status', {
        method: 'PATCH',
        body: { presenceStatus: next },
      });
      setSession((prev) => (prev ? { ...prev, presenceStatus: next } : prev));
      showToast(next === 'online' ? 'وضعیت شما به آنلاین تغییر کرد.' : 'وضعیت شما به آفلاین تغییر کرد.');
      loadDashboard(true);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در تغییر وضعیت', true);
    }
  }

  const sidebarContent = (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between px-4 py-5" style={{ borderBottom: '1px solid var(--border)' }}>
        <div className="flex items-center gap-2.5 min-w-0">
          <ArsamBrandMark size={32} />
          <div className="min-w-0">
            <div className="font-bold text-sm truncate whitespace-nowrap" style={{ color: 'var(--text)' }}>
              کافی نت آرسام
            </div>
            <div className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
              {isAdmin ? 'مدیر کل سیستم' : 'پنل اپراتور'}
            </div>
          </div>
        </div>
        <button
          type="button"
          className="lg:hidden p-1.5 rounded-lg hover:bg-[var(--hover)]"
          onClick={() => setMobileNavOpen(false)}
          aria-label="بستن منو"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {visibleNav.map((item) => {
          const active = activeTab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                setActiveTab(item.key);
                setMobileNavOpen(false);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-[13px] font-medium transition-colors whitespace-nowrap"
              style={{
                backgroundColor: active ? 'var(--active-nav)' : 'transparent',
                color: active ? 'var(--active-nav-text)' : 'var(--text-secondary)',
                fontWeight: active ? 600 : 500,
              }}
            >
              <item.Icon className="w-[17px] h-[17px] shrink-0" strokeWidth={active ? 2.1 : 1.75} />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="px-3 py-4 space-y-2" style={{ borderTop: '1px solid var(--border)' }}>
        <div className="px-2 pb-2 text-xs">
          <div className="font-semibold truncate" style={{ color: 'var(--text)' }}>
            {session.displayName}
          </div>
          <div className="text-[11px] font-mono-num truncate" dir="ltr" style={{ color: 'var(--text-muted)', textAlign: 'right' }}>
            {session.username}
          </div>
        </div>
        {isAdmin && (
          <a
            href="/api.php?route=admin/export-catalog"
            target="_blank"
            rel="noopener noreferrer"
            className="btn-secondary w-full !text-xs !py-2"
          >
            <Download className="w-3.5 h-3.5" />
            <span>خروجی JSON کاتالوگ</span>
          </a>
        )}
        <button type="button" onClick={handleLogout} className="btn-danger w-full !text-xs !py-2">
          <LogOut className="w-3.5 h-3.5" />
          <span>خروج از حساب</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex" style={{ backgroundColor: 'var(--bg)', color: 'var(--text)' }}>
      {/* Desktop Sidebar */}
      <aside
        className="hidden lg:block w-[252px] shrink-0 sticky top-0 h-screen"
        style={{ backgroundColor: 'var(--surface)', borderLeft: '1px solid var(--border)' }}
      >
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex"
          style={{ backgroundColor: 'rgba(6, 14, 29, 0.5)' }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileNavOpen(false);
          }}
        >
          <aside
            className="w-[264px] max-w-[85vw] h-full"
            style={{ backgroundColor: 'var(--surface)', borderLeft: '1px solid var(--border)' }}
          >
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header
          className="sticky top-0 z-30 h-16 px-4 sm:px-7 flex items-center justify-between gap-4"
          style={{
            backgroundColor: 'var(--surface)',
            borderBottom: '1px solid var(--border)',
          }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              className="lg:hidden p-2 rounded-lg hover:bg-[var(--hover)]"
              onClick={() => setMobileNavOpen(true)}
              aria-label="باز کردن منو"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-base sm:text-lg font-bold truncate" style={{ color: 'var(--text)' }}>
              {TAB_TITLES[activeTab]}
            </h1>
            <span className="hidden sm:inline text-xs tabular-nums whitespace-nowrap" style={{ color: 'var(--text-muted)' }}>
              · نسخه کاتالوگ {toFa(catalogVersion)}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              className="btn-secondary !py-1.5 !px-2.5 !text-xs hidden sm:inline-flex"
              onClick={() => setAutoRefresh((v) => !v)}
              title="بروزرسانی خودکار اطلاعات"
            >
              <span>{autoRefresh ? 'بروزرسانی خودکار: روشن' : 'بروزرسانی خودکار: خاموش'}</span>
            </button>
            <button
              type="button"
              className="btn-secondary !p-2"
              onClick={() => loadDashboard(false)}
              aria-label="تازه‌سازی"
              disabled={refreshing}
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              className="btn-secondary !p-2"
              onClick={() => setDark((d) => !d)}
              aria-label={dark ? 'حالت روشن' : 'حالت تاریک'}
            >
              {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-7 max-w-[1440px] w-full mx-auto space-y-5">
          {session.defaultWarn && activeTab === 'overview' && (
            <div
              className="px-4 py-3 rounded-xl text-xs flex flex-wrap items-center justify-between gap-3"
              style={{
                backgroundColor: dark ? 'rgba(255, 176, 32, 0.12)' : 'rgba(255, 176, 32, 0.12)',
                border: '1px solid rgba(217, 119, 6, 0.35)',
                color: dark ? '#FFD27D' : '#92400E',
              }}
            >
              <span>
                شما با رمز پیش‌فرض وارد شده‌اید. لطفاً برای امنیت بیشتر، از بخش تنظیمات و امنیت رمز عبور جدیدی انتخاب کنید.
              </span>
              <button
                type="button"
                className="font-semibold underline whitespace-nowrap"
                onClick={() => setActiveTab('security')}
              >
                تغییر رمز عبور
              </button>
            </div>
          )}

          {!dashboard ? (
            <div className="surface-card py-20 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
              در حال دریافت اطلاعات سامانه...
            </div>
          ) : activeTab === 'overview' ? (
            <OverviewTab
              dashboard={dashboard}
              onRefresh={() => loadDashboard(true)}
              onNavigate={(tab) => setActiveTab(tab as TabKey)}
              onOpenOrder={(id) => setOpenOrderId(id)}
              onToast={showToast}
              onPresenceToggle={handlePresenceToggle}
            />
          ) : activeTab === 'operators' && isAdmin && dashboard.role === 'super_admin' ? (
            <OperatorsTab
              operators={dashboard.operators}
              categories={dashboard.catalog.categories}
              services={dashboard.catalog.services}
              onRefresh={() => loadDashboard(true)}
              onToast={showToast}
            />
          ) : activeTab === 'orders' ? (
            <OrdersTab
              session={session}
              operators={operatorsList}
              services={dashboard.catalog.services}
              onOpenOrder={(id) => setOpenOrderId(id)}
              onRefreshDashboard={() => loadDashboard(true)}
              onToast={showToast}
            />
          ) : activeTab === 'accounting' ? (
            <AccountingTab
              session={session}
              onRefreshDashboard={() => loadDashboard(true)}
              onToast={showToast}
            />
          ) : activeTab === 'services' && isAdmin ? (
            <ServicesTab
              catalog={dashboard.catalog}
              onRefresh={() => loadDashboard(true)}
              onToast={showToast}
            />
          ) : activeTab === 'categories' && isAdmin ? (
            <CategoriesTab
              catalog={dashboard.catalog}
              onRefresh={() => loadDashboard(true)}
              onToast={showToast}
            />
          ) : activeTab === 'offers' && isAdmin ? (
            <OffersTab
              catalog={dashboard.catalog}
              onRefresh={() => loadDashboard(true)}
              onToast={showToast}
            />
          ) : activeTab === 'users' && isAdmin ? (
            <UsersTab onToast={showToast} />
          ) : activeTab === 'notifications' && isAdmin ? (
            <NotificationsTab onToast={showToast} />
          ) : activeTab === 'security' ? (
            <SettingsTab
              session={session}
              storeNoticeFa={dashboard.catalog.storeNoticeFa || ''}
              supportPhone={dashboard.role === 'super_admin' ? dashboard.stats.supportPhone : ''}
              onRefresh={() => loadDashboard(true)}
              onPasswordChanged={() => setSession((prev) => (prev ? { ...prev, defaultWarn: false } : prev))}
              onToast={showToast}
            />
          ) : null}
        </main>
      </div>

      {openOrderId !== null && (
        <OrderDetailModal
          orderId={openOrderId}
          session={session}
          operators={operatorsList}
          onClose={() => setOpenOrderId(null)}
          onUpdated={() => loadDashboard(true)}
          onToast={showToast}
        />
      )}

      {toast && (
        <div
          className="fixed bottom-5 left-5 z-[60] px-4 py-3 rounded-xl text-xs font-semibold max-w-sm modal-animate"
          style={{
            backgroundColor: toast.isError ? '#C81E3E' : '#0D1B3E',
            color: '#FFFFFF',
            boxShadow: 'var(--shadow-md)',
          }}
        >
          {toast.msg}
        </div>
      )}
    </div>
  );
}
