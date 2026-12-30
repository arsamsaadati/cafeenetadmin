export type UserRole = 'super_admin' | 'operator';

export type CommissionMode =
  | 'gross_percent'
  | 'profit_percent'
  | 'fixed_per_order'
  | 'tiered_monthly'
  | 'hybrid';

export interface AuthSession {
  id: number;
  username: string;
  displayName: string;
  role: UserRole;
  presenceStatus: 'online' | 'offline';
  csrfToken: string;
  defaultWarn?: boolean;
}

export interface TierRule {
  minOrders: number;
  maxOrders: number | null;
  percent: number;
}

export interface OperatorCommissionRule {
  mode: 'global' | Exclude<CommissionMode, 'tiered_monthly'>;
  ratePercent: number;
  fixedAmountToman: number;
}

export interface AccountingSettings {
  globalMethod: CommissionMode;
  grossPercent: number;
  profitPercent: number;
  fixedAmountToman: number;
  hybridFixedToman: number;
  hybridProfitPercent: number;
  defaultCostRatioPercent: number;
  tiers: TierRule[];
}

export interface CategoryRecord {
  id: string;
  titleFa: string;
  shortTitleFa: string;
  iconKey: string;
  colorHex: string;
  subtitleFa: string;
  sortOrder: number;
  isActive: boolean;
}

export interface FormFieldRecord {
  key: string;
  labelFa: string;
  hintFa: string;
  type: string;
  required: boolean;
  options: string[];
}

export interface ServiceRecord {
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

export interface OfferRecord {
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

export interface CatalogPayload {
  version: number;
  updatedAt?: string;
  storeNoticeFa: string;
  categories: CategoryRecord[];
  services: ServiceRecord[];
  featuredOffers: OfferRecord[];
}

export interface OperatorCategoryStat {
  categoryId: string;
  categoryTitle: string;
  completed: number;
  failed: number;
  avgMinutes: number;
  successRate: number;
}

export interface OperatorMetrics {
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

export interface DispatchRecommendation {
  operatorId: number;
  displayName: string;
  username: string;
  state: 'working' | 'idle' | 'offline';
  activeOrdersCount: number;
  idleMinutes: number;
  completedToday: number;
  failedToday: number;
  completedMonth: number;
  failedMonth: number;
  categoryAvgMinutes: number;
  categoryCompleted: number;
  successRate: number;
  score: number;
  breakdown: {
    availability: number;
    idle: number;
    speed: number;
    reliability: number;
  };
  reasons: string[];
}

export interface AssignmentHistoryEntry {
  at: string;
  fromOperatorId: number | null;
  fromOperatorName: string;
  toOperatorId: number | null;
  toOperatorName: string;
  byAdminName: string;
  note: string;
}

export interface OrderRecord {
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
  topRecommendation?: DispatchRecommendation | null;
}

export interface OrderMessageRecord {
  id: number;
  order_id: number;
  is_from_user: number;
  sender_name: string;
  message_text: string;
  created_at: string;
}

export interface DailySeriesPoint {
  dateKey: string;
  label: string;
  totalOrders: number;
  completed: number;
  failed: number;
  revenue: number;
  baseCost: number;
  commission: number;
  officeNet: number;
}

export interface StatusBreakdownItem {
  key: string;
  label: string;
  count: number;
}

export interface CategoryStatItem {
  id: string;
  title: string;
  colorHex: string;
  servicesCount: number;
  ordersCount: number;
  completedCount: number;
  revenue: number;
  avgMinutes: number;
}

export interface SettlementRecord {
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

export interface AppUserRecord {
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
}

export interface NotificationRecord {
  id: number;
  user_phone: string;
  title: string;
  body: string;
  notif_type: string;
  is_read: number;
  created_at: string;
}

export interface AdminDashboardResponse {
  ok: boolean;
  role: 'super_admin';
  stats: {
    categoriesCount: number;
    servicesCount: number;
    remoteCount: number;
    fieldsCount: number;
    offersCount: number;
    usersCount: number;
    ordersCount: number;
    todayOrdersCount: number;
    monthCompletedCount: number;
    completedCount: number;
    failedCount: number;
    activeOrdersCount: number;
    unassignedCount: number;
    operatorsTotal: number;
    operatorsWorking: number;
    operatorsIdle: number;
    operatorsOffline: number;
    avgTurnaroundMin: number;
    totalRevenue: number;
    totalBaseCost: number;
    totalCommission: number;
    totalOfficeNet: number;
    unpaidCommission: number;
    catalogVersion: number;
    supportPhone: string;
    storeNoticeFa: string;
    accountingMethod: CommissionMode;
  };
  dailySeries: DailySeriesPoint[];
  statusBreakdown: StatusBreakdownItem[];
  categoryStats: CategoryStatItem[];
  operators: OperatorMetrics[];
  pendingQueue: OrderRecord[];
  recentOrders: OrderRecord[];
  catalog: CatalogPayload;
}

export interface OperatorDashboardResponse {
  ok: boolean;
  role: 'operator';
  operatorMetrics: OperatorMetrics;
  dailySeries: DailySeriesPoint[];
  recentOrders: OrderRecord[];
  statusBreakdown: StatusBreakdownItem[];
  catalog: CatalogPayload;
}

export type DashboardResponse = AdminDashboardResponse | OperatorDashboardResponse;
