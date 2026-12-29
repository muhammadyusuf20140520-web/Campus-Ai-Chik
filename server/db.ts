import fs from 'node:fs';
import path from 'node:path';
import type { DatabaseSchema, ActivityLogRecord, UserRole } from '../src/shared/types.ts';
import { generateId } from './auth.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'aipark_db.json');

function createEmptyDb(): DatabaseSchema {
  return {
    administrators: [],
    teachers: [],
    students: [],
    parents: [],
    courses: [],
    groups: [],
    schedules: [],
    lessons: [],
    attendance: [],
    lesson_analysis: [],
    homework: [],
    payments: [],
    notifications: [],
    activity_logs: [],
    connection_codes: [],
    connections: [],
  };
}

function migrateDb(raw: Partial<DatabaseSchema>): DatabaseSchema {
  const base = createEmptyDb();
  const db: DatabaseSchema = {
    ...base,
    ...raw,
  };

  // Non-destructive migration for existing records: preserve every record and add required fields
  db.administrators = (db.administrators || []).map((a) => ({
    ...a,
    accessCodeHash: a.accessCodeHash || '',
    status: a.status || 'active',
  }));

  db.teachers = (db.teachers || []).map((t) => ({
    ...t,
    role: t.role === 'super_teacher' ? 'super_teacher' : 'teacher',
    accessCodeHash: t.accessCodeHash || '',
  }));

  db.students = (db.students || []).map((s) => ({
    ...s,
    accessCodeHash: s.accessCodeHash || '',
  }));

  db.connection_codes = Array.isArray(raw.connection_codes)
    ? raw.connection_codes.map((c) => ({
        ...c,
        code: typeof c.code === 'string' ? c.code.trim().toUpperCase() : '',
        note: typeof c.note === 'string' ? c.note : '',
        usageType: c.usageType === 'multi' ? 'multi' : 'single',
        maxUses: Number.isFinite(c.maxUses) && c.maxUses >= 1 ? Math.floor(c.maxUses) : 1,
        usedCount: Number.isFinite(c.usedCount) && c.usedCount >= 0 ? Math.floor(c.usedCount) : 0,
        usedByStudentIds: Array.isArray(c.usedByStudentIds) ? c.usedByStudentIds : [],
        status:
          c.status === 'used' || c.status === 'revoked' ? c.status : 'active',
      }))
    : [];

  db.connections = Array.isArray(raw.connections) ? raw.connections : [];

  return db;
}

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

let dbCache: DatabaseSchema | null = null;

export function getDb(): DatabaseSchema {
  if (dbCache) return dbCache;
  ensureDataDir();
  if (!fs.existsSync(DB_FILE)) {
    dbCache = createEmptyDb();
    saveDb(dbCache);
    return dbCache;
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<DatabaseSchema>;
    dbCache = migrateDb(parsed);
    return dbCache;
  } catch {
    dbCache = createEmptyDb();
    saveDb(dbCache);
    return dbCache;
  }
}

export function saveDb(nextDb: DatabaseSchema): void {
  ensureDataDir();
  dbCache = nextDb;
  const tmpFile = `${DB_FILE}.tmp.${process.pid}.${Date.now()}`;
  fs.writeFileSync(tmpFile, JSON.stringify(nextDb, null, 2), 'utf8');
  fs.renameSync(tmpFile, DB_FILE);
}

export function logActivity(
  db: DatabaseSchema,
  params: {
    actorId: string;
    actorName: string;
    actorRole: UserRole | 'guest';
    action: string;
    targetType: string;
    targetId?: string;
    details: string;
  },
): ActivityLogRecord {
  const entry: ActivityLogRecord = {
    id: generateId('log'),
    actorId: params.actorId,
    actorName: params.actorName,
    actorRole: params.actorRole,
    action: params.action,
    targetType: params.targetType,
    targetId: params.targetId,
    details: params.details.slice(0, 500),
    createdAt: new Date().toISOString(),
  };
  db.activity_logs.unshift(entry);
  if (db.activity_logs.length > 500) {
    db.activity_logs.length = 500;
  }
  return entry;
}

export function generateStudentCode(db: DatabaseSchema): string {
  const year = new Date().getFullYear();
  const nextNumber = db.students.length + 1;
  let candidate = `AIP-${year}-${String(nextNumber).padStart(4, '0')}`;
  let offset = 1;
  while (db.students.some((s) => s.studentCode === candidate)) {
    candidate = `AIP-${year}-${String(nextNumber + offset).padStart(4, '0')}`;
    offset += 1;
  }
  return candidate;
}
