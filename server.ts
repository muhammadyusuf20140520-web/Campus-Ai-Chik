import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { createServer as createViteServer } from 'vite';
import {
  checkLoginRateLimit,
  generateId,
  generateRandomConnectionCode,
  generateRandomSixDigitCode,
  hashAccessCode,
  isValidConnectionCode,
  isValidSixDigitCode,
  normalizeConnectionCode,
  recordLoginFailure,
  recordLoginSuccess,
  signToken,
  verifyAccessCode,
  verifyEnvPasscode,
  verifyToken,
  verifyTokenVersion,
} from './server/auth.ts';
import {
  DatabaseStorageError,
  generateStudentCode,
  getDb,
  getDbStorageHealth,
  logActivity,
  saveDb,
} from './server/db.ts';
import {
  VALID_DAYS,
  clampNumber,
  cleanStr,
  formatIsoDate,
  isValidBirthDate,
  isValidDateStr,
  isValidTime,
  isValidUzPhone,
  normalizeUzPhone,
  timeToMinutes,
} from './server/validation.ts';
import type {
  AccessCodeSummary,
  AttendanceRecord,
  AttendanceStatus,
  ConnectionCodeRecord,
  ConnectionCodeUsageType,
  CourseRecord,
  DashboardSnapshot,
  DayOfWeek,
  GroupRecord,
  HomeworkRecord,
  LessonAnalysisRecord,
  LessonRecord,
  NotificationRecord,
  NotificationType,
  ParentContactRecord,
  PaymentRecord,
  PaymentStatus,
  PublicCourseView,
  PublicStudent,
  PublicTeacher,
  ScheduleRecord,
  SessionUser,
  StudentAlert,
  TeacherPermissions,
  TeacherRecord,
  TeacherStudentConnectionRecord,
  UserRole,
} from './src/shared/types.ts';

interface AuthRequest extends Request {
  user?: SessionUser;
}

const PORT = Number(process.env.PORT) || 3000;
const IS_SERVERLESS = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
export const app = express();
app.use(express.json({ limit: '512kb' }));

function logDiagnostic(
  level: 'info' | 'warn' | 'error',
  event: string,
  meta: Record<string, string | number | boolean | undefined>,
) {
  // Never log secrets, passwords, 6-digit login codes, connection codes, hashes, or phone numbers
  const entry = {
    ts: new Date().toISOString(),
    level,
    event,
    runtime: IS_SERVERLESS ? 'serverless' : 'node_server',
    ...meta,
  };
  const line = JSON.stringify(entry);
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.log(line);
}

function handleServerError(
  res: Response,
  err: unknown,
  event: string,
  fallbackMessage: string,
  extraMeta: Record<string, string | number | boolean | undefined> = {},
) {
  if (err instanceof DatabaseStorageError) {
    logDiagnostic('error', event, { status: 503, errorCode: err.code, ...extraMeta });
    res.status(503).json({ error: err.message, code: err.code });
    return;
  }
  const message = (err as Error)?.message || fallbackMessage;
  logDiagnostic('error', event, {
    status: 500,
    errorName: (err as Error)?.name || 'Error',
    ...extraMeta,
  });
  res.status(500).json({ error: message, code: 'INTERNAL_ERROR' });
}

// Security headers (no X-Frame-Options because AI Studio renders in an iframe)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// ==================== REAL-TIME SSE BROADCASTER ====================
interface SseClient {
  id: string;
  userId: string;
  role: UserRole;
  res: Response;
}

const sseClients = new Map<string, SseClient>();

function broadcastChange(scopes: string[], targetUserIds?: string[]) {
  const payload = JSON.stringify({ scopes, ts: Date.now() });
  for (const client of sseClients.values()) {
    if (
      !targetUserIds ||
      client.role === 'admin' ||
      client.role === 'super_teacher' ||
      targetUserIds.includes(client.userId)
    ) {
      try {
        client.res.write(`event: sync\ndata: ${payload}\n\n`);
      } catch {
        sseClients.delete(client.id);
      }
    }
  }
}

function getTeacherPublic(t: TeacherRecord): PublicTeacher {
  const { passwordHash: _p, accessCodeHash: _a, ...rest } = t;
  return {
    ...rest,
    role: t.role === 'super_teacher' ? 'super_teacher' : 'teacher',
  };
}

function getStudentPublic(s: {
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
  status: 'active' | 'suspended';
  groupIds: string[];
  parentId?: string;
  createdAt: string;
  updatedAt: string;
  lastLoginAt?: string;
}): PublicStudent {
  return {
    id: s.id,
    studentCode: s.studentCode,
    firstName: s.firstName,
    lastName: s.lastName,
    fullName: s.fullName,
    birthYear: s.birthYear,
    birthMonth: s.birthMonth,
    birthDay: s.birthDay,
    birthDate: s.birthDate,
    phone: s.phone,
    status: s.status,
    groupIds: s.groupIds,
    parentId: s.parentId,
    createdAt: s.createdAt,
    updatedAt: s.updatedAt,
    lastLoginAt: s.lastLoginAt,
  };
}

function getEnvAdminAccessCode(): string {
  const primary = process.env.ADMIN_ACCESS_CODE?.trim() || '';
  if (isValidSixDigitCode(primary)) return primary;
  const legacy = process.env.ADMIN_PASSCODE?.trim() || '';
  if (isValidSixDigitCode(legacy)) return legacy;
  return '';
}

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

function generateTeacherUsername(db: ReturnType<typeof getDb>, fullName: string): string {
  const slug = fullName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 20) || 'ustoz';
  let candidate = slug;
  let n = 1;
  while (db.teachers.some((t) => t.username === candidate)) {
    candidate = `${slug}_${n}`;
    n += 1;
  }
  return candidate;
}

async function isAccessCodeInUse(
  db: ReturnType<typeof getDb>,
  code: string,
  excludeUserId?: string,
): Promise<boolean> {
  const envCode = getEnvAdminAccessCode();
  if (envCode && excludeUserId !== 'env_admin' && verifyEnvPasscode(code, envCode)) {
    return true;
  }
  for (const admin of db.administrators) {
    if (admin.id === excludeUserId) continue;
    if (admin.accessCodeHash && (await verifyAccessCode(code, admin.accessCodeHash))) {
      return true;
    }
  }
  for (const teacher of db.teachers) {
    if (teacher.id === excludeUserId) continue;
    if (teacher.accessCodeHash && (await verifyAccessCode(code, teacher.accessCodeHash))) {
      return true;
    }
  }
  for (const student of db.students) {
    if (student.id === excludeUserId) continue;
    if (student.accessCodeHash && (await verifyAccessCode(code, student.accessCodeHash))) {
      return true;
    }
  }
  return false;
}

async function generateUniqueAccessCode(db: ReturnType<typeof getDb>): Promise<string> {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const candidate = generateRandomSixDigitCode();
    if (!(await isAccessCodeInUse(db, candidate))) {
      return candidate;
    }
  }
  throw new Error("Unikal 6 xonali kirish kodi yaratib bo'lmadi. Qayta urinib ko'ring.");
}

function generateUniqueConnectionCode(db: ReturnType<typeof getDb>): string {
  const existing = new Set((db.connection_codes || []).map((c) => c.code.toUpperCase()));
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const candidate = generateRandomConnectionCode();
    if (!existing.has(candidate)) {
      return candidate;
    }
  }
  throw new Error("Unikal ulanish kodi yaratib bo'lmadi. Qayta urinib ko'ring.");
}

function isConnectionCodeExpired(record: ConnectionCodeRecord): boolean {
  if (!record.expiresAt) return false;
  const expMs = Date.parse(record.expiresAt);
  return Number.isFinite(expMs) && expMs <= Date.now();
}

const redeemAttempts = new Map<string, { failures: number; windowStart: number; lockedUntil: number }>();
const REDEEM_MAX_FAILURES = 8;
const REDEEM_WINDOW_MS = 10 * 60 * 1000;
const REDEEM_LOCKOUT_MS = 2 * 60 * 1000;

function checkRedeemRateLimit(key: string): { allowed: boolean; retryAfterSeconds: number } {
  const now = Date.now();
  const entry = redeemAttempts.get(key);
  if (!entry) return { allowed: true, retryAfterSeconds: 0 };
  if (entry.lockedUntil > now) {
    return { allowed: false, retryAfterSeconds: Math.ceil((entry.lockedUntil - now) / 1000) };
  }
  if (now - entry.windowStart > REDEEM_WINDOW_MS) {
    redeemAttempts.delete(key);
  }
  return { allowed: true, retryAfterSeconds: 0 };
}

function recordRedeemFailure(key: string): void {
  const now = Date.now();
  let entry = redeemAttempts.get(key);
  if (!entry || now - entry.windowStart > REDEEM_WINDOW_MS || (entry.lockedUntil > 0 && entry.lockedUntil <= now)) {
    entry = { failures: 0, windowStart: now, lockedUntil: 0 };
  }
  entry.failures += 1;
  if (entry.failures >= REDEEM_MAX_FAILURES) {
    entry.lockedUntil = now + REDEEM_LOCKOUT_MS;
  }
  redeemAttempts.set(key, entry);
}

function recordRedeemSuccess(key: string): void {
  redeemAttempts.delete(key);
}

function buildAccessCodeSummaries(
  db: ReturnType<typeof getDb>,
  requesterRole: UserRole,
): AccessCodeSummary[] {
  const items: AccessCodeSummary[] = [];
  if (requesterRole === 'admin') {
    if (getEnvAdminAccessCode()) {
      items.push({
        id: 'env_admin',
        fullName: 'Bosh Administrator (Server)',
        role: 'admin',
        status: 'active',
        identifier: 'ADMIN_ACCESS_CODE',
        createdAt: new Date().toISOString(),
      });
    }
    for (const a of db.administrators) {
      items.push({
        id: a.id,
        fullName: a.fullName,
        role: 'admin',
        status: a.status || 'active',
        identifier: `@${a.username}`,
        createdAt: a.createdAt,
        lastLoginAt: a.lastLoginAt,
      });
    }
    for (const t of db.teachers) {
      items.push({
        id: t.id,
        fullName: t.fullName,
        role: t.role === 'super_teacher' ? 'super_teacher' : 'teacher',
        status: t.status,
        identifier: t.specialty,
        specialty: t.specialty,
        phone: t.phone,
        createdAt: t.createdAt,
        lastLoginAt: t.lastLoginAt,
      });
    }
    for (const s of db.students) {
      items.push({
        id: s.id,
        fullName: s.fullName,
        role: 'student',
        status: s.status,
        identifier: s.studentCode,
        phone: s.phone,
        createdAt: s.createdAt,
        lastLoginAt: s.lastLoginAt,
      });
    }
  } else if (requesterRole === 'super_teacher') {
    for (const t of db.teachers) {
      if (t.role === 'super_teacher') continue;
      items.push({
        id: t.id,
        fullName: t.fullName,
        role: 'teacher',
        status: t.status,
        identifier: t.specialty,
        specialty: t.specialty,
        phone: t.phone,
        createdAt: t.createdAt,
        lastLoginAt: t.lastLoginAt,
      });
    }
  }
  return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

function getSuperTeacherDefaultPerms(): TeacherPermissions {
  return {
    canViewParents: true,
    canManageCourses: true,
    canManageSchedules: true,
    canManagePayments: true,
  };
}

function resolveSessionUser(token: string): SessionUser | null {
  const payload = verifyToken(token);
  if (!payload) return null;
  const db = getDb();

  if (payload.role === 'admin') {
    if (payload.sub === 'env_admin') {
      const envCode = getEnvAdminAccessCode();
      if (!envCode) return null;
      if (!verifyTokenVersion(payload, `env:${envCode}:admin`)) return null;
      return {
        id: 'env_admin',
        role: 'admin',
        fullName: 'Bosh Administrator',
        username: 'admin',
        status: 'active',
      };
    }
    const admin = db.administrators.find((a) => a.id === payload.sub);
    if (!admin || (admin.status && admin.status === 'suspended')) return null;
    if (!admin.accessCodeHash) return null;
    if (!verifyTokenVersion(payload, `${admin.accessCodeHash}:${admin.status || 'active'}:admin`)) {
      return null;
    }
    return {
      id: admin.id,
      role: 'admin',
      fullName: admin.fullName,
      username: admin.username,
      status: admin.status || 'active',
    };
  }

  if (payload.role === 'teacher' || payload.role === 'super_teacher') {
    const teacher = db.teachers.find((t) => t.id === payload.sub);
    if (!teacher || teacher.status === 'suspended') return null;
    const effectiveRole: 'teacher' | 'super_teacher' =
      teacher.role === 'super_teacher' ? 'super_teacher' : 'teacher';
    if (!teacher.accessCodeHash) return null;
    if (!verifyTokenVersion(payload, `${teacher.accessCodeHash}:${teacher.status}:${effectiveRole}`)) {
      return null;
    }
    return {
      id: teacher.id,
      role: effectiveRole,
      fullName: teacher.fullName,
      username: teacher.username,
      phone: teacher.phone,
      permissions:
        effectiveRole === 'super_teacher' ? getSuperTeacherDefaultPerms() : teacher.permissions,
      status: teacher.status,
    };
  }

  if (payload.role === 'student') {
    const student = db.students.find((s) => s.id === payload.sub);
    if (!student || student.status === 'suspended') return null;
    if (!student.accessCodeHash) return null;
    if (!verifyTokenVersion(payload, `${student.accessCodeHash}:${student.status}:student`)) {
      return null;
    }
    return {
      id: student.id,
      role: 'student',
      fullName: student.fullName,
      phone: student.phone,
      studentCode: student.studentCode,
      status: student.status,
    };
  }

  return null;
}

function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Avtorizatsiya talab qilinadi.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  const user = resolveSessionUser(token);
  if (!user) {
    res.status(401).json({ error: 'Sessiya muddati tugagan yoki yaroqsiz.' });
    return;
  }
  req.user = user;
  next();
}

function requireRoles(...roles: UserRole[]) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user || !roles.includes(req.user.role)) {
      res.status(403).json({ error: "Ushbu amal uchun ruxsat yo'q." });
      return;
    }
    next();
  };
}

function addNotification(
  db: ReturnType<typeof getDb>,
  data: Omit<NotificationRecord, 'id' | 'createdAt' | 'isReadBy'>,
): NotificationRecord {
  const item: NotificationRecord = {
    ...data,
    id: generateId('ntf'),
    isReadBy: [],
    createdAt: new Date().toISOString(),
  };
  db.notifications.unshift(item);
  if (db.notifications.length > 600) {
    db.notifications.length = 600;
  }
  return item;
}

function computeAlertsForGroups(db: ReturnType<typeof getDb>, groups: GroupRecord[]): StudentAlert[] {
  const alerts: StudentAlert[] = [];
  for (const group of groups) {
    for (const studentId of group.studentIds) {
      const student = db.students.find((s) => s.id === studentId);
      if (!student || student.status === 'suspended') continue;
      const att = db.attendance.filter((a) => a.studentId === studentId && a.groupId === group.id);
      const totalAtt = att.length;
      const absentCount = att.filter((a) => a.status === 'absent').length;
      const presentEquivalent = att.filter((a) => a.status === 'present').length +
        att.filter((a) => a.status === 'late').length * 0.75;
      const attendanceRate = totalAtt > 0 ? Math.round((presentEquivalent / totalAtt) * 100) : 100;

      const analyses = db.lesson_analysis.filter((a) => a.studentId === studentId && a.groupId === group.id);
      const avgProgress =
        analyses.length > 0
          ? Math.round(analyses.reduce((sum, item) => sum + item.learningProgress, 0) / analyses.length)
          : null;

      const reasons: string[] = [];
      if (absentCount >= 2 || (totalAtt >= 3 && attendanceRate < 75)) {
        reasons.push(`Davomat past (${attendanceRate}%, ${absentCount} marta kelmagan)`);
      }
      if (avgProgress !== null && avgProgress < 60) {
        reasons.push(`O'zlashtirish ko'rsatkichi past (${avgProgress}%)`);
      }

      if (reasons.length > 0) {
        const parent = db.parents.find((p) => p.studentId === studentId) || null;
        alerts.push({
          studentId,
          studentName: student.fullName,
          groupId: group.id,
          groupName: group.name,
          absenceCount: absentCount,
          attendanceRate,
          avgProgress,
          reason: reasons.join(' · '),
          parent,
        });
      }
    }
  }
  return alerts;
}

function buildSnapshot(user: SessionUser): DashboardSnapshot {
  const db = getDb();

  if (user.role === 'admin') {
    return {
      user,
      teachers: db.teachers.map(getTeacherPublic),
      students: db.students.map(getStudentPublic),
      parents: db.parents,
      courses: db.courses,
      groups: db.groups,
      schedules: db.schedules,
      lessons: db.lessons,
      homework: db.homework,
      attendance: db.attendance,
      lesson_analysis: db.lesson_analysis,
      payments: db.payments,
      notifications: db.notifications,
      activity_logs: db.activity_logs.slice(0, 150),
      alerts: computeAlertsForGroups(db, db.groups),
      access_codes: buildAccessCodeSummaries(db, 'admin'),
      connection_codes: db.connection_codes,
      connections: db.connections,
    };
  }

  if (user.role === 'super_teacher') {
    const regularTeachers = db.teachers
      .filter((t) => t.role !== 'super_teacher')
      .map(getTeacherPublic);
    const selfRecord = db.teachers.find((t) => t.id === user.id);
    const visibleTeachers = selfRecord
      ? [getTeacherPublic(selfRecord), ...regularTeachers]
      : regularTeachers;
    return {
      user: {
        ...user,
        permissions: getSuperTeacherDefaultPerms(),
      },
      teachers: visibleTeachers,
      students: db.students.map(getStudentPublic),
      parents: db.parents,
      courses: db.courses,
      groups: db.groups,
      schedules: db.schedules,
      lessons: db.lessons,
      homework: db.homework,
      attendance: db.attendance,
      lesson_analysis: db.lesson_analysis,
      payments: db.payments,
      notifications: db.notifications.filter(
        (n) =>
          n.recipientRole === 'all' ||
          n.recipientRole === 'teacher' ||
          n.recipientRole === 'super_teacher' ||
          n.senderId === user.id ||
          n.recipientId === user.id,
      ),
      activity_logs: [],
      alerts: computeAlertsForGroups(db, db.groups),
      access_codes: buildAccessCodeSummaries(db, 'super_teacher'),
      connection_codes: db.connection_codes,
      connections: db.connections,
    };
  }

  if (user.role === 'teacher') {
    const teacherRecord = db.teachers.find((t) => t.id === user.id);
    const canViewParents = Boolean(teacherRecord?.permissions.canViewParents);
    const canManageCourses = Boolean(teacherRecord?.permissions.canManageCourses);
    const myGroups = db.groups.filter((g) => g.teacherId === user.id);
    const myGroupIds = new Set(myGroups.map((g) => g.id));
    const myConnections = db.connections.filter((c) => c.teacherId === user.id);
    const myConnectionCodes = db.connection_codes.filter((c) => c.teacherId === user.id);
    const myStudentIds = new Set([
      ...myGroups.flatMap((g) => g.studentIds),
      ...myConnections.map((c) => c.studentId),
    ]);
    const myStudents = db.students
      .filter((s) => myStudentIds.has(s.id))
      .map(getStudentPublic);
    const myParents = canViewParents
      ? db.parents.filter((p) => myStudentIds.has(p.studentId))
      : [];
    const myCourseIds = new Set(myGroups.map((g) => g.courseId));
    const visibleCourses = db.courses.filter(
      (c) => c.teacherId === user.id || myCourseIds.has(c.id) || canManageCourses,
    );
    const alerts = computeAlertsForGroups(db, myGroups).map((a) => ({
      ...a,
      parent: canViewParents ? a.parent : null,
    }));

    return {
      user: teacherRecord
        ? {
            id: teacherRecord.id,
            role: 'teacher',
            fullName: teacherRecord.fullName,
            username: teacherRecord.username,
            phone: teacherRecord.phone,
            permissions: teacherRecord.permissions,
            status: teacherRecord.status,
          }
        : user,
      teachers: teacherRecord ? [getTeacherPublic(teacherRecord)] : [],
      students: myStudents,
      parents: myParents,
      courses: visibleCourses,
      groups: myGroups,
      schedules: db.schedules.filter((s) => s.teacherId === user.id || myGroupIds.has(s.groupId)),
      lessons: db.lessons.filter((l) => l.teacherId === user.id || myGroupIds.has(l.groupId)),
      homework: db.homework.filter((h) => h.teacherId === user.id || myGroupIds.has(h.groupId)),
      attendance: db.attendance.filter((a) => a.teacherId === user.id || myGroupIds.has(a.groupId)),
      lesson_analysis: db.lesson_analysis.filter(
        (la) => la.teacherId === user.id || myGroupIds.has(la.groupId),
      ),
      payments: db.payments.filter(
        (p) => myStudentIds.has(p.studentId) || (p.groupId ? myGroupIds.has(p.groupId) : false),
      ),
      notifications: db.notifications.filter(
        (n) =>
          n.recipientRole === 'all' ||
          (n.recipientRole === 'teacher' && (!n.recipientId || n.recipientId === user.id)) ||
          n.senderId === user.id,
      ),
      activity_logs: [],
      alerts,
      connection_codes: myConnectionCodes,
      connections: myConnections,
    };
  }

  // Student strictly sees only own records and assigned groups/courses/direct teacher links
  const student = db.students.find((s) => s.id === user.id);
  const myGroups = db.groups.filter((g) => g.studentIds.includes(user.id));
  const myGroupIds = new Set(myGroups.map((g) => g.id));
  const myCourseIds = new Set(myGroups.map((g) => g.courseId));
  const myConnections = db.connections.filter((c) => c.studentId === user.id);
  const myTeacherIds = new Set([
    ...myGroups.map((g) => g.teacherId),
    ...myConnections.map((c) => c.teacherId),
  ]);
  // Teachers' name & specialty are visible to assigned/connected students
  const assignedTeachers: PublicTeacher[] = db.teachers
    .filter((t) => myTeacherIds.has(t.id))
    .map((t) => ({
      ...getTeacherPublic(t),
      permissions: {
        canViewParents: false,
        canManageCourses: false,
        canManageSchedules: false,
        canManagePayments: false,
      },
    }));

  return {
    user,
    teachers: assignedTeachers,
    students: student ? [getStudentPublic(student)] : [],
    parents: [], // Parents' contact info is kept private for admin/authorized teacher
    courses: db.courses.filter((c) => myCourseIds.has(c.id)),
    groups: myGroups,
    schedules: db.schedules.filter((s) => myGroupIds.has(s.groupId)),
    lessons: db.lessons.filter((l) => myGroupIds.has(l.groupId)),
    homework: db.homework.filter((h) => myGroupIds.has(h.groupId)),
    attendance: db.attendance.filter((a) => a.studentId === user.id),
    lesson_analysis: db.lesson_analysis.filter((la) => la.studentId === user.id),
    payments: db.payments.filter((p) => p.studentId === user.id),
    notifications: db.notifications.filter(
      (n) =>
        n.type !== 'parent_contact' &&
        (n.recipientRole === 'all' ||
          (n.recipientRole === 'student' && !n.recipientId && !n.groupId) ||
          n.recipientId === user.id ||
          (n.groupId ? myGroupIds.has(n.groupId) : false)),
    ),
    activity_logs: [],
    alerts: [],
    connections: myConnections,
  };
}

// ==================== DIAGNOSTIC HEALTH CHECK ====================

app.get('/api/health', (_req, res) => {
  const storage = getDbStorageHealth();
  const sessionSecretConfigured = Boolean(
    process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16,
  );
  const adminOverrideConfigured = Boolean(getEnvAdminAccessCode());
  const ok = storage.writable || !IS_SERVERLESS;
  res.status(ok ? 200 : 503).json({
    ok,
    runtime: IS_SERVERLESS ? 'serverless' : 'node_server',
    storage,
    env: {
      nodeEnv: process.env.NODE_ENV || 'development',
      sessionSecretConfigured,
      adminOverrideConfigured,
      vercelEnv: process.env.VERCEL_ENV || null,
    },
    timestamp: new Date().toISOString(),
  });
});

// ==================== PUBLIC ROUTES ====================

app.get('/api/public/overview', (_req, res) => {
  const db = getDb();
  const courses: PublicCourseView[] = db.courses.map((course) => {
    const teacher = db.teachers.find((t) => t.id === course.teacherId);
    const courseGroups = db.groups.filter((g) => g.courseId === course.id);
    const uniqueStudents = new Set(courseGroups.flatMap((g) => g.studentIds));
    return {
      ...course,
      teacherName: teacher ? teacher.fullName : 'AI PARK Ustozlari',
      groupCount: courseGroups.length,
      studentCount: uniqueStudents.size,
    };
  });

  const activeTeachersCount = db.teachers.filter((t) => t.status === 'active').length;
  const activeStudentsCount = db.students.filter((s) => s.status === 'active').length;
  const activeGroupsCount = db.groups.filter((g) => g.status === 'active').length;

  res.json({
    courses,
    stats: {
      courseCount: courses.length,
      teacherCount: activeTeachersCount,
      studentCount: activeStudentsCount,
      groupCount: activeGroupsCount,
    },
  });
});

app.post('/api/public/contact', (req, res) => {
  const fullName = cleanStr(req.body?.fullName, 100);
  const phone = cleanStr(req.body?.phone, 30);
  const message = cleanStr(req.body?.message, 1000);

  if (fullName.length < 2) {
    res.status(400).json({ error: "Iltimos, to'liq ismingizni kiriting." });
    return;
  }
  if (!isValidUzPhone(phone)) {
    res.status(400).json({ error: "Telefon raqamini to'g'ri formatda kiriting (+998 XX XXX XX XX)." });
    return;
  }
  if (message.length < 5) {
    res.status(400).json({ error: 'Xabar matni kamida 5 ta belgidan iborat bo‘lishi kerak.' });
    return;
  }

  const db = getDb();
  const normalizedPhone = normalizeUzPhone(phone);
  addNotification(db, {
    recipientRole: 'admin',
    senderId: 'guest',
    senderName: fullName,
    type: 'inquiry',
    title: `Yangi murojaat: ${fullName}`,
    message,
    meta: { senderPhone: normalizedPhone },
  });
  logActivity(db, {
    actorId: 'guest',
    actorName: fullName,
    actorRole: 'guest',
    action: 'CONTACT_INQUIRY',
    targetType: 'notification',
    details: `${fullName} (${normalizedPhone}) aloqa sahifasidan murojaat yubordi.`,
  });
  saveDb(db);
  broadcastChange(['notifications', 'activity_logs'], []);
  res.status(201).json({ ok: true, message: 'Murojaatingiz qabul qilindi. Tez orada bog‘lanamiz!' });
});

// ==================== AUTH ROUTES (UNIFIED 6-DIGIT ACCESS CODE) ====================

app.get('/api/auth/setup-status', (_req, res) => {
  const db = getDb();
  const configuredByEnv = Boolean(getEnvAdminAccessCode());
  const claimed = db.administrators.some((a) => Boolean(a.accessCodeHash));
  res.json({ configuredByEnv, claimed });
});

app.post('/api/auth/admin-setup-code', async (req, res) => {
  try {
    const db = getDb();
    if (getEnvAdminAccessCode()) {
      res.status(403).json({ error: "Administrator kodi server muhitida allaqachon o'rnatilgan." });
      return;
    }
    if (db.administrators.some((a) => Boolean(a.accessCodeHash))) {
      res.status(403).json({ error: "Birinchi bosh administrator allaqachon ro'yxatdan o'tgan." });
      return;
    }

    const fullName = cleanStr(req.body?.fullName, 100) || 'Bosh Administrator';
    const rawUsername = cleanStr(req.body?.username, 60).toLowerCase() || 'admin';
    const accessCode = typeof req.body?.accessCode === 'string' ? req.body.accessCode.trim() : '';

    if (fullName.length < 3) {
      res.status(400).json({ error: "Ism va familiyangizni to'liq kiriting." });
      return;
    }
    if (!/^[a-z0-9._-]{3,40}$/.test(rawUsername)) {
      res.status(400).json({
        error: "Foydalanuvchi nomi 3–40 ta lotin harflari, raqamlar yoki nuqta/chiziqchadan iborat bo'lsin.",
      });
      return;
    }
    if (!isValidSixDigitCode(accessCode)) {
      res.status(400).json({ error: "Kirish kodi aynan 6 ta raqamdan iborat bo'lishi kerak." });
      return;
    }
    if (await isAccessCodeInUse(db, accessCode)) {
      res.status(409).json({ error: "Bu olti xonali kod boshqa hisobda band. Boshqa kod tanlang." });
      return;
    }

    const now = new Date().toISOString();
    const accessCodeHash = await hashAccessCode(accessCode);

    // Non-destructive: upgrade legacy admin record if present
    let admin = db.administrators[0];
    if (admin) {
      admin.fullName = fullName;
      admin.username = rawUsername;
      admin.accessCodeHash = accessCodeHash;
      admin.status = 'active';
      admin.lastLoginAt = now;
    } else {
      admin = {
        id: generateId('adm'),
        username: rawUsername,
        fullName,
        accessCodeHash,
        status: 'active',
        createdAt: now,
        lastLoginAt: now,
      };
      db.administrators.push(admin);
    }

    logActivity(db, {
      actorId: admin.id,
      actorName: admin.fullName,
      actorRole: 'admin',
      action: 'ADMIN_INITIAL_SETUP',
      targetType: 'administrator',
      targetId: admin.id,
      details: 'Birinchi bosh administrator 6 xonali kirish kodi yaratildi.',
    });
    saveDb(db);

    const token = signToken(admin.id, 'admin', `${accessCodeHash}:active:admin`);
    const user: SessionUser = {
      id: admin.id,
      role: 'admin',
      fullName: admin.fullName,
      username: admin.username,
      status: 'active',
    };
    res.status(201).json({ token, user });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message || 'Server xatoligi yuz berdi.' });
  }
});

app.post('/api/auth/code-login', async (req, res) => {
  const clientIp = getClientIp(req);
  const limit = checkLoginRateLimit(clientIp);
  if (!limit.allowed) {
    const mins = Math.ceil(limit.retryAfterSeconds / 60);
    res.status(429).json({
      error: `Juda ko'p noto'g'ri urinish. Xavfsizlik uchun ${mins} daqiqadan so'ng qayta urinib ko'ring.`,
      retryAfterSeconds: limit.retryAfterSeconds,
    });
    return;
  }

  const accessCode = typeof req.body?.accessCode === 'string' ? req.body.accessCode.trim() : '';
  if (!isValidSixDigitCode(accessCode)) {
    res.status(400).json({ error: "Olti xonali kodni to'liq kiriting (faqat 6 ta raqam)." });
    return;
  }

  try {
    const db = getDb();
    const now = new Date().toISOString();

    // 1. Optional env-configured administrator access code override
    const envCode = getEnvAdminAccessCode();
    if (envCode && verifyEnvPasscode(accessCode, envCode)) {
      recordLoginSuccess(clientIp);
      const token = signToken('env_admin', 'admin', `env:${envCode}:admin`);
      const user: SessionUser = {
        id: 'env_admin',
        role: 'admin',
        fullName: 'Bosh Administrator',
        username: 'admin',
        status: 'active',
      };
      logActivity(db, {
        actorId: 'env_admin',
        actorName: user.fullName,
        actorRole: 'admin',
        action: 'LOGIN',
        targetType: 'administrator',
        details: 'Administrator 6 xonali kod bilan tizimga kirdi.',
      });
      saveDb(db);
      res.json({ token, user });
      return;
    }

    // 2. Database administrators
    for (const admin of db.administrators) {
      if (!admin.accessCodeHash) continue;
      if (await verifyAccessCode(accessCode, admin.accessCodeHash)) {
        if (admin.status === 'suspended') {
          res.status(403).json({
            error: "Hisobingiz vaqtincha bloklangan. Bosh administratorga murojaat qiling.",
          });
          return;
        }
        recordLoginSuccess(clientIp);
        admin.lastLoginAt = now;
        logActivity(db, {
          actorId: admin.id,
          actorName: admin.fullName,
          actorRole: 'admin',
          action: 'LOGIN',
          targetType: 'administrator',
          targetId: admin.id,
          details: 'Administrator tizimga kirdi.',
        });
        saveDb(db);
        const token = signToken(
          admin.id,
          'admin',
          `${admin.accessCodeHash}:${admin.status || 'active'}:admin`,
        );
        const user: SessionUser = {
          id: admin.id,
          role: 'admin',
          fullName: admin.fullName,
          username: admin.username,
          status: admin.status || 'active',
        };
        res.json({ token, user });
        return;
      }
    }

    // 3. Super teachers and regular teachers
    for (const teacher of db.teachers) {
      if (!teacher.accessCodeHash) continue;
      if (await verifyAccessCode(accessCode, teacher.accessCodeHash)) {
        if (teacher.status === 'suspended') {
          res.status(403).json({
            error: "Hisobingiz vaqtincha bloklangan. Kursning katta ustozi yoki administratorga murojaat qiling.",
          });
          return;
        }
        const effectiveRole: 'teacher' | 'super_teacher' =
          teacher.role === 'super_teacher' ? 'super_teacher' : 'teacher';
        recordLoginSuccess(clientIp);
        teacher.lastLoginAt = now;
        logActivity(db, {
          actorId: teacher.id,
          actorName: teacher.fullName,
          actorRole: effectiveRole,
          action: 'LOGIN',
          targetType: 'teacher',
          targetId: teacher.id,
          details: `${effectiveRole === 'super_teacher' ? 'Kursning katta ustozi' : 'Ustoz'} tizimga kirdi.`,
        });
        saveDb(db);
        const token = signToken(
          teacher.id,
          effectiveRole,
          `${teacher.accessCodeHash}:${teacher.status}:${effectiveRole}`,
        );
        const user: SessionUser = {
          id: teacher.id,
          role: effectiveRole,
          fullName: teacher.fullName,
          username: teacher.username,
          phone: teacher.phone,
          permissions:
            effectiveRole === 'super_teacher'
              ? getSuperTeacherDefaultPerms()
              : teacher.permissions,
          status: teacher.status,
        };
        res.json({ token, user });
        return;
      }
    }

    // 4. Students
    for (const student of db.students) {
      if (!student.accessCodeHash) continue;
      if (await verifyAccessCode(accessCode, student.accessCodeHash)) {
        if (student.status === 'suspended') {
          res.status(403).json({
            error: "Sizning hisobingiz vaqtincha bloklangan. Administratorga murojaat qiling.",
          });
          return;
        }
        recordLoginSuccess(clientIp);
        student.lastLoginAt = now;
        logActivity(db, {
          actorId: student.id,
          actorName: student.fullName,
          actorRole: 'student',
          action: 'LOGIN',
          targetType: 'student',
          targetId: student.id,
          details: "O'quvchi tizimga kirdi.",
        });
        saveDb(db);
        const token = signToken(
          student.id,
          'student',
          `${student.accessCodeHash}:${student.status}:student`,
        );
        const user: SessionUser = {
          id: student.id,
          role: 'student',
          fullName: student.fullName,
          phone: student.phone,
          studentCode: student.studentCode,
          status: student.status,
        };
        res.json({ token, user });
        return;
      }
    }

    await new Promise((resolve) => setTimeout(resolve, 120));
    const fail = recordLoginFailure(clientIp);
    if (fail.locked) {
      const mins = Math.ceil(fail.retryAfterSeconds / 60);
      res.status(429).json({
        error: `Juda ko'p noto'g'ri urinish. Kirish ${mins} daqiqaga vaqtincha bloklandi.`,
        retryAfterSeconds: fail.retryAfterSeconds,
      });
      return;
    }
    const hint =
      fail.remainingAttempts <= 2
        ? ` Qolgan urinishlar soni: ${fail.remainingAttempts}.`
        : '';
    res.status(401).json({ error: `Kiritilgan 6 xonali kod noto'g'ri.${hint}` });
  } catch {
    res.status(500).json({ error: 'Kirishni tekshirishda server xatoligi yuz berdi.' });
  }
});

app.post('/api/admin/change-code', requireAuth, requireRoles('admin'), async (req: AuthRequest, res) => {
  try {
    if (req.user?.id === 'env_admin') {
      res.status(400).json({
        error: "Administrator kodi server muhitida (ADMIN_ACCESS_CODE) o'rnatilgan. Uni Settings -> Secrets bo'limidan yangilang.",
      });
      return;
    }

    const currentCode = typeof req.body?.currentCode === 'string' ? req.body.currentCode.trim() : '';
    const newCode = typeof req.body?.newCode === 'string' ? req.body.newCode.trim() : '';
    const autoGenerate = Boolean(req.body?.autoGenerate);
    const nextUsername = typeof req.body?.username === 'string' ? cleanStr(req.body.username, 60).toLowerCase() : '';
    const nextFullName = typeof req.body?.fullName === 'string' ? cleanStr(req.body.fullName, 100) : '';

    if (!isValidSixDigitCode(currentCode)) {
      res.status(400).json({ error: 'Joriy 6 xonali kirish kodini kiriting.' });
      return;
    }

    const db = getDb();
    const admin = db.administrators.find((a) => a.id === req.user!.id);
    if (!admin) {
      res.status(404).json({ error: 'Administrator hisobi topilmadi.' });
      return;
    }
    if (!(await verifyAccessCode(currentCode, admin.accessCodeHash))) {
      res.status(401).json({ error: "Joriy kirish kodi noto'g'ri." });
      return;
    }

    const finalCode = autoGenerate ? await generateUniqueAccessCode(db) : newCode;
    if (!isValidSixDigitCode(finalCode)) {
      res.status(400).json({ error: "Yangi kirish kodi aynan 6 ta raqamdan iborat bo'lishi kerak." });
      return;
    }
    if (finalCode === currentCode) {
      res.status(400).json({ error: "Yangi kod joriy koddan farq qilishi kerak." });
      return;
    }
    if (await isAccessCodeInUse(db, finalCode, admin.id)) {
      res.status(409).json({ error: "Bu 6 xonali kod boshqa hisobda band. Boshqa kod tanlang." });
      return;
    }

    if (nextUsername && nextUsername !== admin.username) {
      if (!/^[a-z0-9._-]{3,40}$/.test(nextUsername)) {
        res.status(400).json({
          error: "Login 3–40 ta lotin harfi, raqam yoki nuqta/chiziqchadan iborat bo'lsin.",
        });
        return;
      }
      if (db.administrators.some((a) => a.id !== admin.id && a.username === nextUsername)) {
        res.status(409).json({ error: 'Bu administrator logini band.' });
        return;
      }
      admin.username = nextUsername;
    }
    if (nextFullName && nextFullName.length >= 3) {
      admin.fullName = nextFullName;
    }

    const newHash = await hashAccessCode(finalCode);
    admin.accessCodeHash = newHash;
    logActivity(db, {
      actorId: admin.id,
      actorName: admin.fullName,
      actorRole: 'admin',
      action: 'ADMIN_CODE_CHANGE',
      targetType: 'administrator',
      targetId: admin.id,
      details: 'Administrator 6 xonali kirish kodi yangilandi.',
    });
    saveDb(db);

    const token = signToken(admin.id, 'admin', `${newHash}:${admin.status || 'active'}:admin`);
    const user: SessionUser = {
      id: admin.id,
      role: 'admin',
      fullName: admin.fullName,
      username: admin.username,
      status: admin.status || 'active',
    };
    res.json({ ok: true, token, user, accessCode: finalCode });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message || 'Kod yangilashda xatolik.' });
  }
});

app.post('/api/auth/student-register', async (req, res) => {
  try {
    const firstName = cleanStr(req.body?.firstName, 60);
    const lastName = cleanStr(req.body?.lastName, 60);
    const birthYear = Number(req.body?.birthYear);
    const birthMonth = Number(req.body?.birthMonth);
    const birthDay = Number(req.body?.birthDay);
    const rawPhone = cleanStr(req.body?.phone, 30);

    if (firstName.length < 2) {
      res.status(400).json({ error: "Ism kamida 2 ta harfdan iborat bo'lishi kerak." });
      return;
    }
    if (lastName.length < 2) {
      res.status(400).json({ error: "Familiya kamida 2 ta harfdan iborat bo'lishi kerak." });
      return;
    }
    if (!isValidBirthDate(birthYear, birthMonth, birthDay)) {
      res.status(400).json({ error: "Tug'ilgan sana noto'g'ri kiritilgan." });
      return;
    }
    if (!isValidUzPhone(rawPhone)) {
      res.status(400).json({ error: "Telefon raqamini to'g'ri formatda kiriting (+998 XX XXX XX XX)." });
      return;
    }

    const db = getDb();
    const phone = normalizeUzPhone(rawPhone);
    if (db.students.some((s) => s.phone === phone)) {
      res.status(409).json({
        error: "Bu telefon raqami bilan o'quvchi allaqachon ro'yxatdan o'tgan. 6 xonali kodingiz bilan kiring.",
      });
      return;
    }

    const generatedCode = await generateUniqueAccessCode(db);
    const accessCodeHash = await hashAccessCode(generatedCode);
    const now = new Date().toISOString();
    const student = {
      id: generateId('stu'),
      studentCode: generateStudentCode(db),
      firstName,
      lastName,
      fullName: `${firstName} ${lastName}`,
      birthYear,
      birthMonth,
      birthDay,
      birthDate: formatIsoDate(birthYear, birthMonth, birthDay),
      phone,
      accessCodeHash,
      status: 'active' as const,
      groupIds: [] as string[],
      createdAt: now,
      updatedAt: now,
      lastLoginAt: now,
    };
    db.students.push(student);

    addNotification(db, {
      recipientRole: 'student',
      recipientId: student.id,
      senderId: 'system',
      senderName: 'Campus AI',
      type: 'system',
      title: 'Campus AI platformasiga xush kelibsiz!',
      message: `Sizning shaxsiy ID raqamingiz: ${student.studentCode}. Administrator sizni guruhga biriktirishi bilan dars jadvali va kurslaringiz shu yerda ko'rinadi.`,
    });
    addNotification(db, {
      recipientRole: 'admin',
      senderId: student.id,
      senderName: student.fullName,
      type: 'system',
      title: "Yangi o'quvchi ro'yxatdan o'tdi",
      message: `${student.fullName} (${student.studentCode}, ${student.phone}) tizimga ro'yxatdan o'tdi.`,
    });
    logActivity(db, {
      actorId: student.id,
      actorName: student.fullName,
      actorRole: 'student',
      action: 'STUDENT_REGISTER',
      targetType: 'student',
      targetId: student.id,
      details: `${student.fullName} (${student.studentCode}) ro'yxatdan o'tdi.`,
    });
    saveDb(db);
    broadcastChange(['students', 'notifications', 'activity_logs'], []);

    const token = signToken(student.id, 'student', `${accessCodeHash}:active:student`);
    const user: SessionUser = {
      id: student.id,
      role: 'student',
      fullName: student.fullName,
      phone: student.phone,
      studentCode: student.studentCode,
      status: student.status,
    };
    // Access code returned ONCE at creation so the student can save it
    res.status(201).json({ token, user, accessCode: generatedCode });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message || "Ro'yxatdan o'tishda xatolik." });
  }
});

app.get('/api/access-codes', requireAuth, requireRoles('admin', 'super_teacher'), (req: AuthRequest, res) => {
  const db = getDb();
  res.json({ accessCodes: buildAccessCodeSummaries(db, req.user!.role) });
});

app.get('/api/auth/me', requireAuth, (req: AuthRequest, res) => {
  res.json({ user: req.user });
});

// ==================== REAL-TIME STREAM & SNAPSHOT ====================

app.get('/api/events', requireAuth, (req: AuthRequest, res) => {
  // Serverless runtimes terminate long-lived SSE streams; return 204 cleanly
  if (IS_SERVERLESS) {
    res.status(204).end();
    return;
  }
  const user = req.user!;
  const clientId = generateId('sse');
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  res.write(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);
  sseClients.set(clientId, { id: clientId, userId: user.id, role: user.role, res });

  const keepAlive = setInterval(() => {
    try {
      res.write(': keepalive\n\n');
    } catch {
      clearInterval(keepAlive);
      sseClients.delete(clientId);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(keepAlive);
    sseClients.delete(clientId);
  });
});

app.get('/api/dashboard', requireAuth, (req: AuthRequest, res) => {
  const snapshot = buildSnapshot(req.user!);
  res.json(snapshot);
});

// ==================== TEACHERS (ADMIN & SUPER TEACHER) ====================

app.post('/api/teachers', requireAuth, requireRoles('admin', 'super_teacher'), async (req: AuthRequest, res) => {
  try {
    const db = getDb();
    const isAdmin = req.user!.role === 'admin';
    const fullName = cleanStr(req.body?.fullName, 100);
    const rawUsername = cleanStr(req.body?.username, 50).toLowerCase();
    const phone = cleanStr(req.body?.phone, 30);
    const specialty = cleanStr(req.body?.specialty, 120);
    const bio = cleanStr(req.body?.bio, 500);
    const requestedRole = req.body?.role === 'super_teacher' ? 'super_teacher' : 'teacher';

    // Only administrators can create a super_teacher ("Kursning katta ustozi")
    if (requestedRole === 'super_teacher' && !isAdmin) {
      res.status(403).json({
        error: "Faqat bosh administrator 'Kursning katta ustozi' rolini tayinlashi mumkin.",
      });
      return;
    }

    const rawCode = typeof req.body?.accessCode === 'string' ? req.body.accessCode.trim() : '';
    const permissions: TeacherPermissions =
      requestedRole === 'super_teacher'
        ? getSuperTeacherDefaultPerms()
        : {
            canViewParents: Boolean(req.body?.permissions?.canViewParents),
            canManageCourses: Boolean(req.body?.permissions?.canManageCourses),
            canManageSchedules: req.body?.permissions?.canManageSchedules !== false,
            canManagePayments: Boolean(req.body?.permissions?.canManagePayments),
          };

    if (fullName.length < 3) {
      res.status(400).json({ error: "Ustoz ism va familiyasini to'liq kiriting." });
      return;
    }
    if (phone && !isValidUzPhone(phone)) {
      res.status(400).json({ error: "Telefon raqami noto'g'ri formatda." });
      return;
    }

    const username = rawUsername && /^[a-z0-9._-]{3,40}$/.test(rawUsername)
      ? rawUsername
      : generateTeacherUsername(db, fullName);

    if (db.teachers.some((t) => t.username === username)) {
      res.status(409).json({ error: "Bu login bilan ustoz allaqachon mavjud." });
      return;
    }

    let finalCode = '';
    if (rawCode) {
      if (!isValidSixDigitCode(rawCode)) {
        res.status(400).json({ error: "Kirish kodi aynan 6 ta raqamdan iborat bo'lishi kerak." });
        return;
      }
      if (await isAccessCodeInUse(db, rawCode)) {
        res.status(409).json({
          error: "Bu 6 xonali kirish kodi boshqa hisobda allaqachon ishlatilmoqda. Boshqa kod tanlang.",
        });
        return;
      }
      finalCode = rawCode;
    } else {
      finalCode = await generateUniqueAccessCode(db);
    }

    const now = new Date().toISOString();
    const accessCodeHash = await hashAccessCode(finalCode);
    const teacher: TeacherRecord = {
      id: generateId('tch'),
      username,
      fullName,
      phone: phone ? normalizeUzPhone(phone) : '',
      specialty: specialty || "IT va Sun'iy intellekt",
      bio,
      role: requestedRole,
      accessCodeHash,
      status: 'active',
      permissions,
      createdAt: now,
      updatedAt: now,
    };
    db.teachers.push(teacher);
    logActivity(db, {
      actorId: req.user!.id,
      actorName: req.user!.fullName,
      actorRole: req.user!.role,
      action: 'TEACHER_CREATE',
      targetType: 'teacher',
      targetId: teacher.id,
      details: `Yangi ${requestedRole === 'super_teacher' ? 'kursning katta ustozi' : 'ustoz'} yaratildi: ${teacher.fullName}`,
    });
    saveDb(db);
    broadcastChange(['teachers', 'activity_logs'], [teacher.id]);
    // Return newly generated 6-digit access code ONCE so creator can copy/share it
    res.status(201).json({ teacher: getTeacherPublic(teacher), accessCode: finalCode });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message || 'Ustoz yaratishda xatolik.' });
  }
});

app.patch('/api/teachers/:id', requireAuth, requireRoles('admin', 'super_teacher'), (req: AuthRequest, res) => {
  const db = getDb();
  const isAdmin = req.user!.role === 'admin';
  const teacher = db.teachers.find((t) => t.id === req.params.id);
  if (!teacher) {
    res.status(404).json({ error: 'Ustoz topilmadi.' });
    return;
  }
  if (!isAdmin && teacher.role === 'super_teacher') {
    res.status(403).json({
      error: "Kursning katta ustozi hisobini faqat bosh administrator tahrirlashi mumkin.",
    });
    return;
  }

  if (typeof req.body?.fullName === 'string' && req.body.fullName.trim().length >= 3) {
    teacher.fullName = cleanStr(req.body.fullName, 100);
  }
  if (typeof req.body?.specialty === 'string') {
    teacher.specialty = cleanStr(req.body.specialty, 120);
  }
  if (typeof req.body?.bio === 'string') {
    teacher.bio = cleanStr(req.body.bio, 500);
  }
  if (typeof req.body?.phone === 'string') {
    const raw = req.body.phone.trim();
    if (raw && !isValidUzPhone(raw)) {
      res.status(400).json({ error: "Telefon raqami noto'g'ri." });
      return;
    }
    teacher.phone = raw ? normalizeUzPhone(raw) : '';
  }
  if (isAdmin && (req.body?.role === 'teacher' || req.body?.role === 'super_teacher')) {
    teacher.role = req.body.role;
    if (teacher.role === 'super_teacher') {
      teacher.permissions = getSuperTeacherDefaultPerms();
    }
  }
  if (req.body?.permissions && typeof req.body.permissions === 'object' && teacher.role !== 'super_teacher') {
    teacher.permissions = {
      canViewParents: Boolean(req.body.permissions.canViewParents),
      canManageCourses: Boolean(req.body.permissions.canManageCourses),
      canManageSchedules: Boolean(req.body.permissions.canManageSchedules),
      canManagePayments: Boolean(req.body.permissions.canManagePayments),
    };
  }
  teacher.updatedAt = new Date().toISOString();

  logActivity(db, {
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'TEACHER_UPDATE',
    targetType: 'teacher',
    targetId: teacher.id,
    details: `${teacher.fullName} ma'lumotlari yangilandi.`,
  });
  saveDb(db);
  broadcastChange(['teachers', 'parents', 'activity_logs'], [teacher.id]);
  res.json({ teacher: getTeacherPublic(teacher) });
});

app.post('/api/teachers/:id/reset-code', requireAuth, requireRoles('admin', 'super_teacher'), async (req: AuthRequest, res) => {
  try {
    const db = getDb();
    const isAdmin = req.user!.role === 'admin';
    const teacher = db.teachers.find((t) => t.id === req.params.id);
    if (!teacher) {
      res.status(404).json({ error: 'Ustoz topilmadi.' });
      return;
    }
    if (!isAdmin && teacher.role === 'super_teacher') {
      res.status(403).json({
        error: "Kursning katta ustozi kirish kodini faqat administrator yangilashi mumkin.",
      });
      return;
    }

    const rawCode = typeof req.body?.accessCode === 'string' ? req.body.accessCode.trim() : '';
    let finalCode = '';
    if (rawCode) {
      if (!isValidSixDigitCode(rawCode)) {
        res.status(400).json({ error: "Yangi kirish kodi aynan 6 ta raqamdan iborat bo'lishi kerak." });
        return;
      }
      if (await isAccessCodeInUse(db, rawCode, teacher.id)) {
        res.status(409).json({
          error: "Bu 6 xonali kod boshqa hisobda allaqachon ishlatilmoqda. Boshqa kod tanlang.",
        });
        return;
      }
      finalCode = rawCode;
    } else {
      finalCode = await generateUniqueAccessCode(db);
    }

    teacher.accessCodeHash = await hashAccessCode(finalCode);
    teacher.updatedAt = new Date().toISOString();
    logActivity(db, {
      actorId: req.user!.id,
      actorName: req.user!.fullName,
      actorRole: req.user!.role,
      action: 'TEACHER_CODE_RESET',
      targetType: 'teacher',
      targetId: teacher.id,
      details: `${teacher.fullName} kirish kodi yangilandi.`,
    });
    saveDb(db);
    broadcastChange(['teachers', 'activity_logs'], [teacher.id]);
    res.json({ ok: true, accessCode: finalCode });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message || 'Kod yangilashda xatolik.' });
  }
});

app.patch('/api/teachers/:id/status', requireAuth, requireRoles('admin', 'super_teacher'), (req: AuthRequest, res) => {
  const status = req.body?.status === 'suspended' ? 'suspended' : 'active';
  const db = getDb();
  const isAdmin = req.user!.role === 'admin';
  const teacher = db.teachers.find((t) => t.id === req.params.id);
  if (!teacher) {
    res.status(404).json({ error: 'Ustoz topilmadi.' });
    return;
  }
  if (!isAdmin && teacher.role === 'super_teacher') {
    res.status(403).json({
      error: "Kursning katta ustozi hisobini faqat administrator boshqarishi mumkin.",
    });
    return;
  }
  teacher.status = status;
  teacher.updatedAt = new Date().toISOString();
  logActivity(db, {
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: status === 'suspended' ? 'TEACHER_SUSPEND' : 'TEACHER_REACTIVATE',
    targetType: 'teacher',
    targetId: teacher.id,
    details: `${teacher.fullName} hisobi holati: ${status === 'suspended' ? 'bloklandi' : 'faollashtirildi'}.`,
  });
  saveDb(db);
  broadcastChange(['teachers', 'activity_logs'], [teacher.id]);
  res.json({ teacher: getTeacherPublic(teacher) });
});

app.delete('/api/teachers/:id', requireAuth, requireRoles('admin', 'super_teacher'), (req: AuthRequest, res) => {
  const db = getDb();
  const isAdmin = req.user!.role === 'admin';
  const idx = db.teachers.findIndex((t) => t.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Ustoz topilmadi.' });
    return;
  }
  if (!isAdmin && db.teachers[idx].role === 'super_teacher') {
    res.status(403).json({
      error: "Kursning katta ustozi hisobini faqat administrator o'chirishi mumkin.",
    });
    return;
  }
  const [removed] = db.teachers.splice(idx, 1);
  const now = new Date().toISOString();
  for (const code of db.connection_codes) {
    if (code.teacherId === removed.id && code.status === 'active') {
      code.status = 'revoked';
      code.updatedAt = now;
    }
  }
  const affectedStudentIds = db.connections
    .filter((c) => c.teacherId === removed.id)
    .map((c) => c.studentId);
  db.connections = db.connections.filter((c) => c.teacherId !== removed.id);
  logActivity(db, {
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'TEACHER_DELETE',
    targetType: 'teacher',
    targetId: removed.id,
    details: `Ustoz o'chirildi: ${removed.fullName}`,
  });
  saveDb(db);
  broadcastChange(['teachers', 'connection_codes', 'connections', 'activity_logs'], affectedStudentIds);
  res.json({ ok: true });
});

// ==================== STUDENTS (ADMIN & SUPER TEACHER MANAGE) ====================

app.post('/api/students', requireAuth, requireRoles('admin', 'super_teacher'), async (req: AuthRequest, res) => {
  try {
    const firstName = cleanStr(req.body?.firstName, 60);
    const lastName = cleanStr(req.body?.lastName, 60);
    const birthYear = Number(req.body?.birthYear);
    const birthMonth = Number(req.body?.birthMonth);
    const birthDay = Number(req.body?.birthDay);
    const rawPhone = cleanStr(req.body?.phone, 30);
    const rawCode = typeof req.body?.accessCode === 'string' ? req.body.accessCode.trim() : '';

    if (firstName.length < 2 || lastName.length < 2) {
      res.status(400).json({ error: "Ism va familiya kamida 2 ta harfdan iborat bo'lishi kerak." });
      return;
    }
    if (!isValidBirthDate(birthYear, birthMonth, birthDay)) {
      res.status(400).json({ error: "Tug'ilgan sana noto'g'ri." });
      return;
    }
    if (!isValidUzPhone(rawPhone)) {
      res.status(400).json({ error: "Telefon raqami noto'g'ri formatda." });
      return;
    }

    const db = getDb();
    const phone = normalizeUzPhone(rawPhone);
    if (db.students.some((s) => s.phone === phone)) {
      res.status(409).json({ error: "Bu telefon raqami bilan o'quvchi allaqachon mavjud." });
      return;
    }

    let finalCode = '';
    if (rawCode) {
      if (!isValidSixDigitCode(rawCode)) {
        res.status(400).json({ error: "Kirish kodi aynan 6 ta raqamdan iborat bo'lishi kerak." });
        return;
      }
      if (await isAccessCodeInUse(db, rawCode)) {
        res.status(409).json({
          error: "Bu 6 xonali kod boshqa hisobda allaqachon band. Boshqa kod tanlang.",
        });
        return;
      }
      finalCode = rawCode;
    } else {
      finalCode = await generateUniqueAccessCode(db);
    }

    const now = new Date().toISOString();
    const student = {
      id: generateId('stu'),
      studentCode: generateStudentCode(db),
      firstName,
      lastName,
      fullName: `${firstName} ${lastName}`,
      birthYear,
      birthMonth,
      birthDay,
      birthDate: formatIsoDate(birthYear, birthMonth, birthDay),
      phone,
      accessCodeHash: await hashAccessCode(finalCode),
      status: 'active' as const,
      groupIds: [] as string[],
      createdAt: now,
      updatedAt: now,
    };
    db.students.push(student);
    logActivity(db, {
      actorId: req.user!.id,
      actorName: req.user!.fullName,
      actorRole: req.user!.role,
      action: 'STUDENT_CREATE',
      targetType: 'student',
      targetId: student.id,
      details: `Yangi o'quvchi qo'shildi: ${student.fullName} (${student.studentCode})`,
    });
    saveDb(db);
    broadcastChange(['students', 'activity_logs'], []);
    res.status(201).json({ student: getStudentPublic(student), accessCode: finalCode });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message || "O'quvchi qo'shishda xatolik." });
  }
});

app.patch('/api/students/:id/status', requireAuth, requireRoles('admin', 'super_teacher'), (req: AuthRequest, res) => {
  const status = req.body?.status === 'suspended' ? 'suspended' : 'active';
  const db = getDb();
  const student = db.students.find((s) => s.id === req.params.id);
  if (!student) {
    res.status(404).json({ error: "O'quvchi topilmadi." });
    return;
  }
  student.status = status;
  student.updatedAt = new Date().toISOString();
  logActivity(db, {
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: status === 'suspended' ? 'STUDENT_SUSPEND' : 'STUDENT_REACTIVATE',
    targetType: 'student',
    targetId: student.id,
    details: `${student.fullName} hisobi holati: ${status === 'suspended' ? 'bloklandi' : 'faollashtirildi'}.`,
  });
  saveDb(db);
  broadcastChange(['students', 'activity_logs'], [student.id]);
  res.json({ student: getStudentPublic(student) });
});

app.post('/api/students/:id/reset-code', requireAuth, requireRoles('admin', 'super_teacher'), async (req: AuthRequest, res) => {
  try {
    const db = getDb();
    const student = db.students.find((s) => s.id === req.params.id);
    if (!student) {
      res.status(404).json({ error: "O'quvchi topilmadi." });
      return;
    }

    const rawCode = typeof req.body?.accessCode === 'string' ? req.body.accessCode.trim() : '';
    let finalCode = '';
    if (rawCode) {
      if (!isValidSixDigitCode(rawCode)) {
        res.status(400).json({ error: "Yangi kirish kodi aynan 6 ta raqamdan iborat bo'lishi kerak." });
        return;
      }
      if (await isAccessCodeInUse(db, rawCode, student.id)) {
        res.status(409).json({
          error: "Bu 6 xonali kod boshqa hisobda allaqachon ishlatilmoqda. Boshqa kod tanlang.",
        });
        return;
      }
      finalCode = rawCode;
    } else {
      finalCode = await generateUniqueAccessCode(db);
    }

    student.accessCodeHash = await hashAccessCode(finalCode);
    student.updatedAt = new Date().toISOString();
    logActivity(db, {
      actorId: req.user!.id,
      actorName: req.user!.fullName,
      actorRole: req.user!.role,
      action: 'STUDENT_CODE_RESET',
      targetType: 'student',
      targetId: student.id,
      details: `${student.fullName} kirish kodi yangilandi.`,
    });
    saveDb(db);
    broadcastChange(['students', 'activity_logs'], [student.id]);
    res.json({ ok: true, accessCode: finalCode });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message || 'Kod yangilashda xatolik.' });
  }
});

app.delete('/api/students/:id', requireAuth, requireRoles('admin'), (req: AuthRequest, res) => {
  const db = getDb();
  const idx = db.students.findIndex((s) => s.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: "O'quvchi topilmadi." });
    return;
  }
  const [removed] = db.students.splice(idx, 1);
  for (const g of db.groups) {
    g.studentIds = g.studentIds.filter((id) => id !== removed.id);
  }
  db.parents = db.parents.filter((p) => p.studentId !== removed.id);
  db.connections = db.connections.filter((c) => c.studentId !== removed.id);
  logActivity(db, {
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: 'admin',
    action: 'STUDENT_DELETE',
    targetType: 'student',
    targetId: removed.id,
    details: `O'quvchi o'chirildi: ${removed.fullName}`,
  });
  saveDb(db);
  broadcastChange(['students', 'groups', 'parents', 'connections', 'activity_logs'], []);
  res.json({ ok: true });
});

// ==================== PARENTS (ADMIN MANAGES) ====================

app.post('/api/parents', requireAuth, requireRoles('admin'), (req: AuthRequest, res) => {
  const studentId = cleanStr(req.body?.studentId, 60);
  const fullName = cleanStr(req.body?.fullName, 100);
  const relationship = cleanStr(req.body?.relationship, 40) || 'Ota-ona';
  const rawPhone = cleanStr(req.body?.phone, 30);
  const notes = cleanStr(req.body?.notes, 500);

  if (!fullName || !isValidUzPhone(rawPhone)) {
    res.status(400).json({ error: "Ota-ona ismi va to'g'ri telefon raqamini kiriting." });
    return;
  }

  const db = getDb();
  const student = db.students.find((s) => s.id === studentId);
  if (!student) {
    res.status(404).json({ error: "O'quvchi topilmadi." });
    return;
  }
  const phone = normalizeUzPhone(rawPhone);
  const now = new Date().toISOString();
  const existingParent = db.parents.find((p) => p.studentId === studentId);
  if (existingParent) {
    existingParent.fullName = fullName;
    existingParent.relationship = relationship;
    existingParent.phone = phone;
    existingParent.notes = notes;
    existingParent.updatedAt = now;
    saveDb(db);
    broadcastChange(['parents', 'activity_logs'], []);
    res.json({ parent: existingParent });
    return;
  }

  const parent: ParentContactRecord = {
    id: generateId('prt'),
    studentId,
    fullName,
    relationship,
    phone,
    notes,
    createdAt: now,
    updatedAt: now,
  };
  db.parents.push(parent);
  student.parentId = parent.id;
  logActivity(db, {
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: 'admin',
    action: 'PARENT_CREATE',
    targetType: 'parent',
    targetId: parent.id,
    details: `${student.fullName} uchun ota-ona ma'lumoti qo'shildi.`,
  });
  saveDb(db);
  broadcastChange(['parents', 'students', 'activity_logs'], []);
  res.status(201).json({ parent });
});

app.delete('/api/parents/:id', requireAuth, requireRoles('admin'), (req: AuthRequest, res) => {
  const db = getDb();
  const idx = db.parents.findIndex((p) => p.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Yozuv topilmadi.' });
    return;
  }
  const [removed] = db.parents.splice(idx, 1);
  const student = db.students.find((s) => s.id === removed.studentId);
  if (student) student.parentId = undefined;
  saveDb(db);
  broadcastChange(['parents', 'students'], []);
  res.json({ ok: true });
});

// ==================== COURSES ====================

app.post('/api/courses', requireAuth, requireRoles('admin', 'super_teacher', 'teacher'), (req: AuthRequest, res) => {
  const db = getDb();
  if (req.user!.role === 'teacher') {
    const teacher = db.teachers.find((t) => t.id === req.user!.id);
    if (!teacher?.permissions.canManageCourses) {
      res.status(403).json({ error: "Kurs yaratish uchun ruxsat berilmagan." });
      return;
    }
  }

  const name = cleanStr(req.body?.name, 120);
  const description = cleanStr(req.body?.description, 1000);
  const category = ['ai', 'robotics', 'programming', 'design', 'other'].includes(req.body?.category)
    ? req.body.category
    : 'ai';
  const durationMonths = clampNumber(req.body?.durationMonths, 1, 36, 6);
  const priceTotal = clampNumber(req.body?.priceTotal, 0, 200_000_000, 0);
  const monthlyFee = clampNumber(req.body?.monthlyFee, 0, 50_000_000, 0);
  const rawObjectives = Array.isArray(req.body?.objectives)
    ? req.body.objectives.map((x: unknown) => cleanStr(x, 160)).filter(Boolean).slice(0, 10)
    : [];
  const teacherId =
    req.user!.role === 'teacher'
      ? req.user!.id
      : cleanStr(req.body?.teacherId, 60) || undefined;

  if (name.length < 3) {
    res.status(400).json({ error: "Kurs nomi kamida 3 ta belgidan iborat bo'lishi kerak." });
    return;
  }

  const now = new Date().toISOString();
  const course: CourseRecord = {
    id: generateId('crs'),
    name,
    description,
    category,
    durationMonths,
    priceTotal,
    monthlyFee,
    objectives: rawObjectives,
    teacherId,
    createdAt: now,
    updatedAt: now,
  };
  db.courses.push(course);
  logActivity(db, {
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'COURSE_CREATE',
    targetType: 'course',
    targetId: course.id,
    details: `Kurs yaratildi: ${course.name}`,
  });
  saveDb(db);
  broadcastChange(['courses', 'activity_logs']);
  res.status(201).json({ course });
});

app.patch('/api/courses/:id', requireAuth, requireRoles('admin', 'super_teacher', 'teacher'), (req: AuthRequest, res) => {
  const db = getDb();
  const course = db.courses.find((c) => c.id === req.params.id);
  if (!course) {
    res.status(404).json({ error: 'Kurs topilmadi.' });
    return;
  }
  if (req.user!.role === 'teacher') {
    const teacher = db.teachers.find((t) => t.id === req.user!.id);
    if (!teacher?.permissions.canManageCourses && course.teacherId !== req.user!.id) {
      res.status(403).json({ error: "Bu kursni tahrirlash uchun ruxsat yo'q." });
      return;
    }
  }

  if (typeof req.body?.name === 'string' && req.body.name.trim().length >= 3) {
    course.name = cleanStr(req.body.name, 120);
  }
  if (typeof req.body?.description === 'string') {
    course.description = cleanStr(req.body.description, 1000);
  }
  if (['ai', 'robotics', 'programming', 'design', 'other'].includes(req.body?.category)) {
    course.category = req.body.category;
  }
  if (req.body?.durationMonths !== undefined) {
    course.durationMonths = clampNumber(req.body.durationMonths, 1, 36, course.durationMonths);
  }
  if (req.body?.priceTotal !== undefined) {
    course.priceTotal = clampNumber(req.body.priceTotal, 0, 200_000_000, course.priceTotal);
  }
  if (req.body?.monthlyFee !== undefined) {
    course.monthlyFee = clampNumber(req.body.monthlyFee, 0, 50_000_000, course.monthlyFee);
  }
  if (Array.isArray(req.body?.objectives)) {
    course.objectives = req.body.objectives
      .map((x: unknown) => cleanStr(x, 160))
      .filter(Boolean)
      .slice(0, 10);
  }
  if ((req.user!.role === 'admin' || req.user!.role === 'super_teacher') && typeof req.body?.teacherId === 'string') {
    course.teacherId = cleanStr(req.body.teacherId, 60) || undefined;
  }
  course.updatedAt = new Date().toISOString();

  logActivity(db, {
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'COURSE_UPDATE',
    targetType: 'course',
    targetId: course.id,
    details: `Kurs yangilandi: ${course.name}`,
  });
  saveDb(db);
  broadcastChange(['courses', 'activity_logs']);
  res.json({ course });
});

app.delete('/api/courses/:id', requireAuth, requireRoles('admin'), (req: AuthRequest, res) => {
  const db = getDb();
  const idx = db.courses.findIndex((c) => c.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Kurs topilmadi.' });
    return;
  }
  const [removed] = db.courses.splice(idx, 1);
  logActivity(db, {
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: 'admin',
    action: 'COURSE_DELETE',
    targetType: 'course',
    targetId: removed.id,
    details: `Kurs o'chirildi: ${removed.name}`,
  });
  saveDb(db);
  broadcastChange(['courses', 'activity_logs']);
  res.json({ ok: true });
});

// ==================== GROUPS ====================

app.post('/api/groups', requireAuth, requireRoles('admin', 'super_teacher'), (req: AuthRequest, res) => {
  const name = cleanStr(req.body?.name, 80);
  const courseId = cleanStr(req.body?.courseId, 60);
  const teacherId = cleanStr(req.body?.teacherId, 60);
  const room = cleanStr(req.body?.room, 80) || '101-xona';
  const studentIds: string[] = Array.isArray(req.body?.studentIds)
    ? Array.from(new Set(req.body.studentIds.map((x: unknown) => cleanStr(x, 60)).filter(Boolean)))
    : [];

  const db = getDb();
  if (name.length < 2) {
    res.status(400).json({ error: 'Guruh nomini kiriting.' });
    return;
  }
  if (!db.courses.some((c) => c.id === courseId)) {
    res.status(400).json({ error: 'Tanlangan kurs topilmadi.' });
    return;
  }
  if (!db.teachers.some((t) => t.id === teacherId)) {
    res.status(400).json({ error: 'Tanlangan ustoz topilmadi.' });
    return;
  }

  const validStudentIds = studentIds.filter((id) => db.students.some((s) => s.id === id));
  const now = new Date().toISOString();
  const group: GroupRecord = {
    id: generateId('grp'),
    name,
    courseId,
    teacherId,
    studentIds: validStudentIds,
    room,
    status: 'active',
    createdAt: now,
    updatedAt: now,
  };
  db.groups.push(group);

  for (const stuId of validStudentIds) {
    const stu = db.students.find((s) => s.id === stuId);
    if (stu && !stu.groupIds.includes(group.id)) {
      stu.groupIds.push(group.id);
    }
  }

  addNotification(db, {
    recipientRole: 'teacher',
    recipientId: teacherId,
    groupId: group.id,
    senderId: req.user!.id,
    senderName: req.user!.fullName,
    type: 'system',
    title: `Yangi guruh biriktirildi: ${group.name}`,
    message: `Sizga ${group.name} guruhi (${validStudentIds.length} nafar o'quvchi) biriktirildi.`,
  });
  logActivity(db, {
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: 'admin',
    action: 'GROUP_CREATE',
    targetType: 'group',
    targetId: group.id,
    details: `Guruh yaratildi: ${group.name}`,
  });
  saveDb(db);
  broadcastChange(['groups', 'students', 'notifications', 'activity_logs'], [teacherId, ...validStudentIds]);
  res.status(201).json({ group });
});

app.patch('/api/groups/:id', requireAuth, requireRoles('admin', 'super_teacher', 'teacher'), (req: AuthRequest, res) => {
  const db = getDb();
  const group = db.groups.find((g) => g.id === req.params.id);
  if (!group) {
    res.status(404).json({ error: 'Guruh topilmadi.' });
    return;
  }
  if (req.user!.role === 'teacher' && group.teacherId !== req.user!.id) {
    res.status(403).json({ error: "Ushbu guruhga ruxsat yo'q." });
    return;
  }

  if (req.user!.role === 'admin' || req.user!.role === 'super_teacher') {
    if (typeof req.body?.name === 'string' && req.body.name.trim().length >= 2) {
      group.name = cleanStr(req.body.name, 80);
    }
    if (typeof req.body?.courseId === 'string' && db.courses.some((c) => c.id === req.body.courseId)) {
      group.courseId = req.body.courseId;
    }
    if (typeof req.body?.teacherId === 'string' && db.teachers.some((t) => t.id === req.body.teacherId)) {
      group.teacherId = req.body.teacherId;
    }
    if (req.body?.status === 'active' || req.body?.status === 'archived') {
      group.status = req.body.status;
    }
  }
  if (typeof req.body?.room === 'string' && req.body.room.trim()) {
    group.room = cleanStr(req.body.room, 80);
  }
  if (Array.isArray(req.body?.studentIds)) {
    const nextIds = Array.from(
      new Set(
        req.body.studentIds
          .map((x: unknown) => cleanStr(x, 60))
          .filter((id: string) => db.students.some((s) => s.id === id)),
      ),
    ) as string[];
    const prevIds = new Set(group.studentIds);
    group.studentIds = nextIds;

    for (const s of db.students) {
      if (nextIds.includes(s.id) && !s.groupIds.includes(group.id)) {
        s.groupIds.push(group.id);
      } else if (!nextIds.includes(s.id) && prevIds.has(s.id)) {
        s.groupIds = s.groupIds.filter((gid) => gid !== group.id);
      }
    }
  }
  group.updatedAt = new Date().toISOString();
  logActivity(db, {
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'GROUP_UPDATE',
    targetType: 'group',
    targetId: group.id,
    details: `Guruh yangilandi: ${group.name}`,
  });
  saveDb(db);
  broadcastChange(['groups', 'students', 'activity_logs'], [group.teacherId, ...group.studentIds]);
  res.json({ group });
});

app.delete('/api/groups/:id', requireAuth, requireRoles('admin'), (req: AuthRequest, res) => {
  const db = getDb();
  const idx = db.groups.findIndex((g) => g.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Guruh topilmadi.' });
    return;
  }
  const [removed] = db.groups.splice(idx, 1);
  for (const s of db.students) {
    s.groupIds = s.groupIds.filter((gid) => gid !== removed.id);
  }
  for (const code of db.connection_codes) {
    if (code.groupId === removed.id) {
      delete code.groupId;
    }
  }
  for (const conn of db.connections) {
    if (conn.groupId === removed.id) {
      delete conn.groupId;
    }
  }
  saveDb(db);
  broadcastChange(['groups', 'students', 'connection_codes', 'connections', 'activity_logs']);
  res.json({ ok: true });
});

// ==================== STUDENT-TEACHER CONNECTION CODES ====================

app.get(
  '/api/connection-codes',
  requireAuth,
  requireRoles('admin', 'super_teacher', 'teacher'),
  (req: AuthRequest, res) => {
    const db = getDb();
    const isTeacherOnly = req.user!.role === 'teacher';
    const codes = isTeacherOnly
      ? db.connection_codes.filter((c) => c.teacherId === req.user!.id)
      : db.connection_codes;
    const connections = isTeacherOnly
      ? db.connections.filter((c) => c.teacherId === req.user!.id)
      : db.connections;
    res.json({
      connectionCodes: codes.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      connections: connections.slice().sort((a, b) => b.connectedAt.localeCompare(a.connectedAt)),
    });
  },
);

app.post(
  '/api/connection-codes',
  requireAuth,
  requireRoles('admin', 'super_teacher', 'teacher'),
  (req: AuthRequest, res) => {
    try {
      const db = getDb();
      const role = req.user!.role;
      const requestedTeacherId = cleanStr(req.body?.teacherId, 80);
      const teacherId = role === 'teacher' ? req.user!.id : requestedTeacherId;

      if (!teacherId) {
        res.status(400).json({
          error: "Ulanish kodi yaratish uchun ustozni tanlang.",
        });
        return;
      }

      if (role === 'teacher' && requestedTeacherId && requestedTeacherId !== req.user!.id) {
        res.status(403).json({
          error: "Siz faqat o'zingiz uchun ulanish kodi yarata olasiz.",
        });
        return;
      }

      const teacher = db.teachers.find((t) => t.id === teacherId);
      if (!teacher) {
        res.status(404).json({
          error: "Tanlangan ustoz bazada topilmadi. Sahifani yangilab qayta urinib ko'ring.",
        });
        return;
      }
      if (teacher.status === 'suspended') {
        res.status(400).json({
          error: "Bloklangan ustoz hisobi uchun ulanish kodi yaratib bo'lmaydi.",
        });
        return;
      }

      const rawGroupId = cleanStr(req.body?.groupId, 80);
      let validatedGroupId: string | undefined;
      if (rawGroupId) {
        const group = db.groups.find((g) => g.id === rawGroupId);
        if (!group) {
          res.status(404).json({ error: 'Tanlangan guruh topilmadi.' });
          return;
        }
        if (group.teacherId !== teacher.id) {
          res.status(400).json({
            error: "Tanlangan guruh ushbu ustozga biriktirilmagan. To'g'ri guruhni tanlang.",
          });
          return;
        }
        if (group.status !== 'active') {
          res.status(400).json({
            error: "Arxivlangan guruh uchun ulanish kodi yaratib bo'lmaydi.",
          });
          return;
        }
        validatedGroupId = group.id;
      }

      const usageType: ConnectionCodeUsageType =
        req.body?.usageType === 'multi' ? 'multi' : 'single';
      let maxUses = 1;
      if (usageType === 'multi') {
        const rawMax = Number(req.body?.maxUses);
        if (!Number.isFinite(rawMax) || !Number.isInteger(rawMax) || rawMax < 2 || rawMax > 500) {
          res.status(400).json({
            error: "Ko'p martalik kod uchun foydalanish soni 2 dan 500 gacha butun son bo'lishi kerak.",
          });
          return;
        }
        maxUses = rawMax;
      }

      let expiresAt: string | undefined;
      if (
        req.body?.expiresInDays !== undefined &&
        req.body?.expiresInDays !== null &&
        req.body?.expiresInDays !== ''
      ) {
        const days = Number(req.body.expiresInDays);
        if (!Number.isFinite(days) || days < 1 || days > 365) {
          res.status(400).json({
            error: "Amal qilish muddati 1 dan 365 kungacha bo'lishi kerak.",
          });
          return;
        }
        expiresAt = new Date(Date.now() + Math.floor(days) * 24 * 60 * 60 * 1000).toISOString();
      }

      const note = cleanStr(req.body?.note, 160);
      const code = generateUniqueConnectionCode(db);
      const now = new Date().toISOString();

      const record: ConnectionCodeRecord = {
        id: generateId('cc'),
        code,
        teacherId: teacher.id,
        ...(validatedGroupId ? { groupId: validatedGroupId } : {}),
        note,
        usageType,
        maxUses,
        usedCount: 0,
        usedByStudentIds: [],
        ...(expiresAt ? { expiresAt } : {}),
        status: 'active',
        createdById: req.user!.id,
        createdByRole: req.user!.role,
        createdAt: now,
        updatedAt: now,
      };

      db.connection_codes.unshift(record);
      logActivity(db, {
        actorId: req.user!.id,
        actorName: req.user!.fullName,
        actorRole: req.user!.role,
        action: 'CONNECTION_CODE_CREATE',
        targetType: 'connection_code',
        targetId: record.id,
        details: `${teacher.fullName} uchun ulanish kodi yaratildi (${record.code}${
          validatedGroupId ? ', guruh biriktirilgan' : ''
        }).`,
      });
      saveDb(db);
      broadcastChange(['connection_codes', 'activity_logs'], [teacher.id]);
      logDiagnostic('info', 'CONNECTION_CODE_CREATE_OK', {
        status: 201,
        codeId: record.id,
        teacherId: teacher.id,
        actorRole: req.user!.role,
        hasGroup: Boolean(validatedGroupId),
        usageType,
      });
      res.status(201).json({ connectionCode: record, message: 'Kod muvaffaqiyatli yaratildi.' });
    } catch (err) {
      handleServerError(
        res,
        err,
        'CONNECTION_CODE_CREATE_ERR',
        'Kod yaratishda server xatoligi yuz berdi.',
        { actorRole: req.user?.role, actorId: req.user?.id },
      );
    }
  },
);

app.post(
  '/api/connection-codes/:id/revoke',
  requireAuth,
  requireRoles('admin', 'super_teacher', 'teacher'),
  (req: AuthRequest, res) => {
    const db = getDb();
    const record = db.connection_codes.find((c) => c.id === req.params.id);
    if (!record) {
      res.status(404).json({ error: 'Ulanish kodi topilmadi.' });
      return;
    }
    if (req.user!.role === 'teacher' && record.teacherId !== req.user!.id) {
      res.status(403).json({
        error: "Siz faqat o'zingizning ulanish kodlaringizni bekor qila olasiz.",
      });
      return;
    }
    if (record.status === 'revoked') {
      res.status(400).json({ error: 'Bu ulanish kodi allaqachon bekor qilingan.' });
      return;
    }

    record.status = 'revoked';
    record.updatedAt = new Date().toISOString();
    logActivity(db, {
      actorId: req.user!.id,
      actorName: req.user!.fullName,
      actorRole: req.user!.role,
      action: 'CONNECTION_CODE_REVOKE',
      targetType: 'connection_code',
      targetId: record.id,
      details: `Ulanish kodi bekor qilindi: ${record.code}`,
    });
    saveDb(db);
    broadcastChange(['connection_codes', 'activity_logs'], [record.teacherId]);
    res.json({ connectionCode: record });
  },
);

app.post('/api/connections/redeem', requireAuth, requireRoles('student'), (req: AuthRequest, res) => {
  const clientKey = `${req.user!.id}:${getClientIp(req)}`;
  const rate = checkRedeemRateLimit(clientKey);
  if (!rate.allowed) {
    res.status(429).json({
      error: `Juda ko'p noto'g'ri urinish. Iltimos, ${rate.retryAfterSeconds} soniyadan keyin qayta urinib ko'ring.`,
    });
    return;
  }

  const rawCode = typeof req.body?.code === 'string' ? req.body.code : '';
  const code = normalizeConnectionCode(rawCode);
  if (!code) {
    res.status(400).json({ error: 'Ulanish kodini kiriting.' });
    return;
  }
  if (!isValidConnectionCode(code)) {
    recordRedeemFailure(clientKey);
    res.status(400).json({
      error: "Ulanish kodi noto'g'ri formatda. Kod 6 ta harf va raqamdan iborat bo'lishi kerak (masalan: K7M4P9).",
    });
    return;
  }

  const db = getDb();
  const student = db.students.find((s) => s.id === req.user!.id);
  if (!student) {
    res.status(404).json({ error: "O'quvchi hisobi topilmadi." });
    return;
  }

  const record = db.connection_codes.find((c) => c.code.toUpperCase() === code);
  if (!record) {
    recordRedeemFailure(clientKey);
    res.status(404).json({
      error: "Ulanish kodi topilmadi. Kodni tekshirib, qaytadan kiriting.",
    });
    return;
  }

  if (record.status === 'revoked') {
    recordRedeemFailure(clientKey);
    res.status(400).json({
      error: "Bu ulanish kodi ustoz yoki administrator tomonidan bekor qilingan.",
    });
    return;
  }

  if (isConnectionCodeExpired(record)) {
    recordRedeemFailure(clientKey);
    res.status(400).json({
      error: "Bu ulanish kodining amal qilish muddati tugagan. Ustozingizdan yangi kod so'rang.",
    });
    return;
  }

  if (record.status === 'used' || record.usedCount >= record.maxUses) {
    recordRedeemFailure(clientKey);
    res.status(400).json({
      error: "Bu ulanish kodi allaqachon ishlatilgan yoki foydalanish limiti tugagan.",
    });
    return;
  }

  const teacher = db.teachers.find((t) => t.id === record.teacherId);
  if (!teacher || teacher.status === 'suspended') {
    res.status(400).json({
      error: "Ushbu kodga biriktirilgan ustoz hozir faol emas. Administratorga murojaat qiling.",
    });
    return;
  }

  const attachedGroup = record.groupId
    ? db.groups.find((g) => g.id === record.groupId && g.teacherId === teacher.id)
    : undefined;

  const alreadyConnectedSameScope = db.connections.some(
    (c) =>
      c.studentId === student.id &&
      c.teacherId === teacher.id &&
      (attachedGroup ? c.groupId === attachedGroup.id : true),
  );
  const alreadyInAttachedGroup = attachedGroup
    ? attachedGroup.studentIds.includes(student.id)
    : false;

  if (alreadyConnectedSameScope && (!attachedGroup || alreadyInAttachedGroup)) {
    res.status(409).json({
      error: attachedGroup
        ? `Siz allaqachon ${teacher.fullName} ustozning "${attachedGroup.name}" guruhiga ulangansiz.`
        : `Siz allaqachon ${teacher.fullName} ustozga ulangansiz.`,
    });
    return;
  }

  const now = new Date().toISOString();
  const connection: TeacherStudentConnectionRecord = {
    id: generateId('con'),
    teacherId: teacher.id,
    studentId: student.id,
    ...(attachedGroup ? { groupId: attachedGroup.id } : {}),
    codeId: record.id,
    code: record.code,
    connectedAt: now,
  };
  db.connections.unshift(connection);

  if (attachedGroup) {
    if (!attachedGroup.studentIds.includes(student.id)) {
      attachedGroup.studentIds.push(student.id);
      attachedGroup.updatedAt = now;
    }
    if (!student.groupIds.includes(attachedGroup.id)) {
      student.groupIds.push(attachedGroup.id);
      student.updatedAt = now;
    }
  }

  record.usedCount += 1;
  if (!record.usedByStudentIds.includes(student.id)) {
    record.usedByStudentIds.push(student.id);
  }
  if (record.usageType === 'single' || record.usedCount >= record.maxUses) {
    record.status = 'used';
  }
  record.updatedAt = now;

  addNotification(db, {
    recipientRole: 'teacher',
    recipientId: teacher.id,
    groupId: attachedGroup?.id,
    senderId: student.id,
    senderName: student.fullName,
    type: 'system',
    title: "Yangi o'quvchi ulandi",
    message: attachedGroup
      ? `${student.fullName} (${student.studentCode}) "${record.code}" kodi orqali sizga va "${attachedGroup.name}" guruhiga ulandi.`
      : `${student.fullName} (${student.studentCode}) "${record.code}" kodi orqali sizga ulandi.`,
  });
  addNotification(db, {
    recipientRole: 'student',
    recipientId: student.id,
    groupId: attachedGroup?.id,
    senderId: teacher.id,
    senderName: teacher.fullName,
    type: 'system',
    title: 'Ustozga muvaffaqiyatli ulandingiz',
    message: attachedGroup
      ? `Siz ustoz ${teacher.fullName}ga va "${attachedGroup.name}" guruhiga muvaffaqiyatli ulandingiz.`
      : `Siz ustoz ${teacher.fullName}ga muvaffaqiyatli ulandingiz.`,
  });
  logActivity(db, {
    actorId: student.id,
    actorName: student.fullName,
    actorRole: 'student',
    action: 'CONNECTION_REDEEM',
    targetType: 'connection',
    targetId: connection.id,
    details: `${student.fullName} → ${teacher.fullName} (${record.code}${
      attachedGroup ? `, guruh: ${attachedGroup.name}` : ''
    })`,
  });

  try {
    saveDb(db);
  } catch (err) {
    handleServerError(
      res,
      err,
      'CONNECTION_REDEEM_ERR',
      "Ulanishni ma'lumotlar bazasiga saqlashda xatolik yuz berdi.",
      { studentId: student.id, teacherId: teacher.id },
    );
    return;
  }
  recordRedeemSuccess(clientKey);
  logDiagnostic('info', 'CONNECTION_REDEEM_OK', {
    status: 201,
    connectionId: connection.id,
    teacherId: teacher.id,
    studentId: student.id,
    hasGroup: Boolean(attachedGroup),
  });
  broadcastChange(
    ['connection_codes', 'connections', 'students', 'groups', 'notifications', 'activity_logs'],
    [teacher.id, student.id],
  );

  res.status(201).json({
    ok: true,
    connection,
    teacher: {
      ...getTeacherPublic(teacher),
      permissions: {
        canViewParents: false,
        canManageCourses: false,
        canManageSchedules: false,
        canManagePayments: false,
      },
    },
    group: attachedGroup || null,
  });
});

app.delete(
  '/api/connections/:id',
  requireAuth,
  requireRoles('admin', 'super_teacher', 'teacher'),
  (req: AuthRequest, res) => {
    const db = getDb();
    const idx = db.connections.findIndex((c) => c.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: "Ulanish yozuvi topilmadi." });
      return;
    }
    const existing = db.connections[idx];
    if (req.user!.role === 'teacher' && existing.teacherId !== req.user!.id) {
      res.status(403).json({
        error: "Siz faqat o'zingizga ulangan o'quvchilarni uzishingiz mumkin.",
      });
      return;
    }
    db.connections.splice(idx, 1);
    logActivity(db, {
      actorId: req.user!.id,
      actorName: req.user!.fullName,
      actorRole: req.user!.role,
      action: 'CONNECTION_REMOVE',
      targetType: 'connection',
      targetId: existing.id,
      details: `Ustoz-o'quvchi ulanishi uzildi (${existing.code}).`,
    });
    saveDb(db);
    broadcastChange(
      ['connections', 'students', 'activity_logs'],
      [existing.teacherId, existing.studentId],
    );
    res.json({ ok: true });
  },
);

// ==================== SCHEDULES ====================

app.post('/api/schedules', requireAuth, requireRoles('admin', 'super_teacher', 'teacher'), (req: AuthRequest, res) => {
  const db = getDb();
  const groupId = cleanStr(req.body?.groupId, 60);
  const group = db.groups.find((g) => g.id === groupId);
  if (!group) {
    res.status(404).json({ error: 'Guruh topilmadi.' });
    return;
  }
  if (req.user!.role === 'teacher') {
    const teacher = db.teachers.find((t) => t.id === req.user!.id);
    if (!teacher?.permissions.canManageSchedules || group.teacherId !== req.user!.id) {
      res.status(403).json({ error: "Ushbu guruh jadvalini boshqarishga ruxsat yo'q." });
      return;
    }
  }

  const days = Array.isArray(req.body?.days)
    ? (req.body.days.filter((d: unknown) => VALID_DAYS.includes(d as DayOfWeek)) as DayOfWeek[])
    : [];
  const startTime = cleanStr(req.body?.startTime, 5);
  const endTime = cleanStr(req.body?.endTime, 5);
  const room = cleanStr(req.body?.room, 80) || group.room;
  const format = ['offline', 'online', 'hybrid'].includes(req.body?.format) ? req.body.format : 'offline';
  const notes = cleanStr(req.body?.notes, 400);

  if (days.length === 0) {
    res.status(400).json({ error: 'Kamida bitta dars kunini tanlang.' });
    return;
  }
  if (!isValidTime(startTime) || !isValidTime(endTime)) {
    res.status(400).json({ error: "Dars vaqtini to'g'ri formatda kiriting (HH:MM)." });
    return;
  }
  const durationMinutes = timeToMinutes(endTime) - timeToMinutes(startTime);
  if (durationMinutes < 20) {
    res.status(400).json({ error: "Tugash vaqti boshlanish vaqtidan kamida 20 daqiqa keyin bo'lishi kerak." });
    return;
  }

  const now = new Date().toISOString();
  const schedule: ScheduleRecord = {
    id: generateId('sch'),
    groupId: group.id,
    courseId: group.courseId,
    teacherId: group.teacherId,
    days,
    startTime,
    endTime,
    durationMinutes,
    room,
    format,
    status: 'active',
    notes,
    createdAt: now,
    updatedAt: now,
  };
  db.schedules.push(schedule);

  addNotification(db, {
    recipientRole: 'student',
    groupId: group.id,
    senderId: req.user!.id,
    senderName: req.user!.fullName,
    type: 'schedule_new',
    title: `Yangi dars jadvali: ${group.name}`,
    message: `${days.join(', ')} kunlari · ${startTime}–${endTime} · ${room}`,
  });
  logActivity(db, {
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'SCHEDULE_CREATE',
    targetType: 'schedule',
    targetId: schedule.id,
    details: `${group.name} guruhi uchun jadval yaratildi (${days.join(', ')} ${startTime}-${endTime}).`,
  });
  saveDb(db);
  broadcastChange(['schedules', 'notifications', 'activity_logs'], [group.teacherId, ...group.studentIds]);
  res.status(201).json({ schedule });
});

app.patch('/api/schedules/:id', requireAuth, requireRoles('admin', 'super_teacher', 'teacher'), (req: AuthRequest, res) => {
  const db = getDb();
  const schedule = db.schedules.find((s) => s.id === req.params.id);
  if (!schedule) {
    res.status(404).json({ error: 'Jadval topilmadi.' });
    return;
  }
  const group = db.groups.find((g) => g.id === schedule.groupId);
  if (req.user!.role === 'teacher') {
    const teacher = db.teachers.find((t) => t.id === req.user!.id);
    if (!teacher?.permissions.canManageSchedules || schedule.teacherId !== req.user!.id) {
      res.status(403).json({ error: "Ushbu jadvalni tahrirlashga ruxsat yo'q." });
      return;
    }
  }

  if (Array.isArray(req.body?.days)) {
    const days = req.body.days.filter((d: unknown) => VALID_DAYS.includes(d as DayOfWeek)) as DayOfWeek[];
    if (days.length > 0) schedule.days = days;
  }
  const nextStart = typeof req.body?.startTime === 'string' ? req.body.startTime : schedule.startTime;
  const nextEnd = typeof req.body?.endTime === 'string' ? req.body.endTime : schedule.endTime;
  if (!isValidTime(nextStart) || !isValidTime(nextEnd) || timeToMinutes(nextEnd) - timeToMinutes(nextStart) < 20) {
    res.status(400).json({ error: "Vaqt oralig'i noto'g'ri." });
    return;
  }
  schedule.startTime = nextStart;
  schedule.endTime = nextEnd;
  schedule.durationMinutes = timeToMinutes(nextEnd) - timeToMinutes(nextStart);
  if (typeof req.body?.room === 'string' && req.body.room.trim()) {
    schedule.room = cleanStr(req.body.room, 80);
  }
  if (['offline', 'online', 'hybrid'].includes(req.body?.format)) {
    schedule.format = req.body.format;
  }
  if (req.body?.status === 'active' || req.body?.status === 'cancelled') {
    schedule.status = req.body.status;
  }
  if (typeof req.body?.notes === 'string') {
    schedule.notes = cleanStr(req.body.notes, 400);
  }
  schedule.updatedAt = new Date().toISOString();

  if (group) {
    addNotification(db, {
      recipientRole: 'student',
      groupId: group.id,
      senderId: req.user!.id,
      senderName: req.user!.fullName,
      type: 'schedule_change',
      title:
        schedule.status === 'cancelled'
          ? `Dars bekor qilindi: ${group.name}`
          : `Dars jadvali yangilandi: ${group.name}`,
      message:
        schedule.status === 'cancelled'
          ? `${schedule.days.join(', ')} (${schedule.startTime}–${schedule.endTime}) darsi bekor qilindi.`
          : `Yangi vaqt: ${schedule.days.join(', ')} · ${schedule.startTime}–${schedule.endTime} · ${schedule.room}`,
    });
  }
  logActivity(db, {
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'SCHEDULE_UPDATE',
    targetType: 'schedule',
    targetId: schedule.id,
    details: `${group?.name || schedule.groupId} jadvali yangilandi (${schedule.status}).`,
  });
  saveDb(db);
  broadcastChange(
    ['schedules', 'notifications', 'activity_logs'],
    group ? [group.teacherId, ...group.studentIds] : undefined,
  );
  res.json({ schedule });
});

app.delete('/api/schedules/:id', requireAuth, requireRoles('admin', 'super_teacher', 'teacher'), (req: AuthRequest, res) => {
  const db = getDb();
  const idx = db.schedules.findIndex((s) => s.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Jadval topilmadi.' });
    return;
  }
  const existing = db.schedules[idx];
  if (req.user!.role === 'teacher' && existing.teacherId !== req.user!.id) {
    res.status(403).json({ error: "Ushbu jadvalni o'chirishga ruxsat yo'q." });
    return;
  }
  db.schedules.splice(idx, 1);
  saveDb(db);
  const group = db.groups.find((g) => g.id === existing.groupId);
  broadcastChange(['schedules'], group ? [group.teacherId, ...group.studentIds] : undefined);
  res.json({ ok: true });
});

// ==================== LESSONS & HOMEWORK ====================

app.post('/api/lessons', requireAuth, requireRoles('admin', 'super_teacher', 'teacher'), (req: AuthRequest, res) => {
  const db = getDb();
  const groupId = cleanStr(req.body?.groupId, 60);
  const group = db.groups.find((g) => g.id === groupId);
  if (!group) {
    res.status(404).json({ error: 'Guruh topilmadi.' });
    return;
  }
  if (req.user!.role === 'teacher' && group.teacherId !== req.user!.id) {
    res.status(403).json({ error: "Ushbu guruhga dars qo'shishga ruxsat yo'q." });
    return;
  }

  const title = cleanStr(req.body?.title, 150);
  const date = cleanStr(req.body?.date, 10);
  const startTime = cleanStr(req.body?.startTime, 5);
  const endTime = cleanStr(req.body?.endTime, 5);
  const topic = cleanStr(req.body?.topic, 200);
  const description = cleanStr(req.body?.description, 1000);
  const locationInfo = cleanStr(req.body?.locationInfo, 200) || group.room;
  const format = ['offline', 'online', 'hybrid'].includes(req.body?.format) ? req.body.format : 'offline';
  const homeworkText = cleanStr(req.body?.homeworkText, 800);
  const announcement = cleanStr(req.body?.announcement, 600);

  if (title.length < 3 || !isValidDateStr(date) || !isValidTime(startTime) || !isValidTime(endTime)) {
    res.status(400).json({ error: "Dars nomi, sanasi va vaqtini to'g'ri kiriting." });
    return;
  }

  const now = new Date().toISOString();
  const lesson: LessonRecord = {
    id: generateId('lsn'),
    groupId: group.id,
    courseId: group.courseId,
    teacherId: group.teacherId,
    title,
    date,
    startTime,
    endTime,
    topic: topic || title,
    description,
    locationInfo,
    format,
    homeworkText,
    announcement,
    status: 'upcoming',
    createdAt: now,
    updatedAt: now,
  };
  db.lessons.unshift(lesson);

  if (homeworkText) {
    const hw: HomeworkRecord = {
      id: generateId('hw'),
      lessonId: lesson.id,
      groupId: group.id,
      courseId: group.courseId,
      teacherId: group.teacherId,
      title: `${title} — uyga vazifa`,
      description: homeworkText,
      dueDate: date,
      createdAt: now,
      updatedAt: now,
    };
    db.homework.unshift(hw);
  }

  addNotification(db, {
    recipientRole: 'student',
    groupId: group.id,
    senderId: req.user!.id,
    senderName: req.user!.fullName,
    type: homeworkText ? 'homework' : 'upcoming_lesson',
    title: `Yangi dars: ${title}`,
    message: `${date} · ${startTime}–${endTime} · ${locationInfo}${homeworkText ? ' · Uyga vazifa biriktirildi.' : ''}`,
  });
  saveDb(db);
  broadcastChange(['lessons', 'homework', 'notifications'], [group.teacherId, ...group.studentIds]);
  res.status(201).json({ lesson });
});

app.patch('/api/lessons/:id', requireAuth, requireRoles('admin', 'super_teacher', 'teacher'), (req: AuthRequest, res) => {
  const db = getDb();
  const lesson = db.lessons.find((l) => l.id === req.params.id);
  if (!lesson) {
    res.status(404).json({ error: 'Dars topilmadi.' });
    return;
  }
  if (req.user!.role === 'teacher' && lesson.teacherId !== req.user!.id) {
    res.status(403).json({ error: "Ushbu darsni tahrirlashga ruxsat yo'q." });
    return;
  }
  if (['upcoming', 'completed', 'cancelled'].includes(req.body?.status)) {
    lesson.status = req.body.status;
  }
  if (typeof req.body?.homeworkText === 'string') {
    lesson.homeworkText = cleanStr(req.body.homeworkText, 800);
  }
  if (typeof req.body?.announcement === 'string') {
    lesson.announcement = cleanStr(req.body.announcement, 600);
  }
  if (typeof req.body?.description === 'string') {
    lesson.description = cleanStr(req.body.description, 1000);
  }
  lesson.updatedAt = new Date().toISOString();
  saveDb(db);
  const group = db.groups.find((g) => g.id === lesson.groupId);
  broadcastChange(['lessons'], group ? [group.teacherId, ...group.studentIds] : undefined);
  res.json({ lesson });
});

app.delete('/api/lessons/:id', requireAuth, requireRoles('admin', 'super_teacher', 'teacher'), (req: AuthRequest, res) => {
  const db = getDb();
  const idx = db.lessons.findIndex((l) => l.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Dars topilmadi.' });
    return;
  }
  const existing = db.lessons[idx];
  if (req.user!.role === 'teacher' && existing.teacherId !== req.user!.id) {
    res.status(403).json({ error: "Ruxsat yo'q." });
    return;
  }
  db.lessons.splice(idx, 1);
  saveDb(db);
  const group = db.groups.find((g) => g.id === existing.groupId);
  broadcastChange(['lessons'], group ? [group.teacherId, ...group.studentIds] : undefined);
  res.json({ ok: true });
});

// ==================== ATTENDANCE ====================

app.post('/api/attendance/bulk', requireAuth, requireRoles('admin', 'super_teacher', 'teacher'), (req: AuthRequest, res) => {
  const db = getDb();
  const groupId = cleanStr(req.body?.groupId, 60);
  const date = cleanStr(req.body?.date, 10);
  const entries = Array.isArray(req.body?.entries) ? req.body.entries : [];

  const group = db.groups.find((g) => g.id === groupId);
  if (!group) {
    res.status(404).json({ error: 'Guruh topilmadi.' });
    return;
  }
  if (req.user!.role === 'teacher' && group.teacherId !== req.user!.id) {
    res.status(403).json({ error: "Ushbu guruh davomatini kiritishga ruxsat yo'q." });
    return;
  }
  if (!isValidDateStr(date)) {
    res.status(400).json({ error: "Sana formati noto'g'ri." });
    return;
  }

  const now = new Date().toISOString();
  const updated: AttendanceRecord[] = [];
  for (const item of entries) {
    const studentId = cleanStr(item?.studentId, 60);
    if (!group.studentIds.includes(studentId)) continue;
    const status: AttendanceStatus = ['present', 'absent', 'late'].includes(item?.status)
      ? item.status
      : 'present';
    const note = cleanStr(item?.note, 300);

    const existing = db.attendance.find(
      (a) => a.groupId === groupId && a.studentId === studentId && a.date === date,
    );
    if (existing) {
      existing.status = status;
      existing.note = note;
      existing.updatedAt = now;
      updated.push(existing);
    } else {
      const rec: AttendanceRecord = {
        id: generateId('att'),
        groupId,
        studentId,
        teacherId: group.teacherId,
        date,
        status,
        note,
        createdAt: now,
        updatedAt: now,
      };
      db.attendance.unshift(rec);
      updated.push(rec);
    }
  }

  logActivity(db, {
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'ATTENDANCE_RECORD',
    targetType: 'attendance',
    targetId: group.id,
    details: `${group.name} (${date}) davomati saqlandi (${updated.length} nafar o'quvchi).`,
  });
  saveDb(db);
  broadcastChange(['attendance', 'alerts', 'activity_logs'], [group.teacherId, ...group.studentIds]);
  res.json({ ok: true, count: updated.length });
});

// ==================== LESSON ANALYSIS (DARS TAHLILI) ====================

app.post('/api/analysis', requireAuth, requireRoles('admin', 'super_teacher', 'teacher'), (req: AuthRequest, res) => {
  const db = getDb();
  const studentId = cleanStr(req.body?.studentId, 60);
  const groupId = cleanStr(req.body?.groupId, 60);
  const group = db.groups.find((g) => g.id === groupId);
  if (!group || !group.studentIds.includes(studentId)) {
    res.status(400).json({ error: "O'quvchi yoki guruh topilmadi." });
    return;
  }
  if (req.user!.role === 'teacher' && group.teacherId !== req.user!.id) {
    res.status(403).json({ error: "Ushbu o'quvchini baholashga ruxsat yo'q." });
    return;
  }

  const date = cleanStr(req.body?.date, 10) || new Date().toISOString().slice(0, 10);
  if (!isValidDateStr(date)) {
    res.status(400).json({ error: "Sana formati noto'g'ri." });
    return;
  }

  const reportPeriod = ['weekly', 'monthly', 'lesson'].includes(req.body?.reportPeriod)
    ? req.body.reportPeriod
    : 'weekly';

  const now = new Date().toISOString();
  const record: LessonAnalysisRecord = {
    id: generateId('anl'),
    studentId,
    groupId,
    teacherId: group.teacherId,
    reportPeriod,
    date,
    learningProgress: clampNumber(req.body?.learningProgress, 0, 100, 75),
    homeworkCompletion: clampNumber(req.body?.homeworkCompletion, 0, 100, 75),
    participation: clampNumber(req.body?.participation, 0, 100, 75),
    testScore: clampNumber(req.body?.testScore, 0, 100, 75),
    strengths: cleanStr(req.body?.strengths, 500),
    improvements: cleanStr(req.body?.improvements, 500),
    comment: cleanStr(req.body?.comment, 800),
    recommendation: cleanStr(req.body?.recommendation, 800),
    createdAt: now,
    updatedAt: now,
  };
  db.lesson_analysis.unshift(record);

  const periodUz =
    reportPeriod === 'weekly' ? 'Haftalik' : reportPeriod === 'monthly' ? 'Oylik' : 'Dars';
  addNotification(db, {
    recipientRole: 'student',
    recipientId: studentId,
    groupId,
    senderId: req.user!.id,
    senderName: req.user!.fullName,
    type: 'progress',
    title: `${periodUz} dars tahlili qo'shildi`,
    message: `O'zlashtirish: ${record.learningProgress}% · Test: ${record.testScore}% · Vazifa: ${record.homeworkCompletion}%`,
  });
  saveDb(db);
  broadcastChange(['lesson_analysis', 'notifications', 'alerts'], [group.teacherId, studentId]);
  res.status(201).json({ analysis: record });
});

app.delete('/api/analysis/:id', requireAuth, requireRoles('admin', 'super_teacher', 'teacher'), (req: AuthRequest, res) => {
  const db = getDb();
  const idx = db.lesson_analysis.findIndex((a) => a.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Tahlil topilmadi.' });
    return;
  }
  const existing = db.lesson_analysis[idx];
  if (req.user!.role === 'teacher' && existing.teacherId !== req.user!.id) {
    res.status(403).json({ error: "Ruxsat yo'q." });
    return;
  }
  db.lesson_analysis.splice(idx, 1);
  saveDb(db);
  broadcastChange(['lesson_analysis', 'alerts'], [existing.teacherId, existing.studentId]);
  res.json({ ok: true });
});

// ==================== PAYMENTS (ADMIN OR AUTHORIZED TEACHER; STUDENTS READ-ONLY) ====================

app.post('/api/payments', requireAuth, requireRoles('admin', 'super_teacher', 'teacher'), (req: AuthRequest, res) => {
  const db = getDb();
  if (req.user!.role === 'teacher') {
    const teacher = db.teachers.find((t) => t.id === req.user!.id);
    if (!teacher?.permissions.canManagePayments) {
      res.status(403).json({ error: "To'lovlarni boshqarish uchun ruxsat berilmagan." });
      return;
    }
  }

  const studentId = cleanStr(req.body?.studentId, 60);
  const courseId = cleanStr(req.body?.courseId, 60);
  const groupId = cleanStr(req.body?.groupId, 60) || undefined;
  const monthLabel = cleanStr(req.body?.monthLabel, 20);
  const amountDue = clampNumber(req.body?.amountDue, 0, 100_000_000, 0);
  const amountPaid = clampNumber(req.body?.amountPaid, 0, 100_000_000, 0);
  const dueDate = cleanStr(req.body?.dueDate, 10);
  const note = cleanStr(req.body?.note, 400);

  if (!db.students.some((s) => s.id === studentId) || !db.courses.some((c) => c.id === courseId)) {
    res.status(400).json({ error: "O'quvchi yoki kurs topilmadi." });
    return;
  }
  if (!isValidDateStr(dueDate)) {
    res.status(400).json({ error: "To'lov muddati sanasi noto'g'ri." });
    return;
  }

  let status: PaymentStatus = 'pending';
  if (['paid', 'pending', 'overdue', 'partial'].includes(req.body?.status)) {
    status = req.body.status;
  } else if (amountPaid >= amountDue && amountDue > 0) {
    status = 'paid';
  } else if (amountPaid > 0) {
    status = 'partial';
  }

  const now = new Date().toISOString();
  const payment: PaymentRecord = {
    id: generateId('pay'),
    studentId,
    courseId,
    groupId,
    monthLabel: monthLabel || dueDate.slice(0, 7),
    amountDue,
    amountPaid,
    dueDate,
    paidAt: status === 'paid' ? now : undefined,
    status,
    note,
    updatedById: req.user!.id,
    createdAt: now,
    updatedAt: now,
  };
  db.payments.unshift(payment);

  addNotification(db, {
    recipientRole: 'student',
    recipientId: studentId,
    senderId: req.user!.id,
    senderName: req.user!.fullName,
    type: 'payment',
    title: `Oylik to'lov yangilandi (${payment.monthLabel})`,
    message: `Summa: ${amountDue.toLocaleString('uz-UZ')} so'm · To'langan: ${amountPaid.toLocaleString('uz-UZ')} so'm · Muddat: ${dueDate}`,
  });
  logActivity(db, {
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'PAYMENT_CREATE',
    targetType: 'payment',
    targetId: payment.id,
    details: `To'lov yaratildi: ${payment.monthLabel}, ${amountDue} so'm (${status}).`,
  });
  saveDb(db);
  broadcastChange(['payments', 'notifications', 'activity_logs'], [studentId]);
  res.status(201).json({ payment });
});

app.patch('/api/payments/:id', requireAuth, requireRoles('admin', 'super_teacher', 'teacher'), (req: AuthRequest, res) => {
  const db = getDb();
  if (req.user!.role === 'teacher') {
    const teacher = db.teachers.find((t) => t.id === req.user!.id);
    if (!teacher?.permissions.canManagePayments) {
      res.status(403).json({ error: "To'lovlarni o'zgartirish uchun ruxsat berilmagan." });
      return;
    }
  }
  const payment = db.payments.find((p) => p.id === req.params.id);
  if (!payment) {
    res.status(404).json({ error: "To'lov yozuvi topilmadi." });
    return;
  }

  if (req.body?.amountDue !== undefined) {
    payment.amountDue = clampNumber(req.body.amountDue, 0, 100_000_000, payment.amountDue);
  }
  if (req.body?.amountPaid !== undefined) {
    payment.amountPaid = clampNumber(req.body.amountPaid, 0, 100_000_000, payment.amountPaid);
  }
  if (typeof req.body?.dueDate === 'string' && isValidDateStr(req.body.dueDate)) {
    payment.dueDate = req.body.dueDate;
  }
  if (['paid', 'pending', 'overdue', 'partial'].includes(req.body?.status)) {
    payment.status = req.body.status;
    if (payment.status === 'paid' && !payment.paidAt) {
      payment.paidAt = new Date().toISOString();
    }
  }
  if (typeof req.body?.note === 'string') {
    payment.note = cleanStr(req.body.note, 400);
  }
  payment.updatedById = req.user!.id;
  payment.updatedAt = new Date().toISOString();

  addNotification(db, {
    recipientRole: 'student',
    recipientId: payment.studentId,
    senderId: req.user!.id,
    senderName: req.user!.fullName,
    type: 'payment',
    title: `To'lov holati yangilandi (${payment.monthLabel})`,
    message: `To'langan: ${payment.amountPaid.toLocaleString('uz-UZ')} / ${payment.amountDue.toLocaleString('uz-UZ')} so'm.`,
  });
  logActivity(db, {
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'PAYMENT_UPDATE',
    targetType: 'payment',
    targetId: payment.id,
    details: `To'lov yangilandi: ${payment.monthLabel}, holat: ${payment.status}.`,
  });
  saveDb(db);
  broadcastChange(['payments', 'notifications', 'activity_logs'], [payment.studentId]);
  res.json({ payment });
});

app.delete('/api/payments/:id', requireAuth, requireRoles('admin'), (req: AuthRequest, res) => {
  const db = getDb();
  const idx = db.payments.findIndex((p) => p.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: "To'lov topilmadi." });
    return;
  }
  const [removed] = db.payments.splice(idx, 1);
  saveDb(db);
  broadcastChange(['payments', 'activity_logs'], [removed.studentId]);
  res.json({ ok: true });
});

// ==================== NOTIFICATIONS & PARENT CONTACT ====================

app.post('/api/notifications', requireAuth, requireRoles('admin', 'super_teacher', 'teacher'), (req: AuthRequest, res) => {
  const db = getDb();
  const type: NotificationType = [
    'schedule_new',
    'schedule_change',
    'homework',
    'upcoming_lesson',
    'payment',
    'announcement',
    'progress',
    'parent_contact',
    'system',
  ].includes(req.body?.type)
    ? req.body.type
    : 'announcement';

  const title = cleanStr(req.body?.title, 160);
  const message = cleanStr(req.body?.message, 1200);
  if (title.length < 3 || message.length < 5) {
    res.status(400).json({ error: 'Sarlavha va xabar matnini kiriting.' });
    return;
  }

  let recipientRole: UserRole | 'all' = 'all';
  if (['admin', 'super_teacher', 'teacher', 'student', 'all'].includes(req.body?.recipientRole)) {
    recipientRole = req.body.recipientRole;
  }
  const groupId = cleanStr(req.body?.groupId, 60) || undefined;
  const recipientId = cleanStr(req.body?.recipientId, 60) || undefined;

  if (type === 'parent_contact') {
    const studentId = cleanStr(req.body?.studentId, 60);
    const followUpNote = cleanStr(req.body?.followUpNote, 600);
    const student = db.students.find((s) => s.id === studentId);
    if (!student) {
      res.status(404).json({ error: "O'quvchi topilmadi." });
      return;
    }
    const parent = db.parents.find((p) => p.studentId === studentId);
    if (req.user!.role === 'teacher') {
      const teacher = db.teachers.find((t) => t.id === req.user!.id);
      const isAssigned = db.groups.some(
        (g) => g.teacherId === req.user!.id && g.studentIds.includes(studentId),
      );
      if (!isAssigned) {
        res.status(403).json({ error: "Faqat o'zingizga biriktirilgan o'quvchilar uchun qayd yaratishingiz mumkin." });
        return;
      }
      if (!teacher?.permissions.canViewParents) {
        res.status(403).json({ error: "Ota-ona bilan bog'lanish ruxsati admin tomonidan berilmagan." });
        return;
      }
    }

    const now = new Date().toISOString();
    if (parent) {
      parent.lastContactedAt = now;
      parent.updatedAt = now;
    }
    const record = addNotification(db, {
      recipientRole: 'admin',
      senderId: req.user!.id,
      senderName: req.user!.fullName,
      type: 'parent_contact',
      title,
      message,
      meta: {
        studentId,
        parentPhone: parent?.phone,
        contactedAt: now,
        followUpNote,
      },
    });
    logActivity(db, {
      actorId: req.user!.id,
      actorName: req.user!.fullName,
      actorRole: req.user!.role,
      action: 'PARENT_CONTACT_LOG',
      targetType: 'parent',
      targetId: parent?.id || studentId,
      details: `${student.fullName} ota-onasi bilan bog'lanish qaydi saqlandi.`,
    });
    saveDb(db);
    broadcastChange(['notifications', 'parents', 'activity_logs'], [req.user!.id]);
    res.status(201).json({ notification: record });
    return;
  }

  if (req.user!.role === 'teacher') {
    if (!groupId || !db.groups.some((g) => g.id === groupId && g.teacherId === req.user!.id)) {
      res.status(403).json({ error: "Ustoz faqat o'z guruhiga e'lon yuborishi mumkin." });
      return;
    }
    recipientRole = 'student';
  }

  const record = addNotification(db, {
    recipientRole,
    recipientId,
    groupId,
    senderId: req.user!.id,
    senderName: req.user!.fullName,
    type,
    title,
    message,
  });
  logActivity(db, {
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: req.user!.role,
    action: 'NOTIFICATION_SEND',
    targetType: 'notification',
    targetId: record.id,
    details: `Bildirishnoma yuborildi: ${title}`,
  });
  saveDb(db);
  const targetGroup = groupId ? db.groups.find((g) => g.id === groupId) : undefined;
  const targets = recipientId
    ? [recipientId]
    : targetGroup
      ? [targetGroup.teacherId, ...targetGroup.studentIds]
      : undefined;
  broadcastChange(['notifications', 'activity_logs'], targets);
  res.status(201).json({ notification: record });
});

app.post('/api/notifications/:id/read', requireAuth, (req: AuthRequest, res) => {
  const db = getDb();
  const n = db.notifications.find((item) => item.id === req.params.id);
  if (n && !n.isReadBy.includes(req.user!.id)) {
    n.isReadBy.push(req.user!.id);
    saveDb(db);
  }
  res.json({ ok: true });
});

app.post('/api/notifications/read-all', requireAuth, (req: AuthRequest, res) => {
  const db = getDb();
  for (const n of db.notifications) {
    if (!n.isReadBy.includes(req.user!.id)) {
      n.isReadBy.push(req.user!.id);
    }
  }
  saveDb(db);
  res.json({ ok: true });
});

// ==================== GUARANTEED JSON API FALLBACKS ====================

app.all('/api/*', (req, res) => {
  logDiagnostic('warn', 'API_NOT_FOUND', {
    method: req.method,
    path: req.path,
    status: 404,
  });
  res.status(404).json({
    error: `API manzili topilmadi (${req.method} ${req.path}).`,
    code: 'API_NOT_FOUND',
  });
});

// Express JSON error boundary — prevents HTML error pages on /api/*
app.use((err: Error, req: Request, res: Response, next: NextFunction) => {
  if (!req.path.startsWith('/api/')) {
    next(err);
    return;
  }
  if (err instanceof DatabaseStorageError) {
    logDiagnostic('error', 'EXPRESS_DB_ERROR', {
      method: req.method,
      path: req.path,
      status: 503,
      errorCode: err.code,
    });
    res.status(503).json({ error: err.message, code: err.code });
    return;
  }
  if ((err as { type?: string })?.type === 'entity.parse.failed') {
    res.status(400).json({ error: "So'rov ma'lumotlari noto'g'ri JSON formatda.", code: 'INVALID_JSON' });
    return;
  }
  logDiagnostic('error', 'EXPRESS_API_ERROR', {
    method: req.method,
    path: req.path,
    status: 500,
    errorName: err?.name || 'Error',
  });
  res.status(500).json({
    error: 'Server xatoligi yuz berdi. Keyinroq qayta urinib ko‘ring.',
    code: 'INTERNAL_ERROR',
  });
});

// ==================== VITE / STATIC SERVING ====================

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build topilmadi. Avval npm run build buyrug‘ini bajaring.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    logDiagnostic('info', 'SERVER_STARTED', { port: PORT });
  });
}

if (!IS_SERVERLESS) {
  startServer().catch((err) => {
    console.error('Server start failed:', err);
    process.exit(1);
  });
}
