import type {
  AttendanceStatus,
  DayOfWeek,
  NotificationType,
  PaymentStatus,
  ScheduleRecord,
} from '../shared/types.ts';

export const UZ_MONTHS = [
  'Yanvar',
  'Fevral',
  'Mart',
  'Aprel',
  'May',
  'Iyun',
  'Iyul',
  'Avgust',
  'Sentabr',
  'Oktabr',
  'Noyabr',
  'Dekabr',
];

export const UZ_DAYS: DayOfWeek[] = [
  'Dushanba',
  'Seshanba',
  'Chorshanba',
  'Payshanba',
  'Juma',
  'Shanba',
  'Yakshanba',
];

const JS_DAY_TO_UZ: Record<number, DayOfWeek> = {
  0: 'Yakshanba',
  1: 'Dushanba',
  2: 'Seshanba',
  3: 'Chorshanba',
  4: 'Payshanba',
  5: 'Juma',
  6: 'Shanba',
};

export function formatMoney(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `${safe.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} so'm`;
}

export function formatUzDate(isoDate?: string): string {
  if (!isoDate) return '—';
  const datePart = isoDate.slice(0, 10);
  const [y, m, d] = datePart.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  return `${d} ${UZ_MONTHS[m - 1] || ''} ${y}`;
}

export function formatUzDateTime(iso?: string): string {
  if (!iso) return '—';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  const date = `${dt.getDate()} ${UZ_MONTHS[dt.getMonth()]} ${dt.getFullYear()}`;
  const hh = String(dt.getHours()).padStart(2, '0');
  const mm = String(dt.getMinutes()).padStart(2, '0');
  return `${date}, ${hh}:${mm}`;
}

export function formatUzPhoneInput(raw: string): string {
  let digits = raw.replace(/\D/g, '');
  if (digits.startsWith('998')) digits = digits.slice(3);
  digits = digits.slice(0, 9);
  if (digits.length === 0) return '+998 ';
  const p1 = digits.slice(0, 2);
  const p2 = digits.slice(2, 5);
  const p3 = digits.slice(5, 7);
  const p4 = digits.slice(7, 9);
  return ['+998', p1, p2, p3, p4].filter(Boolean).join(' ');
}

export function getCourseCategoryLabel(category: string): string {
  switch (category) {
    case 'ai':
      return "Sun'iy intellekt";
    case 'robotics':
      return 'Robototexnika';
    case 'programming':
      return 'Dasturlash';
    case 'design':
      return 'Dizayn va 3D';
    default:
      return "Qo'shimcha yo'nalish";
  }
}

export function getAttendanceLabel(status: AttendanceStatus): { label: string; colorClass: string } {
  switch (status) {
    case 'present':
      return { label: 'Kelgan', colorClass: 'text-emerald-400' };
    case 'late':
      return { label: 'Kechikkan', colorClass: 'text-amber-400' };
    case 'absent':
      return { label: 'Kelmagan', colorClass: 'text-rose-400' };
  }
}

export function getPaymentStatusLabel(status: PaymentStatus): { label: string; colorClass: string } {
  switch (status) {
    case 'paid':
      return { label: "To'langan", colorClass: 'text-emerald-400' };
    case 'partial':
      return { label: "Qisman to'langan", colorClass: 'text-amber-400' };
    case 'overdue':
      return { label: "Muddati o'tgan", colorClass: 'text-rose-400' };
    default:
      return { label: 'Kutilmoqda', colorClass: 'text-sky-400' };
  }
}

export function getNotificationTypeLabel(type: NotificationType): string {
  switch (type) {
    case 'schedule_new':
      return 'Yangi jadval';
    case 'schedule_change':
      return "Jadval o'zgarishi";
    case 'homework':
      return 'Uyga vazifa';
    case 'upcoming_lesson':
      return 'Yaqinlashayotgan dars';
    case 'payment':
      return "To'lov eslatmasi";
    case 'announcement':
      return "Ustoz e'loni";
    case 'progress':
      return "O'zlashtirish tahlili";
    case 'parent_contact':
      return 'Ota-ona bilan aloqa';
    case 'inquiry':
      return 'Sayt murojaati';
    default:
      return 'Tizim xabari';
  }
}

export function computeNextLessonCountdown(schedules: ScheduleRecord[]): {
  schedule: ScheduleRecord;
  dayName: DayOfWeek;
  countdownText: string;
} | null {
  const active = schedules.filter((s) => s.status === 'active' && s.days.length > 0);
  if (active.length === 0) return null;

  const now = new Date();
  let bestDiffMs = Infinity;
  let best: { schedule: ScheduleRecord; dayName: DayOfWeek; diffMs: number } | null = null;

  for (const s of active) {
    const [hh, mm] = s.startTime.split(':').map(Number);
    for (let offset = 0; offset <= 7; offset += 1) {
      const candidate = new Date(now);
      candidate.setDate(now.getDate() + offset);
      candidate.setHours(hh, mm, 0, 0);
      const dayName = JS_DAY_TO_UZ[candidate.getDay()];
      if (!s.days.includes(dayName)) continue;
      const diffMs = candidate.getTime() - now.getTime();
      if (diffMs > 0 && diffMs < bestDiffMs) {
        bestDiffMs = diffMs;
        best = { schedule: s, dayName, diffMs };
      }
    }
  }

  if (!best) return null;
  const totalMinutes = Math.floor(best.diffMs / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;

  let countdownText = '';
  if (days > 0) countdownText = `${days} kun ${hours} soat qoldi`;
  else if (hours > 0) countdownText = `${hours} soat ${minutes} daqiqa qoldi`;
  else countdownText = `${Math.max(1, minutes)} daqiqa qoldi`;

  return { schedule: best.schedule, dayName: best.dayName, countdownText };
}

export function isValidBirthDateClient(year: number, month: number, day: number): boolean {
  const currentYear = new Date().getFullYear();
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return false;
  if (year < 1945 || year > currentYear - 5) return false;
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const check = new Date(year, month - 1, day);
  return check.getFullYear() === year && check.getMonth() === month - 1 && check.getDate() === day;
}

export function isValidUzPhoneClient(phone: string): boolean {
  const digits = phone.replace(/\D/g, '');
  return (digits.length === 12 && digits.startsWith('998')) || digits.length === 9;
}

export const COURSE_IMAGES: Record<string, string> = {
  ai: '/src/assets/images/track_emerald_ai_1798352446413.jpg',
  robotics: '/src/assets/images/track_emerald_robotics_1798352446485.jpg',
  programming: '/src/assets/images/track_emerald_code_1798352446566.jpg',
  design: '/src/assets/images/track_emerald_ai_1798352446413.jpg',
  other: '/src/assets/images/track_emerald_code_1798352446566.jpg',
};

export const HERO_IMAGE = '/src/assets/images/hero_emerald_campus_1798352446127.jpg';
export const ABOUT_IMAGE = '/src/assets/images/about_emerald_lab_1798352447283.jpg';
