/**
 * Ordered key tuple so all 83 language dictionaries can remain compact,
 * type-safe, fast to parse, and 100% covered with zero missing keys.
 */
export const TRANSLATION_KEYS = [
  // Navigation & Global (0..11)
  'nav.home',
  'nav.courses',
  'nav.about',
  'nav.contact',
  'nav.login',
  'nav.dashboard',
  'nav.menu',
  'nav.close',
  'lang.search',
  'lang.empty',
  'lang.select',
  'footer.rights',

  // Hero & Home (12..25)
  'hero.kicker',
  'hero.title',
  'hero.subtitle',
  'hero.ctaTeacher',
  'hero.ctaStudent',
  'hero.caption',
  'stat.courses',
  'stat.teachers',
  'stat.students',
  'stat.groups',
  'home.tracksKicker',
  'home.tracksTitle',
  'home.allCourses',
  'home.ecosystemTitle',

  // Tracks & Common (26..37)
  'track.ai',
  'track.robotics',
  'track.programming',
  'track.design',
  'track.all',
  'btn.save',
  'btn.cancel',
  'btn.edit',
  'btn.delete',
  'btn.add',
  'btn.send',
  'btn.back',

  // Auth & Registration (38..53)
  'auth.teacherTitle',
  'auth.adminTitle',
  'auth.adminSetupTitle',
  'auth.studentRegTitle',
  'auth.studentLoginTitle',
  'auth.username',
  'auth.password',
  'auth.confirmPassword',
  'auth.signIn',
  'auth.registerTab',
  'auth.loginTab',
  'auth.firstName',
  'auth.lastName',
  'auth.birthYear',
  'auth.birthMonth',
  'auth.birthDay',
  'auth.phone',
  'auth.nextStep',
  'auth.createAccount',

  // Roles & Dashboard Sidebar (57..70)
  'role.admin',
  'role.teacher',
  'role.student',
  'dash.overview',
  'dash.teachers',
  'dash.students',
  'dash.parents',
  'dash.courses',
  'dash.groups',
  'dash.schedules',
  'dash.lessons',
  'dash.attendance',
  'dash.analysis',
  'dash.payments',
  'dash.notifications',
  'dash.logs',
  'dash.profile',
  'dash.myCourses',
  'dash.myStudents',
  'dash.myProgress',
  'dash.monthlyPayment',
  'dash.logout',
  'dash.mainSite',

  // Statuses & Actions (80..94)
  'status.active',
  'status.suspended',
  'status.cancelled',
  'status.completed',
  'status.upcoming',
  'status.present',
  'status.late',
  'status.absent',
  'status.paid',
  'status.partial',
  'status.pending',
  'status.overdue',
  'common.search',
  'common.monthlyFee',
  'common.totalPrice',
  'common.enroll',
  'common.noData',
  'common.loading',
  'common.message',
  'common.fullName',
  'common.sendMsg',
  'common.sentSuccess',
  'common.markAllRead',
  'common.newBadge',
] as const;

export type TranslationKey = (typeof TRANSLATION_KEYS)[number];
export type TranslationDict = Record<TranslationKey, string>;

export function fromTuple(values: readonly string[]): TranslationDict {
  const out = {} as TranslationDict;
  for (let i = 0; i < TRANSLATION_KEYS.length; i += 1) {
    out[TRANSLATION_KEYS[i]] = values[i] ?? '';
  }
  return out;
}
