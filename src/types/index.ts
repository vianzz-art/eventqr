export type PaymentStatus = 'BELUM BAYAR' | 'MENUNGGU VERIFIKASI' | 'LUNAS' | 'DITOLAK';
export type QrStatus = 'AKTIF' | 'BELUM AKTIF' | 'DIGUNAKAN' | 'DIBATALKAN' | 'EXPIRED';
export type AdminRole = 'SUPER_ADMIN' | 'ADMIN' | 'CHECKIN' | 'FINANCE';
export type SyncStatus = 'SUCCESS' | 'SKIPPED' | 'FAILED' | 'DELETED' | 'RESET_IGNORED' | 'DUPLICATE';

export interface Participant {
  rowNumber: number; // Row in Google Sheets DATABASE tab (2-indexed)
  id: string; // A = ID (PHOTO-001)
  timestamp: string; // B = Timestamp
  fullName: string; // C = Nama Lengkap
  className: string; // D = Kelas
  whatsapp: string; // E = Nomor WhatsApp
  photoCount: number; // F = Jumlah Photo
  pricePerPhoto: number; // G = Harga Per Photo
  totalPayment: number; // H = Total Pembayaran (Jumlah Photo * Harga Per Photo)
  paymentProof: string; // I = Bukti Transfer
  paymentStatus: PaymentStatus; // J = Status Pembayaran
  qrToken: string; // K = QR Token
  qrStatus: QrStatus; // L = QR Status
  verificationTime: string; // M = Waktu Verifikasi
  usedTime: string; // N = Waktu Digunakan
  officer: string; // O = Petugas
  notes: string; // P = Catatan
  qrImage: string; // Q = QR Image
}

export interface PublicTicket {
  id: string;
  fullName: string;
  className: string;
  photoCount: number;
  totalPayment: number;
  paymentStatus: PaymentStatus;
  qrStatus: QrStatus;
  qrToken: string;
  usedTime?: string;
}

export interface LogEntry {
  timestamp: string;
  actionId: string;
  admin: string;
  role: string;
  action:
    | 'REGISTRATION_CREATED'
    | 'DUPLICATE_DETECTED'
    | 'QR_GENERATED'
    | 'QR_SCANNED'
    | 'PAYMENT_VERIFIED'
    | 'PAYMENT_REJECTED'
    | 'CHECKED_IN'
    | 'CHECKIN_UNDONE'
    | 'REGISTRATION_CANCELLED'
    | 'REGISTRATION_DELETED'
    | 'DATABASE_RESET'
    | 'ADMIN_CREATED'
    | 'ADMIN_UPDATED'
    | 'ADMIN_DEACTIVATED'
    | 'SETTINGS_UPDATED';
  registrationId: string;
  previousStatus: string;
  newStatus: string;
  description: string;
}

export interface SyncHistoryItem {
  syncId: string; // A = Sync ID
  syncTime: string; // B = Sync Time
  formId: string; // C = Form ID
  responseId: string; // D = Response ID
  responseCreateTime: string; // E = Response Create Time
  registrationId: string; // F = Registration ID
  syncStatus: SyncStatus; // G = Sync Status
  errorCode: string; // H = Error Code
  errorMessage: string; // I = Error Message
  processedBy: string; // J = Processed By
  processingDuration: string; // K = Processing Duration
  syncGeneration?: number; // L = Sync Generation
  action?: string; // M = Action
}

export interface AdminUser {
  adminId: string;
  name: string;
  email: string;
  role: AdminRole;
  active: boolean;
  createdAt?: string;
  createdBy?: string;
  lastLogin?: string;
}

export interface EventSettings {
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
  defaultPaymentStatus: PaymentStatus;
  defaultQrStatus: QrStatus;
  registrationPrefix: string;
  formUrl?: string; // alias for responderUri
  syncGeneration?: number; // Generasi sync (incremented on reset)
  dataResetAt?: string; // Timestamp of database reset
  dataResetId?: string; // Unique ID of database reset
  deletedResponseIds?: string; // Comma-separated or JSON list of deleted responseIds
}

export interface HealthCheckItem {
  id: string;
  name: string;
  status: 'OK' | 'WARNING' | 'ERROR' | 'CHECKING';
  message: string;
  latencyMs?: number;
}
