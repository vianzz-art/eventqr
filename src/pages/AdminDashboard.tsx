import React, { useState, useEffect } from 'react';
import { User } from 'firebase/auth';
import {
  FileSpreadsheet,
  Users,
  CheckCircle2,
  Clock,
  XCircle,
  TrendingUp,
  Download,
  RefreshCw,
  Search,
  Filter,
  ExternalLink,
  PlusCircle,
  FolderPlus,
  ShieldCheck,
  AlertTriangle,
  History,
  Settings,
  Sparkles,
  UserCheck,
  UserPlus,
  RotateCcw,
  Sliders,
  Send,
  Eye,
  Camera,
  Coins,
  QrCode,
  Lock,
  Check,
  AlertCircle,
  Trash2,
  Play,
  Pause,
  Zap,
} from 'lucide-react';
import {
  Participant,
  LogEntry,
  EventSettings,
  AdminRole,
  PaymentStatus,
  SyncHistoryItem,
  AdminUser,
  SyncStatus,
} from '../types';
import { createOfficialGoogleForm } from '../services/googleForms';
import {
  createOfficialSpreadsheet,
  retryFailedSync,
  syncGoogleFormResponses,
  readSyncHistory,
  readAdmins,
  addAdmin,
  updateAdminRole,
  toggleAdminActive,
  deleteParticipant,
  resetAllData,
  cleanDuplicateParticipants,
} from '../services/googleSheets';
import { setupDriveStructure } from '../services/googleDrive';

export type AdminTab =
  | 'DASHBOARD'
  | 'PESERTA'
  | 'SYNC'
  | 'SYNC_HISTORY'
  | 'LOG'
  | 'ADMINS'
  | 'SETTINGS'
  | 'WIZARD';

interface AdminDashboardProps {
  user: User | null;
  adminRole: AdminRole | null;
  adminName: string;
  accessToken: string | null;
  participants: Participant[];
  logs: LogEntry[];
  settings: EventSettings;
  onRefreshData: () => Promise<void>;
  onOpenParticipant: (p: Participant) => void;
  onShowQR: (p: Participant) => void;
  onCheckIn: (p: Participant) => Promise<any>;
  onUndoCheckIn: (p: Participant, reason: string) => Promise<any>;
  onSaveSettings: (newSettings: Partial<EventSettings>) => Promise<void>;
  onDeleteParticipant?: (p: Participant) => Promise<any>;
  onResetAllData?: () => Promise<any>;
  navigate: (route: string) => void;
  initialTab?: AdminTab;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  user,
  adminRole,
  adminName,
  accessToken,
  participants,
  logs,
  settings,
  onRefreshData,
  onOpenParticipant,
  onShowQR,
  onCheckIn,
  onUndoCheckIn,
  onSaveSettings,
  onDeleteParticipant,
  onResetAllData,
  navigate,
  initialTab = 'DASHBOARD',
}) => {
  const [activeTab, setActiveTab] = useState<AdminTab>(initialTab);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [isSyncing, setIsSyncing] = useState(false);
  const [isRetryingSync, setIsRetryingSync] = useState(false);
  const [syncSummary, setSyncSummary] = useState<string | null>(null);
  const [isCreatingForm, setIsCreatingForm] = useState(false);
  const [isCreatingSheet, setIsCreatingSheet] = useState(false);
  const [isSettingDrive, setIsSettingDrive] = useState(false);
  const [formCreationMsg, setFormCreationMsg] = useState('');
  const [sheetCreationMsg, setSheetCreationMsg] = useState('');
  const [driveCreationMsg, setDriveCreationMsg] = useState('');

  // Auto-Sync Polling State (Every 25s)
  const [autoSyncEnabled, setAutoSyncEnabled] = useState(true);
  const [autoSyncCountdown, setAutoSyncCountdown] = useState(25);
  const [isAutoSyncing, setIsAutoSyncing] = useState(false);

  // Single Participant Delete State
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteConfirmModal, setDeleteConfirmModal] = useState<Participant | null>(null);

  // Database Reset State
  const [isResetModalOpen, setIsResetModalOpen] = useState(false);
  const [resetConfirmWord, setResetConfirmWord] = useState('');
  const [isResetting, setIsResetting] = useState(false);

  // Editable settings inputs
  const [editEventName, setEditEventName] = useState(settings.eventName || '');
  const [editPrefix, setEditPrefix] = useState(settings.registrationPrefix || 'REG');
  const [editPricePerPhoto, setEditPricePerPhoto] = useState(settings.pricePerPhoto?.toString() || '20000');
  const [editFormId, setEditFormId] = useState(settings.formId || '');
  const [editSpreadsheetId, setEditSpreadsheetId] = useState(settings.spreadsheetId || '');
  const [saveSettingsLoading, setSaveSettingsLoading] = useState(false);

  // Sync History State
  const [syncHistory, setSyncHistory] = useState<SyncHistoryItem[]>([]);
  const [loadingSyncHistory, setLoadingSyncHistory] = useState(false);
  const [syncHistoryFilter, setSyncHistoryFilter] = useState<string>('ALL');
  const [syncGenFilter, setSyncGenFilter] = useState<'CURRENT' | 'ALL'>('CURRENT');

  // Multi-Admin State
  const [adminsList, setAdminsList] = useState<AdminUser[]>([]);
  const [loadingAdmins, setLoadingAdmins] = useState(false);
  const [newAdminName, setNewAdminName] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminRole, setNewAdminRole] = useState<AdminRole>('ADMIN');
  const [isAddingAdmin, setIsAddingAdmin] = useState(false);
  const [adminActionMsg, setAdminActionMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Sync with initialTab prop when route changes
  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  // Deduplicate state
  const [isCleaningDuplicates, setIsCleaningDuplicates] = useState(false);

  // Sync edit settings state when external settings change
  useEffect(() => {
    setEditEventName(settings.eventName || '');
    setEditPrefix(settings.registrationPrefix || 'REG');
    setEditPricePerPhoto(settings.pricePerPhoto?.toString() || '20000');
    setEditFormId(settings.formId || '');
    setEditSpreadsheetId(settings.spreadsheetId || '');
  }, [settings]);

  // Load sync history
  const loadSyncHistory = async () => {
    if (!accessToken || !settings.spreadsheetId) return;
    setLoadingSyncHistory(true);
    try {
      const list = await readSyncHistory(accessToken, settings.spreadsheetId);
      setSyncHistory(list);
    } catch (err) {
      console.warn('Load sync history error:', err);
    } finally {
      setLoadingSyncHistory(false);
    }
  };

  // Load admins list
  const loadAdmins = async () => {
    if (!accessToken || !settings.spreadsheetId) return;
    setLoadingAdmins(true);
    try {
      const list = await readAdmins(accessToken, settings.spreadsheetId);
      setAdminsList(list);
    } catch (err) {
      console.warn('Load admins error:', err);
    } finally {
      setLoadingAdmins(false);
    }
  };

  // Automatically load sync history and admins on load & whenever spreadsheet is connected
  useEffect(() => {
    if (accessToken && settings.spreadsheetId) {
      loadSyncHistory();
      loadAdmins();
    }
  }, [accessToken, settings.spreadsheetId]);

  // Handle Clean Duplicates
  const handleCleanDuplicates = async () => {
    if (!accessToken || !settings.spreadsheetId) return;
    if (adminRole !== 'SUPER_ADMIN' && adminRole !== 'ADMIN') {
      alert('FORBIDDEN: Hanya SUPER_ADMIN dan ADMIN yang diizinkan membersihkan data duplikat.');
      return;
    }
    const confirmed = window.confirm(
      'Apakah Anda yakin ingin memindai dan membersihkan data duplikat di DATABASE? Data pertama akan dipertahankan dan respon duplikat tambahannya akan dihapus secara permanen dari Google Sheets.'
    );
    if (!confirmed) return;

    setIsCleaningDuplicates(true);
    try {
      const res = await cleanDuplicateParticipants(
        accessToken,
        settings.spreadsheetId,
        adminName,
        adminRole
      );
      alert(res.message);
      await onRefreshData();
      await loadSyncHistory();
    } catch (err: any) {
      alert(`Gagal membersihkan duplikat: ${err?.message}`);
    } finally {
      setIsCleaningDuplicates(false);
    }
  };

  // Background Auto-Sync Runner (Requirement F)
  const runAutoSync = async () => {
    if (isAutoSyncing || isSyncing || !accessToken || !settings.spreadsheetId || !settings.formId) {
      return;
    }
    setIsAutoSyncing(true);
    try {
      const res = await syncGoogleFormResponses(
        accessToken,
        settings.spreadsheetId,
        settings.formId,
        settings.qrFolderId,
        `${adminName} (AutoSync)`,
        adminRole!
      );
      if (res.added > 0) {
        setSyncSummary(`🎉 AUTO-SYNC: ${res.added} Data Pendaftaran Baru Masuk Otomatis ke Baris 2 Database!`);
        await onRefreshData();
        await loadSyncHistory();
      }
    } catch (e: any) {
      console.warn('Auto-sync notice:', e?.message || e);
    } finally {
      setIsAutoSyncing(false);
    }
  };

  // Auto-Sync countdown interval effect
  useEffect(() => {
    if (!autoSyncEnabled || !accessToken || !settings.spreadsheetId || !settings.formId) {
      return;
    }

    const timer = setInterval(() => {
      setAutoSyncCountdown((prev) => {
        if (prev <= 1) {
          runAutoSync();
          return 25;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [autoSyncEnabled, accessToken, settings.spreadsheetId, settings.formId, isAutoSyncing, isSyncing]);

  // Delete Single Participant (Requirement K & M)
  const handleDeleteParticipant = async (p: Participant) => {
    if (!accessToken || !settings.spreadsheetId) return;
    if (adminRole !== 'SUPER_ADMIN' && adminRole !== 'ADMIN') {
      alert('FORBIDDEN: Hanya SUPER_ADMIN dan ADMIN yang diizinkan menghapus peserta.');
      return;
    }
    setDeletingId(p.id);
    try {
      if (onDeleteParticipant) {
        await onDeleteParticipant(p);
      } else {
        const res = await deleteParticipant(
          accessToken,
          settings.spreadsheetId,
          p,
          adminName,
          adminRole
        );
        alert(res.message);
      }
      setDeleteConfirmModal(null);
      await onRefreshData();
      await loadSyncHistory();
    } catch (err: any) {
      alert(`Gagal menghapus peserta: ${err?.message}`);
    } finally {
      setDeletingId(null);
    }
  };

  // Reset Entire Database (Requirement L & M)
  const handleResetDatabase = async () => {
    if (!isSuperAdmin) {
      alert('FORBIDDEN: Hanya SUPER_ADMIN yang diizinkan me-reset database.');
      return;
    }
    if (resetConfirmWord.trim().toUpperCase() !== 'RESET-EVENTQR') {
      alert('Teks konfirmasi salah. Harap ketik "RESET-EVENTQR" dengan persis.');
      return;
    }
    setIsResetting(true);
    try {
      if (onResetAllData) {
        await onResetAllData();
      } else {
        const res = await resetAllData(
          accessToken!,
          settings.spreadsheetId,
          adminName,
          adminRole!
        );
        alert(res.message);
      }
      setIsResetModalOpen(false);
      setResetConfirmWord('');
      await onRefreshData();
      await loadSyncHistory();
    } catch (err: any) {
      alert(`Gagal me-reset database: ${err?.message}`);
    } finally {
      setIsResetting(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'SYNC_HISTORY' || activeTab === 'SYNC') {
      loadSyncHistory();
    }
    if (activeTab === 'ADMINS') {
      loadAdmins();
    }
  }, [activeTab, accessToken, settings.spreadsheetId]);

  // Add new admin handler
  const handleAddNewAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken || !settings.spreadsheetId || !newAdminEmail.trim() || !newAdminName.trim()) return;
    setIsAddingAdmin(true);
    setAdminActionMsg(null);
    try {
      await addAdmin(
        accessToken,
        settings.spreadsheetId,
        {
          name: newAdminName.trim(),
          email: newAdminEmail.trim(),
          role: newAdminRole,
        },
        adminName,
        adminRole!
      );

      // Sync backend roster
      fetch('/api/admin/sync-roster', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ spreadsheetId: settings.spreadsheetId }),
      }).catch(() => {});

      setAdminActionMsg({ type: 'success', text: `Admin ${newAdminName} (${newAdminEmail}) berhasil ditambahkan!` });
      setNewAdminName('');
      setNewAdminEmail('');
      setNewAdminRole('ADMIN');
      await loadAdmins();
      await onRefreshData();
    } catch (err: any) {
      setAdminActionMsg({ type: 'error', text: err?.message || 'Gagal menambahkan admin.' });
    } finally {
      setIsAddingAdmin(false);
    }
  };

  // Toggle admin active handler (Requirement 5)
  const handleToggleAdminStatus = async (admin: AdminUser) => {
    if (!accessToken || !settings.spreadsheetId) return;
    try {
      await toggleAdminActive(
        accessToken,
        settings.spreadsheetId,
        admin.email,
        !admin.active,
        adminName,
        adminRole!
      );

      // Notify backend to update memory roster & invalidate cached role immediately
      await fetch('/api/admin/toggle-active', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          spreadsheetId: settings.spreadsheetId,
          targetEmail: admin.email,
          active: !admin.active,
        }),
      }).catch(() => {});

      await loadAdmins();
      await onRefreshData();
    } catch (err: any) {
      alert(`Gagal mengubah status: ${err?.message}`);
    }
  };

  // Update admin role handler
  const handleUpdateAdminRole = async (targetEmail: string, newRole: AdminRole) => {
    if (!accessToken || !settings.spreadsheetId) return;
    try {
      await updateAdminRole(
        accessToken,
        settings.spreadsheetId,
        targetEmail,
        newRole,
        adminName,
        adminRole!
      );

      // Notify backend to re-sync roster
      fetch('/api/admin/sync-roster', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ spreadsheetId: settings.spreadsheetId }),
      }).catch(() => {});

      await loadAdmins();
      await onRefreshData();
    } catch (err: any) {
      alert(`Gagal mengubah role: ${err?.message}`);
    }
  };

  const isConfigured = Boolean(settings.spreadsheetId && settings.formId);
  const isSuperAdmin = adminRole === 'SUPER_ADMIN';

  // Statistics Calculation
  const totalRegistrations = participants.length;
  const totalPhotos = participants.reduce((acc, p) => acc + (p.photoCount || 1), 0);
  const totalPendapatanLunas = participants
    .filter((p) => p.paymentStatus === 'LUNAS')
    .reduce((acc, p) => acc + (p.totalPayment || 0), 0);
  const totalLunas = participants.filter((p) => p.paymentStatus === 'LUNAS').length;
  const totalMenunggu = participants.filter((p) => p.paymentStatus === 'MENUNGGU VERIFIKASI').length;
  const totalDitolak = participants.filter((p) => p.paymentStatus === 'DITOLAK').length;
  const totalCheckedIn = participants.filter((p) => p.qrStatus === 'DIGUNAKAN' || p.usedTime).length;
  const checkInRate = totalRegistrations > 0 ? Math.round((totalCheckedIn / totalRegistrations) * 100) : 0;

  // Breakdown by Kelas
  const classStats: Record<string, number> = {};
  participants.forEach((p) => {
    const k = p.className || 'Lainnya';
    classStats[k] = (classStats[k] || 0) + (p.photoCount || 1);
  });

  // Filtered Participants List
  const filteredParticipants = participants.filter((p) => {
    const matchesFilter =
      statusFilter === 'ALL' ||
      p.qrStatus === statusFilter ||
      p.paymentStatus === statusFilter;
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      !q ||
      p.id.toLowerCase().includes(q) ||
      p.fullName.toLowerCase().includes(q) ||
      p.className.toLowerCase().includes(q) ||
      p.whatsapp.toLowerCase().includes(q) ||
      p.qrToken.toLowerCase().includes(q);
    return matchesFilter && matchesSearch;
  });

  // Export CSV
  const handleExportCsv = () => {
    if (participants.length === 0) return;
    const headers = [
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
    ];
    const rows = participants.map((p) => [
      `"${p.id}"`,
      `"${p.timestamp}"`,
      `"${p.fullName}"`,
      `"${p.className}"`,
      `"${p.whatsapp}"`,
      p.photoCount,
      p.pricePerPhoto,
      p.totalPayment,
      `"${p.paymentProof}"`,
      `"${p.paymentStatus}"`,
      `"${p.qrToken}"`,
      `"${p.qrStatus}"`,
      `"${p.verificationTime}"`,
      `"${p.usedTime}"`,
      `"${p.officer}"`,
      `"${p.notes}"`,
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `DATABASE_PHOTO_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Sync Responses handler
  const handleSyncResponses = async () => {
    if (!accessToken || !settings.spreadsheetId) return;
    setIsSyncing(true);
    setSyncSummary(null);
    try {
      const res = await syncGoogleFormResponses(
        accessToken,
        settings.spreadsheetId,
        settings.formId,
        settings.qrFolderId,
        adminName,
        adminRole!
      );
      setSyncSummary(res.summaryMessage);
      await onRefreshData();
    } catch (err: any) {
      alert(`Gagal sinkronisasi: ${err?.message || 'Error'}`);
    } finally {
      setIsSyncing(false);
    }
  };

  // Retry Failed Sync handler
  const handleRetryFailed = async () => {
    if (!accessToken || !settings.spreadsheetId || !settings.formId) return;
    setIsRetryingSync(true);
    try {
      const res = await retryFailedSync(
        accessToken,
        settings.spreadsheetId,
        settings.formId,
        adminName,
        adminRole!
      );
      alert(`Retry selesai: ${res.retried} dicoba ulang, ${res.succeeded} berhasil, ${res.failed} masih gagal.`);
      await onRefreshData();
    } catch (err: any) {
      alert(`Gagal retry sync: ${err?.message}`);
    } finally {
      setIsRetryingSync(false);
    }
  };

  // Setup Wizard step handlers
  const handleCreateForm = async () => {
    if (!accessToken || !isSuperAdmin) return;
    setIsCreatingForm(true);
    setFormCreationMsg('');
    try {
      const res = await createOfficialGoogleForm(accessToken, editEventName || settings.eventName);
      setFormCreationMsg(`Berhasil! Google Form dibuat (ID: ${res.formId})`);
      setEditFormId(res.formId);
      await onSaveSettings({ formId: res.formId, formUrl: res.responderUri, formTitle: res.title });
    } catch (e: any) {
      setFormCreationMsg(`Error: ${e?.message}`);
    } finally {
      setIsCreatingForm(false);
    }
  };

  const handleCreateSheet = async () => {
    if (!accessToken || !isSuperAdmin) return;
    setIsCreatingSheet(true);
    setSheetCreationMsg('');
    try {
      const res = await createOfficialSpreadsheet(
        accessToken,
        editEventName || settings.eventName,
        user?.email || '',
        user?.displayName || 'Admin'
      );
      setSheetCreationMsg(`Berhasil! Spreadsheet dibuat: ${res.spreadsheetId}`);
      setEditSpreadsheetId(res.spreadsheetId);
      await onSaveSettings({ spreadsheetId: res.spreadsheetId });
    } catch (e: any) {
      setSheetCreationMsg(`Error: ${e?.message}`);
    } finally {
      setIsCreatingSheet(false);
    }
  };

  const handleSetupDrive = async () => {
    if (!accessToken || !isSuperAdmin) return;
    setIsSettingDrive(true);
    setDriveCreationMsg('');
    try {
      const res = await setupDriveStructure(accessToken, editEventName || settings.eventName);
      setDriveCreationMsg(`Berhasil! Folder QR (${res.qrFolderId}) & Bukti Transfer (${res.paymentFolderId}) siap.`);
      await onSaveSettings({ qrFolderId: res.qrFolderId, paymentFolderId: res.paymentFolderId });
    } catch (e: any) {
      setDriveCreationMsg(`Error: ${e?.message}`);
    } finally {
      setIsSettingDrive(false);
    }
  };

  const handleSaveSettingsForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuperAdmin) {
      alert('FORBIDDEN: Hanya SUPER_ADMIN yang diizinkan mengubah konfigurasi.');
      return;
    }
    setSaveSettingsLoading(true);
    try {
      await onSaveSettings({
        eventName: editEventName,
        registrationPrefix: editPrefix,
        pricePerPhoto: parseInt(editPricePerPhoto, 10) || 10000,
        formId: editFormId,
        spreadsheetId: editSpreadsheetId,
      });
      alert('Pengaturan permanen berhasil disimpan ke Google Sheets & Backend Server!');
    } catch (err: any) {
      alert(`Gagal menyimpan pengaturan: ${err?.message}`);
    } finally {
      setSaveSettingsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto">
        {/* Top Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-slate-800 mb-8">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-[10px] uppercase font-bold tracking-widest px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                Admin Panel • {adminRole}
              </span>
              <span className="text-xs text-slate-400">Petugas: {adminName}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
              {settings.eventName || 'Sistem Pendaftaran Event'}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleSyncResponses}
              disabled={isSyncing}
              className="inline-flex items-center gap-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold px-4 py-2.5 rounded-xl text-xs transition-all active:scale-95 shadow cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              <span>{isSyncing ? 'Sinkronisasi...' : 'Tarik Respons Baru'}</span>
            </button>

            {settings.spreadsheetId && (
              <a
                href={`https://docs.google.com/spreadsheets/d/${settings.spreadsheetId}/edit`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 font-medium px-3.5 py-2.5 rounded-xl text-xs transition-colors cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
                <span>Buka Google Sheets</span>
                <ExternalLink className="w-3 h-3 text-slate-400" />
              </a>
            )}

            <button
              onClick={onRefreshData}
              title="Refresh cache lokal"
              className="p-2.5 bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800 rounded-xl transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* SYSTEM STATUS BANNER (Requirement B) */}
        <div className="mb-6 p-4 rounded-2xl bg-slate-900 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2">
              <span className={`w-2.5 h-2.5 rounded-full ${isConfigured ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`} />
              <strong className="text-white uppercase font-bold tracking-wider">
                {isConfigured ? 'SYSTEM READY' : 'SETUP REQUIRED'}
              </strong>
            </div>

            <div className="flex items-center gap-1.5 text-slate-300">
              <span className="text-slate-500">Google Form:</span>
              <span className={`font-semibold ${settings.formId ? 'text-emerald-400' : 'text-amber-400'}`}>
                {settings.formId ? 'CONNECTED' : 'NOT CONNECTED'}
              </span>
            </div>

            <div className="flex items-center gap-1.5 text-slate-300">
              <span className="text-slate-500">Google Sheets:</span>
              <span className={`font-semibold ${settings.spreadsheetId ? 'text-emerald-400' : 'text-amber-400'}`}>
                {settings.spreadsheetId ? 'CONNECTED' : 'NOT CONNECTED'}
              </span>
            </div>

            {settings.lastConfigUpdated && (
              <span className="text-[11px] text-slate-500">
                Last Config: {new Date(settings.lastConfigUpdated).toLocaleDateString('id-ID')}
              </span>
            )}
          </div>

          {isSuperAdmin && (
            <button
              onClick={() => setActiveTab('SETTINGS')}
              className="text-[11px] text-emerald-400 hover:underline font-semibold self-start sm:self-auto cursor-pointer"
            >
              Ubah Konfigurasi →
            </button>
          )}
        </div>

        {/* Sync Summary Alert */}
        {syncSummary && (
          <div className="mb-6 p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 text-xs flex items-center justify-between animate-in fade-in">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{syncSummary}</span>
            </div>
            <button onClick={() => setSyncSummary(null)} className="text-slate-400 hover:text-white">✕</button>
          </div>
        )}

        {/* Tab Navigation */}
        <div className="flex overflow-x-auto gap-2 border-b border-slate-800 pb-3 mb-8">
          {[
            { id: 'DASHBOARD', label: 'Ringkasan & Metrik', icon: TrendingUp },
            { id: 'PESERTA', label: `Data Peserta (${participants.length})`, icon: Users },
            { id: 'SYNC', label: 'Sinkronisasi Form', icon: RefreshCw },
            { id: 'SYNC_HISTORY', label: `Sync History (${syncHistory.length})`, icon: History },
            { id: 'LOG', label: `Log Aktivitas (${logs.length})`, icon: Clock },
            { id: 'ADMINS', label: `Kelola Admin (${adminsList.length})`, icon: UserCheck },
            { id: 'SETTINGS', label: 'Pengaturan Sistem', icon: Settings },
            ...(isSuperAdmin && !isConfigured ? [{ id: 'WIZARD', label: 'Setup Wizard', icon: Sparkles }] : []),
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => {
                  setActiveTab(tab.id as any);
                  if (tab.id === 'DASHBOARD') navigate('/admin');
                  else if (tab.id === 'PESERTA') navigate('/admin/peserta');
                  else if (tab.id === 'SYNC') navigate('/admin/sync');
                  else if (tab.id === 'SYNC_HISTORY') navigate('/admin/sync-history');
                  else if (tab.id === 'LOG') navigate('/admin/log');
                  else if (tab.id === 'ADMINS') navigate('/admin/admins');
                  else if (tab.id === 'SETTINGS') navigate('/admin/settings');
                }}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  activeTab === tab.id
                    ? 'bg-emerald-500 text-slate-950 font-bold shadow'
                    : 'bg-slate-900/60 text-slate-400 hover:text-white hover:bg-slate-800'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Tab 1: DASHBOARD METRICS */}
        {activeTab === 'DASHBOARD' && (
          <div className="space-y-8 animate-in fade-in">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 shadow-lg">
                <div className="flex items-center justify-between text-slate-400 mb-3">
                  <span className="text-xs font-semibold">Total Pendaftaran</span>
                  <div className="p-2 rounded-xl bg-purple-500/10 text-purple-400">
                    <Users className="w-4 h-4" />
                  </div>
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="text-3xl font-black text-white">{totalRegistrations}</span>
                  <span className="text-xs text-slate-400">peserta</span>
                </div>
                <p className="text-[11px] text-slate-500 mt-2">Tercatat di Google Sheets DATABASE</p>
              </div>

              <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 shadow-lg">
                <div className="flex items-center justify-between text-slate-400 mb-3">
                  <span className="text-xs font-semibold">Total Photo Dipesan</span>
                  <div className="p-2 rounded-xl bg-blue-500/10 text-blue-400">
                    <Camera className="w-4 h-4" />
                  </div>
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="text-3xl font-black text-blue-400">{totalPhotos}</span>
                  <span className="text-xs text-slate-400">lembar foto</span>
                </div>
                <p className="text-[11px] text-slate-500 mt-2">Akumulasi pesanan photo seluruh peserta</p>
              </div>

              <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 shadow-lg">
                <div className="flex items-center justify-between text-slate-400 mb-3">
                  <span className="text-xs font-semibold">Pendapatan Lunas</span>
                  <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-400">
                    <Coins className="w-4 h-4" />
                  </div>
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="text-2xl font-black text-emerald-400">
                    Rp {totalPendapatanLunas.toLocaleString('id-ID')}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 mt-2">{totalLunas} transaksi lunas terverifikasi</p>
              </div>

              <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 shadow-lg">
                <div className="flex items-center justify-between text-slate-400 mb-3">
                  <span className="text-xs font-semibold">Check-in / Penggunaan QR</span>
                  <div className="p-2 rounded-xl bg-amber-500/10 text-amber-400">
                    <CheckCircle2 className="w-4 h-4" />
                  </div>
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="text-3xl font-black text-white">{totalCheckedIn}</span>
                  <span className="text-xs text-slate-400">/ {totalRegistrations} ({checkInRate}%)</span>
                </div>
                <div className="w-full bg-slate-800 rounded-full h-1.5 mt-3 overflow-hidden">
                  <div
                    className="bg-emerald-500 h-1.5 rounded-full transition-all duration-500"
                    style={{ width: `${checkInRate}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Breakdown */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-xl">
                <h3 className="font-bold text-sm text-white mb-4 flex items-center gap-2">
                  <Coins className="w-4 h-4 text-emerald-400" />
                  <span>Status Pembayaran</span>
                </h3>
                <div className="space-y-3 text-xs">
                  <div className="flex justify-between items-center p-3 rounded-2xl bg-slate-950 border border-slate-800">
                    <span className="text-slate-300 flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                      Lunas
                    </span>
                    <span className="font-bold text-white">{totalLunas}</span>
                  </div>
                  <div className="flex justify-between items-center p-3 rounded-2xl bg-slate-950 border border-slate-800">
                    <span className="text-slate-300 flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                      Menunggu Verifikasi
                    </span>
                    <span className="font-bold text-amber-400">{totalMenunggu}</span>
                  </div>
                  <div className="flex justify-between items-center p-3 rounded-2xl bg-slate-950 border border-slate-800">
                    <span className="text-slate-300 flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-rose-400" />
                      Ditolak
                    </span>
                    <span className="font-bold text-rose-400">{totalDitolak}</span>
                  </div>
                </div>
              </div>

              <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-xl lg:col-span-2">
                <h3 className="font-bold text-sm text-white mb-4 flex items-center gap-2">
                  <Camera className="w-4 h-4 text-blue-400" />
                  <span>Distribusi Pesanan Photo Berdasarkan Kelas</span>
                </h3>
                {Object.keys(classStats).length === 0 ? (
                  <p className="text-xs text-slate-500 py-6 text-center">Belum ada data pemesanan.</p>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {Object.entries(classStats).map(([cls, count]) => (
                      <div key={cls} className="bg-slate-950 border border-slate-800 rounded-2xl p-3.5">
                        <span className="text-slate-400 text-xs block truncate font-medium">{cls}</span>
                        <div className="flex items-baseline gap-1 mt-1">
                          <span className="text-xl font-bold text-white">{count}</span>
                          <span className="text-[10px] text-slate-500">foto</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Tab 2: PESERTA TABLE */}
        {activeTab === 'PESERTA' && (
          <div className="space-y-4 animate-in fade-in">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-col md:flex-row gap-3 items-center justify-between shadow-lg">
              <div className="flex flex-wrap gap-1.5 w-full md:w-auto">
                {['ALL', 'LUNAS', 'MENUNGGU VERIFIKASI', 'DIGUNAKAN', 'AKTIF', 'DITOLAK'].map((status) => (
                  <button
                    key={status}
                    onClick={() => setStatusFilter(status)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                      statusFilter === status
                        ? 'bg-emerald-500 text-slate-950 font-bold'
                        : 'bg-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    {status}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2 w-full md:w-auto">
                <div className="relative flex-1 md:w-64">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari ID, Nama, Kelas, WhatsApp..."
                    className="w-full pl-9 pr-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <button
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer shrink-0"
                >
                  <Download className="w-4 h-4" />
                  <span>Export CSV</span>
                </button>

                {(adminRole === 'SUPER_ADMIN' || adminRole === 'ADMIN') && (
                  <button
                    onClick={handleCleanDuplicates}
                    disabled={isCleaningDuplicates}
                    title="Pindai dan bersihkan respon duplikat di database Google Sheets"
                    className="inline-flex items-center gap-1.5 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/30 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer shrink-0 disabled:opacity-50"
                  >
                    <Sparkles className={`w-3.5 h-3.5 text-amber-400 ${isCleaningDuplicates ? 'animate-spin' : ''}`} />
                    <span>{isCleaningDuplicates ? 'Memproses...' : 'Bersihkan Duplikat'}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Sorting Indicator & Quick Reset Banner (Requirement J, K, L) */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-1 text-xs">
              <div className="flex items-center gap-2">
                <span className="flex h-2 w-2 relative">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
                </span>
                <span className="text-slate-400">Urutan Data:</span>
                <span className="text-emerald-400 font-bold bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-md">
                  Data Terbaru Selalu di Atas (Baris 2 Google Sheets)
                </span>
              </div>

              {isSuperAdmin && (
                <button
                  onClick={() => setIsResetModalOpen(true)}
                  className="inline-flex items-center gap-1.5 text-rose-400 hover:text-rose-300 font-bold text-xs bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/20 px-3 py-1.5 rounded-xl transition-colors cursor-pointer self-start sm:self-auto"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Reset Seluruh Data</span>
                </button>
              )}
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950/80 text-slate-400 border-b border-slate-800 text-[11px] uppercase tracking-wider">
                    <tr>
                      <th className="py-3 px-4">ID (A)</th>
                      <th className="py-3 px-4">Waktu (B)</th>
                      <th className="py-3 px-4">Nama Lengkap (C)</th>
                      <th className="py-3 px-4">Kelas (D)</th>
                      <th className="py-3 px-4">WhatsApp (E)</th>
                      <th className="py-3 px-4">Photo (F)</th>
                      <th className="py-3 px-4">Total (H)</th>
                      <th className="py-3 px-4">Status Bayar (J)</th>
                      <th className="py-3 px-4">QR Status (L)</th>
                      <th className="py-3 px-4">Digunakan (N)</th>
                      <th className="py-3 px-4 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80">
                    {filteredParticipants.length === 0 ? (
                      <tr>
                        <td colSpan={11} className="py-12 text-center text-slate-500 text-xs">
                          Tidak ada data pendaftaran ditemukan.
                        </td>
                      </tr>
                    ) : (
                      filteredParticipants.map((p, idx) => (
                        <tr key={p.id} className="hover:bg-slate-800/30 transition-colors">
                          <td className="py-3 px-4 font-mono font-bold text-white flex items-center gap-1.5">
                            <span>{p.id}</span>
                            {idx === 0 && (
                              <span className="bg-emerald-500/20 text-emerald-400 text-[9px] font-bold px-1.5 py-0.5 rounded border border-emerald-500/30">
                                TERBARU
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-slate-400 text-[11px]">
                            {p.timestamp ? new Date(p.timestamp).toLocaleDateString('id-ID') : '-'}
                          </td>
                          <td className="py-3 px-4 font-semibold text-white">{p.fullName}</td>
                          <td className="py-3 px-4 text-slate-300">{p.className}</td>
                          <td className="py-3 px-4 font-mono text-slate-400">{p.whatsapp}</td>
                          <td className="py-3 px-4 font-bold text-emerald-400">{p.photoCount} Lembar</td>
                          <td className="py-3 px-4 font-bold text-white">
                            Rp {p.totalPayment.toLocaleString('id-ID')}
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${
                                p.paymentStatus === 'LUNAS'
                                  ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                                  : p.paymentStatus === 'MENUNGGU VERIFIKASI'
                                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                                  : 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                              }`}
                            >
                              {p.paymentStatus}
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${
                                p.qrStatus === 'DIGUNAKAN'
                                  ? 'bg-emerald-500/20 text-emerald-400'
                                  : p.qrStatus === 'AKTIF'
                                  ? 'bg-teal-500/20 text-teal-300'
                                  : 'bg-slate-700 text-slate-300'
                              }`}
                            >
                              {p.qrStatus}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-[11px] text-slate-400">
                            {p.usedTime ? new Date(p.usedTime).toLocaleTimeString('id-ID') : '-'}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                onClick={() => onShowQR(p)}
                                title="Lihat QR Code"
                                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                              >
                                <QrCode className="w-3.5 h-3.5 text-emerald-400" />
                              </button>
                              <button
                                onClick={() => onOpenParticipant(p)}
                                title="Buka Detail Modal"
                                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                              {(isSuperAdmin || adminRole === 'ADMIN') && (
                                <button
                                  onClick={() => setDeleteConfirmModal(p)}
                                  disabled={deletingId === p.id}
                                  title="Hapus Peserta & Google Sheets"
                                  className="p-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/20 cursor-pointer transition-colors disabled:opacity-50"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* Tab 3: SINKRONISASI GOOGLE FORMS (Requirement A, F, G, J) */}
        {activeTab === 'SYNC' && (
          <div className="max-w-2xl mx-auto bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-xl animate-in fade-in space-y-6">
            <div className="text-center">
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto mb-3">
                <RefreshCw className="w-6 h-6" />
              </div>
              <h2 className="text-xl font-bold text-white">Otomasi & Sinkronisasi Google Forms</h2>
              <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
                Setiap respon diproses otomatis ke Sheet DATABASE dengan unique key <code className="text-emerald-400 font-mono">responseId</code>. Data terbaru otomatis disisipkan di baris 2 (paling atas).
              </p>
            </div>

            {/* Auto-Sync Engine Card (Requirement F) */}
            <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-slate-800/80">
                <div className="flex items-center gap-2">
                  <Zap className={`w-4 h-4 ${autoSyncEnabled ? 'text-amber-400 animate-bounce' : 'text-slate-500'}`} />
                  <div>
                    <h3 className="font-bold text-white text-xs">Background Auto-Sync Polling</h3>
                    <p className="text-[11px] text-slate-400">
                      Memeriksa respon baru setiap 25 detik tanpa perlu reload halaman.
                    </p>
                  </div>
                </div>

                <button
                  onClick={() => setAutoSyncEnabled(!autoSyncEnabled)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                    autoSyncEnabled
                      ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                      : 'bg-slate-800 text-slate-400 border-slate-700'
                  }`}
                >
                  {autoSyncEnabled ? `AKTIF (${autoSyncCountdown}s)` : 'JEDA'}
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between text-[11px] text-slate-400 pt-1">
                <span>Status Polling:</span>
                <span className="font-mono text-emerald-400">
                  {isAutoSyncing ? 'Sedang mengecek respon baru...' : autoSyncEnabled ? `Next check in ${autoSyncCountdown} detik` : 'Dijeda manual'}
                </span>
              </div>
            </div>

            {/* Last Sync Card */}
            <div className="bg-slate-950 p-4 rounded-2xl border border-slate-800 text-xs space-y-2">
              <div className="flex justify-between items-center pb-2 border-b border-slate-800/80">
                <span className="text-slate-400">Last Sync:</span>
                <span className="font-semibold text-white">
                  {settings.lastConfigUpdated ? new Date(settings.lastConfigUpdated).toLocaleString('id-ID') : 'Belum pernah'}
                </span>
              </div>
              <div className="flex justify-between items-center pb-2 border-b border-slate-800/80">
                <span className="text-slate-400">Target Google Spreadsheet:</span>
                <span className="font-mono text-emerald-400">{settings.spreadsheetId || 'Belum diatur'}</span>
              </div>
              <div className="flex justify-between items-center pb-2 border-b border-slate-800/80">
                <span className="text-slate-400">Google Form ID:</span>
                <span className="font-mono text-white">{settings.formId || 'Belum diatur'}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-400">Harga Per Photo:</span>
                <span className="font-bold text-emerald-400">
                  Rp {(settings.pricePerPhoto || 20000).toLocaleString('id-ID')}
                </span>
              </div>
            </div>

            <div className="space-y-3">
              <button
                onClick={handleSyncResponses}
                disabled={isSyncing}
                className="w-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black py-3.5 px-4 rounded-xl text-sm transition-all active:scale-95 shadow-lg shadow-emerald-500/20 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
                <span>{isSyncing ? 'Sedang Menarik Respons...' : 'TARIK RESPONS BARU (MANUAL)'}</span>
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => navigate('/admin/sync-history')}
                  className="bg-slate-800 hover:bg-slate-700 text-slate-200 py-3 px-4 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 border border-slate-700 transition-colors cursor-pointer"
                >
                  <History className="w-3.5 h-3.5 text-emerald-400" />
                  <span>LIHAT HISTORY</span>
                </button>

                <button
                  onClick={handleRetryFailed}
                  disabled={isRetryingSync}
                  className="bg-amber-600/20 hover:bg-amber-600/30 text-amber-300 py-3 px-4 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 border border-amber-500/30 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <RotateCcw className={`w-3.5 h-3.5 ${isRetryingSync ? 'animate-spin' : ''}`} />
                  <span>{isRetryingSync ? 'Retrying...' : 'SINKRON ULANG DATA GAGAL'}</span>
                </button>
              </div>

              {(adminRole === 'SUPER_ADMIN' || adminRole === 'ADMIN') && (
                <button
                  onClick={handleCleanDuplicates}
                  disabled={isCleaningDuplicates}
                  className="w-full bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 py-3 px-4 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 border border-amber-500/30 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Sparkles className={`w-3.5 h-3.5 text-amber-400 ${isCleaningDuplicates ? 'animate-spin' : ''}`} />
                  <span>{isCleaningDuplicates ? 'Sedang Memeriksa & Membersihkan Duplikat...' : 'BERSIHKAN DATA DUPLIKAT DI DATABASE'}</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Tab 4: LOG SHEET */}
        {activeTab === 'LOG' && (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl animate-in fade-in">
            <div className="p-4 border-b border-slate-800 flex items-center justify-between">
              <h3 className="font-bold text-sm text-white flex items-center gap-2">
                <Clock className="w-4 h-4 text-emerald-400" />
                <span>Log Aktivitas Acara (Audit Trail Panitia)</span>
              </h3>
              <span className="text-xs text-slate-400">Sheet: LOG</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-950/80 text-slate-400 border-b border-slate-800 text-[11px] uppercase tracking-wider">
                  <tr>
                    <th className="py-3 px-4">Waktu</th>
                    <th className="py-3 px-4">Action ID</th>
                    <th className="py-3 px-4">Admin / Petugas</th>
                    <th className="py-3 px-4">Tipe Aksi</th>
                    <th className="py-3 px-4">ID Peserta</th>
                    <th className="py-3 px-4">Keterangan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {logs.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-slate-500 text-xs">
                        Belum ada aktivitas tercatat di Sheet LOG.
                      </td>
                    </tr>
                  ) : (
                    logs.map((lg, idx) => (
                      <tr key={idx} className="hover:bg-slate-800/30 transition-colors">
                        <td className="py-3 px-4 font-mono text-slate-400 text-[11px]">
                          {lg.timestamp ? new Date(lg.timestamp).toLocaleString('id-ID') : '-'}
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-400">{lg.actionId}</td>
                        <td className="py-3 px-4 font-medium text-white">{lg.admin} ({lg.role})</td>
                        <td className="py-3 px-4">
                          <span className="font-semibold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20 text-[10px]">
                            {lg.action}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-mono font-bold text-white">{lg.registrationId}</td>
                        <td className="py-3 px-4 text-slate-300">{lg.description}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Tab: SYNC_HISTORY SHEET (Requirement D) */}
        {activeTab === 'SYNC_HISTORY' && (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl animate-in fade-in space-y-4">
            <div className="p-4 sm:p-6 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="font-bold text-base text-white flex items-center gap-2">
                  <History className="w-5 h-5 text-emerald-400" />
                  <span>Riwayat Sinkronisasi Google Form (SYNC_HISTORY)</span>
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Catatan detail setiap respon Google Form yang diproses ke database EventQR.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={handleRetryFailed}
                  disabled={isRetryingSync}
                  className="bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/30 px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <RotateCcw className={`w-3.5 h-3.5 ${isRetryingSync ? 'animate-spin' : ''}`} />
                  <span>Sinkron Ulang Data Gagal</span>
                </button>

                <button
                  onClick={loadSyncHistory}
                  disabled={loadingSyncHistory}
                  className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-xl text-xs cursor-pointer"
                  title="Refresh Sync History"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingSyncHistory ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>

            {/* Generation Filter & Status filter buttons */}
            <div className="px-4 sm:px-6 space-y-3">
              {/* Generation Selector */}
              <div className="flex items-center gap-2 text-xs">
                <span className="text-slate-400 font-medium">Filter Generasi:</span>
                <button
                  onClick={() => setSyncGenFilter('CURRENT')}
                  className={`px-3 py-1 rounded-lg font-bold border transition-colors cursor-pointer ${
                    syncGenFilter === 'CURRENT'
                      ? 'bg-emerald-500 text-slate-950 border-emerald-400 shadow-md'
                      : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-white'
                  }`}
                >
                  Generasi Aktif (Gen {settings.syncGeneration || 1})
                </button>
                <button
                  onClick={() => setSyncGenFilter('ALL')}
                  className={`px-3 py-1 rounded-lg font-bold border transition-colors cursor-pointer ${
                    syncGenFilter === 'ALL'
                      ? 'bg-emerald-500 text-slate-950 border-emerald-400 shadow-md'
                      : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-white'
                  }`}
                >
                  Semua Riwayat (ALL HISTORY)
                </button>
              </div>

              {/* Status Filter buttons */}
              <div className="flex flex-wrap gap-2 text-xs pt-1">
                {(['ALL', 'SUCCESS', 'SKIPPED', 'DELETED', 'RESET_IGNORED', 'FAILED'] as const).map((st) => {
                  const activeGen = settings.syncGeneration || 1;
                  const baseList =
                    syncGenFilter === 'CURRENT'
                      ? syncHistory.filter((h) => (h.syncGeneration || 1) === activeGen)
                      : syncHistory;
                  const count =
                    st === 'ALL'
                      ? baseList.length
                      : baseList.filter((h) => h.syncStatus === st).length;
                  return (
                    <button
                      key={st}
                      onClick={() => setSyncHistoryFilter(st)}
                      className={`px-3 py-1 rounded-lg font-semibold border transition-colors cursor-pointer ${
                        syncHistoryFilter === st
                          ? 'bg-cyan-500 text-slate-950 border-cyan-400'
                          : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-white'
                      }`}
                    >
                      {st} ({count})
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-950/80 text-slate-400 border-b border-slate-800 text-[11px] uppercase tracking-wider">
                  <tr>
                    <th className="py-3 px-4">Waktu Sync</th>
                    <th className="py-3 px-4">Gen</th>
                    <th className="py-3 px-4">Action</th>
                    <th className="py-3 px-4">Response ID</th>
                    <th className="py-3 px-4">ID Registrasi</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Keterangan / Error</th>
                    <th className="py-3 px-4">Admin</th>
                    <th className="py-3 px-4">Durasi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {loadingSyncHistory ? (
                    <tr>
                      <td colSpan={9} className="py-12 text-center text-slate-400 text-xs">
                        <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-emerald-400" />
                        <span>Memuat data riwayat sinkronisasi...</span>
                      </td>
                    </tr>
                  ) : syncHistory.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-12 text-center text-slate-500 text-xs">
                        Belum ada riwayat sinkronisasi di Sheet SYNC_HISTORY.
                      </td>
                    </tr>
                  ) : (
                    syncHistory
                      .filter((h) => {
                        const activeGen = settings.syncGeneration || 1;
                        const matchesGen = syncGenFilter === 'ALL' || (h.syncGeneration || 1) === activeGen;
                        const matchesStatus = syncHistoryFilter === 'ALL' || h.syncStatus === syncHistoryFilter;
                        return matchesGen && matchesStatus;
                      })
                      .map((h, idx) => (
                        <tr key={idx} className="hover:bg-slate-800/30 transition-colors">
                          <td className="py-3 px-4 font-mono text-slate-400 text-[11px] whitespace-nowrap">
                            {h.syncTime ? new Date(h.syncTime).toLocaleString('id-ID') : '-'}
                          </td>
                          <td className="py-3 px-4 font-mono font-bold text-amber-400 text-[11px]">
                            Gen {h.syncGeneration || 1}
                          </td>
                          <td className="py-3 px-4 font-mono text-slate-300 text-[11px]">
                            {h.action || '-'}
                          </td>
                          <td className="py-3 px-4 font-mono text-slate-300 text-[11px] max-w-[120px] truncate" title={h.responseId}>
                            {h.responseId || '-'}
                          </td>
                          <td className="py-3 px-4 font-mono font-bold text-white">
                            {h.registrationId !== '-' ? h.registrationId : '-'}
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                h.syncStatus === 'SUCCESS'
                                  ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                                  : h.syncStatus === 'DELETED'
                                  ? 'bg-rose-500/10 text-rose-400 border-rose-500/20'
                                  : h.syncStatus === 'RESET_IGNORED'
                                  ? 'bg-indigo-500/10 text-indigo-400 border-indigo-500/20'
                                  : h.syncStatus === 'DUPLICATE'
                                  ? 'bg-purple-500/10 text-purple-400 border-purple-500/20'
                                  : h.syncStatus === 'FAILED'
                                  ? 'bg-red-500/20 text-red-400 border-red-500/30'
                                  : 'bg-slate-700/30 text-slate-400 border-slate-700'
                              }`}
                            >
                              {h.syncStatus}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-slate-300 max-w-[260px]">
                            {h.errorMessage || (h.syncStatus === 'SUCCESS' ? 'Tersinkronisasi ke DATABASE' : '-')}
                          </td>
                          <td className="py-3 px-4 text-slate-300">{h.processedBy || 'Admin'}</td>
                          <td className="py-3 px-4 font-mono text-slate-400 text-[11px]">{h.processingDuration || '-'}</td>
                        </tr>
                      ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Tab: ADMINS (MULTI-ADMIN MANAGEMENT) */}
        {activeTab === 'ADMINS' && (
          <div className="space-y-6 animate-in fade-in">
            {/* Header Card */}
            <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-xl">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-800">
                <div>
                  <h2 className="text-xl font-bold text-white flex items-center gap-2">
                    <UserCheck className="w-5 h-5 text-emerald-400" />
                    <span>Kelola Akses Panitia & Co-Admin</span>
                  </h2>
                  <p className="text-xs text-slate-400 mt-1">
                    Multi-admin access control dengan hak akses berdasarkan peran akun (Sheet: ADMIN).
                  </p>
                </div>

                <button
                  onClick={loadAdmins}
                  disabled={loadingAdmins}
                  className="inline-flex items-center gap-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingAdmins ? 'animate-spin' : ''}`} />
                  <span>Segarkan Akun</span>
                </button>
              </div>

              {/* Roles matrix explanation */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-4 text-xs">
                <div className="p-3 rounded-xl bg-purple-500/5 border border-purple-500/20">
                  <span className="font-bold text-purple-400 block mb-1">SUPER_ADMIN</span>
                  <p className="text-slate-400 text-[11px]">
                    Hak penuh sistem, ubah Google Form/Sheet ID, kelola panitia, dan konfigurasi inti.
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-blue-500/5 border border-blue-500/20">
                  <span className="font-bold text-blue-400 block mb-1">ADMIN</span>
                  <p className="text-slate-400 text-[11px]">
                    Sinkronisasi form respon, undo check-in, kelola peserta, dan export data ke CSV.
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-emerald-500/5 border border-emerald-500/20">
                  <span className="font-bold text-emerald-400 block mb-1">CHECKIN</span>
                  <p className="text-slate-400 text-[11px]">
                    Petugas scan QR code di lokasi acara, mencatat kehadiran peserta secara real-time.
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-amber-500/5 border border-amber-500/20">
                  <span className="font-bold text-amber-400 block mb-1">FINANCE</span>
                  <p className="text-slate-400 text-[11px]">
                    Verifikasi bukti transfer pembayaran, menyetujui transaksi, atau menolak transfer.
                  </p>
                </div>
              </div>
            </div>

            {/* Notification alert */}
            {adminActionMsg && (
              <div
                className={`p-4 rounded-2xl border text-xs flex items-center justify-between ${
                  adminActionMsg.type === 'success'
                    ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-300'
                    : 'bg-rose-500/10 border-rose-500/20 text-rose-300'
                }`}
              >
                <span>{adminActionMsg.text}</span>
                <button onClick={() => setAdminActionMsg(null)} className="text-slate-400 hover:text-white">✕</button>
              </div>
            )}

            {/* Add Admin Form (SUPER_ADMIN ONLY) */}
            {isSuperAdmin ? (
              <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-xl">
                <h3 className="font-bold text-sm text-white mb-4 flex items-center gap-2">
                  <UserPlus className="w-4 h-4 text-emerald-400" />
                  <span>Tambah Panitia / Co-Admin Baru</span>
                </h3>
                <form onSubmit={handleAddNewAdmin} className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
                  <div>
                    <label className="text-slate-400 font-semibold block mb-1">Nama Lengkap</label>
                    <input
                      type="text"
                      required
                      placeholder="Contoh: Budi Santoso"
                      value={newAdminName}
                      onChange={(e) => setNewAdminName(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="text-slate-400 font-semibold block mb-1">Email Akun Google</label>
                    <input
                      type="email"
                      required
                      placeholder="panitia@gmail.com"
                      value={newAdminEmail}
                      onChange={(e) => setNewAdminEmail(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="text-slate-400 font-semibold block mb-1">Role / Peran</label>
                    <select
                      value={newAdminRole}
                      onChange={(e) => setNewAdminRole(e.target.value as AdminRole)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-emerald-500 cursor-pointer"
                    >
                      <option value="ADMIN">ADMIN (Operasional)</option>
                      <option value="CHECKIN">CHECKIN (Pintu Masuk)</option>
                      <option value="FINANCE">FINANCE (Keuangan)</option>
                    </select>
                  </div>
                  <div className="flex items-end">
                    <button
                      type="submit"
                      disabled={isAddingAdmin}
                      className="w-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold py-2.5 px-4 rounded-xl text-xs transition-all active:scale-95 shadow cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1.5"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>{isAddingAdmin ? 'Menyimpan...' : 'Tambah Akun'}</span>
                    </button>
                  </div>
                </form>
              </div>
            ) : (
              <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 text-slate-400 text-xs">
                Penambahan dan perubahan hak akses admin hanya dapat dilakukan oleh akun dengan peran <strong>SUPER_ADMIN</strong>.
              </div>
            )}

            {/* Admins Table */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
              <div className="p-4 border-b border-slate-800 flex items-center justify-between">
                <h4 className="font-bold text-sm text-white">Daftar Panitia Terdaftar</h4>
                <span className="text-xs text-slate-400">{adminsList.length} Akun</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950/80 text-slate-400 border-b border-slate-800 text-[11px] uppercase tracking-wider">
                    <tr>
                      <th className="py-3 px-4">Admin ID</th>
                      <th className="py-3 px-4">Nama</th>
                      <th className="py-3 px-4">Email</th>
                      <th className="py-3 px-4">Role</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Dibuat Pada</th>
                      <th className="py-3 px-4">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80">
                    {adminsList.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-12 text-center text-slate-500 text-xs">
                          Belum ada data admin di Sheet ADMIN.
                        </td>
                      </tr>
                    ) : (
                      adminsList.map((adm) => {
                        const isPrimarySuperAdmin = adm.email.toLowerCase() === 'bwateditvianz@gmail.com';
                        return (
                          <tr key={adm.adminId} className="hover:bg-slate-800/30 transition-colors">
                            <td className="py-3 px-4 font-mono text-slate-400 font-bold">{adm.adminId}</td>
                            <td className="py-3 px-4 font-semibold text-white">{adm.name}</td>
                            <td className="py-3 px-4 font-mono text-slate-300">{adm.email}</td>
                            <td className="py-3 px-4">
                              {isSuperAdmin && !isPrimarySuperAdmin ? (
                                <select
                                  value={adm.role}
                                  onChange={(e) => handleUpdateAdminRole(adm.email, e.target.value as AdminRole)}
                                  className="bg-slate-950 border border-slate-700 text-white rounded-lg px-2 py-1 text-xs focus:outline-none"
                                >
                                  <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                                  <option value="ADMIN">ADMIN</option>
                                  <option value="CHECKIN">CHECKIN</option>
                                  <option value="FINANCE">FINANCE</option>
                                </select>
                              ) : (
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                    adm.role === 'SUPER_ADMIN'
                                      ? 'bg-purple-500/10 text-purple-400 border-purple-500/20'
                                      : adm.role === 'ADMIN'
                                      ? 'bg-blue-500/10 text-blue-400 border-blue-500/20'
                                      : adm.role === 'CHECKIN'
                                      ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                                      : 'bg-amber-500/10 text-amber-400 border-amber-500/20'
                                  }`}
                                >
                                  {adm.role}
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-4">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                  adm.active
                                    ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                                    : 'bg-rose-500/10 text-rose-400 border-rose-500/20'
                                }`}
                              >
                                {adm.active ? 'AKTIF' : 'NONAKTIF'}
                              </span>
                            </td>
                            <td className="py-3 px-4 font-mono text-slate-400 text-[11px]">
                              {adm.createdAt ? new Date(adm.createdAt).toLocaleDateString('id-ID') : '-'}
                            </td>
                            <td className="py-3 px-4">
                              {isSuperAdmin && !isPrimarySuperAdmin && (
                                <button
                                  onClick={() => handleToggleAdminStatus(adm)}
                                  className={`text-[11px] font-semibold px-2.5 py-1 rounded-lg border transition-colors cursor-pointer ${
                                    adm.active
                                      ? 'bg-rose-500/10 text-rose-400 border-rose-500/20 hover:bg-rose-500/20'
                                      : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20 hover:bg-emerald-500/20'
                                  }`}
                                >
                                  {adm.active ? 'Nonaktifkan' : 'Aktifkan'}
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* Tab 5: SETTINGS (LOCKED TO SUPER_ADMIN - Requirement C) */}
        {activeTab === 'SETTINGS' && (
          <div className="max-w-2xl mx-auto bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-xl animate-in fade-in">
            <div className="flex items-center justify-between pb-4 border-b border-slate-800 mb-6">
              <h2 className="text-xl font-bold text-white flex items-center gap-2">
                <Settings className="w-5 h-5 text-emerald-400" />
                <span>Pengaturan Sistem Acara</span>
              </h2>

              {!isSuperAdmin && (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-400 bg-amber-500/10 border border-amber-500/20 px-2.5 py-1 rounded-full">
                  <Lock className="w-3.5 h-3.5" />
                  <span>Terkunci (Super Admin Only)</span>
                </span>
              )}
            </div>

            {!isSuperAdmin && (
              <div className="mb-6 p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
                <div>
                  <strong className="block font-semibold">Akses Terkunci</strong>
                  <span>
                    Peran akun Anda saat ini adalah <strong>{adminRole}</strong>. Hanya SUPER_ADMIN yang memiliki wewenang untuk mengubah Form ID, Spreadsheet ID, dan konfigurasi inti sistem.
                  </span>
                </div>
              </div>
            )}

            <form onSubmit={handleSaveSettingsForm} className="space-y-4 text-xs">
              <div>
                <label className="text-slate-300 font-semibold block mb-1.5">Nama Acara / Event</label>
                <input
                  type="text"
                  disabled={!isSuperAdmin}
                  value={editEventName}
                  onChange={(e) => setEditEventName(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-emerald-500 disabled:opacity-60"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-300 font-semibold block mb-1.5">Prefix ID Peserta</label>
                  <input
                    type="text"
                    disabled={!isSuperAdmin}
                    value={editPrefix}
                    onChange={(e) => setEditPrefix(e.target.value)}
                    placeholder="Contoh: PHOTO"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-white uppercase focus:outline-none focus:border-emerald-500 font-mono disabled:opacity-60"
                  />
                </div>
                <div>
                  <label className="text-slate-300 font-semibold block mb-1.5">Harga Per Photo (Rp)</label>
                  <input
                    type="number"
                    disabled={!isSuperAdmin}
                    value={editPricePerPhoto}
                    onChange={(e) => setEditPricePerPhoto(e.target.value)}
                    placeholder="10000"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-emerald-500 disabled:opacity-60"
                  />
                </div>
              </div>

              <div>
                <label className="text-slate-300 font-semibold block mb-1.5">Google Form ID</label>
                <input
                  type="text"
                  disabled={!isSuperAdmin}
                  value={editFormId}
                  onChange={(e) => setEditFormId(e.target.value)}
                  placeholder="ID dari Google Form"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-white font-mono focus:outline-none focus:border-emerald-500 disabled:opacity-60"
                />
              </div>

              <div>
                <label className="text-slate-300 font-semibold block mb-1.5">Google Spreadsheet ID</label>
                <input
                  type="text"
                  disabled={!isSuperAdmin}
                  value={editSpreadsheetId}
                  onChange={(e) => setEditSpreadsheetId(e.target.value)}
                  placeholder="ID dari Google Spreadsheet"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-white font-mono focus:outline-none focus:border-emerald-500 disabled:opacity-60"
                />
              </div>

              {isSuperAdmin && (
                <button
                  type="submit"
                  disabled={saveSettingsLoading}
                  className="w-full mt-4 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold py-3 px-4 rounded-xl text-xs transition-all active:scale-95 shadow cursor-pointer disabled:opacity-50"
                >
                  {saveSettingsLoading ? 'Menyimpan...' : 'Simpan Pengaturan Permanen'}
                </button>
              )}
            </form>

            {/* DANGER ZONE: RESET SEMUA DATA (SUPER_ADMIN ONLY - Requirement L & M) */}
            {isSuperAdmin && (
              <div className="mt-8 pt-6 border-t border-rose-950/60">
                <div className="p-4 rounded-2xl bg-rose-950/20 border border-rose-900/40 space-y-3">
                  <div className="flex items-center gap-2 text-rose-400 font-bold text-xs uppercase tracking-wider">
                    <AlertTriangle className="w-4 h-4 text-rose-400" />
                    <span>Zona Bahaya: Reset Database (Super Admin)</span>
                  </div>
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    Mengosongkan seluruh baris di Google Sheets <strong>DATABASE</strong> dan menetapkan reset watermark <code className="text-rose-400 font-mono">DATA_RESET_AT</code>. Respon Google Form lama yang dibuat sebelum waktu reset tidak akan pernah di-import kembali.
                  </p>
                  <button
                    type="button"
                    onClick={() => setIsResetModalOpen(true)}
                    className="bg-rose-600/20 hover:bg-rose-600/30 text-rose-300 border border-rose-500/30 font-bold px-3.5 py-2.5 rounded-xl text-xs flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>Buka Modal Reset Database</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Tab 6: SETUP WIZARD (SUPER_ADMIN ONLY - Requirement Z) */}
        {activeTab === 'WIZARD' && isSuperAdmin && (
          <div className="max-w-2xl mx-auto space-y-6 animate-in fade-in">
            <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-xl">
              <h2 className="text-xl font-bold text-white mb-2 flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-emerald-400" />
                <span>Setup Wizard Otomatis (Super Admin)</span>
              </h2>
              <p className="text-xs text-slate-400 mb-6">
                Inisialisasi Google Form resmi, Google Sheets, dan Folder Google Drive dalam satu langkah.
              </p>

              <div className="bg-slate-950 p-5 rounded-2xl border border-slate-800 mb-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-bold text-white text-sm">1. Buat Google Form Resmi</h3>
                    <p className="text-xs text-slate-400">
                      Membuat formulir resmi 5 field: Nama Lengkap, Nomor WhatsApp, Kelas, Jumlah Photo, dan Bukti Pembayaran.
                    </p>
                  </div>
                  <button
                    onClick={handleCreateForm}
                    disabled={isCreatingForm || !accessToken}
                    className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-4 py-2 rounded-xl text-xs transition-colors shrink-0 disabled:opacity-50 cursor-pointer"
                  >
                    {isCreatingForm ? 'Membuat...' : 'Buat Form'}
                  </button>
                </div>
                {formCreationMsg && <p className="text-xs text-emerald-400 font-mono">{formCreationMsg}</p>}
              </div>

              <div className="bg-slate-950 p-5 rounded-2xl border border-slate-800 mb-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-bold text-white text-sm">2. Buat Google Spreadsheet Resmi</h3>
                    <p className="text-xs text-slate-400">
                      Membuat spreadsheet dengan 6 sheet: DATABASE, FORM RESPONSES, SYNC_HISTORY, LOG, ADMIN, dan SETTINGS.
                    </p>
                  </div>
                  <button
                    onClick={handleCreateSheet}
                    disabled={isCreatingSheet || !accessToken}
                    className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-4 py-2 rounded-xl text-xs transition-colors shrink-0 disabled:opacity-50 cursor-pointer"
                  >
                    {isCreatingSheet ? 'Membuat...' : 'Buat Spreadsheet'}
                  </button>
                </div>
                {sheetCreationMsg && <p className="text-xs text-emerald-400 font-mono">{sheetCreationMsg}</p>}
              </div>

              <div className="bg-slate-950 p-5 rounded-2xl border border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-bold text-white text-sm">3. Folder Google Drive (QR & Bukti)</h3>
                    <p className="text-xs text-slate-400">
                      Membuat folder penyimpanan QR Code dan bukti transfer di Google Drive.
                    </p>
                  </div>
                  <button
                    onClick={handleSetupDrive}
                    disabled={isSettingDrive || !accessToken}
                    className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-4 py-2 rounded-xl text-xs transition-colors shrink-0 disabled:opacity-50 cursor-pointer"
                  >
                    {isSettingDrive ? 'Membuat...' : 'Setup Drive'}
                  </button>
                </div>
                {driveCreationMsg && <p className="text-xs text-emerald-400 font-mono">{driveCreationMsg}</p>}
              </div>
            </div>
          </div>
        )}
        {/* MODAL KONFIRMASI HAPUS PESERTA (Requirement K & M) */}
        {deleteConfirmModal && (
          <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in">
            <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-7 max-w-md w-full shadow-2xl space-y-5 animate-in zoom-in-95">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-400 flex items-center justify-center shrink-0">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-white text-base">Hapus Data Peserta</h3>
                  <p className="text-xs text-slate-400">Tindakan ini permanen dan sinkron ke Google Sheets.</p>
                </div>
              </div>

              <div className="bg-slate-950 p-4 rounded-2xl border border-slate-800 text-xs space-y-2">
                <div className="flex justify-between">
                  <span className="text-slate-400">ID Registrasi:</span>
                  <span className="font-mono font-bold text-white">{deleteConfirmModal.id}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Nama Lengkap:</span>
                  <span className="font-semibold text-white">{deleteConfirmModal.fullName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Kelas:</span>
                  <span className="text-slate-300">{deleteConfirmModal.className}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Nomor WhatsApp:</span>
                  <span className="font-mono text-slate-300">{deleteConfirmModal.whatsapp}</span>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-300 text-[11px] leading-relaxed">
                <strong>Anti-Reimport Protection:</strong> Respon Google Form peserta ini akan ditandai <code className="font-mono text-amber-200">TOMBSTONE_DELETED</code> pada SYNC_HISTORY sehingga tidak akan pernah di-import ulang saat auto-sync berjalan.
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={deletingId === deleteConfirmModal.id}
                  onClick={() => setDeleteConfirmModal(null)}
                  className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={deletingId === deleteConfirmModal.id}
                  onClick={() => handleDeleteParticipant(deleteConfirmModal)}
                  className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition-all shadow cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                >
                  {deletingId === deleteConfirmModal.id ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Menghapus...</span>
                    </>
                  ) : (
                    <>
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Hapus Permanen</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* MODAL RESET SEMUA DATA (Requirement L & M) */}
        {isResetModalOpen && isSuperAdmin && (
          <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in">
            <div className="bg-slate-900 border border-rose-900/50 rounded-3xl p-6 sm:p-8 max-w-lg w-full shadow-2xl space-y-5 animate-in zoom-in-95">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-400 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="font-bold text-white text-base">Konfirmasi Reset Seluruh Database</h3>
                  <p className="text-xs text-rose-400 font-medium">Hanya Super Admin yang diizinkan melakukan ini.</p>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-rose-950/20 border border-rose-900/30 text-xs text-slate-300 space-y-2">
                <p className="font-semibold text-rose-300">Akibat tindakan Reset Semua Data:</p>
                <ul className="list-disc list-inside space-y-1 text-[11px] text-slate-400">
                  <li>Seluruh baris peserta di Sheet <strong>DATABASE</strong> akan dikosongkan (Header Row 1 tetap ada).</li>
                  <li>Sistem mencatat <code className="text-rose-300 font-mono">DATA_RESET_AT</code> pada waktu sekarang.</li>
                  <li><strong>Respon Google Form yang masuk SEBELUM waktu reset ini TIDAK AKAN PERNAH di-import ulang</strong>. Hanya respon baru setelah reset yang akan diproses.</li>
                  <li>Tiket publik di server cache akan dibersihkan.</li>
                  <li>Tindakan dicatat dalam sheet <strong>LOG</strong> dan <strong>SYNC_HISTORY</strong>.</li>
                </ul>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-semibold text-slate-300 block">
                  Ketik kata konfirmasi berikut untuk melanjutkan: <code className="text-emerald-400 font-mono font-bold select-all">RESET-EVENTQR</code>
                </label>
                <input
                  type="text"
                  value={resetConfirmWord}
                  onChange={(e) => setResetConfirmWord(e.target.value)}
                  placeholder="Ketik persis: RESET-EVENTQR"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-xs text-white uppercase font-mono focus:outline-none focus:border-rose-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={isResetting}
                  onClick={() => {
                    setIsResetModalOpen(false);
                    setResetConfirmWord('');
                  }}
                  className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={isResetting || resetConfirmWord.trim().toUpperCase() !== 'RESET-EVENTQR'}
                  onClick={handleResetDatabase}
                  className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition-all shadow cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5"
                >
                  {isResetting ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Me-reset Database...</span>
                    </>
                  ) : (
                    <>
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Reset Database Sekarang</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
