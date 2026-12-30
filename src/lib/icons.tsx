import {
  Activity,
  Banknote,
  Briefcase,
  Camera,
  Car,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  FileText,
  Globe,
  GraduationCap,
  Headphones,
  Heart,
  Home,
  Hospital,
  IdCard,
  Landmark,
  Laptop,
  Palette,
  Plane,
  Printer,
  Receipt,
  Scale,
  ShieldCheck,
  TrainFront,
  Truck,
  Zap,
  Calculator,
  type LucideIcon,
} from 'lucide-react';
import type { CommissionMode } from '../types';

export interface IconPackItem {
  key: string;
  label: string;
  Icon: LucideIcon;
}

export const ICON_PACK: IconPackItem[] = [
  { key: 'car', label: 'خودرو', Icon: Car },
  { key: 'school', label: 'تحصیلی', Icon: GraduationCap },
  { key: 'gavel', label: 'قضایی', Icon: Scale },
  { key: 'badge', label: 'هویتی', Icon: IdCard },
  { key: 'bank', label: 'بانکی', Icon: Landmark },
  { key: 'shield', label: 'بیمه', Icon: ShieldCheck },
  { key: 'calc', label: 'مالیات', Icon: Calculator },
  { key: 'flight', label: 'سفر', Icon: Plane },
  { key: 'train', label: 'قطار', Icon: TrainFront },
  { key: 'doc', label: 'اداری', Icon: FileText },
  { key: 'palette', label: 'گرافیک', Icon: Palette },
  { key: 'card', label: 'کارت', Icon: CreditCard },
  { key: 'receipt', label: 'قبض', Icon: Receipt },
  { key: 'work', label: 'کسب‌وکار', Icon: Briefcase },
  { key: 'health', label: 'سلامت', Icon: Heart },
  { key: 'hospital', label: 'درمان', Icon: Hospital },
  { key: 'home', label: 'مسکن', Icon: Home },
  { key: 'globe', label: 'وب', Icon: Globe },
  { key: 'laptop', label: 'رایانه', Icon: Laptop },
  { key: 'print', label: 'چاپ', Icon: Printer },
  { key: 'camera', label: 'اسکن', Icon: Camera },
  { key: 'bolt', label: 'فوری', Icon: Zap },
  { key: 'verified', label: 'تأیید', Icon: CheckCircle2 },
  { key: 'support', label: 'پشتیبانی', Icon: Headphones },
  { key: 'shipping', label: 'ارسال', Icon: Truck },
  { key: 'assignment', label: 'فرم', Icon: ClipboardList },
  { key: 'activity', label: 'عملیات', Icon: Activity },
  { key: 'money', label: 'مالی', Icon: Banknote },
];

export const COLOR_SWATCHES = [
  '#1668F3',
  '#16C98F',
  '#7C4DFF',
  '#FF8A2B',
  '#FFB020',
  '#00B4D8',
  '#FF4D6D',
  '#0D44B5',
  '#10B981',
  '#6366F1',
  '#14B8A6',
  '#3E8AFF',
];

export const FIELD_TYPES = [
  { value: 'TEXT', label: 'متن کوتاه' },
  { value: 'MULTILINE', label: 'متن چندخطی' },
  { value: 'NUMBER', label: 'عدد' },
  { value: 'NATIONAL_CODE', label: 'کد ملی ۱۰ رقمی' },
  { value: 'PHONE', label: 'شماره موبایل' },
  { value: 'PLATE', label: 'پلاک خودرو' },
  { value: 'DATE', label: 'تاریخ' },
  { value: 'SELECT', label: 'انتخابی (گزینه‌دار)' },
  { value: 'IMAGE', label: 'آپلود تصویر مدرک' },
  { value: 'CHECKBOX', label: 'تیک تأیید / تعهد' },
];

export const STATUS_META: Record<
  string,
  { label: string; color: string; chartColor: string }
> = {
  pending: { label: 'در انتظار', color: '#D97706', chartColor: '#FFB020' },
  reviewing: { label: 'بررسی مدارک', color: '#1668F3', chartColor: '#1668F3' },
  in_progress: { label: 'در حال انجام', color: '#7C4DFF', chartColor: '#7C4DFF' },
  completed: { label: 'تکمیل‌شده', color: '#0F9F72', chartColor: '#16C98F' },
  cancelled: { label: 'لغوشده', color: '#D92D4F', chartColor: '#FF4D6D' },
  failed: { label: 'ناموفق', color: '#D92D4F', chartColor: '#E11D48' },
};

export const OPERATOR_STATE_META: Record<
  'working' | 'idle' | 'offline',
  { label: string; color: string }
> = {
  working: { label: 'در حال کار', color: '#1668F3' },
  idle: { label: 'آزاد و آماده', color: '#0F9F72' },
  offline: { label: 'آفلاین', color: '#7B8CAB' },
};

export const ACCOUNTING_METHOD_META: Record<
  CommissionMode,
  { label: string; description: string }
> = {
  gross_percent: {
    label: 'درصد از مبلغ کل سفارش',
    description: 'سهم اپراتور مستقیماً بر اساس درصدی از مبلغ پرداختی مشتری محاسبه می‌شود.',
  },
  profit_percent: {
    label: 'درصد از سود خالص',
    description: 'ابتدا هزینه اصلی کار کسر شده، سپس درصد مشخص‌شده از سود باقیمانده محاسبه می‌شود.',
  },
  fixed_per_order: {
    label: 'مبلغ ثابت به ازای هر سفارش',
    description: 'به ازای تکمیل هر سفارش موفق، یک مبلغ ثابت مشخص به حساب اپراتور منظور می‌شود.',
  },
  tiered_monthly: {
    label: 'پلکانی بر اساس عملکرد ماهانه',
    description: 'هرچه تعداد سفارش‌های موفق ماهانه اپراتور بیشتر شود، درصد سهم او از سود افزایش می‌یابد.',
  },
  hybrid: {
    label: 'ترکیبی (ثابت + درصدی از سود)',
    description: 'مبلغ پایه ثابت به علاوه درصدی از سود خالص سفارش پس از کسر هزینه اصلی کار.',
  },
};

export function ArsamIcon({
  iconKey,
  className = 'w-4 h-4',
  style,
}: {
  iconKey: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  const found = ICON_PACK.find((i) => i.key === iconKey) || ICON_PACK[9];
  const Icon = found.Icon;
  return <Icon className={className} style={style} strokeWidth={1.85} />;
}

export function ArsamBrandMark({ size = 34 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="36" height="36" rx="10" fill="#1668F3" />
      <path
        d="M11 25L16.2 11H19.8L25 25H21.6L20.5 21.8H15.5L14.4 25H11ZM16.4 19H19.6L18 14.3L16.4 19Z"
        fill="#FFFFFF"
      />
      <rect x="24" y="9" width="4" height="4" rx="1.5" fill="#1FE0A1" />
    </svg>
  );
}
