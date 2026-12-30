import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.join(__dirname, 'data');
const SEED_PATH = path.join(DATA_DIR, 'catalog.seed.json');
const DB_PATH = path.join(DATA_DIR, 'db.json');
const SESSION_COOKIE = process.env.SESSION_NAME || 'arsam_admin_sess';

const ALLOWED_FIELD_TYPES = [
  'TEXT',
  'NUMBER',
  'NATIONAL_CODE',
  'PLATE',
  'DATE',
  'PHONE',
  'MULTILINE',
  'SELECT',
  'IMAGE',
  'CHECKBOX',
];

const ALLOWED_ORDER_STATUSES = [
  'pending',
  'reviewing',
  'in_progress',
  'completed',
  'cancelled',
  'failed',
];

const ACTIVE_ORDER_STATUSES = ['pending', 'reviewing', 'in_progress'];
const FAILED_ORDER_STATUSES = ['failed', 'cancelled'];

type UserRole = 'super_admin' | 'operator';
type CommissionMode =
  | 'gross_percent'
  | 'profit_percent'
  | 'fixed_per_order'
  | 'tiered_monthly'
  | 'hybrid';

interface TierRule {
  minOrders: number;
  maxOrders: number | null;
  percent: number;
}

interface OperatorCommissionRule {
  mode: 'global' | Exclude<CommissionMode, 'tiered_monthly'>;
  ratePercent: number;
  fixedAmountToman: number;
}

interface AccountingSettings {
  globalMethod: CommissionMode;
  grossPercent: number;
  profitPercent: number;
  fixedAmountToman: number;
  hybridFixedToman: number;
  hybridProfitPercent: number;
  defaultCostRatioPercent: number;
  tiers: TierRule[];
}

interface AccountRecord {
  id: number;
  username: string;
  passwordHash: string;
  displayName: string;
  role: UserRole;
  phone: string;
  specialtyCategories: string[];
  presenceStatus: 'online' | 'offline';
  isActive: boolean;
  commissionRule: OperatorCommissionRule;
  lastLoginAt: string | null;
  lastSeenAtMs: number;
  lastCompletedAtMs: number | null;
  createdAt: string;
}

interface CategoryRecord {
  id: string;
  titleFa: string;
  shortTitleFa: string;
  iconKey: string;
  colorHex: string;
  subtitleFa: string;
  sortOrder: number;
  isActive: boolean;
}

interface FormFieldRecord {
  key: string;
  labelFa: string;
  hintFa: string;
  type: string;
  required: boolean;
  options: string[];
}

interface ServiceRecord {
  id: string;
  categoryId: string;
  titleFa: string;
  shortTitleFa: string;
  descriptionFa: string;
  simpleTipFa: string;
  feeToman: number;
  baseCostToman: number;
  turnaroundFa: string;
  estimatedMinutes: number;
  isRemote: boolean;
  isPopular: boolean;
  badgeTextFa: string | null;
  accentHex: string;
  iconKey: string;
  requiredDocs: string[];
  stepsFa: string[];
  formFields: FormFieldRecord[];
  sortOrder: number;
  isActive: boolean;
}

interface OfferRecord {
  id: string;
  serviceId: string;
  badgeFa: string;
  titleFa: string;
  subtitleFa: string;
  buttonFa: string;
  colorHex: string;
  accentHex: string;
  imageKey: string;
  sortOrder: number;
  isActive: boolean;
}

interface UserRecord {
  id: number;
  phone: string;
  first_name: string;
  last_name: string;
  national_code: string;
  province: string;
  city: string;
  gender: 'male' | 'female';
  email: string;
  created_at: string;
  updated_at: string;
}

interface AssignmentHistoryEntry {
  at: string;
  fromOperatorId: number | null;
  fromOperatorName: string;
  toOperatorId: number | null;
  toOperatorName: string;
  byAdminName: string;
  note: string;
}

interface OrderRecord {
  id: number;
  tracking_code: string;
  user_phone: string;
  user_name: string;
  service_id: string;
  service_title: string;
  category_id: string;
  fee_toman: number;
  base_cost_toman: number;
  operator_commission_toman: number;
  office_net_profit_toman: number;
  commission_rule_label: string;
  settlement_status: 'unpaid' | 'settled';
  settlement_id: number | null;
  status_code: string;
  notes: string;
  submitted_fields_json: string;
  attachment_url: string | null;
  estimated_minutes: number;
  estimated_completion_at_ms: number;
  admin_note: string | null;
  assigned_operator_id: number | null;
  assigned_operator_name: string | null;
  assigned_at_ms: number | null;
  started_at_ms: number | null;
  completed_at_ms: number | null;
  duration_minutes: number | null;
  assignment_history: AssignmentHistoryEntry[];
  created_at: string;
  updated_at: string;
}

interface OrderMessageRecord {
  id: number;
  order_id: number;
  is_from_user: number;
  sender_name: string;
  message_text: string;
  created_at: string;
}

interface NotificationRecord {
  id: number;
  user_phone: string;
  title: string;
  body: string;
  notif_type: string;
  is_read: number;
  created_at: string;
}

interface SettlementRecord {
  id: number;
  operator_id: number;
  operator_name: string;
  order_count: number;
  gross_fee_toman: number;
  base_cost_toman: number;
  commission_toman: number;
  office_net_toman: number;
  reference_code: string;
  note: string;
  settled_by: string;
  created_at: string;
}

interface DatabaseSchema {
  schemaVersion: number;
  admins: AccountRecord[];
  settings: Record<string, string>;
  accountingSettings: AccountingSettings;
  categories: CategoryRecord[];
  services: ServiceRecord[];
  featuredOffers: OfferRecord[];
  users: UserRecord[];
  orders: OrderRecord[];
  orderMessages: OrderMessageRecord[];
  notifications: NotificationRecord[];
  settlements: SettlementRecord[];
  counters: {
    adminId: number;
    userId: number;
    orderId: number;
    messageId: number;
    notificationId: number;
    settlementId: number;
  };
}

interface SessionData {
  adminId: number;
  username: string;
  displayName: string;
  role: UserRole;
  csrfToken: string;
  createdAt: number;
}

function nowSqlString(date?: Date): string {
  const d = date || new Date();
  return d.toISOString().replace('T', ' ').slice(0, 19);
}

function hashPassword(plain: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plain, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

function verifyPassword(plain: string, stored: string): boolean {
  if (!stored || !stored.startsWith('scrypt:')) return false;
  const parts = stored.split(':');
  if (parts.length !== 3) return false;
  const salt = parts[1];
  const expectedHex = parts[2];
  const actualBuf = crypto.scryptSync(plain, salt, 64);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

function cleanStr(val: unknown, maxLen: number): string {
  if (typeof val !== 'string' && typeof val !== 'number' && typeof val !== 'boolean') {
    return '';
  }
  const s = String(val).replace(/\0/g, '').trim();
  return s.length > maxLen ? s.slice(0, maxLen) : s;
}

function cleanSlug(val: unknown, prefix = 'item'): string {
  const raw = cleanStr(val, 128).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  if (raw) return raw;
  return prefix ? `${prefix}_${crypto.randomBytes(3).toString('hex')}` : '';
}

function cleanHex(val: unknown, fallback = '#1668F3'): string {
  const s = cleanStr(val, 16);
  return /^#[0-9a-fA-F]{6}$/.test(s) ? s.toUpperCase() : fallback;
}

function cleanIconKey(val: unknown, fallback = 'doc'): string {
  const s = cleanStr(val, 64).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
  return s || fallback;
}

function clampInt(val: unknown, min: number, max: number, fallback = 0): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.trunc(n)));
}

function csvSafe(val: unknown): string {
  const raw = String(val ?? '');
  const trimmed = raw.replace(/\r?\n/g, ' ');
  const neutralized = /^[=+\-@\t\r]/.test(trimmed) ? `'${trimmed}` : trimmed;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

function defaultAccountingSettings(): AccountingSettings {
  return {
    globalMethod: 'profit_percent',
    grossPercent: 25,
    profitPercent: 40,
    fixedAmountToman: 20000,
    hybridFixedToman: 10000,
    hybridProfitPercent: 25,
    defaultCostRatioPercent: 30,
    tiers: [
      { minOrders: 0, maxOrders: 10, percent: 30 },
      { minOrders: 11, maxOrders: 25, percent: 40 },
      { minOrders: 26, maxOrders: null, percent: 50 },
    ],
  };
}

function getDateKey(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function getMonthKey(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function parseOrderCreatedMs(order: OrderRecord): number {
  const iso = order.created_at.includes('T') ? order.created_at : `${order.created_at.replace(' ', 'T')}Z`;
  const parsed = Date.parse(iso);
  return Number.isFinite(parsed) ? parsed : Date.now();
}

function computeCommissionForOrder(
  order: Pick<OrderRecord, 'fee_toman' | 'base_cost_toman' | 'status_code' | 'assigned_operator_id'>,
  operator: AccountRecord | undefined,
  settings: AccountingSettings,
  operatorMonthCompletedCount: number
): { commission: number; officeNet: number; ruleLabel: string; grossProfit: number } {
  const fee = Math.max(0, Math.trunc(order.fee_toman));
  const baseCost = Math.max(0, Math.min(fee, Math.trunc(order.base_cost_toman)));
  const grossProfit = Math.max(0, fee - baseCost);

  if (FAILED_ORDER_STATUSES.includes(order.status_code)) {
    return {
      commission: 0,
      officeNet: 0,
      ruleLabel: 'بدون پورسانت (ناموفق / لغو)',
      grossProfit: 0,
    };
  }

  if (!operator) {
    return {
      commission: 0,
      officeNet: grossProfit,
      ruleLabel: 'تخصیص داده نشده',
      grossProfit,
    };
  }

  let mode: CommissionMode = settings.globalMethod;
  let ratePercent = settings.profitPercent;
  let fixedAmount = settings.fixedAmountToman;
  let isOverride = false;

  if (operator.commissionRule && operator.commissionRule.mode !== 'global') {
    isOverride = true;
    mode = operator.commissionRule.mode;
    ratePercent = operator.commissionRule.ratePercent;
    fixedAmount = operator.commissionRule.fixedAmountToman;
  } else if (mode === 'gross_percent') {
    ratePercent = settings.grossPercent;
  } else if (mode === 'profit_percent') {
    ratePercent = settings.profitPercent;
  } else if (mode === 'fixed_per_order') {
    fixedAmount = settings.fixedAmountToman;
  } else if (mode === 'hybrid') {
    fixedAmount = settings.hybridFixedToman;
    ratePercent = settings.hybridProfitPercent;
  }

  let commission = 0;
  let ruleLabel = '';

  if (mode === 'gross_percent') {
    commission = Math.round((fee * ratePercent) / 100);
    ruleLabel = `${isOverride ? 'اختصاصی' : 'سراسری'}: ${ratePercent}٪ از مبلغ کل`;
  } else if (mode === 'profit_percent') {
    commission = Math.round((grossProfit * ratePercent) / 100);
    ruleLabel = `${isOverride ? 'اختصاصی' : 'سراسری'}: ${ratePercent}٪ از سود خالص`;
  } else if (mode === 'fixed_per_order') {
    commission = Math.round(fixedAmount);
    ruleLabel = `${isOverride ? 'اختصاصی' : 'سراسری'}: مبلغ ثابت`;
  } else if (mode === 'tiered_monthly') {
    const sortedTiers = (settings.tiers || [])
      .slice()
      .sort((a, b) => a.minOrders - b.minOrders);
    let applied = sortedTiers[0] || { minOrders: 0, maxOrders: null, percent: 30 };
    for (const t of sortedTiers) {
      const aboveMin = operatorMonthCompletedCount >= t.minOrders;
      const belowMax = t.maxOrders === null || operatorMonthCompletedCount <= t.maxOrders;
      if (aboveMin && belowMax) {
        applied = t;
        break;
      }
      if (aboveMin) applied = t;
    }
    commission = Math.round((grossProfit * applied.percent) / 100);
    ruleLabel = `پلکانی ماهانه: ${applied.percent}٪ از سود خالص`;
  } else if (mode === 'hybrid') {
    commission = Math.round(fixedAmount + (grossProfit * ratePercent) / 100);
    ruleLabel = `${isOverride ? 'اختصاصی' : 'سراسری'}: ترکیبی ثابت + ${ratePercent}٪ سود`;
  }

  commission = Math.max(0, Math.min(fee, commission));
  const officeNet = fee - baseCost - commission;
  return { commission, officeNet, ruleLabel, grossProfit };
}

function defaultBaseCostForService(fee: number, ratioPercent: number): number {
  if (fee <= 0) return 0;
  return Math.round((fee * ratioPercent) / 100 / 1000) * 1000;
}

function loadSeedDatabase(): DatabaseSchema {
  const nowMs = Date.now();
  const nowStr = nowSqlString(new Date(nowMs));
  const accSettings = defaultAccountingSettings();

  let seed: {
    version?: number;
    storeNoticeFa?: string;
    categories?: Array<Partial<CategoryRecord>>;
    services?: Array<Partial<ServiceRecord>>;
    featuredOffers?: Array<Partial<OfferRecord>>;
  } = {};

  if (fs.existsSync(SEED_PATH)) {
    seed = JSON.parse(fs.readFileSync(SEED_PATH, 'utf8'));
  }

  const categories: CategoryRecord[] = (seed.categories || []).map((c, idx) => ({
    id: cleanSlug(c.id, `cat_${idx + 1}`),
    titleFa: cleanStr(c.titleFa, 100),
    shortTitleFa: cleanStr(c.shortTitleFa || c.titleFa, 50),
    iconKey: cleanIconKey(c.iconKey, 'doc'),
    colorHex: cleanHex(c.colorHex, '#1668F3'),
    subtitleFa: cleanStr(c.subtitleFa, 220),
    sortOrder: clampInt(c.sortOrder, 0, 999, idx + 1),
    isActive: c.isActive !== false,
  }));

  const services: ServiceRecord[] = (seed.services || []).map((s, idx) => {
    const fee = clampInt(s.feeToman, 0, 500000000, 0);
    return {
      id: cleanSlug(s.id, `srv_${idx + 1}`),
      categoryId: cleanSlug(s.categoryId, ''),
      titleFa: cleanStr(s.titleFa, 160),
      shortTitleFa: cleanStr(s.shortTitleFa || s.titleFa, 80),
      descriptionFa: cleanStr(s.descriptionFa, 2000),
      simpleTipFa: cleanStr(s.simpleTipFa, 400),
      feeToman: fee,
      baseCostToman:
        s.baseCostToman !== undefined
          ? clampInt(s.baseCostToman, 0, 500000000, 0)
          : defaultBaseCostForService(fee, accSettings.defaultCostRatioPercent),
      turnaroundFa: cleanStr(s.turnaroundFa || '۳۰ دقیقه', 80),
      estimatedMinutes: clampInt(s.estimatedMinutes, 5, 43200, 30),
      isRemote: s.isRemote !== false,
      isPopular: Boolean(s.isPopular),
      badgeTextFa: s.badgeTextFa ? cleanStr(s.badgeTextFa, 40) : null,
      accentHex: cleanHex(s.accentHex, '#1668F3'),
      iconKey: cleanIconKey(s.iconKey, ''),
      requiredDocs: Array.isArray(s.requiredDocs)
        ? s.requiredDocs.map((d) => cleanStr(d, 240)).filter(Boolean)
        : [],
      stepsFa: Array.isArray(s.stepsFa)
        ? s.stepsFa.map((st) => cleanStr(st, 240)).filter(Boolean)
        : [],
      formFields: Array.isArray(s.formFields)
        ? s.formFields.map((f, fIdx) => {
            const fType = cleanStr(f.type || 'TEXT', 20).toUpperCase();
            return {
              key: cleanSlug(f.key, `field_${fIdx + 1}`),
              labelFa: cleanStr(f.labelFa, 160),
              hintFa: cleanStr(f.hintFa, 240),
              type: ALLOWED_FIELD_TYPES.includes(fType) ? fType : 'TEXT',
              required: Boolean(f.required),
              options: Array.isArray(f.options)
                ? f.options.map((o) => cleanStr(o, 80)).filter(Boolean)
                : [],
            };
          })
        : [],
      sortOrder: clampInt(s.sortOrder, 0, 9999, idx + 1),
      isActive: s.isActive !== false,
    };
  });

  const featuredOffers: OfferRecord[] = (seed.featuredOffers || []).map((o, idx) => ({
    id: cleanSlug(o.id, `offer_${idx + 1}`),
    serviceId: cleanSlug(o.serviceId, ''),
    badgeFa: cleanStr(o.badgeFa || 'پیشنهاد ویژه', 50),
    titleFa: cleanStr(o.titleFa, 140),
    subtitleFa: cleanStr(o.subtitleFa, 240),
    buttonFa: cleanStr(o.buttonFa || 'شروع سفارش', 50),
    colorHex: cleanHex(o.colorHex, '#1668F3'),
    accentHex: cleanHex(o.accentHex, '#1FE0A1'),
    imageKey: cleanIconKey(o.imageKey, 'car'),
    sortOrder: clampInt(o.sortOrder, 0, 999, idx + 1),
    isActive: o.isActive !== false,
  }));

  const defaultAdminPass = process.env.ADMIN_DEFAULT_PASSWORD || 'admin';
  const defaultOpPass = process.env.OPERATOR_DEFAULT_PASSWORD || 'operator123';

  const admins: AccountRecord[] = [
    {
      id: 1,
      username: 'admin',
      passwordHash: hashPassword(defaultAdminPass),
      displayName: 'آرسام سعادتی',
      role: 'super_admin',
      phone: '02188001234',
      specialtyCategories: [],
      presenceStatus: 'online',
      isActive: true,
      commissionRule: { mode: 'global', ratePercent: 40, fixedAmountToman: 0 },
      lastLoginAt: nowStr,
      lastSeenAtMs: nowMs,
      lastCompletedAtMs: null,
      createdAt: nowStr,
    },
    {
      id: 2,
      username: 'ali.rezaei',
      passwordHash: hashPassword(defaultOpPass),
      displayName: 'علی رضایی',
      role: 'operator',
      phone: '09121014421',
      specialtyCategories: ['vehicle', 'tax', 'identity'],
      presenceStatus: 'online',
      isActive: true,
      commissionRule: { mode: 'global', ratePercent: 40, fixedAmountToman: 0 },
      lastLoginAt: nowSqlString(new Date(nowMs - 45 * 60000)),
      lastSeenAtMs: nowMs - 2 * 60000,
      lastCompletedAtMs: nowMs - 38 * 60000,
      createdAt: nowSqlString(new Date(nowMs - 30 * 86400000)),
    },
    {
      id: 3,
      username: 'sara.mohammadi',
      passwordHash: hashPassword(defaultOpPass),
      displayName: 'سارا محمدی',
      role: 'operator',
      phone: '09123045582',
      specialtyCategories: ['education', 'typing', 'digital'],
      presenceStatus: 'online',
      isActive: true,
      commissionRule: { mode: 'profit_percent', ratePercent: 45, fixedAmountToman: 0 },
      lastLoginAt: nowSqlString(new Date(nowMs - 70 * 60000)),
      lastSeenAtMs: nowMs - 1 * 60000,
      lastCompletedAtMs: nowMs - 95 * 60000,
      createdAt: nowSqlString(new Date(nowMs - 28 * 86400000)),
    },
    {
      id: 4,
      username: 'reza.karimi',
      passwordHash: hashPassword(defaultOpPass),
      displayName: 'رضا کریمی',
      role: 'operator',
      phone: '09357128890',
      specialtyCategories: ['judicial', 'financial', 'insurance'],
      presenceStatus: 'online',
      isActive: true,
      commissionRule: { mode: 'hybrid', ratePercent: 25, fixedAmountToman: 12000 },
      lastLoginAt: nowSqlString(new Date(nowMs - 15 * 60000)),
      lastSeenAtMs: nowMs - 1 * 60000,
      lastCompletedAtMs: nowMs - 16 * 60000,
      createdAt: nowSqlString(new Date(nowMs - 25 * 86400000)),
    },
    {
      id: 5,
      username: 'maryam.ahmadi',
      passwordHash: hashPassword(defaultOpPass),
      displayName: 'مریم احمدی',
      role: 'operator',
      phone: '09198223104',
      specialtyCategories: ['travel', 'digital', 'typing'],
      presenceStatus: 'offline',
      isActive: true,
      commissionRule: { mode: 'fixed_per_order', ratePercent: 0, fixedAmountToman: 25000 },
      lastLoginAt: nowSqlString(new Date(nowMs - 260 * 60000)),
      lastSeenAtMs: nowMs - 190 * 60000,
      lastCompletedAtMs: nowMs - 205 * 60000,
      createdAt: nowSqlString(new Date(nowMs - 20 * 86400000)),
    },
  ];

  const users: UserRecord[] = [
    { id: 1, phone: '09124451120', first_name: 'حسین', last_name: 'مرادی', national_code: '0014829312', province: 'تهران', city: 'تهران', gender: 'male', email: '', created_at: nowSqlString(new Date(nowMs - 12 * 86400000)), updated_at: nowStr },
    { id: 2, phone: '09127739904', first_name: 'نگین', last_name: 'فرهادی', national_code: '0023910421', province: 'تهران', city: 'کرج', gender: 'female', email: '', created_at: nowSqlString(new Date(nowMs - 11 * 86400000)), updated_at: nowStr },
    { id: 3, phone: '09362218490', first_name: 'مهدی', last_name: 'کاظمی', national_code: '0491028371', province: 'اصفهان', city: 'اصفهان', gender: 'male', email: '', created_at: nowSqlString(new Date(nowMs - 9 * 86400000)), updated_at: nowStr },
    { id: 4, phone: '09153389011', first_name: 'فاطمه', last_name: 'نوری', national_code: '0928371625', province: 'خراسان رضوی', city: 'مشهد', gender: 'female', email: '', created_at: nowSqlString(new Date(nowMs - 7 * 86400000)), updated_at: nowStr },
    { id: 5, phone: '09174401287', first_name: 'امیر', last_name: 'شریفی', national_code: '2281930412', province: 'فارس', city: 'شیراز', gender: 'male', email: '', created_at: nowSqlString(new Date(nowMs - 5 * 86400000)), updated_at: nowStr },
    { id: 6, phone: '09138812033', first_name: 'زهرا', last_name: 'جعفری', national_code: '1283901245', province: 'تهران', city: 'شهریار', gender: 'female', email: '', created_at: nowSqlString(new Date(nowMs - 3 * 86400000)), updated_at: nowStr },
    { id: 7, phone: '09141193827', first_name: 'پویا', last_name: 'اکبری', national_code: '1374829104', province: 'آذربایجان شرقی', city: 'تبریز', gender: 'male', email: '', created_at: nowSqlString(new Date(nowMs - 1 * 86400000)), updated_at: nowStr },
  ];

  const findSrv = (id: string) =>
    services.find((s) => s.id === id) || services[0];

  const samplePlans: Array<{
    daysAgo: number;
    minsOffset: number;
    srvId: string;
    userIdx: number;
    opId: number | null;
    status: string;
    durationMin: number | null;
    settled?: boolean;
    feeOverride?: number;
    costOverride?: number;
    notes?: string;
    fields?: Record<string, string>;
  }> = [
    // Active / pending right now
    { daysAgo: 0, minsOffset: 12, srvId: 'car_violation', userIdx: 0, opId: null, status: 'pending', durationMin: null, notes: 'لطفاً عکس دوربین‌ها را هم ارسال کنید.', fields: { plate: '۴۸ ج ۷۱۲ ایران ۶۶', owner_national: '0014829312' } },
    { daysAgo: 0, minsOffset: 24, srvId: 'konkur_reg', userIdx: 1, opId: null, status: 'pending', durationMin: null, notes: 'رشته تجربی - منطقه ۱', fields: { track: 'علوم تجربی' } },
    { daysAgo: 0, minsOffset: 18, srvId: 'plate_appointment', userIdx: 2, opId: 2, status: 'in_progress', durationMin: null, notes: 'ترجیحاً مرکز میثم تهران', fields: { city: 'تهران - میثم', vehicle_type: 'سواری' } },
    { daysAgo: 0, minsOffset: 31, srvId: 'resume_design', userIdx: 3, opId: 4, status: 'reviewing', durationMin: null, notes: 'قالب دو زبانه فارسی و انگلیسی', fields: { language: 'دوزبانه' } },
    // Completed today
    { daysAgo: 0, minsOffset: 80, srvId: 'car_violation', userIdx: 4, opId: 2, status: 'completed', durationMin: 14, fields: { plate: '۱۹ س ۳۲۱ ایران ۷۳' } },
    { daysAgo: 0, minsOffset: 130, srvId: 'resume_design', userIdx: 5, opId: 3, status: 'completed', durationMin: 26 },
    { daysAgo: 0, minsOffset: 175, srvId: 'powerpoint_pro', userIdx: 6, opId: 3, status: 'completed', durationMin: 34 },
    { daysAgo: 0, minsOffset: 210, srvId: 'fuel_card', userIdx: 0, opId: 4, status: 'completed', durationMin: 21 },
    // Past 1-11 days (rich realistic history for charts, accounting, category speed)
    { daysAgo: 1, minsOffset: 180, srvId: 'car_transfer_tax', userIdx: 1, opId: 2, status: 'completed', durationMin: 19 },
    { daysAgo: 1, minsOffset: 240, srvId: 'konkur_reg', userIdx: 2, opId: 3, status: 'completed', durationMin: 22 },
    { daysAgo: 1, minsOffset: 310, srvId: 'graphic_design', userIdx: 3, opId: 5, status: 'completed', durationMin: 48, feeOverride: 240000, costOverride: 45000 },
    { daysAgo: 1, minsOffset: 390, srvId: 'scrap_car', userIdx: 4, opId: 4, status: 'failed', durationMin: 35, notes: 'تصویر برگ سبز ناخوانا بود و مشتری پاسخ نداد.' },
    { daysAgo: 2, minsOffset: 140, srvId: 'plate_appointment', userIdx: 5, opId: 2, status: 'completed', durationMin: 16 },
    { daysAgo: 2, minsOffset: 260, srvId: 'audio_to_text', userIdx: 6, opId: 3, status: 'completed', durationMin: 28 },
    { daysAgo: 2, minsOffset: 420, srvId: 'car_violation', userIdx: 0, opId: 4, status: 'completed', durationMin: 27 },
    { daysAgo: 3, minsOffset: 110, srvId: 'resume_design', userIdx: 1, opId: 3, status: 'completed', durationMin: 21, settled: true },
    { daysAgo: 3, minsOffset: 250, srvId: 'custom_online_task', userIdx: 2, opId: 2, status: 'completed', durationMin: 24, feeOverride: 150000, costOverride: 30000, settled: true },
    { daysAgo: 3, minsOffset: 380, srvId: 'fuel_card', userIdx: 3, opId: 5, status: 'cancelled', durationMin: null, notes: 'انصراف مشتری پیش از ثبت نهایی.' },
    { daysAgo: 4, minsOffset: 200, srvId: 'graphic_design', userIdx: 4, opId: 5, status: 'completed', durationMin: 42, settled: true },
    { daysAgo: 4, minsOffset: 340, srvId: 'car_transfer_tax', userIdx: 5, opId: 2, status: 'completed', durationMin: 17, settled: true },
    { daysAgo: 5, minsOffset: 150, srvId: 'konkur_reg', userIdx: 6, opId: 3, status: 'completed', durationMin: 20, settled: true },
    { daysAgo: 6, minsOffset: 190, srvId: 'plate_appointment', userIdx: 0, opId: 4, status: 'completed', durationMin: 31, settled: true },
    { daysAgo: 7, minsOffset: 220, srvId: 'powerpoint_pro', userIdx: 1, opId: 3, status: 'completed', durationMin: 29, settled: true },
    { daysAgo: 8, minsOffset: 180, srvId: 'car_violation', userIdx: 2, opId: 2, status: 'completed', durationMin: 15, settled: true },
    { daysAgo: 9, minsOffset: 270, srvId: 'resume_design', userIdx: 3, opId: 5, status: 'completed', durationMin: 36, settled: true },
    { daysAgo: 10, minsOffset: 310, srvId: 'car_transfer_tax', userIdx: 4, opId: 4, status: 'completed', durationMin: 28, settled: true },
  ];

  // Add one previous settlement record for settled orders so settlement history is populated
  const orders: OrderRecord[] = [];
  const orderMessages: OrderMessageRecord[] = [];
  let messageId = 0;

  const opCompletedCounts = new Map<number, number>();
  const settlementRecord: SettlementRecord = {
    id: 1,
    operator_id: 2,
    operator_name: 'علی رضایی',
    order_count: 3,
    gross_fee_toman: 235000,
    base_cost_toman: 66000,
    commission_toman: 67600,
    office_net_toman: 101400,
    reference_code: 'PAY-1405-0102',
    note: 'تسویه دوره اول هفته گذشته',
    settled_by: 'آرسام سعادتی',
    created_at: nowSqlString(new Date(nowMs - 2 * 86400000)),
  };

  samplePlans.forEach((p, idx) => {
    const srv = findSrv(p.srvId);
    const usr = users[p.userIdx % users.length];
    const op = p.opId ? admins.find((a) => a.id === p.opId) : undefined;
    const createdMs = nowMs - p.daysAgo * 86400000 - p.minsOffset * 60000;
    const createdAt = nowSqlString(new Date(createdMs));
    const fee = p.feeOverride ?? (srv.feeToman > 0 ? srv.feeToman : 95000);
    const baseCost = p.costOverride ?? defaultBaseCostForService(fee, accSettings.defaultCostRatioPercent);

    let monthCount = 0;
    if (op && p.status === 'completed') {
      monthCount = (opCompletedCounts.get(op.id) || 0) + 1;
      opCompletedCounts.set(op.id, monthCount);
    }

    const calc = computeCommissionForOrder(
      { fee_toman: fee, base_cost_toman: baseCost, status_code: p.status, assigned_operator_id: op ? op.id : null },
      op,
      accSettings,
      monthCount
    );

    const assignedAtMs = op ? createdMs + 2 * 60000 : null;
    const startedAtMs = op && p.status !== 'pending' ? createdMs + 4 * 60000 : null;
    const completedAtMs =
      p.status === 'completed' || p.status === 'failed'
        ? createdMs + (p.durationMin || 25) * 60000
        : null;

    const tracking = `ARS-${104201 + idx}`;
    const orderId = idx + 1;
    const settled = Boolean(p.settled && p.status === 'completed');

    orders.push({
      id: orderId,
      tracking_code: tracking,
      user_phone: usr.phone,
      user_name: `${usr.first_name} ${usr.last_name}`.trim(),
      service_id: srv.id,
      service_title: srv.titleFa,
      category_id: srv.categoryId,
      fee_toman: fee,
      base_cost_toman: baseCost,
      operator_commission_toman: calc.commission,
      office_net_profit_toman: calc.officeNet,
      commission_rule_label: calc.ruleLabel,
      settlement_status: settled ? 'settled' : 'unpaid',
      settlement_id: settled ? 1 : null,
      status_code: p.status,
      notes: p.notes || '',
      submitted_fields_json: JSON.stringify(p.fields || {}),
      attachment_url: null,
      estimated_minutes: srv.estimatedMinutes || 30,
      estimated_completion_at_ms: createdMs + (srv.estimatedMinutes || 30) * 60000,
      admin_note: p.status === 'failed' ? 'نیاز به پیگیری مجدد مدارک از مشتری' : null,
      assigned_operator_id: op ? op.id : null,
      assigned_operator_name: op ? op.displayName : null,
      assigned_at_ms: assignedAtMs,
      started_at_ms: startedAtMs,
      completed_at_ms: completedAtMs,
      duration_minutes: p.durationMin,
      assignment_history: op
        ? [
            {
              at: nowSqlString(new Date(assignedAtMs!)),
              fromOperatorId: null,
              fromOperatorName: 'صف انتظار',
              toOperatorId: op.id,
              toOperatorName: op.displayName,
              byAdminName: 'آرسام سعادتی',
              note: 'تخصیص اولیه',
            },
          ]
        : [],
      created_at: createdAt,
      updated_at: nowSqlString(new Date(completedAtMs || startedAtMs || createdMs)),
    });

    orderMessages.push({
      id: ++messageId,
      order_id: orderId,
      is_from_user: 0,
      sender_name: 'سامانه آرسام',
      message_text: `سفارش شما با کد پیگیری ${tracking} با موفقیت ثبت شد.`,
      created_at: createdAt,
    });
    if (p.notes) {
      orderMessages.push({
        id: ++messageId,
        order_id: orderId,
        is_from_user: 1,
        sender_name: `${usr.first_name} ${usr.last_name}`.trim(),
        message_text: p.notes,
        created_at: createdAt,
      });
    }
    if (p.status === 'completed' && op) {
      orderMessages.push({
        id: ++messageId,
        order_id: orderId,
        is_from_user: 0,
        sender_name: op.displayName,
        message_text: 'سفارش شما با موفقیت انجام و فایل نتیجه آماده دریافت است.',
        created_at: nowSqlString(new Date(completedAtMs || createdMs)),
      });
    }
  });

  const notifications: NotificationRecord[] = [
    {
      id: 1,
      user_phone: '*',
      title: 'تخفیف ثبت‌نام کنکور و آزمون‌های استخدامی',
      body: 'تا پایان هفته کلیه خدمات ثبت‌نام آموزشی با اولویت بررسی سریع انجام می‌شود.',
      notif_type: 'promo',
      is_read: 0,
      created_at: nowSqlString(new Date(nowMs - 2 * 86400000)),
    },
    {
      id: 2,
      user_phone: '09124451120',
      title: 'تکمیل سفارش خلافی خودرو',
      body: 'گزارش کامل خلافی خودرو شما آماده مشاهده در بخش سفارش‌ها است.',
      notif_type: 'order',
      is_read: 1,
      created_at: nowSqlString(new Date(nowMs - 86400000)),
    },
  ];

  return {
    schemaVersion: 2,
    admins,
    settings: {
      catalog_version: String(seed.version || 2),
      store_notice_fa:
        seed.storeNoticeFa ||
        'دفتر خدمات اینترنتی مستقل آرسام — تمامی قیمت‌ها، دسته‌ها و فرم‌ها از پنل مدیریت به‌روزرسانی می‌شوند.',
      support_phone: '02188001234',
      default_otp_mode: '1',
    },
    accountingSettings: accSettings,
    categories,
    services,
    featuredOffers,
    users,
    orders,
    orderMessages,
    notifications,
    settlements: [settlementRecord],
    counters: {
      adminId: admins.length,
      userId: users.length,
      orderId: orders.length,
      messageId,
      notificationId: notifications.length,
      settlementId: 1,
    },
  };
}

let db: DatabaseSchema;
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
if (fs.existsSync(DB_PATH)) {
  try {
    const parsed = JSON.parse(fs.readFileSync(DB_PATH, 'utf8')) as Partial<DatabaseSchema>;
    if (!parsed.schemaVersion || parsed.schemaVersion < 2 || !parsed.accountingSettings) {
      db = loadSeedDatabase();
      fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), 'utf8');
    } else {
      db = parsed as DatabaseSchema;
    }
  } catch {
    db = loadSeedDatabase();
    fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), 'utf8');
  }
} else {
  db = loadSeedDatabase();
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), 'utf8');
}

function persistDb(): void {
  const tmpPath = `${DB_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmpPath, DB_PATH);
}

function getSetting(key: string, fallback = ''): string {
  return db.settings[key] ?? fallback;
}

function setSetting(key: string, value: string): void {
  db.settings[key] = value;
  persistDb();
}

function bumpCatalogVersion(): number {
  const current = parseInt(getSetting('catalog_version', '1'), 10);
  const next = (Number.isFinite(current) && current > 0 ? current : 1) + 1;
  db.settings.catalog_version = String(next);
  persistDb();
  return next;
}

function buildCatalogPayload(includeInactive = false) {
  const version = parseInt(getSetting('catalog_version', '1'), 10) || 1;
  const storeNoticeFa = getSetting('store_notice_fa', 'دفتر خدمات اینترنتی آرسام');

  const categories = db.categories
    .filter((c) => includeInactive || c.isActive)
    .slice()
    .sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id));

  const services = db.services
    .filter((s) => includeInactive || s.isActive)
    .slice()
    .sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id));

  const featuredOffers = db.featuredOffers
    .filter((o) => includeInactive || o.isActive)
    .slice()
    .sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id));

  return {
    version,
    updatedAt: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'),
    storeNoticeFa,
    categories,
    services,
    featuredOffers,
  };
}

function recomputeUnsettledCommissions(): void {
  const nowMonth = getMonthKey(Date.now());
  const opMonthCounts = new Map<number, number>();
  for (const ord of db.orders) {
    if (
      ord.status_code === 'completed' &&
      ord.assigned_operator_id &&
      getMonthKey(parseOrderCreatedMs(ord)) === nowMonth
    ) {
      opMonthCounts.set(
        ord.assigned_operator_id,
        (opMonthCounts.get(ord.assigned_operator_id) || 0) + 1
      );
    }
  }

  for (const ord of db.orders) {
    if (ord.settlement_status === 'settled') continue;
    const op = ord.assigned_operator_id
      ? db.admins.find((a) => a.id === ord.assigned_operator_id)
      : undefined;
    const mCount = op ? opMonthCounts.get(op.id) || 0 : 0;
    const calc = computeCommissionForOrder(ord, op, db.accountingSettings, mCount);
    ord.operator_commission_toman = calc.commission;
    ord.office_net_profit_toman = calc.officeNet;
    ord.commission_rule_label = calc.ruleLabel;
  }
  persistDb();
}

function countOperatorCompletedThisMonth(operatorId: number): number {
  const thisMonth = getMonthKey(Date.now());
  return db.orders.filter(
    (o) =>
      o.assigned_operator_id === operatorId &&
      o.status_code === 'completed' &&
      getMonthKey(parseOrderCreatedMs(o)) === thisMonth
  ).length;
}

// =========================================================================
// OPERATOR ANALYTICS & SMART DISPATCH ENGINE
// =========================================================================
interface OperatorCategoryStat {
  categoryId: string;
  categoryTitle: string;
  completed: number;
  failed: number;
  avgMinutes: number;
  successRate: number;
}

interface OperatorMetrics {
  id: number;
  username: string;
  displayName: string;
  phone: string;
  isActive: boolean;
  presenceStatus: 'online' | 'offline';
  state: 'working' | 'idle' | 'offline';
  specialtyCategories: string[];
  commissionRule: OperatorCommissionRule;
  activeOrdersCount: number;
  activeOrder: {
    id: number;
    trackingCode: string;
    serviceTitle: string;
    categoryId: string;
    statusCode: string;
    startedAtMs: number;
    estimatedMinutes: number;
  } | null;
  idleMinutes: number;
  completedToday: number;
  failedToday: number;
  completedMonth: number;
  failedMonth: number;
  completedTotal: number;
  failedTotal: number;
  successRate: number;
  avgMinutes: number;
  topCategoryId: string | null;
  topCategoryTitle: string | null;
  categoryStats: OperatorCategoryStat[];
  unpaidCommissionToman: number;
  settledCommissionToman: number;
  totalEarnedToman: number;
  totalRevenueHandledToman: number;
  lastCompletedAtMs: number | null;
  lastSeenAtMs: number;
}

function computeOperatorMetrics(op: AccountRecord): OperatorMetrics {
  const nowMs = Date.now();
  const todayKey = getDateKey(nowMs);
  const monthKey = getMonthKey(nowMs);

  const opOrders = db.orders.filter((o) => o.assigned_operator_id === op.id);
  const activeOrders = opOrders
    .filter((o) => ACTIVE_ORDER_STATUSES.includes(o.status_code))
    .sort((a, b) => (a.started_at_ms || a.assigned_at_ms || 0) - (b.started_at_ms || b.assigned_at_ms || 0));

  let completedToday = 0;
  let failedToday = 0;
  let completedMonth = 0;
  let failedMonth = 0;
  let completedTotal = 0;
  let failedTotal = 0;
  let durationSum = 0;
  let durationCnt = 0;
  let unpaidCommission = 0;
  let settledCommission = 0;
  let totalRevenue = 0;
  let lastCompletedMs = op.lastCompletedAtMs;

  const catBuckets = new Map<
    string,
    { completed: number; failed: number; durSum: number; durCnt: number }
  >();

  for (const o of opOrders) {
    const refMs = o.completed_at_ms || parseOrderCreatedMs(o);
    const dKey = getDateKey(refMs);
    const mKey = getMonthKey(refMs);
    const bucket = catBuckets.get(o.category_id) || {
      completed: 0,
      failed: 0,
      durSum: 0,
      durCnt: 0,
    };

    if (o.status_code === 'completed') {
      completedTotal++;
      if (dKey === todayKey) completedToday++;
      if (mKey === monthKey) completedMonth++;
      totalRevenue += o.fee_toman;
      if (o.settlement_status === 'settled') {
        settledCommission += o.operator_commission_toman;
      } else {
        unpaidCommission += o.operator_commission_toman;
      }
      if (o.duration_minutes && o.duration_minutes > 0) {
        durationSum += o.duration_minutes;
        durationCnt++;
        bucket.durSum += o.duration_minutes;
        bucket.durCnt++;
      }
      bucket.completed++;
      if (o.completed_at_ms && (!lastCompletedMs || o.completed_at_ms > lastCompletedMs)) {
        lastCompletedMs = o.completed_at_ms;
      }
    } else if (FAILED_ORDER_STATUSES.includes(o.status_code)) {
      failedTotal++;
      if (dKey === todayKey) failedToday++;
      if (mKey === monthKey) failedMonth++;
      bucket.failed++;
    }

    catBuckets.set(o.category_id, bucket);
  }

  const categoryStats: OperatorCategoryStat[] = Array.from(catBuckets.entries())
    .map(([catId, b]) => {
      const cat = db.categories.find((c) => c.id === catId);
      const total = b.completed + b.failed;
      return {
        categoryId: catId,
        categoryTitle: cat ? cat.shortTitleFa : catId,
        completed: b.completed,
        failed: b.failed,
        avgMinutes: b.durCnt > 0 ? Math.round(b.durSum / b.durCnt) : 0,
        successRate: total > 0 ? Math.round((b.completed / total) * 100) : 100,
      };
    })
    .sort((a, b) => b.completed - a.completed || (a.avgMinutes || 999) - (b.avgMinutes || 999));

  const topCat = categoryStats
    .filter((c) => c.completed > 0)
    .sort((a, b) => {
      if (a.avgMinutes > 0 && b.avgMinutes > 0 && Math.abs(a.avgMinutes - b.avgMinutes) > 3) {
        return a.avgMinutes - b.avgMinutes;
      }
      return b.completed - a.completed;
    })[0];

  const isWorking = activeOrders.length > 0;
  const isOnline = op.isActive && op.presenceStatus === 'online';
  const state: 'working' | 'idle' | 'offline' = isWorking
    ? 'working'
    : isOnline
      ? 'idle'
      : 'offline';

  let idleMinutes = 0;
  if (!isWorking) {
    const baseMs = lastCompletedMs || op.lastSeenAtMs || nowMs;
    idleMinutes = Math.max(0, Math.round((nowMs - baseMs) / 60000));
  }

  const firstActive = activeOrders[0];
  const resolvedTotal = completedTotal + failedTotal;

  return {
    id: op.id,
    username: op.username,
    displayName: op.displayName,
    phone: op.phone,
    isActive: op.isActive,
    presenceStatus: op.presenceStatus,
    state,
    specialtyCategories: op.specialtyCategories || [],
    commissionRule: op.commissionRule || { mode: 'global', ratePercent: 40, fixedAmountToman: 0 },
    activeOrdersCount: activeOrders.length,
    activeOrder: firstActive
      ? {
          id: firstActive.id,
          trackingCode: firstActive.tracking_code,
          serviceTitle: firstActive.service_title,
          categoryId: firstActive.category_id,
          statusCode: firstActive.status_code,
          startedAtMs: firstActive.started_at_ms || firstActive.assigned_at_ms || parseOrderCreatedMs(firstActive),
          estimatedMinutes: firstActive.estimated_minutes || 30,
        }
      : null,
    idleMinutes,
    completedToday,
    failedToday,
    completedMonth,
    failedMonth,
    completedTotal,
    failedTotal,
    successRate: resolvedTotal > 0 ? Math.round((completedTotal / resolvedTotal) * 100) : 90,
    avgMinutes: durationCnt > 0 ? Math.round(durationSum / durationCnt) : 25,
    topCategoryId: topCat ? topCat.categoryId : op.specialtyCategories[0] || null,
    topCategoryTitle: topCat
      ? topCat.categoryTitle
      : op.specialtyCategories[0]
        ? db.categories.find((c) => c.id === op.specialtyCategories[0])?.shortTitleFa || null
        : null,
    categoryStats,
    unpaidCommissionToman: unpaidCommission,
    settledCommissionToman: settledCommission,
    totalEarnedToman: unpaidCommission + settledCommission,
    totalRevenueHandledToman: totalRevenue,
    lastCompletedAtMs: lastCompletedMs,
    lastSeenAtMs: op.lastSeenAtMs,
  };
}

function getAllOperatorMetrics(): OperatorMetrics[] {
  return db.admins
    .filter((a) => a.role === 'operator')
    .map((op) => computeOperatorMetrics(op));
}

function recommendOperators(categoryId: string, serviceId?: string) {
  const srv = serviceId ? db.services.find((s) => s.id === serviceId) : undefined;
  const baselineMin = srv?.estimatedMinutes || 30;
  const ops = getAllOperatorMetrics().filter((o) => o.isActive);
  const avgToday =
    ops.length > 0 ? ops.reduce((s, o) => s + o.completedToday, 0) / ops.length : 0;

  return ops
    .map((op) => {
      const reasons: string[] = [];

      // 1) Availability score (0 - 30)
      let availabilityScore = 0;
      if (op.state === 'idle') {
        availabilityScore = 30;
        reasons.push('آزاد و آماده دریافت سفارش');
      } else if (op.state === 'working') {
        availabilityScore =
          op.activeOrdersCount === 1 ? 18 : op.activeOrdersCount === 2 ? 10 : 4;
        reasons.push(`دارای ${op.activeOrdersCount} سفارش فعال`);
      } else {
        availabilityScore = 0;
        reasons.push('در حال حاضر آفلاین');
      }

      // 2) Idle duration score (0 - 25)
      const idleScore =
        op.state === 'idle' ? Math.min(25, Math.round(op.idleMinutes / 4)) : 0;
      if (op.state === 'idle' && op.idleMinutes >= 15) {
        reasons.push(`${op.idleMinutes} دقیقه بیکاری`);
      }

      // 3) Category efficiency & speed score (0 - 25)
      const catStat = op.categoryStats.find((c) => c.categoryId === categoryId);
      const isSpecialty = op.specialtyCategories.includes(categoryId);
      let speedScore = 10;
      if (catStat && catStat.completed > 0 && catStat.avgMinutes > 0) {
        const ratio = baselineMin / catStat.avgMinutes;
        speedScore = Math.max(5, Math.min(25, Math.round(ratio * 15)));
        reasons.push(
          `میانگین ${catStat.avgMinutes} دقیقه در این دسته (${catStat.completed} موفق)`
        );
      } else if (isSpecialty) {
        speedScore = 18;
        reasons.push('تخصص ثبت‌شده در این دسته‌بندی');
      } else {
        speedScore = Math.max(6, Math.min(16, Math.round((baselineMin / Math.max(10, op.avgMinutes)) * 12)));
      }
      if (isSpecialty && catStat && catStat.completed > 0) {
        speedScore = Math.min(25, speedScore + 4);
      }

      // 4) Success rate & workload fairness (0 - 20)
      const reliabilityScore = Math.round((op.successRate / 100) * 14);
      const balanceScore = op.completedToday <= avgToday ? 6 : op.completedToday <= avgToday + 1 ? 3 : 1;
      if (op.successRate >= 90 && op.completedTotal >= 2) {
        reasons.push(`نرخ موفقیت ${op.successRate}٪`);
      }

      const totalScore = Math.min(
        100,
        availabilityScore + idleScore + speedScore + reliabilityScore + balanceScore
      );

      return {
        operatorId: op.id,
        displayName: op.displayName,
        username: op.username,
        state: op.state,
        activeOrdersCount: op.activeOrdersCount,
        idleMinutes: op.idleMinutes,
        completedToday: op.completedToday,
        failedToday: op.failedToday,
        completedMonth: op.completedMonth,
        failedMonth: op.failedMonth,
        categoryAvgMinutes: catStat?.avgMinutes || op.avgMinutes,
        categoryCompleted: catStat?.completed || 0,
        successRate: op.successRate,
        score: totalScore,
        breakdown: {
          availability: availabilityScore,
          idle: idleScore,
          speed: speedScore,
          reliability: reliabilityScore + balanceScore,
        },
        reasons,
      };
    })
    .sort((a, b) => b.score - a.score || a.activeOrdersCount - b.activeOrdersCount || b.idleMinutes - a.idleMinutes);
}

// =========================================================================
// TIME-SERIES & DASHBOARD AGGREGATORS
// =========================================================================
function buildDailySeries(orders: OrderRecord[], days = 12) {
  const now = new Date();
  const series: Array<{
    dateKey: string;
    label: string;
    totalOrders: number;
    completed: number;
    failed: number;
    revenue: number;
    baseCost: number;
    commission: number;
    officeNet: number;
  }> = [];

  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    const key = getDateKey(d.getTime());
    const dayOrders = orders.filter((o) => getDateKey(parseOrderCreatedMs(o)) === key);
    const completedList = dayOrders.filter((o) => o.status_code === 'completed');
    const failedList = dayOrders.filter((o) => FAILED_ORDER_STATUSES.includes(o.status_code));
    const revenue = completedList.reduce((s, o) => s + o.fee_toman, 0);
    const baseCost = completedList.reduce((s, o) => s + o.base_cost_toman, 0);
    const commission = completedList.reduce((s, o) => s + o.operator_commission_toman, 0);
    const officeNet = completedList.reduce((s, o) => s + o.office_net_profit_toman, 0);

    const monthDayLabel = d.toLocaleDateString('fa-IR', {
      month: 'numeric',
      day: 'numeric',
    });

    series.push({
      dateKey: key,
      label: monthDayLabel,
      totalOrders: dayOrders.length,
      completed: completedList.length,
      failed: failedList.length,
      revenue,
      baseCost,
      commission,
      officeNet,
    });
  }
  return series;
}

// =========================================================================
// SESSIONS, COOKIES, SECURITY
// =========================================================================
const sessions = new Map<string, SessionData>();
const loginAttemptsByKey = new Map<string, number[]>();

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) out[key] = decodeURIComponent(val);
  }
  return out;
}

function getSession(req: Request): { sid: string; data: SessionData } | null {
  const cookies = parseCookies(req.headers.cookie);
  const sid = cookies[SESSION_COOKIE];
  if (!sid) return null;
  const data = sessions.get(sid);
  if (!data) return null;
  const acct = db.admins.find((a) => a.id === data.adminId);
  if (!acct || !acct.isActive) {
    sessions.delete(sid);
    return null;
  }
  acct.lastSeenAtMs = Date.now();
  return { sid, data };
}

function isSecureRequest(req: Request): boolean {
  const forwarded = req.headers['x-forwarded-proto'];
  if (typeof forwarded === 'string' && forwarded.split(',')[0].trim() === 'https') {
    return true;
  }
  return req.secure;
}

function setSessionCookie(req: Request, res: Response, sid: string): void {
  const secure = isSecureRequest(req);
  const parts = [
    `${SESSION_COOKIE}=${encodeURIComponent(sid)}`,
    'Path=/',
    'HttpOnly',
    secure ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (secure) {
    parts.push('Secure');
    parts.push('Partitioned');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(req: Request, res: Response): void {
  const secure = isSecureRequest(req);
  const parts = [
    `${SESSION_COOKIE}=`,
    'Path=/',
    'Max-Age=0',
    'HttpOnly',
    secure ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (secure) {
    parts.push('Secure');
    parts.push('Partitioned');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function timingSafeEqualStr(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

function requireAuth(
  req: Request,
  res: Response,
  checkCsrf: boolean,
  requiredRole?: UserRole
): SessionData | null {
  const sess = getSession(req);
  if (!sess) {
    res.status(401).json({
      ok: false,
      error: 'نشست کاربری نامعتبر یا منقضی است. لطفاً دوباره وارد شوید.',
    });
    return null;
  }
  if (requiredRole && sess.data.role !== requiredRole) {
    res.status(403).json({
      ok: false,
      error: 'شما مجوز دسترسی به این بخش را ندارید.',
    });
    return null;
  }
  if (checkCsrf && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method.toUpperCase())) {
    const headerToken = String(req.headers['x-csrf-token'] || '');
    const bodyToken =
      req.body && typeof req.body === 'object' && typeof req.body.csrf_token === 'string'
        ? req.body.csrf_token
        : '';
    const candidate = headerToken || bodyToken;
    if (!candidate || !timingSafeEqualStr(sess.data.csrfToken, candidate)) {
      res.status(403).json({
        ok: false,
        error: 'توکن امنیتی نامعتبر است. صفحه را تازه‌سازی کنید.',
      });
      return null;
    }
  }
  return sess.data;
}

function checkLoginThrottle(key: string): boolean {
  const now = Date.now();
  const prev = (loginAttemptsByKey.get(key) || []).filter((ts) => now - ts < 60000);
  loginAttemptsByKey.set(key, prev);
  return prev.length < 10;
}

function recordFailedLogin(key: string): void {
  const now = Date.now();
  const prev = (loginAttemptsByKey.get(key) || []).filter((ts) => now - ts < 60000);
  prev.push(now);
  loginAttemptsByKey.set(key, prev);
}

function clearLoginThrottle(key: string): void {
  loginAttemptsByKey.delete(key);
}

// =========================================================================
// EXPRESS APP & ROUTES
// =========================================================================
const app = express();
app.set('trust proxy', 1);

app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  next();
});

app.use(express.json({ limit: '1500kb' }));

app.use((err: unknown, _req: Request, res: Response, next: express.NextFunction) => {
  if (err && typeof err === 'object' && 'type' in err && err.type === 'entity.parse.failed') {
    res.status(400).json({ ok: false, error: 'ساختار JSON نامعتبر است.' });
    return;
  }
  next(err);
});

function handleApiRoute(req: Request, res: Response, rawRoute: string): void {
  const method = req.method.toUpperCase();
  const route = rawRoute.replace(/^\/+|\/+$/g, '');
  res.setHeader('Cache-Control', 'no-store');

  if (method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  // =========================================================================
  // PUBLIC ANDROID APP ENDPOINTS (100% COMPATIBLE)
  // =========================================================================
  if (route === 'catalog' && method === 'GET') {
    const serverVer = parseInt(getSetting('catalog_version', '1'), 10) || 1;
    const clientVerHeader = String(req.headers['x-catalog-version'] || '').trim();
    if (/^\d+$/.test(clientVerHeader) && parseInt(clientVerHeader, 10) === serverVer) {
      res.setHeader('X-Catalog-Version', String(serverVer));
      res.status(304).end();
      return;
    }
    const payload = buildCatalogPayload(false);
    res.setHeader('X-Catalog-Version', String(payload.version));
    res.status(200).json(payload);
    return;
  }

  if (route === 'orders' && method === 'POST') {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    let tracking = cleanStr(body.trackingCode, 40);
    if (!tracking) tracking = `ARS-${crypto.randomInt(100000, 999999)}`;
    const userPhone = cleanStr(body.userPhone, 20).replace(/[^0-9+]/g, '');
    let userName = cleanStr(body.userName, 120);
    const serviceId = cleanSlug(body.serviceId, 'srv');
    const srv = db.services.find((s) => s.id === serviceId);
    const serviceTitle = cleanStr(body.serviceTitle || srv?.titleFa || 'سفارش خدمت', 180);
    const categoryId = cleanSlug(body.categoryId || srv?.categoryId || '', '');
    const feeToman = clampInt(body.feeToman ?? srv?.feeToman, 0, 500000000, 0);
    const baseCostToman = srv
      ? srv.baseCostToman
      : defaultBaseCostForService(feeToman, db.accountingSettings.defaultCostRatioPercent);
    const estMinutes = clampInt(body.estimatedMinutes ?? srv?.estimatedMinutes, 5, 43200, 30);
    const notes = cleanStr(body.notes, 1500);
    let status = cleanStr(body.status || 'pending', 20);
    if (!ALLOWED_ORDER_STATUSES.includes(status)) status = 'pending';

    if (!userName && userPhone) {
      const usr = db.users.find((u) => u.phone === userPhone);
      if (usr) userName = `${usr.first_name} ${usr.last_name}`.trim();
    }

    const cleanFields: Record<string, string> = {};
    if (body.submittedFields && typeof body.submittedFields === 'object' && !Array.isArray(body.submittedFields)) {
      for (const [k, v] of Object.entries(body.submittedFields as Record<string, unknown>).slice(0, 40)) {
        const ck = cleanStr(k, 80);
        const cv = cleanStr(v, 600);
        if (ck && cv && !cv.startsWith('content://') && !cv.startsWith('file://')) {
          cleanFields[ck] = cv;
        }
      }
    }
    const fieldsJson = JSON.stringify(cleanFields);
    const now = nowSqlString();
    const existing = db.orders.find((o) => o.tracking_code === tracking);
    if (existing) {
      existing.notes = notes;
      existing.submitted_fields_json = fieldsJson;
      existing.updated_at = now;
      persistDb();
      res.status(201).json({ ok: true, id: existing.id, trackingCode: tracking });
      return;
    }

    const orderId = ++db.counters.orderId;
    const calc = computeCommissionForOrder(
      { fee_toman: feeToman, base_cost_toman: baseCostToman, status_code: status, assigned_operator_id: null },
      undefined,
      db.accountingSettings,
      0
    );
    const order: OrderRecord = {
      id: orderId,
      tracking_code: tracking,
      user_phone: userPhone,
      user_name: userName,
      service_id: serviceId,
      service_title: serviceTitle,
      category_id: categoryId,
      fee_toman: feeToman,
      base_cost_toman: baseCostToman,
      operator_commission_toman: calc.commission,
      office_net_profit_toman: calc.officeNet,
      commission_rule_label: calc.ruleLabel,
      settlement_status: 'unpaid',
      settlement_id: null,
      status_code: status,
      notes,
      submitted_fields_json: fieldsJson,
      attachment_url: null,
      estimated_minutes: estMinutes,
      estimated_completion_at_ms: Date.now() + estMinutes * 60000,
      admin_note: null,
      assigned_operator_id: null,
      assigned_operator_name: null,
      assigned_at_ms: null,
      started_at_ms: null,
      completed_at_ms: null,
      duration_minutes: null,
      assignment_history: [],
      created_at: now,
      updated_at: now,
    };
    db.orders.push(order);
    db.orderMessages.push({
      id: ++db.counters.messageId,
      order_id: orderId,
      is_from_user: 0,
      sender_name: 'سامانه آرسام',
      message_text: `سفارش شما با کد پیگیری ${tracking} با موفقیت دریافت شد.`,
      created_at: now,
    });
    if (notes) {
      db.orderMessages.push({
        id: ++db.counters.messageId,
        order_id: orderId,
        is_from_user: 1,
        sender_name: userName || userPhone || 'مشتری',
        message_text: notes,
        created_at: now,
      });
    }
    persistDb();
    res.status(201).json({ ok: true, id: orderId, trackingCode: tracking });
    return;
  }

  if (route === 'users/sync' && method === 'POST') {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const phone = cleanStr(body.phone, 20).replace(/[^0-9+]/g, '');
    if (phone.length < 10) {
      res.status(400).json({ ok: false, error: 'شماره موبایل معتبر نیست.' });
      return;
    }
    const now = nowSqlString();
    const existing = db.users.find((u) => u.phone === phone);
    if (existing) {
      existing.first_name = cleanStr(body.firstName, 60);
      existing.last_name = cleanStr(body.lastName, 80);
      existing.national_code = cleanStr(body.nationalCode, 10).replace(/[^0-9]/g, '');
      existing.province = cleanStr(body.province || 'تهران', 60);
      existing.city = cleanStr(body.city || 'تهران', 60);
      existing.gender = body.gender === 'female' ? 'female' : 'male';
      existing.email = cleanStr(body.email, 120);
      existing.updated_at = now;
    } else {
      db.users.push({
        id: ++db.counters.userId,
        phone,
        first_name: cleanStr(body.firstName, 60),
        last_name: cleanStr(body.lastName, 80),
        national_code: cleanStr(body.nationalCode, 10).replace(/[^0-9]/g, ''),
        province: cleanStr(body.province || 'تهران', 60),
        city: cleanStr(body.city || 'تهران', 60),
        gender: body.gender === 'female' ? 'female' : 'male',
        email: cleanStr(body.email, 120),
        created_at: now,
        updated_at: now,
      });
    }
    persistDb();
    res.status(200).json({ ok: true });
    return;
  }

  if (route === 'orders/status' && method === 'GET') {
    const tracking = cleanStr(req.query.trackingCode, 40);
    const phone = cleanStr(req.query.phone, 20).replace(/[^0-9+]/g, '');
    if (!tracking || !phone) {
      res.status(400).json({ ok: false, error: 'کد پیگیری و شماره موبایل الزامی است.' });
      return;
    }
    const ord = db.orders.find((o) => o.tracking_code === tracking && o.user_phone === phone);
    if (!ord) {
      res.status(404).json({ ok: false, error: 'سفارش یافت نشد.' });
      return;
    }
    const messages = db.orderMessages
      .filter((m) => m.order_id === ord.id)
      .map((m) => ({
        id: m.id,
        is_from_user: m.is_from_user,
        sender_name: m.sender_name,
        message_text: m.message_text,
        created_at: m.created_at,
      }));
    res.status(200).json({
      ok: true,
      order: {
        id: ord.id,
        tracking_code: ord.tracking_code,
        category_id: ord.category_id,
        service_title: ord.service_title,
        fee_toman: ord.fee_toman,
        status_code: ord.status_code,
        assigned_operator_name: ord.assigned_operator_name,
        estimated_minutes: ord.estimated_minutes,
        estimated_completion_at_ms: ord.estimated_completion_at_ms,
        admin_note: ord.admin_note,
        updated_at: ord.updated_at,
      },
      messages,
    });
    return;
  }

  if (route === 'orders/message' && method === 'POST') {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const tracking = cleanStr(body.trackingCode, 40);
    const phone = cleanStr(body.phone || body.userPhone, 20).replace(/[^0-9+]/g, '');
    const text = cleanStr(body.text || body.message, 800);
    if (!tracking || !phone || !text) {
      res.status(400).json({ ok: false, error: 'کد پیگیری، شماره موبایل و متن پیام الزامی است.' });
      return;
    }
    const ord = db.orders.find((o) => o.tracking_code === tracking && o.user_phone === phone);
    if (!ord) {
      res.status(404).json({ ok: false, error: 'سفارش یافت نشد.' });
      return;
    }
    const now = nowSqlString();
    const senderName = cleanStr(body.senderName || ord.user_name || phone, 80);
    const msg: OrderMessageRecord = {
      id: ++db.counters.messageId,
      order_id: ord.id,
      is_from_user: 1,
      sender_name: senderName,
      message_text: text,
      created_at: now,
    };
    db.orderMessages.push(msg);
    ord.updated_at = now;
    persistDb();
    res.status(201).json({
      ok: true,
      message: {
        id: msg.id,
        is_from_user: msg.is_from_user,
        sender_name: msg.sender_name,
        message_text: msg.message_text,
        created_at: msg.created_at,
      },
    });
    return;
  }

  if (route === 'orders/cancel' && method === 'POST') {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const tracking = cleanStr(body.trackingCode, 40);
    const phone = cleanStr(body.phone || body.userPhone, 20).replace(/[^0-9+]/g, '');
    if (!tracking || !phone) {
      res.status(400).json({ ok: false, error: 'کد پیگیری و شماره موبایل الزامی است.' });
      return;
    }
    const ord = db.orders.find((o) => o.tracking_code === tracking && o.user_phone === phone);
    if (!ord) {
      res.status(404).json({ ok: false, error: 'سفارش یافت نشد.' });
      return;
    }
    if (ord.status_code === 'completed' || ord.status_code === 'failed') {
      res.status(409).json({ ok: false, error: 'سفارش نهایی‌شده قابل لغو نیست.' });
      return;
    }
    if (ord.status_code !== 'cancelled') {
      const now = nowSqlString();
      ord.status_code = 'cancelled';
      ord.operator_commission_toman = 0;
      ord.office_net_profit_toman = 0;
      ord.commission_rule_label = 'سفارش لغو شده';
      ord.updated_at = now;
      db.orderMessages.push({
        id: ++db.counters.messageId,
        order_id: ord.id,
        is_from_user: 0,
        sender_name: 'سامانه آرسام',
        message_text: 'این سفارش بنا به درخواست مشتری لغو شد.',
        created_at: now,
      });
      persistDb();
    }
    res.status(200).json({ ok: true, status_code: ord.status_code });
    return;
  }

  if (route === 'notifications' && method === 'GET') {
    const phone = cleanStr(req.query.phone, 20).replace(/[^0-9+]/g, '');
    const list = db.notifications
      .filter((n) => n.user_phone === '*' || n.user_phone === 'ALL' || (phone && n.user_phone === phone))
      .slice()
      .sort((a, b) => b.id - a.id)
      .slice(0, 50)
      .map((n) => ({
        id: n.id,
        title: n.title,
        body: n.body,
        notif_type: n.notif_type,
        is_read: n.is_read,
        created_at: n.created_at,
      }));
    res.status(200).json({ ok: true, notifications: list });
    return;
  }

  // =========================================================================
  // AUTHENTICATION (SUPER ADMIN + OPERATORS)
  // =========================================================================
  if (route === 'admin/login' && method === 'POST') {
    const ipKey = req.ip || 'unknown';
    if (!checkLoginThrottle(ipKey)) {
      res.status(429).json({ ok: false, error: 'تعداد تلاش ناموفق زیاد است. لطفاً یک دقیقه صبر کنید.' });
      return;
    }
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const username = cleanStr(body.username, 60);
    const password = typeof body.password === 'string' ? body.password : '';
    const account = db.admins.find((a) => a.username === username && a.isActive);
    if (!account || !verifyPassword(password, account.passwordHash)) {
      recordFailedLogin(ipKey);
      res.status(401).json({ ok: false, error: 'نام کاربری یا رمز عبور نادرست است یا حساب غیرفعال شده است.' });
      return;
    }
    clearLoginThrottle(ipKey);

    const prevSess = getSession(req);
    if (prevSess) sessions.delete(prevSess.sid);

    const sid = crypto.randomBytes(32).toString('hex');
    const csrfToken = crypto.randomBytes(32).toString('hex');
    sessions.set(sid, {
      adminId: account.id,
      username: account.username,
      displayName: account.displayName,
      role: account.role,
      csrfToken,
      createdAt: Date.now(),
    });
    account.lastLoginAt = nowSqlString();
    account.lastSeenAtMs = Date.now();
    account.presenceStatus = 'online';
    persistDb();
    setSessionCookie(req, res, sid);

    res.status(200).json({
      ok: true,
      id: account.id,
      username: account.username,
      displayName: account.displayName,
      role: account.role,
      presenceStatus: account.presenceStatus,
      csrfToken,
      defaultWarn: account.role === 'super_admin' && username === 'admin' && password === 'admin',
    });
    return;
  }

  if (route === 'admin/logout' && method === 'POST') {
    const sess = getSession(req);
    if (sess) {
      const acct = db.admins.find((a) => a.id === sess.data.adminId);
      if (acct && acct.role === 'operator') {
        acct.presenceStatus = 'offline';
        acct.lastSeenAtMs = Date.now();
        persistDb();
      }
      sessions.delete(sess.sid);
    }
    clearSessionCookie(req, res);
    res.status(200).json({ ok: true });
    return;
  }

  if (route === 'admin/me' && method === 'GET') {
    const sess = getSession(req);
    if (!sess) {
      res.status(401).json({ ok: false });
      return;
    }
    const acct = db.admins.find((a) => a.id === sess.data.adminId);
    res.status(200).json({
      ok: true,
      id: sess.data.adminId,
      username: sess.data.username,
      displayName: sess.data.displayName,
      role: sess.data.role,
      presenceStatus: acct?.presenceStatus || 'online',
      csrfToken: sess.data.csrfToken,
    });
    return;
  }

  if (route === 'admin/change-password' && method === 'POST') {
    const sess = requireAuth(req, res, true);
    if (!sess) return;
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const current = typeof body.currentPassword === 'string' ? body.currentPassword : '';
    const newPass = typeof body.newPassword === 'string' ? body.newPassword : '';
    const newUser = cleanStr(body.newUsername, 60);
    if (newPass.length < 6) {
      res.status(400).json({ ok: false, error: 'رمز عبور جدید باید حداقل ۶ کاراکتر باشد.' });
      return;
    }
    const acct = db.admins.find((a) => a.id === sess.adminId);
    if (!acct || !verifyPassword(current, acct.passwordHash)) {
      res.status(401).json({ ok: false, error: 'رمز عبور فعلی نادرست است.' });
      return;
    }
    if (newUser && newUser !== acct.username) {
      if (db.admins.some((a) => a.username === newUser && a.id !== acct.id)) {
        res.status(400).json({ ok: false, error: 'این نام کاربری قبلاً ثبت شده است.' });
        return;
      }
      if (sess.role === 'super_admin') {
        acct.username = newUser;
        sess.username = newUser;
      }
    }
    acct.passwordHash = hashPassword(newPass);
    persistDb();
    res.status(200).json({ ok: true, username: acct.username });
    return;
  }

  // =========================================================================
  // DASHBOARD (SCOPED BY ROLE)
  // =========================================================================
  if (route === 'admin/dashboard' && method === 'GET') {
    const sess = requireAuth(req, res, false);
    if (!sess) return;

    const catalog = buildCatalogPayload(true);
    const nowMs = Date.now();
    const todayKey = getDateKey(nowMs);
    const monthKey = getMonthKey(nowMs);

    if (sess.role === 'operator') {
      const acct = db.admins.find((a) => a.id === sess.adminId)!;
      const metrics = computeOperatorMetrics(acct);
      const myOrders = db.orders.filter((o) => o.assigned_operator_id === sess.adminId);
      const dailySeries = buildDailySeries(myOrders, 12);
      const recentOrders = myOrders
        .slice()
        .sort((a, b) => b.id - a.id)
        .slice(0, 8);
      res.status(200).json({
        ok: true,
        role: 'operator',
        operatorMetrics: metrics,
        dailySeries,
        recentOrders,
        statusBreakdown: [
          { key: 'pending', label: 'ثبت‌شده', count: myOrders.filter((o) => o.status_code === 'pending').length },
          { key: 'reviewing', label: 'بررسی مدارک', count: myOrders.filter((o) => o.status_code === 'reviewing').length },
          { key: 'in_progress', label: 'در حال انجام', count: myOrders.filter((o) => o.status_code === 'in_progress').length },
          { key: 'completed', label: 'تکمیل‌شده', count: myOrders.filter((o) => o.status_code === 'completed').length },
          { key: 'failed', label: 'ناموفق / لغو', count: myOrders.filter((o) => FAILED_ORDER_STATUSES.includes(o.status_code)).length },
        ],
        catalog: {
          version: catalog.version,
          categories: catalog.categories,
          services: catalog.services,
          featuredOffers: [],
          storeNoticeFa: catalog.storeNoticeFa,
        },
      });
      return;
    }

    const operators = getAllOperatorMetrics();
    const completedOrders = db.orders.filter((o) => o.status_code === 'completed');
    const failedOrders = db.orders.filter((o) => FAILED_ORDER_STATUSES.includes(o.status_code));
    const activeOrders = db.orders.filter((o) => ACTIVE_ORDER_STATUSES.includes(o.status_code));
    const unassignedOrders = activeOrders.filter((o) => !o.assigned_operator_id);

    const monthCompleted = completedOrders.filter((o) => getMonthKey(parseOrderCreatedMs(o)) === monthKey);
    const todayOrders = db.orders.filter((o) => getDateKey(parseOrderCreatedMs(o)) === todayKey);

    const totalRevenue = completedOrders.reduce((s, o) => s + o.fee_toman, 0);
    const totalBaseCost = completedOrders.reduce((s, o) => s + o.base_cost_toman, 0);
    const totalCommission = completedOrders.reduce((s, o) => s + o.operator_commission_toman, 0);
    const totalOfficeNet = completedOrders.reduce((s, o) => s + o.office_net_profit_toman, 0);
    const unpaidCommission = completedOrders
      .filter((o) => o.settlement_status === 'unpaid')
      .reduce((s, o) => s + o.operator_commission_toman, 0);

    const avgTurnaroundMin = (() => {
      const withDur = completedOrders.filter((o) => o.duration_minutes && o.duration_minutes > 0);
      if (!withDur.length) return 0;
      return Math.round(withDur.reduce((s, o) => s + (o.duration_minutes || 0), 0) / withDur.length);
    })();

    const categoryStats = catalog.categories.map((c) => {
      const catOrders = db.orders.filter((o) => o.category_id === c.id);
      const catDone = catOrders.filter((o) => o.status_code === 'completed');
      const withDur = catDone.filter((o) => o.duration_minutes && o.duration_minutes > 0);
      return {
        id: c.id,
        title: c.shortTitleFa,
        colorHex: c.colorHex,
        servicesCount: catalog.services.filter((s) => s.categoryId === c.id).length,
        ordersCount: catOrders.length,
        completedCount: catDone.length,
        revenue: catDone.reduce((s, o) => s + o.fee_toman, 0),
        avgMinutes: withDur.length
          ? Math.round(withDur.reduce((s, o) => s + (o.duration_minutes || 0), 0) / withDur.length)
          : 0,
      };
    });

    const pendingWithRecommendation = activeOrders
      .slice()
      .sort((a, b) => (a.assigned_operator_id ? 1 : 0) - (b.assigned_operator_id ? 1 : 0) || b.id - a.id)
      .slice(0, 6)
      .map((o) => ({
        ...o,
        topRecommendation: recommendOperators(o.category_id, o.service_id)[0] || null,
      }));

    res.status(200).json({
      ok: true,
      role: 'super_admin',
      stats: {
        categoriesCount: catalog.categories.length,
        servicesCount: catalog.services.length,
        remoteCount: catalog.services.filter((s) => s.isRemote).length,
        fieldsCount: catalog.services.reduce((sum, s) => sum + (s.formFields?.length || 0), 0),
        offersCount: catalog.featuredOffers.length,
        usersCount: db.users.length,
        ordersCount: db.orders.length,
        todayOrdersCount: todayOrders.length,
        monthCompletedCount: monthCompleted.length,
        completedCount: completedOrders.length,
        failedCount: failedOrders.length,
        activeOrdersCount: activeOrders.length,
        unassignedCount: unassignedOrders.length,
        operatorsTotal: operators.length,
        operatorsWorking: operators.filter((o) => o.state === 'working').length,
        operatorsIdle: operators.filter((o) => o.state === 'idle').length,
        operatorsOffline: operators.filter((o) => o.state === 'offline').length,
        avgTurnaroundMin,
        totalRevenue,
        totalBaseCost,
        totalCommission,
        totalOfficeNet,
        unpaidCommission,
        catalogVersion: catalog.version,
        supportPhone: getSetting('support_phone', '02188001234'),
        storeNoticeFa: catalog.storeNoticeFa,
        accountingMethod: db.accountingSettings.globalMethod,
      },
      dailySeries: buildDailySeries(db.orders, 12),
      statusBreakdown: [
        { key: 'pending', label: 'در انتظار', count: db.orders.filter((o) => o.status_code === 'pending').length },
        { key: 'reviewing', label: 'بررسی مدارک', count: db.orders.filter((o) => o.status_code === 'reviewing').length },
        { key: 'in_progress', label: 'در حال انجام', count: db.orders.filter((o) => o.status_code === 'in_progress').length },
        { key: 'completed', label: 'تکمیل‌شده', count: completedOrders.length },
        { key: 'failed', label: 'ناموفق / لغو', count: failedOrders.length },
      ],
      categoryStats,
      operators,
      pendingQueue: pendingWithRecommendation,
      recentOrders: db.orders.slice().sort((a, b) => b.id - a.id).slice(0, 8),
      catalog,
    });
    return;
  }

  // =========================================================================
  // OPERATOR MANAGEMENT & LIVE MONITORING
  // =========================================================================
  if (route === 'admin/operators' && method === 'GET') {
    const sess = requireAuth(req, res, false, 'super_admin');
    if (!sess) return;
    res.status(200).json({ ok: true, operators: getAllOperatorMetrics() });
    return;
  }

  if (route === 'admin/operators' && (method === 'POST' || method === 'PUT')) {
    const sess = requireAuth(req, res, true, 'super_admin');
    if (!sess) return;
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const id = clampInt(body.id, 0, Number.MAX_SAFE_INTEGER, 0);
    const displayName = cleanStr(body.displayName, 100);
    const username = cleanStr(body.username, 60).replace(/[^a-zA-Z0-9._-]/g, '');
    const phone = cleanStr(body.phone, 20).replace(/[^0-9+]/g, '');
    const password = typeof body.password === 'string' ? body.password : '';
    const isActive = body.isActive !== undefined ? Boolean(body.isActive) : true;
    const presenceStatus: 'online' | 'offline' =
      body.presenceStatus === 'offline' ? 'offline' : 'online';
    const specialtyCategories = Array.isArray(body.specialtyCategories)
      ? body.specialtyCategories.map((c) => cleanSlug(c, '')).filter(Boolean)
      : [];

    const rawRule = (body.commissionRule && typeof body.commissionRule === 'object'
      ? body.commissionRule
      : {}) as Record<string, unknown>;
    const rawMode = cleanStr(rawRule.mode || 'global', 32);
    const allowedOpModes = ['global', 'gross_percent', 'profit_percent', 'fixed_per_order', 'hybrid'];
    const commissionRule: OperatorCommissionRule = {
      mode: (allowedOpModes.includes(rawMode) ? rawMode : 'global') as OperatorCommissionRule['mode'],
      ratePercent: clampInt(rawRule.ratePercent, 0, 100, 40),
      fixedAmountToman: clampInt(rawRule.fixedAmountToman, 0, 50000000, 0),
    };

    if (!displayName || !username) {
      res.status(400).json({ ok: false, error: 'نام نمایشی و نام کاربری اپراتور الزامی است.' });
      return;
    }

    if (id > 0) {
      const op = db.admins.find((a) => a.id === id && a.role === 'operator');
      if (!op) {
        res.status(404).json({ ok: false, error: 'اپراتور یافت نشد.' });
        return;
      }
      if (db.admins.some((a) => a.username === username && a.id !== id)) {
        res.status(400).json({ ok: false, error: 'این نام کاربری قبلاً استفاده شده است.' });
        return;
      }
      op.displayName = displayName;
      op.username = username;
      op.phone = phone;
      op.isActive = isActive;
      op.presenceStatus = isActive ? presenceStatus : 'offline';
      op.specialtyCategories = specialtyCategories;
      op.commissionRule = commissionRule;
      if (password) {
        if (password.length < 6) {
          res.status(400).json({ ok: false, error: 'رمز عبور باید حداقل ۶ کاراکتر باشد.' });
          return;
        }
        op.passwordHash = hashPassword(password);
      }
      recomputeUnsettledCommissions();
      res.status(200).json({ ok: true, operator: computeOperatorMetrics(op) });
      return;
    }

    if (password.length < 6) {
      res.status(400).json({ ok: false, error: 'برای ایجاد اپراتور جدید، رمز عبور حداقل ۶ کاراکتری الزامی است.' });
      return;
    }
    if (db.admins.some((a) => a.username === username)) {
      res.status(400).json({ ok: false, error: 'این نام کاربری قبلاً ثبت شده است.' });
      return;
    }

    const newOp: AccountRecord = {
      id: ++db.counters.adminId,
      username,
      passwordHash: hashPassword(password),
      displayName,
      role: 'operator',
      phone,
      specialtyCategories,
      presenceStatus: isActive ? presenceStatus : 'offline',
      isActive,
      commissionRule,
      lastLoginAt: null,
      lastSeenAtMs: Date.now(),
      lastCompletedAtMs: null,
      createdAt: nowSqlString(),
    };
    db.admins.push(newOp);
    persistDb();
    res.status(201).json({ ok: true, operator: computeOperatorMetrics(newOp) });
    return;
  }

  if (route === 'admin/operators' && method === 'DELETE') {
    const sess = requireAuth(req, res, true, 'super_admin');
    if (!sess) return;
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const id = clampInt(body.id ?? req.query.id, 0, Number.MAX_SAFE_INTEGER, 0);
    const op = db.admins.find((a) => a.id === id && a.role === 'operator');
    if (!op) {
      res.status(404).json({ ok: false, error: 'اپراتور یافت نشد.' });
      return;
    }
    // Unassign active orders safely rather than deleting historical records
    for (const o of db.orders) {
      if (o.assigned_operator_id === id && ACTIVE_ORDER_STATUSES.includes(o.status_code)) {
        o.assignment_history.push({
          at: nowSqlString(),
          fromOperatorId: op.id,
          fromOperatorName: op.displayName,
          toOperatorId: null,
          toOperatorName: 'صف انتظار',
          byAdminName: sess.displayName,
          note: 'حذف حساب اپراتور',
        });
        o.assigned_operator_id = null;
        o.assigned_operator_name = null;
      }
    }
    db.admins = db.admins.filter((a) => a.id !== id);
    persistDb();
    res.status(200).json({ ok: true });
    return;
  }

  if (route === 'admin/operators/status' && method === 'PATCH') {
    const sess = requireAuth(req, res, true);
    if (!sess) return;
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const targetId =
      sess.role === 'super_admin' && body.id
        ? clampInt(body.id, 0, Number.MAX_SAFE_INTEGER, 0)
        : sess.adminId;
    const acct = db.admins.find((a) => a.id === targetId);
    if (!acct) {
      res.status(404).json({ ok: false, error: 'کاربر یافت نشد.' });
      return;
    }
    acct.presenceStatus = body.presenceStatus === 'offline' ? 'offline' : 'online';
    acct.lastSeenAtMs = Date.now();
    persistDb();
    res.status(200).json({ ok: true, presenceStatus: acct.presenceStatus });
    return;
  }

  // =========================================================================
  // SMART DISPATCH / ASSIGNMENT RECOMMENDATIONS
  // =========================================================================
  if (route === 'admin/dispatch/recommend' && method === 'GET') {
    const sess = requireAuth(req, res, false, 'super_admin');
    if (!sess) return;
    const orderId = clampInt(req.query.orderId, 0, Number.MAX_SAFE_INTEGER, 0);
    let categoryId = cleanSlug(req.query.categoryId, '');
    let serviceId = cleanSlug(req.query.serviceId, '');
    if (orderId > 0) {
      const ord = db.orders.find((o) => o.id === orderId);
      if (ord) {
        categoryId = ord.category_id;
        serviceId = ord.service_id;
      }
    }
    const recommendations = recommendOperators(categoryId, serviceId);
    res.status(200).json({ ok: true, categoryId, serviceId, recommendations });
    return;
  }

  if (route === 'admin/orders/assign' && method === 'POST') {
    const sess = requireAuth(req, res, true, 'super_admin');
    if (!sess) return;
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const orderId = clampInt(body.orderId, 0, Number.MAX_SAFE_INTEGER, 0);
    const operatorId =
      body.operatorId === null || body.operatorId === ''
        ? null
        : clampInt(body.operatorId, 0, Number.MAX_SAFE_INTEGER, 0);
    const note = cleanStr(body.note, 300);

    const ord = db.orders.find((o) => o.id === orderId);
    if (!ord) {
      res.status(404).json({ ok: false, error: 'سفارش یافت نشد.' });
      return;
    }

    const targetOp = operatorId
      ? db.admins.find((a) => a.id === operatorId && a.role === 'operator' && a.isActive)
      : undefined;
    if (operatorId && !targetOp) {
      res.status(404).json({ ok: false, error: 'اپراتور انتخاب‌شده فعال نیست یا یافت نشد.' });
      return;
    }

    const prevId = ord.assigned_operator_id;
    const prevName = ord.assigned_operator_name || 'صف انتظار';
    const nowMs = Date.now();
    const nowStr = nowSqlString(new Date(nowMs));

    ord.assigned_operator_id = targetOp ? targetOp.id : null;
    ord.assigned_operator_name = targetOp ? targetOp.displayName : null;
    ord.assigned_at_ms = targetOp ? nowMs : null;
    if (targetOp && ord.status_code === 'pending') {
      ord.status_code = 'reviewing';
      ord.started_at_ms = ord.started_at_ms || nowMs;
    }
    ord.updated_at = nowStr;

    ord.assignment_history = ord.assignment_history || [];
    ord.assignment_history.push({
      at: nowStr,
      fromOperatorId: prevId,
      fromOperatorName: prevName,
      toOperatorId: targetOp ? targetOp.id : null,
      toOperatorName: targetOp ? targetOp.displayName : 'صف انتظار',
      byAdminName: sess.displayName,
      note: note || (prevId ? 'انتقال سفارش بین اپراتورها' : 'تخصیص سفارش'),
    });

    if (ord.settlement_status !== 'settled') {
      const mCount = targetOp ? countOperatorCompletedThisMonth(targetOp.id) : 0;
      const calc = computeCommissionForOrder(ord, targetOp, db.accountingSettings, mCount);
      ord.operator_commission_toman = calc.commission;
      ord.office_net_profit_toman = calc.officeNet;
      ord.commission_rule_label = calc.ruleLabel;
    }

    persistDb();
    res.status(200).json({ ok: true, order: ord });
    return;
  }

  if (route === 'admin/dispatch/auto-assign' && method === 'POST') {
    const sess = requireAuth(req, res, true, 'super_admin');
    if (!sess) return;
    const unassigned = db.orders.filter(
      (o) => ACTIVE_ORDER_STATUSES.includes(o.status_code) && !o.assigned_operator_id
    );
    const assigned: Array<{ orderId: number; trackingCode: string; operatorName: string; score: number }> = [];

    for (const ord of unassigned) {
      const recs = recommendOperators(ord.category_id, ord.service_id).filter(
        (r) => r.state !== 'offline'
      );
      const top = recs[0];
      if (!top) continue;
      const op = db.admins.find((a) => a.id === top.operatorId);
      if (!op) continue;
      const nowMs = Date.now();
      const nowStr = nowSqlString(new Date(nowMs));
      ord.assigned_operator_id = op.id;
      ord.assigned_operator_name = op.displayName;
      ord.assigned_at_ms = nowMs;
      ord.started_at_ms = ord.started_at_ms || nowMs;
      if (ord.status_code === 'pending') ord.status_code = 'reviewing';
      ord.updated_at = nowStr;
      ord.assignment_history.push({
        at: nowStr,
        fromOperatorId: null,
        fromOperatorName: 'صف انتظار',
        toOperatorId: op.id,
        toOperatorName: op.displayName,
        byAdminName: sess.displayName,
        note: `تخصیص خودکار هوشمند (امتیاز ${top.score})`,
      });
      const calc = computeCommissionForOrder(
        ord,
        op,
        db.accountingSettings,
        countOperatorCompletedThisMonth(op.id)
      );
      ord.operator_commission_toman = calc.commission;
      ord.office_net_profit_toman = calc.officeNet;
      ord.commission_rule_label = calc.ruleLabel;
      assigned.push({
        orderId: ord.id,
        trackingCode: ord.tracking_code,
        operatorName: op.displayName,
        score: top.score,
      });
    }
    persistDb();
    res.status(200).json({ ok: true, count: assigned.length, assigned });
    return;
  }

  // =========================================================================
  // ORDERS CRUD & LIVE CHAT (RBAC SCOPED)
  // =========================================================================
  if (route === 'admin/orders' && method === 'GET') {
    const sess = requireAuth(req, res, false);
    if (!sess) return;
    const status = cleanStr(req.query.status || 'all', 20);
    const q = cleanStr(req.query.q, 80).toLowerCase();
    const operatorFilter = cleanStr(req.query.operatorId || 'all', 20);

    let list = db.orders.slice().sort((a, b) => b.id - a.id);
    if (sess.role === 'operator') {
      list = list.filter((o) => o.assigned_operator_id === sess.adminId);
    } else if (operatorFilter === 'unassigned') {
      list = list.filter((o) => !o.assigned_operator_id);
    } else if (/^\d+$/.test(operatorFilter)) {
      const targetOpId = parseInt(operatorFilter, 10);
      list = list.filter((o) => o.assigned_operator_id === targetOpId);
    }

    if (status === 'failed_all') {
      list = list.filter((o) => FAILED_ORDER_STATUSES.includes(o.status_code));
    } else if (status !== 'all' && ALLOWED_ORDER_STATUSES.includes(status)) {
      list = list.filter((o) => o.status_code === status);
    }

    if (q) {
      list = list.filter(
        (o) =>
          o.tracking_code.toLowerCase().includes(q) ||
          o.user_phone.toLowerCase().includes(q) ||
          o.user_name.toLowerCase().includes(q) ||
          o.service_title.toLowerCase().includes(q) ||
          (o.assigned_operator_name || '').toLowerCase().includes(q)
      );
    }
    res.status(200).json({ ok: true, orders: list.slice(0, 300) });
    return;
  }

  if (route === 'admin/orders/create' && method === 'POST') {
    const sess = requireAuth(req, res, true, 'super_admin');
    if (!sess) return;
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const serviceId = cleanSlug(body.serviceId, '');
    const srv = db.services.find((s) => s.id === serviceId);
    if (!srv) {
      res.status(400).json({ ok: false, error: 'خدمت انتخاب‌شده معتبر نیست.' });
      return;
    }
    const userName = cleanStr(body.userName, 120) || 'مشتری حضوری';
    const userPhone = cleanStr(body.userPhone, 20).replace(/[^0-9+]/g, '') || '09000000000';
    const feeToman = clampInt(body.feeToman ?? srv.feeToman, 0, 500000000, srv.feeToman);
    const baseCostToman = clampInt(body.baseCostToman ?? srv.baseCostToman, 0, feeToman, srv.baseCostToman);
    const notes = cleanStr(body.notes, 1000);
    const assignMode = cleanStr(body.assignMode || 'none', 20);
    const rawOpId =
      body.operatorId === null || body.operatorId === ''
        ? null
        : clampInt(body.operatorId, 0, Number.MAX_SAFE_INTEGER, 0);

    let targetOp: AccountRecord | undefined;
    let assignNote = 'ثبت دستی سفارش';
    if (assignMode === 'auto') {
      const top = recommendOperators(srv.categoryId, srv.id).find((r) => r.state !== 'offline');
      if (top) {
        targetOp = db.admins.find((a) => a.id === top.operatorId);
        assignNote = `تخصیص خودکار هوشمند (امتیاز ${top.score})`;
      }
    } else if (rawOpId) {
      targetOp = db.admins.find((a) => a.id === rawOpId && a.role === 'operator' && a.isActive);
    }

    const nowMs = Date.now();
    const nowStr = nowSqlString(new Date(nowMs));
    const orderId = ++db.counters.orderId;
    const tracking = `ARS-${104500 + orderId}`;
    const initialStatus = targetOp ? 'reviewing' : 'pending';
    const calc = computeCommissionForOrder(
      {
        fee_toman: feeToman,
        base_cost_toman: baseCostToman,
        status_code: initialStatus,
        assigned_operator_id: targetOp ? targetOp.id : null,
      },
      targetOp,
      db.accountingSettings,
      targetOp ? countOperatorCompletedThisMonth(targetOp.id) : 0
    );

    const newOrder: OrderRecord = {
      id: orderId,
      tracking_code: tracking,
      user_phone: userPhone,
      user_name: userName,
      service_id: srv.id,
      service_title: srv.titleFa,
      category_id: srv.categoryId,
      fee_toman: feeToman,
      base_cost_toman: baseCostToman,
      operator_commission_toman: calc.commission,
      office_net_profit_toman: calc.officeNet,
      commission_rule_label: calc.ruleLabel,
      settlement_status: 'unpaid',
      settlement_id: null,
      status_code: initialStatus,
      notes,
      submitted_fields_json: '{}',
      attachment_url: null,
      estimated_minutes: srv.estimatedMinutes || 30,
      estimated_completion_at_ms: nowMs + (srv.estimatedMinutes || 30) * 60000,
      admin_note: null,
      assigned_operator_id: targetOp ? targetOp.id : null,
      assigned_operator_name: targetOp ? targetOp.displayName : null,
      assigned_at_ms: targetOp ? nowMs : null,
      started_at_ms: targetOp ? nowMs : null,
      completed_at_ms: null,
      duration_minutes: null,
      assignment_history: targetOp
        ? [
            {
              at: nowStr,
              fromOperatorId: null,
              fromOperatorName: 'صف انتظار',
              toOperatorId: targetOp.id,
              toOperatorName: targetOp.displayName,
              byAdminName: sess.displayName,
              note: assignNote,
            },
          ]
        : [],
      created_at: nowStr,
      updated_at: nowStr,
    };

    db.orders.push(newOrder);
    db.orderMessages.push({
      id: ++db.counters.messageId,
      order_id: orderId,
      is_from_user: 0,
      sender_name: sess.displayName,
      message_text: `سفارش ${tracking} برای خدمت «${srv.titleFa}» ثبت شد.`,
      created_at: nowStr,
    });
    persistDb();
    res.status(201).json({ ok: true, order: newOrder });
    return;
  }

  if (route === 'admin/order-detail' && method === 'GET') {
    const sess = requireAuth(req, res, false);
    if (!sess) return;
    const id = clampInt(req.query.id, 0, Number.MAX_SAFE_INTEGER, 0);
    const order = db.orders.find((o) => o.id === id);
    if (!order) {
      res.status(404).json({ ok: false, error: 'سفارش یافت نشد.' });
      return;
    }
    if (sess.role === 'operator' && order.assigned_operator_id !== sess.adminId) {
      res.status(403).json({ ok: false, error: 'دسترسی به سفارش سایر اپراتورها مجاز نیست.' });
      return;
    }
    const messages = db.orderMessages
      .filter((m) => m.order_id === id)
      .slice()
      .sort((a, b) => a.id - b.id);
    const recommendations =
      sess.role === 'super_admin'
        ? recommendOperators(order.category_id, order.service_id)
        : [];
    res.status(200).json({ ok: true, order, messages, recommendations });
    return;
  }

  if (route === 'admin/orders' && ['PATCH', 'PUT', 'POST'].includes(method)) {
    const sess = requireAuth(req, res, true);
    if (!sess) return;
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const id = clampInt(body.id, 0, Number.MAX_SAFE_INTEGER, 0);
    const order = db.orders.find((o) => o.id === id);
    if (!order) {
      res.status(404).json({ ok: false, error: 'سفارش یافت نشد.' });
      return;
    }
    if (sess.role === 'operator' && order.assigned_operator_id !== sess.adminId) {
      res.status(403).json({ ok: false, error: 'شما فقط می‌توانید سفارش‌های خودتان را ویرایش کنید.' });
      return;
    }

    const status = cleanStr(body.status || order.status_code, 20);
    if (!ALLOWED_ORDER_STATUSES.includes(status)) {
      res.status(400).json({ ok: false, error: 'وضعیت سفارش نامعتبر است.' });
      return;
    }

    const prevStatus = order.status_code;
    const nowMs = Date.now();
    const nowStr = nowSqlString(new Date(nowMs));

    order.status_code = status;
    order.estimated_minutes = clampInt(body.estimatedMinutes, 1, 43200, order.estimated_minutes);
    order.admin_note = cleanStr(body.adminNote, 1000);
    order.updated_at = nowStr;

    // Only super admin may override base cost or customer fee
    if (sess.role === 'super_admin' && order.settlement_status !== 'settled') {
      if (body.feeToman !== undefined) {
        order.fee_toman = clampInt(body.feeToman, 0, 500000000, order.fee_toman);
      }
      if (body.baseCostToman !== undefined) {
        order.base_cost_toman = clampInt(body.baseCostToman, 0, order.fee_toman, order.base_cost_toman);
      }
    }

    if ((status === 'reviewing' || status === 'in_progress') && !order.started_at_ms) {
      order.started_at_ms = nowMs;
    }
    if (
      (status === 'completed' || FAILED_ORDER_STATUSES.includes(status)) &&
      prevStatus !== status
    ) {
      order.completed_at_ms = nowMs;
      const startRef = order.started_at_ms || order.assigned_at_ms || parseOrderCreatedMs(order);
      order.duration_minutes = Math.max(1, Math.round((nowMs - startRef) / 60000));
      if (order.assigned_operator_id) {
        const op = db.admins.find((a) => a.id === order.assigned_operator_id);
        if (op) op.lastCompletedAtMs = nowMs;
      }
    }

    if (order.settlement_status !== 'settled') {
      const op = order.assigned_operator_id
        ? db.admins.find((a) => a.id === order.assigned_operator_id)
        : undefined;
      const mCount = op ? countOperatorCompletedThisMonth(op.id) : 0;
      const calc = computeCommissionForOrder(order, op, db.accountingSettings, mCount);
      order.operator_commission_toman = calc.commission;
      order.office_net_profit_toman = calc.officeNet;
      order.commission_rule_label = calc.ruleLabel;
    }

    const replyText = cleanStr(body.replyMessage, 1000);
    if (replyText) {
      db.orderMessages.push({
        id: ++db.counters.messageId,
        order_id: id,
        is_from_user: 0,
        sender_name: sess.displayName,
        message_text: replyText,
        created_at: nowStr,
      });
    }
    persistDb();
    res.status(200).json({ ok: true, order });
    return;
  }

  // =========================================================================
  // ADVANCED ACCOUNTING & COMMISSIONS
  // =========================================================================
  if (route === 'admin/accounting/overview' && method === 'GET') {
    const sess = requireAuth(req, res, false);
    if (!sess) return;

    if (sess.role === 'operator') {
      const acct = db.admins.find((a) => a.id === sess.adminId)!;
      const metrics = computeOperatorMetrics(acct);
      const myOrders = db.orders
        .filter((o) => o.assigned_operator_id === sess.adminId)
        .sort((a, b) => b.id - a.id);
      const mySettlements = db.settlements
        .filter((s) => s.operator_id === sess.adminId)
        .sort((a, b) => b.id - a.id);
      res.status(200).json({
        ok: true,
        role: 'operator',
        metrics,
        orders: myOrders,
        settlements: mySettlements,
        dailySeries: buildDailySeries(myOrders, 12),
      });
      return;
    }

    const completed = db.orders.filter((o) => o.status_code === 'completed');
    const unpaid = completed.filter((o) => o.settlement_status === 'unpaid');
    const settled = completed.filter((o) => o.settlement_status === 'settled');

    const totalRevenue = completed.reduce((s, o) => s + o.fee_toman, 0);
    const totalBaseCost = completed.reduce((s, o) => s + o.base_cost_toman, 0);
    const totalGrossProfit = Math.max(0, totalRevenue - totalBaseCost);
    const totalCommission = completed.reduce((s, o) => s + o.operator_commission_toman, 0);
    const totalOfficeNet = completed.reduce((s, o) => s + o.office_net_profit_toman, 0);
    const unpaidCommission = unpaid.reduce((s, o) => s + o.operator_commission_toman, 0);
    const settledCommission = settled.reduce((s, o) => s + o.operator_commission_toman, 0);

    const operators = getAllOperatorMetrics();
    const byCategory = db.categories.map((c) => {
      const list = completed.filter((o) => o.category_id === c.id);
      const rev = list.reduce((s, o) => s + o.fee_toman, 0);
      const cost = list.reduce((s, o) => s + o.base_cost_toman, 0);
      const comm = list.reduce((s, o) => s + o.operator_commission_toman, 0);
      return {
        categoryId: c.id,
        title: c.shortTitleFa,
        orders: list.length,
        revenue: rev,
        baseCost: cost,
        commission: comm,
        officeNet: rev - cost - comm,
      };
    }).sort((a, b) => b.revenue - a.revenue);

    res.status(200).json({
      ok: true,
      role: 'super_admin',
      settings: db.accountingSettings,
      summary: {
        completedCount: completed.length,
        totalRevenue,
        totalBaseCost,
        totalGrossProfit,
        totalCommission,
        totalOfficeNet,
        unpaidCommission,
        settledCommission,
      },
      operators,
      byCategory,
      dailySeries: buildDailySeries(db.orders, 14),
      settlements: db.settlements.slice().sort((a, b) => b.id - a.id),
    });
    return;
  }

  if (route === 'admin/accounting/settings' && method === 'POST') {
    const sess = requireAuth(req, res, true, 'super_admin');
    if (!sess) return;
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const allowedMethods: CommissionMode[] = [
      'gross_percent',
      'profit_percent',
      'fixed_per_order',
      'tiered_monthly',
      'hybrid',
    ];
    const m = cleanStr(body.globalMethod, 32) as CommissionMode;
    if (!allowedMethods.includes(m)) {
      res.status(400).json({ ok: false, error: 'روش محاسبه پورسانت نامعتبر است.' });
      return;
    }

    const tiersRaw = Array.isArray(body.tiers) ? body.tiers : db.accountingSettings.tiers;
    const tiers: TierRule[] = tiersRaw
      .slice(0, 6)
      .map((t: unknown) => {
        const obj = (t && typeof t === 'object' ? t : {}) as Record<string, unknown>;
        return {
          minOrders: clampInt(obj.minOrders, 0, 10000, 0),
          maxOrders:
            obj.maxOrders === null || obj.maxOrders === '' || obj.maxOrders === undefined
              ? null
              : clampInt(obj.maxOrders, 0, 10000, 0),
          percent: clampInt(obj.percent, 0, 100, 30),
        };
      })
      .sort((a, b) => a.minOrders - b.minOrders);

    db.accountingSettings = {
      globalMethod: m,
      grossPercent: clampInt(body.grossPercent, 0, 100, 25),
      profitPercent: clampInt(body.profitPercent, 0, 100, 40),
      fixedAmountToman: clampInt(body.fixedAmountToman, 0, 50000000, 20000),
      hybridFixedToman: clampInt(body.hybridFixedToman, 0, 50000000, 10000),
      hybridProfitPercent: clampInt(body.hybridProfitPercent, 0, 100, 25),
      defaultCostRatioPercent: clampInt(body.defaultCostRatioPercent, 0, 95, 30),
      tiers: tiers.length ? tiers : defaultAccountingSettings().tiers,
    };

    recomputeUnsettledCommissions();
    res.status(200).json({ ok: true, settings: db.accountingSettings });
    return;
  }

  if (route === 'admin/accounting/operator-rule' && method === 'POST') {
    const sess = requireAuth(req, res, true, 'super_admin');
    if (!sess) return;
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const operatorId = clampInt(body.operatorId, 0, Number.MAX_SAFE_INTEGER, 0);
    const op = db.admins.find((a) => a.id === operatorId && a.role === 'operator');
    if (!op) {
      res.status(404).json({ ok: false, error: 'اپراتور یافت نشد.' });
      return;
    }
    const modeRaw = cleanStr(body.mode || 'global', 32);
    const allowedOpModes = ['global', 'gross_percent', 'profit_percent', 'fixed_per_order', 'hybrid'];
    op.commissionRule = {
      mode: (allowedOpModes.includes(modeRaw) ? modeRaw : 'global') as OperatorCommissionRule['mode'],
      ratePercent: clampInt(body.ratePercent, 0, 100, 40),
      fixedAmountToman: clampInt(body.fixedAmountToman, 0, 50000000, 0),
    };
    recomputeUnsettledCommissions();
    res.status(200).json({ ok: true, operator: computeOperatorMetrics(op) });
    return;
  }

  if (route === 'admin/accounting/settle' && method === 'POST') {
    const sess = requireAuth(req, res, true, 'super_admin');
    if (!sess) return;
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const operatorId = clampInt(body.operatorId, 0, Number.MAX_SAFE_INTEGER, 0);
    const op = db.admins.find((a) => a.id === operatorId && a.role === 'operator');
    if (!op) {
      res.status(404).json({ ok: false, error: 'اپراتور یافت نشد.' });
      return;
    }
    const unpaid = db.orders.filter(
      (o) =>
        o.assigned_operator_id === operatorId &&
        o.status_code === 'completed' &&
        o.settlement_status === 'unpaid'
    );
    if (!unpaid.length) {
      res.status(400).json({ ok: false, error: 'سفارش تسویه‌نشده‌ای برای این اپراتور وجود ندارد.' });
      return;
    }
    const settlementId = ++db.counters.settlementId;
    const gross = unpaid.reduce((s, o) => s + o.fee_toman, 0);
    const baseCost = unpaid.reduce((s, o) => s + o.base_cost_toman, 0);
    const comm = unpaid.reduce((s, o) => s + o.operator_commission_toman, 0);
    const net = unpaid.reduce((s, o) => s + o.office_net_profit_toman, 0);
    const referenceCode =
      cleanStr(body.referenceCode, 60) || `PAY-${new Date().getFullYear()}-${String(settlementId).padStart(4, '0')}`;
    const note = cleanStr(body.note, 300);

    const record: SettlementRecord = {
      id: settlementId,
      operator_id: op.id,
      operator_name: op.displayName,
      order_count: unpaid.length,
      gross_fee_toman: gross,
      base_cost_toman: baseCost,
      commission_toman: comm,
      office_net_toman: net,
      reference_code: referenceCode,
      note,
      settled_by: sess.displayName,
      created_at: nowSqlString(),
    };
    db.settlements.push(record);
    for (const o of unpaid) {
      o.settlement_status = 'settled';
      o.settlement_id = settlementId;
    }
    persistDb();
    res.status(200).json({ ok: true, settlement: record });
    return;
  }

  if (route === 'admin/accounting/export' && method === 'GET') {
    const sess = requireAuth(req, res, false, 'super_admin');
    if (!sess) return;
    const headers = [
      'کد پیگیری',
      'تاریخ',
      'خدمت',
      'دسته',
      'مشتری',
      'اپراتور',
      'وضعیت',
      'مبلغ کل (تومان)',
      'هزینه اصلی (تومان)',
      'پورسانت اپراتور (تومان)',
      'سود خالص دفتر (تومان)',
      'روش محاسبه',
      'وضعیت تسویه',
    ];
    const rows = db.orders
      .slice()
      .sort((a, b) => b.id - a.id)
      .map((o) =>
        [
          o.tracking_code,
          o.created_at,
          o.service_title,
          o.category_id,
          o.user_name,
          o.assigned_operator_name || 'تخصیص‌نشده',
          o.status_code,
          o.fee_toman,
          o.base_cost_toman,
          o.operator_commission_toman,
          o.office_net_profit_toman,
          o.commission_rule_label,
          o.settlement_status === 'settled' ? 'تسویه‌شده' : 'تسویه‌نشده',
        ]
          .map(csvSafe)
          .join(',')
      );
    const csv = '\uFEFF' + [headers.map(csvSafe).join(','), ...rows].join('\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="arsam-accounting.csv"');
    res.status(200).send(csv);
    return;
  }

  // =========================================================================
  // CATEGORIES, SERVICES, OFFERS (SUPER ADMIN ONLY)
  // =========================================================================
  if (route === 'admin/categories' && (method === 'POST' || method === 'PUT')) {
    const sess = requireAuth(req, res, true, 'super_admin');
    if (!sess) return;
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const id = cleanSlug(body.id, 'cat');
    const titleFa = cleanStr(body.titleFa, 100);
    if (!titleFa) {
      res.status(400).json({ ok: false, error: 'نام دسته‌بندی الزامی است.' });
      return;
    }
    const record: CategoryRecord = {
      id,
      titleFa,
      shortTitleFa: cleanStr(body.shortTitleFa || titleFa, 50),
      iconKey: cleanIconKey(body.iconKey, 'doc'),
      colorHex: cleanHex(body.colorHex, '#1668F3'),
      subtitleFa: cleanStr(body.subtitleFa, 220),
      sortOrder: clampInt(body.sortOrder, 0, 999, 0),
      isActive: body.isActive !== undefined ? Boolean(body.isActive) : true,
    };
    const idx = db.categories.findIndex((c) => c.id === id);
    if (idx >= 0) db.categories[idx] = record;
    else db.categories.push(record);
    const version = bumpCatalogVersion();
    res.status(200).json({ ok: true, id, version });
    return;
  }

  if (route === 'admin/categories' && method === 'DELETE') {
    const sess = requireAuth(req, res, true, 'super_admin');
    if (!sess) return;
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const id = cleanSlug(body.id ?? req.query.id, '');
    if (!id) {
      res.status(400).json({ ok: false, error: 'شناسه دسته‌بندی نامعتبر است.' });
      return;
    }
    db.categories = db.categories.filter((c) => c.id !== id);
    db.services = db.services.filter((s) => s.categoryId !== id);
    const version = bumpCatalogVersion();
    res.status(200).json({ ok: true, version });
    return;
  }

  if (route === 'admin/services' && (method === 'POST' || method === 'PUT')) {
    const sess = requireAuth(req, res, true, 'super_admin');
    if (!sess) return;
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const id = cleanSlug(body.id, 'srv');
    const categoryId = cleanSlug(body.categoryId, '');
    const titleFa = cleanStr(body.titleFa, 160);
    if (!titleFa || !categoryId) {
      res.status(400).json({ ok: false, error: 'عنوان خدمت و دسته‌بندی الزامی است.' });
      return;
    }
    const feeToman = clampInt(body.feeToman, 0, 500000000, 0);
    const baseCostToman = clampInt(
      body.baseCostToman ?? defaultBaseCostForService(feeToman, db.accountingSettings.defaultCostRatioPercent),
      0,
      feeToman,
      0
    );
    const docs = Array.isArray(body.requiredDocs)
      ? body.requiredDocs.slice(0, 30).map((d) => cleanStr(d, 240)).filter(Boolean)
      : [];
    const steps = Array.isArray(body.stepsFa)
      ? body.stepsFa.slice(0, 20).map((st) => cleanStr(st, 240)).filter(Boolean)
      : [];
    const formFields: FormFieldRecord[] = [];
    if (Array.isArray(body.formFields)) {
      body.formFields.slice(0, 40).forEach((raw, idx) => {
        if (!raw || typeof raw !== 'object') return;
        const f = raw as Record<string, unknown>;
        const labelFa = cleanStr(f.labelFa, 160);
        if (!labelFa) return;
        const fType = cleanStr(f.type || 'TEXT', 20).toUpperCase();
        formFields.push({
          key: cleanSlug(f.key, `field_${idx + 1}`),
          labelFa,
          hintFa: cleanStr(f.hintFa, 240),
          type: ALLOWED_FIELD_TYPES.includes(fType) ? fType : 'TEXT',
          required: Boolean(f.required),
          options: Array.isArray(f.options)
            ? f.options.slice(0, 30).map((o) => cleanStr(o, 80)).filter(Boolean)
            : [],
        });
      });
    }
    const badge = cleanStr(body.badgeTextFa, 40);
    const record: ServiceRecord = {
      id,
      categoryId,
      titleFa,
      shortTitleFa: cleanStr(body.shortTitleFa || titleFa, 80),
      descriptionFa: cleanStr(body.descriptionFa, 2000),
      simpleTipFa: cleanStr(body.simpleTipFa, 400),
      feeToman,
      baseCostToman,
      turnaroundFa: cleanStr(body.turnaroundFa || '۳۰ دقیقه', 80),
      estimatedMinutes: clampInt(body.estimatedMinutes, 5, 43200, 30),
      isRemote: Boolean(body.isRemote),
      isPopular: Boolean(body.isPopular),
      badgeTextFa: badge || null,
      accentHex: cleanHex(body.accentHex, '#1668F3'),
      iconKey: cleanIconKey(body.iconKey, ''),
      requiredDocs: docs,
      stepsFa: steps,
      formFields,
      sortOrder: clampInt(body.sortOrder, 0, 9999, 0),
      isActive: body.isActive !== undefined ? Boolean(body.isActive) : true,
    };
    const idx = db.services.findIndex((s) => s.id === id);
    if (idx >= 0) db.services[idx] = record;
    else db.services.push(record);
    const version = bumpCatalogVersion();
    res.status(200).json({ ok: true, id, version });
    return;
  }

  if (route === 'admin/services' && method === 'DELETE') {
    const sess = requireAuth(req, res, true, 'super_admin');
    if (!sess) return;
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const id = cleanSlug(body.id ?? req.query.id, '');
    if (!id) {
      res.status(400).json({ ok: false, error: 'شناسه خدمت نامعتبر است.' });
      return;
    }
    db.services = db.services.filter((s) => s.id !== id);
    const version = bumpCatalogVersion();
    res.status(200).json({ ok: true, version });
    return;
  }

  if (route === 'admin/offers' && (method === 'POST' || method === 'PUT')) {
    const sess = requireAuth(req, res, true, 'super_admin');
    if (!sess) return;
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const id = cleanSlug(body.id, 'offer');
    const titleFa = cleanStr(body.titleFa, 140);
    if (!titleFa) {
      res.status(400).json({ ok: false, error: 'عنوان بنر الزامی است.' });
      return;
    }
    const record: OfferRecord = {
      id,
      serviceId: cleanSlug(body.serviceId, ''),
      badgeFa: cleanStr(body.badgeFa || 'پیشنهاد ویژه', 50),
      titleFa,
      subtitleFa: cleanStr(body.subtitleFa, 240),
      buttonFa: cleanStr(body.buttonFa || 'شروع سفارش', 50),
      colorHex: cleanHex(body.colorHex, '#1668F3'),
      accentHex: cleanHex(body.accentHex, '#1FE0A1'),
      imageKey: cleanIconKey(body.imageKey, 'car'),
      sortOrder: clampInt(body.sortOrder, 0, 999, 0),
      isActive: body.isActive !== undefined ? Boolean(body.isActive) : true,
    };
    const idx = db.featuredOffers.findIndex((o) => o.id === id);
    if (idx >= 0) db.featuredOffers[idx] = record;
    else db.featuredOffers.push(record);
    const version = bumpCatalogVersion();
    res.status(200).json({ ok: true, id, version });
    return;
  }

  if (route === 'admin/offers' && method === 'DELETE') {
    const sess = requireAuth(req, res, true, 'super_admin');
    if (!sess) return;
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const id = cleanSlug(body.id ?? req.query.id, '');
    db.featuredOffers = db.featuredOffers.filter((o) => o.id !== id);
    const version = bumpCatalogVersion();
    res.status(200).json({ ok: true, version });
    return;
  }

  // =========================================================================
  // USERS, NOTIFICATIONS, SETTINGS & EXPORT (SUPER ADMIN ONLY)
  // =========================================================================
  if (route === 'admin/users' && method === 'GET') {
    const sess = requireAuth(req, res, false, 'super_admin');
    if (!sess) return;
    const q = cleanStr(req.query.q, 80).toLowerCase();
    let list = db.users.slice().sort((a, b) => b.id - a.id);
    if (q) {
      list = list.filter(
        (u) =>
          u.phone.toLowerCase().includes(q) ||
          u.first_name.toLowerCase().includes(q) ||
          u.last_name.toLowerCase().includes(q) ||
          u.national_code.toLowerCase().includes(q)
      );
    }
    res.status(200).json({ ok: true, users: list.slice(0, 300) });
    return;
  }

  if (route === 'admin/notifications' && method === 'GET') {
    const sess = requireAuth(req, res, false, 'super_admin');
    if (!sess) return;
    res.status(200).json({
      ok: true,
      notifications: db.notifications.slice().sort((a, b) => b.id - a.id).slice(0, 100),
    });
    return;
  }

  if (route === 'admin/notifications' && method === 'POST') {
    const sess = requireAuth(req, res, true, 'super_admin');
    if (!sess) return;
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const userPhone = cleanStr(body.userPhone || '*', 20) || '*';
    const title = cleanStr(body.title, 180);
    const msgBody = cleanStr(body.body, 800);
    if (!title || !msgBody) {
      res.status(400).json({ ok: false, error: 'عنوان و متن اعلان الزامی است.' });
      return;
    }
    db.notifications.push({
      id: ++db.counters.notificationId,
      user_phone: userPhone,
      title,
      body: msgBody,
      notif_type: cleanStr(body.type || 'system', 32),
      is_read: 0,
      created_at: nowSqlString(),
    });
    persistDb();
    res.status(201).json({ ok: true });
    return;
  }

  if (route === 'admin/notifications' && method === 'DELETE') {
    const sess = requireAuth(req, res, true, 'super_admin');
    if (!sess) return;
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const id = clampInt(body.id, 0, Number.MAX_SAFE_INTEGER, 0);
    db.notifications = db.notifications.filter((n) => n.id !== id);
    persistDb();
    res.status(200).json({ ok: true });
    return;
  }

  if (route === 'admin/settings' && method === 'POST') {
    const sess = requireAuth(req, res, true, 'super_admin');
    if (!sess) return;
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    if (body.storeNoticeFa !== undefined) {
      setSetting('store_notice_fa', cleanStr(body.storeNoticeFa, 300));
    }
    if (body.supportPhone !== undefined) {
      setSetting('support_phone', cleanStr(body.supportPhone, 30));
    }
    const version = bumpCatalogVersion();
    res.status(200).json({ ok: true, version });
    return;
  }

  if (route === 'admin/export-catalog' && method === 'GET') {
    const sess = requireAuth(req, res, false, 'super_admin');
    if (!sess) return;
    res.status(200).json(buildCatalogPayload(false));
    return;
  }

  res.status(404).json({ ok: false, error: 'مسیر API یافت نشد.' });
}

app.all('/api.php', (req, res) => {
  const route = cleanStr(req.query.route ?? req.query.action ?? '', 128);
  handleApiRoute(req, res, route);
});

app.all('/api/*', (req, res) => {
  const route = req.path.replace(/^\/api\/?/, '');
  handleApiRoute(req, res, route);
});

async function startServer(): Promise<void> {
  const isProd = process.env.NODE_ENV === 'production';

  if (isProd) {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Kafinet Arsam Admin Console running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
