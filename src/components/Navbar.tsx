import React, { useState } from 'react';
import { User } from 'firebase/auth';
import {
  QrCode,
  FileSpreadsheet,
  ScanLine,
  Search,
  ShieldCheck,
  CreditCard,
  LogOut,
  ExternalLink,
  Users,
  History,
  Settings,
  ArrowRight,
  Menu,
  X,
  FileText,
  Activity,
  RefreshCw,
} from 'lucide-react';
import { AdminRole } from '../types';

interface NavbarProps {
  currentRoute: string;
  navigate: (route: string) => void;
  user: User | null;
  adminRole: AdminRole | null;
  onOpenLogin: () => void;
  onLogout: () => void;
  onRefreshAuth?: () => Promise<any>;
  isRefreshingAuth?: boolean;
  eventName: string;
  formUrl: string;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentRoute,
  navigate,
  user,
  adminRole,
  onOpenLogin,
  onLogout,
  onRefreshAuth,
  isRefreshingAuth = false,
  eventName,
  formUrl,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const isAdminArea = currentRoute.startsWith('/admin');

  return (
    <header className="sticky top-0 z-40 bg-slate-900 border-b border-slate-800 text-white shadow-md">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Logo & Brand */}
          <div
            onClick={() => navigate(isAdminArea ? '/admin' : '/')}
            className="flex items-center gap-3 cursor-pointer group select-none"
          >
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-emerald-500 to-teal-400 flex items-center justify-center shadow-lg shadow-teal-500/20 group-hover:scale-105 transition-transform">
              <QrCode className="w-6 h-6 text-slate-950" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-lg tracking-tight bg-gradient-to-r from-white via-slate-100 to-slate-300 bg-clip-text text-transparent">
                  EventQR
                </span>
                <span
                  className={`text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full border ${
                    isAdminArea
                      ? 'bg-purple-500/20 text-purple-300 border-purple-500/30'
                      : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                  }`}
                >
                  {isAdminArea ? 'Panel Panitia' : 'Portal Peserta'}
                </span>
              </div>
              <p className="text-xs text-slate-400 truncate max-w-[180px] sm:max-w-[280px]">
                {eventName || 'Sistem Pendaftaran Acara'}
              </p>
            </div>
          </div>

          {/* ==================================================== */}
          {/* NAVIGATION LINKS (SEPARATED RESPONDER VS ADMIN)     */}
          {/* ==================================================== */}
          <nav className="hidden lg:flex items-center gap-1">
            {!isAdminArea ? (
              /* RESPONDER NAVIGATION */
              <>
                <button
                  onClick={() => navigate('/')}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                    currentRoute === '/'
                      ? 'bg-slate-800 text-emerald-400'
                      : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'
                  }`}
                >
                  Beranda
                </button>

                <button
                  onClick={() => navigate('/daftar')}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer ${
                    currentRoute === '/daftar'
                      ? 'bg-slate-800 text-emerald-400'
                      : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'
                  }`}
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Daftar Form</span>
                </button>

                <button
                  onClick={() => navigate('/cek-tiket')}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer ${
                    currentRoute === '/cek-tiket'
                      ? 'bg-slate-800 text-emerald-400'
                      : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'
                  }`}
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>Cek Tiket / QR</span>
                </button>
              </>
            ) : (
              /* ADMIN NAVIGATION */
              <>
                <button
                  onClick={() => navigate('/admin')}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                    currentRoute === '/admin'
                      ? 'bg-emerald-500 text-slate-950 font-bold'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  Dashboard
                </button>

                <button
                  onClick={() => navigate('/admin/peserta')}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                    currentRoute === '/admin/peserta'
                      ? 'bg-emerald-500 text-slate-950 font-bold'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  Peserta
                </button>

                {(adminRole === 'SUPER_ADMIN' || adminRole === 'ADMIN' || adminRole === 'CHECKIN') && (
                  <button
                    onClick={() => navigate('/admin/scanner')}
                    className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold transition-colors flex items-center gap-1 cursor-pointer ${
                      currentRoute === '/admin/scanner'
                        ? 'bg-emerald-500 text-slate-950 font-bold'
                        : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    <ScanLine className="w-3.5 h-3.5" />
                    <span>Scan QR</span>
                  </button>
                )}

                {(adminRole === 'SUPER_ADMIN' || adminRole === 'ADMIN' || adminRole === 'FINANCE') && (
                  <button
                    onClick={() => navigate('/admin/pembayaran')}
                    className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold transition-colors flex items-center gap-1 cursor-pointer ${
                      currentRoute === '/admin/pembayaran'
                        ? 'bg-emerald-500 text-slate-950 font-bold'
                        : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    <CreditCard className="w-3.5 h-3.5" />
                    <span>Pembayaran</span>
                  </button>
                )}

                {(adminRole === 'SUPER_ADMIN' || adminRole === 'ADMIN') && (
                  <button
                    onClick={() => navigate('/admin/sync')}
                    className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                      currentRoute === '/admin/sync'
                        ? 'bg-emerald-500 text-slate-950 font-bold'
                        : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    Sinkronisasi
                  </button>
                )}

                {(adminRole === 'SUPER_ADMIN' || adminRole === 'ADMIN' || adminRole === 'FINANCE') && (
                  <button
                    onClick={() => navigate('/admin/sync-history')}
                    className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold transition-colors flex items-center gap-1 cursor-pointer ${
                      currentRoute === '/admin/sync-history'
                        ? 'bg-emerald-500 text-slate-950 font-bold'
                        : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    <History className="w-3.5 h-3.5" />
                    <span>Sync History</span>
                  </button>
                )}

                {(adminRole === 'SUPER_ADMIN' || adminRole === 'ADMIN') && (
                  <button
                    onClick={() => navigate('/admin/log')}
                    className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                      currentRoute === '/admin/log'
                        ? 'bg-emerald-500 text-slate-950 font-bold'
                        : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    Log
                  </button>
                )}

                {adminRole === 'SUPER_ADMIN' && (
                  <button
                    onClick={() => navigate('/admin/admins')}
                    className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold transition-colors flex items-center gap-1 cursor-pointer ${
                      currentRoute === '/admin/admins'
                        ? 'bg-emerald-500 text-slate-950 font-bold'
                        : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    <Users className="w-3.5 h-3.5" />
                    <span>Kelola Admin</span>
                  </button>
                )}

                {adminRole === 'SUPER_ADMIN' && (
                  <button
                    onClick={() => navigate('/admin/settings')}
                    className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold transition-colors flex items-center gap-1 cursor-pointer ${
                      currentRoute === '/admin/settings'
                        ? 'bg-emerald-500 text-slate-950 font-bold'
                        : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    <Settings className="w-3.5 h-3.5" />
                    <span>Pengaturan</span>
                  </button>
                )}
              </>
            )}
          </nav>

          {/* User Auth Section & Switcher */}
          <div className="flex items-center gap-2.5">
            {/* Mode Switcher Button (Only for authorized Panitia/Admin) */}
            {user && adminRole && (
              <button
                onClick={() => navigate(isAdminArea ? '/' : '/admin')}
                className="hidden sm:inline-flex items-center gap-1 text-[11px] font-bold px-3 py-1.5 rounded-xl border border-slate-700 bg-slate-800/80 hover:bg-slate-700 text-slate-200 transition-colors cursor-pointer"
              >
                <span>{isAdminArea ? 'Ke Area Peserta' : 'Buka Panel Admin'}</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            )}

            {user ? (
              <div className="flex items-center gap-2.5 bg-slate-800/80 pl-2.5 pr-1.5 py-1.5 rounded-xl border border-slate-700/60">
                <div className="flex flex-col text-right">
                  <span className="text-xs font-semibold text-slate-100 max-w-[120px] truncate">
                    {user.displayName || user.email?.split('@')[0]}
                  </span>
                  <div className="flex items-center gap-1">
                    <span
                      className={`text-[10px] font-bold tracking-tight ${
                        adminRole ? 'text-emerald-400' : 'text-slate-400'
                      }`}
                    >
                      {adminRole || 'BUKAN PANITIA'}
                    </span>
                    {onRefreshAuth && (
                      <button
                        onClick={onRefreshAuth}
                        disabled={isRefreshingAuth}
                        title="Segarkan Hak Akses Akun"
                        className="p-0.5 rounded text-slate-400 hover:text-emerald-400 transition-colors cursor-pointer"
                      >
                        <RefreshCw
                          className={`w-2.5 h-2.5 ${
                            isRefreshingAuth ? 'animate-spin text-emerald-400' : ''
                          }`}
                        />
                      </button>
                    )}
                  </div>
                </div>
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || 'Admin'}
                    className={`w-8 h-8 rounded-full border object-cover ${
                      adminRole ? 'border-emerald-500/40' : 'border-slate-600'
                    }`}
                  />
                ) : (
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold ${
                      adminRole
                        ? 'bg-emerald-600/30 text-emerald-300'
                        : 'bg-slate-700 text-slate-300'
                    }`}
                  >
                    {(user.displayName?.[0] || user.email?.[0] || 'U').toUpperCase()}
                  </div>
                )}
                <button
                  onClick={onLogout}
                  title="Logout"
                  className="p-1.5 hover:bg-slate-700 rounded-lg text-slate-400 hover:text-rose-400 transition-colors cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button
                onClick={onOpenLogin}
                className="flex items-center gap-2 bg-white hover:bg-slate-100 text-slate-900 px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-bold transition-all shadow-md active:scale-95 cursor-pointer"
              >
                <span>Masuk Panitia</span>
              </button>
            )}

            {/* Mobile Menu Toggle Button */}
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="lg:hidden p-2 rounded-xl bg-slate-800 text-slate-300 hover:text-white"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Dropdown Menu */}
        {mobileMenuOpen && (
          <div className="lg:hidden py-3 border-t border-slate-800 space-y-1 text-xs">
            {!isAdminArea ? (
              <>
                <button
                  onClick={() => {
                    navigate('/');
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full text-left py-2 px-3 rounded-lg ${
                    currentRoute === '/' ? 'bg-slate-800 text-emerald-400 font-bold' : 'text-slate-300'
                  }`}
                >
                  Beranda
                </button>
                <button
                  onClick={() => {
                    navigate('/daftar');
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full text-left py-2 px-3 rounded-lg ${
                    currentRoute === '/daftar' ? 'bg-slate-800 text-emerald-400 font-bold' : 'text-slate-300'
                  }`}
                >
                  Daftar Form
                </button>
                <button
                  onClick={() => {
                    navigate('/cek-tiket');
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full text-left py-2 px-3 rounded-lg ${
                    currentRoute === '/cek-tiket' ? 'bg-slate-800 text-emerald-400 font-bold' : 'text-slate-300'
                  }`}
                >
                  Cek Tiket / QR
                </button>
                {user && adminRole && (
                  <button
                    onClick={() => {
                      navigate('/admin');
                      setMobileMenuOpen(false);
                    }}
                    className="w-full text-left py-2 px-3 rounded-lg bg-emerald-500/10 text-emerald-400 font-bold"
                  >
                    Buka Panel Admin →
                  </button>
                )}
                {user && !adminRole && onRefreshAuth && (
                  <button
                    onClick={async () => {
                      await onRefreshAuth();
                      setMobileMenuOpen(false);
                    }}
                    disabled={isRefreshingAuth}
                    className="w-full text-left py-2 px-3 rounded-lg bg-emerald-500/10 text-emerald-400 font-bold flex items-center justify-between"
                  >
                    <span>Segarkan Hak Akses Akun</span>
                    <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingAuth ? 'animate-spin' : ''}`} />
                  </button>
                )}
              </>
            ) : (
              <>
                <button
                  onClick={() => {
                    navigate('/admin');
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full text-left py-2 px-3 rounded-lg ${
                    currentRoute === '/admin' ? 'bg-emerald-500 text-slate-950 font-bold' : 'text-slate-300'
                  }`}
                >
                  Dashboard
                </button>
                <button
                  onClick={() => {
                    navigate('/admin/peserta');
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full text-left py-2 px-3 rounded-lg ${
                    currentRoute === '/admin/peserta' ? 'bg-emerald-500 text-slate-950 font-bold' : 'text-slate-300'
                  }`}
                >
                  Peserta
                </button>
                <button
                  onClick={() => {
                    navigate('/admin/scanner');
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full text-left py-2 px-3 rounded-lg ${
                    currentRoute === '/admin/scanner' ? 'bg-emerald-500 text-slate-950 font-bold' : 'text-slate-300'
                  }`}
                >
                  Scan QR
                </button>
                <button
                  onClick={() => {
                    navigate('/admin/pembayaran');
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full text-left py-2 px-3 rounded-lg ${
                    currentRoute === '/admin/pembayaran' ? 'bg-emerald-500 text-slate-950 font-bold' : 'text-slate-300'
                  }`}
                >
                  Pembayaran
                </button>
                <button
                  onClick={() => {
                    navigate('/admin/sync');
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full text-left py-2 px-3 rounded-lg ${
                    currentRoute === '/admin/sync' ? 'bg-emerald-500 text-slate-950 font-bold' : 'text-slate-300'
                  }`}
                >
                  Sinkronisasi
                </button>
                <button
                  onClick={() => {
                    navigate('/admin/sync-history');
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full text-left py-2 px-3 rounded-lg ${
                    currentRoute === '/admin/sync-history' ? 'bg-emerald-500 text-slate-950 font-bold' : 'text-slate-300'
                  }`}
                >
                  Sync History
                </button>
                <button
                  onClick={() => {
                    navigate('/admin/log');
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full text-left py-2 px-3 rounded-lg ${
                    currentRoute === '/admin/log' ? 'bg-emerald-500 text-slate-950 font-bold' : 'text-slate-300'
                  }`}
                >
                  Log
                </button>
                {adminRole === 'SUPER_ADMIN' && (
                  <>
                    <button
                      onClick={() => {
                        navigate('/admin/admins');
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full text-left py-2 px-3 rounded-lg ${
                        currentRoute === '/admin/admins' ? 'bg-emerald-500 text-slate-950 font-bold' : 'text-slate-300'
                      }`}
                    >
                      Kelola Admin
                    </button>
                    <button
                      onClick={() => {
                        navigate('/admin/settings');
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full text-left py-2 px-3 rounded-lg ${
                        currentRoute === '/admin/settings' ? 'bg-emerald-500 text-slate-950 font-bold' : 'text-slate-300'
                      }`}
                    >
                      Pengaturan
                    </button>
                  </>
                )}
                <button
                  onClick={() => {
                    navigate('/');
                    setMobileMenuOpen(false);
                  }}
                  className="w-full text-left py-2 px-3 rounded-lg bg-slate-800 text-slate-300 font-bold"
                >
                  ← Ke Area Peserta
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </header>
  );
};
