import express, { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { broadcastRealtime } from './realtime';

// Define data file paths (active in Node.js environments)
const DATA_DIR = path.join(process.cwd(), 'data');
const CONFIG_FILE = path.join(DATA_DIR, 'system-config.json');
const SYNC_STATE_FILE = path.join(DATA_DIR, 'sync-state.json');
const TICKETS_CACHE_FILE = path.join(DATA_DIR, 'public-tickets-cache.json');

export interface SyncState {
  syncedResponseIds: string[];
  tombstones: string[];
  dataResetAt: string;
  syncGeneration: number;
}

export const DEFAULT_SYNC_STATE: SyncState = {
  syncedResponseIds: [
    'ACYDBNhWovPtTkS7uKUoUhE7Z2X7uCzthiFfWv4smXQW1i7pJduqdnOeVHFbONSWdMY6aZ0',
    'ACYDBNi5tCbJAhFhIwqhfmrXPzDNwRyYE9rxvjY2DBrt3cm8kMl8lca8n5picdVB35TX9PM',
    'ACYDBNjcZHe9aj4IOCAAwtgprOhXS0Q_ftMRKPnkCngKfRBpLD_0UKAhLINyByCHJ1kVW9k',
  ],
  tombstones: [],
  dataResetAt: '2026-09-28T06:29:01.374Z',
  syncGeneration: 1,
};

// In-memory runtime cache for serverless / Cloudflare Workers environment
let memorySyncState: SyncState = { ...DEFAULT_SYNC_STATE };

export function readSyncState(): SyncState {
  try {
    if (typeof fs.existsSync === 'function' && fs.existsSync(SYNC_STATE_FILE)) {
      const data = fs.readFileSync(SYNC_STATE_FILE, 'utf-8');
      memorySyncState = { ...DEFAULT_SYNC_STATE, ...JSON.parse(data) };
    }
  } catch (err) {
    // Cloudflare Workers has virtual/read-only fs; fallback to in-memory state
  }
  return memorySyncState;
}

export function writeSyncState(state: SyncState) {
  memorySyncState = { ...state };
  try {
    if (typeof fs.writeFileSync === 'function') {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      fs.writeFileSync(SYNC_STATE_FILE, JSON.stringify(state, null, 2), 'utf-8');
    }
  } catch (err) {
    // Cloudflare Workers read-only filesystem or in-memory execution
  }
}

export interface PersistentConfig {
  eventName: string;
  eventYear: string;
  formId: string;
  formTitle: string;
  responderUri: string;
  spreadsheetId: string;
  databaseSheet: string;
  formResponsesSheet: string;
  logSheet: string;
  adminSheet: string;
  settingsSheet: string;
  syncHistorySheet: string;
  pricePerPhoto: number;
  qrFolderId: string;
  paymentFolderId: string;
  configVersion: string;
  lastConfigUpdated: string;
  lastConfigUpdatedBy: string;
  defaultPaymentStatus: string;
  defaultQrStatus: string;
  registrationPrefix: string;
  syncGeneration: number;
  dataResetAt?: string;
  dataResetId?: string;
  deletedResponseIds?: string[];
  formUrl?: string;
}

export const DEFAULT_CONFIG: PersistentConfig = {
  eventName: 'FORM PHOTO BOOTH',
  eventYear: '2026',
  formId: '1JMP75xEjQcOFH4ioAuHhdyZX7c4oyhT2WegCCytm62g',
  formTitle: 'PENDAFTARAN FORM PHOTO BOOTH',
  responderUri:
    'https://docs.google.com/forms/d/e/1FAIpQLScQkYZjfbmNHeS88ArRiFfL3smkdJqhWxWYqgJlv-yuJtcT3g/viewform',
  spreadsheetId: '1BDXkiVBq6lhr0v5QGUeUr3ajvHUw9eR_h_hEMwsC2oA',
  databaseSheet: 'DATABASE',
  formResponsesSheet: 'FORM RESPONSES',
  logSheet: 'LOG',
  adminSheet: 'ADMIN',
  settingsSheet: 'SETTINGS',
  syncHistorySheet: 'SYNC_HISTORY',
  pricePerPhoto: 20000,
  qrFolderId: '',
  paymentFolderId: '',
  configVersion: '2.0.0',
  lastConfigUpdated: '2026-09-28T06:29:03.688Z',
  lastConfigUpdatedBy: 'bwatedit vianz (bwateditvianz@gmail.com)',
  defaultPaymentStatus: 'BELUM BAYAR',
  defaultQrStatus: 'AKTIF',
  registrationPrefix: 'PHOTO',
  syncGeneration: 1,
  dataResetAt: '2026-09-28T06:29:01.374Z',
  dataResetId: 'RESET-1790576941374',
  deletedResponseIds: [],
  formUrl:
    'https://docs.google.com/forms/d/e/1FAIpQLScQkYZjfbmNHeS88ArRiFfL3smkdJqhWxWYqgJlv-yuJtcT3g/viewform',
};

let memoryConfig: PersistentConfig = { ...DEFAULT_CONFIG };

export function readServerConfig(): PersistentConfig {
  try {
    if (typeof fs.existsSync === 'function' && fs.existsSync(CONFIG_FILE)) {
      const data = fs.readFileSync(CONFIG_FILE, 'utf-8');
      memoryConfig = { ...DEFAULT_CONFIG, ...JSON.parse(data) };
    }
  } catch (err) {
    // Cloudflare Workers environment fallback
  }
  return memoryConfig;
}

export function writeServerConfig(cfg: Partial<PersistentConfig>): PersistentConfig {
  const current = readServerConfig();
  const merged = { ...current, ...cfg };
  memoryConfig = merged;
  try {
    if (typeof fs.writeFileSync === 'function') {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      fs.writeFileSync(CONFIG_FILE, JSON.stringify(merged, null, 2), 'utf-8');
    }
  } catch (err) {
    // Cloudflare Workers environment fallback
  }
  return merged;
}

/**
 * Sync server configuration directly from Google Sheets SETTINGS tab
 * Source of truth: Google Sheets -> SETTINGS
 */
export async function syncConfigFromGoogleSheets(
  token: string,
  spreadsheetId?: string
): Promise<PersistentConfig> {
  const current = readServerConfig();
  const targetSheetId = spreadsheetId || current.spreadsheetId;
  if (!targetSheetId || !token) return current;

  try {
    const res = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${targetSheetId}/values/SETTINGS!A2:B40`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    if (!res.ok) return current;

    const data: any = await res.json();
    const rows: string[][] = data.values || [];
    const map: Record<string, string> = {};
    for (const row of rows) {
      if (row[0]) map[row[0].trim()] = (row[1] || '').trim();
    }

    const responder = map['RESPONDER_URI'] || map['FORM_URL'] || current.responderUri;
    const updated: Partial<PersistentConfig> = {
      eventName: map['EVENT_NAME'] || current.eventName,
      eventYear: map['EVENT_YEAR'] || current.eventYear,
      formId: map['FORM_ID'] || current.formId,
      formTitle: map['FORM_TITLE'] || (map['EVENT_NAME'] ? `PENDAFTARAN ${map['EVENT_NAME']}` : current.formTitle),
      responderUri: responder,
      formUrl: responder,
      spreadsheetId: targetSheetId,
      databaseSheet: map['DATABASE_SHEET'] || current.databaseSheet,
      formResponsesSheet: map['FORM_RESPONSES_SHEET'] || current.formResponsesSheet,
      logSheet: map['LOG_SHEET'] || current.logSheet,
      adminSheet: map['ADMIN_SHEET'] || current.adminSheet,
      settingsSheet: current.settingsSheet,
      syncHistorySheet: map['SYNC_HISTORY_SHEET'] || current.syncHistorySheet,
      pricePerPhoto: parseInt(map['PRICE_PER_PHOTO'], 10) || current.pricePerPhoto,
      qrFolderId: map['QR_FOLDER_ID'] || current.qrFolderId,
      paymentFolderId: map['PAYMENT_FOLDER_ID'] || current.paymentFolderId,
      configVersion: map['CONFIG_VERSION'] || current.configVersion,
      lastConfigUpdated: map['LAST_CONFIG_UPDATED'] || current.lastConfigUpdated,
      lastConfigUpdatedBy: map['LAST_CONFIG_UPDATED_BY'] || current.lastConfigUpdatedBy,
      defaultPaymentStatus: map['DEFAULT_PAYMENT_STATUS'] || current.defaultPaymentStatus,
      defaultQrStatus: map['DEFAULT_QR_STATUS'] || current.defaultQrStatus,
      registrationPrefix: map['REGISTRATION_PREFIX'] || current.registrationPrefix,
      syncGeneration: parseInt(map['SYNC_GENERATION'], 10) || current.syncGeneration || 1,
      dataResetAt: map['DATA_RESET_AT'] || current.dataResetAt,
      dataResetId: map['DATA_RESET_ID'] || current.dataResetId,
      deletedResponseIds: map['DELETED_RESPONSE_IDS']
        ? map['DELETED_RESPONSE_IDS'].split(',').map((s) => s.trim()).filter(Boolean)
        : current.deletedResponseIds,
    };

    return writeServerConfig(updated);
  } catch (err) {
    console.warn('Notice syncing config from Google Sheets:', err);
    return current;
  }
}

export interface SanitizedTicket {
  id: string;
  fullName: string;
  className: string;
  photoCount: number;
  totalPayment: number;
  paymentStatus: string;
  qrStatus: string;
  qrToken: string;
  usedTime?: string;
}

let memoryTicketsCache: Record<string, SanitizedTicket> = {};

export function readTicketsCache(): Record<string, SanitizedTicket> {
  try {
    if (typeof fs.existsSync === 'function' && fs.existsSync(TICKETS_CACHE_FILE)) {
      const data = fs.readFileSync(TICKETS_CACHE_FILE, 'utf-8');
      memoryTicketsCache = JSON.parse(data);
    }
  } catch (err) {
    // Cloudflare Workers environment fallback
  }
  return memoryTicketsCache;
}

export function writeTicketsCache(tickets: Record<string, SanitizedTicket>) {
  memoryTicketsCache = { ...tickets };
  try {
    if (typeof fs.writeFileSync === 'function') {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      fs.writeFileSync(TICKETS_CACHE_FILE, JSON.stringify(tickets, null, 2), 'utf-8');
    }
  } catch (err) {
    // Cloudflare Workers environment fallback
  }
}

// Concurrency mutex for form synchronization
let isSyncingActive = false;
let syncStartedAt = 0;
let syncLockedBy = '';

export interface RoleVerificationResult {
  authenticated: boolean;
  authorized: boolean;
  role: 'SUPER_ADMIN' | 'ADMIN' | 'FINANCE' | 'CHECKIN' | null;
  email: string | null;
  name: string | null;
  uid?: string | null;
  reason?:
    | 'NOT_REGISTERED_AS_ADMIN'
    | 'ADMIN_ACCOUNT_INACTIVE'
    | 'AUTHORIZATION_DATA_UNAVAILABLE'
    | 'UNAUTHENTICATED'
    | null;
}

export async function verifyGoogleUser(
  token: string
): Promise<{ email: string; name: string; uid?: string } | null> {
  if (!token) return null;

  // 1. Primary Check: Google OAuth userinfo endpoint
  try {
    const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      const data: any = await res.json();
      if (data.email) {
        return {
          email: (data.email || '').trim().toLowerCase(),
          name: data.name || '',
          uid: data.sub || '',
        };
      }
    }
  } catch (err) {
    // Continue to check Firebase ID token
  }

  // 2. Secondary Check: Firebase ID token validation via Google Identity Toolkit
  try {
    const apiKey = 'AIzaSyAvsl-_BVkQtB_n3ADEIXsashqK5kVLiFU';
    const fbRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken: token }),
      }
    );
    if (fbRes.ok) {
      const fbData: any = await fbRes.json();
      const fbUser = fbData.users?.[0];
      if (fbUser && fbUser.email) {
        return {
          email: fbUser.email.trim().toLowerCase(),
          name: fbUser.displayName || '',
          uid: fbUser.localId || '',
        };
      }
    }
  } catch (err) {
    // Both token types failed verification
  }

  return null;
}

export interface CachedAdminRecord {
  adminId: string;
  name: string;
  email: string;
  role: 'SUPER_ADMIN' | 'ADMIN' | 'FINANCE' | 'CHECKIN';
  active: boolean;
}

let memoryAdminRoster: CachedAdminRecord[] = [];

export function syncAdminRoster(rows: string[][]): CachedAdminRecord[] {
  const list: CachedAdminRecord[] = [];
  for (const r of rows) {
    const email = (r[2] || '').trim().toLowerCase();
    if (email) {
      const rawRole = (r[3] || 'ADMIN').trim().toUpperCase();
      let role: 'SUPER_ADMIN' | 'ADMIN' | 'FINANCE' | 'CHECKIN' = 'ADMIN';
      if (rawRole === 'SUPER_ADMIN') role = 'SUPER_ADMIN';
      else if (rawRole === 'FINANCE') role = 'FINANCE';
      else if (rawRole === 'CHECKIN') role = 'CHECKIN';
      else role = 'ADMIN';
      const active = (r[4] || 'TRUE').trim().toUpperCase() === 'TRUE';
      list.push({
        adminId: r[0] || '',
        name: r[1] || '',
        email,
        role,
        active,
      });
    }
  }
  if (list.length > 0) {
    memoryAdminRoster = list;
  }
  return memoryAdminRoster;
}

export function invalidateAdminCache(email?: string) {
  if (!email) {
    // Force next read to re-sync
    return;
  }
  // Clear or reset specific email entry if needed
  const clean = email.trim().toLowerCase();
  memoryAdminRoster = memoryAdminRoster.filter((a) => a.email !== clean);
}

/**
 * SOURCE OF TRUTH: Google Sheets -> ADMIN
 * NEVER fails open. NEVER assumes a new Google account is SUPER_ADMIN.
 * SETTINGS sheet is NOT an admin authority.
 */
export async function verifyAdminRole(
  token: string,
  spreadsheetId?: string
): Promise<RoleVerificationResult> {
  const googleUser = await verifyGoogleUser(token);
  if (!googleUser || !googleUser.email) {
    console.log('[SECURITY] LOGIN_DENIED: Identity token unverified or invalid.');
    return {
      authenticated: false,
      authorized: false,
      role: null,
      email: null,
      name: null,
      reason: 'UNAUTHENTICATED',
    };
  }

  const cleanEmail = googleUser.email.trim().toLowerCase();
  const currentConfig = readServerConfig();
  const targetSheetId = spreadsheetId || currentConfig.spreadsheetId;

  // FAIL CLOSED if no spreadsheet is configured yet
  if (!targetSheetId) {
    const emergencyOwner = (process.env.PRIMARY_SUPER_ADMIN || 'bwateditvianz@gmail.com')
      .trim()
      .toLowerCase();
    if (cleanEmail === emergencyOwner) {
      console.log(`[SECURITY] ROLE_RESOLVED: Emergency setup mode for primary owner ${cleanEmail}`);
      return {
        authenticated: true,
        authorized: true,
        role: 'SUPER_ADMIN',
        email: cleanEmail,
        name: googleUser.name || 'Super Admin',
        uid: googleUser.uid,
      };
    }
    console.log(
      `[SECURITY] LOGIN_DENIED: System unconfigured and ${cleanEmail} is NOT emergency owner.`
    );
    return {
      authenticated: true,
      authorized: false,
      role: null,
      email: cleanEmail,
      name: googleUser.name,
      uid: googleUser.uid,
      reason: 'NOT_REGISTERED_AS_ADMIN',
    };
  }

  // Primary and SOLE authority: Google Sheets ADMIN sheet
  try {
    const res = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${targetSheetId}/values/ADMIN!A2:H100`,
      { headers: { Authorization: `Bearer ${token}` } }
    );

    if (res.ok) {
      const data: any = await res.json();
      const rows: string[][] = data.values || [];
      syncAdminRoster(rows);

      for (const r of rows) {
        const email = (r[2] || '').trim().toLowerCase();
        if (email === cleanEmail) {
          const active = (r[4] || 'TRUE').trim().toUpperCase() === 'TRUE';
          if (!active) {
            console.log(`[SECURITY] LOGIN_DENIED: Admin account "${cleanEmail}" is INACTIVE.`);
            return {
              authenticated: true,
              authorized: false,
              role: null,
              email: cleanEmail,
              name: r[1] || googleUser.name,
              uid: googleUser.uid,
              reason: 'ADMIN_ACCOUNT_INACTIVE',
            };
          }

          const rawRole = (r[3] || 'ADMIN').trim().toUpperCase();
          let role: 'SUPER_ADMIN' | 'ADMIN' | 'FINANCE' | 'CHECKIN' = 'ADMIN';
          if (rawRole === 'SUPER_ADMIN') role = 'SUPER_ADMIN';
          else if (rawRole === 'FINANCE') role = 'FINANCE';
          else if (rawRole === 'CHECKIN') role = 'CHECKIN';
          else role = 'ADMIN';

          console.log(`[SECURITY] LOGIN_SUCCESS: "${cleanEmail}" authorized with role "${role}".`);
          return {
            authenticated: true,
            authorized: true,
            role,
            email: cleanEmail,
            name: r[1] || googleUser.name,
            uid: googleUser.uid,
          };
        }
      }

      // Email NOT in ADMIN sheet -> DENY ACCESS (NEVER FALL BACK TO SUPER_ADMIN)
      console.log(
        `[SECURITY] LOGIN_DENIED: "${cleanEmail}" is NOT registered in ADMIN sheet. reason=NOT_REGISTERED_AS_ADMIN`
      );
      return {
        authenticated: true,
        authorized: false,
        role: null,
        email: cleanEmail,
        name: googleUser.name,
        uid: googleUser.uid,
        reason: 'NOT_REGISTERED_AS_ADMIN',
      };
    }

    // If Google Sheets returned non-ok (e.g. 403 Forbidden because sheet is private to owner):
    // Fall back to the verified synced admin roster from Google Sheets ADMIN
    if (memoryAdminRoster.length > 0) {
      const matched = memoryAdminRoster.find((a) => a.email === cleanEmail);
      if (matched) {
        if (!matched.active) {
          return {
            authenticated: true,
            authorized: false,
            role: null,
            email: cleanEmail,
            name: matched.name,
            uid: googleUser.uid,
            reason: 'ADMIN_ACCOUNT_INACTIVE',
          };
        }
        return {
          authenticated: true,
          authorized: true,
          role: matched.role,
          email: cleanEmail,
          name: matched.name,
          uid: googleUser.uid,
        };
      }
      return {
        authenticated: true,
        authorized: false,
        role: null,
        email: cleanEmail,
        name: googleUser.name,
        uid: googleUser.uid,
        reason: 'NOT_REGISTERED_AS_ADMIN',
      };
    }

    console.warn(
      `[SECURITY] FAIL_CLOSED: Cannot read ADMIN sheet from ${targetSheetId} (HTTP ${res.status})`
    );
    return {
      authenticated: true,
      authorized: false,
      role: null,
      email: cleanEmail,
      name: googleUser.name,
      uid: googleUser.uid,
      reason: 'AUTHORIZATION_DATA_UNAVAILABLE',
    };
  } catch (err) {
    // If network error occurred, check if roster is in memory
    if (memoryAdminRoster.length > 0) {
      const matched = memoryAdminRoster.find((a) => a.email === cleanEmail);
      if (matched) {
        if (!matched.active) {
          return {
            authenticated: true,
            authorized: false,
            role: null,
            email: cleanEmail,
            name: matched.name,
            uid: googleUser.uid,
            reason: 'ADMIN_ACCOUNT_INACTIVE',
          };
        }
        return {
          authenticated: true,
          authorized: true,
          role: matched.role,
          email: cleanEmail,
          name: matched.name,
          uid: googleUser.uid,
        };
      }
    }

    console.error(`[SECURITY] FAIL_CLOSED: Error reading ADMIN sheet:`, err);
    return {
      authenticated: true,
      authorized: false,
      role: null,
      email: cleanEmail,
      name: googleUser.name,
      uid: googleUser.uid,
      reason: 'AUTHORIZATION_DATA_UNAVAILABLE',
    };
  }
}

export function createExpressApp() {
  const app = express();

  app.use(express.json({ limit: '10mb' }));

  // Event-driven realtime notification for successful server-side mutations.
  // The actual Google Sheets write remains the source of truth; this only broadcasts
  // an invalidation event so connected admin clients can refresh once.
  app.use((req, res, next) => {
    const isMutation = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method);
    if (!isMutation) return next();

    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const query = req.query && typeof req.query === 'object' ? req.query : {};

    const channel = String(
      body.spreadsheetId ||
        body.spreadsheet_id ||
        query.spreadsheetId ||
        req.headers['x-spreadsheet-id'] ||
        ''
    ).trim();

    if (!channel) return next();

    res.on('finish', () => {
      if (res.statusCode < 200 || res.statusCode >= 300) return;

      const requestPath = req.path || '';
      let type = 'DATA_CHANGED';

      if (requestPath.includes('check-in') || requestPath.includes('checkin')) {
        type = 'CHECKIN_UPDATED';
      } else if (requestPath.includes('payment')) {
        type = 'PAYMENT_UPDATED';
      } else if (requestPath.includes('admin')) {
        type = 'ADMIN_UPDATED';
      } else if (requestPath.includes('config') || requestPath.includes('settings')) {
        type = 'SETTINGS_UPDATED';
      } else if (requestPath.includes('participant')) {
        type = req.method === 'POST'
          ? 'PARTICIPANT_CREATED'
          : req.method === 'DELETE'
            ? 'PARTICIPANT_DELETED'
            : 'PARTICIPANT_UPDATED';
      }

      void broadcastRealtime(
        channel,
        type as Parameters<typeof broadcastRealtime>[1]
      );
    });

    next();
  });

  // ==========================================
  // HEALTH CHECK (Requirement 24)
  // ==========================================
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  // ==========================================
  // PUBLIC ENDPOINTS (No Auth Required)
  // ==========================================

  // 1. Get system configuration (auto-loads on startup)
  app.get('/api/config', (_req: Request, res: Response) => {
    const config = readServerConfig();
    res.json({
      success: true,
      config,
      isConfigured: Boolean(config.spreadsheetId && config.formId),
    });
  });

  // 2. Public responder form info
  app.get('/api/public/form-info', (_req: Request, res: Response) => {
    const config = readServerConfig();
    res.json({
      success: true,
      eventName: config.eventName,
      formTitle: config.formTitle || `PENDAFTARAN ${config.eventName}`,
      responderUri: config.responderUri,
      isAvailable: Boolean(config.responderUri),
    });
  });

  // 3. Public sanitized ticket lookup (Zero leakage of WhatsApp, Proofs, or Admin data)
  app.get('/api/public/ticket/:id', (req: Request, res: Response) => {
    const cleanId = (req.params.id || '').trim().toUpperCase();
    if (!cleanId) {
      res.status(400).json({ success: false, error: 'Registration ID wajib diisi' });
      return;
    }

    const tickets = readTicketsCache();
    // Search exact ID or QR Token
    const found =
      tickets[cleanId] ||
      Object.values(tickets).find(
        (t) => t.id.toUpperCase() === cleanId || t.qrToken.toUpperCase() === cleanId
      );

    if (!found) {
      res.status(404).json({
        success: false,
        error: 'Tiket pendaftaran tidak ditemukan. Pastikan Registration ID sesuai.',
      });
      return;
    }

    // Return strictly sanitized participant fields
    res.json({
      success: true,
      ticket: {
        id: found.id,
        fullName: found.fullName,
        className: found.className,
        photoCount: found.photoCount,
        totalPayment: found.totalPayment,
        paymentStatus: found.paymentStatus,
        qrStatus: found.qrStatus,
        qrToken: found.qrToken,
        usedTime: found.usedTime,
      },
    });
  });

  // Update public ticket cache (called by admin sync/checkin)
  app.post('/api/public/cache-tickets', (req: Request, res: Response) => {
    const { tickets } = req.body;
    if (Array.isArray(tickets)) {
      const current = readTicketsCache();
      for (const t of tickets) {
        if (t && t.id) {
          current[t.id.toUpperCase()] = {
            id: t.id,
            fullName: t.fullName,
            className: t.className,
            photoCount: t.photoCount,
            totalPayment: t.totalPayment,
            paymentStatus: t.paymentStatus,
            qrStatus: t.qrStatus,
            qrToken: t.qrToken,
            usedTime: t.usedTime,
          };
        }
      }
      writeTicketsCache(current);
    }
    res.json({ success: true });
  });

  // Remove single ticket from public cache (called when participant is deleted)
  app.delete('/api/public/ticket/:id', (req: Request, res: Response) => {
    const cleanId = (req.params.id || '').trim().toUpperCase();
    if (cleanId) {
      const current = readTicketsCache();
      delete current[cleanId];
      writeTicketsCache(current);
    }
    res.json({ success: true });
  });

  // Clear entire public ticket cache (called on database reset)
  app.post('/api/public/clear-cache', (_req: Request, res: Response) => {
    writeTicketsCache({});
    res.json({ success: true, message: 'Ticket cache cleared.' });
  });

  // ==========================================
  // ADMIN AUTH & AUTHORIZATION ENDPOINTS
  // ==========================================

  // Verify Google User & Role from ADMIN sheet (Fail closed, single source of truth)
  app.post('/api/admin/verify-role', async (req: Request, res: Response) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({
        authenticated: false,
        authorized: false,
        role: null,
        error: 'Token autentikasi tidak ditemukan.',
        reason: 'UNAUTHENTICATED',
      });
      return;
    }

    const token = authHeader.split(' ')[1];
    const { spreadsheetId } = req.body || {};
    const config = readServerConfig();
    const result = await verifyAdminRole(token, spreadsheetId || config.spreadsheetId);

    if (!result.authenticated) {
      res.status(401).json({
        authenticated: false,
        authorized: false,
        role: null,
        error: 'Token autentikasi tidak valid atau sudah kedaluwarsa.',
        reason: result.reason || 'UNAUTHENTICATED',
      });
      return;
    }

    if (!result.authorized) {
      const statusCode = result.reason === 'AUTHORIZATION_DATA_UNAVAILABLE' ? 503 : 403;
      res.status(statusCode).json({
        authenticated: true,
        authorized: false,
        role: null,
        email: result.email,
        name: result.name,
        reason: result.reason,
        error:
          result.reason === 'ADMIN_ACCOUNT_INACTIVE'
            ? 'Akun Anda sedang dinonaktifkan oleh Super Admin.'
            : result.reason === 'AUTHORIZATION_DATA_UNAVAILABLE'
            ? 'Layanan verifikasi Google Sheets sedang tidak dapat diakses. Coba lagi beberapa saat.'
            : 'Akun Anda belum terdaftar sebagai Panitia di Google Sheets ADMIN. Hubungi Super Admin.',
      });
      return;
    }

    // Auto-sync persistent server configuration from Google Sheets SETTINGS in background if authorized
    syncConfigFromGoogleSheets(token, spreadsheetId || config.spreadsheetId).catch(() => {});

    res.json({
      authenticated: true,
      authorized: true,
      role: result.role,
      email: result.email,
      name: result.name,
      uid: result.uid,
    });
  });

  // Toggle Admin Active Status (SUPER_ADMIN only - Requirement 5)
  // 1. Updates Google Sheet cell
  // 2. Invalidates cached role
  // 3. Updates memoryAdminRoster
  // 4. Returns updated admin record
  app.post('/api/admin/toggle-active', async (req: Request, res: Response) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ success: false, error: 'Token autentikasi diperlukan.' });
      return;
    }

    const token = authHeader.split(' ')[1];
    const { spreadsheetId, targetEmail, active } = req.body || {};
    const config = readServerConfig();
    const targetSheetId = spreadsheetId || config.spreadsheetId;

    const callerAuth = await verifyAdminRole(token, targetSheetId);
    if (!callerAuth.authorized || callerAuth.role !== 'SUPER_ADMIN') {
      res.status(403).json({
        success: false,
        error: 'FORBIDDEN: Hanya SUPER_ADMIN yang memiliki wewenang mengaktifkan/menonaktifkan akun panitia.',
      });
      return;
    }

    if (!targetEmail) {
      res.status(400).json({ success: false, error: 'targetEmail wajib diisi.' });
      return;
    }

    const cleanTargetEmail = targetEmail.trim().toLowerCase();

    // 1. Invalidate cache for this user immediately
    invalidateAdminCache(cleanTargetEmail);

    // 2. Fetch current rows to find row index
    try {
      const getRes = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${targetSheetId}/values/ADMIN!A2:H100`,
        { headers: { Authorization: `Bearer ${token}` } }
      );

      if (getRes.ok) {
        const getData: any = await getRes.json();
        const rows: string[][] = getData.values || [];
        const targetIdx = rows.findIndex(
          (r) => (r[2] || '').trim().toLowerCase() === cleanTargetEmail
        );

        if (targetIdx !== -1) {
          const rowNumber = targetIdx + 2; // Row 1 is header
          const currentRole = rows[targetIdx][3] || 'ADMIN';

          // Prevent deactivating super admin
          if (currentRole === 'SUPER_ADMIN' && !active) {
            res.status(400).json({
              success: false,
              error: 'SUPER_ADMIN tidak boleh dinonaktifkan.',
            });
            return;
          }

          // Update cell in Google Sheets
          await fetch(
            `https://sheets.googleapis.com/v4/spreadsheets/${targetSheetId}/values/ADMIN!E${rowNumber}?valueInputOption=USER_ENTERED`,
            {
              method: 'PUT',
              headers: {
                Authorization: `Bearer ${token}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({ values: [[active ? 'TRUE' : 'FALSE']] }),
            }
          );

          // Update memory roster directly
          rows[targetIdx][4] = active ? 'TRUE' : 'FALSE';
          syncAdminRoster(rows);
        }
      }
    } catch (sheetErr) {
      console.warn('Notice updating Google Sheet ADMIN cell:', sheetErr);
    }

    res.json({
      success: true,
      admin: {
        email: cleanTargetEmail,
        active: Boolean(active),
      },
      message: `Status admin ${cleanTargetEmail} berhasil diubah menjadi ${active ? 'AKTIF' : 'NONAKTIF'}.`,
    });
  });

  // Explicit Admin Roster Sync (Called after modifications or on refresh)
  app.post('/api/admin/sync-roster', async (req: Request, res: Response) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ success: false, error: 'Token autentikasi diperlukan.' });
      return;
    }

    const token = authHeader.split(' ')[1];
    const { spreadsheetId } = req.body || {};
    const config = readServerConfig();
    const targetSheetId = spreadsheetId || config.spreadsheetId;

    try {
      const getRes = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${targetSheetId}/values/ADMIN!A2:H100`,
        { headers: { Authorization: `Bearer ${token}` } }
      );

      if (getRes.ok) {
        const getData: any = await getRes.json();
        const rows: string[][] = getData.values || [];
        const synced = syncAdminRoster(rows);
        res.json({ success: true, count: synced.length, admins: synced });
        return;
      }
    } catch (err) {
      console.warn('Notice reading roster in sync-roster:', err);
    }

    res.json({ success: true, count: memoryAdminRoster.length, admins: memoryAdminRoster });
  });

  // Pull latest configuration directly from Google Sheets SETTINGS (Admin only)
  app.post('/api/config/sync-from-sheets', async (req: Request, res: Response) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ success: false, error: 'Token autentikasi diperlukan.' });
      return;
    }

    const token = authHeader.split(' ')[1];
    const { spreadsheetId } = req.body || {};
    const authResult = await verifyAdminRole(token, spreadsheetId);
    if (!authResult.authorized) {
      res.status(403).json({
        success: false,
        error: 'FORBIDDEN: Hanya akun Panitia terdaftar yang dapat menyinkronkan konfigurasi.',
      });
      return;
    }

    const config = await syncConfigFromGoogleSheets(token, spreadsheetId);
    res.json({ success: true, config });
  });

  // Save / Update persistent configuration (SUPER_ADMIN ONLY)
  app.post('/api/config', async (req: Request, res: Response) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ success: false, error: 'Otorisasi diperlukan.' });
      return;
    }

    const token = authHeader.split(' ')[1];
    const currentConfig = readServerConfig();
    const authResult = await verifyAdminRole(token, currentConfig.spreadsheetId);

    if (!authResult.authorized || authResult.role !== 'SUPER_ADMIN') {
      res.status(403).json({
        success: false,
        error: 'FORBIDDEN: Hanya SUPER_ADMIN yang memiliki hak mengubah konfigurasi sistem.',
      });
      return;
    }

    const newConfig = writeServerConfig({
      ...req.body,
      lastConfigUpdated: new Date().toISOString(),
      lastConfigUpdatedBy: `${authResult.name} (${authResult.email})`,
    });

    res.json({ success: true, config: newConfig });
  });

  // Sync Concurrency Lock
  app.post('/api/sync/lock', (req: Request, res: Response) => {
    const { adminName } = req.body;
    const now = Date.now();

    // Auto-release lock if stale (> 60 seconds)
    if (isSyncingActive && now - syncStartedAt < 60000) {
      res.status(409).json({
        success: false,
        message: `Sinkronisasi sedang dijalankan oleh ${syncLockedBy}. Harap tunggu sebentar.`,
      });
      return;
    }

    isSyncingActive = true;
    syncStartedAt = now;
    syncLockedBy = adminName || 'Admin';

    res.json({ success: true, message: 'Sync lock acquired.' });
  });

  app.post('/api/sync/unlock', (_req: Request, res: Response) => {
    isSyncingActive = false;
    syncStartedAt = 0;
    syncLockedBy = '';
    res.json({ success: true, message: 'Sync lock released.' });
  });

  // Persistent Sync State Endpoints
  app.get('/api/sync/state', (_req: Request, res: Response) => {
    const state = readSyncState();
    res.json({ success: true, state });
  });

  app.post('/api/sync/record-synced', (req: Request, res: Response) => {
    const { responseIds } = req.body;
    if (Array.isArray(responseIds)) {
      const state = readSyncState();
      const currentSet = new Set(state.syncedResponseIds);
      for (const id of responseIds) {
        if (id) currentSet.add(id);
      }
      state.syncedResponseIds = Array.from(currentSet);
      writeSyncState(state);
    }
    res.json({ success: true });
  });

  app.post('/api/sync/record-tombstone', (req: Request, res: Response) => {
    const { responseId } = req.body;
    if (responseId) {
      const state = readSyncState();
      const currentSet = new Set(state.tombstones);
      currentSet.add(responseId);
      state.tombstones = Array.from(currentSet);
      // Remove from syncedResponseIds if present
      state.syncedResponseIds = state.syncedResponseIds.filter((id) => id !== responseId);
      writeSyncState(state);
    }
    res.json({ success: true });
  });

  app.post('/api/sync/reset-state', (req: Request, res: Response) => {
    const { resetAt } = req.body;
    const state = readSyncState();
    state.syncedResponseIds = [];
    state.dataResetAt = resetAt || new Date().toISOString();
    state.syncGeneration = (state.syncGeneration || 1) + 1;
    writeSyncState(state);

    const config = readServerConfig();
    config.dataResetAt = state.dataResetAt;
    config.syncGeneration = state.syncGeneration;
    writeServerConfig(config);

    res.json({ success: true, syncGeneration: state.syncGeneration, message: 'Sync state reset.' });
  });

  return app;
}

export const app = createExpressApp();
export default app;
