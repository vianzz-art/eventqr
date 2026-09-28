import React, { useState, useEffect, useCallback, useRef } from 'react';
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
import { AccessDenied } from './components/AccessDenied';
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
  // Routing: preserve every /admin/* sub-route across direct loads and refreshes
  const [currentRoute, setCurrentRoute] = useState<string>(() => {
    const p = window.location.pathname;
    const isKnownRoute =
      p === '/' ||
      p === '/register' ||
      p === '/lookup' ||
      p === '/scanner' ||
      p === '/payment' ||
      p === '/health' ||
      p === '/admin' ||
      p.startsWith('/admin/');

    return isKnownRoute ? p : '/';
  });

  // Auth State
  const [user, setUser] = useState<User | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [adminRole, setAdminRole] = useState<AdminRole | null>(null);
  const [authDeniedReason, setAuthDeniedReason] = useState<string | null>(null);
  const [isRefreshingAuth, setIsRefreshingAuth] = useState(false);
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

  // Dedicated Authorization Verifier - backend first, then fresh ADMIN sheet fallback
  const refreshAuthorization = useCallback(
    async (
      tokenToUse?: string | null,
      targetSheetId?: string,
      userToUse?: User | null
    ) => {
      const activeToken = tokenToUse || accessToken;
      const sheetId = targetSheetId || settings.spreadsheetId;
      const authUser = userToUse || getCurrentUser();
      const cleanUserEmail = authUser?.email?.trim().toLowerCase() || '';

      if (!activeToken) {
        setAdminRole(null);
        setAuthDeniedReason(null);
        return null;
      }

      setIsRefreshingAuth(true);
      try {
        let backendData: any = null;

        // Primary authorization path: backend verifier.
        try {
          const res = await fetch('/api/admin/verify-role', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${activeToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ spreadsheetId: sheetId }),
          });

          backendData = await res.json().catch(() => ({}));

          if (backendData.authorized && backendData.role) {
            setAdminRole(backendData.role);
            setAuthDeniedReason(null);
            return backendData.role as AdminRole;
          }
        } catch (backendErr) {
          console.warn('Backend admin authorization unavailable:', backendErr);
        }

        // Fresh fallback: read the ADMIN sheet directly using the same authenticated
        // Google access token. This also fixes the initial-login race where React
        // state has not yet committed the new Firebase user.
        if (sheetId && cleanUserEmail) {
          try {
            const admins = await readAdmins(activeToken, sheetId);
            const matched = admins.find(
              (a) => a.email?.trim().toLowerCase() === cleanUserEmail
            );

            if (matched?.active && matched.role) {
              setAdminRole(matched.role);
              setAuthDeniedReason(null);
              return matched.role;
            }

            setAdminRole(null);
            setAuthDeniedReason(
              matched && !matched.active
                ? 'Akun Panitia Anda sedang dinonaktifkan oleh Super Admin.'
                : 'Akun Google Anda belum terdaftar di Google Sheets ADMIN. Hubungi Super Admin untuk menambahkan akun Anda.'
            );
            return null;
          } catch (sheetErr) {
            console.warn('Direct ADMIN sheet authorization failed:', sheetErr);
          }
        }

        setAdminRole(null);
        setAuthDeniedReason(
          backendData?.error ||
            (backendData?.reason === 'ADMIN_ACCOUNT_INACTIVE'
              ? 'Akun Panitia Anda sedang dinonaktifkan oleh Super Admin.'
              : 'Gagal memverifikasi hak akses dari Google Sheets ADMIN (Layanan tidak dapat diakses).')
        );
        return null;
      } finally {
        setIsRefreshingAuth(false);
      }
    },
    [accessToken, settings.spreadsheetId]
  );

  // Initialize Auth
  useEffect(() => {
    const unsubscribe = initAuth(
      async (u, token) => {
        setUser(u);
        setAccessToken(token);
        // Always refresh authorization immediately upon sign-in / session restoration
        refreshAuthorization(token, settings.spreadsheetId, u);
      },
      () => {
        // Not authenticated
        setUser(null);
        setAccessToken(null);
        setAdminRole(null);
        setAuthDeniedReason(null);
      }
    );
    return () => unsubscribe();
  }, [settings.spreadsheetId, refreshAuthorization]);

  // Session Refresh: Trigger fresh authorization whenever opening /admin/* or reload occurs (Requirement 3)
  useEffect(() => {
    if (accessToken && currentRoute.startsWith('/admin')) {
      refreshAuthorization(accessToken, settings.spreadsheetId);
    }
  }, [currentRoute, accessToken, settings.spreadsheetId, refreshAuthorization]);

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

      // 2. Admins & Roles - ADMIN SHEET IS SOLE SOURCE OF TRUTH (FAIL CLOSED)
      await refreshAuthorization(accessToken, settings.spreadsheetId);

      // 3. Participants
      const pts = await readParticipants(accessToken, settings.spreadsheetId);
      setParticipants(pts);

      // 4. Logs
      const lg = await readLogs(accessToken, settings.spreadsheetId);
      setLogs(lg);
    } catch (err) {
      console.warn('Refresh data notice:', err);
    }
  }, [accessToken, settings.spreadsheetId, refreshAuthorization]);

  useEffect(() => {
    if (accessToken && settings.spreadsheetId) {
      refreshData();
    }
  }, [accessToken, settings.spreadsheetId, refreshData]);

  // Event-driven cross-admin synchronization.
  // The UI subscribes to the Cloudflare realtime channel and refreshes only
  // when another client/server announces a real data change. There is no
  // 5-second polling loop. Data is replaced only when the fetched snapshot
  // actually differs, preventing flicker.
  const realtimeSocketRef = useRef<WebSocket | null>(null);
  const realtimeReconnectTimerRef = useRef<number | null>(null);
  const realtimeRefreshTimerRef = useRef<number | null>(null);
  const realtimeRefreshInFlightRef = useRef(false);
  const participantsFingerprintRef = useRef('');
  const logsFingerprintRef = useRef('');

  const refreshLatestSharedData = useCallback(async () => {
    if (!accessToken || !settings.spreadsheetId || realtimeRefreshInFlightRef.current) {
      return;
    }

    realtimeRefreshInFlightRef.current = true;
    try {
      const [latestParticipants, latestLogs] = await Promise.all([
        readParticipants(accessToken, settings.spreadsheetId),
        readLogs(accessToken, settings.spreadsheetId),
      ]);

      const nextParticipantsFingerprint = JSON.stringify(latestParticipants);
      const nextLogsFingerprint = JSON.stringify(latestLogs);

      if (participantsFingerprintRef.current !== nextParticipantsFingerprint) {
        participantsFingerprintRef.current = nextParticipantsFingerprint;
        setParticipants(latestParticipants);
      }

      if (logsFingerprintRef.current !== nextLogsFingerprint) {
        logsFingerprintRef.current = nextLogsFingerprint;
        setLogs(latestLogs);
      }
    } catch (err) {
      console.warn('Realtime data refresh notice:', err);
    } finally {
      realtimeRefreshInFlightRef.current = false;
    }
  }, [accessToken, settings.spreadsheetId]);

  const scheduleRealtimeRefresh = useCallback(() => {
    if (realtimeRefreshTimerRef.current !== null) {
      window.clearTimeout(realtimeRefreshTimerRef.current);
    }

    realtimeRefreshTimerRef.current = window.setTimeout(() => {
      realtimeRefreshTimerRef.current = null;
      void refreshLatestSharedData();
    }, 180);
  }, [refreshLatestSharedData]);

  useEffect(() => {
    if (!accessToken || !settings.spreadsheetId || !adminRole) return;

    let cancelled = false;
    let reconnectAttempt = 0;

    const connect = () => {
      if (cancelled) return;

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const channel = encodeURIComponent(settings.spreadsheetId);
      const ws = new WebSocket(`${protocol}//${window.location.host}/api/realtime?channel=${channel}`);
      realtimeSocketRef.current = ws;

      ws.onopen = () => {
        reconnectAttempt = 0;
        void refreshLatestSharedData();
      };

      ws.onmessage = (event) => {
        try {
          const payload = JSON.parse(String(event.data));
          if (payload?.channel === settings.spreadsheetId || !payload?.channel) {
            scheduleRealtimeRefresh();
          }
        } catch {
          // Ignore malformed realtime frames.
        }
      };

      ws.onclose = () => {
        if (cancelled) return;
        realtimeSocketRef.current = null;
        reconnectAttempt += 1;
        const delay = Math.min(30000, 1000 * 2 ** Math.min(reconnectAttempt - 1, 5));
        if (realtimeReconnectTimerRef.current !== null) {
          window.clearTimeout(realtimeReconnectTimerRef.current);
        }
        realtimeReconnectTimerRef.current = window.setTimeout(() => {
          realtimeReconnectTimerRef.current = null;
          connect();
        }, delay);
      };

      ws.onerror = () => {
        // onclose handles reconnect.
      };
    };

    connect();

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        scheduleRealtimeRefresh();
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleVisibility);
      if (realtimeReconnectTimerRef.current !== null) {
        window.clearTimeout(realtimeReconnectTimerRef.current);
        realtimeReconnectTimerRef.current = null;
      }
      if (realtimeRefreshTimerRef.current !== null) {
        window.clearTimeout(realtimeRefreshTimerRef.current);
        realtimeRefreshTimerRef.current = null;
      }
      if (realtimeSocketRef.current) {
        realtimeSocketRef.current.close();
        realtimeSocketRef.current = null;
      }
    };
  }, [accessToken, settings.spreadsheetId, adminRole, refreshLatestSharedData, scheduleRealtimeRefresh]);

  // Initial shared snapshot after authentication/settings are available.
  useEffect(() => {
    if (accessToken && settings.spreadsheetId) {
      void refreshLatestSharedData();
    }
  }, [accessToken, settings.spreadsheetId, refreshLatestSharedData]);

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

    if (!adminRole) {
      return {
        success: false,
        message: 'Akses ditolak: Akun Anda belum terdaftar sebagai Panitia di Google Sheets ADMIN.',
        participant,
      };
    }

    const res = await performCheckIn(
      accessToken,
      settings.spreadsheetId,
      participant,
      user?.displayName || user?.email?.split('@')[0] || 'Panitia',
      adminRole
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
    if (!adminRole || (adminRole !== 'SUPER_ADMIN' && adminRole !== 'ADMIN')) {
      alert('Akses ditolak: Hanya SUPER_ADMIN dan ADMIN yang diizinkan membatalkan check-in.');
      return;
    }

    const updated = await undoCheckIn(
      accessToken,
      settings.spreadsheetId,
      participant,
      user?.displayName || 'Admin',
      adminRole,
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
    if (
      !adminRole ||
      (adminRole !== 'SUPER_ADMIN' && adminRole !== 'ADMIN' && adminRole !== 'FINANCE')
    ) {
      alert('Akses ditolak: Hanya SUPER_ADMIN, ADMIN, dan FINANCE yang diizinkan memperbarui pembayaran.');
      return;
    }

    const updated = await updatePaymentStatus(
      accessToken,
      settings.spreadsheetId,
      participant,
      newStatus,
      user?.displayName || 'Finance',
      adminRole,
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

  // Save Settings (SUPER_ADMIN only)
  const handleSaveSettings = async (newSettings: Partial<EventSettings>) => {
    if (adminRole !== 'SUPER_ADMIN') {
      alert('FORBIDDEN: Hanya SUPER_ADMIN yang memiliki wewenang mengubah konfigurasi sistem.');
      return;
    }
    const merged = { ...settings, ...newSettings };
    setSettings(merged);
    const targetSpreadsheetId = newSettings.spreadsheetId || settings.spreadsheetId;
    if (accessToken && targetSpreadsheetId) {
      await saveSettings(accessToken, targetSpreadsheetId, newSettings, adminRole);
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

  // Delete Single Participant (SUPER_ADMIN & ADMIN only)
  const handleDeleteParticipant = async (participant: Participant) => {
    if (!accessToken || !settings.spreadsheetId) return;
    if (!adminRole || (adminRole !== 'SUPER_ADMIN' && adminRole !== 'ADMIN')) {
      alert('Akses ditolak: Hanya SUPER_ADMIN dan ADMIN yang diizinkan menghapus peserta.');
      return;
    }
    const res = await deleteParticipant(
      accessToken,
      settings.spreadsheetId,
      participant,
      user?.displayName || 'Admin',
      adminRole
    );
    setParticipants((prev) => prev.filter((p) => p.id !== participant.id));
    if (participantDetail?.id === participant.id) {
      setParticipantDetail(null);
    }
    await refreshData();
    return res;
  };

  // Reset Entire Database (SUPER_ADMIN only)
  const handleResetAllData = async () => {
    if (!accessToken || !settings.spreadsheetId) return;
    if (adminRole !== 'SUPER_ADMIN') {
      alert('FORBIDDEN: Hanya SUPER_ADMIN yang memiliki wewenang me-reset database.');
      return;
    }
    const res = await resetAllData(
      accessToken,
      settings.spreadsheetId,
      user?.displayName || 'Super Admin',
      adminRole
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
    setAdminRole(null);
    setAuthDeniedReason(null);
    navigate('/');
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
        onRefreshAuth={() => refreshAuthorization(accessToken, settings.spreadsheetId)}
        isRefreshingAuth={isRefreshingAuth}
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

        {(currentRoute === '/scanner' || currentRoute === '/admin/scanner') &&
          (isRefreshingAuth ? (
            <div className="min-h-[60vh] flex items-center justify-center">
              <div className="rounded-2xl border border-slate-800 bg-slate-900/80 px-6 py-5 text-slate-200 shadow-xl">
                Memverifikasi akses panitia…
              </div>
            </div>
          ) : adminRole === 'SUPER_ADMIN' || adminRole === 'ADMIN' || adminRole === 'CHECKIN' ? (
            <ScannerPage
              participants={participants}
              adminRole={adminRole}
              adminName={user?.displayName || user?.email?.split('@')[0] || 'Panitia'}
              onExecuteCheckIn={handleExecuteCheckIn}
              onRefreshData={refreshData}
              navigate={navigate}
            />
          ) : (
            <AccessDenied
              email={user?.email}
              reason={
                authDeniedReason ||
                'Halaman Scanner Check-in hanya dapat diakses oleh Panitia (SUPER_ADMIN, ADMIN, atau CHECKIN).'
              }
              isRefreshingAuth={isRefreshingAuth}
              onRefreshAuth={() => refreshAuthorization(accessToken, settings.spreadsheetId)}
              onNavigateHome={() => navigate('/')}
              onLogout={handleLogout}
            />
          ))}

        {(currentRoute === '/payment' || currentRoute === '/admin/pembayaran') &&
          (isRefreshingAuth ? (
            <div className="min-h-[60vh] flex items-center justify-center">
              <div className="rounded-2xl border border-slate-800 bg-slate-900/80 px-6 py-5 text-slate-200 shadow-xl">
                Memverifikasi akses panitia…
              </div>
            </div>
          ) : adminRole === 'SUPER_ADMIN' || adminRole === 'ADMIN' || adminRole === 'FINANCE' ? (
            <PaymentPage
              participants={participants}
              adminRole={adminRole}
              adminName={user?.displayName || 'Finance'}
              onUpdatePayment={handleUpdatePayment}
              onRefreshData={refreshData}
            />
          ) : (
            <AccessDenied
              email={user?.email}
              reason={
                authDeniedReason ||
                'Halaman Verifikasi Pembayaran hanya dapat diakses oleh Panitia (SUPER_ADMIN, ADMIN, atau FINANCE).'
              }
              isRefreshingAuth={isRefreshingAuth}
              onRefreshAuth={() => refreshAuthorization(accessToken, settings.spreadsheetId)}
              onNavigateHome={() => navigate('/')}
              onLogout={handleLogout}
            />
          ))}

        {currentRoute.startsWith('/admin') &&
          currentRoute !== '/admin/scanner' &&
          currentRoute !== '/admin/pembayaran' &&
          (isRefreshingAuth ? (
            <div className="min-h-[60vh] flex items-center justify-center">
              <div className="rounded-2xl border border-slate-800 bg-slate-900/80 px-6 py-5 text-slate-200 shadow-xl">
                Memverifikasi akses panitia…
              </div>
            </div>
          ) : adminRole ? (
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
          ) : (
            <AccessDenied
              email={user?.email}
              reason={
                authDeniedReason ||
                'Panel Panitia hanya dapat diakses oleh akun yang terdaftar aktif di lembar Google Sheets ADMIN.'
              }
              isRefreshingAuth={isRefreshingAuth}
              onRefreshAuth={() => refreshAuthorization(accessToken, settings.spreadsheetId)}
              onNavigateHome={() => navigate('/')}
              onLogout={handleLogout}
            />
          ))}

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
          refreshAuthorization(token, settings.spreadsheetId, u);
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
