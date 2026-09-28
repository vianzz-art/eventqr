import express, { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';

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

export async function verifyGoogleUser(token: string): Promise<{ email: string; name: string } | null> {
  try {
    const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return null;
    const data: any = await res.json();
    return {
      email: (data.email || '').trim().toLowerCase(),
      name: data.name || '',
    };
  } catch (err) {
    return null;
  }
}

export async function verifyAdminRole(
  token: string,
  spreadsheetId?: string
): Promise<{ email: string; name: string; role: string; active: boolean } | null> {
  const googleUser = await verifyGoogleUser(token);
  if (!googleUser || !googleUser.email) return null;

  const currentConfig = readServerConfig();
  const targetSheetId = spreadsheetId || currentConfig.spreadsheetId;

  // 1. Primary Check: Google Sheets ADMIN sheet
  if (targetSheetId) {
    try {
      const res = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${targetSheetId}/values/ADMIN!A2:E50`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (res.ok) {
        const data: any = await res.json();
        const rows: string[][] = data.values || [];
        for (const r of rows) {
          const email = (r[2] || '').trim().toLowerCase();
          const active = (r[4] || 'TRUE').toUpperCase() === 'TRUE';
          if (email === googleUser.email) {
            return {
              email: googleUser.email,
              name: r[1] || googleUser.name,
              role: (r[3] || 'ADMIN').toUpperCase(),
              active,
            };
          }
        }
      }
    } catch (e) {
      console.warn('Notice reading ADMIN sheet in backend:', e);
    }
  }

  // 2. Persistent configuration check: author of lastConfigUpdatedBy in SETTINGS
  const lastAuthorEmail = currentConfig.lastConfigUpdatedBy?.match(/<([^>]+)>|\(([^)]+)\)/);
  const matchedAuthor = (lastAuthorEmail?.[1] || lastAuthorEmail?.[2] || '').trim().toLowerCase();
  if (matchedAuthor && googleUser.email === matchedAuthor) {
    return {
      email: googleUser.email,
      name: googleUser.name || 'Super Admin',
      role: 'SUPER_ADMIN',
      active: true,
    };
  }

  // 3. Fallback to default owner or optional env var
  const defaultOwner = (process.env.PRIMARY_SUPER_ADMIN || 'bwateditvianz@gmail.com').toLowerCase();
  if (googleUser.email === defaultOwner) {
    return {
      email: googleUser.email,
      name: googleUser.name || 'Super Admin',
      role: 'SUPER_ADMIN',
      active: true,
    };
  }

  return null;
}

/**
 * Cloudflare Workers & Node-compatible JSON body parser middleware.
 * Uses native Web API / Node streams instead of body-parser/raw-body/iconv-lite,
 * eliminating the "Uncaught TypeError: require_streams(...) is not a function" error.
 */
export function workersJsonParser(req: Request, res: Response, next: (err?: any) => void) {
  // 1. If body is already parsed
  if (req.body && typeof req.body === 'object' && Object.keys(req.body).length > 0) {
    return next();
  }

  // 2. Skip methods that do not carry request bodies
  const method = (req.method || '').toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    req.body = req.body || {};
    return next();
  }

  // 3. Check Content-Type
  const contentType = (req.headers['content-type'] || '').toLowerCase();
  if (!contentType.includes('application/json')) {
    req.body = req.body || {};
    return next();
  }

  // 4. Handle Web Request if underlying req has text()/json() (Fetch API / Workers)
  if (typeof (req as any).text === 'function') {
    (req as any)
      .text()
      .then((rawText: string) => {
        if (!rawText || !rawText.trim()) {
          req.body = {};
          return next();
        }
        try {
          req.body = JSON.parse(rawText);
          next();
        } catch {
          res.status(400).json({ success: false, error: 'Invalid JSON payload' });
        }
      })
      .catch(() => {
        res.status(400).json({ success: false, error: 'Failed to read request body' });
      });
    return;
  }

  // 5. Standard Node.js IncomingMessage stream handling (Cloudflare Workers httpServerHandler)
  const chunks: Buffer[] = [];
  let totalLength = 0;
  const maxLimit = 10 * 1024 * 1024; // 10MB limit

  req.on('data', (chunk: any) => {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalLength += buf.length;
    if (totalLength > maxLimit) {
      req.destroy();
      res.status(413).json({ success: false, error: 'Payload too large' });
      return;
    }
    chunks.push(buf);
  });

  req.on('end', () => {
    if (chunks.length === 0) {
      req.body = {};
      return next();
    }
    try {
      const raw = Buffer.concat(chunks).toString('utf-8').trim();
      if (!raw) {
        req.body = {};
      } else {
        req.body = JSON.parse(raw);
      }
      next();
    } catch {
      res.status(400).json({ success: false, error: 'Invalid JSON payload' });
    }
  });

  req.on('error', () => {
    res.status(400).json({ success: false, error: 'Failed to read request stream' });
  });
}

export function createExpressApp() {
  const app = express();

  // Cloudflare Workers-compatible native JSON parser (replaces express.json() to eliminate iconv-lite/require_streams crash)
  app.use(workersJsonParser);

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

  // Verify Google User & Role from ADMIN sheet
  app.post('/api/admin/verify-role', async (req: Request, res: Response) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ success: false, error: 'Token autentikasi tidak ditemukan.' });
      return;
    }

    const token = authHeader.split(' ')[1];
    const config = readServerConfig();
    const admin = await verifyAdminRole(token, config.spreadsheetId);

    if (!admin) {
      res.status(403).json({
        success: false,
        error: 'AKUN BELUM TERDAFTAR SEBAGAI ADMIN. Hubungi Super Admin untuk menambahkan akun Anda.',
      });
      return;
    }

    if (!admin.active) {
      res.status(403).json({
        success: false,
        error: 'Akun Anda sedang dinonaktifkan oleh Super Admin.',
      });
      return;
    }

    // Auto-sync persistent server configuration from Google Sheets SETTINGS in background
    syncConfigFromGoogleSheets(token, config.spreadsheetId).catch(() => {});

    res.json({
      success: true,
      admin: {
        email: admin.email,
        name: admin.name,
        role: admin.role,
        active: admin.active,
      },
    });
  });

  // Pull latest configuration directly from Google Sheets SETTINGS
  app.post('/api/config/sync-from-sheets', async (req: Request, res: Response) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ success: false, error: 'Token autentikasi diperlukan.' });
      return;
    }

    const token = authHeader.split(' ')[1];
    const { spreadsheetId } = req.body || {};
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
    const admin = await verifyAdminRole(token, currentConfig.spreadsheetId);

    if (!admin || admin.role !== 'SUPER_ADMIN' || !admin.active) {
      res.status(403).json({
        success: false,
        error: 'FORBIDDEN: Hanya SUPER_ADMIN yang memiliki hak mengubah konfigurasi sistem.',
      });
      return;
    }

    const newConfig = writeServerConfig({
      ...req.body,
      lastConfigUpdated: new Date().toISOString(),
      lastConfigUpdatedBy: `${admin.name} (${admin.email})`,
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
