import express, { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.join(__dirname, 'data');
const CONFIG_FILE = path.join(DATA_DIR, 'system-config.json');
const SYNC_STATE_FILE = path.join(DATA_DIR, 'sync-state.json');
const TICKETS_CACHE_FILE = path.join(DATA_DIR, 'public-tickets-cache.json');

interface SyncState {
  syncedResponseIds: string[];
  tombstones: string[];
  dataResetAt: string;
  syncGeneration: number;
}

const DEFAULT_SYNC_STATE: SyncState = {
  syncedResponseIds: [],
  tombstones: [],
  dataResetAt: '',
  syncGeneration: 1,
};

function readSyncState(): SyncState {
  try {
    if (fs.existsSync(SYNC_STATE_FILE)) {
      const data = fs.readFileSync(SYNC_STATE_FILE, 'utf-8');
      return { ...DEFAULT_SYNC_STATE, ...JSON.parse(data) };
    }
  } catch (err) {
    console.error('Error reading sync state:', err);
  }
  return DEFAULT_SYNC_STATE;
}

function writeSyncState(state: SyncState) {
  try {
    fs.writeFileSync(SYNC_STATE_FILE, JSON.stringify(state, null, 2), 'utf-8');
  } catch (err) {
    console.error('Error writing sync state:', err);
  }
}

// Ensure data folder exists
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

interface PersistentConfig {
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
}

const DEFAULT_CONFIG: PersistentConfig = {
  eventName: 'FESTIVAL TEKNOLOGI & INOVASI 2026',
  eventYear: '2026',
  formId: '',
  formTitle: '',
  responderUri: '',
  spreadsheetId: '',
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
  lastConfigUpdated: '',
  lastConfigUpdatedBy: '',
  defaultPaymentStatus: 'MENUNGGU VERIFIKASI',
  defaultQrStatus: 'AKTIF',
  registrationPrefix: 'REG',
  syncGeneration: 1,
  dataResetAt: '',
  dataResetId: '',
  deletedResponseIds: [],
};

function readServerConfig(): PersistentConfig {
  try {
    if (fs.existsSync(CONFIG_FILE)) {
      const data = fs.readFileSync(CONFIG_FILE, 'utf-8');
      return { ...DEFAULT_CONFIG, ...JSON.parse(data) };
    }
  } catch (err) {
    console.error('Error reading persistent config file:', err);
  }
  return DEFAULT_CONFIG;
}

function writeServerConfig(cfg: Partial<PersistentConfig>): PersistentConfig {
  const current = readServerConfig();
  const merged = { ...current, ...cfg };
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(merged, null, 2), 'utf-8');
  return merged;
}

interface SanitizedTicket {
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

function readTicketsCache(): Record<string, SanitizedTicket> {
  try {
    if (fs.existsSync(TICKETS_CACHE_FILE)) {
      const data = fs.readFileSync(TICKETS_CACHE_FILE, 'utf-8');
      return JSON.parse(data);
    }
  } catch (err) {
    console.error('Error reading tickets cache:', err);
  }
  return {};
}

function writeTicketsCache(tickets: Record<string, SanitizedTicket>) {
  try {
    fs.writeFileSync(TICKETS_CACHE_FILE, JSON.stringify(tickets, null, 2), 'utf-8');
  } catch (err) {
    console.error('Error writing tickets cache:', err);
  }
}

// Concurrency mutex for form synchronization
let isSyncingActive = false;
let syncStartedAt = 0;
let syncLockedBy = '';

async function verifyGoogleUser(token: string): Promise<{ email: string; name: string } | null> {
  try {
    const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return null;
    const data = await res.json();
    return {
      email: (data.email || '').trim().toLowerCase(),
      name: data.name || '',
    };
  } catch (err) {
    return null;
  }
}

async function verifyAdminRole(
  token: string,
  spreadsheetId: string
): Promise<{ email: string; name: string; role: string; active: boolean } | null> {
  const googleUser = await verifyGoogleUser(token);
  if (!googleUser || !googleUser.email) return null;

  // The primary owner email is always SUPER_ADMIN
  const PRIMARY_SUPER_ADMIN = 'bwateditvianz@gmail.com';
  if (googleUser.email === PRIMARY_SUPER_ADMIN) {
    return {
      email: googleUser.email,
      name: googleUser.name || 'Super Admin',
      role: 'SUPER_ADMIN',
      active: true,
    };
  }

  // If spreadsheetId is available, check against ADMIN sheet
  if (spreadsheetId) {
    try {
      const res = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/ADMIN!A2:E50`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (res.ok) {
        const data = await res.json();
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
      console.warn('Error reading ADMIN sheet in backend:', e);
    }
  }

  return null;
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '10mb' }));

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

  // ==========================================
  // VITE DEV MIDDLEWARE / SPA FALLBACK
  // ==========================================
  const vite = await createViteServer({
    server: { middlewareMode: true },
    appType: 'spa',
  });

  app.use(vite.middlewares);

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[EventQR Full-Stack] Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
