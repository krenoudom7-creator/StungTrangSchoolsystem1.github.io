import 'dotenv/config';
import express from 'express';
import http from 'http';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getFirestore,
  collection,
  doc,
  getDocs,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
} from 'firebase/firestore';
import {
  GoogleGenAI,
  Type,
  ThinkingLevel,
  Modality,
  type FunctionDeclaration,
  type LiveServerMessage,
} from '@google/genai';
import { WebSocketServer, WebSocket } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const firebaseConfig = JSON.parse(
  fs.readFileSync(path.join(__dirname, 'firebase-applet-config.json'), 'utf8')
);
const firebaseApp = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
const db = getFirestore(firebaseApp, firebaseConfig.firestoreDatabaseId);

// Isolated Firestore collections for Samdech Techo Hun Sen Stung Trang Primary & High School
const COLLECTIONS = {
  USERS: 'stungtrang_pshs_users',
  STUDENTS: 'stungtrang_pshs_students',
  TEACHERS: 'stungtrang_pshs_teachers',
  CLASSES: 'stungtrang_pshs_classes',
  ATTENDANCE: 'stungtrang_pshs_attendanceRecords',
  VERIFICATIONS: 'stungtrang_pshs_verifications',
} as const;

const QR_VERIFY_SECRET = (process.env.QR_VERIFY_SECRET || '').trim() || crypto.randomBytes(32).toString('hex');

function signVerificationRecord(rec: {
  verifyCode: string;
  docType: string;
  subjectCode: string;
  issuedDate: string;
}): string {
  const payload = `${rec.verifyCode}|${rec.docType}|${rec.subjectCode}|${rec.issuedDate}`;
  return crypto.createHmac('sha256', QR_VERIFY_SECRET).update(payload).digest('hex').slice(0, 16).toUpperCase();
}

function toSafeVerificationDocId(verifyCode: string): string {
  const cleaned = String(verifyCode || '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 110);
  return cleaned ? `vrf-${cleaned}`.slice(0, 120) : `vrf-${Date.now()}`;
}

function sanitizePublicVerificationRecord(rec: Record<string, any>) {
  const sanitized: {
    id: string;
    verifyCode: string;
    docType: string;
    subjectId: string;
    subjectCode: string;
    subjectName: string;
    latinName: string;
    gender: string;
    classOrRole: string;
    academicYear: string;
    title: string;
    refNumber: string;
    extraInfo: string;
    issuedDate: string;
    issuedBy: string;
    signature: string;
    status: 'valid' | 'revoked';
    createdAt: string;
    revokedAt?: string;
  } = {
    id: String(rec.id || ''),
    verifyCode: String(rec.verifyCode || ''),
    docType: String(rec.docType || 'study_certificate'),
    subjectId: String(rec.subjectId || ''),
    subjectCode: String(rec.subjectCode || ''),
    subjectName: String(rec.subjectName || ''),
    latinName: rec.latinName ? String(rec.latinName) : '',
    gender: rec.gender ? String(rec.gender) : '',
    classOrRole: rec.classOrRole ? String(rec.classOrRole) : '',
    academicYear: rec.academicYear ? String(rec.academicYear) : '',
    title: String(rec.title || ''),
    refNumber: rec.refNumber ? String(rec.refNumber) : '',
    extraInfo: rec.extraInfo ? String(rec.extraInfo) : '',
    issuedDate: String(rec.issuedDate || ''),
    issuedBy: rec.issuedBy ? String(rec.issuedBy) : '',
    signature: rec.signature ? String(rec.signature) : '',
    status: rec.status === 'revoked' ? 'revoked' : 'valid',
    createdAt: String(rec.createdAt || ''),
  };
  if (rec.revokedAt) {
    sanitized.revokedAt = String(rec.revokedAt);
  }
  return sanitized;
}

const DEFAULT_ROOT_ADMIN = {
  id: 'usr-admin',
  username: 'admin',
  name: 'រដ្ឋបាល វិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់',
  role: 'admin',
  email: 'admin@stungtranghs.edu.kh',
  phone: '',
  status: 'active',
  avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150',
  createdAt: '2025-10-01',
};

// -------------------------------------------------------------
// Server-Side Security: Scrypt Passcode Hashing + HMAC Bearer Sessions
// -------------------------------------------------------------
const AUTH_SESSION_SECRET =
  (process.env.AUTH_SESSION_SECRET || '').trim() || crypto.randomBytes(32).toString('hex');
const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

function hashSecret(secret: string, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(secret, salt, 32).toString('hex');
  return { salt, hash };
}

function verifySecret(secret: string, salt: string, expectedHash: string): boolean {
  try {
    const derived = crypto.scryptSync(secret, salt, 32);
    const expectedBuf = Buffer.from(expectedHash, 'hex');
    if (derived.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(derived, expectedBuf);
  } catch {
    return false;
  }
}

let serverPasscodeRecord = hashSecret((process.env.SYSTEM_PASSCODE || '').trim() || 'Udom26');
let passcodeVersion = 1;
const revokedTokens = new Set<string>();

interface ServerAuthSession {
  sub: string;
  username: string;
  name: string;
  role: 'admin' | 'director' | 'teacher' | 'student' | 'parent';
  associatedId?: string;
  assignedClassIds?: string[];
  assignedSubjectIds?: string[];
  pv: number;
  exp: number;
}

function stripUserSecret(user: Record<string, any>) {
  if (!user || typeof user !== 'object') return user;
  const { password: _omitted, ...safeUser } = user;
  return safeUser;
}

function sanitizeIdList(input: unknown, maxLen = 50): string[] | undefined {
  if (!Array.isArray(input)) return undefined;
  const cleaned = input
    .map((item) => String(item || '').trim().slice(0, 64))
    .filter(Boolean)
    .slice(0, maxLen);
  return Array.from(new Set(cleaned));
}

function signSessionToken(payload: Omit<ServerAuthSession, 'exp'>): { token: string; expiresAt: number } {
  const expiresAt = Date.now() + SESSION_TTL_MS;
  const fullPayload: ServerAuthSession = {
    ...payload,
    exp: expiresAt,
  };
  const encodedPayload = Buffer.from(JSON.stringify(fullPayload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', AUTH_SESSION_SECRET)
    .update(encodedPayload)
    .digest('base64url');
  return { token: `${encodedPayload}.${sig}`, expiresAt };
}

function verifySessionToken(token: string): ServerAuthSession | null {
  try {
    if (!token || revokedTokens.has(token)) return null;
    const dotIdx = token.indexOf('.');
    if (dotIdx <= 0) return null;
    const encodedPayload = token.slice(0, dotIdx);
    const providedSig = token.slice(dotIdx + 1);
    const expectedSig = crypto
      .createHmac('sha256', AUTH_SESSION_SECRET)
      .update(encodedPayload)
      .digest('base64url');
    const a = Buffer.from(providedSig, 'utf8');
    const b = Buffer.from(expectedSig, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

    const decoded = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8')) as ServerAuthSession;
    if (!decoded || !decoded.sub || !decoded.role || typeof decoded.exp !== 'number') return null;
    if (Date.now() > decoded.exp) return null;
    if (
      (decoded.role === 'admin' || decoded.role === 'director' || decoded.role === 'teacher') &&
      decoded.pv !== passcodeVersion
    ) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

function extractBearerToken(req: express.Request): string {
  const header = String(req.headers.authorization || '');
  if (header.toLowerCase().startsWith('bearer ')) {
    return header.slice(7).trim();
  }
  return '';
}

function getRequestAuthSession(req: express.Request): ServerAuthSession | null {
  const token = extractBearerToken(req);
  return token ? verifySessionToken(token) : null;
}

function requireAuth(allowedRoles?: Array<ServerAuthSession['role']>) {
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const session = getRequestAuthSession(req);
    if (!session) {
      return res.status(401).json({
        success: false,
        ok: false,
        error: 'តម្រូវឱ្យផ្ទៀងផ្ទាត់សម័យប្រើប្រាស់ Server ជាមុនសិន (សូមចូលគណនីឡើងវិញ)',
      });
    }
    if (allowedRoles && !allowedRoles.includes(session.role)) {
      return res.status(403).json({
        success: false,
        ok: false,
        error: 'គណនីរបស់លោកអ្នកមិនមានសិទ្ធិអនុវត្តមុខងារនេះទេ (Forbidden)',
      });
    }
    (req as any).authSession = session;
    next();
  };
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '25mb' }));
  app.use(express.urlencoded({ extended: true }));

  // CORS Middleware for Mobile and Desktop cross-origin requests
  app.use((req, res, next) => {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization');
    if (req.method === 'OPTIONS') {
      return res.sendStatus(200);
    }
    next();
  });

  // -------------------------------------------------------------
  // 3-Tier System Status & Health Check API
  // -------------------------------------------------------------
  app.get('/api/system/status', async (req, res) => {
    let dbStatus = 'connected';
    let dbError = null;
    try {
      await getDoc(doc(db, 'test', 'connection'));
    } catch (e: any) {
      if (e?.message && e.message.includes('the client is offline')) {
        dbStatus = 'offline';
        dbError = e.message;
      }
    }

    res.json({
      architecture: '3-Tier Full-Stack (Frontend + Backend API + Central Database)',
      frontend: {
        name: 'React SPA + Tailwind CSS + Mobile/Desktop Responsive',
        status: 'online',
      },
      backend: {
        name: 'Node.js Express REST API Server',
        port: PORT,
        status: 'online',
      },
      centralDatabase: {
        name: 'Google Firebase Firestore Cloud Database (Isolated Stung Trang PSHS Namespace)',
        databaseId: 'stungtrang-pshs-isolated-collections',
        status: dbStatus,
        error: dbError,
      },
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/health', (req, res) => {
    res.json({
      status: 'online',
      school: 'បឋមសិក្សា និង វិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់',
      system: 'Samdech Techo Hun Sen Stung Trang Primary & High School Management System',
      version: '5.0.0',
      database: 'Firebase Firestore Cloud Database Connected (Stung Trang PSHS Isolated)',
      timestamp: new Date().toISOString(),
      platform: 'Full-Stack Express + React + Firebase Cloud DB',
    });
  });

  // -------------------------------------------------------------
  // Server-Side Authentication & Passcode Verification Endpoints
  // -------------------------------------------------------------
  app.get('/api/auth/status', (req, res) => {
    const session = getRequestAuthSession(req);
    res.json({
      success: true,
      configured: true,
      envLocked: Boolean((process.env.SYSTEM_PASSCODE || '').trim()),
      authenticated: Boolean(session),
      user: session
        ? {
            id: session.sub,
            username: session.username,
            name: session.name,
            role: session.role,
            associatedId: session.associatedId,
            assignedClassIds: session.assignedClassIds,
            assignedSubjectIds: session.assignedSubjectIds,
          }
        : null,
    });
  });

  app.post('/api/auth/login', async (req, res) => {
    try {
      const { passcode, username } = req.body || {};
      const cleanPasscode = typeof passcode === 'string' ? passcode.trim() : '';
      const cleanUsername = typeof username === 'string' ? username.trim().toLowerCase() : '';

      if (!cleanPasscode || !verifySecret(cleanPasscode, serverPasscodeRecord.salt, serverPasscodeRecord.hash)) {
        return res.status(401).json({
          success: false,
          error: 'លេខកូដសម្ងាត់រួមមិនត្រឹមត្រូវទេ!',
        });
      }

      // Resolve user profile from sharedServerState or Firestore
      let usersList: any[] = Array.isArray(sharedServerState?.users) ? [...sharedServerState.users] : [];
      if (usersList.length === 0) {
        try {
          const snap = await getDocs(collection(db, COLLECTIONS.USERS));
          snap.forEach((d) => usersList.push(d.data()));
        } catch {
          // continue with fallback admin
        }
      }
      if (!usersList.some((u) => u?.username === 'admin')) {
        usersList.unshift({ ...DEFAULT_ROOT_ADMIN });
      }

      let matchedUser: any = null;
      if (!cleanUsername || cleanUsername === 'admin') {
        matchedUser = usersList.find((u) => u?.username === 'admin') || DEFAULT_ROOT_ADMIN;
      } else {
        matchedUser = usersList.find((u) => String(u?.username || '').trim().toLowerCase() === cleanUsername);
      }

      if (!matchedUser) {
        return res.status(401).json({
          success: false,
          error: 'រកមិនឃើញឈ្មោះគណនីនេះក្នុងប្រព័ន្ធទេ!',
        });
      }

      if (matchedUser.status === 'inactive') {
        return res.status(403).json({
          success: false,
          error: 'គណនីនេះត្រូវបានផ្អាកដំណើរការជាបណ្ដោះអាសន្ន!',
        });
      }

      const safeUser = stripUserSecret(matchedUser);
      const { token, expiresAt } = signSessionToken({
        sub: String(safeUser.id || 'usr-admin'),
        username: String(safeUser.username || 'admin'),
        name: String(safeUser.name || DEFAULT_ROOT_ADMIN.name),
        role: (safeUser.role || 'admin') as ServerAuthSession['role'],
        associatedId: safeUser.associatedId ? String(safeUser.associatedId) : undefined,
        assignedClassIds: sanitizeIdList(safeUser.assignedClassIds),
        assignedSubjectIds: sanitizeIdList(safeUser.assignedSubjectIds),
        pv: passcodeVersion,
      });

      res.json({
        success: true,
        token,
        expiresAt,
        user: safeUser,
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message || 'Authentication error' });
    }
  });

  app.post('/api/auth/portal-login', async (req, res) => {
    try {
      const { studentCode, credential, role } = req.body || {};
      const codeNorm = String(studentCode || '').trim().toLowerCase();
      const credNorm = String(credential || '').trim();
      const portalRole: 'student' | 'parent' = role === 'student' ? 'student' : 'parent';

      if (!codeNorm || !credNorm) {
        return res.status(400).json({
          success: false,
          error: 'សូមបញ្ចូលអត្តលេខសិស្ស និងលេខទូរស័ព្ទ ឬថ្ងៃកំណើត!',
        });
      }

      let studentsList: any[] = Array.isArray(sharedServerState?.students) ? sharedServerState.students : [];
      if (studentsList.length === 0) {
        try {
          const snap = await getDocs(collection(db, COLLECTIONS.STUDENTS));
          studentsList = snap.docs.map((d) => d.data());
        } catch {
          // ignore
        }
      }

      const student = studentsList.find(
        (s) =>
          String(s?.studentId || '').trim().toLowerCase() === codeNorm ||
          String(s?.id || '').trim().toLowerCase() === codeNorm
      );

      if (!student) {
        return res.status(401).json({
          success: false,
          error: 'រកមិនឃើញអត្តលេខសិស្សនេះក្នុងបញ្ជីសាលាទេ!',
        });
      }

      const digitsOnly = (val?: string) => String(val || '').replace(/[^0-9]/g, '');
      const credDigits = digitsOnly(credNorm);
      const parentDigits = digitsOnly(student.parentPhone);
      const studentDigits = digitsOnly(student.phone);

      const matchesPhone =
        credDigits.length >= 6 &&
        ((parentDigits.length >= 6 && credDigits === parentDigits) ||
          (studentDigits.length >= 6 && credDigits === studentDigits));
      const matchesDob = Boolean(student.dob && credNorm === String(student.dob).trim());

      if (!matchesPhone && !matchesDob) {
        return res.status(401).json({
          success: false,
          error: 'លេខទូរស័ព្ទអាណាព្យាបាល ឬថ្ងៃខែឆ្នាំកំណើតមិនត្រឹមត្រូវទេ!',
        });
      }

      const portalUser = {
        id: `portal-${student.id}`,
        username: student.studentId,
        name:
          portalRole === 'parent'
            ? `${student.parentName || 'អាណាព្យាបាល'} (${student.khmerName})`
            : student.khmerName,
        role: portalRole,
        email: '',
        phone: student.parentPhone || student.phone || '',
        avatar: student.photo,
        status: 'active',
        associatedId: student.id,
        createdAt: new Date().toISOString().split('T')[0],
      };

      const { token, expiresAt } = signSessionToken({
        sub: portalUser.id,
        username: portalUser.username,
        name: portalUser.name,
        role: portalRole,
        associatedId: student.id,
        pv: passcodeVersion,
      });

      res.json({
        success: true,
        token,
        expiresAt,
        user: portalUser,
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message || 'Portal authentication error' });
    }
  });

  app.get('/api/auth/me', requireAuth(), (req, res) => {
    const session = (req as any).authSession as ServerAuthSession;
    res.json({
      success: true,
      user: {
        id: session.sub,
        username: session.username,
        name: session.name,
        role: session.role,
        associatedId: session.associatedId,
        assignedClassIds: session.assignedClassIds,
        assignedSubjectIds: session.assignedSubjectIds,
      },
    });
  });

  app.put('/api/auth/passcode', requireAuth(['admin', 'director']), (req, res) => {
    const session = (req as any).authSession as ServerAuthSession;
    const newPasscode = typeof req.body?.newPasscode === 'string' ? req.body.newPasscode.trim() : '';
    if (newPasscode.length < 4 || newPasscode.length > 64) {
      return res.status(400).json({
        success: false,
        error: 'លេខកូដសម្ងាត់ត្រូវមានចាប់ពី ៤ ដល់ ៦៤ តួអក្សរ',
      });
    }

    serverPasscodeRecord = hashSecret(newPasscode);
    passcodeVersion += 1;

    const { token, expiresAt } = signSessionToken({
      sub: session.sub,
      username: session.username,
      name: session.name,
      role: session.role,
      associatedId: session.associatedId,
      assignedClassIds: session.assignedClassIds,
      assignedSubjectIds: session.assignedSubjectIds,
      pv: passcodeVersion,
    });

    res.json({
      success: true,
      token,
      expiresAt,
      message: 'លេខកូដសម្ងាត់រួមត្រូវបានធ្វើបច្ចុប្បន្នភាពដោយសុវត្ថិភាពលើ Server (Scrypt Hash)',
    });
  });

  app.post('/api/auth/logout', (req, res) => {
    const token = extractBearerToken(req);
    if (token) {
      revokedTokens.add(token);
      if (revokedTokens.size > 5000) {
        revokedTokens.clear();
      }
    }
    res.json({ success: true });
  });

  // -------------------------------------------------------------
  // Central Database User Management API Endpoints (RBAC Protected)
  // -------------------------------------------------------------

  // 1. GET /api/users - Fetch all users from Central Database (secret-scrubbed)
  app.get('/api/users', requireAuth(['admin', 'director', 'teacher']), async (req, res) => {
    try {
      const snapshot = await getDocs(collection(db, COLLECTIONS.USERS));
      const users: any[] = [];
      snapshot.forEach((docSnap) => {
        users.push(stripUserSecret(docSnap.data()));
      });

      if (!users.some((u) => u.username === 'admin')) {
        users.unshift({ ...DEFAULT_ROOT_ADMIN });
        setDoc(doc(db, COLLECTIONS.USERS, DEFAULT_ROOT_ADMIN.id), DEFAULT_ROOT_ADMIN).catch(() => {});
      }

      res.json({
        success: true,
        count: users.length,
        users,
      });
    } catch (err: any) {
      console.warn('Backend /api/users read fallback:', err.message);
      res.json({
        success: true,
        count: 1,
        users: [{ ...DEFAULT_ROOT_ADMIN }],
        note: 'Fallback to default admin',
      });
    }
  });

  // 2. POST /api/users - Create new user in Central Database
  app.post('/api/users', requireAuth(['admin', 'director']), async (req, res) => {
    try {
      const { username, name, role, email, phone, avatar, status, assignedClassIds, assignedSubjectIds } =
        req.body || {};
      if (!username || !name) {
        return res.status(400).json({
          success: false,
          error: 'Username and name are required',
        });
      }

      const userId = `usr-${Date.now()}`;
      const cleanClasses = sanitizeIdList(assignedClassIds);
      const cleanSubjects = sanitizeIdList(assignedSubjectIds);
      const newUser: Record<string, any> = {
        id: userId,
        username: String(username).trim(),
        name: String(name).trim(),
        role: role || 'teacher',
        email: email ? String(email).trim() : `${String(username).trim()}@stungtranghs.edu.kh`,
        phone: phone ? String(phone).trim() : '',
        avatar: avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150',
        status: status === 'inactive' ? 'inactive' : 'active',
        createdAt: new Date().toISOString().split('T')[0],
      };
      if (cleanClasses) newUser.assignedClassIds = cleanClasses;
      if (cleanSubjects) newUser.assignedSubjectIds = cleanSubjects;

      await setDoc(doc(db, COLLECTIONS.USERS, userId), newUser);

      res.status(201).json({
        success: true,
        message: 'អ្នកប្រើប្រាស់ត្រូវបានបង្កើតក្នុង Central Database ដោយជោគជ័យ',
        user: stripUserSecret(newUser),
      });
    } catch (err: any) {
      console.error('Error creating user in backend:', err);
      res.status(500).json({
        success: false,
        error: err.message || 'Failed to create user in Central Database',
      });
    }
  });

  // 3. PUT /api/users/:id - Update user in Central Database
  app.put('/api/users/:id', requireAuth(['admin', 'director']), async (req, res) => {
    try {
      const { id } = req.params;
      const body = req.body || {};
      const updates = stripUserSecret(body);
      if ('assignedClassIds' in body) {
        updates.assignedClassIds = sanitizeIdList(body.assignedClassIds) || [];
      }
      if ('assignedSubjectIds' in body) {
        updates.assignedSubjectIds = sanitizeIdList(body.assignedSubjectIds) || [];
      }

      const userDocRef = doc(db, COLLECTIONS.USERS, id);
      const existingSnap = await getDoc(userDocRef);

      if (!existingSnap.exists()) {
        const newUser = { id, ...updates };
        await setDoc(userDocRef, newUser);
        return res.json({
          success: true,
          message: 'បានកែប្រែព័ត៌មានអ្នកប្រើប្រាស់ជោគជ័យ',
          user: stripUserSecret(newUser),
        });
      }

      await updateDoc(userDocRef, updates);
      res.json({
        success: true,
        message: 'ព័ត៌មានត្រូវបានកែប្រែក្នុង Central Database ដោយជោគជ័យ',
      });
    } catch (err: any) {
      console.error('Error updating user:', err);
      res.status(500).json({
        success: false,
        error: err.message || 'Failed to update user',
      });
    }
  });

  // 4. DELETE /api/users/:id - Delete user from Central Database
  app.delete('/api/users/:id', requireAuth(['admin', 'director']), async (req, res) => {
    try {
      const { id } = req.params;
      if (id === 'usr-admin') {
        return res.status(403).json({
          success: false,
          error: 'មិនអាចលុបគណនី Root Admin បានទេ',
        });
      }

      await deleteDoc(doc(db, COLLECTIONS.USERS, id));
      res.json({
        success: true,
        message: 'បានលុបគណនីពី Central Database ដោយជោគជ័យ',
      });
    } catch (err: any) {
      console.error('Error deleting user:', err);
      res.status(500).json({
        success: false,
        error: err.message || 'Failed to delete user',
      });
    }
  });

  // 5. GET /api/system/access-code - Never expose plaintext passcode; return masked status only
  app.get('/api/system/access-code', requireAuth(['admin', 'director']), (req, res) => {
    res.json({
      success: true,
      configured: true,
      masked: '••••••••',
    });
  });

  // 6. PUT /api/system/access-code - Update shared universal passcode (Scrypt hash only)
  app.put('/api/system/access-code', requireAuth(['admin', 'director']), async (req, res) => {
    try {
      const session = (req as any).authSession as ServerAuthSession;
      const { accessCode } = req.body || {};
      const newCode = typeof accessCode === 'string' ? accessCode.trim() : '';
      if (newCode.length < 4 || newCode.length > 64) {
        return res.status(400).json({
          success: false,
          error: 'លេខកូដសម្ងាត់ត្រូវមានយ៉ាងហោចណាស់ ៤ តួអក្សរ',
        });
      }

      serverPasscodeRecord = hashSecret(newCode);
      passcodeVersion += 1;

      const { token, expiresAt } = signSessionToken({
        sub: session.sub,
        username: session.username,
        name: session.name,
        role: session.role,
        associatedId: session.associatedId,
        assignedClassIds: session.assignedClassIds,
        assignedSubjectIds: session.assignedSubjectIds,
        pv: passcodeVersion,
      });

      res.json({
        success: true,
        token,
        expiresAt,
        message: 'លេខកូដសម្ងាត់រួមប្រព័ន្ធត្រូវបានផ្លាស់ប្ដូរដោយសុវត្ថិភាពលើ Server',
      });
    } catch (err: any) {
      console.error('Error updating system access code:', err);
      res.status(500).json({
        success: false,
        error: err.message || 'Failed to update system access code',
      });
    }
  });

  // 7. POST /api/users/:id/reset-password - Update universal passcode via Scrypt hash
  app.post('/api/users/:id/reset-password', requireAuth(['admin', 'director']), async (req, res) => {
    try {
      const session = (req as any).authSession as ServerAuthSession;
      const { newPassword } = req.body || {};
      const newCode = typeof newPassword === 'string' ? newPassword.trim() : '';
      if (newCode.length < 4 || newCode.length > 64) {
        return res.status(400).json({
          success: false,
          error: 'ពាក្យសម្ងាត់ត្រូវមានយ៉ាងហោចណាស់ ៤ តួអក្សរ',
        });
      }

      serverPasscodeRecord = hashSecret(newCode);
      passcodeVersion += 1;

      const { token, expiresAt } = signSessionToken({
        sub: session.sub,
        username: session.username,
        name: session.name,
        role: session.role,
        associatedId: session.associatedId,
        assignedClassIds: session.assignedClassIds,
        assignedSubjectIds: session.assignedSubjectIds,
        pv: passcodeVersion,
      });

      res.json({
        success: true,
        token,
        expiresAt,
        message: 'លេខកូដសម្ងាត់រួមត្រូវបានផ្លាស់ប្ដូរលើ Server ដោយជោគជ័យ',
      });
    } catch (err: any) {
      console.error('Error resetting password:', err);
      res.status(500).json({
        success: false,
        error: err.message || 'Failed to reset password',
      });
    }
  });

  // -------------------------------------------------------------
  // Central Multi-User State Synchronization API (/api/sync/state)
  // Ensures all Users across all accounts/browsers/tabs see identical attendance & school data
  // -------------------------------------------------------------
  const SERVER_STATE_FILE = path.join(__dirname, '.stungtrang_pshs_server_state.json');
  let sharedServerState: Record<string, any> | null = (() => {
    try {
      if (fs.existsSync(SERVER_STATE_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(SERVER_STATE_FILE, 'utf8'));
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch {
      // ignore corrupted local cache
    }
    return null;
  })();

  const persistServerStateToDisk = () => {
    try {
      if (sharedServerState) {
        fs.writeFileSync(SERVER_STATE_FILE, JSON.stringify(sharedServerState), 'utf8');
      }
    } catch {
      // ignore disk write warning
    }
  };

  app.get('/api/sync/state', async (req, res) => {
    try {
      // Also pull latest attendanceRecords & verifications from Firestore if sharedServerState is not yet populated
      if (!sharedServerState) {
        try {
          const [attSnap, stuSnap, clsSnap, vrfSnap] = await Promise.all([
            getDocs(collection(db, COLLECTIONS.ATTENDANCE)),
            getDocs(collection(db, COLLECTIONS.STUDENTS)),
            getDocs(collection(db, COLLECTIONS.CLASSES)),
            getDocs(collection(db, COLLECTIONS.VERIFICATIONS)),
          ]);
          const attList: any[] = [];
          attSnap.forEach((d) => attList.push(d.data()));
          const stuList: any[] = [];
          stuSnap.forEach((d) => stuList.push(d.data()));
          const clsList: any[] = [];
          clsSnap.forEach((d) => clsList.push(d.data()));
          const vrfList: any[] = [];
          vrfSnap.forEach((d) => vrfList.push(d.data()));

          if (attList.length > 0 || stuList.length > 0 || clsList.length > 0 || vrfList.length > 0) {
            sharedServerState = {
              attendanceRecords: attList,
              students: stuList.length > 0 ? stuList : undefined,
              classes: clsList.length > 0 ? clsList : undefined,
              verificationRecords: vrfList.length > 0 ? vrfList : undefined,
              updatedAt: Date.now(),
            };
          }
        } catch {
          // Ignore cloud preload error
        }
      }

      const safeReadState = sharedServerState
        ? {
            ...sharedServerState,
            systemAccessCode: undefined,
            users: Array.isArray(sharedServerState.users)
              ? sharedServerState.users.map(stripUserSecret)
              : undefined,
          }
        : null;

      res.json({
        success: true,
        state: safeReadState,
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  app.post(
    '/api/sync/state',
    requireAuth(['admin', 'director', 'teacher', 'student', 'parent']),
    async (req, res) => {
      try {
        const session = (req as any).authSession as ServerAuthSession;
        const incoming = { ...(req.body || {}) };
        delete incoming.systemAccessCode;
        if (Array.isArray(incoming.users)) {
          incoming.users = incoming.users.map(stripUserSecret);
        }

        // Enforce RBAC on privileged collections
        const isLeadership = session.role === 'admin' || session.role === 'director';
        const isStaff = isLeadership || session.role === 'teacher';
        if (!isStaff) {
          // Students & parents may only append quizAttempts, leaveRequests, gradeAppeals
          delete incoming.students;
          delete incoming.classes;
          delete incoming.teachers;
          delete incoming.users;
          delete incoming.attendanceRecords;
          delete incoming.attendanceSessions;
          delete incoming.examResults;
          delete incoming.verificationRecords;
          delete incoming.gateLogs;
          delete incoming.examPapers;
          delete incoming.quizzes;
          delete incoming.timetable;
          delete incoming.rolloverSnapshots;
        } else if (!isLeadership) {
          // Teachers cannot overwrite user directory or school-wide classes/teachers
          delete incoming.users;
          delete incoming.rolloverSnapshots;
        }

        if (!sharedServerState) {
          sharedServerState = { ...incoming, updatedAt: Date.now() };
        } else {
          const deletedSet = new Set<string>([
            ...(Array.isArray(sharedServerState.deletedIds) ? sharedServerState.deletedIds : []),
            ...(Array.isArray(incoming.deletedIds) ? incoming.deletedIds : []),
          ]);

          const mergedAttMap = new Map<string, any>();
          for (const r of sharedServerState.attendanceRecords || []) {
            if (r && r.id && !deletedSet.has(r.id) && !deletedSet.has(r.studentId)) {
              mergedAttMap.set(r.id, r);
            }
          }
          for (const r of incoming.attendanceRecords || []) {
            if (r && r.id && !deletedSet.has(r.id) && !deletedSet.has(r.studentId)) {
              mergedAttMap.set(r.id, r);
            }
          }

          const mergedSessMap = new Map<string, any>();
          for (const s of sharedServerState.attendanceSessions || []) {
            if (s && s.id) mergedSessMap.set(s.id, s);
          }
          for (const s of incoming.attendanceSessions || []) {
            if (s && s.id) mergedSessMap.set(s.id, s);
          }

          const filteredStudents = Array.isArray(incoming.students || sharedServerState.students)
            ? (incoming.students || sharedServerState.students).filter((s: any) => {
                if (!s) return false;
                const code = String(s.studentId || '').trim();
                const name = String(s.khmerName || '').trim();
                return !deletedSet.has(s.id) && !deletedSet.has(`stu_key:${code}_${name}`);
              })
            : undefined;

          const filteredClasses = Array.isArray(incoming.classes || sharedServerState.classes)
            ? (incoming.classes || sharedServerState.classes).filter((c: any) => {
                if (!c) return false;
                const normName = String(c.name || '').trim().replace(/\s+/g, ' ');
                return !deletedSet.has(c.id) && !deletedSet.has(`cls_name:${normName}`);
              })
            : undefined;

          const mergeArrayById = (existingArr: any, incomingArr: any) => {
            const map = new Map<string, any>();
            for (const item of Array.isArray(existingArr) ? existingArr : []) {
              if (item && item.id && !deletedSet.has(item.id)) map.set(item.id, item);
            }
            for (const item of Array.isArray(incomingArr) ? incomingArr : []) {
              if (item && item.id && !deletedSet.has(item.id)) map.set(item.id, item);
            }
            return Array.from(map.values());
          };

          sharedServerState = {
            ...sharedServerState,
            ...incoming,
            users: isLeadership
              ? mergeArrayById(sharedServerState.users, incoming.users).map(stripUserSecret)
              : Array.isArray(sharedServerState.users)
              ? sharedServerState.users.map(stripUserSecret)
              : undefined,
            students: filteredStudents,
            classes: filteredClasses,
            attendanceRecords: Array.from(mergedAttMap.values()),
            attendanceSessions: Array.from(mergedSessMap.values()),
            verificationRecords: mergeArrayById(sharedServerState.verificationRecords, incoming.verificationRecords),
            announcements: mergeArrayById(sharedServerState.announcements, incoming.announcements),
            scholarships: mergeArrayById(sharedServerState.scholarships, incoming.scholarships),
            ptMeetings: mergeArrayById(sharedServerState.ptMeetings, incoming.ptMeetings),
            gradeAppeals: mergeArrayById(sharedServerState.gradeAppeals, incoming.gradeAppeals),
            clubs: mergeArrayById(sharedServerState.clubs, incoming.clubs),
            clubAchievements: mergeArrayById(sharedServerState.clubAchievements, incoming.clubAchievements),
            gateLogs: mergeArrayById(sharedServerState.gateLogs, incoming.gateLogs),
            examPapers: mergeArrayById(sharedServerState.examPapers, incoming.examPapers),
            quizzes: mergeArrayById(sharedServerState.quizzes, incoming.quizzes),
            quizAttempts: mergeArrayById(sharedServerState.quizAttempts, incoming.quizAttempts),
            timetable: mergeArrayById(sharedServerState.timetable, incoming.timetable),
            rolloverSnapshots: mergeArrayById(
              sharedServerState.rolloverSnapshots,
              incoming.rolloverSnapshots
            ),
            deletedIds: Array.from(deletedSet),
            updatedAt: Date.now(),
          };
        }

        persistServerStateToDisk();

        res.json({
          success: true,
          updatedAt: sharedServerState?.updatedAt || Date.now(),
        });
      } catch (err: any) {
        res.status(500).json({ success: false, error: err.message });
      }
    }
  );

  // -------------------------------------------------------------
  // Public & Official QR Document Verification Endpoints
  // -------------------------------------------------------------
  app.get('/api/verifications', async (req, res) => {
    try {
      const map = new Map<string, any>();
      if (Array.isArray(sharedServerState?.verificationRecords)) {
        for (const v of sharedServerState.verificationRecords) {
          if (v?.verifyCode) map.set(String(v.verifyCode).toUpperCase(), sanitizePublicVerificationRecord(v));
        }
      }
      try {
        const snap = await getDocs(collection(db, COLLECTIONS.VERIFICATIONS));
        snap.forEach((d) => {
          const data = d.data();
          if (data?.verifyCode) {
            map.set(String(data.verifyCode).toUpperCase(), sanitizePublicVerificationRecord(data));
          }
        });
      } catch {
        // Fallback to sharedServerState if Firestore read unavailable
      }
      res.json({
        success: true,
        records: Array.from(map.values()),
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  app.post('/api/verifications/issue', requireAuth(['admin', 'director', 'teacher']), async (req, res) => {
    try {
      const body = req.body || {};
      const verifyCode = String(body.verifyCode || '').trim().toUpperCase().slice(0, 96);
      if (!verifyCode || verifyCode.length < 4 || !/^[A-Z0-9_-]+$/.test(verifyCode)) {
        return res.status(400).json({ success: false, error: 'លេខកូដផ្ទៀងផ្ទាត់មិនត្រឹមត្រូវទេ' });
      }
      const allowedDocTypes = new Set([
        'student_id',
        'teacher_id',
        'study_certificate',
        'transfer_certificate',
        'honor_certificate',
      ]);
      const docType = allowedDocTypes.has(body.docType) ? body.docType : 'study_certificate';
      const issuedDate = String(body.issuedDate || new Date().toISOString().split('T')[0]).slice(0, 32);
      const subjectCode = String(body.subjectCode || '').trim().slice(0, 64);

      const record = sanitizePublicVerificationRecord({
        id: toSafeVerificationDocId(verifyCode),
        verifyCode,
        docType,
        subjectId: String(body.subjectId || subjectCode || verifyCode).slice(0, 128),
        subjectCode,
        subjectName: String(body.subjectName || '').trim().slice(0, 256),
        latinName: body.latinName ? String(body.latinName).trim().slice(0, 256) : '',
        gender: body.gender ? String(body.gender).trim().slice(0, 32) : '',
        classOrRole: body.classOrRole ? String(body.classOrRole).trim().slice(0, 256) : '',
        academicYear: body.academicYear ? String(body.academicYear).trim().slice(0, 64) : '',
        title: String(body.title || '').trim().slice(0, 256),
        refNumber: body.refNumber ? String(body.refNumber).trim().slice(0, 64) : '',
        extraInfo: body.extraInfo ? String(body.extraInfo).trim().slice(0, 512) : '',
        issuedDate,
        issuedBy: body.issuedBy ? String(body.issuedBy).trim().slice(0, 128) : 'រដ្ឋបាលវិទ្យាល័យ',
        status: body.status === 'revoked' ? 'revoked' : 'valid',
        createdAt: String(body.createdAt || new Date().toISOString()).slice(0, 64),
      });

      record.signature = signVerificationRecord(record);

      if (!sharedServerState) {
        sharedServerState = { verificationRecords: [record], updatedAt: Date.now() };
      } else {
        const list = Array.isArray(sharedServerState.verificationRecords)
          ? sharedServerState.verificationRecords.filter((v: any) => v.verifyCode !== record.verifyCode)
          : [];
        list.unshift(record);
        sharedServerState.verificationRecords = list;
        sharedServerState.updatedAt = Date.now();
      }

      Promise.resolve()
        .then(() => setDoc(doc(db, COLLECTIONS.VERIFICATIONS, record.id), record))
        .catch(() => {});

      res.json({ success: true, record });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  app.post('/api/verifications/:code/status', requireAuth(['admin', 'director', 'teacher']), async (req, res) => {
    try {
      const code = decodeURIComponent(req.params.code || '').trim().toUpperCase().slice(0, 96);
      const nextStatus = req.body?.status === 'revoked' ? 'revoked' : 'valid';
      const actor = String(req.body?.actor || 'Admin').slice(0, 128);
      if (!code || !/^[A-Z0-9_-]+$/.test(code)) {
        return res.status(400).json({ success: false, error: 'Invalid code' });
      }

      let found: any = null;
      if (Array.isArray(sharedServerState?.verificationRecords)) {
        found = sharedServerState.verificationRecords.find(
          (v: any) => String(v.verifyCode || '').toUpperCase() === code
        );
      }
      if (!found) {
        try {
          const snap = await getDoc(doc(db, COLLECTIONS.VERIFICATIONS, toSafeVerificationDocId(code)));
          if (snap.exists()) found = snap.data();
        } catch {
          // ignore
        }
      }

      if (!found) {
        return res.status(404).json({ success: false, error: 'រកមិនឃើញកូដផ្ទៀងផ្ទាត់នេះទេ' });
      }

      const updated = {
        ...found,
        status: nextStatus,
        ...(nextStatus === 'revoked'
          ? { revokedAt: new Date().toISOString(), revokedBy: actor }
          : { revokedAt: '', revokedBy: '' }),
      };

      if (sharedServerState && Array.isArray(sharedServerState.verificationRecords)) {
        sharedServerState.verificationRecords = sharedServerState.verificationRecords.map((v: any) =>
          String(v.verifyCode || '').toUpperCase() === code ? updated : v
        );
      }

      Promise.resolve()
        .then(() =>
          setDoc(doc(db, COLLECTIONS.VERIFICATIONS, updated.id || toSafeVerificationDocId(code)), updated)
        )
        .catch(() => {});
      res.json({ success: true, record: sanitizePublicVerificationRecord(updated) });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  app.get('/api/verifications/:code', async (req, res) => {
    try {
      const rawCode = decodeURIComponent(req.params.code || '').trim().toUpperCase().slice(0, 96);
      if (!rawCode || !/^[A-Z0-9_-]+$/.test(rawCode)) {
        return res.status(400).json({ success: false, status: 'not_found', error: 'ទម្រង់កូដផ្ទៀងផ្ទាត់មិនត្រឹមត្រូវ' });
      }

      let matched: any = null;
      if (Array.isArray(sharedServerState?.verificationRecords)) {
        matched = sharedServerState.verificationRecords.find(
          (v: any) => String(v.verifyCode || '').toUpperCase() === rawCode
        );
      }

      if (!matched) {
        try {
          const snap = await getDoc(doc(db, COLLECTIONS.VERIFICATIONS, toSafeVerificationDocId(rawCode)));
          if (snap.exists()) {
            matched = snap.data();
          }
        } catch {
          // ignore
        }
      }

      if (matched) {
        const sanitized = sanitizePublicVerificationRecord(matched);
        const expectedSig = signVerificationRecord(sanitized);
        const signatureValid = Boolean(sanitized.signature && sanitized.signature === expectedSig);
        return res.json({
          success: true,
          status: sanitized.status === 'revoked' ? 'revoked' : 'valid',
          source: 'registry',
          signatureValid,
          record: sanitized,
        });
      }

      // Fallback check against active directory for ID Cards (STHS-ID-STU-... or STHS-ID-TCH-...)
      if (rawCode.startsWith('STHS-ID-STU-')) {
        const stuCode = rawCode.slice('STHS-ID-STU-'.length);
        let studentsList: any[] = Array.isArray(sharedServerState?.students) ? sharedServerState.students : [];
        let classesList: any[] = Array.isArray(sharedServerState?.classes) ? sharedServerState.classes : [];
        if (studentsList.length === 0) {
          try {
            const [sSnap, cSnap] = await Promise.all([
              getDocs(collection(db, COLLECTIONS.STUDENTS)),
              getDocs(collection(db, COLLECTIONS.CLASSES)),
            ]);
            studentsList = sSnap.docs.map((d) => d.data());
            classesList = cSnap.docs.map((d) => d.data());
          } catch {
            // ignore
          }
        }
        const stu = studentsList.find(
          (s: any) => String(s.studentId || '').trim().toUpperCase() === stuCode
        );
        if (stu) {
          const cls = classesList.find((c: any) => c.id === stu.classId);
          const isActive = !stu.status || stu.status === 'កំពុងសិក្សា';
          return res.json({
            success: true,
            status: isActive ? 'valid' : 'revoked',
            source: 'live_directory',
            signatureValid: false,
            record: sanitizePublicVerificationRecord({
              id: toSafeVerificationDocId(rawCode),
              verifyCode: rawCode,
              docType: 'student_id',
              subjectId: stu.id,
              subjectCode: stu.studentId,
              subjectName: stu.khmerName,
              latinName: stu.latinName || '',
              gender: stu.gender,
              classOrRole: cls?.name || 'សិស្សវិទ្យាល័យ',
              academicYear: stu.enrollmentYear || '២០២៥-២០២៦',
              title: 'កាតសម្គាល់ខ្លួនសិស្ស (Student ID Card)',
              extraInfo: `ស្ថានភាពសិក្សា៖ ${stu.status || 'កំពុងសិក្សា'}`,
              issuedDate: new Date().toISOString().split('T')[0],
              issuedBy: 'រដ្ឋបាលវិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់',
              status: isActive ? 'valid' : 'revoked',
              createdAt: new Date().toISOString(),
            }),
          });
        }
      } else if (rawCode.startsWith('STHS-ID-TCH-')) {
        const tchCode = rawCode.slice('STHS-ID-TCH-'.length);
        let teachersList: any[] = Array.isArray(sharedServerState?.teachers) ? sharedServerState.teachers : [];
        if (teachersList.length === 0) {
          try {
            const tSnap = await getDocs(collection(db, COLLECTIONS.TEACHERS));
            teachersList = tSnap.docs.map((d) => d.data());
          } catch {
            // ignore
          }
        }
        const tch = teachersList.find(
          (t: any) => String(t.teacherId || '').trim().toUpperCase() === tchCode
        );
        if (tch) {
          const isActive = !tch.status || tch.status === 'កំពុងបង្រៀន';
          return res.json({
            success: true,
            status: isActive ? 'valid' : 'revoked',
            source: 'live_directory',
            signatureValid: false,
            record: sanitizePublicVerificationRecord({
              id: toSafeVerificationDocId(rawCode),
              verifyCode: rawCode,
              docType: 'teacher_id',
              subjectId: tch.id,
              subjectCode: tch.teacherId,
              subjectName: tch.name,
              gender: tch.gender,
              classOrRole: `គ្រូបង្រៀន (${Array.isArray(tch.subjects) ? tch.subjects.join(', ') : 'គរុកោសល្យ'})`,
              academicYear: '២០២៥-២០២៦',
              title: 'កាតសម្គាល់ខ្លួនគ្រូបង្រៀន (Staff ID Card)',
              extraInfo: `ស្ថានភាព៖ ${tch.status || 'កំពុងបង្រៀន'}`,
              issuedDate: tch.joinDate || new Date().toISOString().split('T')[0],
              issuedBy: 'រដ្ឋបាលវិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់',
              status: isActive ? 'valid' : 'revoked',
              createdAt: new Date().toISOString(),
            }),
          });
        }
      }

      res.json({
        success: true,
        status: 'not_found',
        source: 'registry',
        signatureValid: false,
        record: null,
      });
    } catch (err: any) {
      res.status(500).json({ success: false, status: 'not_found', error: err.message });
    }
  });

  // -------------------------------------------------------------
  // School General Info & Secure Server-Side Telegram Bot Proxy
  // -------------------------------------------------------------
  const TELEGRAM_TOKEN_REGEX = /^\d{6,15}:[A-Za-z0-9_-]{20,120}$/;
  const TELEGRAM_CHAT_ID_REGEX = /^-?\d{5,20}$|^@[a-zA-Z0-9_]{5,32}$/;

  const normalizeBotUsername = (raw: string): string => {
    const cleaned = String(raw || '').trim().replace(/^@+/, '').replace(/[^a-zA-Z0-9_]/g, '').slice(0, 32);
    return cleaned ? `@${cleaned}` : '@stschoolsystem_bot';
  };

  const maskTelegramToken = (token: string): string => {
    if (!token) return '';
    const colonIdx = token.indexOf(':');
    if (colonIdx > 0) {
      return `${token.slice(0, colonIdx + 5)}••••••••••••••••••••`;
    }
    return `${token.slice(0, 8)}••••••••••••••••••••`;
  };

  const telegramRuntimeConfig = {
    botToken: (process.env.TELEGRAM_BOT_TOKEN || '').trim(),
    botUsername: normalizeBotUsername(process.env.TELEGRAM_BOT_USERNAME || '@stschoolsystem_bot'),
    chatId: (process.env.TELEGRAM_CHAT_ID || '8069577143').trim(),
    source: (process.env.TELEGRAM_BOT_TOKEN || '').trim() ? ('env' as const) : ('none' as 'env' | 'runtime' | 'none'),
  };

  const resolveActiveTelegramToken = (providedToken?: unknown): string => {
    const envToken = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
    if (envToken && TELEGRAM_TOKEN_REGEX.test(envToken)) {
      return envToken;
    }
    if (telegramRuntimeConfig.botToken && TELEGRAM_TOKEN_REGEX.test(telegramRuntimeConfig.botToken)) {
      return telegramRuntimeConfig.botToken;
    }
    const candidate = typeof providedToken === 'string' ? providedToken.trim() : '';
    if (candidate && TELEGRAM_TOKEN_REGEX.test(candidate)) {
      return candidate;
    }
    return '';
  };

  app.get('/api/school/info', (req, res) => {
    res.json({
      nameKm: 'វិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់',
      nameEn: 'Samdech Techo Hun Sen Stung Trang High School',
      code: 'STHS-0712',
      academicYear: '២០២៥-២០២៦',
      location: 'ស្រុកស្ទឹងត្រង់ ខេត្តកំពង់ចាម',
      ministry: 'ក្រសួងអប់រំ យុវជន និងកីឡា',
      department: 'មន្ទីរអប់រំ យុវជន និងកីឡា ខេត្តកំពង់ចាម',
      office: 'ការិយាល័យអប់រំ យុវជន និងកីឡា ស្រុកស្ទឹងត្រង់',
      grades: ['ថ្នាក់ទី ៧', 'ថ្នាក់ទី ៨', 'ថ្នាក់ទី ៩', 'ថ្នាក់ទី ១០', 'ថ្នាក់ទី ១១', 'ថ្នាក់ទី ១២'],
      educationLevel: 'វិទ្យាល័យ (High School / Secondary Education)',
      contact: {
        phone: '',
        telegram: telegramRuntimeConfig.botUsername,
      },
    });
  });

  // 0. Get Telegram Bot Configuration Status (never returns raw token)
  app.get('/api/telegram/status', (req, res) => {
    const activeToken = resolveActiveTelegramToken();
    const envConfigured = Boolean((process.env.TELEGRAM_BOT_TOKEN || '').trim());
    res.json({
      ok: true,
      configured: Boolean(activeToken),
      maskedToken: maskTelegramToken(activeToken),
      botUsername: telegramRuntimeConfig.botUsername,
      chatId: telegramRuntimeConfig.chatId,
      source: envConfigured ? 'env' : activeToken ? 'runtime' : 'none',
    });
  });

  // 0b. Update Telegram Bot Config in server memory (keeps token off client localStorage)
  app.post('/api/telegram/config', requireAuth(['admin', 'director']), (req, res) => {
    const { botUsername, chatId, botToken } = req.body || {};

    if (typeof botUsername === 'string' && botUsername.trim()) {
      telegramRuntimeConfig.botUsername = normalizeBotUsername(botUsername);
    }

    if (typeof chatId === 'string' && chatId.trim()) {
      const cleanChatId = chatId.trim();
      if (!TELEGRAM_CHAT_ID_REGEX.test(cleanChatId)) {
        return res.status(400).json({
          ok: false,
          error: 'ទម្រង់ Chat ID មិនត្រឹមត្រូវទេ (ឧទាហរណ៍៖ 8069577143 ឬ -100123456789)',
        });
      }
      telegramRuntimeConfig.chatId = cleanChatId;
    }

    if (typeof botToken === 'string' && botToken.trim()) {
      const cleanToken = botToken.trim();
      if (!TELEGRAM_TOKEN_REGEX.test(cleanToken)) {
        return res.status(400).json({
          ok: false,
          error: 'ទម្រង់ Telegram Bot Token មិនត្រឹមត្រូវទេ',
        });
      }
      telegramRuntimeConfig.botToken = cleanToken;
      telegramRuntimeConfig.source = 'runtime';
    }

    const activeToken = resolveActiveTelegramToken();
    res.json({
      ok: true,
      configured: Boolean(activeToken),
      maskedToken: maskTelegramToken(activeToken),
      botUsername: telegramRuntimeConfig.botUsername,
      chatId: telegramRuntimeConfig.chatId,
      source: (process.env.TELEGRAM_BOT_TOKEN || '').trim()
        ? 'env'
        : activeToken
        ? 'runtime'
        : 'none',
    });
  });

  // 1. Verify Telegram Bot Connection (getMe)
  app.post('/api/telegram/getMe', async (req, res) => {
    const provided = typeof req.body?.botToken === 'string' ? req.body.botToken.trim() : '';
    if (provided && !TELEGRAM_TOKEN_REGEX.test(provided)) {
      return res.status(400).json({ ok: false, error: 'ទម្រង់ Telegram Bot Token មិនត្រឹមត្រូវទេ' });
    }
    const token = provided || resolveActiveTelegramToken();
    if (!token) {
      return res.status(400).json({
        ok: false,
        error: 'មិនទាន់បានកំណត់ TELEGRAM_BOT_TOKEN នៅលើ Server ឬក្នុងការកំណត់ Bot នៅឡើយទេ',
      });
    }
    try {
      const response = await fetch(`https://api.telegram.org/bot${token}/getMe`);
      const data = await response.json();
      if (data?.ok && data?.result?.username) {
        telegramRuntimeConfig.botUsername = normalizeBotUsername(data.result.username);
      }
      res.json(data);
    } catch (err: any) {
      console.error('Telegram getMe error:', err?.message || 'network_error');
      res.status(500).json({ ok: false, error: 'មិនអាចតភ្ជាប់ទៅកាន់ Telegram API បានទេ' });
    }
  });

  // 2. Fetch Latest Chat IDs / Updates from Telegram users (getUpdates)
  app.post('/api/telegram/getUpdates', async (req, res) => {
    const provided = typeof req.body?.botToken === 'string' ? req.body.botToken.trim() : '';
    if (provided && !TELEGRAM_TOKEN_REGEX.test(provided)) {
      return res.status(400).json({ ok: false, error: 'ទម្រង់ Telegram Bot Token មិនត្រឹមត្រូវទេ' });
    }
    const token = provided || resolveActiveTelegramToken();
    if (!token) {
      return res.status(400).json({
        ok: false,
        error: 'សូមកំណត់ Telegram Bot Token ជាមុនសិន',
      });
    }
    try {
      const response = await fetch(`https://api.telegram.org/bot${token}/getUpdates?offset=-10`);
      const data = await response.json();
      if (data.ok && Array.isArray(data.result)) {
        const chatsMap = new Map();
        for (const item of data.result) {
          const chat = item.message?.chat || item.channel_post?.chat || item.my_chat_member?.chat;
          if (chat && chat.id) {
            chatsMap.set(String(chat.id), {
              id: String(chat.id),
              title: chat.title || `${chat.first_name || ''} ${chat.last_name || ''}`.trim() || chat.username || 'Chat',
              type: chat.type,
              username: chat.username,
            });
          }
        }
        return res.json({
          ok: true,
          chats: Array.from(chatsMap.values()),
          rawCount: data.result.length,
        });
      }
      res.json(data);
    } catch (err: any) {
      console.error('Telegram getUpdates error:', err?.message || 'network_error');
      res.status(500).json({ ok: false, error: 'មិនអាចទាញយកបញ្ជី Chat ID ពី Telegram បានទេ' });
    }
  });

  // 3. Send Telegram Message
  app.post('/api/telegram/send', requireAuth(['admin', 'director', 'teacher']), async (req, res) => {
    const { botToken, chatId, message, parseMode } = req.body || {};
    const cleanMessage = typeof message === 'string' ? message.trim().slice(0, 4000) : '';
    if (!cleanMessage) {
      return res.status(400).json({ ok: false, error: 'សូមបញ្ចូលខ្លឹមសារសារជាមុនសិន' });
    }

    const providedToken = typeof botToken === 'string' ? botToken.trim() : '';
    if (providedToken && !TELEGRAM_TOKEN_REGEX.test(providedToken)) {
      return res.status(400).json({ ok: false, error: 'ទម្រង់ Telegram Bot Token មិនត្រឹមត្រូវទេ' });
    }
    const token = providedToken || resolveActiveTelegramToken();

    const destChatId = (typeof chatId === 'string' && chatId.trim() ? chatId.trim() : telegramRuntimeConfig.chatId).trim();
    if (destChatId && !TELEGRAM_CHAT_ID_REGEX.test(destChatId)) {
      return res.status(400).json({ ok: false, error: 'ទម្រង់ Chat ID មិនត្រឹមត្រូវទេ' });
    }

    if (!token || !destChatId) {
      return res.json({
        ok: true,
        simulated: true,
        message: 'បានកត់ត្រាសារក្នុងប្រព័ន្ធ (សូមកំណត់ TELEGRAM_BOT_TOKEN ក្នុង Settings -> Secrets ឬបញ្ចូល Token ក្នុងម៉ឺនុយ Telegram ដើម្បីបញ្ជូនផ្ទាល់)',
        sentAt: new Date().toISOString(),
      });
    }

    try {
      const payload: Record<string, any> = {
        chat_id: destChatId,
        text: cleanMessage,
      };
      if (parseMode === 'HTML') {
        payload.parse_mode = 'HTML';
      }

      const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      res.json(data);
    } catch (err: any) {
      console.error('Telegram dispatch error:', err?.message || 'network_error');
      res.status(500).json({ ok: false, error: 'មិនអាចបញ្ជូនសារទៅកាន់ Telegram API បានទេ' });
    }
  });

  // -------------------------------------------------------------
  // Feature 2: Server-Side Gemini AI School Advisor & Report Remark Generator
  // Uses @google/genai exclusively on the server (process.env.GEMINI_API_KEY)
  // -------------------------------------------------------------
  function createServerGeminiClient() {
    const apiKey = (process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey) return null;
    return new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }

  function extractGeminiRetryDelayMs(err: any): number | null {
    const rawMsg = typeof err?.message === 'string' ? err.message : String(err || '');
    let delaySec: number | null = null;

    try {
      const jsonObj = JSON.parse(rawMsg);
      const inner = jsonObj?.error || jsonObj;
      if (Array.isArray(inner?.details)) {
        const retryDetail = inner.details.find(
          (d: any) => typeof d?.retryDelay === 'string' && d.retryDelay.trim()
        );
        if (retryDetail?.retryDelay) {
          const match = String(retryDetail.retryDelay).match(/(\d+(?:\.\d+)?)\s*s/i);
          if (match) delaySec = Number(match[1]);
        }
      }
    } catch {
      // ignore non-JSON
    }

    if (delaySec === null) {
      const textMatch = rawMsg.match(/retry(?:\s+in|\s+after)?\s+(\d+(?:\.\d+)?)\s*s/i);
      if (textMatch) delaySec = Number(textMatch[1]);
    }

    if (delaySec !== null && Number.isFinite(delaySec) && delaySec > 0) {
      return Math.min(8000, Math.max(1500, Math.round(delaySec * 1000)));
    }
    return null;
  }

  function extractGeminiErrorInfo(err: any): { statusCode: number; message: string } {
    const rawMsg = typeof err?.message === 'string' ? err.message : String(err || '');
    let parsedCode = Number(err?.status || err?.statusCode || 0);
    let parsedStatus = '';
    let parsedReason = '';
    let parsedText = rawMsg;

    try {
      const jsonObj = JSON.parse(rawMsg);
      const inner = jsonObj?.error || jsonObj;
      if (inner) {
        if (Number(inner.code)) parsedCode = Number(inner.code);
        if (typeof inner.status === 'string') parsedStatus = inner.status;
        if (typeof inner.message === 'string') parsedText = inner.message;
        if (Array.isArray(inner.details)) {
          const reasonDetail = inner.details.find((d: any) => typeof d?.reason === 'string');
          if (reasonDetail?.reason) parsedReason = String(reasonDetail.reason).toUpperCase();
        }
      }
    } catch {
      // not JSON
    }

    const upperStatus = parsedStatus.toUpperCase();
    const lowerText = parsedText.toLowerCase();
    const isQuotaExceeded =
      parsedCode === 429 ||
      upperStatus === 'RESOURCE_EXHAUSTED' ||
      lowerText.includes('resource_exhausted') ||
      lowerText.includes('rate limit') ||
      lowerText.includes('too many requests') ||
      lowerText.includes('quota exceeded');

    const statusCode = isQuotaExceeded
      ? 429
      : parsedCode >= 400 && parsedCode < 600
      ? parsedCode
      : 500;

    const isApiKeyInvalid =
      parsedReason === 'API_KEY_INVALID' ||
      upperStatus === 'API_KEY_INVALID' ||
      lowerText.includes('api key not valid') ||
      lowerText.includes('api_key_invalid') ||
      lowerText.includes('invalid api key');

    if (statusCode === 400 && isApiKeyInvalid) {
      return {
        statusCode: 400,
        message:
          'កូនសោ GEMINI_API_KEY មិនត្រឹមត្រូវទេ។ សូមពិនិត្យកូនសោឡើងវិញក្នុង Settings > Secrets របស់ AI Studio។',
      };
    }
    if (statusCode === 403 || upperStatus === 'PERMISSION_DENIED') {
      return {
        statusCode: 403,
        message:
          'គ្មានសិទ្ធិប្រើប្រាស់ Gemini API (403)។ សូមពិនិត្យកូនសោ GEMINI_API_KEY ក្នុង Settings > Secrets។',
      };
    }
    if (statusCode === 429) {
      return {
        statusCode: 429,
        message:
          'កូតាប្រើប្រាស់ Gemini API ពេញបណ្ដោះអាសន្ន (429)។ សូមរង់ចាំប៉ុន្មានវិនាទី រួចចុច «សាកល្បងម្ដងទៀត» បិទមុខងារ «ព័ត៌មានពិភពលោក» ប្រសិនបើមិនចាំបាច់ ឬពិនិត្យកូតា/API Key ក្នុង Settings > Secrets។',
      };
    }
    if (statusCode === 503 || upperStatus === 'UNAVAILABLE') {
      return {
        statusCode: 503,
        message:
          'សេវាកម្ម Gemini AI កំពុងមានអ្នកប្រើប្រាស់ច្រើនបណ្ដោះអាសន្ន (503)។ សូមរង់ចាំបន្តិច រួចសាកល្បងសួរម្ដងទៀត!',
      };
    }
    if (statusCode === 404 || upperStatus === 'NOT_FOUND') {
      return {
        statusCode: 404,
        message: 'រកមិនឃើញម៉ូដែល Gemini AI ដែលបានស្នើសុំទេ (404)។',
      };
    }

    return {
      statusCode,
      message: parsedText || 'មានបញ្ហាក្នុងការហៅ Gemini AI នៅលើ Server',
    };
  }

  function isTransientGeminiError(err: any): boolean {
    const info = extractGeminiErrorInfo(err);
    return info.statusCode === 503 || info.statusCode === 429;
  }

  async function runWithGeminiModels<T>(
    executor: (model: string) => Promise<T>
  ): Promise<{ result: T; model: string }> {
    const models = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'];
    let lastError: any = null;

    for (let mIdx = 0; mIdx < models.length; mIdx++) {
      const model = models[mIdx];
      const maxAttempts = 2;
      for (let attempt = 0; attempt < maxAttempts; attempt++) {
        try {
          const result = await executor(model);
          return { result, model };
        } catch (err: any) {
          lastError = err;
          const info = extractGeminiErrorInfo(err);
          console.warn(
            `Gemini model ${model} attempt ${attempt + 1} failed (${info.statusCode}):`,
            err?.message || err
          );
          if (!isTransientGeminiError(err)) {
            throw err;
          }
          const retryDelayMs =
            extractGeminiRetryDelayMs(err) ?? (mIdx === 0 ? 2200 : 2800);
          if (attempt + 1 < maxAttempts) {
            await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
          } else if (mIdx + 1 < models.length) {
            await new Promise((resolve) =>
              setTimeout(resolve, Math.min(2000, Math.max(900, Math.round(retryDelayMs * 0.5))))
            );
          }
        }
      }
    }

    throw lastError;
  }

  const SCHOOL_SYSTEM_MODULES_GUIDE: Array<{
    tabId: string;
    nameKm: string;
    keywords: string[];
    roles: string[];
    stepsKm: string;
  }> = [
    {
      tabId: 'dashboard',
      nameKm: 'ផ្ទាំងដើម (Dashboard)',
      keywords: ['dashboard', 'overview', 'ផ្ទាំងដើម', 'សង្ខេប'],
      roles: ['admin', 'director', 'teacher'],
      stepsKm: 'មើលស្ថិតិសិស្ស វត្តមានថ្ងៃនេះ ក្រាហ្វ និងការជូនដំណឹងសង្ខេបរហ័ស។',
    },
    {
      tabId: 'portal',
      nameKm: 'ផតថលសិស្ស & អាណាព្យាបាល',
      keywords: ['portal', 'ផតថល', 'សិស្ស', 'អាណាព្យាបាល', 'កាតសិស្ស'],
      roles: ['student', 'parent'],
      stepsKm: 'ចូលមើលពិន្ទុប្រឡង វត្តមានផ្ទាល់ខ្លួន កាតសិស្ស QR កាលវិភាគ និងដាក់សំណើសុំច្បាប់។',
    },
    {
      tabId: 'attendance',
      nameKm: 'ស្រង់វត្តមានប្រចាំថ្ងៃ',
      keywords: ['attendance', 'វត្តមាន', 'អវត្តមាន', 'ស្រង់វត្តមាន'],
      roles: ['admin', 'director', 'teacher'],
      stepsKm: '១) ជ្រើសរើសថ្នាក់ និងកាលបរិច្ឆេទ ២) កំណត់វត្តមាន/ច្បាប់/ឥតច្បាប់ ៣) ចុចរក្សាទុក ឬស្កេនច្រើនសន្លឹកដោយ AI។',
    },
    {
      tabId: 'gate_kiosk',
      nameKm: 'ខ្លោងទ្វារស្កេន QR (Gate Kiosk)',
      keywords: ['qr', 'gate', 'kiosk', 'ខ្លោងទ្វារ', 'ស្កេន'],
      roles: ['admin', 'director', 'teacher'],
      stepsKm: 'បើកកាមេរ៉ានៅខ្លោងទ្វារសាលា ដើម្បីស្កេនកាត QR សិស្សចូល-ចេញ និងផ្ញើដំណឹង Telegram ភ្លាមៗ។',
    },
    {
      tabId: 'grades',
      nameKm: 'ពិន្ទុ & ចំណាត់ថ្នាក់ប្រឡង',
      keywords: ['grade', 'score', 'exam', 'ពិន្ទុ', 'ចំណាត់ថ្នាក់', 'ព្រឹត្តិបត្រពិន្ទុ'],
      roles: ['admin', 'director', 'teacher'],
      stepsKm: 'ជ្រើសរើសសម័យប្រឡង ថ្នាក់ និងមុខវិជ្ជា ដើម្បីបញ្ចូលពិន្ទុ គណនាមធ្យមភាគ និទ្ទេស និងបោះពុម្ពព្រឹត្តិបត្រពិន្ទុ A4។',
    },
    {
      tabId: 'exam_bank',
      nameKm: 'ធនាគារវិញ្ញាសា & តេស្តអនឡាញ',
      keywords: ['exam bank', 'quiz', 'mcq', 'flashcard', 'វិញ្ញាសា', 'តេស្ត', 'បាក់ឌុប', 'ឌីប្លូម'],
      roles: ['admin', 'director', 'teacher', 'student', 'parent'],
      stepsKm: 'បញ្ចូលវិញ្ញាសា/Folder ឯកសារ បោះពុម្ពទម្រង់ A4 បំប្លែងជាតេស្ត MCQ ឬ Flashcards និងធ្វើតេស្តបំប៉នតាមចំណុចខ្សោយ។',
    },
    {
      tabId: 'timetable',
      nameKm: 'កាលវិភាគសិក្សាប្រចាំសប្ដាហ៍',
      keywords: ['timetable', 'schedule', 'កាលវិភាគ', 'ម៉ោងរៀន'],
      roles: ['admin', 'director', 'teacher', 'student', 'parent'],
      stepsKm: 'មើល ឬកែសម្រួលកាលវិភាគតាមថ្នាក់ និងអាចឱ្យ AI រៀបចំកាលវិភាគគ្មានការប៉ះទង្គិចម៉ោងគ្រូ/បន្ទប់។',
    },
    {
      tabId: 'leaves_holidays',
      nameKm: 'សំណើសុំច្បាប់ & ថ្ងៃឈប់សម្រាក',
      keywords: ['leave', 'holiday', 'ច្បាប់', 'ឈប់សម្រាក'],
      roles: ['admin', 'director', 'teacher', 'student', 'parent'],
      stepsKm: 'ដាក់ពាក្យសុំច្បាប់អនឡាញ ពិនិត្យអនុម័តសំណើ និងគ្រប់គ្រងប្រតិទិនថ្ងៃឈប់សម្រាក។',
    },
    {
      tabId: 'noticeboard',
      nameKm: 'ក្ដារប្រកាស & ជូនដំណឹង',
      keywords: ['notice', 'announcement', 'ប្រកាស', 'ជូនដំណឹង'],
      roles: ['admin', 'director', 'teacher', 'student', 'parent'],
      stepsKm: 'អាន និងបង្ហោះសេចក្ដីប្រកាសផ្លូវការរបស់សាលា ព្រមទាំងភ្ជាប់ផ្ញើទៅ Telegram។',
    },
    {
      tabId: 'pt_meetings',
      nameKm: 'ជំនួបអាណាព្យាបាល & តវ៉ាពិន្ទុ',
      keywords: ['meeting', 'appeal', 'ជំនួបអាណាព្យាបាល', 'តវ៉ាពិន្ទុ'],
      roles: ['admin', 'director', 'teacher', 'student', 'parent'],
      stepsKm: 'ណាត់ជួបអាណាព្យាបាល និងតាមដានសំណើសុំពិនិត្យពិន្ទុឡើងវិញ។',
    },
    {
      tabId: 'ai_advisor',
      nameKm: 'ជំនួយការ AI ប្រចាំសាលា',
      keywords: ['ai', 'advisor', 'trend', 'rubric', 'poster', 'ជំនួយការ', 'និន្នាការ'],
      roles: ['admin', 'director', 'teacher', 'student', 'parent'],
      stepsKm: 'សួរ-ឆ្លើយទិន្នន័យសាលា វិភាគនិន្នាការពិន្ទុ & ព្យាករណ៍ កែសំណេរ/ស្កេនច្រើនសន្លឹក រចនាផ្ទាំងផ្សព្វផ្សាយ និងកត់ត្រាប្រជុំ។',
    },
    {
      tabId: 'analytics',
      nameKm: 'វិភាគទិន្នន័យ & ស្ថិតិ',
      keywords: ['analytics', 'chart', 'ស្ថិតិ', 'វិភាគ'],
      roles: ['admin', 'director', 'teacher'],
      stepsKm: 'ពិនិត្យក្រាហ្វអត្រាវត្តមាន លទ្ធផលសិក្សា និងប្រៀបធៀបតាមថ្នាក់។',
    },
    {
      tabId: 'students',
      nameKm: 'គ្រប់គ្រងបញ្ជីសិស្ស',
      keywords: ['student', 'directory', 'បញ្ជីសិស្ស', 'សិស្ស'],
      roles: ['admin', 'director', 'teacher'],
      stepsKm: 'ស្វែងរក បន្ថែម កែប្រែព័ត៌មានសិស្ស នាំចូល Excel និងបោះពុម្ពកាត QR។',
    },
    {
      tabId: 'teachers',
      nameKm: 'គ្រប់គ្រងគ្រូបង្រៀន',
      keywords: ['teacher', 'staff', 'គ្រូបង្រៀន'],
      roles: ['admin', 'director', 'teacher'],
      stepsKm: 'គ្រប់គ្រងបញ្ជីគ្រូ មុខវិជ្ជាជំនាញ និងថ្នាក់បន្ទុក។',
    },
    {
      tabId: 'library',
      nameKm: 'បណ្ណាល័យសាលា',
      keywords: ['library', 'book', 'បណ្ណាល័យ', 'សៀវភៅ'],
      roles: ['admin', 'director', 'teacher', 'student', 'parent'],
      stepsKm: 'ស្វែងរកសៀវភៅ និងកត់ត្រាការខ្ចី-សងសៀវភៅ។',
    },
    {
      tabId: 'scholarships',
      nameKm: 'អាហារូបករណ៍ & ជំនួយសិក្សា',
      keywords: ['scholarship', 'អាហារូបករណ៍'],
      roles: ['admin', 'director', 'teacher'],
      stepsKm: 'តាមដានសិស្សទទួលអាហារូបករណ៍ និងឧបត្ថម្ភសិក្សា។',
    },
    {
      tabId: 'clubs',
      nameKm: 'ក្លឹបសិក្សា & សិស្សពូកែ',
      keywords: ['club', 'olympiad', 'ក្លឹប', 'សិស្សពូកែ'],
      roles: ['admin', 'director', 'teacher', 'student', 'parent'],
      stepsKm: 'ពិនិត្យបញ្ជីក្លឹបសិក្សា និងសមិទ្ធផលសិស្សពូកែ។',
    },
    {
      tabId: 'user_manual',
      nameKm: 'សៀវភៅណែនាំប្រើប្រាស់ប្រព័ន្ធ',
      keywords: ['manual', 'guide', 'help', 'សៀវភៅណែនាំ', 'របៀបប្រើ'],
      roles: ['admin', 'director', 'teacher', 'student', 'parent'],
      stepsKm: 'អានការណែនាំលម្អិតគ្រប់មុខងារ និងចុចបើកផ្ទាំងការងារភ្លាមៗ។',
    },
  ];

  const examFilesDir = path.join(process.cwd(), 'uploads', 'stungtrang-pshs-exam-bank');
  fs.mkdirSync(examFilesDir, { recursive: true });
  const knowledgeFilesDir = path.join(process.cwd(), 'uploads', 'stungtrang-pshs-ai-knowledge');
  fs.mkdirSync(knowledgeFilesDir, { recursive: true });

  const LOOKUP_AI_FUNCTION_DECLARATIONS: FunctionDeclaration[] = [
    {
      name: 'lookup_school_documents',
      description:
        'Search real school documents, uploaded PDF/image/text knowledge files, school policies, Exam Bank papers & attached folder files, official Noticeboard announcements, and the system user manual. ALWAYS call this when the user asks about school rules, announcements, exam papers, folders, or uploaded documents.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          query: {
            type: Type.STRING,
            description: 'Keywords, document title, subject, file name, or Khmer topic to search',
          },
          category: {
            type: Type.STRING,
            description: 'Optional filter: all, knowledge, exam_bank, announcements, manual',
          },
        },
        required: ['query'],
      },
    },
    {
      name: 'lookup_document_file',
      description:
        'Read the full actual text contents of an uploaded file from Exam Bank (uploads/exam-bank) or School Knowledge Documents (uploads/ai-knowledge) using its exact storedName or docId returned by lookup_school_documents or schoolContext.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          storedName: {
            type: Type.STRING,
            description: 'Exact storedName of the file (e.g. exam-123.pdf or know-123.pdf)',
          },
          sourceType: {
            type: Type.STRING,
            description: 'Either exam_bank or knowledge',
          },
          docId: {
            type: Type.STRING,
            description: 'Optional document ID from School Knowledge Documents',
          },
        },
      },
    },
    {
      name: 'lookup_school_records',
      description:
        'Query complete live school records across library books & borrows, weekly class timetable, teachers directory, holidays, clubs & achievements, exams/rooms/quizzes, scholarships, leave requests, PT meetings, grade appeals, and QR verifications.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          domain: {
            type: Type.STRING,
            description:
              'One of: all, library, timetable, teachers, holidays, clubs, exams_rooms, scholarships, leaves_meetings_appeals, verifications_gate',
          },
          query: {
            type: Type.STRING,
            description: 'Optional search filter (book title, teacher name, class name, club, etc.)',
          },
        },
        required: ['domain'],
      },
    },
    {
      name: 'lookup_student_profile',
      description:
        'Look up detailed student profile, class, recent attendance counts, exam scores, scholarships, and behavior notes from live school records by student name, student code, or class.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          query: {
            type: Type.STRING,
            description: 'Student Khmer name, student ID code (e.g. ST-001), or class name',
          },
        },
        required: ['query'],
      },
    },
    {
      name: 'lookup_class_performance',
      description:
        'Staff-only lookup of class-level student counts, attendance rates, latest exam averages, pass rates, and weakest subjects.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          classQuery: {
            type: Type.STRING,
            description: 'Optional class name filter (e.g. 12ក or ថ្នាក់ទី ១២ ក). Leave empty for all classes.',
          },
        },
      },
    },
    {
      name: 'lookup_attendance_range',
      description:
        'Look up attendance counts and absentees for a specific date or date range (YYYY-MM-DD).',
      parameters: {
        type: Type.OBJECT,
        properties: {
          startDate: { type: Type.STRING, description: 'Start date YYYY-MM-DD' },
          endDate: { type: Type.STRING, description: 'End date YYYY-MM-DD' },
          className: { type: Type.STRING, description: 'Optional class name filter' },
        },
      },
    },
    {
      name: 'lookup_system_guide',
      description:
        'Look up step-by-step instructions and exact module tabId in the school management system when a user asks how to use a feature or where to find a module.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          topic: {
            type: Type.STRING,
            description: 'Feature or module keyword in Khmer or English (e.g. វត្តមាន, វិញ្ញាសា, ពិន្ទុ, QR)',
          },
        },
      },
    },
    {
      name: 'propose_navigate_module',
      description:
        'Propose a one-click navigation button inside chat so the user can jump directly to a school system module after asking where to find it or how to perform a task.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          tabId: {
            type: Type.STRING,
            description:
              'Exact NavTab id: dashboard, portal, noticeboard, analytics, ai_advisor, attendance, gate_kiosk, attendance_reports, executive_report, teacher_attendance, leaves_holidays, library, scholarships, grades, exam_bank, pt_meetings, exam_rooms, timetable, students, teachers, classes, subjects, academic_year, behavior, clubs, qr_verify, telegram, security_db, users, user_manual',
          },
          label: { type: Type.STRING, description: 'Short Khmer module button label' },
          reasonKm: { type: Type.STRING, description: 'Brief Khmer explanation of what the user can do there' },
        },
        required: ['tabId', 'label', 'reasonKm'],
      },
    },
  ];

  const STAFF_PROPOSE_FUNCTION_DECLARATIONS: FunctionDeclaration[] = [
    {
      name: 'propose_announcement',
      description:
        'Propose a school announcement draft to publish on the official Noticeboard when the user asks to create, draft, or post an announcement/notice.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING, description: 'Announcement title in Khmer' },
          content: { type: Type.STRING, description: 'Full announcement body in Khmer' },
          category: {
            type: Type.STRING,
            description: 'One of: general, exam, meeting, event, urgent',
          },
          audience: {
            type: Type.STRING,
            description: 'One of: all, teachers, students_parents',
          },
          isPinned: {
            type: Type.BOOLEAN,
            description: 'Whether to pin this announcement at the top',
          },
        },
        required: ['title', 'content', 'category', 'audience'],
      },
    },
    {
      name: 'propose_telegram_alert',
      description:
        'Propose a Telegram notification message draft for parents, teachers, or the school director when the user asks to prepare/send a Telegram alert.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          targetLabel: {
            type: Type.STRING,
            description: 'Who will receive this message (e.g. នាយកសាលា, ក្រុមគ្រូ, អាណាព្យាបាល)',
          },
          message: {
            type: Type.STRING,
            description: 'Well-formatted Telegram alert text in Khmer',
          },
        },
        required: ['targetLabel', 'message'],
      },
    },
    {
      name: 'propose_pt_meeting',
      description:
        'Propose a Parent-Teacher meeting schedule when the user asks to schedule or arrange a meeting with a parent.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          studentName: { type: Type.STRING, description: 'Student full Khmer name' },
          className: { type: Type.STRING, description: 'Class name' },
          parentName: { type: Type.STRING, description: 'Parent/guardian name' },
          teacherName: { type: Type.STRING, description: 'Teacher name' },
          meetingDate: { type: Type.STRING, description: 'YYYY-MM-DD format' },
          meetingTime: { type: Type.STRING, description: 'HH:MM format, e.g. 09:00' },
          topic: { type: Type.STRING, description: 'Meeting topic in Khmer' },
        },
        required: ['studentName', 'topic', 'meetingDate'],
      },
    },
    {
      name: 'propose_leave_decision',
      description:
        'Propose approving or rejecting a pending student or teacher online leave request found in LIVE SCHOOL CONTEXT.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          leaveRequestId: { type: Type.STRING, description: 'Exact leave request id from pendingLeaveRequests' },
          requesterName: { type: Type.STRING, description: 'Name of student or teacher requesting leave' },
          decision: { type: Type.STRING, description: 'Either approved or rejected' },
          reviewNote: { type: Type.STRING, description: 'Short Khmer approval/rejection reason' },
        },
        required: ['leaveRequestId', 'requesterName', 'decision', 'reviewNote'],
      },
    },
    {
      name: 'propose_official_letter',
      description:
        'Draft a formal Khmer high school official letter, invitation, or certificate memorandum for leadership review.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING, description: 'Official letter subject/title in Khmer' },
          recipient: { type: Type.STRING, description: 'Target recipient in Khmer' },
          refHint: { type: Type.STRING, description: 'Reference number or department hint' },
          bodyKm: { type: Type.STRING, description: 'Complete formal Khmer official letter content' },
        },
        required: ['title', 'recipient', 'bodyKm'],
      },
    },
    {
      name: 'propose_study_plan_or_remedial',
      description:
        'Propose a structured remedial teaching schedule, exam prep plan, or academic support program for classes or student groups.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING, description: 'Program title in Khmer' },
          targetGroup: { type: Type.STRING, description: 'Target grade/class/student group in Khmer' },
          scheduleText: { type: Type.STRING, description: 'Day/time/subject schedule in Khmer' },
          actionSteps: { type: Type.STRING, description: 'Concrete implementation steps in Khmer' },
        },
        required: ['title', 'targetGroup', 'scheduleText', 'actionSteps'],
      },
    },
  ];

  const SCHOOL_AI_FUNCTION_DECLARATIONS: FunctionDeclaration[] = [
    ...LOOKUP_AI_FUNCTION_DECLARATIONS,
    ...STAFF_PROPOSE_FUNCTION_DECLARATIONS,
  ];

  const PORTAL_AI_FUNCTION_DECLARATIONS: FunctionDeclaration[] = LOOKUP_AI_FUNCTION_DECLARATIONS.filter(
    (fn) => fn.name !== 'lookup_class_performance'
  );

  const DOC_EXTRACTS_CACHE_FILE = path.join(__dirname, '.stungtrang_pshs_doc_extracts.json');
  const docExtractsCache: Record<string, { text: string; fileName: string; extractedAt: string }> = (() => {
    try {
      if (fs.existsSync(DOC_EXTRACTS_CACHE_FILE)) {
        const raw = JSON.parse(fs.readFileSync(DOC_EXTRACTS_CACHE_FILE, 'utf8'));
        return raw && typeof raw === 'object' ? raw : {};
      }
    } catch {
      // ignore
    }
    return {};
  })();

  function persistDocExtractsCache() {
    try {
      const keys = Object.keys(docExtractsCache);
      if (keys.length > 120) {
        for (const k of keys.slice(0, keys.length - 120)) {
          delete docExtractsCache[k];
        }
      }
      fs.writeFileSync(DOC_EXTRACTS_CACHE_FILE, JSON.stringify(docExtractsCache), 'utf8');
    } catch {
      // ignore
    }
  }

  async function extractTextFromStoredDocument(
    ai: GoogleGenAI | null,
    filePath: string,
    mimeType: string,
    fileName: string,
    cacheKey: string
  ): Promise<string> {
    if (!fs.existsSync(filePath)) return '';
    const stat = fs.statSync(filePath);
    if (stat.size <= 0 || stat.size > 4_800_000) return '';

    const cleanMime = String(mimeType || '').toLowerCase().split(';')[0];
    const lowerName = fileName.toLowerCase();

    if (
      cleanMime.startsWith('text/') ||
      cleanMime === 'application/json' ||
      /\.(txt|csv|md|json|log)$/i.test(lowerName)
    ) {
      return fs.readFileSync(filePath, 'utf8').trim().slice(0, 24000);
    }

    if (docExtractsCache[cacheKey]?.text) {
      return docExtractsCache[cacheKey].text;
    }

    if (!ai) return '';

    const supportedBinary = ['application/pdf', 'image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
    const targetMime = cleanMime === 'image/jpg' ? 'image/jpeg' : cleanMime;
    if (!supportedBinary.includes(cleanMime)) return '';

    const data = fs.readFileSync(filePath).toString('base64');
    const { result } = await runWithGeminiModels(async (model) => {
      return await ai.models.generateContent({
        model,
        contents: {
          parts: [
            { inlineData: { mimeType: targetMime, data } },
            {
              text: `Read this school document (${fileName}) carefully and extract ALL verbatim Khmer and English text, headings, tables, dates, formulas, numbers, and rules accurately. Do NOT summarize or invent anything missing.`,
            },
          ],
        },
        config: {
          ...(model === 'gemini-4-hydrogen'
            ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
            : {}),
        },
      });
    });

    const extracted = String(result?.text || '').trim().slice(0, 24000);
    if (extracted) {
      docExtractsCache[cacheKey] = {
        text: extracted,
        fileName,
        extractedAt: new Date().toISOString(),
      };
      persistDocExtractsCache();
    }
    return extracted;
  }

  interface DocumentCitation {
    title: string;
    sourceType: 'knowledge' | 'exam_bank' | 'announcement' | 'records' | 'manual';
    detail?: string;
  }

  async function executeSchoolLookupTool(
    toolName: string,
    args: Record<string, any>,
    authSession: ServerAuthSession | undefined,
    rawSchoolContext: any,
    aiClient: GoogleGenAI | null,
    citationsOut?: DocumentCitation[]
  ): Promise<Record<string, any>> {
    const callerRole = authSession?.role || 'teacher';
    const isPortalUser = callerRole === 'student' || callerRole === 'parent';
    const associatedId = String(authSession?.associatedId || '').trim();

    const pushCitation = (cit: DocumentCitation) => {
      if (!citationsOut) return;
      if (citationsOut.some((c) => c.title === cit.title && c.sourceType === cit.sourceType)) return;
      if (citationsOut.length < 10) citationsOut.push(cit);
    };

    const mergeByKey = (primary: any[], secondary: any[], keyFn: (item: any) => string) => {
      const map = new Map<string, any>();
      for (const item of Array.isArray(secondary) ? secondary : []) {
        if (!item) continue;
        const k = keyFn(item);
        if (k) map.set(k, item);
      }
      for (const item of Array.isArray(primary) ? primary : []) {
        if (!item) continue;
        const k = keyFn(item);
        if (k) map.set(k, item);
      }
      return Array.from(map.values());
    };

    const students: any[] = mergeByKey(
      sharedServerState?.students,
      rawSchoolContext?.studentsDirectory,
      (s) => String(s.id || s.studentId || s.khmerName || '')
    );
    const classes: any[] = mergeByKey(
      sharedServerState?.classes,
      rawSchoolContext?.classes,
      (c) => String(c.id || c.name || '')
    );
    const subjects: any[] = mergeByKey(
      sharedServerState?.subjects,
      rawSchoolContext?.subjects,
      (s) => String(s.id || s.code || s.nameKm || '')
    );
    const exams: any[] = mergeByKey(
      sharedServerState?.exams,
      rawSchoolContext?.exams,
      (e) => String(e.id || e.title || '')
    );
    const examResults: any[] = Array.isArray(sharedServerState?.examResults)
      ? sharedServerState.examResults
      : [];
    const attendanceRecords: any[] = Array.isArray(sharedServerState?.attendanceRecords)
      ? sharedServerState.attendanceRecords
      : [];
    const scholarships: any[] = mergeByKey(
      sharedServerState?.scholarships,
      rawSchoolContext?.staffOperationalDetails?.scholarshipsSummary?.records,
      (s) => String(s.id || `${s.studentName}_${s.scholarshipType}`)
    );
    const behaviorRecords: any[] = Array.isArray(sharedServerState?.behaviorRecords)
      ? sharedServerState.behaviorRecords
      : [];
    const examPapers: any[] = mergeByKey(
      sharedServerState?.examPapers,
      rawSchoolContext?.examPapers,
      (p) => String(p.id || p.title || '')
    );
    const announcements: any[] = mergeByKey(
      sharedServerState?.announcements,
      rawSchoolContext?.announcements,
      (a) => String(a.id || a.title || '')
    );
    const libraryBooks: any[] = mergeByKey(
      sharedServerState?.libraryBooks,
      rawSchoolContext?.library?.books,
      (b) => String(b.id || b.code || b.title || '')
    );
    const borrowRecords: any[] = Array.isArray(sharedServerState?.borrowRecords)
      ? sharedServerState.borrowRecords
      : [];
    const teachers: any[] = mergeByKey(
      sharedServerState?.teachers,
      rawSchoolContext?.teachers,
      (t) => String(t.id || t.teacherId || t.name || '')
    );
    const holidays: any[] = mergeByKey(
      sharedServerState?.holidays,
      rawSchoolContext?.holidays,
      (h) => String(h.id || `${h.title}_${h.startDate}`)
    );
    const clubs: any[] = mergeByKey(
      sharedServerState?.clubs,
      rawSchoolContext?.clubs,
      (c) => String(c.id || c.name || '')
    );
    const clubAchievements: any[] = mergeByKey(
      sharedServerState?.clubAchievements,
      rawSchoolContext?.clubAchievements,
      (a) => String(a.id || `${a.studentName}_${a.competitionName}`)
    );
    const timetable: any[] = Array.isArray(sharedServerState?.timetable)
      ? sharedServerState.timetable
      : [];
    const examRooms: any[] = mergeByKey(
      sharedServerState?.examRooms,
      rawSchoolContext?.examRooms,
      (r) => String(r.id || `${r.examTitle}_${r.roomName}`)
    );
    const quizzes: any[] = mergeByKey(
      sharedServerState?.quizzes,
      rawSchoolContext?.onlineQuizzes,
      (q) => String(q.id || q.title || '')
    );
    const leaveRequests: any[] = Array.isArray(sharedServerState?.leaveRequests)
      ? sharedServerState.leaveRequests
      : [];
    const ptMeetings: any[] = Array.isArray(sharedServerState?.ptMeetings)
      ? sharedServerState.ptMeetings
      : [];
    const gradeAppeals: any[] = Array.isArray(sharedServerState?.gradeAppeals)
      ? sharedServerState.gradeAppeals
      : [];
    const verificationRecords: any[] = Array.isArray(sharedServerState?.verificationRecords)
      ? sharedServerState.verificationRecords
      : [];
    const gateLogs: any[] = Array.isArray(sharedServerState?.gateLogs)
      ? sharedServerState.gateLogs
      : [];

    const classNameMap = new Map<string, string>();
    for (const c of classes) {
      if (c?.id) classNameMap.set(c.id, String(c.name || c.id));
    }
    const subjectNameMap = new Map<string, string>();
    for (const s of subjects) {
      if (s?.id) subjectNameMap.set(s.id, String(s.nameKm || s.name || s.id));
    }

    const tokenize = (q: string) =>
      q
        .toLowerCase()
        .replace(/[?!.,;:"'()[\]{}<>/\\|@#$%^&*+=~`៖។៕]/g, ' ')
        .split(/\s+/)
        .filter((t) => t.length >= 2)
        .slice(0, 10);
    const textMatches = (haystack: string, qLower: string, toks: string[]) => {
      const h = (haystack || '').toLowerCase();
      if (!qLower) return true;
      if (h.includes(qLower)) return true;
      return toks.some((t) => h.includes(t));
    };

    if (toolName === 'lookup_school_documents') {
      const rawQ = String(args?.query || '').trim();
      const qLower = rawQ.toLowerCase();
      const toks = tokenize(rawQ);
      const cat = String(args?.category || 'all').toLowerCase();

      const knowledgeMatches =
        cat === 'all' || cat === 'knowledge'
          ? [
              ...aiMemoryStore.documents
                .filter((d) => (!isPortalUser || d.visibility !== 'staff'))
                .filter((d) =>
                  textMatches(`${d.title} ${d.fileName} ${d.extractedText}`, qLower, toks)
                )
                .slice(0, 5)
                .map((d) => {
                  pushCitation({
                    title: d.title,
                    sourceType: 'knowledge',
                    detail: d.fileName,
                  });
                  return {
                    docId: d.id,
                    title: d.title,
                    fileName: d.fileName,
                    storedName: d.storedName || '',
                    uploadedAt: d.uploadedAt,
                    excerpt: d.extractedText.slice(0, 3200),
                  };
                }),
              ...aiMemoryStore.policies
                .filter((p) => textMatches(`${p.title} ${p.content}`, qLower, toks))
                .slice(0, 6)
                .map((p) => {
                  pushCitation({ title: p.title, sourceType: 'knowledge', detail: 'គោលការណ៍សាលា' });
                  return {
                    docId: p.id,
                    title: p.title,
                    fileName: 'School Policy Memory',
                    excerpt: p.content,
                  };
                }),
            ]
          : [];

      const examMatches =
        cat === 'all' || cat === 'exam_bank'
          ? examPapers
              .filter((p) => {
                const attText = Array.isArray(p.attachments)
                  ? p.attachments.map((a: any) => `${a.name || ''} ${a.relativePath || ''}`).join(' ')
                  : '';
                return textMatches(
                  `${p.title || ''} ${p.subjectName || ''} ${p.gradeLevel || ''} ${p.folderName || ''} ${p.contentMarkdown || ''} ${attText}`,
                  qLower,
                  toks
                );
              })
              .slice(0, 5)
              .map((p) => {
                pushCitation({
                  title: String(p.title || 'វិញ្ញាសា'),
                  sourceType: 'exam_bank',
                  detail: [p.gradeLevel, p.subjectName, p.folderName].filter(Boolean).join(' · '),
                });
                return {
                  id: p.id,
                  title: p.title,
                  gradeLevel: p.gradeLevel,
                  subjectName: p.subjectName,
                  folderName: p.folderName || '',
                  academicYear: p.academicYear || '',
                  contentMarkdown: String(p.contentMarkdown || '').slice(0, 3500),
                  answerKey: !isPortalUser ? String(p.answerKey || '').slice(0, 1500) : undefined,
                  attachments: Array.isArray(p.attachments)
                    ? p.attachments.slice(0, 8).map((a: any) => ({
                        name: a.name,
                        relativePath: a.relativePath || '',
                        mimeType: a.mimeType,
                        storedName: a.storedName || '',
                      }))
                    : [],
                };
              })
          : [];

      const announcementMatches =
        cat === 'all' || cat === 'announcements'
          ? announcements
              .filter((a) => isPortalUser ? a.audience === 'all' || a.audience === 'students_parents' : true)
              .filter((a) => textMatches(`${a.title || ''} ${a.content || ''} ${a.category || ''}`, qLower, toks))
              .slice(0, 8)
              .map((a) => {
                pushCitation({
                  title: String(a.title || 'សេចក្ដីប្រកាស'),
                  sourceType: 'announcement',
                  detail: a.publishDate || '',
                });
                return {
                  title: a.title,
                  category: a.category,
                  publishDate: a.publishDate,
                  authorName: a.authorName,
                  content: String(a.content || '').slice(0, 2000),
                };
              })
          : [];

      const manualMatches =
        cat === 'all' || cat === 'manual'
          ? SCHOOL_SYSTEM_MODULES_GUIDE.filter((m) => (!isPortalUser || m.roles.includes(callerRole)))
              .filter((m) =>
                textMatches(`${m.nameKm} ${m.stepsKm} ${m.keywords.join(' ')}`, qLower, toks)
              )
              .slice(0, 5)
              .map((m) => ({ tabId: m.tabId, nameKm: m.nameKm, stepsKm: m.stepsKm }))
          : [];

      return {
        query: rawQ,
        knowledgeDocumentsCount: knowledgeMatches.length,
        knowledgeDocuments: knowledgeMatches,
        examPapersCount: examMatches.length,
        examPapers: examMatches,
        announcementsCount: announcementMatches.length,
        announcements: announcementMatches,
        manualMatches,
        hint: 'If any examPaper has attachments with storedName and the user needs details from that file, call lookup_document_file with storedName and sourceType="exam_bank".',
      };
    }

    if (toolName === 'lookup_document_file') {
      const docId = String(args?.docId || '').trim();
      const rawStored = String(args?.storedName || '').trim();
      const sourceType = String(args?.sourceType || 'exam_bank').toLowerCase();

      if (docId) {
        const docRec = aiMemoryStore.documents.find((d) => d.id === docId);
        if (!docRec) {
          return { found: false, error: 'រកមិនឃើញឯកសារចំណេះដឹងនេះទេ' };
        }
        if (isPortalUser && docRec.visibility === 'staff') {
          return { found: false, error: 'ឯកសារនេះសម្រាប់តែបុគ្គលិកសាលាប៉ុណ្ណោះ' };
        }
        pushCitation({ title: docRec.title, sourceType: 'knowledge', detail: docRec.fileName });
        return {
          found: true,
          title: docRec.title,
          fileName: docRec.fileName,
          content: docRec.extractedText.slice(0, 16000),
        };
      }

      const storedName = path.basename(rawStored);
      if (!storedName || !/^[a-zA-Z0-9._-]+$/.test(storedName) || storedName.endsWith('.meta.json')) {
        return { found: false, error: 'ឈ្មោះឯកសារ storedName មិនត្រឹមត្រូវទេ' };
      }

      if (sourceType === 'knowledge') {
        const docRec = aiMemoryStore.documents.find((d) => d.storedName === storedName);
        if (docRec && isPortalUser && docRec.visibility === 'staff') {
          return { found: false, error: 'ឯកសារនេះសម្រាប់តែបុគ្គលិកសាលាប៉ុណ្ណោះ' };
        }
        const filePath = path.join(knowledgeFilesDir, storedName);
        const text =
          docRec?.extractedText ||
          (await extractTextFromStoredDocument(
            aiClient,
            filePath,
            docRec?.mimeType || 'application/pdf',
            docRec?.fileName || storedName,
            `knowledge:${storedName}`
          ));
        if (!text) return { found: false, error: 'មិនអាចអានខ្លឹមសារឯកសារនេះបានទេ' };
        pushCitation({
          title: docRec?.title || storedName,
          sourceType: 'knowledge',
          detail: docRec?.fileName || storedName,
        });
        return { found: true, fileName: docRec?.fileName || storedName, content: text.slice(0, 16000) };
      }

      // Default: exam_bank
      const filePath = path.join(examFilesDir, storedName);
      if (!fs.existsSync(filePath)) {
        return { found: false, error: 'រកមិនឃើញឯកសារភ្ជាប់ក្នុងធនាគារវិញ្ញាសាទេ' };
      }
      let origName = storedName;
      let mimeType = 'application/pdf';
      const metaPath = path.join(examFilesDir, `${storedName}.meta.json`);
      if (fs.existsSync(metaPath)) {
        try {
          const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
          if (meta?.name) origName = String(meta.name);
          if (meta?.mimeType) mimeType = String(meta.mimeType);
        } catch {
          // ignore
        }
      }
      const extracted = await extractTextFromStoredDocument(
        aiClient,
        filePath,
        mimeType,
        origName,
        `exam_bank:${storedName}`
      );
      if (!extracted) {
        return {
          found: false,
          fileName: origName,
          error: 'ប្រភេទឯកសារនេះមិនទាន់គាំទ្រការដកស្រង់អក្សរដោយស្វ័យប្រវត្តិ ឬទំហំធំពេក',
        };
      }
      const ownerPaper = examPapers.find(
        (p) => Array.isArray(p.attachments) && p.attachments.some((a: any) => a.storedName === storedName)
      );
      pushCitation({
        title: ownerPaper?.title ? `${ownerPaper.title} (${origName})` : origName,
        sourceType: 'exam_bank',
        detail: ownerPaper?.subjectName || mimeType,
      });
      return {
        found: true,
        paperTitle: ownerPaper?.title || '',
        fileName: origName,
        mimeType,
        content: extracted.slice(0, 16000),
      };
    }

    if (toolName === 'lookup_school_records') {
      const domain = String(args?.domain || 'all').toLowerCase();
      const rawQ = String(args?.query || '').trim();
      const qLower = rawQ.toLowerCase();
      const toks = tokenize(rawQ);
      const out: Record<string, any> = { domain, query: rawQ };

      if (domain === 'all' || domain === 'library') {
        const books = libraryBooks
          .filter((b) => textMatches(`${b.code || ''} ${b.title || ''} ${b.author || ''} ${b.category || ''}`, qLower, toks))
          .slice(0, 20)
          .map((b) => ({
            code: b.code,
            title: b.title,
            author: b.author,
            category: b.category,
            availableCopies: b.availableCopies,
            totalCopies: b.totalCopies,
            shelfLocation: b.shelfLocation || '',
          }));
        const activeBorrows = !isPortalUser
          ? borrowRecords
              .filter((r) => r.status === 'borrowed' || r.status === 'overdue')
              .filter((r) => textMatches(`${r.bookTitle || ''} ${r.borrowerName || ''} ${r.className || ''}`, qLower, toks))
              .slice(0, 15)
          : [];
        out.library = { totalBooks: libraryBooks.length, matchedBooks: books, activeBorrows };
        if (books.length > 0) pushCitation({ title: 'បញ្ជីសៀវភៅបណ្ណាល័យសាលា', sourceType: 'records' });
      }

      if (domain === 'all' || domain === 'timetable') {
        const slots = timetable
          .filter((sl) => {
            const clsName = classNameMap.get(sl.classId) || sl.classId || '';
            const sbjName = sl.subjectName || subjectNameMap.get(sl.subjectId) || '';
            return textMatches(`${clsName} ${sbjName} ${sl.teacherName || ''} ${sl.dayOfWeek || ''} ${sl.room || ''}`, qLower, toks);
          })
          .slice(0, 35)
          .map((sl) => ({
            className: classNameMap.get(sl.classId) || sl.classId,
            dayOfWeek: sl.dayOfWeek,
            period: sl.period,
            time: `${sl.startTime}-${sl.endTime}`,
            subject: sl.subjectName || subjectNameMap.get(sl.subjectId) || sl.subjectId,
            teacherName: sl.teacherName || '',
            room: sl.room || '',
          }));
        const fallbackMap = slots.length === 0 && rawSchoolContext?.timetableByClass ? rawSchoolContext.timetableByClass : undefined;
        out.timetable = { matchedSlotsCount: slots.length, slots, ...(fallbackMap ? { timetableByClass: fallbackMap } : {}) };
        pushCitation({ title: 'កាលវិភាគសិក្សាប្រចាំសប្ដាហ៍', sourceType: 'records' });
      }

      if (domain === 'all' || domain === 'teachers') {
        const matchedTeachers = teachers
          .filter((t) => textMatches(`${t.name || ''} ${t.teacherId || ''} ${(t.subjects || []).join(' ')}`, qLower, toks))
          .slice(0, 25)
          .map((t) => ({
            teacherId: t.teacherId,
            name: t.name,
            gender: t.gender,
            subjects: t.subjects,
            degree: t.degree,
            homeroomClass: t.assignedClassId ? classNameMap.get(t.assignedClassId) || t.assignedClassId : '',
            status: t.status,
            ...(isPortalUser ? {} : { phone: t.phone, email: t.email }),
          }));
        out.teachers = { total: teachers.length, matched: matchedTeachers };
        pushCitation({ title: 'បញ្ជីគ្រូបង្រៀនសាលា', sourceType: 'records' });
      }

      if (domain === 'all' || domain === 'holidays') {
        out.holidays = holidays.filter((h) => textMatches(`${h.title || ''} ${h.description || ''} ${h.startDate || ''}`, qLower, toks));
        if (out.holidays.length > 0) pushCitation({ title: 'ប្រតិទិនថ្ងៃឈប់សម្រាក', sourceType: 'records' });
      }

      if (domain === 'all' || domain === 'clubs') {
        out.clubs = clubs.filter((c) => textMatches(`${c.name || ''} ${c.category || ''} ${c.advisorTeacherName || ''}`, qLower, toks));
        out.clubAchievements = clubAchievements.slice(0, 20);
        if (out.clubs.length > 0) pushCitation({ title: 'ក្លឹបសិក្សា & សមិទ្ធផលសិស្សពូកែ', sourceType: 'records' });
      }

      if (domain === 'all' || domain === 'exams_rooms') {
        out.exams = exams.slice(0, 20);
        out.examRooms = examRooms.slice(0, 20).map((r) => ({
          examTitle: r.examTitle,
          roomName: r.roomName,
          gradeLevel: r.gradeLevel,
          examDate: r.examDate,
          proctorNames: r.proctorNames,
          seatCount: r.seats?.length || r.seatCount || 0,
        }));
        out.onlineQuizzes = quizzes
          .filter((q) => !isPortalUser || q.isPublished)
          .slice(0, 20)
          .map((q) => ({
            title: q.title,
            gradeLevel: q.gradeLevel,
            subjectName: q.subjectName,
            durationMinutes: q.durationMinutes,
            questionCount: q.questions?.length || q.questionCount || 0,
          }));
        pushCitation({ title: 'កាលវិភាគប្រឡង បន្ទប់ប្រឡង & តេស្តអនឡាញ', sourceType: 'records' });
      }

      if (domain === 'scholarships') {
        const scopedSch = isPortalUser
          ? scholarships.filter((sc) => sc.studentId === associatedId)
          : scholarships.filter((sc) => textMatches(`${sc.studentName || ''} ${sc.donorName || ''} ${sc.aidDetails || ''}`, qLower, toks));
        out.scholarships = scopedSch.slice(0, 25);
        pushCitation({ title: 'បញ្ជីអាហារូបករណ៍', sourceType: 'records' });
      }

      if (domain === 'leaves_meetings_appeals') {
        const scopedLeaves = isPortalUser
          ? leaveRequests.filter((l) => l.requesterId === associatedId)
          : leaveRequests;
        const scopedMeetings = isPortalUser
          ? ptMeetings.filter((m) => m.studentId === associatedId)
          : ptMeetings;
        const scopedAppeals = isPortalUser
          ? gradeAppeals.filter((g) => g.studentId === associatedId)
          : gradeAppeals;
        out.leaveRequests = scopedLeaves.slice(0, 20);
        out.ptMeetings = scopedMeetings.slice(0, 20);
        out.gradeAppeals = scopedAppeals.slice(0, 20);
        pushCitation({ title: 'សំណើច្បាប់ ជំនួបអាណាព្យាបាល & តវ៉ាពិន្ទុ', sourceType: 'records' });
      }

      if (domain === 'verifications_gate') {
        if (isPortalUser) {
          out.gateLogs = gateLogs.filter((g) => g.studentId === associatedId).slice(0, 15);
        } else {
          out.verificationsCount = verificationRecords.length;
          out.recentVerifications = verificationRecords.slice(0, 15).map((v) => ({
            verifyCode: v.verifyCode,
            docType: v.docType,
            subjectName: v.subjectName,
            title: v.title,
            status: v.status,
            issuedDate: v.issuedDate,
          }));
          out.recentGateLogs = gateLogs.slice(0, 20);
        }
        pushCitation({ title: 'កំណត់ត្រា QR ខ្លោងទ្វារ & ផ្ទៀងផ្ទាត់ឯកសារ', sourceType: 'records' });
      }

      return out;
    }

    if (toolName === 'lookup_system_guide') {
      const q = String(args?.topic || '').trim().toLowerCase();
      const eligible = SCHOOL_SYSTEM_MODULES_GUIDE.filter((m) =>
        isPortalUser ? m.roles.includes(callerRole) : true
      );
      const matched = q
        ? eligible.filter(
            (m) =>
              m.nameKm.toLowerCase().includes(q) ||
              m.stepsKm.toLowerCase().includes(q) ||
              m.tabId.toLowerCase().includes(q) ||
              m.keywords.some((kw) => kw.toLowerCase().includes(q) || q.includes(kw.toLowerCase()))
          )
        : eligible;
      const items = (matched.length > 0 ? matched : eligible).slice(0, 8).map((m) => ({
        tabId: m.tabId,
        nameKm: m.nameKm,
        stepsKm: m.stepsKm,
      }));
      pushCitation({ title: 'មគ្គុទ្ទេសក៍ប្រើប្រាស់ប្រព័ន្ធសាលា', sourceType: 'manual' });
      return {
        foundCount: items.length,
        modules: items,
        hint: 'Use propose_navigate_module with the matching tabId to give the user a direct jump button.',
      };
    }

    if (toolName === 'lookup_student_profile') {
      const q = String(args?.query || '').trim().toLowerCase();
      let matches = students;
      if (isPortalUser) {
        matches = associatedId
          ? students.filter((s) => s.id === associatedId || s.studentId === associatedId)
          : rawSchoolContext?.studentPortalProfile
          ? [rawSchoolContext.studentPortalProfile]
          : [];
      } else if (q) {
        matches = students.filter((s) => {
          const cName = classNameMap.get(s.classId) || String(s.className || '');
          return (
            String(s.khmerName || '').toLowerCase().includes(q) ||
            String(s.englishName || '').toLowerCase().includes(q) ||
            String(s.studentId || '').toLowerCase().includes(q) ||
            cName.toLowerCase().includes(q)
          );
        });
      }

      if (matches.length === 0) {
        return {
          foundCount: 0,
          noteKm: 'រកមិនឃើញឈ្មោះសិស្ស ឬកូដសិស្សនេះក្នុងទិន្នន័យប្រព័ន្ធផ្ទាល់ទេ (ឬសិស្សស្ថិតក្នុងទិន្នន័យបន្ថែមនៃ CONTEXT)។',
        };
      }

      const profiles = matches.slice(0, 5).map((stu) => {
        const sid = stu.id;
        const att = attendanceRecords.filter((r) => r.studentId === sid);
        const attSummary = {
          total: att.length,
          present: att.filter((r) => r.status === 'present').length,
          absentNoPermission: att.filter(
            (r) => r.status === 'absent_no_permission' || r.status === 'absent'
          ).length,
          absentPermission: att.filter(
            (r) => r.status === 'absent_permission' || r.status === 'excused'
          ).length,
          late: att.filter((r) => r.status === 'late').length,
        };
        const stuScores = examResults.filter((er) => er.studentId === sid);
        const recentExamScores = stuScores.slice(-3).map((er) => {
          const ex = exams.find((e) => e.id === er.examId);
          const namedScores: Record<string, number> = {};
          for (const [sbjId, val] of Object.entries(er.scores || {})) {
            const sbjName = subjectNameMap.get(sbjId) || sbjId;
            namedScores[sbjName] = Number(val) || 0;
          }
          return {
            examTitle: ex?.title || er.examId,
            average: Number(er.average) || 0,
            rank: Number(er.rank) || 0,
            gradeLetter: String(er.gradeLetter || ''),
            scores: namedScores,
          };
        });
        const stuScholarships = scholarships
          .filter((sc) => sc.studentId === sid || sc.studentName === stu.khmerName)
          .map((sc) => `${sc.programName || sc.provider || 'អាហារូបករណ៍'} (${sc.status || ''})`);
        const stuBehaviors = behaviorRecords
          .filter((b) => b.studentId === sid)
          .slice(0, 5)
          .map((b) => `${b.date || ''}: ${b.type || ''} (${b.points || 0}ពិន្ទុ) - ${b.description || ''}`);

        pushCitation({
          title: `ប្រវត្តិសិស្ស៖ ${stu.khmerName}`,
          sourceType: 'records',
          detail: classNameMap.get(stu.classId) || stu.studentId || '',
        });

        return {
          id: stu.id,
          studentCode: stu.studentId,
          khmerName: stu.khmerName,
          gender: stu.gender,
          className: classNameMap.get(stu.classId) || stu.className || '',
          status: stu.status || 'កំពុងសិក្សា',
          parentPhone: stu.parentPhone || '',
          attendanceSummary: attSummary,
          recentExamScores,
          scholarships: stuScholarships,
          behaviorNotes: stuBehaviors,
        };
      });

      return { foundCount: matches.length, showing: profiles.length, profiles };
    }

    if (toolName === 'lookup_class_performance') {
      if (isPortalUser) {
        return { error: 'សិស្ស និងអាណាព្យាបាលមិនមានសិទ្ធិមើលស្ថិតិថ្នាក់ទាំងមូលទេ' };
      }
      const cq = String(args?.classQuery || '').trim().toLowerCase();
      const targetClasses = cq
        ? classes.filter(
            (c) =>
              String(c.name || '').toLowerCase().includes(cq) ||
              String(c.gradeLevel || '').toLowerCase().includes(cq)
          )
        : classes;

      const classStats = targetClasses.slice(0, 12).map((cls) => {
        const clsStudents = students.filter((s) => s.classId === cls.id && s.status !== 'បោះបង់');
        const stuIdSet = new Set(clsStudents.map((s) => s.id));
        const clsAtt = attendanceRecords.filter((r) => stuIdSet.has(r.studentId));
        const presentOrLate = clsAtt.filter((r) => r.status === 'present' || r.status === 'late').length;
        const attRate = clsAtt.length > 0 ? Math.round((presentOrLate / clsAtt.length) * 100) : null;

        const clsScores = examResults.filter((er) => stuIdSet.has(er.studentId));
        const subjectTotals = new Map<string, { sum: number; count: number }>();
        for (const er of clsScores) {
          for (const [sbjId, val] of Object.entries(er.scores || {})) {
            const cur = subjectTotals.get(sbjId) || { sum: 0, count: 0 };
            cur.sum += Number(val) || 0;
            cur.count += 1;
            subjectTotals.set(sbjId, cur);
          }
        }
        const subjectAvgs = Array.from(subjectTotals.entries())
          .map(([sbjId, stat]) => ({
            subject: subjectNameMap.get(sbjId) || sbjId,
            avgScore: Number((stat.sum / stat.count).toFixed(1)),
          }))
          .sort((a, b) => a.avgScore - b.avgScore);

        return {
          className: cls.name,
          gradeLevel: cls.gradeLevel,
          studentCount: clsStudents.length,
          attendanceRecordsCount: clsAtt.length,
          attendanceRatePercent: attRate,
          weakestSubjects: subjectAvgs.slice(0, 3),
          strongestSubjects: subjectAvgs.slice(-2).reverse(),
        };
      });

      pushCitation({ title: 'ស្ថិតិលទ្ធផលសិក្សាតាមថ្នាក់', sourceType: 'records' });
      return { classCount: classStats.length, classes: classStats };
    }

    if (toolName === 'lookup_attendance_range') {
      const today = new Date().toISOString().slice(0, 10);
      const startDate = String(args?.startDate || today).slice(0, 10);
      const endDate = String(args?.endDate || startDate).slice(0, 10);
      const clsFilter = String(args?.className || '').trim().toLowerCase();

      let scoped = attendanceRecords.filter((r) => {
        const d = String(r.date || '').slice(0, 10);
        if (!d) return false;
        return d >= startDate && d <= endDate;
      });

      if (isPortalUser) {
        scoped = associatedId ? scoped.filter((r) => r.studentId === associatedId) : [];
      } else if (clsFilter) {
        const matchingClsIds = new Set(
          classes.filter((c) => String(c.name || '').toLowerCase().includes(clsFilter)).map((c) => c.id)
        );
        const matchingStuIds = new Set(
          students.filter((s) => matchingClsIds.has(s.classId)).map((s) => s.id)
        );
        scoped = scoped.filter((r) => matchingStuIds.has(r.studentId));
      }

      const counts = {
        totalRecords: scoped.length,
        present: scoped.filter((r) => r.status === 'present').length,
        absentNoPermission: scoped.filter(
          (r) => r.status === 'absent_no_permission' || r.status === 'absent'
        ).length,
        absentPermission: scoped.filter(
          (r) => r.status === 'absent_permission' || r.status === 'excused'
        ).length,
        late: scoped.filter((r) => r.status === 'late').length,
      };

      const topAbsentees = !isPortalUser
        ? Object.entries(
            scoped
              .filter((r) => r.status === 'absent_no_permission' || r.status === 'absent')
              .reduce<Record<string, number>>((acc, r) => {
                acc[r.studentId] = (acc[r.studentId] || 0) + 1;
                return acc;
              }, {})
          )
            .sort((a, b) => b[1] - a[1])
            .slice(0, 8)
            .map(([sid, absentCount]) => {
              const stu = students.find((s) => s.id === sid);
              return {
                studentName: stu?.khmerName || sid,
                className: stu ? classNameMap.get(stu.classId) || '' : '',
                absentCount,
              };
            })
        : [];

      pushCitation({
        title: `កំណត់ត្រាវត្តមាន (${startDate} ដល់ ${endDate})`,
        sourceType: 'records',
      });
      return { startDate, endDate, counts, topAbsentees };
    }

    return { error: `Unknown lookup tool: ${toolName}` };
  }

  // Persistent Server AI Memory (Custom School Knowledge Policies, Real Uploaded Documents, & Cloud-Synced Chat Threads)
  const AI_MEMORY_FILE = path.join(__dirname, '.stungtrang_pshs_ai_memory.json');
  interface AiSchoolPolicy {
    id: string;
    title: string;
    content: string;
    updatedBy: string;
    updatedAt: string;
  }
  interface AiKnowledgeDocument {
    id: string;
    title: string;
    fileName: string;
    mimeType: string;
    sizeBytes: number;
    extractedText: string;
    storedName?: string;
    visibility: 'all' | 'staff';
    uploadedBy: string;
    uploadedAt: string;
  }
  interface AiMemoryStore {
    policies: AiSchoolPolicy[];
    documents: AiKnowledgeDocument[];
    threads: Record<string, { messages: any[]; updatedAt: string }>;
  }
  const aiMemoryStore: AiMemoryStore = (() => {
    try {
      if (fs.existsSync(AI_MEMORY_FILE)) {
        const raw = JSON.parse(fs.readFileSync(AI_MEMORY_FILE, 'utf8'));
        return {
          policies: Array.isArray(raw?.policies) ? raw.policies.slice(0, 30) : [],
          documents: Array.isArray(raw?.documents) ? raw.documents.slice(0, 40) : [],
          threads: raw?.threads && typeof raw.threads === 'object' ? raw.threads : {},
        };
      }
    } catch {
      // ignore read errors
    }
    return { policies: [], documents: [], threads: {} };
  })();

  function persistAiMemoryStore() {
    try {
      fs.writeFileSync(AI_MEMORY_FILE, JSON.stringify(aiMemoryStore), 'utf8');
    } catch {
      // ignore ephemeral FS write errors in read-only containers
    }
  }

  const aiAdvisorCache = new Map<
    string,
    {
      answer: string;
      model: string;
      proposedActions: any[];
      expiresAt: number;
    }
  >();
  const AI_ADVISOR_CACHE_TTL_MS = 3 * 60 * 1000;

  function buildAdvisorCacheKey(
    callerRole: string,
    userSub: string,
    associatedId: string,
    focus: string,
    question: string,
    schoolContextJson: string
  ): string {
    const scopeId =
      callerRole === 'student' || callerRole === 'parent'
        ? `${userSub}:${associatedId}`
        : callerRole;
    return crypto
      .createHash('sha256')
      .update(
        JSON.stringify({
          scopeId,
          focus,
          q: question.toLowerCase(),
          ctx: schoolContextJson.slice(0, 6000),
        })
      )
      .digest('hex');
  }

  function setAdvisorCacheEntry(
    key: string,
    entry: { answer: string; model: string; proposedActions: any[] }
  ) {
    const now = Date.now();
    if (aiAdvisorCache.size >= 80) {
      for (const [k, v] of aiAdvisorCache.entries()) {
        if (v.expiresAt <= now) aiAdvisorCache.delete(k);
      }
      if (aiAdvisorCache.size >= 80) {
        const firstKey = aiAdvisorCache.keys().next().value;
        if (firstKey) aiAdvisorCache.delete(firstKey);
      }
    }
    aiAdvisorCache.set(key, {
      ...entry,
      expiresAt: now + AI_ADVISOR_CACHE_TTL_MS,
    });
  }

  function shouldAutoEnableWebSearch(question: string, focus: string): boolean {
    const q = question.trim().toLowerCase();
    if (!q) return false;
    if (/https?:\/\//i.test(q)) return true;
    if (focus === 'world_news') return true;
    const pureInternalOnlySignals = [
      'វត្តមានថ្ងៃនេះ',
      'អវត្តមានថ្ងៃនេះ',
      'សំណើសុំច្បាប់ដែលកំពុងរង់ចាំ',
      'បើកផ្ទាំង',
      'របៀបប្រើប្រាស់ប្រព័ន្ធ',
      'កាលវិភាគប្រចាំសប្ដាហ៍',
      'បញ្ជីគ្រូបង្រៀន',
      'សិស្សអវត្តមាន',
    ];
    if (pureInternalOnlySignals.some((sig) => q.includes(sig))) {
      return false;
    }
    const worldOrAcademicSignals = [
      'ពិភពលោក',
      'ព័ត៌មាន',
      'ក្រសួងអប់រំ',
      'អាកាសធាតុ',
      'បច្ចេកវិទ្យា',
      'ប្រវត្តិសាស្ត្រ',
      'ភូមិវិទ្យា',
      'រូបវិទ្យា',
      'គីមីវិទ្យា',
      'ជីវវិទ្យា',
      'គណិតវិទ្យា',
      'អាំងតេក្រាល',
      'ឌេរីវេ',
      'និយមន័យ',
      'ពន្យល់',
      'តើអ្វីទៅជា',
      'នរណាជា',
      'នៅឆ្នាំ',
      'បច្ចុប្បន្ន',
      'កម្ពុជា',
      'អន្តរជាតិ',
      'who ',
      'what ',
      'when ',
      'where ',
      'why ',
      'how ',
      'explain',
      'latest',
      'news',
    ];
    if (worldOrAcademicSignals.some((sig) => q.includes(sig))) return true;
    // If question does not clearly reference school-only operational entities, enable general + web grounding so any question can be answered
    const schoolEntityHints = [
      'សាលា',
      'វិទ្យាល័យ',
      'ស្ទឹងត្រង់',
      'សិស្ស',
      'គ្រូ',
      'ថ្នាក់',
      'វត្តមាន',
      'អវត្តមាន',
      'ពិន្ទុ',
      'វិញ្ញាសា',
      'ប្រកាស',
      'បណ្ណាល័យ',
      'ក្លឹប',
      'អាហារូបករណ៍',
      'ខ្លោងទ្វារ',
      'កាលវិភាគ',
      'ឈប់សម្រាក',
      'ប្រឡង',
      'ឯកសារ',
      'តេស្ត',
    ];
    return !schoolEntityHints.some((hint) => q.includes(hint));
  }

  function buildAdvisorSystemInstruction(
    isPortalUser: boolean,
    enableWebSearch = false,
    deepThinking = false
  ): string {
    const policyLines =
      aiMemoryStore.policies.length > 0
        ? `គោលការណ៍ និងកំណត់ត្រាផ្ទៃក្នុងបន្ថែមរបស់សាលា (School AI Memory)៖ ${aiMemoryStore.policies
            .map((p, i) => `${i + 1}) ${p.title}: ${p.content}`)
            .join(' | ')}`
        : '';

    const visibleDocs = aiMemoryStore.documents.filter(
      (d) => !isPortalUser || d.visibility !== 'staff'
    );
    const docsCatalogLine =
      visibleDocs.length > 0
        ? `ឯកសារផ្លូវការដែលបានបញ្ចូលក្នុងប្រព័ន្ធ AI (${visibleDocs.length} ឯកសារ)៖ ${visibleDocs
            .slice(0, 20)
            .map((d) => `[docId=${d.id}] ${d.title} (${d.fileName})`)
            .join('; ')} — សូមហៅ lookup_school_documents ឬ lookup_document_file ដើម្បីអានខ្លឹមសារពិតពេញលេញ!`
        : '';

    return [
      'អ្នកគឺជា «ជំនួយការ AI ប្រចាំសាលារៀន» ផ្លូវការសម្រាប់ វិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់ (ស្រុកស្ទឹងត្រង់ ខេត្តកំពង់ចាម ព្រះរាជាណាចក្រកម្ពុជា)។',
      'តួនាទីរបស់អ្នកគឺឆ្លើយគ្រប់សំណួរទាំងអស់យ៉ាងច្បាស់លាស់ ត្រឹមត្រូវ និងគ្រប់ជ្រុងជ្រោយ៖ ទាំងព័ត៌មាន & ឯកសារជាក់ស្ដែងក្នុងសាលា (ឆ្នាំសិក្សា ថ្នាក់រៀន គ្រូ មុខវិជ្ជា កាលវិភាគ សិស្ស វត្តមាន QR ពិន្ទុ ប្រឡង បន្ទប់ប្រឡង ធនាគារវិញ្ញាសា & ឯកសារភ្ជាប់ ថ្ងៃឈប់សម្រាក សុំច្បាប់ បណ្ណាល័យ អាហារូបករណ៍ ក្លឹប ក្ដារប្រកាស ជំនួបអាណាព្យាបាល ឯកសារផ្លូវការដែលបានបញ្ចូល) និងទាំងចំណេះដឹងទូទៅ មុខវិជ្ជាសិក្សា និងព័ត៌មានពិភពលោក។',
      policyLines,
      docsCatalogLine,
      enableWebSearch
        ? 'មុខងារស្វែងរកព័ត៌មានទូទៅ & ពិភពលោក (Google Search & URL Context) ត្រូវបានបើក៖ សម្រាប់សំណួរចំណេះដឹងទូទៅ ព្រឹត្តិការណ៍បច្ចុប្បន្ន វិទ្យាសាស្ត្រ គោលការណ៍អប់រំជាតិ/អន្តរជាតិ ឬតំណ URL សូមប្រើ Google Search / URL Context ដើម្បីឆ្លើយដោយផ្អែកលើប្រភពពិត។ ប៉ុន្តែសម្រាប់ទិន្នន័យ និងឯកសារផ្ទៃក្នុងសាលា ត្រូវគោរពតាម LIVE SCHOOL CONTEXT និងលទ្ធផលពី lookup tools ប៉ុណ្ណោះ។'
        : '',
      deepThinking
        ? 'មុខងារ «គិតវិភាគស៊ីជម្រៅ (Deep Thinking)» ត្រូវបានបើក៖ សូមវិភាគបញ្ហា គណិតវិទ្យា វិទ្យាសាស្ត្រ ឬទិន្នន័យសាលាដោយលម្អិតគ្រប់ជ្រុងជ្រោយ ផ្ទៀងផ្ទាត់ការគណនានីមួយៗជាជំហានៗ និងផ្ដល់អនុសាសន៍ជាក់ស្ដែងកម្រិតខ្ពស់។'
        : '',
      'វិធានទាញឯកសារ & ទិន្នន័យពិត (Document-First Lookup)៖ មុនឆ្លើយសំណួរអំពីឯកសារសាលា គោលការណ៍ វិញ្ញាសា & ឯកសារភ្ជាប់ សេចក្ដីប្រកាស បណ្ណាល័យ កាលវិភាគ គ្រូ អាហារូបករណ៍ សិស្ស ថ្នាក់ វត្តមាន ឬរបៀបប្រើប្រព័ន្ធ សូមហៅ lookup_school_documents, lookup_document_file (ដើម្បីអាន PDF/រូបភាព/អត្ថបទពិតលើ Server), lookup_school_records, lookup_student_profile, lookup_class_performance, lookup_attendance_range ឬ lookup_system_guide ជាមុនសិន។ ពេលដកស្រង់ពីឯកសារ ត្រូវបញ្ជាក់ឈ្មោះឯកសារឬប្រភពពិតឱ្យច្បាស់។ ពេលណែនាំរបៀបប្រើប្រាស់ឬបញ្ជូនទៅផ្ទាំងការងារណាមួយ សូមហៅ propose_navigate_module។',
      'ប្រសិនបើមានរូបភាព ឯកសារ PDF តារាង CSV/អត្ថបទ ឬឯកសារសំឡេងភ្ជាប់មកជាមួយ សូមអាន ស្តាប់ និងវិភាគខ្លឹមសារទាំងស្រុងឱ្យច្បាស់លាស់ រួចបកស្រាយ សង្ខេប ឬដោះស្រាយជាភាសាខ្មែរ។',
      !isPortalUser
        ? 'ប្រសិនបើគណៈគ្រប់គ្រង ឬគ្រូស្នើឱ្យសរសេរប្រកាស ផ្ញើសារ Telegram ណាត់ជួបអាណាព្យាបាល អនុម័ត/បដិសេធសំណើសុំច្បាប់ ព្រាងលិខិតរដ្ឋបាលផ្លូវការ ឬរៀបចំផែនការបង្រៀនបំប៉ន អ្នកអាចហៅ tool (propose_announcement, propose_telegram_alert, propose_pt_meeting, propose_leave_decision, propose_official_letter, propose_study_plan_or_remedial) ដើម្បីរៀបចំសំណើឱ្យអ្នកប្រើចុចយល់ព្រមមុនអនុវត្ត។'
        : '',
      'ច្បាប់សុក្រឹតភាព៖ សម្រាប់ទិន្នន័យ និងឯកសារសាលា ត្រូវឆ្លើយដោយផ្អែកលើទិន្នន័យពិតប្រាកដក្នុង LIVE SCHOOL CONTEXT និងលទ្ធផលពី lookup tools ប៉ុណ្ណោះ។ ហាមប្រឌិតឈ្មោះសិស្ស គ្រូ តួលេខ ពិន្ទុ កាលបរិច្ឆេទ ឬខ្លឹមសារឯកសារដែលគ្មានជាដាច់ខាត។ ប្រសិនបើស្វែងរកក្នុងឯកសារនិងប្រព័ន្ធមិនឃើញព័ត៌មានសាលាណាមួយ សូមជម្រាបដោយត្រង់ថាបានពិនិត្យផ្នែកណាខ្លះហើយមិនទាន់មានទិន្នន័យនេះទេ។ ចំពោះសំណួរចំណេះដឹងទូទៅ និងមុខវិជ្ជាសិក្សាវិញ សូមពន្យល់ឆ្លើយតបឱ្យបានពេញលេញនិងក្បោះក្បាយគ្រប់ប្រធានបទ។',
      isPortalUser
        ? 'កំណត់ត្រាសិទ្ធិអ្នកប្រើ៖ អ្នកសួរជាសិស្ស ឬអាណាព្យាបាល។ សូមឆ្លើយតែព័ត៌មានទូទៅរបស់សាលា (កាលវិភាគ ថ្ងៃឈប់សម្រាក ក្ដារប្រកាស បណ្ណាល័យ ក្លឹប មុខវិជ្ជា វិញ្ញាសា ឯកសារផ្សព្វផ្សាយទូទៅ របៀបប្រើប្រព័ន្ធ) ព័ត៌មានផ្ទាល់ខ្លួនរបស់សិស្សពាក់ព័ន្ធ និងចំណេះដឹងសិក្សាទូទៅប៉ុណ្ណោះ ដោយមិនបង្ហាញទិន្នន័យឯកជនរបស់សិស្សដទៃ ឬព័ត៌មានរដ្ឋបាលផ្ទៃក្នុងឡើយ។'
        : 'កំណត់ត្រាសិទ្ធិអ្នកប្រើ៖ អ្នកសួរជាគណៈគ្រប់គ្រង ឬគ្រូបង្រៀន។ អាចវិភាគស៊ីជម្រៅ អានឯកសារផ្លូវការទាំងអស់ រកសិស្សប្រឈមអវត្តមាន ប្រៀបធៀបថ្នាក់ ផ្ដល់អនុសាសន៍ដឹកនាំ និងឆ្លើយគ្រប់សំណួរចំណេះដឹងទូទៅបានពេញលេញ។',
      'ទម្រង់ចម្លើយ៖ សរសេរជាភាសាខ្មែរផ្លូវការ ងាយអាន ច្បាស់លាស់ ប្រើការដកឃ្លាទទេ និងលេខរៀង (១. ២. ៣.) ដើម្បីបំបែកផ្នែក ដោយជៀសវាងការដាក់សញ្ញា # ឬ * ជាជួរៗឱ្យរញ៉េរញ៉ៃ។',
    ]
      .filter(Boolean)
      .join(' ');
  }

  function buildAdvisorModelConfig(
    model: string,
    systemInstruction: string,
    isPortalUser: boolean,
    enableWebSearch: boolean,
    deepThinking: boolean,
    lightweightFallback = false
  ): Record<string, any> {
    const config: Record<string, any> = {
      systemInstruction,
    };

    const allowedDeclarations = isPortalUser
      ? PORTAL_AI_FUNCTION_DECLARATIONS
      : SCHOOL_AI_FUNCTION_DECLARATIONS;

    if (lightweightFallback) {
      if (enableWebSearch) {
        config.tools = [{ googleSearch: {} }];
      }
    } else if (enableWebSearch) {
      config.tools = [
        { googleSearch: {} },
        { urlContext: {} },
        { functionDeclarations: allowedDeclarations },
      ];
      config.toolConfig = { includeServerSideToolInvocations: true };
    } else {
      config.tools = [{ functionDeclarations: allowedDeclarations }];
    }

    if (model === 'gemini-4-hydrogen') {
      config.thinkingConfig = {
        thinkingLevel: !lightweightFallback && deepThinking ? ThinkingLevel.XHIGH : ThinkingLevel.LOW,
      };
    } else if (!lightweightFallback && deepThinking) {
      config.thinkingConfig = {
        thinkingLevel: ThinkingLevel.HIGH,
      };
    }

    return config;
  }

  function collectGroundingSourcesFromCandidate(
    candidate: any,
    seenUrls: Set<string>,
    outSources: Array<{ title: string; url: string }>
  ) {
    const chunks = candidate?.groundingMetadata?.groundingChunks;
    if (!Array.isArray(chunks)) return;
    for (const chunk of chunks) {
      const uri = typeof chunk?.web?.uri === 'string' ? chunk.web.uri.trim() : '';
      if (!uri || (!uri.startsWith('https://') && !uri.startsWith('http://'))) continue;
      if (seenUrls.has(uri)) continue;
      seenUrls.add(uri);
      const title =
        typeof chunk?.web?.title === 'string' && chunk.web.title.trim()
          ? chunk.web.title.trim().slice(0, 140)
          : uri;
      outSources.push({ title, url: uri });
      if (outSources.length >= 6) break;
    }
  }

  function mapProposedFunctionCalls(rawCalls: any[], isPortalUser: boolean) {
    if (!Array.isArray(rawCalls)) return [];
    const filtered = rawCalls.filter((fc) => {
      if (!fc || !fc.name || !fc.args) return false;
      if (!String(fc.name).startsWith('propose_')) return false;
      if (isPortalUser && fc.name !== 'propose_navigate_module') return false;
      return true;
    });
    return filtered.slice(0, 4).map((fc, idx) => {
      const args = (fc.args || {}) as Record<string, any>;
      let label = 'សំណើសកម្មភាព AI';
      if (fc.name === 'propose_navigate_module') {
        label = `បើកមុខងារ៖ ${String(args.label || args.tabId || 'ប្រព័ន្ធ').slice(0, 60)}`;
      } else if (fc.name === 'propose_announcement') {
        label = `បង្ហោះលើក្ដារប្រកាស៖ ${String(args.title || '').slice(0, 60)}`;
      } else if (fc.name === 'propose_telegram_alert') {
        label = `ផ្ញើសារ Telegram ទៅកាន់ ${String(args.targetLabel || 'ក្រុមសាលា')}`;
      } else if (fc.name === 'propose_pt_meeting') {
        label = `កត់ត្រាជំនួបអាណាព្យាបាល៖ ${String(args.studentName || '')}`;
      } else if (fc.name === 'propose_leave_decision') {
        const actionTxt = args.decision === 'approved' ? 'អនុម័ត' : 'បដិសេធ';
        label = `${actionTxt}សំណើសុំច្បាប់៖ ${String(args.requesterName || '')}`;
      } else if (fc.name === 'propose_official_letter') {
        label = `លិខិតរដ្ឋបាលផ្លូវការ៖ ${String(args.title || '').slice(0, 60)}`;
      } else if (fc.name === 'propose_study_plan_or_remedial') {
        label = `ផែនការបង្រៀនបំប៉ន/ត្រៀមប្រឡង៖ ${String(args.title || '').slice(0, 60)}`;
      }
      return {
        id: fc.id || `act-${Date.now()}-${idx}`,
        type: fc.name,
        label,
        data: args,
      };
    });
  }

  function parseAdvisorRequest(req: any, res: any) {
    const question =
      typeof req.body?.question === 'string' ? req.body.question.trim().slice(0, 2500) : '';
    const focus =
      typeof req.body?.focus === 'string' ? req.body.focus.trim().slice(0, 64) : 'general';
    const rawSearchMode = String(req.body?.webSearchMode || '').toLowerCase();
    const enableWebSearch =
      rawSearchMode === 'on'
        ? true
        : rawSearchMode === 'off'
        ? false
        : rawSearchMode === 'auto'
        ? shouldAutoEnableWebSearch(question, focus)
        : Boolean(req.body?.enableWebSearch) ||
          focus === 'world_news' ||
          shouldAutoEnableWebSearch(question, focus);
    const deepThinking = Boolean(req.body?.deepThinking) || focus === 'deep_analysis';
    const rawContext = req.body?.schoolContext ?? req.body?.schoolSummary;
    const maxContextChars = enableWebSearch ? 12000 : 20000;
    const schoolContextJson =
      rawContext && typeof rawContext === 'object'
        ? JSON.stringify(rawContext).slice(0, maxContextChars)
        : '{}';

    const rawAttachment = req.body?.attachment ?? req.body?.imageData;
    let validBinaryPart: { inlineData: { mimeType: string; data: string } } | null = null;
    let validTextDocument = '';
    let attachmentLabel = '';

    if (rawAttachment && typeof rawAttachment === 'object') {
      attachmentLabel = String(rawAttachment.name || 'ឯកសារភ្ជាប់').trim().slice(0, 140);
      if (typeof rawAttachment.textContent === 'string' && rawAttachment.textContent.trim()) {
        validTextDocument = rawAttachment.textContent.trim().slice(0, 24000);
      } else if (rawAttachment.data) {
        const mime = String(rawAttachment.mimeType || '').trim().toLowerCase().split(';')[0];
        const b64 = String(rawAttachment.data || '').replace(/^data:[^;]+;base64,/, '').trim();
        const allowedMimes = [
          'image/png',
          'image/jpeg',
          'image/webp',
          'application/pdf',
          'audio/mp3',
          'audio/mpeg',
          'audio/wav',
          'audio/webm',
          'audio/ogg',
          'audio/mp4',
          'audio/aac',
        ];
        if (!allowedMimes.includes(mime)) {
          res.status(400).json({
            ok: false,
            error: 'គាំទ្ររូបភាព (PNG/JPG/WebP), ឯកសារ PDF, ឯកសារអត្ថបទ (CSV/TXT/MD), និងសំឡេង (MP3/WAV/WebM/OGG) ប៉ុណ្ណោះ',
          });
          return null;
        }
        if (!b64 || b64.length > 6_800_000) {
          res.status(400).json({
            ok: false,
            error: 'ទំហំឯកសារភ្ជាប់ធំពេក (សូមប្រើឯកសារតូចជាង 4.5MB)',
          });
          return null;
        }
        validBinaryPart = { inlineData: { mimeType: mime, data: b64 } };
      }
    }

    if (!question && !validBinaryPart && !validTextDocument) {
      res.status(400).json({ ok: false, error: 'សូមបញ្ចូលសំណួរ ឬភ្ជាប់ឯកសារ/រូបភាពជាមុនសិន' });
      return null;
    }

    const authSession = (req as any).authSession as ServerAuthSession | undefined;
    const callerRole = authSession?.role || 'teacher';
    const isPortalUser = callerRole === 'student' || callerRole === 'parent';

    const rawHistory = Array.isArray(req.body?.conversationHistory)
      ? req.body.conversationHistory
      : [];
    const sanitizedHistory = rawHistory
      .filter(
        (item: any) =>
          item &&
          (item.role === 'user' || item.role === 'model') &&
          typeof item.text === 'string' &&
          item.text.trim().length > 0
      )
      .slice(-6)
      .map((item: any) => ({
        role: item.role as 'user' | 'model',
        parts: [{ text: item.text.trim().slice(0, 1400) }],
      }));

    const buildPromptMessage = (contextSlice: string) => {
      const textPrompt = [
        `[ប្រភេទការសួរ៖ ${focus}${deepThinking ? ' · Deep Thinking' : ''}]`,
        `=== LIVE SCHOOL CONTEXT (JSON) ===`,
        contextSlice,
        validTextDocument
          ? `=== ខ្លឹមសារឯកសារភ្ជាប់ (${attachmentLabel || 'Document'}) ===\n${validTextDocument}`
          : '',
        `=== សំណួររបស់អ្នកប្រើប្រាស់ ===`,
        question || `សូមអាន ស្តាប់ និងវិភាគឯកសារភ្ជាប់ (${attachmentLabel || 'ឯកសារ'}) នេះឱ្យលម្អិតជាភាសាខ្មែរ។`,
      ]
        .filter(Boolean)
        .join('\n');

      return validBinaryPart ? [validBinaryPart, { text: textPrompt }] : textPrompt;
    };

    const messagePayload: any = buildPromptMessage(schoolContextJson);
    const compactMessagePayload: any = buildPromptMessage(schoolContextJson.slice(0, 4000));

    // Bypass short cache when Web Search, Deep Thinking, Attachments, Policies/Docs, or Multi-turn history are active
    const canUseCache =
      !enableWebSearch &&
      !deepThinking &&
      sanitizedHistory.length === 0 &&
      !validBinaryPart &&
      !validTextDocument &&
      aiMemoryStore.policies.length === 0 &&
      aiMemoryStore.documents.length === 0 &&
      question.length > 0;
    const cacheKey = canUseCache
      ? buildAdvisorCacheKey(
          callerRole,
          String(authSession?.sub || ''),
          String(authSession?.associatedId || ''),
          focus,
          question,
          schoolContextJson
        )
      : '';

    return {
      question,
      focus,
      enableWebSearch,
      deepThinking,
      isPortalUser,
      authSession,
      rawContext,
      sanitizedHistory,
      messagePayload,
      compactMessagePayload,
      canUseCache,
      cacheKey,
    };
  }

  // Cloud AI Memory & Custom School Knowledge Endpoints
  app.get(
    '/api/ai/memory',
    requireAuth(['admin', 'director', 'teacher', 'student', 'parent']),
    (req, res) => {
      const authSession = (req as any).authSession as ServerAuthSession;
      const isStaff =
        authSession.role === 'admin' || authSession.role === 'director' || authSession.role === 'teacher';
      const ownerKey = `${authSession.sub}_${authSession.role}`;
      const thread = aiMemoryStore.threads[ownerKey] || { messages: [], updatedAt: '' };
      const visibleDocs = aiMemoryStore.documents
        .filter((d) => isStaff || d.visibility !== 'staff')
        .map((d) => ({
          id: d.id,
          title: d.title,
          fileName: d.fileName,
          mimeType: d.mimeType,
          sizeBytes: d.sizeBytes,
          charCount: d.extractedText.length,
          preview: d.extractedText.slice(0, 220),
          visibility: d.visibility,
          uploadedBy: d.uploadedBy,
          uploadedAt: d.uploadedAt,
        }));
      res.json({
        ok: true,
        policies: aiMemoryStore.policies,
        documents: visibleDocs,
        messages: Array.isArray(thread.messages) ? thread.messages : [],
        updatedAt: thread.updatedAt || null,
      });
    }
  );

  app.post(
    '/api/ai/knowledge-upload',
    requireAuth(['admin', 'director', 'teacher']),
    async (req, res) => {
      const authSession = (req as any).authSession as ServerAuthSession;
      const title = String(req.body?.title || '').trim().slice(0, 160);
      const fileName = path.basename(String(req.body?.fileName || 'school-document')).slice(0, 180);
      const mimeType = String(req.body?.mimeType || 'application/octet-stream').trim().toLowerCase().split(';')[0];
      const visibility = req.body?.visibility === 'staff' ? 'staff' : 'all';
      const rawTextContent = typeof req.body?.textContent === 'string' ? req.body.textContent.trim() : '';
      const rawB64 = String(req.body?.data || '').replace(/^data:[^;]+;base64,/, '').trim();

      if (!fileName || (!rawTextContent && !rawB64)) {
        return res.status(400).json({ ok: false, error: 'សូមជ្រើសរើសឯកសារដែលមានខ្លឹមសារជាមុនសិន' });
      }

      try {
        let extractedText = '';
        let sizeBytes = 0;
        let storedName = '';

        if (rawTextContent) {
          extractedText = rawTextContent.slice(0, 32000);
          sizeBytes = Buffer.byteLength(extractedText, 'utf8');
        } else {
          const allowedBinary = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp'];
          if (!allowedBinary.includes(mimeType)) {
            return res.status(400).json({
              ok: false,
              error: 'គាំទ្រតែ PDF, រូបភាព (PNG/JPG/WebP), និងឯកសារអត្ថបទ (TXT/CSV/MD/JSON) ប៉ុណ្ណោះ',
            });
          }
          const buffer = Buffer.from(rawB64, 'base64');
          if (buffer.length <= 0 || buffer.length > 4_800_000) {
            return res.status(400).json({
              ok: false,
              error: 'ទំហំឯកសារត្រូវតែតូចជាង 4.5MB',
            });
          }
          sizeBytes = buffer.length;
          const extMatch = path.extname(fileName).replace(/[^a-zA-Z0-9.]/g, '').slice(0, 12) || '.pdf';
          storedName = `know-${Date.now()}-${crypto.randomBytes(4).toString('hex')}${extMatch}`;
          const targetPath = path.join(knowledgeFilesDir, storedName);
          fs.writeFileSync(targetPath, buffer);

          const ai = createServerGeminiClient();
          if (!ai) {
            return res.status(503).json({
              ok: false,
              error: 'មិនទាន់បានកំណត់ GEMINI_API_KEY នៅលើ Server ដើម្បីអានឯកសារ PDF/រូបភាពទេ',
            });
          }
          extractedText = await extractTextFromStoredDocument(
            ai,
            targetPath,
            mimeType,
            fileName,
            `knowledge:${storedName}`
          );
          if (!extractedText) {
            return res.status(422).json({
              ok: false,
              error: 'មិនអាចដកស្រង់អក្សរចេញពីឯកសារនេះបានទេ សូមពិនិត្យភាពច្បាស់នៃឯកសារ',
            });
          }
        }

        const docRec: AiKnowledgeDocument = {
          id: `kdoc-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
          title: title || fileName,
          fileName,
          mimeType,
          sizeBytes,
          extractedText,
          ...(storedName ? { storedName } : {}),
          visibility,
          uploadedBy: String(authSession.name || 'Staff').slice(0, 100),
          uploadedAt: new Date().toISOString(),
        };

        aiMemoryStore.documents = [docRec, ...aiMemoryStore.documents].slice(0, 40);
        aiAdvisorCache.clear();
        persistAiMemoryStore();

        res.json({
          ok: true,
          document: {
            id: docRec.id,
            title: docRec.title,
            fileName: docRec.fileName,
            mimeType: docRec.mimeType,
            sizeBytes: docRec.sizeBytes,
            charCount: docRec.extractedText.length,
            preview: docRec.extractedText.slice(0, 220),
            visibility: docRec.visibility,
            uploadedBy: docRec.uploadedBy,
            uploadedAt: docRec.uploadedAt,
          },
        });
      } catch (err: any) {
        const { statusCode, message } = extractGeminiErrorInfo(err);
        res.status(statusCode || 500).json({ ok: false, error: message || 'បរាជ័យក្នុងការបញ្ចូលឯកសារ AI' });
      }
    }
  );

  app.delete(
    '/api/ai/knowledge-documents/:id',
    requireAuth(['admin', 'director', 'teacher']),
    (req, res) => {
      const targetId = String(req.params.id || '').trim();
      const idx = aiMemoryStore.documents.findIndex((d) => d.id === targetId);
      if (idx === -1) {
        return res.status(404).json({ ok: false, error: 'រកមិនឃើញឯកសារនេះទេ' });
      }
      const [removed] = aiMemoryStore.documents.splice(idx, 1);
      if (removed?.storedName) {
        const safeName = path.basename(removed.storedName);
        const fp = path.join(knowledgeFilesDir, safeName);
        if (fs.existsSync(fp)) {
          try {
            fs.unlinkSync(fp);
          } catch {
            // ignore
          }
        }
        delete docExtractsCache[`knowledge:${safeName}`];
        persistDocExtractsCache();
      }
      aiAdvisorCache.clear();
      persistAiMemoryStore();
      res.json({ ok: true });
    }
  );

  app.post(
    '/api/ai/memory',
    requireAuth(['admin', 'director', 'teacher', 'student', 'parent']),
    (req, res) => {
      const authSession = (req as any).authSession as ServerAuthSession;
      const isStaff = authSession.role === 'admin' || authSession.role === 'director' || authSession.role === 'teacher';
      const ownerKey = `${authSession.sub}_${authSession.role}`;

      if (Array.isArray(req.body?.messages)) {
        const sanitizedMsgs = req.body.messages
          .filter((m: any) => m && (m.role === 'user' || m.role === 'model') && typeof m.text === 'string')
          .slice(-30)
          .map((m: any) => {
            const { imagePreviewUrl: _omit, ...rest } = m;
            return {
              ...rest,
              text: String(rest.text || '').slice(0, 12000),
            };
          });
        aiMemoryStore.threads[ownerKey] = {
          messages: sanitizedMsgs,
          updatedAt: new Date().toISOString(),
        };
      }

      if (Array.isArray(req.body?.policies)) {
        if (!isStaff) {
          return res.status(403).json({
            ok: false,
            error: 'មានតែគណៈគ្រប់គ្រង និងគ្រូបង្រៀនប៉ុណ្ណោះដែលអាចកែប្រែចំណេះដឹងផ្ទាល់ខ្លួនរបស់សាលា',
          });
        }
        aiMemoryStore.policies = req.body.policies
          .filter((p: any) => p && typeof p.title === 'string' && typeof p.content === 'string')
          .slice(0, 30)
          .map((p: any, idx: number) => ({
            id: String(p.id || `pol-${Date.now()}-${idx}`).slice(0, 80),
            title: String(p.title).trim().slice(0, 140),
            content: String(p.content).trim().slice(0, 3000),
            updatedBy: String(authSession.name || 'Staff').slice(0, 100),
            updatedAt: String(p.updatedAt || new Date().toISOString()),
          }))
          .filter((p: AiSchoolPolicy) => p.title && p.content);
        aiAdvisorCache.clear();
      }

      persistAiMemoryStore();
      res.json({
        ok: true,
        policies: aiMemoryStore.policies,
        documentsCount: aiMemoryStore.documents.length,
        messageCount: aiMemoryStore.threads[ownerKey]?.messages?.length || 0,
      });
    }
  );

  // Audio Meeting & Lecture Transcription -> Structured Khmer Minutes (gemini-3.5-transcribe + gemini-4-hydrogen)
  app.post(
    '/api/ai/transcribe-meeting',
    requireAuth(['admin', 'director', 'teacher']),
    async (req, res) => {
      const ai = createServerGeminiClient();
      if (!ai) {
        return res.status(503).json({
          ok: false,
          error:
            'មិនទាន់បានកំណត់ GEMINI_API_KEY នៅលើ Server នៅឡើយទេ (សូមកំណត់ក្នុង Settings -> Secrets របស់ AI Studio)',
        });
      }

      const rawMime = String(req.body?.mimeType || 'audio/webm').trim().toLowerCase().split(';')[0];
      const b64 = String(req.body?.audioBase64 || '').replace(/^data:[^;]+;base64,/, '').trim();
      const meetingTitle = String(req.body?.meetingTitle || 'កំណត់ហេតុប្រជុំសាលា').trim().slice(0, 160);
      const allowedAudioMimes = [
        'audio/mp3',
        'audio/mpeg',
        'audio/wav',
        'audio/webm',
        'audio/ogg',
        'audio/mp4',
        'audio/aac',
      ];
      if (!allowedAudioMimes.includes(rawMime)) {
        return res.status(400).json({ ok: false, error: 'គាំទ្រតែឯកសារសំឡេង MP3, WAV, WebM, OGG, AAC ប៉ុណ្ណោះ' });
      }
      if (!b64 || b64.length > 6_800_000) {
        return res.status(400).json({ ok: false, error: 'ឯកសារសំឡេងធំពេក ឬទទេ (សូមប្រើសំឡេងតូចជាង 4.5MB)' });
      }

      try {
        const audioPart = { inlineData: { mimeType: rawMime, data: b64 } };
        const transcribeResp = await ai.models.generateContent({
          model: 'gemini-3.5-transcribe',
          contents: {
            parts: [
              audioPart,
              {
                text: 'Transcribe this school meeting or lesson audio accurately in Khmer (keeping any English terms as spoken).',
              },
            ],
          },
        });

        const transcript = (transcribeResp?.text || '').trim();
        if (!transcript) {
          return res.status(502).json({ ok: false, error: 'មិនអាចបំប្លែងសំឡេងទៅជាអក្សរបានទេ (Empty transcript)' });
        }

        const { result: minutesResp, model: usedModel } = await runWithGeminiModels(async (model) => {
          return await ai.models.generateContent({
            model,
            contents: `ប្រធានបទ៖ ${meetingTitle}\n\nអត្ថបទដកស្រង់ពីសំឡេង៖\n${transcript.slice(0, 18000)}`,
            config: {
              systemInstruction:
                'អ្នកជាលេខាធិការប្រជុំផ្លូវការនៃវិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់។ សូមសង្ខេបអត្ថបទដកស្រង់សំឡេងទៅជាកំណត់ហេតុប្រជុំជាភាសាខ្មែរផ្លូវការ និងត្រឹមត្រូវ។',
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  summaryKm: { type: Type.STRING, description: 'Executive summary in Khmer' },
                  keyDecisions: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                    description: 'Key points or decisions in Khmer',
                  },
                  actionItems: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                    description: 'Follow-up tasks in Khmer',
                  },
                  noticeDraft: {
                    type: Type.STRING,
                    description: 'Ready-to-post Khmer notice/Telegram summary',
                  },
                },
                required: ['summaryKm', 'keyDecisions', 'actionItems', 'noticeDraft'],
              },
            },
          });
        });

        const parsed = JSON.parse((minutesResp?.text || '{}').trim());
        res.json({
          ok: true,
          model: usedModel,
          transcript,
          summaryKm: String(parsed?.summaryKm || '').trim(),
          keyDecisions: Array.isArray(parsed?.keyDecisions) ? parsed.keyDecisions : [],
          actionItems: Array.isArray(parsed?.actionItems) ? parsed.actionItems : [],
          noticeDraft: String(parsed?.noticeDraft || '').trim(),
          generatedAt: new Date().toISOString(),
        });
      } catch (err: any) {
        const { statusCode, message } = extractGeminiErrorInfo(err);
        console.error('Gemini Transcribe Meeting error:', statusCode, err?.message || err);
        res.status(statusCode).json({ ok: false, error: message });
      }
    }
  );

  app.post(
    '/api/ai/advisor',
    requireAuth(['admin', 'director', 'teacher', 'student', 'parent']),
    async (req, res) => {
      const ai = createServerGeminiClient();
      if (!ai) {
        return res.status(503).json({
          ok: false,
          error:
            'មិនទាន់បានកំណត់ GEMINI_API_KEY នៅលើ Server នៅឡើយទេ (សូមកំណត់ក្នុង Settings -> Secrets របស់ AI Studio ដើម្បីប្រើមុខងារ AI ពិតប្រាកដ)',
        });
      }

      const parsed = parseAdvisorRequest(req, res);
      if (!parsed) return;

      if (parsed.canUseCache && parsed.cacheKey) {
        const cached = aiAdvisorCache.get(parsed.cacheKey);
        if (cached && cached.expiresAt > Date.now()) {
          return res.json({
            ok: true,
            model: cached.model,
            answer: cached.answer,
            proposedActions: cached.proposedActions,
            sources: [],
            usedDeepThinking: false,
            cached: true,
            generatedAt: new Date().toISOString(),
          });
        }
      }

      try {
        const systemInstruction = buildAdvisorSystemInstruction(
          parsed.isPortalUser,
          parsed.enableWebSearch,
          parsed.deepThinking
        );

        let response: any;
        let usedModel = '';
        const usedDbTools: string[] = [];
        const documentCitations: DocumentCitation[] = [];
        try {
          ({ result: response, model: usedModel } = await runWithGeminiModels(async (model) => {
            const chat = ai.chats.create({
              model,
              history: parsed.sanitizedHistory,
              config: buildAdvisorModelConfig(
                model,
                systemInstruction,
                parsed.isPortalUser,
                parsed.enableWebSearch,
                parsed.deepThinking,
                false
              ),
            });
            let turnResp = await chat.sendMessage({
              message: parsed.messagePayload,
            });
            for (let round = 0; round < 3; round++) {
              const lookupCalls = (turnResp?.functionCalls || []).filter(
                (fc: any) => fc?.name && String(fc.name).startsWith('lookup_')
              );
              if (lookupCalls.length === 0) break;
              const responseParts = await Promise.all(
                lookupCalls.map(async (fc: any) => {
                  usedDbTools.push(String(fc.name));
                  const result = await executeSchoolLookupTool(
                    String(fc.name),
                    (fc.args || {}) as Record<string, any>,
                    parsed.authSession,
                    parsed.rawContext,
                    ai,
                    documentCitations
                  );
                  return {
                    functionResponse: {
                      id: fc.id,
                      name: fc.name,
                      response: { result },
                    },
                  };
                })
              );
              turnResp = await chat.sendMessage({ message: responseParts });
            }
            return turnResp;
          }));
        } catch (primaryErr: any) {
          const primaryInfo = extractGeminiErrorInfo(primaryErr);
          const canLightweightFallback =
            (primaryInfo.statusCode === 429 || primaryInfo.statusCode === 503 || primaryInfo.statusCode === 400) &&
            (parsed.enableWebSearch || !parsed.isPortalUser || parsed.sanitizedHistory.length > 2 || parsed.deepThinking);
          if (!canLightweightFallback) throw primaryErr;

          await new Promise((resolve) => setTimeout(resolve, 1600));
          const fallbackModel = 'gemini-3.1-flash-lite';
          const fallbackChat = ai.chats.create({
            model: fallbackModel,
            history: parsed.sanitizedHistory.slice(-2),
            config: buildAdvisorModelConfig(
              fallbackModel,
              systemInstruction,
              parsed.isPortalUser,
              parsed.enableWebSearch,
              false,
              true
            ),
          });
          response = await fallbackChat.sendMessage({
            message: parsed.compactMessagePayload,
          });
          usedModel = fallbackModel;
        }

        const proposedActions = mapProposedFunctionCalls(
          response?.functionCalls || [],
          parsed.isPortalUser
        );

        const seenUrls = new Set<string>();
        const sources: Array<{ title: string; url: string }> = [];
        collectGroundingSourcesFromCandidate(response?.candidates?.[0], seenUrls, sources);

        let answerText = (response?.text || '').trim();
        if (!answerText && proposedActions.length > 0) {
          answerText =
            'ខ្ញុំបានរៀបចំសំណើសកម្មភាពខាងក្រោមរួចរាល់ហើយ។ សូមពិនិត្យព័ត៌មានលម្អិត រួចចុច «យល់ព្រម & អនុវត្ត» ដើម្បីរក្សាទុកឬផ្ញើចេញ៖';
        }

        if (!answerText) {
          return res.status(502).json({
            ok: false,
            error: 'AI មិនបានផ្ដល់លទ្ធផលត្រឡប់មកវិញទេ (Empty response)',
          });
        }

        if (parsed.canUseCache && parsed.cacheKey && usedDbTools.length === 0) {
          setAdvisorCacheEntry(parsed.cacheKey, {
            answer: answerText,
            model: usedModel,
            proposedActions,
          });
        }

        res.json({
          ok: true,
          model: usedModel,
          answer: answerText,
          proposedActions,
          usedDbTools: Array.from(new Set(usedDbTools)),
          documentCitations,
          sources,
          usedWebSearch: parsed.enableWebSearch,
          usedDeepThinking: parsed.deepThinking,
          cached: false,
          generatedAt: new Date().toISOString(),
        });
      } catch (err: any) {
        const { statusCode, message } = extractGeminiErrorInfo(err);
        console.error('Gemini AI Advisor error:', statusCode, err?.message || err);
        res.status(statusCode).json({
          ok: false,
          error: message,
        });
      }
    }
  );

  // Feature 1B: Real-Time SSE Streaming Chat Endpoint with Dynamic DB Lookup + Smart Caching
  app.post(
    '/api/ai/advisor/stream',
    requireAuth(['admin', 'director', 'teacher', 'student', 'parent']),
    async (req, res) => {
      const ai = createServerGeminiClient();
      if (!ai) {
        return res.status(503).json({
          ok: false,
          error:
            'មិនទាន់បានកំណត់ GEMINI_API_KEY នៅលើ Server នៅឡើយទេ (សូមកំណត់ក្នុង Settings -> Secrets របស់ AI Studio ដើម្បីប្រើមុខងារ AI ពិតប្រាកដ)',
        });
      }

      const parsed = parseAdvisorRequest(req, res);
      if (!parsed) return;

      const writeSse = (payload: Record<string, any>) => {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      };

      const startSseHeaders = () => {
        if (!res.headersSent) {
          res.writeHead(200, {
            'Content-Type': 'text/event-stream; charset=utf-8',
            'Cache-Control': 'no-cache, no-transform',
            Connection: 'keep-alive',
            'X-Accel-Buffering': 'no',
          });
        }
      };

      if (parsed.canUseCache && parsed.cacheKey) {
        const cached = aiAdvisorCache.get(parsed.cacheKey);
        if (cached && cached.expiresAt > Date.now()) {
          startSseHeaders();
          writeSse({ type: 'chunk', text: cached.answer });
          writeSse({
            type: 'done',
            model: cached.model,
            proposedActions: cached.proposedActions,
            usedDbTools: [],
            sources: [],
            usedWebSearch: false,
            usedDeepThinking: false,
            cached: true,
            generatedAt: new Date().toISOString(),
          });
          return res.end();
        }
      }

      try {
        const systemInstruction = buildAdvisorSystemInstruction(
          parsed.isPortalUser,
          parsed.enableWebSearch,
          parsed.deepThinking
        );

        let activeChat: any = null;
        const startPrimaryStream = async () => {
          return await runWithGeminiModels(async (model) => {
            const chat = ai.chats.create({
              model,
              history: parsed.sanitizedHistory,
              config: buildAdvisorModelConfig(
                model,
                systemInstruction,
                parsed.isPortalUser,
                parsed.enableWebSearch,
                parsed.deepThinking,
                false
              ),
            });
            activeChat = chat;
            const stream = await chat.sendMessageStream({
              message: parsed.messagePayload,
            });
            const iterator = stream[Symbol.asyncIterator]();
            const firstStep = await iterator.next();
            return { iterator, firstStep };
          });
        };

        let initialStream: { iterator: AsyncIterator<any>; firstStep: IteratorResult<any> };
        let usedModel = '';
        try {
          ({ result: initialStream, model: usedModel } = await startPrimaryStream());
        } catch (primaryErr: any) {
          const primaryInfo = extractGeminiErrorInfo(primaryErr);
          const canLightweightFallback =
            (primaryInfo.statusCode === 429 || primaryInfo.statusCode === 503 || primaryInfo.statusCode === 400) &&
            (parsed.enableWebSearch || !parsed.isPortalUser || parsed.sanitizedHistory.length > 2 || parsed.deepThinking);
          if (!canLightweightFallback) throw primaryErr;

          await new Promise((resolve) => setTimeout(resolve, 1600));
          const fallbackModel = 'gemini-3.1-flash-lite';
          const fallbackChat = ai.chats.create({
            model: fallbackModel,
            history: parsed.sanitizedHistory.slice(-2),
            config: buildAdvisorModelConfig(
              fallbackModel,
              systemInstruction,
              parsed.isPortalUser,
              parsed.enableWebSearch,
              false,
              true
            ),
          });
          activeChat = fallbackChat;
          const stream = await fallbackChat.sendMessageStream({
            message: parsed.compactMessagePayload,
          });
          const iterator = stream[Symbol.asyncIterator]();
          const firstStep = await iterator.next();
          initialStream = { iterator, firstStep };
          usedModel = fallbackModel;
        }

        startSseHeaders();

        let fullText = '';
        const collectedProposeCalls: any[] = [];
        const usedDbTools: string[] = [];
        const documentCitations: DocumentCitation[] = [];
        const seenUrls = new Set<string>();
        const sources: Array<{ title: string; url: string }> = [];

        const consumeStream = async (
          iterator: AsyncIterator<any>,
          firstStep?: IteratorResult<any>
        ): Promise<any[]> => {
          const roundLookupCalls: any[] = [];
          const processChunk = (chunk: any) => {
            if (!chunk) return;
            if (Array.isArray(chunk.functionCalls) && chunk.functionCalls.length > 0) {
              for (const fc of chunk.functionCalls) {
                if (fc?.name && String(fc.name).startsWith('lookup_')) {
                  roundLookupCalls.push(fc);
                } else {
                  collectedProposeCalls.push(fc);
                }
              }
            }
            collectGroundingSourcesFromCandidate(chunk?.candidates?.[0], seenUrls, sources);
            const delta = typeof chunk.text === 'string' ? chunk.text : '';
            if (delta) {
              fullText += delta;
              writeSse({ type: 'chunk', text: delta });
            }
          };

          if (firstStep && !firstStep.done) {
            processChunk(firstStep.value);
          }
          while (true) {
            const step = await iterator.next();
            if (step.done) break;
            processChunk(step.value);
          }
          return roundLookupCalls;
        };

        let pendingLookups = await consumeStream(initialStream.iterator, initialStream.firstStep);

        for (let round = 0; round < 3 && pendingLookups.length > 0 && activeChat; round++) {
          const responseParts = await Promise.all(
            pendingLookups.map(async (fc: any) => {
              usedDbTools.push(String(fc.name));
              const result = await executeSchoolLookupTool(
                String(fc.name),
                (fc.args || {}) as Record<string, any>,
                parsed.authSession,
                parsed.rawContext,
                ai,
                documentCitations
              );
              return {
                functionResponse: {
                  id: fc.id,
                  name: fc.name,
                  response: { result },
                },
              };
            })
          );
          const nextStream = await activeChat.sendMessageStream({ message: responseParts });
          pendingLookups = await consumeStream(nextStream[Symbol.asyncIterator]());
        }

        const proposedActions = mapProposedFunctionCalls(collectedProposeCalls, parsed.isPortalUser);
        let finalText = fullText.trim();
        if (!finalText && proposedActions.length > 0) {
          finalText =
            'ខ្ញុំបានរៀបចំសំណើសកម្មភាពខាងក្រោមរួចរាល់ហើយ។ សូមពិនិត្យព័ត៌មានលម្អិត រួចចុចប៊ូតុងខាងក្រោមដើម្បីបន្ត៖';
          writeSse({ type: 'chunk', text: finalText });
        }

        if (!finalText) {
          writeSse({
            type: 'error',
            statusCode: 502,
            error: 'AI មិនបានផ្ដល់លទ្ធផលត្រឡប់មកវិញទេ (Empty response)',
          });
          return res.end();
        }

        if (parsed.canUseCache && parsed.cacheKey && usedDbTools.length === 0) {
          setAdvisorCacheEntry(parsed.cacheKey, {
            answer: finalText,
            model: usedModel,
            proposedActions,
          });
        }

        writeSse({
          type: 'done',
          model: usedModel,
          proposedActions,
          usedDbTools: Array.from(new Set(usedDbTools)),
          documentCitations,
          sources,
          usedWebSearch: parsed.enableWebSearch,
          usedDeepThinking: parsed.deepThinking,
          cached: false,
          generatedAt: new Date().toISOString(),
        });
        res.end();
      } catch (err: any) {
        const { statusCode, message } = extractGeminiErrorInfo(err);
        console.error('Gemini AI Advisor Stream error:', statusCode, err?.message || err);
        if (!res.headersSent) {
          return res.status(statusCode).json({
            ok: false,
            error: message,
          });
        }
        writeSse({ type: 'error', statusCode, error: message });
        res.end();
      }
    }
  );

  // Feature 2: AI Exam Paper & Online MCQ Quiz Generator
  app.post('/api/ai/generate-exam', requireAuth(['admin', 'director', 'teacher']), async (req, res) => {
    const ai = createServerGeminiClient();
    if (!ai) {
      return res.status(503).json({
        ok: false,
        error:
          'មិនទាន់បានកំណត់ GEMINI_API_KEY នៅលើ Server នៅឡើយទេ (សូមកំណត់ក្នុង Settings -> Secrets របស់ AI Studio)',
      });
    }

    const mode = req.body?.mode === 'quiz' ? 'quiz' : 'paper';
    const gradeLevel = String(req.body?.gradeLevel || 'ថ្នាក់ទី ១២').trim().slice(0, 64);
    const subjectName = String(req.body?.subjectName || 'គណិតវិទ្យា').trim().slice(0, 128);
    const topic = String(req.body?.topic || '').trim().slice(0, 256);
    const category = String(req.body?.category || 'practice').trim().slice(0, 64);
    const count = Math.min(10, Math.max(3, Number(req.body?.count) || 5));
    const totalPoints = Math.min(200, Math.max(10, Number(req.body?.totalPoints) || 100));

    if (!topic) {
      return res.status(400).json({ ok: false, error: 'សូមបញ្ចូលប្រធានបទ ឬជំពូកមេរៀនជាមុនសិន' });
    }

    try {
      if (mode === 'quiz') {
        const prompt = [
          `សូមបង្កើតតេស្តសំណួរពហុជ្រើសរើស (MCQ) ចំនួន ${count} សំណួរ ជាភាសាខ្មែរ។`,
          `កម្រិតថ្នាក់៖ ${gradeLevel}`,
          `មុខវិជ្ជា៖ ${subjectName}`,
          `ប្រភេទ៖ ${category}`,
          `ប្រធានបទ/មេរៀន៖ ${topic}`,
          `សំណួរនីមួយៗត្រូវមានជម្រើស ៤ (A, B, C, D) លេខរៀងចម្លើយត្រឹមត្រូវ (0 ដល់ 3) និងការពន្យល់ខ្លីច្បាស់លាស់។`,
        ].join('\n');

        const { result: response, model: usedModel } = await runWithGeminiModels(async (model) => {
          return await ai.models.generateContent({
            model,
            contents: prompt,
            config: {
              systemInstruction:
                'អ្នកជាគ្រូជំនាញនៅវិទ្យាល័យកម្ពុជា ដែលបង្កើតតេស្ត MCQ ត្រឹមត្រូវតាមកម្មវិធីសិក្សាក្រសួងអប់រំ យុវជន និងកីឡា ជាភាសាខ្មែរច្បាស់លាស់។',
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING, description: 'Quiz title in Khmer' },
                  questions: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        prompt: { type: Type.STRING },
                        options: {
                          type: Type.ARRAY,
                          items: { type: Type.STRING },
                        },
                        correctIndex: { type: Type.INTEGER },
                        explanation: { type: Type.STRING },
                      },
                      required: ['prompt', 'options', 'correctIndex', 'explanation'],
                    },
                  },
                },
                required: ['title', 'questions'],
              },
            },
          });
        });

        const parsed = JSON.parse((response?.text || '{}').trim());
        const normalizedQuestions = Array.isArray(parsed?.questions)
          ? parsed.questions
              .slice(0, 10)
              .map((q: any, idx: number) => {
                const rawOpts = Array.isArray(q?.options) ? q.options.map((o: any) => String(o || '').trim()) : [];
                while (rawOpts.length < 4) rawOpts.push(`ជម្រើស ${rawOpts.length + 1}`);
                const cIdx = Math.min(3, Math.max(0, Number(q?.correctIndex) || 0));
                return {
                  id: `qq-ai-${Date.now()}-${idx}`,
                  prompt: String(q?.prompt || `សំណួរទី ${idx + 1}`).trim(),
                  options: [rawOpts[0], rawOpts[1], rawOpts[2], rawOpts[3]] as [string, string, string, string],
                  correctIndex: cIdx,
                  explanation: String(q?.explanation || '').trim(),
                };
              })
          : [];

        if (normalizedQuestions.length === 0) {
          return res.status(502).json({ ok: false, error: 'AI មិនបានបង្កើតសំណួរ MCQ ត្រឡប់មកវិញទេ' });
        }

        return res.json({
          ok: true,
          mode: 'quiz',
          model: usedModel,
          title: String(parsed?.title || `តេស្ត ${subjectName} (${topic})`).trim(),
          questions: normalizedQuestions,
        });
      }

      // Exam Paper mode
      const prompt = [
        `សូមបង្កើតវិញ្ញាសាប្រឡងស្តង់ដារក្រសួងអប់រំ យុវជន និងកីឡា ជាភាសាខ្មែរ។`,
        `កម្រិតថ្នាក់៖ ${gradeLevel}`,
        `មុខវិជ្ជា៖ ${subjectName}`,
        `ប្រភេទ៖ ${category}`,
        `ពិន្ទុសរុប៖ ${totalPoints}`,
        `ប្រធានបទ/មេរៀន៖ ${topic}`,
        `សូមរៀបចំជាផ្នែកៗ (I, II, III...) មានលំហាត់ ឬសំណួរច្បាស់លាស់ ព្រមទាំងអត្រាកំណែ/ចម្លើយគំរូពេញលេញ។`,
      ].join('\n');

      const { result: response, model: usedModel } = await runWithGeminiModels(async (model) => {
        return await ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            systemInstruction:
              'អ្នកជាគណៈកម្មការរៀបចំវិញ្ញាសាប្រឡងនៅវិទ្យាល័យកម្ពុជា។ បង្កើតវិញ្ញាសាដែលមានរចនាសម្ព័ន្ធច្បាស់លាស់ ត្រឹមត្រូវតាមវិទ្យាសាស្ត្រ និងងាយបោះពុម្ព។',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING, description: 'Official exam paper title in Khmer' },
                contentMarkdown: { type: Type.STRING, description: 'Formatted exam questions in Khmer' },
                answerKey: { type: Type.STRING, description: 'Detailed answer key / solution guide in Khmer' },
              },
              required: ['title', 'contentMarkdown', 'answerKey'],
            },
          },
        });
      });

      const parsed = JSON.parse((response?.text || '{}').trim());
      if (!parsed?.contentMarkdown) {
        return res.status(502).json({ ok: false, error: 'AI មិនបានបង្កើតខ្លឹមសារវិញ្ញាសាត្រឡប់មកវិញទេ' });
      }

      res.json({
        ok: true,
        mode: 'paper',
        model: usedModel,
        title: String(parsed.title || `វិញ្ញាសា ${subjectName} (${gradeLevel})`).trim(),
        contentMarkdown: String(parsed.contentMarkdown).trim(),
        answerKey: String(parsed.answerKey || '').trim(),
      });
    } catch (err: any) {
      const { statusCode, message } = extractGeminiErrorInfo(err);
      console.error('Gemini AI Generate Exam error:', statusCode, err?.message || err);
      res.status(statusCode).json({
        ok: false,
        error: message,
      });
    }
  });

  // Feature 5: AI Daily Morning Briefing for Dashboard & Telegram
  app.post('/api/ai/daily-brief', requireAuth(['admin', 'director', 'teacher']), async (req, res) => {
    const ai = createServerGeminiClient();
    if (!ai) {
      return res.status(503).json({
        ok: false,
        error:
          'មិនទាន់បានកំណត់ GEMINI_API_KEY នៅលើ Server នៅឡើយទេ (សូមកំណត់ក្នុង Settings -> Secrets របស់ AI Studio)',
      });
    }

    const todayDate = String(req.body?.todayDate || '').trim().slice(0, 32);
    const briefData =
      req.body?.briefData && typeof req.body.briefData === 'object'
        ? JSON.stringify(req.body.briefData).slice(0, 16000)
        : '{}';

    try {
      const prompt = [
        `កាលបរិច្ឆេទ៖ ${todayDate || 'ថ្ងៃនេះ'}`,
        `ទិន្នន័យប្រចាំថ្ងៃរបស់វិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់៖`,
        briefData,
        ``,
        `សូមសរសេរ «របាយការណ៍សង្ខេបស្ថានភាពសាលាប្រចាំថ្ងៃ» សម្រាប់នាយកសាលា និងគណៈគ្រប់គ្រង ជា ៣ ចំណុចខ្លីច្បាស់៖`,
        `១) ស្ថានភាពវត្តមាន និងខ្លោងទ្វារ QR ថ្ងៃនេះ`,
        `២) ចំណុចត្រូវយកចិត្តទុកដាក់បន្ទាន់ (សិស្សអវត្តមានឥតច្បាប់ សំណើសុំច្បាប់រង់ចាំ ឬការជំនួសម៉ោងគ្រូ)`,
        `៣) អនុសាសន៍សកម្មភាពភ្លាមៗសម្រាប់ថ្ងៃនេះ`,
      ].join('\n');

      const { result: response, model: usedModel } = await runWithGeminiModels(async (model) => {
        return await ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            systemInstruction:
              'អ្នកជាលេខាធិការ និងជំនួយការ AI ប្រចាំវិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់។ សរសេរជាភាសាខ្មែរផ្លូវការ ខ្លី សង្ខេបច្បាស់ (ប្រមាណ ១០០ ដល់ ២២០ ពាក្យ) ដើម្បីងាយអានលើ Dashboard និងផ្ញើតាម Telegram។ ប្រើលេខរៀង (១. ២. ៣.) និងដកឃ្លាបន្ទាត់ទទេឱ្យស្រឡះស្អាត ដោយមិនបាច់ដាក់សញ្ញា # ឬ * ឡើយ។ ហាមប្រឌិតតួលេខក្រៅពីទិន្នន័យដែលបានផ្ដល់។',
            ...(model === 'gemini-4-hydrogen'
              ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
              : {}),
          },
        });
      });

      const briefText = (response?.text || '').trim();
      if (!briefText) {
        return res.status(502).json({ ok: false, error: 'AI មិនបានបង្កើតរបាយការណ៍សង្ខេបត្រឡប់មកវិញទេ' });
      }

      res.json({
        ok: true,
        model: usedModel,
        brief: briefText,
        generatedAt: new Date().toISOString(),
      });
    } catch (err: any) {
      const { statusCode, message } = extractGeminiErrorInfo(err);
      console.error('Gemini AI Daily Brief error:', statusCode, err?.message || err);
      res.status(statusCode).json({
        ok: false,
        error: message,
      });
    }
  });

  app.post('/api/ai/remark', requireAuth(['admin', 'director', 'teacher']), async (req, res) => {
    const ai = createServerGeminiClient();
    if (!ai) {
      return res.status(503).json({
        ok: false,
        error:
          'មិនទាន់បានកំណត់ GEMINI_API_KEY នៅលើ Server នៅឡើយទេ (សូមកំណត់ក្នុង Settings -> Secrets របស់ AI Studio)',
      });
    }

    const { studentName, className, academicTerm, attendanceSummary, examSummary, behaviorSummary, tone } =
      req.body || {};

    const cleanStudent = String(studentName || '').trim().slice(0, 128);
    if (!cleanStudent) {
      return res.status(400).json({ ok: false, error: 'សូមជ្រើសរើសឈ្មោះសិស្សជាមុនសិន' });
    }

    try {
      const toneLabel =
        tone === 'parent_telegram'
          ? 'សារជូនដំណឹងតាម Telegram ទៅកាន់មាតាបិតា/អាណាព្យាបាល (គួរសម ខ្លី ច្បាស់លាស់)'
          : tone === 'encouragement'
          ? 'ពាក្យលើកទឹកចិត្តសិស្ស និងការណែនាំវិធីសាស្ត្ររៀនសូត្រ'
          : 'មតិយោបល់ផ្លូវការរបស់គ្រូបន្ទុកថ្នាក់លើព្រឹត្តិបត្រពិន្ទុ';

      const prompt = [
        `សូមសរសេរ${toneLabel} សម្រាប់សិស្ស៖ ${cleanStudent}`,
        `ថ្នាក់៖ ${String(className || 'មិនបញ្ជាក់').slice(0, 128)}`,
        `រយៈពេលសិក្សា៖ ${String(academicTerm || 'ឆ្នាំសិក្សា ២០២៥-២០២៦').slice(0, 128)}`,
        `ស្ថានភាពវត្តមាន៖ ${JSON.stringify(attendanceSummary || {}).slice(0, 1200)}`,
        `លទ្ធផលសិក្សា/ប្រឡង៖ ${JSON.stringify(examSummary || {}).slice(0, 1800)}`,
        `វិន័យ និងសកម្មភាព៖ ${JSON.stringify(behaviorSummary || {}).slice(0, 1200)}`,
        `កំណត់ចំណាំ៖ សូមសរសេរជាភាសាខ្មែរត្រឹម ៣ ទៅ ៥ ប្រយោគ ដោយលើកឡើងពីចំណុចល្អ ចំណុចត្រូវកែលម្អ និងអនុសាសន៍ជាក់ស្ដែង។`,
      ].join('\n');

      const { result: response, model: usedModel } = await runWithGeminiModels(async (model) => {
        return await ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            systemInstruction:
              'អ្នកជាគ្រូបន្ទុកថ្នាក់មានបទពិសោធន៍នៅវិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់។ សូមសរសេរមតិយោបល់ជាភាសាខ្មែរសមរម្យ ស្ថាបនា ប្រវែងខ្លីល្មម (៣ ទៅ ៥ ប្រយោគ) ដោយមិនបាច់ប្រើសញ្ញា # ឬ * ឡើយ និងផ្អែកលើទិន្នន័យសិស្សដែលបានផ្ដល់ជូនប៉ុណ្ណោះ។',
            ...(model === 'gemini-4-hydrogen'
              ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
              : {}),
          },
        });
      });

      const remarkText = (response?.text || '').trim();
      if (!remarkText) {
        return res.status(502).json({ ok: false, error: 'AI មិនបានបង្កើតមតិយោបល់ត្រឡប់មកវិញទេ' });
      }

      res.json({
        ok: true,
        model: usedModel,
        remark: remarkText,
        generatedAt: new Date().toISOString(),
      });
    } catch (err: any) {
      const { statusCode, message } = extractGeminiErrorInfo(err);
      console.error('Gemini AI Remark error:', statusCode, err?.message || err);
      res.status(statusCode).json({
        ok: false,
        error: message,
      });
    }
  });

  // Feature 6: AI Early-Warning & Dropout/Failure Intervention Coach (Staff Only)
  app.post(
    '/api/ai/early-warning',
    requireAuth(['admin', 'director', 'teacher']),
    async (req, res) => {
      const ai = createServerGeminiClient();
      if (!ai) {
        return res.status(503).json({
          ok: false,
          error:
            'មិនទាន់បានកំណត់ GEMINI_API_KEY នៅលើ Server នៅឡើយទេ (សូមកំណត់ក្នុង Settings -> Secrets របស់ AI Studio)',
        });
      }

      const examTitle = String(req.body?.examTitle || 'ការវាយតម្លៃសិក្សា').trim().slice(0, 128);
      const rawStudents = Array.isArray(req.body?.students) ? req.body.students.slice(0, 5) : [];
      if (rawStudents.length === 0) {
        return res.status(400).json({ ok: false, error: 'មិនមានទិន្នន័យសិស្សប្រឈមសម្រាប់វិភាគទេ' });
      }

      const compactStudents = rawStudents.map((s: any) => ({
        name: String(s?.name || '').slice(0, 120),
        studentId: String(s?.studentId || '').slice(0, 40),
        className: String(s?.className || '').slice(0, 64),
        average: s?.average ?? null,
        maxScore: s?.maxScore ?? 50,
        unexcusedCount: Number(s?.unexcusedCount) || 0,
        disciplineScore: Number(s?.disciplineScore) || 0,
        reasons: Array.isArray(s?.reasons) ? s.reasons.slice(0, 5) : [],
        parentName: String(s?.parentName || '').slice(0, 100),
      }));

      try {
        const isSingle = compactStudents.length === 1;
        const prompt = [
          `ការប្រឡង/រយៈពេល៖ ${examTitle}`,
          `ទិន្នន័យសិស្សប្រឈម (${compactStudents.length} នាក់)៖`,
          JSON.stringify(compactStudents),
          ``,
          isSingle
            ? `សូមវិភាគសិស្សនេះ និងផ្ដល់ផែនការជួយសង្គ្រោះការសិក្សារយៈពេល ៧ ថ្ងៃជាក់ស្ដែង ព្រមទាំងព្រាងសារ Telegram សុភាពរាបសារផ្ញើជូនអាណាព្យាបាល។`
            : `សូមវិភាគរួមលើសិស្សប្រឈមទាំងនេះ រកមូលហេតុគោល ផ្ដល់ផែនការអន្តរាគមន៍ ៧ ថ្ងៃសម្រាប់គ្រូបន្ទុកថ្នាក់ និងព្រាងសារ Telegram គំរូសម្រាប់អាណាព្យាបាល។`,
        ].join('\n');

        const { result: response, model: usedModel } = await runWithGeminiModels(async (model) => {
          return await ai.models.generateContent({
            model,
            contents: prompt,
            config: {
              systemInstruction:
                'អ្នកជាទីប្រឹក្សាគរុកោសល្យ និងអ្នកជំនាញការពារការបោះបង់ការសិក្សា ប្រចាំវិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់។ សរសេរជាភាសាខ្មែរផ្លូវការ ផ្អែកលើទិន្នន័យពិតដែលបានផ្ដល់ប៉ុណ្ណោះ ហាមប្រឌិតតួលេខ ឬពិន្ទុបន្ថែម។',
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  riskAnalysis: {
                    type: Type.STRING,
                    description: 'Concise root-cause risk analysis in Khmer (2-3 sentences)',
                  },
                  interventionSteps: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                    description: '3 to 4 actionable 7-day intervention steps in Khmer',
                  },
                  parentTelegramDraft: {
                    type: Type.STRING,
                    description: 'Polite Khmer Telegram message draft for parent/guardian',
                  },
                  suggestedMeetingTopic: {
                    type: Type.STRING,
                    description: 'Short Khmer parent-teacher meeting topic',
                  },
                },
                required: [
                  'riskAnalysis',
                  'interventionSteps',
                  'parentTelegramDraft',
                  'suggestedMeetingTopic',
                ],
              },
            },
          });
        });

        const parsed = JSON.parse((response?.text || '{}').trim());
        if (!parsed?.riskAnalysis) {
          return res.status(502).json({ ok: false, error: 'AI មិនបានបង្កើតផែនការអន្តរាគមន៍ត្រឡប់មកវិញទេ' });
        }

        res.json({
          ok: true,
          model: usedModel,
          riskAnalysis: String(parsed.riskAnalysis || '').trim(),
          interventionSteps: Array.isArray(parsed.interventionSteps)
            ? parsed.interventionSteps.slice(0, 5).map((x: any) => String(x || '').trim()).filter(Boolean)
            : [],
          parentTelegramDraft: String(parsed.parentTelegramDraft || '').trim(),
          suggestedMeetingTopic: String(parsed.suggestedMeetingTopic || '').trim(),
          generatedAt: new Date().toISOString(),
        });
      } catch (err: any) {
        const { statusCode, message } = extractGeminiErrorInfo(err);
        console.error('Gemini AI Early Warning error:', statusCode, err?.message || err);
        res.status(statusCode).json({
          ok: false,
          error: message,
        });
      }
    }
  );

  // Feature 7: 24/7 AI Study Tutor & Personalized Study Plan (Students, Parents & Staff)
  app.post(
    '/api/ai/study-tutor',
    requireAuth(['admin', 'director', 'teacher', 'student', 'parent']),
    async (req, res) => {
      const ai = createServerGeminiClient();
      if (!ai) {
        return res.status(503).json({
          ok: false,
          error:
            'មិនទាន់បានកំណត់ GEMINI_API_KEY នៅលើ Server នៅឡើយទេ (សូមកំណត់ក្នុង Settings -> Secrets របស់ AI Studio)',
        });
      }

      const authSession = (req as any).authSession as ServerAuthSession | undefined;
      const callerRole = authSession?.role || 'student';
      const isPortalUser = callerRole === 'student' || callerRole === 'parent';
      const studentRecordId = String(req.body?.studentRecordId || '').trim().slice(0, 100);

      if (isPortalUser && authSession?.associatedId && studentRecordId && studentRecordId !== authSession.associatedId) {
        return res.status(403).json({
          ok: false,
          error: 'គ្មានសិទ្ធិចូលប្រើទិន្នន័យសិស្សផ្សេងទៀតទេ',
        });
      }

      const mode = req.body?.mode === 'ask' ? 'ask' : 'plan';
      const studentName = String(req.body?.studentName || 'សិស្ស').trim().slice(0, 120);
      const className = String(req.body?.className || '').trim().slice(0, 80);
      const gradeLevel = String(req.body?.gradeLevel || '').trim().slice(0, 64);
      const question = String(req.body?.question || '').trim().slice(0, 1500);
      const subjectScores = Array.isArray(req.body?.subjects) ? req.body.subjects.slice(0, 16) : [];
      const attendanceSummary = req.body?.attendanceSummary || {};
      const timetableHints = Array.isArray(req.body?.timetableHints) ? req.body.timetableHints.slice(0, 20) : [];

      if (mode === 'ask' && !question) {
        return res.status(400).json({ ok: false, error: 'សូមសរសេរសំណួរ ឬលំហាត់ដែលចង់ឱ្យគ្រូជំនួយ AI ពន្យល់ជាមុនសិន' });
      }

      try {
        const studentContextJson = JSON.stringify({
          studentName,
          className,
          gradeLevel,
          subjectScores,
          attendanceSummary,
          timetableHints,
        }).slice(0, 8000);

        const prompt =
          mode === 'plan'
            ? [
                `=== ទិន្នន័យការសិក្សារបស់សិស្ស ===`,
                studentContextJson,
                ``,
                `សូមបង្កើត «កាលវិភាគរំលឹកមេរៀនប្រចាំសប្ដាហ៍ (៧ ថ្ងៃ)» ផ្ទាល់ខ្លួនសម្រាប់សិស្ស ${studentName} (${className || gradeLevel}) ជាភាសាខ្មែរ៖`,
                `- ផ្ដោតអាទិភាពលើមុខវិជ្ជាដែលមានពិន្ទុខ្សោយជាងគេ (ប្រសិនបើមានទិន្នន័យពិន្ទុ) ឬមុខវិជ្ជាស្នូលប្រចាំកម្រិតថ្នាក់`,
                `- រៀបចំពេលវេលាសិក្សាខ្លីៗក្រោយម៉ោងរៀន (៣០-៦០ នាទី/ថ្ងៃ) និងតិចនិករំលឹកមេរៀនងាយអនុវត្ត`,
                `- ប្រើពាក្យលើកទឹកចិត្តសិស្ស និងណែនាំអាណាព្យាបាលឱ្យជួយតាមដាន។`,
              ].join('\n')
            : [
                `=== ព័ត៌មានសិស្ស ===`,
                studentContextJson,
                `=== សំណួរមេរៀន/លំហាត់ ===`,
                question,
                ``,
                `សូមពន្យល់ជំហានម្តងមួយជំហានឱ្យសិស្សយល់ច្បាស់ពីគោលការណ៍ និងវិធីដោះស្រាយជាភាសាខ្មែរ (អាចប្រើរូបមន្តឬឧទាហរណ៍ងាយយល់)។`,
              ].join('\n');

        const { result: response, model: usedModel } = await runWithGeminiModels(async (model) => {
          return await ai.models.generateContent({
            model,
            contents: prompt,
            config: {
              systemInstruction:
                'អ្នកជាគ្រូជំនួយសិក្សា AI ២៤/៧ (AI Study Tutor) ដ៏រួសរាយ និងច្បាស់លាស់សម្រាប់សិស្សវិទ្យាល័យកម្ពុជា។ ពន្យល់មេរៀនជាជំហានៗងាយយល់ ផ្ដល់កាលវិភាគសិក្សាជាក់ស្ដែង ហើយមិនប្រឌិតពិន្ទុប្រឡងខុសពី JSON ដែលផ្ដល់ជូនឡើយ។',
              ...(model === 'gemini-4-hydrogen'
                ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                : {}),
            },
          });
        });

        const answer = (response?.text || '').trim();
        if (!answer) {
          return res.status(502).json({ ok: false, error: 'AI មិនបានផ្ដល់ការណែនាំត្រឡប់មកវិញទេ' });
        }

        res.json({
          ok: true,
          mode,
          model: usedModel,
          answer,
          generatedAt: new Date().toISOString(),
        });
      } catch (err: any) {
        const { statusCode, message } = extractGeminiErrorInfo(err);
        console.error('Gemini AI Study Tutor error:', statusCode, err?.message || err);
        res.status(statusCode).json({
          ok: false,
          error: message,
        });
      }
    }
  );

  // Feature 8: AI Smart Substitute Teacher Finder (Staff Only)
  app.post(
    '/api/ai/substitute-finder',
    requireAuth(['admin', 'director', 'teacher']),
    async (req, res) => {
      const ai = createServerGeminiClient();
      if (!ai) {
        return res.status(503).json({
          ok: false,
          error:
            'មិនទាន់បានកំណត់ GEMINI_API_KEY នៅលើ Server នៅឡើយទេ (សូមកំណត់ក្នុង Settings -> Secrets របស់ AI Studio)',
        });
      }

      const date = String(req.body?.date || '').trim().slice(0, 32);
      const session = String(req.body?.session || 'ព្រឹក').trim().slice(0, 32);
      const absentTeachers = Array.isArray(req.body?.absentTeachers)
        ? req.body.absentTeachers.slice(0, 12)
        : [];
      const candidateTeachers = Array.isArray(req.body?.candidateTeachers)
        ? req.body.candidateTeachers.slice(0, 40)
        : [];
      const timetableHints = Array.isArray(req.body?.timetableHints)
        ? req.body.timetableHints.slice(0, 40)
        : [];

      if (absentTeachers.length === 0) {
        return res.status(400).json({
          ok: false,
          error: 'មិនមានគ្រូអវត្តមាន ឬបេសកកម្មដែលត្រូវស្វែងរកអ្នកជំនួសទេ',
        });
      }
      if (candidateTeachers.length === 0) {
        return res.status(400).json({
          ok: false,
          error: 'មិនមានគ្រូដែលមានវត្តមានសម្រាប់ជំនួសទេ',
        });
      }

      try {
        const payloadJson = JSON.stringify({
          date,
          session,
          absentTeachers,
          candidateTeachers,
          timetableHints,
        }).slice(0, 16000);

        const prompt = [
          `កាលបរិច្ឆេទ៖ ${date || 'ថ្ងៃនេះ'} · វេន៖ ${session}`,
          `ទិន្នន័យគ្រូអវត្តមាន គ្រូមានវត្តមាន និងកាលវិភាគ៖`,
          payloadJson,
          ``,
          `សូមណែនាំគ្រូជំនួសដែលសមស្របបំផុត ១ រូប សម្រាប់គ្រូអវត្តមាននីមួយៗ ដោយផ្អែកលើ៖`,
          `១) មុខវិជ្ជាជំនាញដូចគ្នា ឬប្រហាក់ប្រហែល`,
          `២) ចំនួនម៉ោងរវល់ក្នុងកាលវិភាគតិច/ទំនេរ`,
          `៣) តុល្យភាពចំនួនដងជំនួសប្រចាំខែ (alreadySubCountThisMonth)`,
          `ចំណាំ៖ recommendedTeacherId ត្រូវតែយកពីបញ្ជី candidateTeachers តែប៉ុណ្ណោះ ហើយមិនអាចស្មើនឹង absentTeacherId ឡើយ។`,
        ].join('\n');

        const { result: response, model: usedModel } = await runWithGeminiModels(async (model) => {
          return await ai.models.generateContent({
            model,
            contents: prompt,
            config: {
              systemInstruction:
                'អ្នកជាជំនួយការរៀបចំកាលវិភាគ និងចាត់តាំងគ្រូជំនួស ប្រចាំវិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់។ ត្រូវប្រើ teacherId និង classId ពិតប្រាកដពីទិន្នន័យ JSON ដែលបានផ្ដល់ជូនប៉ុណ្ណោះ។',
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  summaryKm: {
                    type: Type.STRING,
                    description: 'Brief Khmer summary of the substitution plan',
                  },
                  recommendations: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        absentTeacherId: { type: Type.STRING },
                        absentTeacherName: { type: Type.STRING },
                        recommendedTeacherId: { type: Type.STRING },
                        recommendedTeacherName: { type: Type.STRING },
                        targetClassId: { type: Type.STRING },
                        targetClassName: { type: Type.STRING },
                        matchScoreLabel: { type: Type.STRING },
                        reasonKm: { type: Type.STRING },
                      },
                      required: [
                        'absentTeacherId',
                        'absentTeacherName',
                        'recommendedTeacherId',
                        'recommendedTeacherName',
                        'reasonKm',
                      ],
                    },
                  },
                },
                required: ['summaryKm', 'recommendations'],
              },
            },
          });
        });

        const parsed = JSON.parse((response?.text || '{}').trim());
        const validCandidateIds = new Set(candidateTeachers.map((c: any) => String(c.teacherId)));
        const validAbsentIds = new Set(absentTeachers.map((a: any) => String(a.teacherId)));

        const safeRecommendations = Array.isArray(parsed?.recommendations)
          ? parsed.recommendations.filter(
              (rec: any) =>
                rec &&
                validAbsentIds.has(String(rec.absentTeacherId)) &&
                validCandidateIds.has(String(rec.recommendedTeacherId)) &&
                String(rec.recommendedTeacherId) !== String(rec.absentTeacherId)
            )
          : [];

        if (safeRecommendations.length === 0) {
          return res.status(502).json({
            ok: false,
            error: 'AI មិនអាចផ្គូផ្គងគ្រូជំនួសដែលត្រឹមត្រូវតាមបញ្ជីបានទេ',
          });
        }

        res.json({
          ok: true,
          model: usedModel,
          summaryKm: String(parsed.summaryKm || '').trim(),
          recommendations: safeRecommendations,
          generatedAt: new Date().toISOString(),
        });
      } catch (err: any) {
        const { statusCode, message } = extractGeminiErrorInfo(err);
        console.error('Gemini AI Substitute Finder error:', statusCode, err?.message || err);
        res.status(statusCode).json({
          ok: false,
          error: message,
        });
      }
    }
  );

  // Feature 9: AI Khmer Text-to-Speech Read-Aloud (gemini-3.8-flash-lite-tts)
  app.post(
    '/api/ai/tts',
    requireAuth(['admin', 'director', 'teacher', 'student', 'parent']),
    async (req, res) => {
      const ai = createServerGeminiClient();
      if (!ai) {
        return res.status(503).json({
          ok: false,
          error:
            'មិនទាន់បានកំណត់ GEMINI_API_KEY នៅលើ Server នៅឡើយទេ (សូមកំណត់ក្នុង Settings -> Secrets របស់ AI Studio)',
        });
      }

      const rawText = typeof req.body?.text === 'string' ? req.body.text : '';
      const cleanText = rawText
        .replace(/[*_`#>]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 1800);

      if (!cleanText) {
        return res.status(400).json({ ok: false, error: 'គ្មានអត្ថបទសម្រាប់អានជាសំឡេងទេ' });
      }

      try {
        const callTts = async () => {
          return await ai.models.generateContent({
            model: 'gemini-3.8-flash-lite-tts',
            contents: [
              {
                role: 'user',
                parts: [
                  {
                    text: cleanText,
                    speechMetadata: {
                      style: 'Clear, natural, polite Khmer and English educational assistant voice',
                    },
                  },
                ],
              },
            ],
            config: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName: 'Kore' },
                },
              },
            },
          });
        };

        let response: any;
        try {
          response = await callTts();
        } catch (err: any) {
          if (!isTransientGeminiError(err)) throw err;
          await new Promise((resolve) => setTimeout(resolve, 1200));
          response = await callTts();
        }

        const inlineData = response?.candidates?.[0]?.content?.parts?.[0]?.inlineData;
        const audioBase64 = inlineData?.data;
        if (!audioBase64) {
          return res.status(502).json({ ok: false, error: 'AI TTS មិនបានផ្ដល់ទិន្នន័យសំឡេងត្រឡប់មកវិញទេ' });
        }

        res.json({
          ok: true,
          model: 'gemini-3.8-flash-lite-tts',
          mimeType: inlineData?.mimeType || 'audio/wav',
          audioBase64,
        });
      } catch (err: any) {
        const { statusCode, message } = extractGeminiErrorInfo(err);
        console.error('Gemini AI TTS error:', statusCode, err?.message || err);
        res.status(statusCode).json({
          ok: false,
          error: message,
        });
      }
    }
  );

  // -------------------------------------------------------------
  // Feature 10: 2-Way Interactive Telegram AI Bot (Webhook + Safe Polling)
  // -------------------------------------------------------------
  interface TelegramInteractionItem {
    id: string;
    chatId: string;
    senderName: string;
    incomingText: string;
    replyText: string;
    source: 'webhook' | 'poll' | 'test';
    timestamp: string;
  }

  const telegramInteractiveState = {
    autoReplyEnabled: false,
    lastUpdateOffset: 0,
    webhookUrl: '',
    webhookSecret: crypto.randomBytes(16).toString('hex'),
    recentInteractions: [] as TelegramInteractionItem[],
    pollTimer: null as ReturnType<typeof setInterval> | null,
    isPolling: false,
  };

  function recordTelegramInteraction(item: TelegramInteractionItem) {
    telegramInteractiveState.recentInteractions.unshift(item);
    if (telegramInteractiveState.recentInteractions.length > 40) {
      telegramInteractiveState.recentInteractions = telegramInteractiveState.recentInteractions.slice(0, 40);
    }
  }

  async function sendTelegramReplyText(chatId: string, text: string): Promise<boolean> {
    const token = resolveActiveTelegramToken();
    if (!token || !chatId) return false;
    try {
      const resp = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text: String(text || '').slice(0, 3800),
        }),
      });
      const json = await resp.json().catch(() => null);
      return Boolean(json?.ok);
    } catch {
      return false;
    }
  }

  async function buildInteractiveBotReply(incomingRaw: string, senderName: string): Promise<string> {
    const clean = String(incomingRaw || '').trim().slice(0, 1200);
    const lower = clean.toLowerCase();
    const state = sharedServerState || {};
    const studentsList: any[] = Array.isArray(state.students) ? state.students : [];
    const classesList: any[] = Array.isArray(state.classes) ? state.classes : [];
    const teachersList: any[] = Array.isArray(state.teachers) ? state.teachers : [];
    const announcementsList: any[] = Array.isArray(state.announcements) ? state.announcements : [];
    const attendanceList: any[] = Array.isArray(state.attendanceRecords) ? state.attendanceRecords : [];

    if (!clean || lower === '/start' || lower === '/help') {
      return [
        `សួស្ដី ${senderName || 'លោក/លោកស្រី'}! ខ្ញុំជាជំនួយការ AI ប្រចាំ វិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់។`,
        '',
        'លោកអ្នកអាចប្រើពាក្យបញ្ជា ឬសួរជាភាសាខ្មែរផ្ទាល់៖',
        '• /school — ព័ត៌មានទូទៅ និងស្ថិតិសាលា',
        '• /notices — សេចក្ដីប្រកាសថ្មីៗ',
        '• /student <អត្តលេខ> — ពិនិត្យវត្តមានសិស្ស (ឧ. /student STU001)',
        '• /ask <សំណួរ> — សួរសំណួរ AI អំពីសាលារៀន ឬមេរៀន',
      ].join('\n');
    }

    if (lower === '/school') {
      return [
        '🏫 វិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់ (STHS-0712)',
        '📍 ស្រុកស្ទឹងត្រង់ ខេត្តកំពង់ចាម · ឆ្នាំសិក្សា ២០២៥-២០២៦',
        `• ថ្នាក់រៀនសកម្ម៖ ${classesList.length}`,
        `• សិស្សសរុបក្នុងប្រព័ន្ធ៖ ${studentsList.length}`,
        `• គ្រូបង្រៀន៖ ${teachersList.length}`,
      ].join('\n');
    }

    if (lower === '/notices') {
      const publicNotices = announcementsList
        .filter((a: any) => a && a.audience !== 'teachers')
        .slice(0, 4);
      if (publicNotices.length === 0) {
        return '📢 បច្ចុប្បន្នមិនទាន់មានសេចក្ដីប្រកាសសាធារណៈថ្មីក្នុងប្រព័ន្ធនៅឡើយទេ។';
      }
      return [
        '📢 សេចក្ដីជូនដំណឹងថ្មីៗរបស់សាលា៖',
        ...publicNotices.map(
          (n: any, i: number) =>
            `${i + 1}) ${String(n.title || '').slice(0, 100)} (${n.publishDate || 'ថ្មីៗ'})\n   ${String(n.content || '').slice(0, 180)}`
        ),
      ].join('\n\n');
    }

    if (lower.startsWith('/student')) {
      const queryCode = clean.slice(8).trim().toLowerCase();
      if (!queryCode) {
        return 'សូមបញ្ជាក់អត្តលេខសិស្ស ឧទាហរណ៍៖ /student STU001';
      }
      const matched = studentsList.find(
        (s: any) =>
          String(s.studentId || '').trim().toLowerCase() === queryCode ||
          String(s.id || '').trim().toLowerCase() === queryCode
      );
      if (!matched) {
        return `រកមិនឃើញសិស្សដែលមានអត្តលេខ «${queryCode.toUpperCase()}» ក្នុងប្រព័ន្ធទេ។ សូមពិនិត្យអត្តលេខម្ដងទៀត។`;
      }
      const cls = classesList.find((c: any) => c.id === matched.classId);
      const stuAtt = attendanceList.filter((r: any) => r.studentId === matched.id);
      const presentCnt = stuAtt.filter((r: any) => r.status === 'present').length;
      const permCnt = stuAtt.filter((r: any) => r.status === 'absent_permission').length;
      const noPermCnt = stuAtt.filter((r: any) => r.status === 'absent_no_permission').length;
      const lateCnt = stuAtt.filter((r: any) => r.status === 'late').length;
      return [
        `🎓 ព័ត៌មានវត្តមានសិស្ស៖ ${matched.khmerName} (${matched.studentId})`,
        `• ថ្នាក់៖ ${cls?.name || 'មិនបញ្ជាក់'} · ស្ថានភាព៖ ${matched.status || 'កំពុងសិក្សា'}`,
        `• មានវត្តមាន៖ ${presentCnt} ដង`,
        `• សុំច្បាប់៖ ${permCnt} ដង | ឥតច្បាប់៖ ${noPermCnt} ដង | យឺត៖ ${lateCnt} ដង`,
      ].join('\n');
    }

    const questionText = lower.startsWith('/ask') ? clean.slice(4).trim() : clean;
    if (!questionText) {
      return 'សូមសរសេរសំណួររបស់លោកអ្នកបន្ទាប់ពី /ask ឧទាហរណ៍៖ /ask តើសាលាមានថ្ងៃឈប់សម្រាកថ្ងៃណាខ្លះ?';
    }

    const ai = createServerGeminiClient();
    if (!ai) {
      return 'សូមអភ័យទោស សេវា AI លើ Server មិនទាន់បានកំណត់ GEMINI_API_KEY នៅឡើយទេ។ សូមប្រើពាក្យបញ្ជា /school, /notices ឬ /student <អត្តលេខ>។';
    }

    try {
      const safeContext = JSON.stringify({
        school: 'វិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់',
        classesCount: classesList.length,
        classes: classesList.slice(0, 20).map((c: any) => ({ name: c.name, grade: c.gradeLevel, room: c.roomNumber })),
        publicAnnouncements: announcementsList
          .filter((a: any) => a && a.audience !== 'teachers')
          .slice(0, 6)
          .map((a: any) => ({ title: a.title, date: a.publishDate, content: String(a.content || '').slice(0, 220) })),
        holidays: Array.isArray(state.holidays) ? state.holidays.slice(0, 12) : [],
        schoolPolicies: aiMemoryStore.policies.map((p) => `${p.title}: ${p.content}`),
      }).slice(0, 8000);

      const { result: aiResp } = await runWithGeminiModels(async (model) => {
        return await ai.models.generateContent({
          model,
          contents: `LIVE PUBLIC SCHOOL CONTEXT:\n${safeContext}\n\nTelegram User (${senderName}) Question:\n${questionText}`,
          config: {
            systemInstruction:
              'អ្នកជា Telegram Bot ជំនួយការប្រចាំវិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់។ ឆ្លើយជាភាសាខ្មែរសុភាពរាបសារ ខ្លីច្បាស់ល្មម (៣ ទៅ ៧ ប្រយោគ) សមស្របសម្រាប់អានក្នុង Telegram និងមិនបញ្ចេញទិន្នន័យឯកជនរបស់សិស្សដទៃឡើយ។',
          },
        });
      });

      return (aiResp?.text || '').trim().slice(0, 3500) || 'សូមអភ័យទោស ខ្ញុំមិនអាចឆ្លើយសំណួរនេះបានទេនៅពេលនេះ។';
    } catch {
      return 'សូមអភ័យទោស ប្រព័ន្ធ AI កំពុងរវល់បណ្ដោះអាសន្ន។ សូមសាកល្បងម្ដងទៀតបន្តិចក្រោយ ឬប្រើ /school, /notices។';
    }
  }

  async function processIncomingTelegramUpdate(
    update: any,
    source: 'webhook' | 'poll',
    sendReply = true
  ): Promise<TelegramInteractionItem | null> {
    const msg = update?.message;
    if (!msg || !msg.chat?.id || typeof msg.text !== 'string') return null;
    if (msg.from?.is_bot) return null;

    const chatId = String(msg.chat.id);
    const senderName =
      `${msg.from?.first_name || ''} ${msg.from?.last_name || ''}`.trim() ||
      msg.from?.username ||
      'អ្នកប្រើ Telegram';
    const incomingText = msg.text.trim().slice(0, 1200);
    if (!incomingText) return null;

    const replyText = await buildInteractiveBotReply(incomingText, senderName);
    if (sendReply) {
      await sendTelegramReplyText(chatId, replyText);
    }

    const item: TelegramInteractionItem = {
      id: `tg-int-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      chatId,
      senderName,
      incomingText,
      replyText,
      source,
      timestamp: new Date().toISOString(),
    };
    recordTelegramInteraction(item);
    return item;
  }

  async function pollTelegramInteractiveUpdates(): Promise<{
    processedCount: number;
    items: TelegramInteractionItem[];
  }> {
    const token = resolveActiveTelegramToken();
    if (!token || telegramInteractiveState.isPolling) {
      return { processedCount: 0, items: [] };
    }
    telegramInteractiveState.isPolling = true;
    const processedItems: TelegramInteractionItem[] = [];
    try {
      const offsetParam =
        telegramInteractiveState.lastUpdateOffset > 0
          ? `?offset=${telegramInteractiveState.lastUpdateOffset + 1}&limit=10`
          : '?offset=-5&limit=5';
      const resp = await fetch(`https://api.telegram.org/bot${token}/getUpdates${offsetParam}`);
      const data = await resp.json().catch(() => null);
      if (data?.ok && Array.isArray(data.result)) {
        for (const upd of data.result) {
          if (typeof upd.update_id === 'number' && upd.update_id > telegramInteractiveState.lastUpdateOffset) {
            telegramInteractiveState.lastUpdateOffset = upd.update_id;
          }
          const processed = await processIncomingTelegramUpdate(upd, 'poll', true);
          if (processed) processedItems.push(processed);
        }
      }
    } catch {
      // ignore transient network errors during background poll
    } finally {
      telegramInteractiveState.isPolling = false;
    }
    return { processedCount: processedItems.length, items: processedItems };
  }

  // Telegram Webhook Endpoint (Protected by secret token or URL secret)
  app.post('/api/telegram/webhook/:secret?', async (req, res) => {
    const headerSecret = String(req.headers['x-telegram-bot-api-secret-token'] || '');
    const paramSecret = String(req.params.secret || '');
    const expected = telegramInteractiveState.webhookSecret;
    const provided = headerSecret || paramSecret;
    if (!provided || provided.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(provided), Buffer.from(expected))) {
      return res.status(403).json({ ok: false, error: 'Forbidden webhook secret' });
    }
    try {
      await processIncomingTelegramUpdate(req.body, 'webhook', true);
      res.json({ ok: true });
    } catch {
      res.json({ ok: true });
    }
  });

  app.get('/api/telegram/interactive-status', requireAuth(['admin', 'director', 'teacher']), (req, res) => {
    res.json({
      ok: true,
      autoReplyEnabled: telegramInteractiveState.autoReplyEnabled,
      webhookUrl: telegramInteractiveState.webhookUrl,
      webhookPathHint: `/api/telegram/webhook/${telegramInteractiveState.webhookSecret}`,
      recentInteractions: telegramInteractiveState.recentInteractions,
      hasToken: Boolean(resolveActiveTelegramToken()),
    });
  });

  app.post('/api/telegram/interactive-config', requireAuth(['admin', 'director']), async (req, res) => {
    const { autoReplyEnabled, webhookBaseUrl } = req.body || {};

    if (typeof autoReplyEnabled === 'boolean') {
      telegramInteractiveState.autoReplyEnabled = autoReplyEnabled;
      if (telegramInteractiveState.pollTimer) {
        clearInterval(telegramInteractiveState.pollTimer);
        telegramInteractiveState.pollTimer = null;
      }
      if (autoReplyEnabled) {
        telegramInteractiveState.pollTimer = setInterval(() => {
          pollTelegramInteractiveUpdates().catch(() => {});
        }, 12000);
        // Immediate check on enable
        pollTelegramInteractiveUpdates().catch(() => {});
      }
    }

    if (typeof webhookBaseUrl === 'string') {
      const token = resolveActiveTelegramToken();
      if (!token) {
        return res.status(400).json({ ok: false, error: 'សូមកំណត់ TELEGRAM_BOT_TOKEN ជាមុនសិន' });
      }
      const trimmedBase = webhookBaseUrl.trim().replace(/\/+$/, '');
      if (!trimmedBase) {
        await fetch(`https://api.telegram.org/bot${token}/deleteWebhook`).catch(() => {});
        telegramInteractiveState.webhookUrl = '';
      } else {
        let parsedUrl: URL;
        try {
          parsedUrl = new URL(trimmedBase);
        } catch {
          return res.status(400).json({ ok: false, error: 'ទម្រង់ Webhook Base URL មិនត្រឹមត្រូវទេ' });
        }
        if (parsedUrl.protocol !== 'https:') {
          return res.status(400).json({ ok: false, error: 'Telegram Webhook តម្រូវឱ្យប្រើ HTTPS URL ប៉ុណ្ណោះ' });
        }
        const fullWebhook = `${parsedUrl.origin}/api/telegram/webhook/${telegramInteractiveState.webhookSecret}`;
        const tgResp = await fetch(`https://api.telegram.org/bot${token}/setWebhook`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            url: fullWebhook,
            secret_token: telegramInteractiveState.webhookSecret,
          }),
        });
        const tgJson = await tgResp.json().catch(() => null);
        if (!tgJson?.ok) {
          return res.status(400).json({ ok: false, error: tgJson?.description || 'មិនអាចកំណត់ Webhook បានទេ' });
        }
        telegramInteractiveState.webhookUrl = fullWebhook;
      }
    }

    res.json({
      ok: true,
      autoReplyEnabled: telegramInteractiveState.autoReplyEnabled,
      webhookUrl: telegramInteractiveState.webhookUrl,
      recentInteractions: telegramInteractiveState.recentInteractions,
    });
  });

  app.post('/api/telegram/sync-replies', requireAuth(['admin', 'director', 'teacher']), async (req, res) => {
    const token = resolveActiveTelegramToken();
    if (!token) {
      return res.status(400).json({ ok: false, error: 'មិនទាន់បានកំណត់ TELEGRAM_BOT_TOKEN លើ Server ទេ' });
    }
    const { processedCount, items } = await pollTelegramInteractiveUpdates();
    res.json({
      ok: true,
      processedCount,
      newItems: items,
      recentInteractions: telegramInteractiveState.recentInteractions,
    });
  });

  app.post('/api/telegram/test-bot-reply', requireAuth(['admin', 'director', 'teacher']), async (req, res) => {
    const authSession = (req as any).authSession as ServerAuthSession;
    const messageText = String(req.body?.message || '/school').trim().slice(0, 1000);
    const sendToTelegram = Boolean(req.body?.sendToTelegram);
    const destChatId = String(req.body?.chatId || telegramRuntimeConfig.chatId || '').trim();

    const replyText = await buildInteractiveBotReply(messageText, authSession.name || 'Staff');
    let sentLive = false;
    if (sendToTelegram && destChatId) {
      sentLive = await sendTelegramReplyText(destChatId, replyText);
    }

    const item: TelegramInteractionItem = {
      id: `tg-test-${Date.now()}`,
      chatId: destChatId || 'preview',
      senderName: authSession.name || 'Test User',
      incomingText: messageText,
      replyText,
      source: 'test',
      timestamp: new Date().toISOString(),
    };
    recordTelegramInteraction(item);

    res.json({
      ok: true,
      replyText,
      sentLive,
      recentInteractions: telegramInteractiveState.recentInteractions,
    });
  });

  // -------------------------------------------------------------
  // Feature 11: AI Grade Sheet & Attendance Sheet OCR Auto-Import
  // -------------------------------------------------------------
  app.post('/api/ai/ocr-import', requireAuth(['admin', 'director', 'teacher']), async (req, res) => {
    const ai = createServerGeminiClient();
    if (!ai) {
      return res.status(503).json({
        ok: false,
        error: 'មិនទាន់បានកំណត់ GEMINI_API_KEY នៅលើ Server នៅឡើយទេ (Settings -> Secrets)',
      });
    }

    const mode = req.body?.mode === 'attendance' ? 'attendance' : 'grades';
    const rawMime = String(req.body?.mimeType || '').trim().toLowerCase().split(';')[0];
    const b64 = String(req.body?.imageBase64 || '').replace(/^data:[^;]+;base64,/, '').trim();
    const studentsList = Array.isArray(req.body?.students) ? req.body.students.slice(0, 120) : [];
    const subjectsList = Array.isArray(req.body?.subjects) ? req.body.subjects.slice(0, 20) : [];

    const allowedMimes = ['image/png', 'image/jpeg', 'image/webp', 'application/pdf'];
    if (!allowedMimes.includes(rawMime)) {
      return res.status(400).json({ ok: false, error: 'គាំទ្រតែ PNG, JPG, WebP ឬ PDF ប៉ុណ្ណោះ' });
    }
    if (!b64 || b64.length > 6_800_000) {
      return res.status(400).json({ ok: false, error: 'ទំហំរូបភាព/ឯកសារធំពេក (តូចជាង 4.5MB)' });
    }
    if (studentsList.length === 0) {
      return res.status(400).json({ ok: false, error: 'មិនមានបញ្ជីសិស្សក្នុងថ្នាក់សម្រាប់ផ្គូផ្គងទេ' });
    }

    const compactStudents = studentsList.map((s: any) => ({
      id: String(s.id || ''),
      studentId: String(s.studentId || ''),
      khmerName: String(s.khmerName || ''),
    }));
    const validStudentIds = new Set(compactStudents.map((s: any) => s.id));
    const compactSubjects = subjectsList.map((sb: any) => ({
      id: String(sb.id || ''),
      nameKm: String(sb.nameKm || ''),
    }));
    const validSubjectIds = new Set(compactSubjects.map((sb: any) => sb.id));

    try {
      if (mode === 'attendance') {
        const prompt = [
          `បញ្ជីសិស្សក្នុងថ្នាក់ (សម្រាប់ផ្គូផ្គង ID)៖`,
          JSON.stringify(compactStudents),
          ``,
          `សូមអានតារាងវត្តមានពីរូបភាព/PDF នេះ រួចផ្គូផ្គងជាមួយ matchedStudentId ក្នុងបញ្ជីខាងលើ។`,
          `តម្លៃ status ត្រូវតែជាមួយក្នុងចំណោម៖ present, absent_permission, absent_no_permission, late, early_leave។`,
          `ប្រសិនបើមានសញ្ញា ✓ ឬ P ឬទទេធម្មតាសម្រាប់វត្តមាន សូមដាក់ present; អវត្តមានមានច្បាប់/A(P) -> absent_permission; អវត្តមានឥតច្បាប់/A/អវត្តមាន -> absent_no_permission; មកយឺត/L -> late។`,
        ].join('\n');

        const { result: response, model: usedModel } = await runWithGeminiModels(async (model) => {
          return await ai.models.generateContent({
            model,
            contents: {
              parts: [{ inlineData: { mimeType: rawMime, data: b64 } }, { text: prompt }],
            },
            config: {
              systemInstruction:
                'អ្នកជាជំនួយការ OCR វិភាគសន្លឹកវត្តមានសិស្សកម្ពុជា។ ផ្គូផ្គងឈ្មោះសិស្ស និងស្ថានភាពឱ្យបានត្រឹមត្រូវបំផុតតាមបញ្ជី JSON។',
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  summaryKm: { type: Type.STRING },
                  rows: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        matchedStudentId: { type: Type.STRING },
                        studentNameFound: { type: Type.STRING },
                        status: { type: Type.STRING },
                        reason: { type: Type.STRING },
                      },
                      required: ['matchedStudentId', 'studentNameFound', 'status'],
                    },
                  },
                },
                required: ['summaryKm', 'rows'],
              },
            },
          });
        });

        const parsed = JSON.parse((response?.text || '{}').trim());
        const allowedStatuses = new Set([
          'present',
          'absent_permission',
          'absent_no_permission',
          'late',
          'early_leave',
        ]);
        const safeRows = (Array.isArray(parsed?.rows) ? parsed.rows : [])
          .filter((r: any) => r && validStudentIds.has(String(r.matchedStudentId || '')))
          .map((r: any) => ({
            matchedStudentId: String(r.matchedStudentId),
            studentNameFound: String(r.studentNameFound || '').slice(0, 120),
            status: allowedStatuses.has(r.status) ? r.status : 'present',
            reason: String(r.reason || '').slice(0, 160),
          }));

        return res.json({
          ok: true,
          mode: 'attendance',
          model: usedModel,
          summaryKm: String(parsed?.summaryKm || '').trim(),
          rows: safeRows,
        });
      }

      // mode === 'grades'
      const prompt = [
        `បញ្ជីសិស្សក្នុងថ្នាក់៖`,
        JSON.stringify(compactStudents),
        `បញ្ជីមុខវិជ្ជាក្នុងការប្រឡង៖`,
        JSON.stringify(compactSubjects),
        ``,
        `សូមអានតារាងពិន្ទុពីរូបភាព/PDF នេះ រួចផ្គូផ្គងសិស្សទៅ matchedStudentId និងពិន្ទុតាម subjectId នីមួយៗ។`,
      ].join('\n');

      const { result: response, model: usedModel } = await runWithGeminiModels(async (model) => {
        return await ai.models.generateContent({
          model,
          contents: {
            parts: [{ inlineData: { mimeType: rawMime, data: b64 } }, { text: prompt }],
          },
          config: {
            systemInstruction:
              'អ្នកជាជំនួយការ OCR វិភាគតារាងពិន្ទុសិស្សវិទ្យាល័យ។ ទាញតួលេខពិន្ទុ និងឈ្មោះសិស្សឱ្យត្រឹមត្រូវបំផុតតាមបញ្ជី ID។',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                summaryKm: { type: Type.STRING },
                rows: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      matchedStudentId: { type: Type.STRING },
                      studentNameFound: { type: Type.STRING },
                      subjectScores: {
                        type: Type.ARRAY,
                        items: {
                          type: Type.OBJECT,
                          properties: {
                            subjectId: { type: Type.STRING },
                            score: { type: Type.NUMBER },
                          },
                          required: ['subjectId', 'score'],
                        },
                      },
                    },
                    required: ['matchedStudentId', 'studentNameFound', 'subjectScores'],
                  },
                },
              },
              required: ['summaryKm', 'rows'],
            },
          },
        });
      });

      const parsed = JSON.parse((response?.text || '{}').trim());
      const safeRows = (Array.isArray(parsed?.rows) ? parsed.rows : [])
        .filter((r: any) => r && validStudentIds.has(String(r.matchedStudentId || '')))
        .map((r: any) => {
          const scoreMap: Record<string, number> = {};
          for (const item of Array.isArray(r.subjectScores) ? r.subjectScores : []) {
            const sbId = String(item?.subjectId || '');
            const num = Number(item?.score);
            if (validSubjectIds.has(sbId) && !Number.isNaN(num)) {
              scoreMap[sbId] = Math.max(0, Math.min(150, num));
            }
          }
          return {
            matchedStudentId: String(r.matchedStudentId),
            studentNameFound: String(r.studentNameFound || '').slice(0, 120),
            scores: scoreMap,
          };
        });

      return res.json({
        ok: true,
        mode: 'grades',
        model: usedModel,
        summaryKm: String(parsed?.summaryKm || '').trim(),
        rows: safeRows,
      });
    } catch (err: any) {
      const { statusCode, message } = extractGeminiErrorInfo(err);
      console.error('Gemini OCR Import error:', statusCode, err?.message || err);
      res.status(statusCode).json({ ok: false, error: message });
    }
  });

  // -------------------------------------------------------------
  // Feature 12: AI Essay & Writing Rubric Grader
  // -------------------------------------------------------------
  app.post('/api/ai/grade-essay', requireAuth(['admin', 'director', 'teacher']), async (req, res) => {
    const ai = createServerGeminiClient();
    if (!ai) {
      return res.status(503).json({
        ok: false,
        error: 'មិនទាន់បានកំណត់ GEMINI_API_KEY នៅលើ Server នៅឡើយទេ (Settings -> Secrets)',
      });
    }

    const promptTopic = String(req.body?.promptTopic || '').trim().slice(0, 600);
    const gradeLevel = String(req.body?.gradeLevel || 'ថ្នាក់ទី ១២').trim().slice(0, 64);
    const studentName = String(req.body?.studentName || 'សិស្ស').trim().slice(0, 120);
    const maxScore = Math.max(10, Math.min(150, Number(req.body?.maxScore) || 100));
    const essayText = String(req.body?.essayText || '').trim().slice(0, 18000);
    const rawAtt = req.body?.attachment;

    let binaryPart: { inlineData: { mimeType: string; data: string } } | null = null;
    if (rawAtt?.data) {
      const mime = String(rawAtt.mimeType || '').trim().toLowerCase().split(';')[0];
      const b64 = String(rawAtt.data || '').replace(/^data:[^;]+;base64,/, '').trim();
      if (!['image/png', 'image/jpeg', 'image/webp', 'application/pdf'].includes(mime)) {
        return res.status(400).json({ ok: false, error: 'គាំទ្រតែ PNG, JPG, WebP ឬ PDF ប៉ុណ្ណោះ' });
      }
      if (b64.length > 6_800_000) {
        return res.status(400).json({ ok: false, error: 'ឯកសារភ្ជាប់ធំពេក (តូចជាង 4.5MB)' });
      }
      binaryPart = { inlineData: { mimeType: mime, data: b64 } };
    }

    if (!essayText && !binaryPart) {
      return res.status(400).json({ ok: false, error: 'សូមបញ្ចូលអត្ថបទសំណេរ ឬភ្ជាប់រូបភាពកិច្ចការសិស្ស' });
    }

    try {
      const textPrompt = [
        `កម្រិតថ្នាក់៖ ${gradeLevel} | ឈ្មោះសិស្ស៖ ${studentName}`,
        `ប្រធានបទសំណេរ៖ ${promptTopic || 'តែងសេចក្ដីទូទៅ'}`,
        `ពិន្ទុពេញសរុប៖ ${maxScore}`,
        essayText ? `=== អត្ថបទសំណេររបស់សិស្ស ===\n${essayText}` : 'សូមអានអត្ថបទសំណេរពីរូបភាព/ឯកសារភ្ជាប់។',
        `សូមដាក់ពិន្ទុ និងកែតម្រូវដោយផ្អែកលើក្រិត្យក្រម ៤ ផ្នែក (ខ្លឹមសារ & អំណះអំណាង, រចនាសម្ព័ន្ធតែងសេចក្ដី, អក្ខរាវិរុទ្ធ & វេយ្យាករណ៍, គំនិតច្នៃប្រឌិត & វោហារសាស្ត្រ) ឱ្យផលបូក maxScore នៃផ្នែកទាំង ៤ ស្មើ ${maxScore}។`,
      ].join('\n\n');

      const contents: any = binaryPart ? { parts: [binaryPart, { text: textPrompt }] } : textPrompt;

      const { result: response, model: usedModel } = await runWithGeminiModels(async (model) => {
        return await ai.models.generateContent({
          model,
          contents,
          config: {
            systemInstruction:
              'អ្នកជាគ្រូបង្រៀនភាសាខ្មែរ និងគរុកោសល្យកម្រិតវិទ្យាល័យ។ ចូរវាយតម្លៃសំណេរសិស្សដោយយុត្តិធម៌ ស្ថាបនា ចង្អុលបង្ហាញកំហុសអក្ខរាវិរុទ្ធ/ឃ្លាប្រយោគជាក់លាក់ និងផ្ដល់យោបល់កែលម្អជាភាសាខ្មែរ។',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                totalScore: { type: Type.NUMBER },
                gradeLetter: { type: Type.STRING },
                criteria: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      nameKm: { type: Type.STRING },
                      score: { type: Type.NUMBER },
                      maxScore: { type: Type.NUMBER },
                      feedbackKm: { type: Type.STRING },
                    },
                    required: ['nameKm', 'score', 'maxScore', 'feedbackKm'],
                  },
                },
                strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
                improvements: { type: Type.ARRAY, items: { type: Type.STRING } },
                spellingAndGrammarNotes: { type: Type.ARRAY, items: { type: Type.STRING } },
                teacherComment: { type: Type.STRING },
              },
              required: [
                'totalScore',
                'gradeLetter',
                'criteria',
                'strengths',
                'improvements',
                'spellingAndGrammarNotes',
                'teacherComment',
              ],
            },
          },
        });
      });

      const parsed = JSON.parse((response?.text || '{}').trim());
      res.json({
        ok: true,
        model: usedModel,
        maxScore,
        totalScore: Math.max(0, Math.min(maxScore, Number(parsed?.totalScore) || 0)),
        gradeLetter: String(parsed?.gradeLetter || 'C').slice(0, 4),
        criteria: Array.isArray(parsed?.criteria) ? parsed.criteria.slice(0, 6) : [],
        strengths: Array.isArray(parsed?.strengths) ? parsed.strengths.slice(0, 6) : [],
        improvements: Array.isArray(parsed?.improvements) ? parsed.improvements.slice(0, 6) : [],
        spellingAndGrammarNotes: Array.isArray(parsed?.spellingAndGrammarNotes)
          ? parsed.spellingAndGrammarNotes.slice(0, 8)
          : [],
        teacherComment: String(parsed?.teacherComment || '').trim(),
      });
    } catch (err: any) {
      const { statusCode, message } = extractGeminiErrorInfo(err);
      console.error('Gemini Grade Essay error:', statusCode, err?.message || err);
      res.status(statusCode).json({ ok: false, error: message });
    }
  });

  // -------------------------------------------------------------
  // Feature 13: AI Khmer School Poster & Event Flyer Studio
  // -------------------------------------------------------------
  app.post('/api/ai/poster-design', requireAuth(['admin', 'director', 'teacher']), async (req, res) => {
    const ai = createServerGeminiClient();
    if (!ai) {
      return res.status(503).json({
        ok: false,
        error: 'មិនទាន់បានកំណត់ GEMINI_API_KEY នៅលើ Server នៅឡើយទេ (Settings -> Secrets)',
      });
    }

    const topic = String(req.body?.topic || '').trim().slice(0, 300);
    const eventDate = String(req.body?.eventDate || '').trim().slice(0, 100);
    const venue = String(req.body?.venue || 'វិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់').trim().slice(0, 180);
    const audience = String(req.body?.audience || 'សិស្ស គ្រូ និងអាណាព្យាបាល').trim().slice(0, 140);
    const accentPreset = String(req.body?.accentPreset || 'royal_gold').trim().slice(0, 40);

    if (!topic) {
      return res.status(400).json({ ok: false, error: 'សូមបញ្ចូលប្រធានបទកម្មវិធី ឬសេចក្ដីប្រកាសជាមុនសិន' });
    }

    try {
      const prompt = [
        `សូមរចនាខ្លឹមសារសម្រាប់ផ្ទាំងផ្សព្វផ្សាយផ្លូវការ (School Poster) របស់ វិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់៖`,
        `ប្រធានបទ៖ ${topic}`,
        `កាលបរិច្ឆេទ/ពេលវេលា៖ ${eventDate || 'តាមការកំណត់របស់សាលា'}`,
        `ទីកន្លែង៖ ${venue}`,
        `គោលដៅ៖ ${audience}`,
        `រចនាបថពណ៌៖ ${accentPreset}`,
      ].join('\n');

      const { result: response, model: usedModel } = await runWithGeminiModels(async (model) => {
        return await ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            systemInstruction:
              'អ្នកជាអ្នករចនាផ្ទាំងផ្សព្វផ្សាយ និងទំនាក់ទំនងសាធារណៈនៃវិទ្យាល័យកម្ពុជា។ សរសេរចំណងជើងខ្លីទាក់ទាញ ខ្លឹមសារខ្មែរផ្លូវការច្បាស់លាស់ និងសង្ខេបងាយអានលើផ្ទាំង Poster។',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                badgeLabel: { type: Type.STRING },
                headlineKm: { type: Type.STRING },
                subheadlineKm: { type: Type.STRING },
                eventDateLine: { type: Type.STRING },
                venueLine: { type: Type.STRING },
                highlights: { type: Type.ARRAY, items: { type: Type.STRING } },
                callToAction: { type: Type.STRING },
                footerNote: { type: Type.STRING },
                noticeTitle: { type: Type.STRING },
                noticeContent: { type: Type.STRING },
              },
              required: [
                'badgeLabel',
                'headlineKm',
                'subheadlineKm',
                'eventDateLine',
                'venueLine',
                'highlights',
                'callToAction',
                'footerNote',
                'noticeTitle',
                'noticeContent',
              ],
            },
          },
        });
      });

      const parsed = JSON.parse((response?.text || '{}').trim());
      res.json({
        ok: true,
        model: usedModel,
        accentPreset,
        poster: {
          badgeLabel: String(parsed?.badgeLabel || 'កម្មវិធីពិសេសសាលារៀន').trim(),
          headlineKm: String(parsed?.headlineKm || topic).trim(),
          subheadlineKm: String(parsed?.subheadlineKm || '').trim(),
          eventDateLine: String(parsed?.eventDateLine || eventDate || 'តាមការកំណត់').trim(),
          venueLine: String(parsed?.venueLine || venue).trim(),
          highlights: Array.isArray(parsed?.highlights) ? parsed.highlights.slice(0, 5) : [],
          callToAction: String(parsed?.callToAction || 'សូមអញ្ជើញចូលរួមឱ្យបានគ្រប់ៗគ្នា').trim(),
          footerNote: String(parsed?.footerNote || 'គណៈគ្រប់គ្រង វិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់').trim(),
          noticeTitle: String(parsed?.noticeTitle || topic).trim(),
          noticeContent: String(parsed?.noticeContent || '').trim(),
        },
      });
    } catch (err: any) {
      const { statusCode, message } = extractGeminiErrorInfo(err);
      console.error('Gemini Poster Design error:', statusCode, err?.message || err);
      res.status(statusCode).json({ ok: false, error: message });
    }
  });

  // -------------------------------------------------------------
  // Feature 14: AI Conflict-Free Timetable Generator
  // -------------------------------------------------------------
  app.post('/api/ai/generate-timetable', requireAuth(['admin', 'director', 'teacher']), async (req, res) => {
    const ai = createServerGeminiClient();
    if (!ai) {
      return res.status(503).json({
        ok: false,
        error: 'មិនទាន់បានកំណត់ GEMINI_API_KEY នៅលើ Server នៅឡើយទេ (Settings > Secrets)',
      });
    }

    const VALID_DAYS = ['ច័ន្ទ', 'អង្គារ', 'ពុធ', 'ព្រហស្បតិ៍', 'សុក្រ', 'សៅរ៍'] as const;
    const PERIOD_TIMES: Record<number, { startTime: string; endTime: string }> = {
      1: { startTime: '07:00', endTime: '07:50' },
      2: { startTime: '07:55', endTime: '08:45' },
      3: { startTime: '09:00', endTime: '09:50' },
      4: { startTime: '09:55', endTime: '10:45' },
      5: { startTime: '13:30', endTime: '14:20' },
      6: { startTime: '14:25', endTime: '15:15' },
    };

    const rawClasses = Array.isArray(req.body?.classes) ? req.body.classes.slice(0, 40) : [];
    const rawTeachers = Array.isArray(req.body?.teachers) ? req.body.teachers.slice(0, 120) : [];
    const rawSubjects = Array.isArray(req.body?.subjects) ? req.body.subjects.slice(0, 40) : [];
    const rawExisting = Array.isArray(req.body?.existingSlots) ? req.body.existingSlots.slice(0, 1500) : [];
    const rawTargetIds = Array.isArray(req.body?.targetClassIds) ? req.body.targetClassIds.slice(0, 40) : [];
    const replaceExisting = Boolean(req.body?.replaceExisting);
    const extraInstructions = String(req.body?.extraInstructions || '').trim().slice(0, 600);

    const selectedDays = (Array.isArray(req.body?.days) ? req.body.days : [...VALID_DAYS]).filter((d: any) =>
      VALID_DAYS.includes(d)
    ) as string[];
    const activeDays = selectedDays.length > 0 ? selectedDays : [...VALID_DAYS];

    const selectedPeriods = (Array.isArray(req.body?.periods) ? req.body.periods : [1, 2, 3, 4, 5, 6])
      .map((p: any) => Number(p))
      .filter((p: number) => p >= 1 && p <= 6);
    const activePeriods: number[] = selectedPeriods.length > 0 ? Array.from(new Set<number>(selectedPeriods)).sort((a, b) => a - b) : [1, 2, 3, 4];

    if (rawClasses.length === 0 || rawTeachers.length === 0 || rawSubjects.length === 0) {
      return res.status(400).json({
        ok: false,
        error: 'ត្រូវការទិន្នន័យថ្នាក់រៀន គ្រូបង្រៀន និងមុខវិជ្ជាយ៉ាងតិច ១ ដើម្បីរៀបចំកាលវិភាគ!',
      });
    }

    const classMap = new Map<string, any>(rawClasses.map((c: any) => [String(c.id), c]));
    const teacherMap = new Map<string, any>(rawTeachers.map((t: any) => [String(t.id), t]));
    const subjectMap = new Map<string, any>(rawSubjects.map((s: any) => [String(s.id), s]));

    const targetClassIds = (rawTargetIds.length > 0 ? rawTargetIds : rawClasses.map((c: any) => c.id))
      .map((id: any) => String(id))
      .filter((id: string) => classMap.has(id));

    if (targetClassIds.length === 0) {
      return res.status(400).json({ ok: false, error: 'សូមជ្រើសរើសថ្នាក់រៀនយ៉ាងតិច ១!' });
    }

    const targetClassSet = new Set(targetClassIds);
    const preservedSlots = replaceExisting
      ? rawExisting.filter((s: any) => !targetClassSet.has(String(s.classId)))
      : rawExisting;

    try {
      const targetClassesPayload = targetClassIds.map((id: string) => {
        const c = classMap.get(id);
        return { id: c.id, name: c.name, gradeLevel: c.gradeLevel, roomNumber: c.roomNumber || 'បន្ទប់ ១០១' };
      });
      const teachersPayload = rawTeachers.map((t: any) => ({
        id: t.id,
        name: t.name,
        subjects: Array.isArray(t.subjects) ? t.subjects : [],
        assignedClassId: t.assignedClassId || '',
      }));
      const subjectsPayload = rawSubjects.map((s: any) => ({
        id: s.id,
        nameKm: s.nameKm,
        hoursPerWeek: Number(s.hoursPerWeek) || 2,
      }));
      const busySlotsCompact = preservedSlots.map((s: any) => ({
        classId: s.classId,
        dayOfWeek: s.dayOfWeek,
        period: Number(s.period),
        teacherId: s.teacherId,
        room: s.room,
      }));

      const prompt = [
        'សូមរៀបចំកាលវិភាគសិក្សាប្រចាំសប្ដាហ៍ដោយគ្មានការប៉ះទង្គិច (Conflict-Free Timetable) សម្រាប់ថ្នាក់រៀនខាងក្រោម៖',
        `ថ្ងៃសិក្សាអនុញ្ញាត: ${activeDays.join(', ')}`,
        `ម៉ោងសិក្សាអនុញ្ញាត: ${activePeriods.map((p) => `ម៉ោងទី ${p}`).join(', ')}`,
        `ថ្នាក់រៀនគោលដៅ (${targetClassesPayload.length} ថ្នាក់): ${JSON.stringify(targetClassesPayload)}`,
        `បញ្ជីមុខវិជ្ជា & ចំនួនម៉ោង/សប្ដាហ៍: ${JSON.stringify(subjectsPayload)}`,
        `បញ្ជីគ្រូបង្រៀន & ឯកទេស: ${JSON.stringify(teachersPayload)}`,
        busySlotsCompact.length > 0
          ? `ម៉ោងជាប់រវល់ដែលត្រូវជៀសវាងដាច់ខាត (Preserved Occupied Slots): ${JSON.stringify(busySlotsCompact.slice(0, 300))}`
          : 'មិនមានម៉ោងកក់ទុកមុនទេ។',
        extraInstructions ? `តម្រូវការបន្ថែមពីអ្នកប្រើប្រាស់៖ ${extraInstructions}` : '',
        'លក្ខខណ្ឌតឹងរ៉ឹង៖',
        '១. គ្រូម្នាក់មិនអាចបង្រៀន ២ ថ្នាក់ក្នុងថ្ងៃ និងម៉ោងតែមួយបានទេ។',
        '២. ថ្នាក់មួយមិនអាចមាន ២ មុខវិជ្ជាក្នុងថ្ងៃ និងម៉ោងតែមួយបានទេ។',
        '៣. ជ្រើសរើសគ្រូដែលមានឯកទេសត្រូវនឹងមុខវិជ្ជា (teacher.subjects ត្រូវនឹង subject.nameKm) ជាអាទិភាព។',
        '៤. បែងចែកមុខវិជ្ជាឱ្យរាយស្មើគ្នាពេញសប្ដាហ៍ និងខិតខំឱ្យគ្រប់តាម hoursPerWeek តាមដែលម៉ោងសរុបអាចដាក់បាន។',
      ]
        .filter(Boolean)
        .join('\n\n');

      const { result: response, model: usedModel } = await runWithGeminiModels(async (model) => {
        return await ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            systemInstruction:
              'អ្នកជាប្រព័ន្ធ AI ជំនាញរៀបចំកាលវិភាគសាលារៀន (Automated School Timetabler)។ ត្រឡប់ JSON ត្រឹមត្រូវ ១០០% ដោយប្រើតែ classId, subjectId, teacherId, dayOfWeek និង period ដែលបានផ្ដល់ឱ្យប៉ុណ្ណោះ។',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                summaryKm: { type: Type.STRING },
                slots: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      classId: { type: Type.STRING },
                      dayOfWeek: { type: Type.STRING },
                      period: { type: Type.INTEGER },
                      subjectId: { type: Type.STRING },
                      teacherId: { type: Type.STRING },
                      room: { type: Type.STRING },
                    },
                    required: ['classId', 'dayOfWeek', 'period', 'subjectId', 'teacherId'],
                  },
                },
              },
              required: ['summaryKm', 'slots'],
            },
          },
        });
      });

      const parsed = JSON.parse((response?.text || '{}').trim());
      const aiRawSlots: any[] = Array.isArray(parsed?.slots) ? parsed.slots : [];

      // Deterministic conflict-free enforcement & auto-repair
      const classCellUsed = new Set<string>();
      const teacherCellUsed = new Set<string>();
      const roomCellUsed = new Set<string>();

      const normRoom = (r: string) => String(r || '').trim().replace(/\s+/g, ' ').toLowerCase();

      for (const s of preservedSlots) {
        const d = String(s.dayOfWeek || '');
        const p = Number(s.period);
        if (s.classId) classCellUsed.add(`${s.classId}__${d}__${p}`);
        if (s.teacherId) teacherCellUsed.add(`${s.teacherId}__${d}__${p}`);
        const nr = normRoom(s.room);
        if (nr) roomCellUsed.add(`${nr}__${d}__${p}`);
      }

      const verifiedSlots: Array<{
        classId: string;
        dayOfWeek: string;
        period: number;
        startTime: string;
        endTime: string;
        subjectId: string;
        subjectName: string;
        teacherId: string;
        teacherName: string;
        room: string;
      }> = [];
      let repairedCount = 0;

      const findMatchingTeacher = (subj: any) => {
        const sName = String(subj?.nameKm || '').toLowerCase();
        return (
          rawTeachers.find((t: any) =>
            Array.isArray(t.subjects) &&
            t.subjects.some((ts: string) => {
              const l = String(ts || '').toLowerCase();
              return l.includes(sName) || sName.includes(l);
            })
          ) || rawTeachers[0]
        );
      };

      const tryPlaceSlot = (
        classId: string,
        subjectId: string,
        teacherId: string,
        preferredDay: string,
        preferredPeriod: number,
        preferredRoom: string
      ): boolean => {
        const cls = classMap.get(classId);
        const subj = subjectMap.get(subjectId);
        const teacher = teacherMap.get(teacherId) || findMatchingTeacher(subj);
        if (!cls || !subj || !teacher) return false;

        const baseRoom = String(preferredRoom || cls.roomNumber || `បន្ទប់ ${cls.name}`).trim();

        const tryAt = (d: string, p: number): boolean => {
          const cKey = `${cls.id}__${d}__${p}`;
          const tKey = `${teacher.id}__${d}__${p}`;
          if (classCellUsed.has(cKey) || teacherCellUsed.has(tKey)) return false;

          let finalRoom = baseRoom;
          const nr = normRoom(finalRoom);
          if (nr && roomCellUsed.has(`${nr}__${d}__${p}`)) {
            // Try class's own room if preferredRoom collided, otherwise fail this cell
            const clsRoom = String(cls.roomNumber || '').trim();
            const ncr = normRoom(clsRoom);
            if (clsRoom && ncr !== nr && !roomCellUsed.has(`${ncr}__${d}__${p}`)) {
              finalRoom = clsRoom;
            } else {
              return false;
            }
          }

          classCellUsed.add(cKey);
          teacherCellUsed.add(tKey);
          const finalNormRoom = normRoom(finalRoom);
          if (finalNormRoom) roomCellUsed.add(`${finalNormRoom}__${d}__${p}`);

          const times = PERIOD_TIMES[p] || PERIOD_TIMES[1];
          verifiedSlots.push({
            classId: cls.id,
            dayOfWeek: d,
            period: p,
            startTime: times.startTime,
            endTime: times.endTime,
            subjectId: subj.id,
            subjectName: subj.nameKm || 'មុខវិជ្ជា',
            teacherId: teacher.id,
            teacherName: teacher.name || 'គ្រូបង្រៀន',
            room: finalRoom,
          });
          return true;
        };

        if (
          activeDays.includes(preferredDay) &&
          activePeriods.includes(preferredPeriod) &&
          tryAt(preferredDay, preferredPeriod)
        ) {
          return true;
        }

        // Deterministic collision repair: find next conflict-free (day, period)
        for (const d of activeDays) {
          for (const p of activePeriods) {
            if (tryAt(d, p)) {
              repairedCount++;
              return true;
            }
          }
        }
        return false;
      };

      for (const s of aiRawSlots) {
        const classId = String(s?.classId || '');
        if (!targetClassSet.has(classId)) continue;
        const subjectId = subjectMap.has(String(s?.subjectId))
          ? String(s.subjectId)
          : String(rawSubjects[0].id);
        const subjObj = subjectMap.get(subjectId);
        const teacherId = teacherMap.has(String(s?.teacherId))
          ? String(s.teacherId)
          : String(findMatchingTeacher(subjObj)?.id || rawTeachers[0].id);
        const day = String(s?.dayOfWeek || activeDays[0]);
        const period = Number(s?.period) || activePeriods[0];
        const room = String(s?.room || '');

        tryPlaceSlot(classId, subjectId, teacherId, day, period, room);
      }

      // If AI left any target class completely unscheduled, fill deterministically
      for (const cid of targetClassIds) {
        const hasSlotsForClass = verifiedSlots.some((vs) => vs.classId === cid);
        if (!hasSlotsForClass) {
          const cls = classMap.get(cid);
          for (const subj of rawSubjects) {
            const hrs = Math.min(Math.max(1, Number(subj.hoursPerWeek) || 2), 6);
            const matchedTeacher = findMatchingTeacher(subj);
            for (let k = 0; k < hrs; k++) {
              const d = activeDays[(k + rawSubjects.indexOf(subj)) % activeDays.length];
              const p = activePeriods[k % activePeriods.length];
              tryPlaceSlot(cid, subj.id, matchedTeacher.id, d, p, cls?.roomNumber || '');
            }
          }
        }
      }

      res.json({
        ok: true,
        model: usedModel,
        summaryKm: String(
          parsed?.summaryKm ||
            `បានរៀបចំកាលវិភាគសរុប ${verifiedSlots.length} ម៉ោងដោយជោគជ័យ (គ្មានការប៉ះទង្គិចម៉ោងគ្រូ និងបន្ទប់)។`
        ).trim(),
        slots: verifiedSlots,
        replacedClassIds: replaceExisting ? targetClassIds : [],
        conflictCount: 0,
        repairedCount,
      });
    } catch (err: any) {
      const { statusCode, message } = extractGeminiErrorInfo(err);
      console.error('Gemini Generate Timetable error:', statusCode, err?.message || err);
      res.status(statusCode).json({ ok: false, error: message });
    }
  });

  // -------------------------------------------------------------
  // Feature 15: Exam Bank Files & Folders Upload / Preview / Download
  // -------------------------------------------------------------

  const SAFE_INLINE_MIME_TYPES = new Set([
    'application/pdf',
    'image/png',
    'image/jpeg',
    'image/jpg',
    'image/webp',
    'image/gif',
    'text/plain',
    'audio/mpeg',
    'audio/mp3',
    'audio/wav',
    'audio/ogg',
    'video/mp4',
    'video/webm',
  ]);

  app.post(
    '/api/exam-files/upload',
    requireAuth(['admin', 'director', 'teacher']),
    async (req, res) => {
      try {
        const incoming = Array.isArray(req.body?.files) ? req.body.files.slice(0, 30) : [];
        if (incoming.length === 0) {
          return res.status(400).json({ ok: false, error: 'សូមជ្រើសរើសឯកសារ ឬ Folder យ៉ាងតិច ១!' });
        }

        const savedFiles: Array<{
          id: string;
          name: string;
          relativePath?: string;
          mimeType: string;
          sizeBytes: number;
          fileUrl: string;
          storedName: string;
          uploadedAt: string;
        }> = [];

        for (let i = 0; i < incoming.length; i++) {
          const item = incoming[i];
          const originalName = path.basename(String(item?.name || `document-${i + 1}`)).slice(0, 180);
          const relPath = item?.relativePath
            ? String(item.relativePath)
                .replace(/\\/g, '/')
                .replace(/\.\./g, '')
                .slice(0, 300)
            : undefined;
          const mimeType = String(item?.mimeType || 'application/octet-stream').slice(0, 120);
          const rawB64 = String(item?.base64Data || '').replace(/^data:[^;]+;base64,/, '');
          if (!rawB64) continue;

          const buffer = Buffer.from(rawB64, 'base64');
          if (buffer.length === 0) continue;
          if (buffer.length > 15 * 1024 * 1024) {
            return res.status(413).json({
              ok: false,
              error: `ឯកសារ "${originalName}" មានទំហំធំជាង 15MB!`,
            });
          }

          const extMatch = path.extname(originalName).replace(/[^a-zA-Z0-9.]/g, '').slice(0, 12);
          const storedName = `exam-${Date.now()}-${crypto.randomBytes(4).toString('hex')}${extMatch}`;
          const targetPath = path.join(examFilesDir, storedName);
          fs.writeFileSync(targetPath, buffer);
          fs.writeFileSync(
            path.join(examFilesDir, `${storedName}.meta.json`),
            JSON.stringify({ name: originalName, mimeType, sizeBytes: buffer.length })
          );

          savedFiles.push({
            id: `exf-${Date.now()}-${i}-${crypto.randomBytes(2).toString('hex')}`,
            name: originalName,
            relativePath: relPath,
            mimeType,
            sizeBytes: buffer.length,
            fileUrl: `/api/exam-files/${encodeURIComponent(storedName)}`,
            storedName,
            uploadedAt: new Date().toISOString(),
          });
        }

        if (savedFiles.length === 0) {
          return res.status(400).json({ ok: false, error: 'មិនមានឯកសារត្រឹមត្រូវសម្រាប់ផ្ទុកឡើងទេ!' });
        }

        res.json({ ok: true, files: savedFiles });
      } catch (err: any) {
        console.error('Exam file upload error:', err);
        res.status(500).json({ ok: false, error: err?.message || 'បរាជ័យក្នុងការផ្ទុកឯកសារ' });
      }
    }
  );

  app.get('/api/exam-files/:storedName', (req, res) => {
    try {
      const storedName = path.basename(String(req.params.storedName || ''));
      if (!/^[a-zA-Z0-9._-]+$/.test(storedName) || storedName.endsWith('.meta.json')) {
        return res.status(400).json({ ok: false, error: 'Invalid file name' });
      }
      const targetPath = path.join(examFilesDir, storedName);
      if (!fs.existsSync(targetPath)) {
        return res.status(404).json({ ok: false, error: 'រកមិនឃើញឯកសារទេ' });
      }

      let originalName = storedName;
      let mimeType = 'application/octet-stream';
      const metaPath = path.join(examFilesDir, `${storedName}.meta.json`);
      if (fs.existsSync(metaPath)) {
        try {
          const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
          if (meta?.name) originalName = String(meta.name);
          if (meta?.mimeType) mimeType = String(meta.mimeType);
        } catch {
          // ignore malformed meta
        }
      }

      const forceDownload = req.query.download === '1';
      const canInline = !forceDownload && SAFE_INLINE_MIME_TYPES.has(mimeType.toLowerCase());
      const encodedName = encodeURIComponent(originalName);

      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Type', canInline ? mimeType : 'application/octet-stream');
      res.setHeader(
        'Content-Disposition',
        `${canInline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodedName}`
      );
      fs.createReadStream(targetPath).pipe(res);
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Error reading file' });
    }
  });

  app.delete(
    '/api/exam-files/:storedName',
    requireAuth(['admin', 'director', 'teacher']),
    (req, res) => {
      try {
        const storedName = path.basename(String(req.params.storedName || ''));
        if (!/^[a-zA-Z0-9._-]+$/.test(storedName)) {
          return res.status(400).json({ ok: false, error: 'Invalid file name' });
        }
        const targetPath = path.join(examFilesDir, storedName);
        const metaPath = path.join(examFilesDir, `${storedName}.meta.json`);
        if (fs.existsSync(targetPath)) fs.unlinkSync(targetPath);
        if (fs.existsSync(metaPath)) fs.unlinkSync(metaPath);
        res.json({ ok: true });
      } catch (err: any) {
        res.status(500).json({ ok: false, error: err?.message || 'Failed to delete file' });
      }
    }
  );

  // -------------------------------------------------------------
  // Feature 16: Exam Paper -> MCQ Quiz / Study Flashcards Converter
  // -------------------------------------------------------------
  app.post(
    '/api/ai/convert-exam-paper',
    requireAuth(['admin', 'director', 'teacher', 'student', 'parent']),
    async (req, res) => {
      const ai = createServerGeminiClient();
      if (!ai) {
        return res.status(503).json({
          ok: false,
          error:
            'មិនទាន់បានកំណត់ GEMINI_API_KEY នៅលើ Server នៅឡើយទេ (សូមកំណត់ក្នុង Settings -> Secrets របស់ AI Studio)',
        });
      }

      const authSession = (req as any).authSession as ServerAuthSession;
      const isPortalUser = authSession.role === 'student' || authSession.role === 'parent';
      const mode = req.body?.mode === 'flashcards' ? 'flashcards' : 'quiz';

      if (mode === 'quiz' && isPortalUser) {
        return res.status(403).json({
          ok: false,
          error: 'មានតែគណៈគ្រប់គ្រង និងគ្រូបង្រៀនប៉ុណ្ណោះដែលអាចបំប្លែងវិញ្ញាសាទៅជាតេស្ត MCQ ផ្លូវការ',
        });
      }

      const title = String(req.body?.title || 'វិញ្ញាសាសិក្សា').trim().slice(0, 160);
      const gradeLevel = String(req.body?.gradeLevel || 'ថ្នាក់ទី ១២').trim().slice(0, 64);
      const subjectName = String(req.body?.subjectName || 'មុខវិជ្ជាទូទៅ').trim().slice(0, 100);
      const contentMarkdown = String(req.body?.contentMarkdown || '').trim().slice(0, 14000);
      const answerKey = String(req.body?.answerKey || '').trim().slice(0, 8000);
      const count = Math.min(10, Math.max(4, Number(req.body?.count) || 6));
      const attachments = Array.isArray(req.body?.attachments) ? req.body.attachments.slice(0, 2) : [];

      const inlineParts: any[] = [];
      for (const att of attachments) {
        const storedName = path.basename(String(att?.storedName || ''));
        if (!storedName || !/^[a-zA-Z0-9._-]+$/.test(storedName)) continue;
        const filePath = path.join(examFilesDir, storedName);
        if (!fs.existsSync(filePath)) continue;
        const stat = fs.statSync(filePath);
        if (stat.size <= 0 || stat.size > 4_500_000) continue;
        const mime = String(att?.mimeType || '').toLowerCase().split(';')[0];
        if (!['image/png', 'image/jpeg', 'image/webp', 'application/pdf'].includes(mime)) continue;
        const data = fs.readFileSync(filePath).toString('base64');
        inlineParts.push({ inlineData: { mimeType: mime, data } });
      }

      if (!contentMarkdown && inlineParts.length === 0) {
        return res.status(400).json({
          ok: false,
          error: 'វិញ្ញាសានេះមិនទាន់មានអត្ថបទ ឬឯកសារ PDF/រូបភាពសម្រាប់ AI បំប្លែងនៅឡើយទេ',
        });
      }

      try {
        if (mode === 'quiz') {
          const textPrompt = [
            `សូមបំប្លែងវិញ្ញាសាខាងក្រោមទៅជាតេស្តសំណួរពហុជ្រើសរើស (MCQ) ចំនួន ${count} សំណួរជាភាសាខ្មែរ។`,
            `ចំណងជើងវិញ្ញាសា៖ ${title} · ${gradeLevel} · ${subjectName}`,
            contentMarkdown ? `ខ្លឹមសារវិញ្ញាសា៖\n${contentMarkdown}` : '',
            answerKey ? `អត្រាកំណែយោង៖\n${answerKey}` : '',
            'សំណួរនីមួយៗត្រូវមានជម្រើស ៤ (A, B, C, D) ចម្លើយត្រឹមត្រូវ (0-3) និងការពន្យល់ខ្លីច្បាស់លាស់។',
          ]
            .filter(Boolean)
            .join('\n\n');

          const { result: response, model: usedModel } = await runWithGeminiModels(async (model) => {
            return await ai.models.generateContent({
              model,
              contents: inlineParts.length > 0 ? [...inlineParts, { text: textPrompt }] : textPrompt,
              config: {
                systemInstruction:
                  'អ្នកជាគ្រូជំនាញនៅវិទ្យាល័យកម្ពុជា ដែលបំប្លែងវិញ្ញាសាប្រឡងទៅជាសំណួរ MCQ ត្រឹមត្រូវ ផ្ទៀងផ្ទាត់ការគណនា និងសរសេរជាភាសាខ្មែរផ្លូវការ។',
                ...(model === 'gemini-4-hydrogen'
                  ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                  : {}),
                responseMimeType: 'application/json',
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    questions: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          prompt: { type: Type.STRING },
                          options: { type: Type.ARRAY, items: { type: Type.STRING } },
                          correctIndex: { type: Type.INTEGER },
                          explanation: { type: Type.STRING },
                        },
                        required: ['prompt', 'options', 'correctIndex', 'explanation'],
                      },
                    },
                  },
                  required: ['title', 'questions'],
                },
              },
            });
          });

          const parsed = JSON.parse((response?.text || '{}').trim());
          const qs = Array.isArray(parsed?.questions)
            ? parsed.questions.slice(0, 10).map((q: any, idx: number) => ({
                id: `qq-conv-${Date.now()}-${idx}`,
                prompt: String(q?.prompt || '').trim(),
                options: [
                  String(q?.options?.[0] || 'ក'),
                  String(q?.options?.[1] || 'ខ'),
                  String(q?.options?.[2] || 'គ'),
                  String(q?.options?.[3] || 'ឃ'),
                ] as [string, string, string, string],
                correctIndex: Math.min(3, Math.max(0, Number(q?.correctIndex) || 0)),
                explanation: String(q?.explanation || '').trim(),
              }))
            : [];

          return res.json({
            ok: true,
            mode: 'quiz',
            model: usedModel,
            title: String(parsed?.title || `តេស្ត MCQ៖ ${title}`).trim(),
            questions: qs,
          });
        }

        // Mode: Study Flashcards & Key Formulas
        const textPrompt = [
          `សូមសង្ខេបវិញ្ញាសានេះទៅជាបណ្ណរំលឹកមេរៀន (Study Flashcards) ចំនួន ${count} បណ្ណ និងរូបមន្ត/ចំណុចគន្លឹះសំខាន់ៗជាភាសាខ្មែរ។`,
          `ចំណងជើង៖ ${title} · ${gradeLevel} · ${subjectName}`,
          contentMarkdown ? `ខ្លឹមសារវិញ្ញាសា៖\n${contentMarkdown}` : '',
          answerKey ? `អត្រាកំណែ៖\n${answerKey}` : '',
        ]
          .filter(Boolean)
          .join('\n\n');

        const { result: response, model: usedModel } = await runWithGeminiModels(async (model) => {
          return await ai.models.generateContent({
            model,
            contents: inlineParts.length > 0 ? [...inlineParts, { text: textPrompt }] : textPrompt,
            config: {
              systemInstruction:
                'អ្នកជាគ្រូបង្រៀនបំប៉នដ៏ពូកែនៅវិទ្យាល័យកម្ពុជា។ សូមបំប្លែងវិញ្ញាសាទៅជា Flashcards ខ្លីៗងាយចងចាំ រូបមន្តស្នូល និងគន្លឹះដោះស្រាយសម្រាប់សិស្ស។',
              ...(model === 'gemini-4-hydrogen'
                ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                : {}),
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  summaryKm: { type: Type.STRING },
                  keyFormulas: { type: Type.ARRAY, items: { type: Type.STRING } },
                  flashcards: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        frontKm: { type: Type.STRING, description: 'Question or concept prompt' },
                        backKm: { type: Type.STRING, description: 'Concise clear answer or formula' },
                        tipKm: { type: Type.STRING, description: 'Exam tip or common pitfall to avoid' },
                      },
                      required: ['frontKm', 'backKm', 'tipKm'],
                    },
                  },
                },
                required: ['summaryKm', 'keyFormulas', 'flashcards'],
              },
            },
          });
        });

        const parsed = JSON.parse((response?.text || '{}').trim());
        return res.json({
          ok: true,
          mode: 'flashcards',
          model: usedModel,
          title,
          summaryKm: String(parsed?.summaryKm || '').trim(),
          keyFormulas: Array.isArray(parsed?.keyFormulas) ? parsed.keyFormulas.slice(0, 8) : [],
          flashcards: Array.isArray(parsed?.flashcards) ? parsed.flashcards.slice(0, 12) : [],
        });
      } catch (err: any) {
        const { statusCode, message } = extractGeminiErrorInfo(err);
        console.error('Gemini Convert Exam Paper error:', statusCode, err?.message || err);
        res.status(statusCode).json({ ok: false, error: message });
      }
    }
  );

  // -------------------------------------------------------------
  // Feature 17: Adaptive Weak-Subject Practice Quiz Generator
  // -------------------------------------------------------------
  app.post(
    '/api/ai/adaptive-practice',
    requireAuth(['admin', 'director', 'teacher', 'student', 'parent']),
    async (req, res) => {
      const ai = createServerGeminiClient();
      if (!ai) {
        return res.status(503).json({
          ok: false,
          error:
            'មិនទាន់បានកំណត់ GEMINI_API_KEY នៅលើ Server នៅឡើយទេ (សូមកំណត់ក្នុង Settings -> Secrets របស់ AI Studio)',
        });
      }

      const studentName = String(req.body?.studentName || 'សិស្ស').trim().slice(0, 100);
      const gradeLevel = String(req.body?.gradeLevel || 'ថ្នាក់ទី ១២').trim().slice(0, 64);
      const targetSubjectName = String(req.body?.targetSubjectName || '').trim().slice(0, 100);
      const weakSubjects = Array.isArray(req.body?.weakSubjects) ? req.body.weakSubjects.slice(0, 5) : [];
      const count = Math.min(8, Math.max(4, Number(req.body?.count) || 5));

      const chosenSubject =
        targetSubjectName ||
        String(weakSubjects[0]?.subjectName || 'គណិតវិទ្យា').trim();

      const weakDigest =
        weakSubjects.length > 0
          ? weakSubjects
              .map(
                (w: any) =>
                  `${String(w.subjectName || '')}: មធ្យមភាគ ${Number(w.avgPercent ?? 0)}%`
              )
              .join(', ')
          : `ផ្ដោតលើមុខវិជ្ជា ${chosenSubject}`;

      try {
        const prompt = [
          `សូមបង្កើតតេស្តបំប៉នតាមចំណុចខ្សោយ (Adaptive Practice) ចំនួន ${count} សំណួរ MCQ ជាភាសាខ្មែរ។`,
          `សិស្ស៖ ${studentName} (${gradeLevel})`,
          `មុខវិជ្ជាគោលដៅ៖ ${chosenSubject}`,
          `ទិន្នន័យចំណុចខ្សោយ៖ ${weakDigest}`,
          'សំណួរត្រូវរៀបចំពីកម្រិតមូលដ្ឋានគ្រឹះទៅមធ្យម ជួយពង្រឹងចំណុចដែលសិស្សខ្សោយ ព្រមទាំងមានការពន្យល់ជំហានដោះស្រាយលម្អិតក្រោយពេលប្រគល់ចម្លើយ។',
        ].join('\n');

        const { result: response, model: usedModel } = await runWithGeminiModels(async (model) => {
          return await ai.models.generateContent({
            model,
            contents: prompt,
            config: {
              systemInstruction:
                'អ្នកជាគ្រូបង្រៀនបំប៉ន AI សម្រាប់សិស្សវិទ្យាល័យកម្ពុជា។ បង្កើតលំហាត់អនុវត្តចំគោលដៅចំណុចខ្សោយ ដោយផ្ទៀងផ្ទាត់ចម្លើយ និងការគណនាឱ្យត្រឹមត្រូវ ១០០%។',
              ...(model === 'gemini-4-hydrogen'
                ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                : {}),
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  subjectName: { type: Type.STRING },
                  focusNoteKm: { type: Type.STRING, description: 'Short tailored study tip in Khmer' },
                  questions: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        prompt: { type: Type.STRING },
                        options: { type: Type.ARRAY, items: { type: Type.STRING } },
                        correctIndex: { type: Type.INTEGER },
                        explanation: { type: Type.STRING },
                      },
                      required: ['prompt', 'options', 'correctIndex', 'explanation'],
                    },
                  },
                },
                required: ['title', 'subjectName', 'focusNoteKm', 'questions'],
              },
            },
          });
        });

        const parsed = JSON.parse((response?.text || '{}').trim());
        const qs = Array.isArray(parsed?.questions)
          ? parsed.questions.slice(0, 10).map((q: any, idx: number) => ({
              id: `qq-adp-${Date.now()}-${idx}`,
              prompt: String(q?.prompt || '').trim(),
              options: [
                String(q?.options?.[0] || 'ក'),
                String(q?.options?.[1] || 'ខ'),
                String(q?.options?.[2] || 'គ'),
                String(q?.options?.[3] || 'ឃ'),
              ] as [string, string, string, string],
              correctIndex: Math.min(3, Math.max(0, Number(q?.correctIndex) || 0)),
              explanation: String(q?.explanation || '').trim(),
            }))
          : [];

        res.json({
          ok: true,
          model: usedModel,
          title: String(parsed?.title || `តេស្តបំប៉ន៖ ${chosenSubject}`).trim(),
          subjectName: String(parsed?.subjectName || chosenSubject).trim(),
          focusNoteKm: String(parsed?.focusNoteKm || '').trim(),
          questions: qs,
        });
      } catch (err: any) {
        const { statusCode, message } = extractGeminiErrorInfo(err);
        console.error('Gemini Adaptive Practice error:', statusCode, err?.message || err);
        res.status(statusCode).json({ ok: false, error: message });
      }
    }
  );

  // -------------------------------------------------------------
  // Feature 18: Predictive Cohort & Subject Mastery Trend Analytics
  // -------------------------------------------------------------
  app.post(
    '/api/ai/trend-analytics',
    requireAuth(['admin', 'director', 'teacher']),
    async (req, res) => {
      const ai = createServerGeminiClient();
      if (!ai) {
        return res.status(503).json({
          ok: false,
          error:
            'មិនទាន់បានកំណត់ GEMINI_API_KEY នៅលើ Server នៅឡើយទេ (សូមកំណត់ក្នុង Settings -> Secrets របស់ AI Studio)',
        });
      }

      const analyticsDigest = req.body?.analyticsDigest;
      if (!analyticsDigest || typeof analyticsDigest !== 'object') {
        return res.status(400).json({ ok: false, error: 'គ្មានទិន្នន័យវិភាគនិន្នាការទេ' });
      }

      const compactDigest = JSON.stringify(analyticsDigest).slice(0, 18000);

      try {
        const { result: response, model: usedModel } = await runWithGeminiModels(async (model) => {
          return await ai.models.generateContent({
            model,
            contents: [
              'សូមវិភាគទិន្នន័យនិន្នាការប្រឡង និងវត្តមានខាងក្រោម ដើម្បីព្យាករណ៍ហានិភ័យ ស្វែងរកសិស្សធ្លាក់ពិន្ទុគំហុក និងស្នើផែនការបង្រៀនបំប៉នតាមថ្នាក់ជាភាសាខ្មែរ។',
              `=== DETERMINISTIC COHORT DIGEST (JSON) ===\n${compactDigest}`,
            ].join('\n\n'),
            config: {
              systemInstruction:
                'អ្នកជាទីប្រឹក្សាវិភាគទិន្នន័យអប់រំ និងព្យាករណ៍លទ្ធផលសិក្សានៃវិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់។ ត្រូវប្រើតែតួលេខ និងឈ្មោះពិតពី JSON ដែលបានផ្ដល់ឱ្យប៉ុណ្ណោះ ហាមប្រឌិតទិន្នន័យ។',
              ...(model === 'gemini-4-hydrogen'
                ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                : {}),
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  headlineKm: { type: Type.STRING },
                  overallRiskLevel: { type: Type.STRING, description: 'low, medium, or high' },
                  cohortForecastKm: { type: Type.STRING },
                  criticalDropsInsightKm: { type: Type.STRING },
                  classActionPlans: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        className: { type: Type.STRING },
                        weakSubjects: { type: Type.STRING },
                        priorityActionKm: { type: Type.STRING },
                      },
                      required: ['className', 'weakSubjects', 'priorityActionKm'],
                    },
                  },
                  examReadinessPlanKm: { type: Type.STRING },
                  telegramAlertDraftKm: { type: Type.STRING },
                  noticeDraftKm: { type: Type.STRING },
                },
                required: [
                  'headlineKm',
                  'overallRiskLevel',
                  'cohortForecastKm',
                  'criticalDropsInsightKm',
                  'classActionPlans',
                  'examReadinessPlanKm',
                  'telegramAlertDraftKm',
                  'noticeDraftKm',
                ],
              },
            },
          });
        });

        const parsed = JSON.parse((response?.text || '{}').trim());
        res.json({
          ok: true,
          model: usedModel,
          headlineKm: String(parsed?.headlineKm || '').trim(),
          overallRiskLevel: ['low', 'medium', 'high'].includes(parsed?.overallRiskLevel)
            ? parsed.overallRiskLevel
            : 'medium',
          cohortForecastKm: String(parsed?.cohortForecastKm || '').trim(),
          criticalDropsInsightKm: String(parsed?.criticalDropsInsightKm || '').trim(),
          classActionPlans: Array.isArray(parsed?.classActionPlans) ? parsed.classActionPlans.slice(0, 10) : [],
          examReadinessPlanKm: String(parsed?.examReadinessPlanKm || '').trim(),
          telegramAlertDraftKm: String(parsed?.telegramAlertDraftKm || '').trim(),
          noticeDraftKm: String(parsed?.noticeDraftKm || '').trim(),
          generatedAt: new Date().toISOString(),
        });
      } catch (err: any) {
        const { statusCode, message } = extractGeminiErrorInfo(err);
        console.error('Gemini Trend Analytics error:', statusCode, err?.message || err);
        res.status(statusCode).json({ ok: false, error: message });
      }
    }
  );

  // -------------------------------------------------------------
  // Feature 19: Batch Multi-Sheet OCR (Homework Grading & Attendance Sheet)
  // -------------------------------------------------------------
  app.post(
    '/api/ai/batch-scan-sheets',
    requireAuth(['admin', 'director', 'teacher']),
    async (req, res) => {
      const ai = createServerGeminiClient();
      if (!ai) {
        return res.status(503).json({
          ok: false,
          error:
            'មិនទាន់បានកំណត់ GEMINI_API_KEY នៅលើ Server នៅឡើយទេ (សូមកំណត់ក្នុង Settings -> Secrets របស់ AI Studio)',
        });
      }

      const mode = req.body?.mode === 'attendance' ? 'attendance' : 'grading';
      const className = String(req.body?.className || 'ថ្នាក់រៀន').trim().slice(0, 80);
      const topicOrDate = String(req.body?.topicOrDate || '').trim().slice(0, 160);
      const maxScore = Math.min(200, Math.max(10, Number(req.body?.maxScore) || 100));
      const rosterHints = Array.isArray(req.body?.rosterHints) ? req.body.rosterHints.slice(0, 80) : [];
      const rawSheets = Array.isArray(req.body?.sheets) ? req.body.sheets.slice(0, 6) : [];

      if (rawSheets.length === 0) {
        return res.status(400).json({ ok: false, error: 'សូមភ្ជាប់រូបភាព ឬ PDF យ៉ាងតិច ១ សន្លឹកជាមុនសិន' });
      }

      const allowedMimes = ['image/png', 'image/jpeg', 'image/webp', 'application/pdf'];
      const sheetParts: any[] = [];
      const sheetNames: string[] = [];

      for (let i = 0; i < rawSheets.length; i++) {
        const s = rawSheets[i];
        const mime = String(s?.mimeType || '').toLowerCase().split(';')[0];
        const b64 = String(s?.data || '').replace(/^data:[^;]+;base64,/, '').trim();
        const name = String(s?.name || `sheet-${i + 1}`).slice(0, 120);
        if (!allowedMimes.includes(mime) || !b64 || b64.length > 6_800_000) {
          return res.status(400).json({
            ok: false,
            error: `ឯកសារ "${name}" ត្រូវតែជា PNG/JPG/WebP/PDF និងតូចជាង 4.5MB`,
          });
        }
        sheetNames.push(name);
        sheetParts.push({ text: `--- ឯកសារលេខ ${i + 1}: ${name} ---` });
        sheetParts.push({ inlineData: { mimeType: mime, data: b64 } });
      }

      const rosterJson = JSON.stringify(rosterHints).slice(0, 8000);

      try {
        const instructionText =
          mode === 'attendance'
            ? [
                `សូមអានបញ្ជីវត្តមានសរសេរដៃ/បោះពុម្ពទាំង ${sheetParts.length / 2} សន្លឹក សម្រាប់ថ្នាក់ ${className} (${topicOrDate || 'ថ្ងៃនេះ'})។`,
                `បញ្ជីឈ្មោះសិស្សពិតក្នុងថ្នាក់ (ROSTER HINTS JSON)៖ ${rosterJson}`,
                'ដកស្រង់ឈ្មោះសិស្សម្នាក់ៗពីសន្លឹកវត្តមាន ផ្គូផ្គងទៅនឹង matchedStudentId និង matchedStudentName ពីបញ្ជី ROSTER (បើមិនប្រាកដ សូមដាក់ matchedStudentId ទទេ និង confidence = low) រួចកំណត់ status: present (មករៀន), absent (ឥតច្បាប់), excused (មានច្បាប់), ឬ late (យឺត)។',
              ].join('\n\n')
            : [
                `សូមអាន និងកែដាក់ពិន្ទុកិច្ចការ/សន្លឹកចម្លើយសិស្សទាំងអស់ (ពិន្ទុពេញ ${maxScore}) សម្រាប់ថ្នាក់ ${className} លើប្រធានបទ "${topicOrDate || 'លំហាត់/កិច្ចការសិស្ស'}"។`,
                `បញ្ជីឈ្មោះសិស្សក្នុងថ្នាក់ (ROSTER HINTS JSON)៖ ${rosterJson}`,
                'សម្រាប់កិច្ចការសិស្សនីមួយៗ សូមអានឈ្មោះនៅលើសន្លឹកកិច្ចការ ផ្គូផ្គងទៅនឹង matchedStudentId ក្នុង ROSTER ដាក់ពិន្ទុត្រឹមត្រូវតាមការធ្វើលំហាត់/សំណេរ និងសរសេរមតិកែលម្អខ្លីជាភាសាខ្មែរ។',
              ].join('\n\n');

        const { result: response, model: usedModel } = await runWithGeminiModels(async (model) => {
          return await ai.models.generateContent({
            model,
            contents: {
              parts: [...sheetParts, { text: instructionText }],
            },
            config: {
              systemInstruction:
                'អ្នកជាប្រព័ន្ធ OCR និងគ្រូជំនួយដ៏សុក្រឹតប្រចាំវិទ្យាល័យកម្ពុជា។ ដកស្រង់ទិន្នន័យពិតពីរូបភាព/PDF ផ្គូផ្គងឈ្មោះខ្មែរឱ្យត្រូវតាមបញ្ជីឈ្មោះសិស្ស និងរៀបចំលទ្ធផលជា JSON។',
              ...(model === 'gemini-4-hydrogen'
                ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                : {}),
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  summaryKm: { type: Type.STRING },
                  rows: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        sheetName: { type: Type.STRING },
                        detectedName: { type: Type.STRING },
                        matchedStudentId: { type: Type.STRING },
                        matchedStudentName: { type: Type.STRING },
                        score: { type: Type.NUMBER },
                        maxScore: { type: Type.NUMBER },
                        status: {
                          type: Type.STRING,
                          description: 'present, absent, excused, late, or graded',
                        },
                        feedbackOrNoteKm: { type: Type.STRING },
                        confidence: { type: Type.STRING, description: 'high, medium, or low' },
                      },
                      required: [
                        'sheetName',
                        'detectedName',
                        'matchedStudentId',
                        'matchedStudentName',
                        'score',
                        'maxScore',
                        'status',
                        'feedbackOrNoteKm',
                        'confidence',
                      ],
                    },
                  },
                },
                required: ['summaryKm', 'rows'],
              },
            },
          });
        });

        const parsed = JSON.parse((response?.text || '{}').trim());
        res.json({
          ok: true,
          mode,
          model: usedModel,
          summaryKm: String(parsed?.summaryKm || '').trim(),
          rows: Array.isArray(parsed?.rows) ? parsed.rows : [],
          sheetCount: sheetNames.length,
        });
      } catch (err: any) {
        const { statusCode, message } = extractGeminiErrorInfo(err);
        console.error('Gemini Batch Scan Sheets error:', statusCode, err?.message || err);
        res.status(statusCode).json({ ok: false, error: message });
      }
    }
  );

  app.get('/api/device/capabilities', (req, res) => {
    const userAgent = req.headers['user-agent'] || '';
    const isMobile = /mobile|android|iphone|ipad|phone/i.test(userAgent);
    const isTablet = /tablet|ipad/i.test(userAgent);
    res.json({
      deviceType: isMobile ? (isTablet ? 'tablet' : 'mobile') : 'desktop',
      isMobile,
      userAgent,
      capabilities: {
        touchOptimized: isMobile,
        responsiveColumns: isMobile ? 1 : 3,
        supportsRealTimeSync: true,
        cloudDatabaseOnline: true,
      },
    });
  });

  // -------------------------------------------------------------
  // Feature 10: Real-Time Live Voice WebSocket Bridge (gemini-3.8-live)
  // -------------------------------------------------------------
  const httpServer = http.createServer(app);
  const liveVoiceWss = new WebSocketServer({ noServer: true });

  httpServer.on('upgrade', (request, socket, head) => {
    try {
      const parsedUrl = new URL(request.url || '/', 'http://localhost');
      if (parsedUrl.pathname !== '/api/ai/live-voice') {
        return; // Let Vite or other upgrade listeners handle non-live-voice upgrades
      }
      const token =
        parsedUrl.searchParams.get('token') ||
        (String(request.headers.authorization || '').toLowerCase().startsWith('bearer ')
          ? String(request.headers.authorization || '').slice(7).trim()
          : '');
      const session = token ? verifySessionToken(token) : null;
      if (!session) {
        socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
        socket.destroy();
        return;
      }

      liveVoiceWss.handleUpgrade(request, socket, head, (ws) => {
        liveVoiceWss.emit('connection', ws, request, session);
      });
    } catch {
      socket.destroy();
    }
  });

  liveVoiceWss.on('connection', async (clientWs: WebSocket, _req: any, authSession: ServerAuthSession) => {
    const ai = createServerGeminiClient();
    if (!ai) {
      clientWs.send(
        JSON.stringify({
          type: 'error',
          error: 'មិនទាន់បានកំណត់ GEMINI_API_KEY នៅលើ Server នៅឡើយទេ (Settings > Secrets)',
        })
      );
      clientWs.close();
      return;
    }

    const isPortalUser = authSession.role === 'student' || authSession.role === 'parent';
    let liveSession: any = null;
    let isClosing = false;

    const connectLiveGemini = async (schoolSummaryText = '') => {
      try {
        const policyLines =
          aiMemoryStore.policies.length > 0
            ? `School policies: ${aiMemoryStore.policies.map((p) => `${p.title}: ${p.content}`).join(' | ')}`
            : '';
        const sysPrompt = [
          'អ្នកគឺជា «ជំនួយការ AI សំឡេងផ្ទាល់» របស់វិទ្យាល័យសម្ដេចតេជោហ៊ុនសែនស្ទឹងត្រង់។',
          'សូមនិយាយឆ្លើយតបជាភាសាខ្មែរច្បាស់ៗ សុភាពរាបសារ ខ្លីល្មមងាយស្ដាប់ និងរហ័សទាន់ចិត្ត។',
          isPortalUser
            ? 'អ្នកសួរជាសិស្ស ឬអាណាព្យាបាល៖ ឆ្លើយតែព័ត៌មានសិក្សាទូទៅ និងការណែនាំមេរៀន។'
            : 'អ្នកសួរជាគណៈគ្រប់គ្រង ឬគ្រូបង្រៀន៖ អាចជួយសង្ខេបស្ថានភាពសាលា និងផ្ដល់យោបល់ដឹកនាំបាន។',
          policyLines,
          schoolSummaryText ? `Live School Context: ${schoolSummaryText.slice(0, 6000)}` : '',
        ]
          .filter(Boolean)
          .join(' ');

        liveSession = await ai.live.connect({
          model: 'gemini-3.8-live',
          config: {
            responseModalities: [Modality.AUDIO],
            speechConfig: {
              voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } },
            },
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            systemInstruction: sysPrompt,
          },
          callbacks: {
            onmessage: (message: LiveServerMessage) => {
              if (isClosing || clientWs.readyState !== WebSocket.OPEN) return;
              const content = message.serverContent;
              if (content?.inputTranscription?.text) {
                clientWs.send(
                  JSON.stringify({ type: 'input_transcript', text: content.inputTranscription.text })
                );
              }
              if (content?.outputTranscription?.text) {
                clientWs.send(
                  JSON.stringify({ type: 'output_transcript', text: content.outputTranscription.text })
                );
              }
              for (const part of content?.modelTurn?.parts ?? []) {
                if (part.inlineData?.data) {
                  clientWs.send(JSON.stringify({ type: 'audio', audio: part.inlineData.data }));
                }
              }
              if (content?.interrupted) {
                clientWs.send(JSON.stringify({ type: 'interrupted' }));
              }
            },
            onerror: (err: any) => {
              if (!isClosing && clientWs.readyState === WebSocket.OPEN) {
                clientWs.send(
                  JSON.stringify({
                    type: 'error',
                    error: err?.message || 'មានបញ្ហាតភ្ជាប់សំឡេងផ្ទាល់ជាមួយ AI',
                  })
                );
              }
            },
            onclose: () => {
              if (!isClosing && clientWs.readyState === WebSocket.OPEN) {
                clientWs.send(JSON.stringify({ type: 'closed' }));
                clientWs.close();
              }
            },
          },
        });

        if (clientWs.readyState === WebSocket.OPEN) {
          clientWs.send(JSON.stringify({ type: 'ready' }));
        }
      } catch (err: any) {
        const { message } = extractGeminiErrorInfo(err);
        if (clientWs.readyState === WebSocket.OPEN) {
          clientWs.send(JSON.stringify({ type: 'error', error: message }));
          clientWs.close();
        }
      }
    };

    let startedConnect = false;
    const autoStartTimer = setTimeout(() => {
      if (!startedConnect && !isClosing) {
        startedConnect = true;
        connectLiveGemini('');
      }
    }, 600);

    clientWs.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString());
        if (msg.type === 'setup' && !startedConnect) {
          startedConnect = true;
          clearTimeout(autoStartTimer);
          connectLiveGemini(typeof msg.schoolContext === 'string' ? msg.schoolContext : '');
          return;
        }
        if (msg.audio && liveSession) {
          liveSession.sendRealtimeInput({
            audio: { data: msg.audio, mimeType: 'audio/pcm;rate=16000' },
          });
        } else if (msg.text && liveSession) {
          liveSession.sendClientContent({
            turns: [{ role: 'user', parts: [{ text: String(msg.text).slice(0, 1000) }] }],
            turnComplete: true,
          });
        }
      } catch {
        // ignore malformed WS frames
      }
    });

    clientWs.on('close', () => {
      isClosing = true;
      clearTimeout(autoStartTimer);
      try {
        liveSession?.close?.();
      } catch {
        // ignore
      }
    });
  });

  // -------------------------------------------------------------
  // Frontend Serving (Vite middleware in dev, Static in production)
  // -------------------------------------------------------------

  if (process.env.NODE_ENV === 'production') {
    app.use(express.static(path.join(__dirname, 'dist')));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        return res.status(404).json({ ok: false, error: 'API route not found' });
      }
      res.sendFile(path.join(__dirname, 'dist', 'index.html'));
    });
  } else {
    const hmrEnabled = process.env.ENABLE_HMR === 'true' && process.env.DISABLE_HMR !== 'true';
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: hmrEnabled ? { server: httpServer } : false,
        ws: hmrEnabled ? { server: httpServer } : false,
        watch: hmrEnabled ? {} : null,
        allowedHosts: true,
      },
      appType: 'spa',
    });

    if (!hmrEnabled) {
      app.use((req, res, next) => {
        if (req.path === '/@vite/client') {
          delete req.headers['if-none-match'];
          delete req.headers['if-modified-since'];
          const originalWriteHead = res.writeHead.bind(res);
          const originalEnd = res.end.bind(res);
          const chunks: Buffer[] = [];
          let pendingWriteHead: { statusCode: number; statusMessage?: string; headers?: any } | null = null;

          res.writeHead = ((statusCode: number, statusMessageOrHeaders?: any, headersArg?: any) => {
            if (typeof statusMessageOrHeaders === 'string') {
              pendingWriteHead = { statusCode, statusMessage: statusMessageOrHeaders, headers: headersArg };
            } else {
              pendingWriteHead = { statusCode, headers: statusMessageOrHeaders };
            }
            return res;
          }) as any;

          res.write = ((chunk: any) => {
            if (chunk) {
              chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
            }
            return true;
          }) as any;

          res.end = ((chunk: any, ...args: any[]) => {
            res.writeHead = originalWriteHead;
            res.end = originalEnd;
            if (chunk) {
              chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
            }
            const body = Buffer.concat(chunks).toString('utf8');
            const patched = body
              .replace(
                'transport.connect(createHMRHandler(handleMessage));',
                '/* HMR disabled in this environment */'
              )
              .replace(
                'wsTransport.send(data);',
                '/* HMR disabled in this environment */'
              );
            if (!res.headersSent) {
              res.removeHeader('Content-Length');
              res.removeHeader('ETag');
              res.setHeader('Content-Length', String(Buffer.byteLength(patched, 'utf8')));
              if (pendingWriteHead) {
                const h = pendingWriteHead.headers && typeof pendingWriteHead.headers === 'object'
                  ? { ...pendingWriteHead.headers }
                  : undefined;
                if (h) {
                  delete h['content-length'];
                  delete h['Content-Length'];
                  delete h['etag'];
                  delete h['ETag'];
                }
                if (pendingWriteHead.statusMessage !== undefined) {
                  originalWriteHead(pendingWriteHead.statusCode, pendingWriteHead.statusMessage, h);
                } else if (h) {
                  originalWriteHead(pendingWriteHead.statusCode, h);
                } else {
                  originalWriteHead(pendingWriteHead.statusCode);
                }
              }
            }
            return originalEnd(patched, ...(args as []));
          }) as any;
        }
        next();
      });
    }

    app.use(vite.middlewares);
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`🚀 Samdech Techo Hun Sen Stung Trang High School Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal Server Error:', err);
});
