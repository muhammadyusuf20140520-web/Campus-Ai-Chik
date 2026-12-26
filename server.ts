import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { createServer as createViteServer } from 'vite';
import {
  generateId,
  hashPassword,
  signToken,
  verifyEnvPasscode,
  verifyPassword,
  verifyToken,
  verifyTokenVersion,
} from './server/auth.ts';
import { generateStudentCode, getDb, logActivity, saveDb } from './server/db.ts';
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
  AttendanceRecord,
  AttendanceStatus,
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
  UserRole,
} from './src/shared/types.ts';

interface AuthRequest extends Request {
  user?: SessionUser;
}

const PORT = Number(process.env.PORT) || 3000;
const app = express();
app.use(express.json({ limit: '512kb' }));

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
  const { passwordHash: _ignored, ...rest } = t;
  return rest;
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

function getEnvAdminPasscode(): string {
  return process.env.ADMIN_PASSCODE?.trim() || '';
}

function resolveSessionUser(token: string): SessionUser | null {
  const payload = verifyToken(token);
  if (!payload) return null;
  const db = getDb();

  if (payload.role === 'admin') {
    if (payload.sub === 'env_admin') {
      const envCode = getEnvAdminPasscode();
      if (!envCode) return null;
      if (!verifyTokenVersion(payload, `env:${envCode}`)) return null;
      return {
        id: 'env_admin',
        role: 'admin',
        fullName: 'Bosh Administrator',
        username: 'admin',
        status: 'active',
      };
    }
    const admin = db.administrators.find((a) => a.id === payload.sub);
    if (!admin) return null;
    if (!verifyTokenVersion(payload, admin.passwordHash)) return null;
    return {
      id: admin.id,
      role: 'admin',
      fullName: admin.fullName,
      username: admin.username,
      status: 'active',
    };
  }

  if (payload.role === 'teacher') {
    const teacher = db.teachers.find((t) => t.id === payload.sub);
    if (!teacher || teacher.status === 'suspended') return null;
    if (!verifyTokenVersion(payload, `${teacher.passwordHash}:${teacher.status}`)) return null;
    return {
      id: teacher.id,
      role: 'teacher',
      fullName: teacher.fullName,
      username: teacher.username,
      phone: teacher.phone,
      permissions: teacher.permissions,
      status: teacher.status,
    };
  }

  if (payload.role === 'student') {
    const student = db.students.find((s) => s.id === payload.sub);
    if (!student || student.status === 'suspended') return null;
    if (!verifyTokenVersion(payload, `${student.passwordHash}:${student.status}`)) return null;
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
    };
  }

  if (user.role === 'teacher') {
    const teacherRecord = db.teachers.find((t) => t.id === user.id);
    const canViewParents = Boolean(teacherRecord?.permissions.canViewParents);
    const canManageCourses = Boolean(teacherRecord?.permissions.canManageCourses);
    const myGroups = db.groups.filter((g) => g.teacherId === user.id);
    const myGroupIds = new Set(myGroups.map((g) => g.id));
    const myStudentIds = new Set(myGroups.flatMap((g) => g.studentIds));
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
    };
  }

  // Student strictly sees only own records and assigned groups/courses
  const student = db.students.find((s) => s.id === user.id);
  const myGroups = db.groups.filter((g) => g.studentIds.includes(user.id));
  const myGroupIds = new Set(myGroups.map((g) => g.id));
  const myCourseIds = new Set(myGroups.map((g) => g.courseId));
  const myTeacherIds = new Set(myGroups.map((g) => g.teacherId));
  // Publicly strip phone from teachers? Teachers' name & specialty are visible to assigned students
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
  };
}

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

// ==================== AUTH ROUTES ====================

app.get('/api/auth/admin-status', (_req, res) => {
  const db = getDb();
  const configuredByEnv = Boolean(getEnvAdminPasscode());
  const claimed = db.administrators.length > 0;
  res.json({ configuredByEnv, claimed });
});

app.post('/api/auth/admin-setup', (req, res) => {
  const db = getDb();
  if (getEnvAdminPasscode()) {
    res.status(403).json({ error: "Administrator paroli server muhitida allaqachon o'rnatilgan." });
    return;
  }
  if (db.administrators.length > 0) {
    res.status(403).json({ error: "Birinchi administrator allaqachon ro'yxatdan o'tgan." });
    return;
  }

  const fullName = cleanStr(req.body?.fullName, 100);
  const username = cleanStr(req.body?.username, 60).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (fullName.length < 3) {
    res.status(400).json({ error: "Ism va familiyangizni to'liq kiriting." });
    return;
  }
  if (!/^[a-z0-9._-]{3,40}$/.test(username)) {
    res.status(400).json({
      error: "Foydalanuvchi nomi 3–40 ta lotin harflari, raqamlar yoki nuqta/chiziqchadan iborat bo'lishi kerak.",
    });
    return;
  }
  if (password.length < 8) {
    res.status(400).json({ error: "Administrator paroli kamida 8 ta belgidan iborat bo'lishi kerak." });
    return;
  }

  const now = new Date().toISOString();
  const passwordHash = hashPassword(password);
  const admin = {
    id: generateId('adm'),
    username,
    fullName,
    passwordHash,
    createdAt: now,
    lastLoginAt: now,
  };
  db.administrators.push(admin);
  logActivity(db, {
    actorId: admin.id,
    actorName: admin.fullName,
    actorRole: 'admin',
    action: 'ADMIN_INITIAL_SETUP',
    targetType: 'administrator',
    targetId: admin.id,
    details: 'Birinchi bosh administrator hisobi yaratildi.',
  });
  saveDb(db);

  const token = signToken(admin.id, 'admin', passwordHash);
  const user: SessionUser = {
    id: admin.id,
    role: 'admin',
    fullName: admin.fullName,
    username: admin.username,
    status: 'active',
  };
  res.status(201).json({ token, user });
});

app.post('/api/auth/admin-login', (req, res) => {
  const username = cleanStr(req.body?.username, 60).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!password) {
    res.status(400).json({ error: 'Parolni kiriting.' });
    return;
  }

  const envCode = getEnvAdminPasscode();
  if (envCode && verifyEnvPasscode(password, envCode)) {
    const token = signToken('env_admin', 'admin', `env:${envCode}`);
    const user: SessionUser = {
      id: 'env_admin',
      role: 'admin',
      fullName: 'Bosh Administrator',
      username: username || 'admin',
      status: 'active',
    };
    const db = getDb();
    logActivity(db, {
      actorId: 'env_admin',
      actorName: user.fullName,
      actorRole: 'admin',
      action: 'LOGIN',
      targetType: 'administrator',
      details: 'Administrator tizimga kirdi.',
    });
    saveDb(db);
    res.json({ token, user });
    return;
  }

  const db = getDb();
  const admin = db.administrators.find((a) => a.username === username);
  if (!admin || !verifyPassword(password, admin.passwordHash)) {
    res.status(401).json({ error: "Foydalanuvchi nomi yoki parol noto'g'ri." });
    return;
  }

  admin.lastLoginAt = new Date().toISOString();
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

  const token = signToken(admin.id, 'admin', admin.passwordHash);
  const user: SessionUser = {
    id: admin.id,
    role: 'admin',
    fullName: admin.fullName,
    username: admin.username,
    status: 'active',
  };
  res.json({ token, user });
});

app.post('/api/auth/teacher-login', (req, res) => {
  const username = cleanStr(req.body?.username, 60).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!username || !password) {
    res.status(400).json({ error: 'Login va parolni kiriting.' });
    return;
  }

  const db = getDb();
  const teacher = db.teachers.find((t) => t.username === username);
  if (!teacher || !verifyPassword(password, teacher.passwordHash)) {
    res.status(401).json({ error: "Ustoz logini yoki paroli noto'g'ri." });
    return;
  }
  if (teacher.status === 'suspended') {
    res.status(403).json({
      error: "Sizning hisobingiz vaqtincha to'xtatilgan. Administratorga murojaat qiling.",
    });
    return;
  }

  teacher.lastLoginAt = new Date().toISOString();
  logActivity(db, {
    actorId: teacher.id,
    actorName: teacher.fullName,
    actorRole: 'teacher',
    action: 'LOGIN',
    targetType: 'teacher',
    targetId: teacher.id,
    details: 'Ustoz tizimga kirdi.',
  });
  saveDb(db);

  const token = signToken(teacher.id, 'teacher', `${teacher.passwordHash}:${teacher.status}`);
  const user: SessionUser = {
    id: teacher.id,
    role: 'teacher',
    fullName: teacher.fullName,
    username: teacher.username,
    phone: teacher.phone,
    permissions: teacher.permissions,
    status: teacher.status,
  };
  res.json({ token, user });
});

app.post('/api/auth/student-register', (req, res) => {
  const firstName = cleanStr(req.body?.firstName, 60);
  const lastName = cleanStr(req.body?.lastName, 60);
  const birthYear = Number(req.body?.birthYear);
  const birthMonth = Number(req.body?.birthMonth);
  const birthDay = Number(req.body?.birthDay);
  const rawPhone = cleanStr(req.body?.phone, 30);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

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
  if (password.length < 6) {
    res.status(400).json({ error: "Parol kamida 6 ta belgidan iborat bo'lishi kerak." });
    return;
  }

  const db = getDb();
  const phone = normalizeUzPhone(rawPhone);
  if (db.students.some((s) => s.phone === phone)) {
    res.status(409).json({
      error: "Bu telefon raqami bilan o'quvchi allaqachon ro'yxatdan o'tgan. Kirish bo'limidan foydalaning.",
    });
    return;
  }

  const now = new Date().toISOString();
  const passwordHash = hashPassword(password);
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
    passwordHash,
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
    senderName: 'AI PARK',
    type: 'system',
    title: 'AI PARK platformasiga xush kelibsiz!',
    message: `Sizning shaxsiy ID raqamingiz: ${student.studentCode}. Administrator sizni guruhga biriktirishi bilan dars jadvali va kurslaringiz shu yerda ko'rinadi.`,
  });
  addNotification(db, {
    recipientRole: 'admin',
    senderId: student.id,
    senderName: student.fullName,
    type: 'system',
    title: `Yangi o'quvchi ro'yxatdan o'tdi`,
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

  const token = signToken(student.id, 'student', `${student.passwordHash}:${student.status}`);
  const user: SessionUser = {
    id: student.id,
    role: 'student',
    fullName: student.fullName,
    phone: student.phone,
    studentCode: student.studentCode,
    status: student.status,
  };
  res.status(201).json({ token, user });
});

app.post('/api/auth/student-login', (req, res) => {
  const rawPhone = cleanStr(req.body?.phone, 30);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!isValidUzPhone(rawPhone) || !password) {
    res.status(400).json({ error: 'Telefon raqami va parolni kiriting.' });
    return;
  }

  const db = getDb();
  const phone = normalizeUzPhone(rawPhone);
  const student = db.students.find((s) => s.phone === phone);
  if (!student || !verifyPassword(password, student.passwordHash)) {
    res.status(401).json({ error: "Telefon raqami yoki parol noto'g'ri." });
    return;
  }
  if (student.status === 'suspended') {
    res.status(403).json({
      error: "Hisobingiz vaqtincha to'xtatilgan. Ma'muriyatga murojaat qiling.",
    });
    return;
  }

  student.lastLoginAt = new Date().toISOString();
  saveDb(db);

  const token = signToken(student.id, 'student', `${student.passwordHash}:${student.status}`);
  const user: SessionUser = {
    id: student.id,
    role: 'student',
    fullName: student.fullName,
    phone: student.phone,
    studentCode: student.studentCode,
    status: student.status,
  };
  res.json({ token, user });
});

app.get('/api/auth/me', requireAuth, (req: AuthRequest, res) => {
  res.json({ user: req.user });
});

// ==================== REAL-TIME STREAM & SNAPSHOT ====================

app.get('/api/events', requireAuth, (req: AuthRequest, res) => {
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

// ==================== TEACHERS (ADMIN ONLY) ====================

app.post('/api/teachers', requireAuth, requireRoles('admin'), (req: AuthRequest, res) => {
  const fullName = cleanStr(req.body?.fullName, 100);
  const username = cleanStr(req.body?.username, 50).toLowerCase();
  const phone = cleanStr(req.body?.phone, 30);
  const specialty = cleanStr(req.body?.specialty, 120);
  const bio = cleanStr(req.body?.bio, 500);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const permissions: TeacherPermissions = {
    canViewParents: Boolean(req.body?.permissions?.canViewParents),
    canManageCourses: Boolean(req.body?.permissions?.canManageCourses),
    canManageSchedules: req.body?.permissions?.canManageSchedules !== false,
    canManagePayments: Boolean(req.body?.permissions?.canManagePayments),
  };

  if (fullName.length < 3) {
    res.status(400).json({ error: "Ustoz ism va familiyasini kiriting." });
    return;
  }
  if (!/^[a-z0-9._-]{3,40}$/.test(username)) {
    res.status(400).json({ error: "Ustoz logini 3–40 ta lotin harfi yoki raqamlardan iborat bo'lishi kerak." });
    return;
  }
  if (password.length < 6) {
    res.status(400).json({ error: "Ustoz paroli kamida 6 ta belgidan iborat bo'lishi kerak." });
    return;
  }
  if (phone && !isValidUzPhone(phone)) {
    res.status(400).json({ error: "Telefon raqami noto'g'ri formatda." });
    return;
  }

  const db = getDb();
  if (db.teachers.some((t) => t.username === username)) {
    res.status(409).json({ error: "Bu login bilan ustoz allaqachon mavjud." });
    return;
  }

  const now = new Date().toISOString();
  const teacher: TeacherRecord = {
    id: generateId('tch'),
    username,
    fullName,
    phone: phone ? normalizeUzPhone(phone) : '',
    specialty: specialty || "IT va Sun'iy intellekt",
    bio,
    passwordHash: hashPassword(password),
    status: 'active',
    permissions,
    createdAt: now,
    updatedAt: now,
  };
  db.teachers.push(teacher);
  logActivity(db, {
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: 'admin',
    action: 'TEACHER_CREATE',
    targetType: 'teacher',
    targetId: teacher.id,
    details: `Yangi ustoz yaratildi: ${teacher.fullName} (@${teacher.username})`,
  });
  saveDb(db);
  broadcastChange(['teachers', 'activity_logs'], [teacher.id]);
  res.status(201).json({ teacher: getTeacherPublic(teacher) });
});

app.patch('/api/teachers/:id', requireAuth, requireRoles('admin'), (req: AuthRequest, res) => {
  const db = getDb();
  const teacher = db.teachers.find((t) => t.id === req.params.id);
  if (!teacher) {
    res.status(404).json({ error: 'Ustoz topilmadi.' });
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
  if (req.body?.permissions && typeof req.body.permissions === 'object') {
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
    actorRole: 'admin',
    action: 'TEACHER_UPDATE',
    targetType: 'teacher',
    targetId: teacher.id,
    details: `${teacher.fullName} ma'lumotlari va ruxsatlari yangilandi.`,
  });
  saveDb(db);
  broadcastChange(['teachers', 'parents', 'activity_logs'], [teacher.id]);
  res.json({ teacher: getTeacherPublic(teacher) });
});

app.post('/api/teachers/:id/reset-password', requireAuth, requireRoles('admin'), (req: AuthRequest, res) => {
  const newPassword = typeof req.body?.password === 'string' ? req.body.password : '';
  if (newPassword.length < 6) {
    res.status(400).json({ error: "Yangi parol kamida 6 ta belgidan iborat bo'lishi kerak." });
    return;
  }
  const db = getDb();
  const teacher = db.teachers.find((t) => t.id === req.params.id);
  if (!teacher) {
    res.status(404).json({ error: 'Ustoz topilmadi.' });
    return;
  }
  teacher.passwordHash = hashPassword(newPassword);
  teacher.updatedAt = new Date().toISOString();
  logActivity(db, {
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: 'admin',
    action: 'TEACHER_PASSWORD_RESET',
    targetType: 'teacher',
    targetId: teacher.id,
    details: `${teacher.fullName} paroli administrator tomonidan yangilandi.`,
  });
  saveDb(db);
  broadcastChange(['teachers', 'activity_logs'], [teacher.id]);
  res.json({ ok: true });
});

app.patch('/api/teachers/:id/status', requireAuth, requireRoles('admin'), (req: AuthRequest, res) => {
  const status = req.body?.status === 'suspended' ? 'suspended' : 'active';
  const db = getDb();
  const teacher = db.teachers.find((t) => t.id === req.params.id);
  if (!teacher) {
    res.status(404).json({ error: 'Ustoz topilmadi.' });
    return;
  }
  teacher.status = status;
  teacher.updatedAt = new Date().toISOString();
  logActivity(db, {
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: 'admin',
    action: status === 'suspended' ? 'TEACHER_SUSPEND' : 'TEACHER_REACTIVATE',
    targetType: 'teacher',
    targetId: teacher.id,
    details: `${teacher.fullName} hisobi holati: ${status === 'suspended' ? "to'xtatildi" : 'faollashtirildi'}.`,
  });
  saveDb(db);
  broadcastChange(['teachers', 'activity_logs'], [teacher.id]);
  res.json({ teacher: getTeacherPublic(teacher) });
});

app.delete('/api/teachers/:id', requireAuth, requireRoles('admin'), (req: AuthRequest, res) => {
  const db = getDb();
  const idx = db.teachers.findIndex((t) => t.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Ustoz topilmadi.' });
    return;
  }
  const [removed] = db.teachers.splice(idx, 1);
  logActivity(db, {
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: 'admin',
    action: 'TEACHER_DELETE',
    targetType: 'teacher',
    targetId: removed.id,
    details: `Ustoz o'chirildi: ${removed.fullName}`,
  });
  saveDb(db);
  broadcastChange(['teachers', 'activity_logs'], []);
  res.json({ ok: true });
});

// ==================== STUDENTS (ADMIN MANAGES) ====================

app.post('/api/students', requireAuth, requireRoles('admin'), (req: AuthRequest, res) => {
  const firstName = cleanStr(req.body?.firstName, 60);
  const lastName = cleanStr(req.body?.lastName, 60);
  const birthYear = Number(req.body?.birthYear);
  const birthMonth = Number(req.body?.birthMonth);
  const birthDay = Number(req.body?.birthDay);
  const rawPhone = cleanStr(req.body?.phone, 30);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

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
  if (password.length < 6) {
    res.status(400).json({ error: "Parol kamida 6 ta belgidan iborat bo'lishi kerak." });
    return;
  }

  const db = getDb();
  const phone = normalizeUzPhone(rawPhone);
  if (db.students.some((s) => s.phone === phone)) {
    res.status(409).json({ error: "Bu telefon raqami bilan o'quvchi allaqachon mavjud." });
    return;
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
    passwordHash: hashPassword(password),
    status: 'active' as const,
    groupIds: [] as string[],
    createdAt: now,
    updatedAt: now,
  };
  db.students.push(student);
  logActivity(db, {
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: 'admin',
    action: 'STUDENT_CREATE',
    targetType: 'student',
    targetId: student.id,
    details: `Yangi o'quvchi qo'shildi: ${student.fullName} (${student.studentCode})`,
  });
  saveDb(db);
  broadcastChange(['students', 'activity_logs'], []);
  res.status(201).json({ student: getStudentPublic(student) });
});

app.patch('/api/students/:id/status', requireAuth, requireRoles('admin'), (req: AuthRequest, res) => {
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
    actorRole: 'admin',
    action: status === 'suspended' ? 'STUDENT_SUSPEND' : 'STUDENT_REACTIVATE',
    targetType: 'student',
    targetId: student.id,
    details: `${student.fullName} hisobi holati: ${status === 'suspended' ? "to'xtatildi" : 'faollashtirildi'}.`,
  });
  saveDb(db);
  broadcastChange(['students', 'activity_logs'], [student.id]);
  res.json({ student: getStudentPublic(student) });
});

app.post('/api/students/:id/reset-password', requireAuth, requireRoles('admin'), (req: AuthRequest, res) => {
  const newPassword = typeof req.body?.password === 'string' ? req.body.password : '';
  if (newPassword.length < 6) {
    res.status(400).json({ error: "Yangi parol kamida 6 ta belgidan iborat bo'lishi kerak." });
    return;
  }
  const db = getDb();
  const student = db.students.find((s) => s.id === req.params.id);
  if (!student) {
    res.status(404).json({ error: "O'quvchi topilmadi." });
    return;
  }
  student.passwordHash = hashPassword(newPassword);
  student.updatedAt = new Date().toISOString();
  logActivity(db, {
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    actorRole: 'admin',
    action: 'STUDENT_PASSWORD_RESET',
    targetType: 'student',
    targetId: student.id,
    details: `${student.fullName} paroli administrator tomonidan yangilandi.`,
  });
  saveDb(db);
  res.json({ ok: true });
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
  broadcastChange(['students', 'groups', 'parents', 'activity_logs'], []);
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

app.post('/api/courses', requireAuth, requireRoles('admin', 'teacher'), (req: AuthRequest, res) => {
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

app.patch('/api/courses/:id', requireAuth, requireRoles('admin', 'teacher'), (req: AuthRequest, res) => {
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
  if (req.user!.role === 'admin' && typeof req.body?.teacherId === 'string') {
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

app.post('/api/groups', requireAuth, requireRoles('admin'), (req: AuthRequest, res) => {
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

app.patch('/api/groups/:id', requireAuth, requireRoles('admin', 'teacher'), (req: AuthRequest, res) => {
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

  if (req.user!.role === 'admin') {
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
  saveDb(db);
  broadcastChange(['groups', 'students', 'activity_logs']);
  res.json({ ok: true });
});

// ==================== SCHEDULES ====================

app.post('/api/schedules', requireAuth, requireRoles('admin', 'teacher'), (req: AuthRequest, res) => {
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

app.patch('/api/schedules/:id', requireAuth, requireRoles('admin', 'teacher'), (req: AuthRequest, res) => {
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

app.delete('/api/schedules/:id', requireAuth, requireRoles('admin', 'teacher'), (req: AuthRequest, res) => {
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

app.post('/api/lessons', requireAuth, requireRoles('admin', 'teacher'), (req: AuthRequest, res) => {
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

app.patch('/api/lessons/:id', requireAuth, requireRoles('admin', 'teacher'), (req: AuthRequest, res) => {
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

app.delete('/api/lessons/:id', requireAuth, requireRoles('admin', 'teacher'), (req: AuthRequest, res) => {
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

app.post('/api/attendance/bulk', requireAuth, requireRoles('admin', 'teacher'), (req: AuthRequest, res) => {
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

app.post('/api/analysis', requireAuth, requireRoles('admin', 'teacher'), (req: AuthRequest, res) => {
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

app.delete('/api/analysis/:id', requireAuth, requireRoles('admin', 'teacher'), (req: AuthRequest, res) => {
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

app.post('/api/payments', requireAuth, requireRoles('admin', 'teacher'), (req: AuthRequest, res) => {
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

app.patch('/api/payments/:id', requireAuth, requireRoles('admin', 'teacher'), (req: AuthRequest, res) => {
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

app.post('/api/notifications', requireAuth, requireRoles('admin', 'teacher'), (req: AuthRequest, res) => {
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
  if (['admin', 'teacher', 'student', 'all'].includes(req.body?.recipientRole)) {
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
    console.log(`AI PARK server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server start failed:', err);
  process.exit(1);
});
