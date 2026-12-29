export type UserRole = 'admin' | 'super_teacher' | 'teacher' | 'student';

export type AccountStatus = 'active' | 'suspended';

export interface TeacherPermissions {
  canViewParents: boolean;
  canManageCourses: boolean;
  canManageSchedules: boolean;
  canManagePayments: boolean;
}

export interface AdministratorRecord {
  id: string;
  username: string;
  fullName: string;
  email?: string;
  accessCodeHash: string;
  passwordHash?: string; // legacy migration compatibility only
  status?: AccountStatus;
  createdAt: string;
  lastLoginAt?: string;
}

export interface PublicAdministrator {
  id: string;
  username: string;
  fullName: string;
  email?: string;
  status: AccountStatus;
  createdAt: string;
  lastLoginAt?: string;
}

export interface TeacherRecord {
  id: string;
  username: string;
  fullName: string;
  phone: string;
  specialty: string;
  bio: string;
  role: 'teacher' | 'super_teacher';
  accessCodeHash: string;
  passwordHash?: string; // legacy migration compatibility only
  status: AccountStatus;
  permissions: TeacherPermissions;
  createdAt: string;
  updatedAt: string;
  lastLoginAt?: string;
}

export interface PublicTeacher {
  id: string;
  username: string;
  fullName: string;
  phone: string;
  specialty: string;
  bio: string;
  role: 'teacher' | 'super_teacher';
  status: AccountStatus;
  permissions: TeacherPermissions;
  createdAt: string;
  updatedAt: string;
  lastLoginAt?: string;
}

export interface StudentRecord {
  id: string;
  studentCode: string;
  firstName: string;
  lastName: string;
  fullName: string;
  birthYear: number;
  birthMonth: number;
  birthDay: number;
  birthDate: string; // YYYY-MM-DD
  phone: string;
  accessCodeHash: string;
  passwordHash?: string; // legacy migration compatibility only
  status: AccountStatus;
  groupIds: string[];
  parentId?: string;
  createdAt: string;
  updatedAt: string;
  lastLoginAt?: string;
}

export interface PublicStudent {
  id: string;
  studentCode: string;
  firstName: string;
  lastName: string;
  fullName: string;
  birthYear: number;
  birthMonth: number;
  birthDay: number;
  birthDate: string;
  phone: string;
  status: AccountStatus;
  groupIds: string[];
  parentId?: string;
  createdAt: string;
  updatedAt: string;
  lastLoginAt?: string;
}

export interface ParentContactRecord {
  id: string;
  studentId: string;
  fullName: string;
  relationship: string;
  phone: string;
  notes: string;
  lastContactedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export type ConnectionCodeUsageType = 'single' | 'multi';
export type ConnectionCodeStatus = 'active' | 'used' | 'revoked';

export interface ConnectionCodeRecord {
  id: string;
  code: string;
  teacherId: string;
  groupId?: string;
  note: string;
  usageType: ConnectionCodeUsageType;
  maxUses: number;
  usedCount: number;
  usedByStudentIds: string[];
  expiresAt?: string;
  status: ConnectionCodeStatus;
  createdById: string;
  createdByRole: UserRole;
  createdAt: string;
  updatedAt: string;
}

export interface TeacherStudentConnectionRecord {
  id: string;
  teacherId: string;
  studentId: string;
  groupId?: string;
  codeId: string;
  code: string;
  connectedAt: string;
}

export interface CourseRecord {
  id: string;
  name: string;
  description: string;
  category: 'ai' | 'robotics' | 'programming' | 'design' | 'other';
  durationMonths: number;
  priceTotal: number;
  monthlyFee: number;
  objectives: string[];
  teacherId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface GroupRecord {
  id: string;
  name: string;
  courseId: string;
  teacherId: string;
  studentIds: string[];
  room: string;
  status: 'active' | 'archived';
  createdAt: string;
  updatedAt: string;
}

export type DayOfWeek =
  | 'Dushanba'
  | 'Seshanba'
  | 'Chorshanba'
  | 'Payshanba'
  | 'Juma'
  | 'Shanba'
  | 'Yakshanba';

export interface ScheduleRecord {
  id: string;
  groupId: string;
  courseId: string;
  teacherId: string;
  days: DayOfWeek[];
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  durationMinutes: number;
  room: string;
  format: 'offline' | 'online' | 'hybrid';
  status: 'active' | 'cancelled';
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface LessonRecord {
  id: string;
  groupId: string;
  courseId: string;
  teacherId: string;
  title: string;
  date: string; // YYYY-MM-DD
  startTime: string;
  endTime: string;
  topic: string;
  description: string;
  locationInfo: string;
  format: 'offline' | 'online' | 'hybrid';
  homeworkText: string;
  announcement: string;
  status: 'upcoming' | 'completed' | 'cancelled';
  createdAt: string;
  updatedAt: string;
}

export interface HomeworkRecord {
  id: string;
  lessonId?: string;
  groupId: string;
  courseId: string;
  teacherId: string;
  title: string;
  description: string;
  dueDate: string; // YYYY-MM-DD
  createdAt: string;
  updatedAt: string;
}

export type AttendanceStatus = 'present' | 'absent' | 'late';

export interface AttendanceRecord {
  id: string;
  groupId: string;
  lessonId?: string;
  studentId: string;
  teacherId: string;
  date: string; // YYYY-MM-DD
  status: AttendanceStatus;
  note: string;
  createdAt: string;
  updatedAt: string;
}

export interface LessonAnalysisRecord {
  id: string;
  studentId: string;
  groupId: string;
  teacherId: string;
  reportPeriod: 'weekly' | 'monthly' | 'lesson';
  date: string; // YYYY-MM-DD
  learningProgress: number; // 0-100
  homeworkCompletion: number; // 0-100
  participation: number; // 0-100
  testScore: number; // 0-100
  strengths: string;
  improvements: string;
  comment: string;
  recommendation: string;
  createdAt: string;
  updatedAt: string;
}

export type PaymentStatus = 'paid' | 'pending' | 'overdue' | 'partial';

export interface PaymentRecord {
  id: string;
  studentId: string;
  courseId: string;
  groupId?: string;
  monthLabel: string; // e.g. "2026-12"
  amountDue: number;
  amountPaid: number;
  dueDate: string; // YYYY-MM-DD
  paidAt?: string;
  status: PaymentStatus;
  note: string;
  updatedById: string;
  createdAt: string;
  updatedAt: string;
}

export type NotificationType =
  | 'schedule_new'
  | 'schedule_change'
  | 'homework'
  | 'upcoming_lesson'
  | 'payment'
  | 'announcement'
  | 'progress'
  | 'parent_contact'
  | 'inquiry'
  | 'system';

export interface NotificationRecord {
  id: string;
  recipientRole: UserRole | 'all';
  recipientId?: string;
  groupId?: string;
  senderId: string;
  senderName: string;
  type: NotificationType;
  title: string;
  message: string;
  isReadBy: string[];
  meta?: {
    studentId?: string;
    parentPhone?: string;
    contactedAt?: string;
    followUpNote?: string;
    senderPhone?: string;
  };
  createdAt: string;
}

export interface ActivityLogRecord {
  id: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole | 'guest';
  action: string;
  targetType: string;
  targetId?: string;
  details: string;
  createdAt: string;
}

export interface SessionUser {
  id: string;
  role: UserRole;
  fullName: string;
  username?: string;
  phone?: string;
  studentCode?: string;
  permissions?: TeacherPermissions;
  status: AccountStatus;
}

export interface DatabaseSchema {
  administrators: AdministratorRecord[];
  teachers: TeacherRecord[];
  students: StudentRecord[];
  parents: ParentContactRecord[];
  courses: CourseRecord[];
  groups: GroupRecord[];
  schedules: ScheduleRecord[];
  lessons: LessonRecord[];
  attendance: AttendanceRecord[];
  lesson_analysis: LessonAnalysisRecord[];
  homework: HomeworkRecord[];
  payments: PaymentRecord[];
  notifications: NotificationRecord[];
  activity_logs: ActivityLogRecord[];
  connection_codes: ConnectionCodeRecord[];
  connections: TeacherStudentConnectionRecord[];
}

export interface PublicCourseView extends CourseRecord {
  teacherName: string;
  groupCount: number;
  studentCount: number;
}

export interface StudentAlert {
  studentId: string;
  studentName: string;
  groupId: string;
  groupName: string;
  absenceCount: number;
  attendanceRate: number;
  avgProgress: number | null;
  reason: string;
  parent: ParentContactRecord | null;
}

export interface AccessCodeSummary {
  id: string;
  fullName: string;
  role: UserRole;
  status: AccountStatus;
  identifier: string; // username / studentCode / specialty (NEVER the 6-digit code)
  specialty?: string;
  phone?: string;
  createdAt: string;
  lastLoginAt?: string;
}

export interface DashboardSnapshot {
  user: SessionUser;
  teachers: PublicTeacher[];
  students: PublicStudent[];
  parents: ParentContactRecord[];
  courses: CourseRecord[];
  groups: GroupRecord[];
  schedules: ScheduleRecord[];
  lessons: LessonRecord[];
  homework: HomeworkRecord[];
  attendance: AttendanceRecord[];
  lesson_analysis: LessonAnalysisRecord[];
  payments: PaymentRecord[];
  notifications: NotificationRecord[];
  activity_logs: ActivityLogRecord[];
  alerts: StudentAlert[];
  access_codes?: AccessCodeSummary[];
  connection_codes?: ConnectionCodeRecord[];
  connections?: TeacherStudentConnectionRecord[];
}
