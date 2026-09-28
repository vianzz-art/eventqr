import React, { useState, useEffect, useCallback } from 'react';
import { User } from 'firebase/auth';
import { Navbar } from './components/Navbar';
import { AuthModal } from './components/AuthModal';
import { QRModal } from './components/QRModal';
import { ParticipantModal } from './components/ParticipantModal';
import { LandingPage } from './pages/LandingPage';
import { RegisterPage } from './pages/RegisterPage';
import { LookupPage } from './pages/LookupPage';
import { ScannerPage } from './pages/ScannerPage';
import { PaymentPage } from './pages/PaymentPage';
import { AdminDashboard } from './pages/AdminDashboard';
import { HealthPage } from './pages/HealthPage';
import {
  initAuth,
  logout,
  getAccessToken,
  getCurrentUser,
} from './services/googleAuth';
import {
  readParticipants,
  readLogs,
  readSettings,
  saveSettings,
  performCheckIn,
  undoCheckIn,
  updatePaymentStatus,
  readAdmins,
  deleteParticipant,
  resetAllData,
} from './services/googleSheets';
import { generateQrDataUrl } from './services/qrService';
import { Participant, LogEntry, EventSettings, AdminRole, PaymentStatus } from './types';

export default function App() {
  // Routing
  const [currentRoute, setCurrentRoute] = useState<string>(() => {
    const p = window.location.pathname;
    return p === '/' || p === '/register' || p === '/lookup' || p === '/scanner' || p === '/payment' || p === '/admin' || p === '/health'
      ? p
      : '/';
  });

  // Auth State
  const [user, setUser] = useState<User | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [adminRole, setAdminRole] = useState<AdminRole | null>('SUPER_ADMIN');
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);

  // App Data
  const [settings, setSettings] = useState<EventSettings>({
    eventName: 'FESTIVAL TEKNOLOGI & INOVASI 2026',
    eventYear: '2026',
    formId: '',
    formTitle: '',
    responderUri: '',
    formUrl: '',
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
  });

  const [participants, setParticipants] = useState<Participant[]>([]);
  const [logs, setLogs] = useState<LogEntry[]>([]);

  // Modals
  const [qrModalParticipant, setQrModalParticipant] = useState<Participant | null>(null);
  const [qrModalUrl, setQrModalUrl] = useState<string>('');
  const [participantDetail, setParticipantDetail] = useState<Participant | null>(null);

  // Sync route with browser history
  const navigate = useCallback((route: string) => {
    window.history.pushState({}, '', route);
    setCurrentRoute(route);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      const p = window.location.pathname;
      setCurrentRoute(p || '/');
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Auto Load Config from persistent server storage (Requirement A & B)
  const loadSystemConfig = useCallback(async () => {
    try {
      const res = await fetch('/api/config');
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.config) {
          setSettings((prev) => ({
            ...prev,
            ...data.config,
            formUrl: data.config.responderUri || data.config.formUrl || prev.formUrl,
          }));
        }
      }
    } catch (err) {
      console.warn('Notice loading server system config:', err);
    }
  }, []);

  useEffect(() => {
    loadSystemConfig();
  }, [loadSystemConfig]);

  // Initialize Auth
  useEffect(() => {
    const unsubscribe = initAuth(
      async (u, token) => {
        setUser(u);
        setAccessToken(token);
      },
      () => {
        // Not authenticated
        setUser(null);
        setAccessToken(null);
      }
    );
    return () => unsubscribe();
  }, []);

  // Load Settings and Sheet Data
  const refreshData = useCallback(async () => {
    if (!accessToken || !settings.spreadsheetId) return;

    try {
      // 1. Settings from Google Sheets
      const s = await readSettings(accessToken, settings.spreadsheetId);
      setSettings(s);

      // Silently sync latest Google Sheets SETTINGS to backend persistent store
      fetch('/api/config/sync-from-sheets', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ spreadsheetId: settings.spreadsheetId }),
      }).catch(() => {});

      // 2. Admins & Roles
      const admins = await readAdmins(accessToken, settings.spreadsheetId);
      if (user?.email) {
        const matched = admins.find((a) => a.email === user.email?.toLowerCase().trim() && a.active);
        if (matched) {
          setAdminRole(matched.role);
        } else {
          // Default to SUPER_ADMIN for connected Google Owner
          setAdminRole('SUPER_ADMIN');
        }
      }

      // 3. Participants
      const pts = await readParticipants(accessToken, settings.spreadsheetId);
      setParticipants(pts);

      // 4. Logs
      const lg = await readLogs(accessToken, settings.spreadsheetId);
      setLogs(lg);
    } catch (err) {
      console.warn('Refresh data notice:', err);
    }
  }, [accessToken, settings.spreadsheetId, user]);

  useEffect(() => {
    if (accessToken && settings.spreadsheetId) {
      refreshData();
    }
  }, [accessToken, settings.spreadsheetId, refreshData]);

  // Execute Check-in Handler
  const handleExecuteCheckIn = async (participant: Participant) => {
    if (!accessToken) {
      setIsAuthModalOpen(true);
      return {
        success: false,
        message: 'Silakan login dengan akun Google terlebih dahulu.',
        participant,
      };
    }
    if (!settings.spreadsheetId) {
      return {
        success: false,
        message: 'Google Spreadsheet belum dikonfigurasi di pengaturan Admin.',
        participant,
      };
    }

    const res = await performCheckIn(
      accessToken,
      settings.spreadsheetId,
      participant,
      user?.displayName || user?.email?.split('@')[0] || 'Panitia',
      adminRole || 'CHECKIN'
    );

    if (res.success || res.alreadyCheckedIn) {
      // Update local state
      setParticipants((prev) =>
        prev.map((p) => (p.id === res.participant.id ? res.participant : p))
      );
      if (participantDetail?.id === res.participant.id) {
        setParticipantDetail(res.participant);
      }
    }

    return res;
  };

  // Undo Check-in Handler
  const handleUndoCheckIn = async (participant: Participant, reason: string) => {
    if (!accessToken || !settings.spreadsheetId) return;

    const updated = await undoCheckIn(
      accessToken,
      settings.spreadsheetId,
      participant,
      user?.displayName || 'Admin',
      adminRole || 'ADMIN',
      reason
    );

    setParticipants((prev) =>
      prev.map((p) => (p.id === updated.id ? updated : p))
    );
    setParticipantDetail(updated);
  };

  // Update Payment Status
  const handleUpdatePayment = async (
    participant: Participant,
    newStatus: PaymentStatus,
    notes?: string
  ) => {
    if (!accessToken || !settings.spreadsheetId) return;

    const updated = await updatePaymentStatus(
      accessToken,
      settings.spreadsheetId,
      participant,
      newStatus,
      user?.displayName || 'Finance',
      adminRole || 'FINANCE',
      notes
    );

    setParticipants((prev) =>
      prev.map((p) => (p.id === updated.id ? updated : p))
    );
    if (participantDetail?.id === updated.id) {
      setParticipantDetail(updated);
    }
  };

  // Show QR Modal
  const handleShowQR = async (participant: Participant) => {
    const url = await generateQrDataUrl(participant.id);
    setQrModalUrl(url);
    setQrModalParticipant(participant);
  };

  // Save Settings
  const handleSaveSettings = async (newSettings: Partial<EventSettings>) => {
    const merged = { ...settings, ...newSettings };
    setSettings(merged);
    const targetSpreadsheetId = newSettings.spreadsheetId || settings.spreadsheetId;
    if (accessToken && targetSpreadsheetId) {
      await saveSettings(accessToken, targetSpreadsheetId, newSettings, adminRole || undefined);
    } else {
      // Sync to backend persistent storage directly
      try {
        await fetch('/api/config', {
          method: 'POST',
          headers: {
            Authorization: accessToken ? `Bearer ${accessToken}` : '',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(merged),
        });
      } catch (e) {
        console.warn('Config save notice:', e);
      }
    }
  };

  // Delete Single Participant (Requirement K & M)
  const handleDeleteParticipant = async (participant: Participant) => {
    if (!accessToken || !settings.spreadsheetId) return;
    const res = await deleteParticipant(
      accessToken,
      settings.spreadsheetId,
      participant,
      user?.displayName || 'Admin',
      adminRole || 'ADMIN'
    );
    setParticipants((prev) => prev.filter((p) => p.id !== participant.id));
    if (participantDetail?.id === participant.id) {
      setParticipantDetail(null);
    }
    await refreshData();
    return res;
  };

  // Reset Entire Database (Requirement L & M)
  const handleResetAllData = async () => {
    if (!accessToken || !settings.spreadsheetId) return;
    const res = await resetAllData(
      accessToken,
      settings.spreadsheetId,
      user?.displayName || 'Super Admin',
      adminRole || 'SUPER_ADMIN'
    );
    setParticipants([]);
    setParticipantDetail(null);
    await refreshData();
    return res;
  };

  const handleLogout = async () => {
    await logout();
    setUser(null);
    setAccessToken(null);
  };

  return (
    <div className="min-h-screen bg-slate-950 font-sans selection:bg-emerald-500 selection:text-slate-950 text-slate-100 flex flex-col">
      {/* Global Navbar */}
      <Navbar
        currentRoute={currentRoute}
        navigate={navigate}
        user={user}
        adminRole={adminRole}
        onOpenLogin={() => setIsAuthModalOpen(true)}
        onLogout={handleLogout}
        eventName={settings.eventName}
        formUrl={settings.formUrl || settings.responderUri || ''}
      />

      {/* Main Pages Router */}
      <main className="flex-1">
        {currentRoute === '/' && (
          <LandingPage
            navigate={navigate}
            eventName={settings.eventName}
            formUrl={settings.formUrl || settings.responderUri || ''}
            spreadsheetId={settings.spreadsheetId}
          />
        )}

        {(currentRoute === '/register' || currentRoute === '/daftar') && (
          <RegisterPage
            navigate={navigate}
            eventName={settings.eventName}
            formUrl={settings.formUrl || settings.responderUri || ''}
            formId={settings.formId}
            accessToken={accessToken}
            onOpenLogin={() => setIsAuthModalOpen(true)}
            onUpdateFormUrl={async (url) => {
              handleSaveSettings({ formUrl: url, responderUri: url });
            }}
          />
        )}

        {(currentRoute === '/lookup' || currentRoute === '/cek-tiket') && (
          <LookupPage
            participants={participants}
            eventName={settings.eventName}
            onRefreshData={refreshData}
          />
        )}

        {(currentRoute === '/scanner' || currentRoute === '/admin/scanner') && (
          <ScannerPage
            participants={participants}
            adminRole={adminRole}
            adminName={user?.displayName || user?.email?.split('@')[0] || 'Panitia'}
            onExecuteCheckIn={handleExecuteCheckIn}
            onRefreshData={refreshData}
            navigate={navigate}
          />
        )}

        {(currentRoute === '/payment' || currentRoute === '/admin/pembayaran') && (
          <PaymentPage
            participants={participants}
            adminRole={adminRole}
            adminName={user?.displayName || 'Finance'}
            onUpdatePayment={handleUpdatePayment}
            onRefreshData={refreshData}
          />
        )}

        {currentRoute.startsWith('/admin') &&
          currentRoute !== '/admin/scanner' &&
          currentRoute !== '/admin/pembayaran' && (
            <AdminDashboard
              user={user}
              adminRole={adminRole}
              adminName={user?.displayName || 'Admin'}
              accessToken={accessToken}
              participants={participants}
              logs={logs}
              settings={settings}
              onRefreshData={refreshData}
              onOpenParticipant={(p) => setParticipantDetail(p)}
              onShowQR={handleShowQR}
              onCheckIn={handleExecuteCheckIn}
              onUndoCheckIn={handleUndoCheckIn}
              onSaveSettings={handleSaveSettings}
              onDeleteParticipant={handleDeleteParticipant}
              onResetAllData={handleResetAllData}
              navigate={navigate}
              initialTab={
                currentRoute === '/admin/peserta'
                  ? 'PESERTA'
                  : currentRoute === '/admin/sync'
                  ? 'SYNC'
                  : currentRoute === '/admin/sync-history'
                  ? 'SYNC_HISTORY'
                  : currentRoute === '/admin/log'
                  ? 'LOG'
                  : currentRoute === '/admin/admins'
                  ? 'ADMINS'
                  : currentRoute === '/admin/settings'
                  ? 'SETTINGS'
                  : 'DASHBOARD'
              }
            />
          )}

        {currentRoute === '/health' && (
          <HealthPage
            accessToken={accessToken}
            spreadsheetId={settings.spreadsheetId}
            formId={settings.formId}
          />
        )}
      </main>

      {/* Modals */}
      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        onSuccess={(u, token) => {
          setUser(u);
          setAccessToken(token);
        }}
      />

      <QRModal
        participant={qrModalParticipant}
        qrDataUrl={qrModalUrl}
        isOpen={!!qrModalParticipant}
        onClose={() => setQrModalParticipant(null)}
        eventName={settings.eventName}
      />

      <ParticipantModal
        participant={participantDetail}
        isOpen={!!participantDetail}
        onClose={() => setParticipantDetail(null)}
        adminRole={adminRole}
        onCheckIn={async (p) => {
          await handleExecuteCheckIn(p);
        }}
        onUndoCheckIn={async (p, reason) => {
          await handleUndoCheckIn(p, reason);
        }}
        onUpdatePayment={async (p, status) => {
          await handleUpdatePayment(p, status);
        }}
        onShowQR={handleShowQR}
        onDelete={handleDeleteParticipant}
      />
    </div>
  );
}
