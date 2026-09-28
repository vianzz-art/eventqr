import {
  Participant,
  LogEntry,
  AdminUser,
  EventSettings,
  PaymentStatus,
  QrStatus,
  SyncHistoryItem,
  SyncStatus,
  AdminRole,
} from '../types';
import { generateQrDataUrl } from './qrService';
import { uploadQrCodeImage } from './googleDrive';

/**
 * STRUKTUR DATABASE GOOGLE SHEETS RESMI:
 * A = ID
 * B = Timestamp
 * C = Nama Lengkap
 * D = Kelas
 * E = Nomor WhatsApp
 * F = Jumlah Photo
 * G = Harga Per Photo
 * H = Total Pembayaran
 * I = Bukti Transfer
 * J = Status Pembayaran
 * K = QR Token
 * L = QR Status
 * M = Waktu Verifikasi
 * N = Waktu Digunakan
 * O = Petugas
 * P = Catatan
 * Q = QR Image
 */
export const DATABASE_HEADERS = [
  'ID',
  'Timestamp',
  'Nama Lengkap',
  'Kelas',
  'Nomor WhatsApp',
  'Jumlah Photo',
  'Harga Per Photo',
  'Total Pembayaran',
  'Bukti Transfer',
  'Status Pembayaran',
  'QR Token',
  'QR Status',
  'Waktu Verifikasi',
  'Waktu Digunakan',
  'Petugas',
  'Catatan',
  'QR Image',
];

export const LOG_HEADERS = [
  'Timestamp',
  'Action ID',
  'Admin',
  'Role',
  'Action',
  'Registration ID',
  'Previous Status',
  'New Status',
  'Description',
];

export const SYNC_HISTORY_HEADERS = [
  'Sync ID',
  'Sync Time',
  'Form ID',
  'Response ID',
  'Response Create Time',
  'Registration ID',
  'Sync Status',
  'Error Code',
  'Error Message',
  'Processed By',
  'Processing Duration',
  'Sync Generation',
  'Action',
];

export const ADMIN_HEADERS = [
  'Admin ID',
  'Name',
  'Email',
  'Role',
  'Active',
  'Created At',
  'Created By',
  'Last Login',
];

export const SETTINGS_HEADERS = ['Key', 'Value'];

// Role Permissions Matrix
export function canPerformAction(role: AdminRole | null, action: string): boolean {
  if (!role) return false;
  if (role === 'SUPER_ADMIN') return true;

  switch (action) {
    case 'VIEW_DASHBOARD':
      return true;
    case 'VIEW_PARTICIPANTS':
      return true;
    case 'SCAN_CHECKIN':
      return role === 'ADMIN' || role === 'CHECKIN';
    case 'UNDO_CHECKIN':
      return role === 'ADMIN';
    case 'VERIFY_PAYMENT':
      return role === 'ADMIN' || role === 'FINANCE';
    case 'SYNC_FORM':
      return role === 'ADMIN';
    case 'VIEW_SYNC_HISTORY':
      return role === 'ADMIN' || role === 'FINANCE';
    case 'RETRY_SYNC':
      return role === 'ADMIN';
    case 'VIEW_LOGS':
      return role === 'ADMIN';
    case 'EXPORT_CSV':
      return role === 'ADMIN';
    case 'DELETE_PARTICIPANT':
      return role === 'ADMIN'; // SUPER_ADMIN handled above
    case 'RESET_DATABASE':
      return false; // Only SUPER_ADMIN
    case 'MANAGE_SETTINGS':
      return false; // Only SUPER_ADMIN
    case 'MANAGE_ADMINS':
      return false; // Only SUPER_ADMIN
    default:
      return false;
  }
}

// Cache of verified spreadsheets to prevent redundant metadata API calls
const verifiedSpreadsheets = new Set<string>();

/**
 * Ensures all 6 required sheets and their headers exist in the Google Spreadsheet
 */
export async function ensureAllRequiredSheets(
  accessToken: string,
  spreadsheetId: string
): Promise<void> {
  if (verifiedSpreadsheets.has(spreadsheetId)) return;

  try {
    const metaRes = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!metaRes.ok) return;

    const meta = await metaRes.json();
    const existingSheets = meta.sheets || [];
    const titles = new Set(existingSheets.map((s: any) => s.properties?.title));

    const requiredSheets: { title: string; headers: string[] }[] = [
      { title: 'DATABASE', headers: DATABASE_HEADERS },
      { title: 'FORM RESPONSES', headers: [] },
      { title: 'SYNC_HISTORY', headers: SYNC_HISTORY_HEADERS },
      { title: 'LOG', headers: LOG_HEADERS },
      { title: 'ADMIN', headers: ADMIN_HEADERS },
      { title: 'SETTINGS', headers: SETTINGS_HEADERS },
    ];

    const addSheetRequests: any[] = [];
    for (const req of requiredSheets) {
      if (!titles.has(req.title)) {
        addSheetRequests.push({
          addSheet: {
            properties: {
              title: req.title,
              gridProperties: { frozenRowCount: 1 },
            },
          },
        });
      }
    }

    if (addSheetRequests.length > 0) {
      await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ requests: addSheetRequests }),
      });
    }

    // Ensure header rows for sheets
    const headerUpdates: any[] = [];
    for (const req of requiredSheets) {
      if (req.headers.length > 0) {
        try {
          const row1Res = await fetch(
            `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(req.title)}!1:1`,
            { headers: { Authorization: `Bearer ${accessToken}` } }
          );
          if (row1Res.ok) {
            const row1Data = await row1Res.json();
            if (
              !row1Data.values ||
              row1Data.values.length === 0 ||
              !row1Data.values[0] ||
              row1Data.values[0].length < req.headers.length
            ) {
              headerUpdates.push({
                range: `${req.title}!A1:${String.fromCharCode(64 + req.headers.length)}1`,
                values: [req.headers],
              });
            }
          }
        } catch (e) {}
      }
    }

    if (headerUpdates.length > 0) {
      await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchUpdate`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            valueInputOption: 'USER_ENTERED',
            data: headerUpdates,
          }),
        }
      );
    }

    verifiedSpreadsheets.add(spreadsheetId);
  } catch (err) {
    console.warn('Notice ensuring spreadsheet tabs:', err);
  }
}

/**
 * Helper to dynamically locate a participant's current 1-indexed row number in DATABASE sheet
 * Prevents writing to wrong row if rows shifted
 */
export async function findParticipantRowIndex(
  accessToken: string,
  spreadsheetId: string,
  participantId: string
): Promise<number> {
  const cleanId = (participantId || '').trim().toUpperCase();
  if (!cleanId) return -1;
  try {
    const res = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/DATABASE!A:A`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    if (!res.ok) return -1;
    const data = await res.json();
    const rows: string[][] = data.values || [];
    for (let i = 1; i < rows.length; i++) {
      if ((rows[i][0] || '').trim().toUpperCase() === cleanId) {
        return i + 1; // 1-indexed row number (e.g. 2 for A2)
      }
    }
  } catch (e) {
    console.warn(`Error resolving row for ${participantId}:`, e);
  }
  return -1;
}

/**
 * Clean Duplicate Participants in DATABASE sheet
 * Detects duplicate entries by phone number or same name & class,
 * retains the earliest record, and permanently deletes duplicates via deleteDimension.
 */
export async function cleanDuplicateParticipants(
  accessToken: string,
  spreadsheetId: string,
  adminName: string,
  adminRole: AdminRole
): Promise<{ success: boolean; removedCount: number; keptCount: number; message: string }> {
  if (!canPerformAction(adminRole, 'DELETE_PARTICIPANT')) {
    throw new Error('FORBIDDEN: Hanya SUPER_ADMIN dan ADMIN yang diizinkan membersihkan data duplikat.');
  }

  await ensureAllRequiredSheets(accessToken, spreadsheetId);

  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/DATABASE!A2:Q3000`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );

  if (!res.ok) {
    throw new Error('Gagal membaca sheet DATABASE untuk deteksi duplikat.');
  }

  const data = await res.json();
  const rows: string[][] = data.values || [];
  if (rows.length === 0) {
    return { success: true, removedCount: 0, keptCount: 0, message: 'Tidak ada data peserta di DATABASE.' };
  }

  const seenKeys = new Map<string, number>();
  const duplicateRowIndices: number[] = [];
  const deletedRegistrationIds: string[] = [];

  rows.forEach((row, idx) => {
    const regId = (row[0] || '').trim();
    const name = (row[2] || '').trim().toLowerCase();
    const className = (row[3] || '').trim().toLowerCase();
    const phone = (row[4] || '').replace(/\D/g, '');

    const key = phone ? `PHONE:${phone}` : `NAME:${name}_CLASS:${className}`;

    if (key && (phone || name)) {
      if (seenKeys.has(key)) {
        duplicateRowIndices.push(idx + 1); // 0-based for deleteDimension: row 2 is index 1
        if (regId) deletedRegistrationIds.push(regId);
      } else {
        seenKeys.set(key, idx + 1);
      }
    }
  });

  if (duplicateRowIndices.length === 0) {
    return {
      success: true,
      removedCount: 0,
      keptCount: rows.length,
      message: 'Tidak ditemukan data duplikat. Seluruh peserta memiliki kontak / identitas unik.',
    };
  }

  // Delete duplicates in descending order so earlier row numbers remain unchanged
  duplicateRowIndices.sort((a, b) => b - a);

  const dbSheetId = await getSheetIdByName(accessToken, spreadsheetId, 'DATABASE');
  if (dbSheetId === null) {
    throw new Error('Gagal menemukan tab DATABASE di Google Spreadsheet.');
  }

  const deleteRequests = duplicateRowIndices.map((rowIndex) => ({
    deleteDimension: {
      range: {
        sheetId: dbSheetId,
        dimension: 'ROWS',
        startIndex: rowIndex,
        endIndex: rowIndex + 1,
      },
    },
  }));

  const delRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ requests: deleteRequests }),
    }
  );

  if (!delRes.ok) {
    const err = await delRes.text();
    throw new Error(`Gagal menghapus baris duplikat di Google Sheets: ${err}`);
  }

  // Remove deleted tickets from public cache & record tombstones
  for (const regId of deletedRegistrationIds) {
    try {
      fetch(`/api/public/ticket/${regId}`, { method: 'DELETE' }).catch(() => {});
    } catch (e) {}
  }

  // Log activity
  await writeLog(accessToken, spreadsheetId, {
    timestamp: new Date().toISOString(),
    actionId: `ACT-${Date.now()}`,
    admin: adminName,
    role: adminRole,
    action: 'REGISTRATION_DELETED',
    registrationId: deletedRegistrationIds.join(', ') || 'DEDUP',
    previousStatus: `${rows.length} records`,
    newStatus: `${rows.length - duplicateRowIndices.length} records`,
    description: `Pembersihan duplikat: ${duplicateRowIndices.length} baris duplikat (${deletedRegistrationIds.join(', ')}) dihapus permanen dari DATABASE oleh ${adminName}.`,
  });

  return {
    success: true,
    removedCount: duplicateRowIndices.length,
    keptCount: rows.length - duplicateRowIndices.length,
    message: `Berhasil membersihkan ${duplicateRowIndices.length} data duplikat! Database kini memiliki ${rows.length - duplicateRowIndices.length} peserta unik.`,
  };
}

/**
 * Helper to get numeric sheetId by its tab name
 */
export async function getSheetIdByName(
  accessToken: string,
  spreadsheetId: string,
  sheetTitle: string
): Promise<number | null> {
  try {
    const res = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=sheets(properties(sheetId,title))`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    if (!res.ok) return null;
    const data = await res.json();
    const sheet = (data.sheets || []).find((s: any) => s.properties?.title === sheetTitle);
    return sheet ? sheet.properties?.sheetId : null;
  } catch (e) {
    console.warn(`Error resolving sheetId for ${sheetTitle}:`, e);
    return null;
  }
}

// In-memory operation lock to prevent duplicate simultaneous executions
const activeCheckinLocks = new Set<string>();

/**
 * Creates a brand new official Google Spreadsheet with all required sheets
 */
export async function createOfficialSpreadsheet(
  accessToken: string,
  eventName: string,
  userEmail: string,
  userName: string
): Promise<{ spreadsheetId: string; spreadsheetUrl: string }> {
  const currentYear = new Date().getFullYear().toString();
  const title = `DATABASE PENDAFTARAN - ${eventName}`;

  const res = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      properties: { title },
      sheets: [
        { properties: { title: 'DATABASE', gridProperties: { frozenRowCount: 1 } } },
        { properties: { title: 'FORM RESPONSES', gridProperties: { frozenRowCount: 1 } } },
        { properties: { title: 'SYNC_HISTORY', gridProperties: { frozenRowCount: 1 } } },
        { properties: { title: 'LOG', gridProperties: { frozenRowCount: 1 } } },
        { properties: { title: 'ADMIN', gridProperties: { frozenRowCount: 1 } } },
        { properties: { title: 'SETTINGS', gridProperties: { frozenRowCount: 1 } } },
      ],
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Gagal membuat Google Spreadsheet: ${err}`);
  }

  const data = await res.json();
  const spreadsheetId = data.spreadsheetId;

  // Initialize header values and initial settings & super admin
  await initSheetHeaders(accessToken, spreadsheetId, eventName, currentYear, userEmail, userName);

  return {
    spreadsheetId,
    spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
  };
}

/**
 * Ensures headers and default configuration in the spreadsheet
 */
export async function initSheetHeaders(
  accessToken: string,
  spreadsheetId: string,
  eventName: string,
  eventYear: string,
  adminEmail: string,
  adminName: string
) {
  // Check if SYNC_HISTORY sheet exists; if not, create it
  try {
    const metaRes = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (metaRes.ok) {
      const meta = await metaRes.json();
      const titles = (meta.sheets || []).map((s: any) => s.properties?.title);
      if (!titles.includes('SYNC_HISTORY')) {
        await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            requests: [
              {
                addSheet: {
                  properties: { title: 'SYNC_HISTORY', gridProperties: { frozenRowCount: 1 } },
                },
              },
            ],
          }),
        });
      }
    }
  } catch (e) {
    console.warn('Notice checking sheet tabs:', e);
  }

  const nowIso = new Date().toISOString();
  const defaultSettings = [
    ['EVENT_NAME', eventName],
    ['EVENT_YEAR', eventYear],
    ['FORM_ID', ''],
    ['FORM_TITLE', `PENDAFTARAN ${eventName}`],
    ['RESPONDER_URI', ''],
    ['SPREADSHEET_ID', spreadsheetId],
    ['DATABASE_SHEET', 'DATABASE'],
    ['FORM_RESPONSES_SHEET', 'FORM RESPONSES'],
    ['LOG_SHEET', 'LOG'],
    ['ADMIN_SHEET', 'ADMIN'],
    ['SETTINGS_SHEET', 'SETTINGS'],
    ['SYNC_HISTORY_SHEET', 'SYNC_HISTORY'],
    ['PRICE_PER_PHOTO', '20000'],
    ['QR_FOLDER_ID', ''],
    ['PAYMENT_FOLDER_ID', ''],
    ['CONFIG_VERSION', '2.0.0'],
    ['LAST_CONFIG_UPDATED', nowIso],
    ['LAST_CONFIG_UPDATED_BY', `${adminName} (${adminEmail})`],
    ['DEFAULT_PAYMENT_STATUS', 'MENUNGGU VERIFIKASI'],
    ['DEFAULT_QR_STATUS', 'AKTIF'],
    ['REGISTRATION_PREFIX', 'REG'],
    ['FORM_URL', ''],
    ['LAST_SYNC_TIME', ''],
    ['LAST_SYNC_RESPONSE_ID', ''],
    ['LAST_SYNC_RESULT', ''],
    ['DATA_RESET_AT', ''],
    ['DATA_RESET_ID', ''],
    ['DELETED_RESPONSE_IDS', ''],
    ['SYNC_GENERATION', '1'],
  ];

  const initialAdmin = [
    ['ADM-001', adminName || 'Super Admin', adminEmail, 'SUPER_ADMIN', 'TRUE', nowIso, 'SYSTEM', nowIso],
  ];

  // Batch update headers and initial rows
  const valueRanges = [
    { range: 'DATABASE!A1:Q1', values: [DATABASE_HEADERS] },
    { range: 'LOG!A1:I1', values: [LOG_HEADERS] },
    { range: 'SYNC_HISTORY!A1:M1', values: [SYNC_HISTORY_HEADERS] },
    { range: 'ADMIN!A1:H1', values: [ADMIN_HEADERS] },
    { range: 'ADMIN!A2:H2', values: initialAdmin },
    { range: 'SETTINGS!A1:B1', values: [SETTINGS_HEADERS] },
    { range: 'SETTINGS!A2:B30', values: defaultSettings },
  ];

  const updateRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchUpdate`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: valueRanges,
      }),
    }
  );

  if (!updateRes.ok) {
    const err = await updateRes.text();
    console.warn('Init headers warning:', err);
  }
}

/**
 * Read settings sheet into a typed key-value object
 */
export async function readSettings(accessToken: string, spreadsheetId: string): Promise<EventSettings> {
  const defaults: EventSettings = {
    eventName: 'FESTIVAL TEKNOLOGI & INOVASI 2026',
    eventYear: new Date().getFullYear().toString(),
    formId: '',
    formTitle: '',
    responderUri: '',
    spreadsheetId,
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
    formUrl: '',
    dataResetAt: '',
    dataResetId: '',
    deletedResponseIds: '',
  };

  try {
    const res = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/SETTINGS!A2:B40`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );

    if (!res.ok) return defaults;

    const data = await res.json();
    const rows: string[][] = data.values || [];
    const map: Record<string, string> = {};
    for (const row of rows) {
      if (row[0]) map[row[0].trim()] = (row[1] || '').trim();
    }

    const responder = map['RESPONDER_URI'] || map['FORM_URL'] || '';

    return {
      eventName: map['EVENT_NAME'] || defaults.eventName,
      eventYear: map['EVENT_YEAR'] || defaults.eventYear,
      formId: map['FORM_ID'] || defaults.formId,
      formTitle: map['FORM_TITLE'] || `PENDAFTARAN ${map['EVENT_NAME'] || defaults.eventName}`,
      responderUri: responder,
      spreadsheetId,
      databaseSheet: map['DATABASE_SHEET'] || defaults.databaseSheet,
      formResponsesSheet: map['FORM_RESPONSES_SHEET'] || defaults.formResponsesSheet,
      logSheet: map['LOG_SHEET'] || defaults.logSheet,
      adminSheet: map['ADMIN_SHEET'] || defaults.adminSheet,
      settingsSheet: defaults.settingsSheet,
      syncHistorySheet: map['SYNC_HISTORY_SHEET'] || defaults.syncHistorySheet,
      pricePerPhoto: parseInt(map['PRICE_PER_PHOTO'], 10) || defaults.pricePerPhoto,
      qrFolderId: map['QR_FOLDER_ID'] || defaults.qrFolderId,
      paymentFolderId: map['PAYMENT_FOLDER_ID'] || defaults.paymentFolderId,
      configVersion: map['CONFIG_VERSION'] || defaults.configVersion,
      lastConfigUpdated: map['LAST_CONFIG_UPDATED'] || '',
      lastConfigUpdatedBy: map['LAST_CONFIG_UPDATED_BY'] || '',
      defaultPaymentStatus: (map['DEFAULT_PAYMENT_STATUS'] as PaymentStatus) || defaults.defaultPaymentStatus,
      defaultQrStatus: (map['DEFAULT_QR_STATUS'] as QrStatus) || defaults.defaultQrStatus,
      registrationPrefix: map['REGISTRATION_PREFIX'] || defaults.registrationPrefix,
      formUrl: responder,
      syncGeneration: parseInt(map['SYNC_GENERATION'], 10) || 1,
      dataResetAt: map['DATA_RESET_AT'] || '',
      dataResetId: map['DATA_RESET_ID'] || '',
      deletedResponseIds: map['DELETED_RESPONSE_IDS'] || '',
    };
  } catch (err) {
    return defaults;
  }
}

/**
 * Updates settings in Google Sheets AND persistent backend
 * Strictly enforces SUPER_ADMIN restriction
 */
export async function saveSettings(
  accessToken: string,
  spreadsheetId: string,
  settings: Partial<EventSettings>,
  currentAdminRole?: AdminRole
) {
  if (currentAdminRole && currentAdminRole !== 'SUPER_ADMIN') {
    throw new Error('FORBIDDEN: Hanya SUPER_ADMIN yang diizinkan mengubah konfigurasi sistem.');
  }

  const current = await readSettings(accessToken, spreadsheetId);
  const merged = { ...current, ...settings };
  const nowIso = new Date().toISOString();

  const values = [
    ['EVENT_NAME', merged.eventName],
    ['EVENT_YEAR', merged.eventYear],
    ['FORM_ID', merged.formId],
    ['FORM_TITLE', merged.formTitle],
    ['RESPONDER_URI', merged.responderUri || merged.formUrl || ''],
    ['SPREADSHEET_ID', spreadsheetId],
    ['DATABASE_SHEET', merged.databaseSheet],
    ['FORM_RESPONSES_SHEET', merged.formResponsesSheet],
    ['LOG_SHEET', merged.logSheet],
    ['ADMIN_SHEET', merged.adminSheet],
    ['SETTINGS_SHEET', merged.settingsSheet],
    ['SYNC_HISTORY_SHEET', merged.syncHistorySheet],
    ['PRICE_PER_PHOTO', merged.pricePerPhoto.toString()],
    ['QR_FOLDER_ID', merged.qrFolderId],
    ['PAYMENT_FOLDER_ID', merged.paymentFolderId],
    ['CONFIG_VERSION', merged.configVersion || '2.0.0'],
    ['LAST_CONFIG_UPDATED', nowIso],
    ['LAST_CONFIG_UPDATED_BY', merged.lastConfigUpdatedBy || 'SUPER_ADMIN'],
    ['DEFAULT_PAYMENT_STATUS', merged.defaultPaymentStatus],
    ['DEFAULT_QR_STATUS', merged.defaultQrStatus],
    ['REGISTRATION_PREFIX', merged.registrationPrefix],
    ['FORM_URL', merged.responderUri || merged.formUrl || ''],
    ['DATA_RESET_AT', merged.dataResetAt || ''],
    ['DATA_RESET_ID', merged.dataResetId || ''],
    ['DELETED_RESPONSE_IDS', merged.deletedResponseIds || ''],
    ['SYNC_GENERATION', (merged.syncGeneration || 1).toString()],
  ];

  await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/SETTINGS!A2:B27?valueInputOption=USER_ENTERED`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ values }),
    }
  );

  // Sync to backend persistent storage
  try {
    await fetch('/api/config', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(merged),
    });
  } catch (e) {
    console.warn('Notice syncing config to backend:', e);
  }
}

/**
 * Read all participants from DATABASE tab (A through Q)
 */
export async function readParticipants(accessToken: string, spreadsheetId: string): Promise<Participant[]> {
  await ensureAllRequiredSheets(accessToken, spreadsheetId);

  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/DATABASE!A2:Q3000`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Gagal membaca data peserta: ${err}`);
  }

  const data = await res.json();
  const rows: any[][] = data.values || [];

  const participants: Participant[] = rows.map((row, idx) => {
    const photoCount = parseInt(row[5], 10) || 1;
    const pricePerPhoto = parseInt(row[6], 10) || 20000;
    const totalPayment = parseInt(row[7], 10) || photoCount * pricePerPhoto;

    return {
      rowNumber: idx + 2, // 2-indexed because row 1 is header
      id: row[0] || '', // A = ID
      timestamp: row[1] || '', // B = Timestamp
      fullName: row[2] || '', // C = Nama Lengkap
      className: row[3] || '', // D = Kelas
      whatsapp: row[4] || '', // E = Nomor WhatsApp
      photoCount, // F = Jumlah Photo
      pricePerPhoto, // G = Harga Per Photo
      totalPayment, // H = Total Pembayaran
      paymentProof: row[8] || '', // I = Bukti Transfer
      paymentStatus: (row[9] || 'MENUNGGU VERIFIKASI') as PaymentStatus, // J = Status Pembayaran
      qrToken: row[10] || row[0] || '', // K = QR Token
      qrStatus: (row[11] || 'AKTIF') as QrStatus, // L = QR Status
      verificationTime: row[12] || '', // M = Waktu Verifikasi
      usedTime: row[13] || '', // N = Waktu Digunakan
      officer: row[14] || '', // O = Petugas
      notes: row[15] || '', // P = Catatan
      qrImage: row[16] || '', // Q = QR Image
    };
  });

  // Strict descending sorting: Newest on top (Descending by timestamp, fallback to ID descending)
  participants.sort((a, b) => {
    const timeA = a.timestamp ? new Date(a.timestamp).getTime() : 0;
    const timeB = b.timestamp ? new Date(b.timestamp).getTime() : 0;
    if (timeB !== timeA) return timeB - timeA;
    return b.id.localeCompare(a.id, undefined, { numeric: true });
  });

  // Sync sanitized public cache to server
  try {
    fetch('/api/public/cache-tickets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tickets: participants }),
    }).catch(() => {});
  } catch (e) {}

  return participants;
}

/**
 * Concurrency-safe Check-in Operation
 */
export async function performCheckIn(
  accessToken: string,
  spreadsheetId: string,
  participant: Participant,
  adminName: string,
  adminRole: string
): Promise<{ success: boolean; message: string; participant: Participant; alreadyCheckedIn?: boolean }> {
  if (!canPerformAction(adminRole as AdminRole, 'SCAN_CHECKIN')) {
    throw new Error('FORBIDDEN: Peran akun Anda tidak memiliki hak akses check-in.');
  }

  const participantId = participant.id.toUpperCase();

  // Guard 1: In-memory client lock
  if (activeCheckinLocks.has(participantId)) {
    return {
      success: false,
      alreadyCheckedIn: true,
      message: 'Check-in sedang diproses oleh panitia lain.',
      participant,
    };
  }

  activeCheckinLocks.add(participantId);

  try {
    // Guard 2: Fresh atomic row read directly from Google Sheets to verify current state
    let actualRow = await findParticipantRowIndex(accessToken, spreadsheetId, participant.id);
    if (actualRow === -1) actualRow = participant.rowNumber;

    const freshRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/DATABASE!A${actualRow}:Q${actualRow}`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );

    if (!freshRes.ok) {
      throw new Error('Gagal memverifikasi status peserta di Google Sheets.');
    }

    const freshData = await freshRes.json();
    const rowValues = freshData.values?.[0] || [];
    const currentQrStatus = (rowValues[11] || participant.qrStatus) as QrStatus;
    const currentUsedTime = rowValues[13] || participant.usedTime;
    const currentOfficer = rowValues[14] || participant.officer;
    const currentPaymentStatus = (rowValues[9] || participant.paymentStatus) as PaymentStatus;

    if (currentQrStatus === 'DIGUNAKAN' || currentUsedTime) {
      return {
        success: false,
        alreadyCheckedIn: true,
        message: `QR SUDAH DIGUNAKAN! Check-in dilakukan pada ${currentUsedTime} oleh ${currentOfficer || 'Panitia'}`,
        participant: {
          ...participant,
          qrStatus: 'DIGUNAKAN',
          usedTime: currentUsedTime,
          officer: currentOfficer,
        },
      };
    }

    if (currentQrStatus === 'DIBATALKAN' || currentPaymentStatus === 'DITOLAK') {
      return {
        success: false,
        message: 'PENDAFTARAN DIBATALKAN / DITOLAK. Peserta tidak dapat melakukan check-in.',
        participant,
      };
    }

    // Step 3: Write check-in state to Google Sheets
    const nowIso = new Date().toISOString();
    const existingVerifTime = rowValues[12] || participant.verificationTime || '';
    const updateRange = `DATABASE!L${actualRow}:O${actualRow}`;
    const updateValues = [
      'DIGUNAKAN',
      existingVerifTime,
      nowIso,
      `${adminName} (${adminRole})`,
    ];

    const writeRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${updateRange}?valueInputOption=USER_ENTERED`,
      {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ values: [updateValues] }),
      }
    );

    if (!writeRes.ok) {
      const err = await writeRes.text();
      throw new Error(`Gagal memperbarui status check-in di Google Sheets: ${err}`);
    }

    const updatedParticipant: Participant = {
      ...participant,
      qrStatus: 'DIGUNAKAN',
      usedTime: nowIso,
      officer: `${adminName} (${adminRole})`,
    };

    // Step 4: Write LOG entry to Google Sheets
    await writeLog(accessToken, spreadsheetId, {
      timestamp: nowIso,
      actionId: `ACT-${Date.now()}`,
      admin: adminName,
      role: adminRole,
      action: 'CHECKED_IN',
      registrationId: participantId,
      previousStatus: currentQrStatus,
      newStatus: 'DIGUNAKAN',
      description: `Check-in berhasil via QR Scanner oleh ${adminName}. Kelas: ${participant.className}, Photo: ${participant.photoCount}`,
    });

    // Update public ticket cache
    try {
      fetch('/api/public/cache-tickets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tickets: [updatedParticipant] }),
      }).catch(() => {});
    } catch (e) {}

    return {
      success: true,
      message: 'CHECK-IN BERHASIL! Peserta resmi terdata hadir.',
      participant: updatedParticipant,
    };
  } finally {
    activeCheckinLocks.delete(participantId);
  }
}

/**
 * Undo Check-in (Super Admin & Admin Only)
 */
export async function undoCheckIn(
  accessToken: string,
  spreadsheetId: string,
  participant: Participant,
  adminName: string,
  adminRole: string,
  reason: string
): Promise<Participant> {
  if (!canPerformAction(adminRole as AdminRole, 'UNDO_CHECKIN')) {
    throw new Error('FORBIDDEN: Hanya SUPER_ADMIN dan ADMIN yang diizinkan membatalkan check-in.');
  }

  const nowIso = new Date().toISOString();
  const revertedQrStatus: QrStatus = participant.paymentStatus === 'LUNAS' ? 'AKTIF' : 'BELUM AKTIF';

  let actualRow = await findParticipantRowIndex(accessToken, spreadsheetId, participant.id);
  if (actualRow === -1) actualRow = participant.rowNumber;

  const updateRange = `DATABASE!L${actualRow}:P${actualRow}`;
  const updateValues = [
    revertedQrStatus,
    participant.verificationTime || '',
    '', // Clear Waktu Digunakan
    '', // Clear Petugas
    `Undo check-in oleh ${adminName} pada ${nowIso}. Alasan: ${reason || 'Koreksi panitia'}`,
  ];

  const writeRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${updateRange}?valueInputOption=USER_ENTERED`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ values: [updateValues] }),
    }
  );

  if (!writeRes.ok) {
    const err = await writeRes.text();
    throw new Error(`Gagal membatalkan check-in di Google Sheets: ${err}`);
  }

  const updatedParticipant: Participant = {
    ...participant,
    qrStatus: revertedQrStatus,
    usedTime: '',
    officer: '',
    notes: `Undo check-in oleh ${adminName}. Alasan: ${reason}`,
  };

  await writeLog(accessToken, spreadsheetId, {
    timestamp: nowIso,
    actionId: `ACT-${Date.now()}`,
    admin: adminName,
    role: adminRole,
    action: 'CHECKIN_UNDONE',
    registrationId: participant.id,
    previousStatus: 'DIGUNAKAN',
    newStatus: revertedQrStatus,
    description: `Undo check-in oleh ${adminName}. Alasan: ${reason || 'Koreksi panitia'}`,
  });

  return updatedParticipant;
}

/**
 * Verify or Reject Payment (SUPER_ADMIN, ADMIN, FINANCE)
 */
export async function updatePaymentStatus(
  accessToken: string,
  spreadsheetId: string,
  participant: Participant,
  newPaymentStatus: PaymentStatus,
  adminName: string,
  adminRole: string,
  notes?: string
): Promise<Participant> {
  if (!canPerformAction(adminRole as AdminRole, 'VERIFY_PAYMENT')) {
    throw new Error('FORBIDDEN: Peran akun Anda tidak memiliki hak akses verifikasi pembayaran.');
  }

  const nowIso = new Date().toISOString();
  let newQrStatus: QrStatus = participant.qrStatus;
  let verificationTime = participant.verificationTime;

  if (newPaymentStatus === 'LUNAS') {
    if (newQrStatus !== 'DIGUNAKAN') {
      newQrStatus = 'AKTIF';
    }
    verificationTime = nowIso;
  } else if (newPaymentStatus === 'DITOLAK') {
    newQrStatus = 'DIBATALKAN';
  } else if (newPaymentStatus === 'BELUM BAYAR') {
    newQrStatus = 'BELUM AKTIF';
  }

  let actualRow = await findParticipantRowIndex(accessToken, spreadsheetId, participant.id);
  if (actualRow === -1) actualRow = participant.rowNumber;

  const updateRange = `DATABASE!J${actualRow}:P${actualRow}`;
  const updateValues = [
    newPaymentStatus,
    participant.qrToken,
    newQrStatus,
    verificationTime,
    participant.usedTime || '',
    `${adminName} (${adminRole})`,
    notes || participant.notes || '',
  ];

  await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${updateRange}?valueInputOption=USER_ENTERED`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ values: [updateValues] }),
    }
  );

  const action = newPaymentStatus === 'LUNAS' ? 'PAYMENT_VERIFIED' : 'PAYMENT_REJECTED';
  await writeLog(accessToken, spreadsheetId, {
    timestamp: nowIso,
    actionId: `ACT-${Date.now()}`,
    admin: adminName,
    role: adminRole,
    action: action as any,
    registrationId: participant.id,
    previousStatus: participant.paymentStatus,
    newStatus: newPaymentStatus,
    description: `Verifikasi pembayaran diubah menjadi ${newPaymentStatus} oleh ${adminName}. ${notes || ''}`,
  });

  const updated: Participant = {
    ...participant,
    paymentStatus: newPaymentStatus,
    qrStatus: newQrStatus,
    verificationTime,
    officer: `${adminName} (${adminRole})`,
    notes: notes || participant.notes,
  };

  try {
    fetch('/api/public/cache-tickets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tickets: [updated] }),
    }).catch(() => {});
  } catch (e) {}

  return updated;
}

/**
 * Append row to LOG sheet (Human Admin Activity)
 */
export async function writeLog(accessToken: string, spreadsheetId: string, entry: LogEntry) {
  try {
    const row = [
      entry.timestamp || new Date().toISOString(),
      entry.actionId,
      entry.admin,
      entry.role,
      entry.action,
      entry.registrationId,
      entry.previousStatus,
      entry.newStatus,
      entry.description,
    ];

    await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/LOG!A:I:append?valueInputOption=USER_ENTERED`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ values: [row] }),
      }
    );
  } catch (err) {
    console.error('Error writing log:', err);
  }
}

/**
 * Read all logs from LOG sheet
 */
export async function readLogs(accessToken: string, spreadsheetId: string): Promise<LogEntry[]> {
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/LOG!A2:I500`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );

  if (!res.ok) return [];
  const data = await res.json();
  const rows: string[][] = data.values || [];

  return rows
    .map((r) => ({
      timestamp: r[0] || '',
      actionId: r[1] || '',
      admin: r[2] || '',
      role: r[3] || '',
      action: (r[4] || 'SETTINGS_UPDATED') as any,
      registrationId: r[5] || '',
      previousStatus: r[6] || '',
      newStatus: r[7] || '',
      description: r[8] || '',
    }))
    .reverse();
}

/**
 * Read all sync history records from SYNC_HISTORY sheet
 */
export async function readSyncHistory(
  accessToken: string,
  spreadsheetId: string
): Promise<SyncHistoryItem[]> {
  try {
    await ensureAllRequiredSheets(accessToken, spreadsheetId);

    const res = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/SYNC_HISTORY!A2:M3000`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );

    if (!res.ok) return [];
    const data = await res.json();
    const rows: string[][] = data.values || [];

    return rows
      .map((r) => ({
        syncId: r[0] || '',
        syncTime: r[1] || '',
        formId: r[2] || '',
        responseId: r[3] || '',
        responseCreateTime: r[4] || '',
        registrationId: r[5] || '',
        syncStatus: (r[6] || 'SUCCESS') as SyncStatus,
        errorCode: r[7] || '',
        errorMessage: r[8] || '',
        processedBy: r[9] || '',
        processingDuration: r[10] || '',
        syncGeneration: parseInt(r[11], 10) || 1,
        action: r[12] || '',
      }))
      .reverse(); // latest first
  } catch (err) {
    return [];
  }
}

/**
 * Read all registered admins from ADMIN sheet
 */
export async function readAdmins(accessToken: string, spreadsheetId: string): Promise<AdminUser[]> {
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/ADMIN!A2:H100`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );

  if (!res.ok) return [];
  const data = await res.json();
  const rows: string[][] = data.values || [];

  return rows.map((r) => ({
    adminId: r[0] || '',
    name: r[1] || '',
    email: (r[2] || '').trim().toLowerCase(),
    role: (r[3] || 'ADMIN') as AdminRole,
    active: (r[4] || 'TRUE').toUpperCase() === 'TRUE',
    createdAt: r[5] || '',
    createdBy: r[6] || '',
    lastLogin: r[7] || '',
  }));
}

/**
 * Add a new admin (SUPER_ADMIN only)
 */
export async function addAdmin(
  accessToken: string,
  spreadsheetId: string,
  newAdmin: { name: string; email: string; role: AdminRole },
  callerName: string,
  callerRole: AdminRole
): Promise<AdminUser> {
  if (callerRole !== 'SUPER_ADMIN') {
    throw new Error('FORBIDDEN: Hanya SUPER_ADMIN yang dapat menambahkan admin baru.');
  }

  const existing = await readAdmins(accessToken, spreadsheetId);
  const cleanEmail = newAdmin.email.trim().toLowerCase();

  if (existing.some((a) => a.email === cleanEmail)) {
    throw new Error(`Email ${cleanEmail} sudah terdaftar sebagai admin.`);
  }

  const nextId = `ADM-${String(existing.length + 1).padStart(3, '0')}`;
  const nowIso = new Date().toISOString();

  const newRow = [
    nextId,
    newAdmin.name.trim(),
    cleanEmail,
    newAdmin.role,
    'TRUE',
    nowIso,
    callerName,
    '',
  ];

  await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/ADMIN!A:H:append?valueInputOption=USER_ENTERED`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ values: [newRow] }),
    }
  );

  await writeLog(accessToken, spreadsheetId, {
    timestamp: nowIso,
    actionId: `ACT-${Date.now()}`,
    admin: callerName,
    role: callerRole,
    action: 'ADMIN_CREATED',
    registrationId: '-',
    previousStatus: '-',
    newStatus: newAdmin.role,
    description: `Admin baru dibuat: ${newAdmin.name} (${cleanEmail}) role: ${newAdmin.role}`,
  });

  return {
    adminId: nextId,
    name: newAdmin.name,
    email: cleanEmail,
    role: newAdmin.role,
    active: true,
    createdAt: nowIso,
    createdBy: callerName,
  };
}

/**
 * Update Admin Role (SUPER_ADMIN only)
 */
export async function updateAdminRole(
  accessToken: string,
  spreadsheetId: string,
  targetEmail: string,
  newRole: AdminRole,
  callerName: string,
  callerRole: AdminRole
) {
  if (callerRole !== 'SUPER_ADMIN') {
    throw new Error('FORBIDDEN: Hanya SUPER_ADMIN yang dapat mengubah role admin.');
  }

  const admins = await readAdmins(accessToken, spreadsheetId);
  const targetIdx = admins.findIndex((a) => a.email.toLowerCase() === targetEmail.toLowerCase());
  if (targetIdx === -1) throw new Error('Admin tidak ditemukan.');

  const rowNumber = targetIdx + 2; // header is row 1
  await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/ADMIN!D${rowNumber}?valueInputOption=USER_ENTERED`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ values: [[newRole]] }),
    }
  );

  await writeLog(accessToken, spreadsheetId, {
    timestamp: new Date().toISOString(),
    actionId: `ACT-${Date.now()}`,
    admin: callerName,
    role: callerRole,
    action: 'ADMIN_UPDATED',
    registrationId: '-',
    previousStatus: admins[targetIdx].role,
    newStatus: newRole,
    description: `Role admin ${targetEmail} diubah menjadi ${newRole} oleh ${callerName}`,
  });
}

/**
 * Toggle Admin Active Status (SUPER_ADMIN only)
 * Prevents accidentally deactivating the primary SUPER_ADMIN
 */
export async function toggleAdminActive(
  accessToken: string,
  spreadsheetId: string,
  targetEmail: string,
  active: boolean,
  callerName: string,
  callerRole: AdminRole
) {
  if (callerRole !== 'SUPER_ADMIN') {
    throw new Error('FORBIDDEN: Hanya SUPER_ADMIN yang dapat mengaktifkan/menonaktifkan admin.');
  }

  const admins = await readAdmins(accessToken, spreadsheetId);
  const target = admins.find((a) => a.email.toLowerCase() === targetEmail.toLowerCase());
  if (!target) throw new Error('Admin tidak ditemukan.');

  if (target.role === 'SUPER_ADMIN' && !active) {
    throw new Error('SUPER_ADMIN tidak boleh dinonaktifkan.');
  }

  const targetIdx = admins.findIndex((a) => a.email.toLowerCase() === targetEmail.toLowerCase());
  const rowNumber = targetIdx + 2;

  await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/ADMIN!E${rowNumber}?valueInputOption=USER_ENTERED`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ values: [[active ? 'TRUE' : 'FALSE']] }),
    }
  );

  await writeLog(accessToken, spreadsheetId, {
    timestamp: new Date().toISOString(),
    actionId: `ACT-${Date.now()}`,
    admin: callerName,
    role: callerRole,
    action: 'ADMIN_DEACTIVATED',
    registrationId: '-',
    previousStatus: target.active ? 'ACTIVE' : 'INACTIVE',
    newStatus: active ? 'ACTIVE' : 'INACTIVE',
    description: `Status admin ${targetEmail} diubah menjadi ${active ? 'AKTIF' : 'NONAKTIF'} oleh ${callerName}`,
  });
}

export interface FormResponseContext {
  accessToken: string;
  spreadsheetId: string;
  formId: string;
  questionMap: Record<string, string>;
  dataResetTime: number;
  syncGeneration: number;
  settings: EventSettings;
  prefix: string;
  year: string;
  pricePerPhoto: number;
  qrFolderId?: string;
  adminName: string;
  adminRole: AdminRole;
  syncId: string;
  successfullySyncedResponseIds: Set<string>;
  deletedResponseIdSet: Set<string>;
  existingPhones: Set<string>;
  counter: { maxSeq: number };
}

export interface ProcessedResponseResult {
  responseId: string;
  status: SyncStatus;
  action: string;
  registrationId?: string;
  errorCode?: string;
  errorMessage?: string;
  durationMs?: number;
  syncHistoryRow: string[];
  databaseRow?: string[];
  participant?: Participant;
}

/**
 * CENTRALIZED FORM RESPONSE PROCESSOR (Requirement 3)
 * SEMUA response Google Form wajib diproses melalui satu function utama ini:
 * processFormResponse(response, context)
 *
 * Pipeline:
 * Ambil responseId
 * ↓
 * Cek SYNC_HISTORY / synced set
 * ↓
 * Cek reset point (DATA_RESET_AT)
 * ↓
 * Jika SUCCESS → SKIP
 * ↓
 * Jika DELETED → SKIP
 * ↓
 * Jika response lama sebelum reset point → RESET_IGNORED
 * ↓
 * Jika belum diproses → lanjut
 * ↓
 * Generate registration ID
 * ↓
 * Calculate payment
 * ↓
 * Generate QR
 * ↓
 * Return DATABASE row & 13-column SYNC_HISTORY row
 */
export async function processFormResponse(
  resp: any,
  ctx: FormResponseContext
): Promise<ProcessedResponseResult> {
  const itemStartTime = performance.now();
  const responseId = (resp.responseId || '').trim();
  const responseCreateTime = resp.createTime || resp.lastSubmittedTime || new Date().toISOString();
  const respTimestampMs = new Date(responseCreateTime).getTime() || 0;

  // 1. Cek reset point: jika response sebelum reset point → RESET_IGNORED
  if (ctx.dataResetTime > 0 && respTimestampMs <= ctx.dataResetTime) {
    const duration = `${Math.round(performance.now() - itemStartTime)}ms`;
    return {
      responseId,
      status: 'RESET_IGNORED',
      action: 'RESET_IGNORED',
      errorCode: 'DATA_RESET_PURGE',
      errorMessage: `Respon dibuat (${new Date(respTimestampMs).toISOString()}) sebelum batas reset database (${ctx.settings.dataResetAt}).`,
      syncHistoryRow: [
        ctx.syncId,
        new Date().toISOString(),
        ctx.formId,
        responseId,
        responseCreateTime,
        '-',
        'RESET_IGNORED',
        'DATA_RESET_PURGE',
        `Respon diabaikan karena dibuat sebelum waktu reset database (${ctx.settings.dataResetAt}).`,
        ctx.adminName,
        duration,
        ctx.syncGeneration.toString(),
        'RESET_IGNORED',
      ],
    };
  }

  // 2. Cek DELETED: jika sudah dihapus permanen oleh admin → SKIP (DELETED)
  if (responseId && ctx.deletedResponseIdSet.has(responseId)) {
    const duration = `${Math.round(performance.now() - itemStartTime)}ms`;
    return {
      responseId,
      status: 'DELETED',
      action: 'SKIP_DELETED',
      errorCode: 'TOMBSTONE_DELETED',
      errorMessage: 'Respon diabaikan karena peserta telah dihapus permanen oleh admin.',
      syncHistoryRow: [
        ctx.syncId,
        new Date().toISOString(),
        ctx.formId,
        responseId,
        responseCreateTime,
        '-',
        'DELETED',
        'TOMBSTONE_DELETED',
        'Respon diabaikan karena peserta telah dihapus permanen oleh admin.',
        ctx.adminName,
        duration,
        ctx.syncGeneration.toString(),
        'SKIP_DELETED',
      ],
    };
  }

  // 3. Cek SUCCESS: jika sudah pernah di-sync → SKIP
  if (responseId && ctx.successfullySyncedResponseIds.has(responseId)) {
    const duration = `${Math.round(performance.now() - itemStartTime)}ms`;
    return {
      responseId,
      status: 'SKIPPED',
      action: 'SKIP_ALREADY_SYNCED',
      errorCode: 'ALREADY_SYNCED',
      errorMessage: 'Respon sudah pernah disinkronkan sebelumnya ke database.',
      syncHistoryRow: [
        ctx.syncId,
        new Date().toISOString(),
        ctx.formId,
        responseId,
        responseCreateTime,
        '-',
        'SKIPPED',
        'ALREADY_SYNCED',
        'Respon sudah pernah disinkronkan sebelumnya ke database.',
        ctx.adminName,
        duration,
        ctx.syncGeneration.toString(),
        'SKIP_ALREADY_SYNCED',
      ],
    };
  }

  // 4. Proses isi pertanyaan formulir
  try {
    const answers = resp.answers || {};

    const helperGetAnswer = (keySubstrings: string[]): string => {
      for (const [title, qId] of Object.entries(ctx.questionMap)) {
        if (keySubstrings.some((sub) => title.includes(sub))) {
          const ansItem = answers[qId];
          const textAns = ansItem?.textAnswers?.answers?.[0]?.value;
          if (textAns) return textAns.trim();
          const fileId = ansItem?.fileUploadAnswers?.answers?.[0]?.fileId;
          if (fileId) return `https://drive.google.com/open?id=${fileId}`;
        }
      }
      return '';
    };

    const fullName = helperGetAnswer(['nama', 'name']) || 'Peserta';
    const whatsapp = helperGetAnswer(['whatsapp', 'wa', 'nomor', 'hp', 'phone', 'telepon']) || '';
    const className = helperGetAnswer(['kelas', 'class', 'tingkat']) || '-';
    const countStr = helperGetAnswer(['photo', 'foto', 'jumlah', 'lembar', 'qty', 'count']);
    const photoCount = Math.max(1, parseInt(countStr, 10) || 1);
    const paymentProof = helperGetAnswer(['bukti', 'transfer', 'bayar', 'payment', 'struk']) || '';

    const cleanPhone = whatsapp.replace(/\D/g, '');

    // Duplicate Phone check
    if (cleanPhone && ctx.existingPhones.has(cleanPhone)) {
      const duration = `${Math.round(performance.now() - itemStartTime)}ms`;
      return {
        responseId,
        status: 'SKIPPED',
        action: 'PHONE_DUPLICATE',
        errorCode: 'PHONE_EXISTS',
        errorMessage: `Nomor WhatsApp (${whatsapp}) sudah terdaftar untuk peserta lain.`,
        syncHistoryRow: [
          ctx.syncId,
          new Date().toISOString(),
          ctx.formId,
          responseId,
          responseCreateTime,
          '-',
          'SKIPPED',
          'PHONE_EXISTS',
          `Nomor WhatsApp (${whatsapp}) sudah terdaftar untuk peserta lain di database.`,
          ctx.adminName,
          duration,
          ctx.syncGeneration.toString(),
          'PHONE_DUPLICATE',
        ],
      };
    }

    // 5. Generate Registration ID
    ctx.counter.maxSeq++;
    const newId = `${ctx.prefix}-${ctx.year}-${String(ctx.counter.maxSeq).padStart(4, '0')}`;
    if (cleanPhone) ctx.existingPhones.add(cleanPhone);
    if (responseId) ctx.successfullySyncedResponseIds.add(responseId);

    // 6. Calculate Payment
    const totalPayment = photoCount * ctx.pricePerPhoto;
    const paymentStatus: PaymentStatus = paymentProof ? 'MENUNGGU VERIFIKASI' : 'BELUM BAYAR';
    const qrToken = `TK-${newId}-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
    const qrStatus: QrStatus = 'AKTIF';

    // 7. Generate QR
    let qrImageUrl = '';
    try {
      const qrDataUrl = await generateQrDataUrl(newId);
      qrImageUrl = qrDataUrl;
      if (ctx.qrFolderId) {
        qrImageUrl = await uploadQrCodeImage(ctx.accessToken, ctx.qrFolderId, newId, qrDataUrl);
      }
    } catch (e) {
      qrImageUrl = '';
    }

    // 8. Construct DATABASE row (Column A through Q)
    const databaseRow = [
      newId,
      responseCreateTime,
      fullName,
      className,
      whatsapp,
      photoCount.toString(),
      ctx.pricePerPhoto.toString(),
      totalPayment.toString(),
      paymentProof,
      paymentStatus,
      qrToken,
      qrStatus,
      '', // Waktu Verifikasi
      '', // Waktu Digunakan
      '', // Petugas
      '', // Catatan
      qrImageUrl,
    ];

    const participant: Participant = {
      rowNumber: 2,
      id: newId,
      timestamp: responseCreateTime,
      fullName,
      className,
      whatsapp,
      photoCount,
      pricePerPhoto: ctx.pricePerPhoto,
      totalPayment,
      paymentProof,
      paymentStatus,
      qrToken,
      qrStatus,
      verificationTime: '',
      usedTime: '',
      officer: '',
      notes: '',
      qrImage: qrImageUrl,
    };

    const duration = `${Math.round(performance.now() - itemStartTime)}ms`;
    const syncHistoryRow = [
      ctx.syncId,
      new Date().toISOString(),
      ctx.formId,
      responseId,
      responseCreateTime,
      newId,
      'SUCCESS',
      '',
      '',
      ctx.adminName,
      duration,
      ctx.syncGeneration.toString(),
      'CREATE_REGISTRATION',
    ];

    return {
      responseId,
      status: 'SUCCESS',
      action: 'CREATE_REGISTRATION',
      registrationId: newId,
      durationMs: Math.round(performance.now() - itemStartTime),
      databaseRow,
      syncHistoryRow,
      participant,
    };
  } catch (err: any) {
    const duration = `${Math.round(performance.now() - itemStartTime)}ms`;
    return {
      responseId,
      status: 'FAILED',
      action: 'FAILED_PROCESSING',
      errorCode: 'PROCESSING_ERROR',
      errorMessage: err?.message || 'Gagal memproses respon ini.',
      durationMs: Math.round(performance.now() - itemStartTime),
      syncHistoryRow: [
        ctx.syncId,
        new Date().toISOString(),
        ctx.formId,
        responseId,
        responseCreateTime,
        '-',
        'FAILED',
        'PROCESSING_ERROR',
        err?.message || 'Gagal memproses respon ini.',
        ctx.adminName,
        duration,
        ctx.syncGeneration.toString(),
        'FAILED_PROCESSING',
      ],
    };
  }
}

/**
 * IDEMPOTENT SYNC GOOGLE FORM RESPONSES
 * 1. Concurrency control via server lock
 * 2. Uses Google Form responseId as primary sync tracker
 * 3. Records detailed entry in SYNC_HISTORY for each response (SUCCESS, DUPLICATE, FAILED, SKIPPED)
 * 4. Tolerates single-response failures without crashing whole sync
 * 5. Updates persistent sync cursor in SETTINGS
 */
export async function syncGoogleFormResponses(
  accessToken: string,
  spreadsheetId: string,
  formId?: string,
  qrFolderId?: string,
  adminName: string = 'Admin',
  adminRole: AdminRole = 'ADMIN'
): Promise<{
  added: number;
  duplicates: number;
  skipped: number;
  failed: number;
  totalProcessed: number;
  summaryMessage: string;
}> {
  if (!canPerformAction(adminRole, 'SYNC_FORM')) {
    throw new Error('FORBIDDEN: Peran akun Anda tidak memiliki hak sinkronisasi form.');
  }

  if (!formId) throw new Error('FORM_ID belum ditentukan.');

  // Concurrency lock
  try {
    const lockRes = await fetch('/api/sync/lock', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ adminName }),
    });
    if (lockRes.status === 409) {
      const lockData = await lockRes.json();
      throw new Error(lockData.message || 'Sinkronisasi sedang dijalankan oleh admin lain.');
    }
  } catch (e: any) {
    if (e?.message?.includes('Sinkronisasi sedang')) throw e;
  }

  const syncStartTime = Date.now();
  const syncId = `SYNC-${syncStartTime}`;

  try {
    // 0. Ensure all required sheets exist
    await ensureAllRequiredSheets(accessToken, spreadsheetId);

    // 1. Read existing SYNC_HISTORY to get set of successfully synced responseIds and tombstones
    const existingHistory = await readSyncHistory(accessToken, spreadsheetId);
    const successfullySyncedResponseIds = new Set<string>(
      existingHistory
        .filter((h) => h.syncStatus === 'SUCCESS')
        .map((h) => h.responseId)
        .filter(Boolean)
    );

    // Build deleted / tombstone responseId set to prevent old/deleted responses from re-importing
    const deletedResponseIdSet = new Set<string>();
    existingHistory.forEach((h) => {
      if (h.errorCode === 'TOMBSTONE_DELETED' || (h.syncStatus === 'SKIPPED' && h.errorMessage?.includes('dihapus'))) {
        if (h.responseId) deletedResponseIdSet.add(h.responseId);
      }
    });

    // Also merge persistent backend sync state
    try {
      const bRes = await fetch('/api/sync/state');
      if (bRes.ok) {
        const bData = await bRes.json();
        if (bData.state?.syncedResponseIds) {
          bData.state.syncedResponseIds.forEach((id: string) => {
            if (id) successfullySyncedResponseIds.add(id);
          });
        }
        if (bData.state?.tombstones) {
          bData.state.tombstones.forEach((id: string) => {
            if (id) deletedResponseIdSet.add(id);
          });
        }
      }
    } catch (e) {}

    const settings = await readSettings(accessToken, spreadsheetId);
    if (settings.deletedResponseIds) {
      settings.deletedResponseIds
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .forEach((id) => deletedResponseIdSet.add(id));
    }

    const dataResetTime = settings.dataResetAt ? new Date(settings.dataResetAt).getTime() : 0;

    // 2. Read existing participants to get current highest sequence and phone duplicate set
    const existingParticipants = await readParticipants(accessToken, spreadsheetId);
    const existingPhones = new Set(
      existingParticipants.map((p) => p.whatsapp.replace(/\D/g, '')).filter(Boolean)
    );

    const prefix = settings.registrationPrefix || 'REG';
    const year = settings.eventYear || new Date().getFullYear().toString();
    const pricePerPhoto = settings.pricePerPhoto || 20000;

    let maxSeq = 0;
    for (const p of existingParticipants) {
      const match = p.id.match(new RegExp(`^(?:${prefix}|REG|PHOTO)[-_]?(?:${year})?[-_]?(\\d+)$`, 'i'));
      if (match) {
        const num = parseInt(match[1], 10);
        if (num > maxSeq) maxSeq = num;
      }
    }

    // 3. Fetch form questions to map questionId
    const formRes = await fetch(`https://forms.googleapis.com/v1/forms/${formId}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!formRes.ok) {
      const err = await formRes.text();
      throw new Error(`Gagal membaca Google Form (${formId}): ${err}`);
    }
    const formData = await formRes.json();
    const items: any[] = formData.items || [];
    const questionMap: Record<string, string> = {};
    for (const item of items) {
      if (item.questionItem && item.questionItem.question) {
        const qId = item.questionItem.question.questionId;
        const title = (item.title || '').toLowerCase().trim();
        questionMap[title] = qId;
      }
    }

    // 4. Fetch all responses from Google Forms API
    const responsesRes = await fetch(`https://forms.googleapis.com/v1/forms/${formId}/responses`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!responsesRes.ok) {
      const err = await responsesRes.text();
      throw new Error(`Gagal membaca respon Google Forms: ${err}`);
    }
    const responsesData = await responsesRes.json();
    const responsesList: any[] = responsesData.responses || [];

    if (responsesList.length === 0) {
      return {
        added: 0,
        duplicates: 0,
        skipped: 0,
        failed: 0,
        totalProcessed: 0,
        summaryMessage: 'Tidak ada respon yang ditemukan di Google Form.',
      };
    }

    const ctx: FormResponseContext = {
      accessToken,
      spreadsheetId,
      formId,
      questionMap,
      dataResetTime,
      syncGeneration: settings.syncGeneration || 1,
      settings,
      prefix,
      year,
      pricePerPhoto,
      qrFolderId,
      adminName,
      adminRole,
      syncId,
      successfullySyncedResponseIds,
      deletedResponseIdSet,
      existingPhones,
      counter: { maxSeq },
    };

    let addedCount = 0;
    let dupCount = 0;
    let skippedCount = 0;
    let failedCount = 0;

    const newDatabaseRows: string[][] = [];
    const syncHistoryRows: string[][] = [];
    const newParticipantsForCache: Participant[] = [];
    const newlySyncedResponseIds: string[] = [];

    // Centralized processing of all Google Form responses through processFormResponse
    for (const resp of responsesList) {
      const res = await processFormResponse(resp, ctx);
      syncHistoryRows.push(res.syncHistoryRow);

      if (res.status === 'SUCCESS') {
        addedCount++;
        if (res.databaseRow) newDatabaseRows.push(res.databaseRow);
        if (res.participant) newParticipantsForCache.push(res.participant);
        if (res.responseId) newlySyncedResponseIds.push(res.responseId);
      } else if (res.status === 'SKIPPED') {
        skippedCount++;
        if (res.action === 'PHONE_DUPLICATE') dupCount++;
      } else if (res.status === 'RESET_IGNORED' || res.status === 'DELETED') {
        skippedCount++;
      } else if (res.status === 'FAILED') {
        failedCount++;
      }
    }

    // 5. Batch write new records to DATABASE AT ROW 2 (NEWEST ON TOP)
    if (newDatabaseRows.length > 0) {
      // Sort the new rows descending by timestamp (newest first)
      const rowsToInsert = [...newDatabaseRows].reverse();

      const dbSheetId = await getSheetIdByName(accessToken, spreadsheetId, 'DATABASE');
      if (dbSheetId !== null) {
        // Insert empty rows right below header (startIndex: 1 corresponds to row 2)
        await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            requests: [
              {
                insertDimension: {
                  range: {
                    sheetId: dbSheetId,
                    dimension: 'ROWS',
                    startIndex: 1,
                    endIndex: 1 + rowsToInsert.length,
                  },
                  inheritFromBefore: false,
                },
              },
            ],
          }),
        });

        // Write values into the newly inserted top rows (A2:Q{1 + count})
        await fetch(
          `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/DATABASE!A2:Q${1 + rowsToInsert.length}?valueInputOption=USER_ENTERED`,
          {
            method: 'PUT',
            headers: {
              Authorization: `Bearer ${accessToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ values: rowsToInsert }),
          }
        );

        // Extra guarantee: ensure entire DATABASE sheet is sorted descending by Timestamp (col B, index 1)
        try {
          await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${accessToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              requests: [
                {
                  sortRange: {
                    range: {
                      sheetId: dbSheetId,
                      startRowIndex: 1, // preserve header
                    },
                    sortSpecs: [
                      {
                        dimensionIndex: 1, // Column B: Timestamp
                        sortOrder: 'DESCENDING',
                      },
                    ],
                  },
                },
              ],
            }),
          });
        } catch (sortErr) {
          console.warn('Notice applying sortRange to DATABASE:', sortErr);
        }
      } else {
        // Fallback: append if sheetId not resolved
        await fetch(
          `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/DATABASE!A:Q:append?valueInputOption=USER_ENTERED`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${accessToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ values: newDatabaseRows }),
          }
        );
      }
    }

    // 6. Write all SYNC_HISTORY entries (Columns A through M)
    if (syncHistoryRows.length > 0) {
      await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/SYNC_HISTORY!A:M:append?valueInputOption=USER_ENTERED`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ values: syncHistoryRows }),
        }
      );
    }

    // 7. Update LAST_SYNC in SETTINGS sheet & server
    const nowIso = new Date().toISOString();
    const lastSummary = `${addedCount} data baru, ${skippedCount} sudah pernah sync, ${dupCount} duplikat, ${failedCount} gagal`;

    const syncCursorSettings = [
      ['LAST_SYNC_TIME', nowIso],
      ['LAST_SYNC_RESPONSE_ID', responsesList[responsesList.length - 1]?.responseId || ''],
      ['LAST_SYNC_RESULT', lastSummary],
    ];

    await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/SETTINGS!A24:B26?valueInputOption=USER_ENTERED`,
      {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ values: syncCursorSettings }),
      }
    );

    // Update public ticket cache
    if (newParticipantsForCache.length > 0) {
      fetch('/api/public/cache-tickets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tickets: newParticipantsForCache }),
      }).catch(() => {});
    }

    // Persist newly synced response IDs to server state
    if (newlySyncedResponseIds.length > 0) {
      try {
        fetch('/api/sync/record-synced', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ responseIds: newlySyncedResponseIds }),
        }).catch(() => {});
      } catch (e) {}
    }

    return {
      added: addedCount,
      duplicates: dupCount,
      skipped: skippedCount,
      failed: failedCount,
      totalProcessed: responsesList.length,
      summaryMessage: lastSummary,
    };
  } finally {
    // Release concurrency lock
    fetch('/api/sync/unlock', { method: 'POST' }).catch(() => {});
  }
}

/**
 * RETRY FAILED SYNC:
 * Scans SYNC_HISTORY for FAILED records and attempts re-processing them
 */
export async function retryFailedSync(
  accessToken: string,
  spreadsheetId: string,
  formId: string,
  adminName: string,
  adminRole: AdminRole
): Promise<{ retried: number; succeeded: number; failed: number }> {
  if (!canPerformAction(adminRole, 'RETRY_SYNC')) {
    throw new Error('FORBIDDEN: Peran akun Anda tidak diizinkan menjalankan retry sync.');
  }

  const history = await readSyncHistory(accessToken, spreadsheetId);
  const failedItems = history.filter((h) => h.syncStatus === 'FAILED' && h.responseId);

  if (failedItems.length === 0) {
    return { retried: 0, succeeded: 0, failed: 0 };
  }

  // Run a targeted sync
  const result = await syncGoogleFormResponses(
    accessToken,
    spreadsheetId,
    formId,
    undefined,
    adminName,
    adminRole
  );

  return {
    retried: failedItems.length,
    succeeded: result.added,
    failed: result.failed,
  };
}

/**
 * DELETE SINGLE PARTICIPANT (SUPER_ADMIN and ADMIN only)
 * 1. Verifies admin role permissions
 * 2. Removes the exact row from Google Sheets DATABASE tab via deleteDimension
 * 3. Records TOMBSTONE entry in SYNC_HISTORY to permanently prevent re-importing this form response
 * 4. Adds responseId to DELETED_RESPONSE_IDS in SETTINGS
 * 5. Logs REGISTRATION_DELETED in LOG sheet
 * 6. Clears from server-side public ticket cache
 */
export async function deleteParticipant(
  accessToken: string,
  spreadsheetId: string,
  participant: Participant,
  adminName: string,
  adminRole: AdminRole
): Promise<{ success: boolean; message: string }> {
  if (!canPerformAction(adminRole, 'DELETE_PARTICIPANT')) {
    throw new Error('FORBIDDEN: Peran akun Anda tidak memiliki hak akses menghapus data peserta.');
  }

  const nowIso = new Date().toISOString();

  // 1. Locate the exact row in Google Sheets DATABASE sheet by searching ID in column A
  let targetRowIndex = -1; // 0-based index for deleteDimension
  try {
    const colARes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/DATABASE!A:A`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    if (colARes.ok) {
      const colAData = await colARes.json();
      const rows: string[][] = colAData.values || [];
      for (let i = 1; i < rows.length; i++) {
        if ((rows[i][0] || '').trim().toUpperCase() === participant.id.trim().toUpperCase()) {
          targetRowIndex = i; // 0-based: index 1 is Row 2
          break;
        }
      }
    }
  } catch (e) {
    console.warn('Error finding participant row:', e);
  }

  // 2. Execute deleteDimension on Google Sheets if row was found
  const dbSheetId = await getSheetIdByName(accessToken, spreadsheetId, 'DATABASE');
  if (dbSheetId !== null && targetRowIndex !== -1) {
    const deleteRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          requests: [
            {
              deleteDimension: {
                range: {
                  sheetId: dbSheetId,
                  dimension: 'ROWS',
                  startIndex: targetRowIndex,
                  endIndex: targetRowIndex + 1,
                },
              },
            },
          ],
        }),
      }
    );

    if (!deleteRes.ok) {
      const err = await deleteRes.text();
      console.warn('Google Sheets deleteDimension warning:', err);
    }
  }

  // 3. Find matching responseId from SYNC_HISTORY for tombstone
  let matchedResponseId = '';
  const settings = await readSettings(accessToken, spreadsheetId);
  try {
    const history = await readSyncHistory(accessToken, spreadsheetId);
    const matched = history.find(
      (h) => (h.registrationId || '').toUpperCase() === participant.id.toUpperCase() && h.responseId
    );
    if (matched) {
      matchedResponseId = matched.responseId;
    }
  } catch (e) {}

  // 4. Record TOMBSTONE in SYNC_HISTORY (13 columns) so auto-sync never brings this response back
  const tombstoneRow = [
    `DEL-${Date.now()}`,
    nowIso,
    settings.formId || '-',
    matchedResponseId || participant.id,
    participant.timestamp || nowIso,
    participant.id,
    'DELETED',
    'TOMBSTONE_DELETED',
    `Peserta ${participant.id} (${participant.fullName}) dihapus permanen oleh ${adminName}. Respon ini di-tombstone agar tidak pernah muncul lagi.`,
    adminName,
    '0ms',
    (settings.syncGeneration || 1).toString(),
    'DELETE_PARTICIPANT',
  ];

  try {
    await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/SYNC_HISTORY!A:M:append?valueInputOption=USER_ENTERED`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ values: [tombstoneRow] }),
      }
    );
  } catch (e) {
    console.warn('Notice appending tombstone to SYNC_HISTORY:', e);
  }

  // 5. Update DELETED_RESPONSE_IDS in SETTINGS
  if (matchedResponseId) {
    try {
      const existingList = (settings.deletedResponseIds || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      if (!existingList.includes(matchedResponseId)) {
        existingList.push(matchedResponseId);
      }
      const updatedStr = existingList.join(',');
      await saveSettings(
        accessToken,
        spreadsheetId,
        { deletedResponseIds: updatedStr },
        'SUPER_ADMIN' // Use elevated privilege for system safety tombstone
      );
    } catch (e) {
      console.warn('Notice saving tombstone to SETTINGS:', e);
    }
  }

  // 6. Write LOG entry
  await writeLog(accessToken, spreadsheetId, {
    timestamp: nowIso,
    actionId: `ACT-${Date.now()}`,
    admin: adminName,
    role: adminRole,
    action: 'REGISTRATION_DELETED',
    registrationId: participant.id,
    previousStatus: participant.paymentStatus,
    newStatus: 'DELETED',
    description: `Peserta ${participant.id} (${participant.fullName}) resmi dihapus dari database oleh ${adminName} (${adminRole}).`,
  });

  // 7. Remove from public ticket cache & notify tombstone
  try {
    await fetch(`/api/public/ticket/${participant.id}`, { method: 'DELETE' });
  } catch (e) {}

  if (matchedResponseId) {
    try {
      fetch('/api/sync/record-tombstone', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ responseId: matchedResponseId }),
      }).catch(() => {});
    } catch (e) {}
  }

  return {
    success: true,
    message: `Data peserta ${participant.id} (${participant.fullName}) berhasil dihapus dan tidak akan pernah di-import ulang.`,
  };
}

/**
 * RESET OPERATIONAL DATA (Requirement 6, 7, 8)
 * SUPER_ADMIN only.
 * 1. Empties all participant data rows in DATABASE tab (clears A2:Q5000), keeping Row 1 Header
 * 2. Does NOT delete FORM RESPONSES, ADMIN, SETTINGS, or raw Google Form responses
 * 3. Increments SYNC_GENERATION (e.g. 1 -> 2)
 * 4. Records DATA_RESET_AT timestamp in SETTINGS and persistent backend
 * 5. All Google Form responses created prior to or at DATA_RESET_AT receive SYNC_STATUS = 'RESET_IGNORED'
 * 6. Records entry in SYNC_HISTORY and LOG
 * 7. Wipes public tickets cache and resets server sync state
 */
export async function resetOperationalData(
  accessToken: string,
  spreadsheetId: string,
  adminName: string,
  adminRole: AdminRole
): Promise<{ success: boolean; newGeneration: number; message: string }> {
  if (!canPerformAction(adminRole, 'RESET_DATABASE')) {
    throw new Error('FORBIDDEN: Hanya SUPER_ADMIN yang memiliki wewenang me-reset data operasional.');
  }

  const nowIso = new Date().toISOString();
  const resetId = `RESET-${Date.now()}`;
  const settings = await readSettings(accessToken, spreadsheetId);
  const currentGen = settings.syncGeneration || 1;
  const newGeneration = currentGen + 1;

  // 1. Clear DATABASE sheet data rows (A2:Q5000), leaving row 1 headers intact
  const clearRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/DATABASE!A2:Q5000:clear`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({}),
    }
  );

  if (!clearRes.ok) {
    const err = await clearRes.text();
    throw new Error(`Gagal mengosongkan data DATABASE di Google Sheets: ${err}`);
  }

  // 2. Save DATA_RESET_AT and SYNC_GENERATION in SETTINGS to ensure old responses are forever RESET_IGNORED
  await saveSettings(
    accessToken,
    spreadsheetId,
    {
      dataResetAt: nowIso,
      dataResetId: resetId,
      syncGeneration: newGeneration,
      lastConfigUpdated: nowIso,
      lastConfigUpdatedBy: `${adminName} (${adminRole})`,
    },
    'SUPER_ADMIN'
  );

  // 3. Record reset entry in SYNC_HISTORY (13 columns)
  const syncResetRow = [
    resetId,
    nowIso,
    settings.formId || '-',
    '-',
    nowIso,
    '-',
    'RESET_IGNORED',
    'RESET_POINT_ESTABLISHED',
    `Data operasional di-reset ke Generasi ${newGeneration} oleh Super Admin ${adminName}. Respon sebelum batas waktu ini di-blacklist.`,
    adminName,
    '0ms',
    newGeneration.toString(),
    'RESET_OPERATIONAL_DATA',
  ];

  try {
    await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/SYNC_HISTORY!A:M:append?valueInputOption=USER_ENTERED`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ values: [syncResetRow] }),
      }
    );
  } catch (e) {
    console.warn('Notice writing reset to SYNC_HISTORY:', e);
  }

  // 4. Record in LOG
  await writeLog(accessToken, spreadsheetId, {
    timestamp: nowIso,
    actionId: `ACT-${Date.now()}`,
    admin: adminName,
    role: adminRole,
    action: 'DATABASE_RESET',
    registrationId: 'ALL',
    previousStatus: `Gen ${currentGen}`,
    newStatus: `Gen ${newGeneration}`,
    description: `RESET OPERASIONAL DATA: Sheet DATABASE dikosongkan, Generasi ${newGeneration} aktif oleh ${adminName}. Respon Google Form lama tidak akan pernah masuk lagi.`,
  });

  // 5. Clear public tickets cache and sync state in server
  try {
    await fetch('/api/public/clear-cache', { method: 'POST' });
    await fetch('/api/sync/reset-state', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ resetAt: nowIso }),
    });
  } catch (e) {}

  return {
    success: true,
    newGeneration,
    message: `Database berhasil di-reset ke Generasi ${newGeneration}. Sheet DATABASE telah dikosongkan (header tetap utuh), dan respon Google Form sebelum ${new Date(nowIso).toLocaleTimeString('id-ID')} tidak akan pernah di-import kembali.`,
  };
}

export const resetAllData = resetOperationalData;
