import React from 'react';
import { ShieldAlert, ArrowLeft, LogOut, HelpCircle, RefreshCw } from 'lucide-react';

interface AccessDeniedProps {
  email?: string | null;
  reason?: string | null;
  isRefreshingAuth?: boolean;
  onRefreshAuth?: () => Promise<any>;
  onNavigateHome: () => void;
  onLogout: () => void;
}

export const AccessDenied: React.FC<AccessDeniedProps> = ({
  email,
  reason,
  isRefreshingAuth = false,
  onRefreshAuth,
  onNavigateHome,
  onLogout,
}) => {
  return (
    <div className="min-h-[80vh] flex items-center justify-center p-4 bg-slate-950 text-slate-100">
      <div className="max-w-md w-full bg-slate-900 border border-rose-500/30 rounded-2xl p-6 sm:p-8 text-center shadow-2xl relative overflow-hidden">
        {/* Glowing aura */}
        <div className="absolute -top-12 -right-12 w-32 h-32 bg-rose-500/10 rounded-full blur-2xl pointer-events-none" />
        <div className="absolute -bottom-12 -left-12 w-32 h-32 bg-amber-500/10 rounded-full blur-2xl pointer-events-none" />

        <div className="w-16 h-16 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-400 flex items-center justify-center mx-auto mb-5 shadow-inner">
          <ShieldAlert className="w-8 h-8" />
        </div>

        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-500/10 border border-rose-500/20 text-rose-400 text-[11px] font-bold uppercase tracking-wider mb-3">
          <span>Akses Terbatas</span>
        </div>

        <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight mb-2">
          Akses Panitia Ditolak
        </h2>

        <p className="text-xs text-slate-300 leading-relaxed mb-4">
          Akun Google{' '}
          <span className="font-semibold text-white bg-slate-800 px-2 py-0.5 rounded border border-slate-700">
            {email || 'Pengguna'}
          </span>{' '}
          berhasil login, namun <strong className="text-rose-400">belum terdaftar sebagai Panitia</strong> di lembar Google Sheets ADMIN.
        </p>

        {reason && (
          <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3 text-xs text-slate-400 text-left mb-6 flex items-start gap-2.5">
            <HelpCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold text-slate-200">Keterangan:</span>
              <p className="mt-0.5 text-slate-300">{reason}</p>
            </div>
          </div>
        )}

        <div className="bg-slate-800/40 border border-slate-700/50 rounded-xl p-3 text-[11px] text-slate-400 text-left mb-6">
          <p className="font-semibold text-slate-300 mb-1">Sudah ditambahkan / diaktifkan oleh Super Admin?</p>
          <p>
            Jika Super Admin baru saja menambahkan atau mengaktifkan email Anda di lembar{' '}
            <code className="text-emerald-400 bg-slate-950 px-1 py-0.5 rounded">ADMIN</code>, klik tombol{' '}
            <strong className="text-white">"Segarkan Akun"</strong> di bawah untuk membaca status hak akses terbaru.
          </p>
        </div>

        {/* Primary Action: Refresh authorization */}
        {onRefreshAuth && (
          <button
            onClick={onRefreshAuth}
            disabled={isRefreshingAuth}
            className="w-full mb-3 inline-flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-500 disabled:bg-emerald-800 text-white font-bold py-2.5 px-4 rounded-xl text-xs transition-colors cursor-pointer shadow-lg shadow-emerald-900/30"
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshingAuth ? 'animate-spin' : ''}`} />
            <span>{isRefreshingAuth ? 'Memeriksa Hak Akses Terbaru...' : 'Segarkan Akun / Cek Ulang'}</span>
          </button>
        )}

        <div className="flex flex-col sm:flex-row gap-2.5">
          <button
            onClick={onNavigateHome}
            className="flex-1 inline-flex items-center justify-center gap-2 bg-slate-800 hover:bg-slate-700 text-white font-semibold py-2.5 px-4 rounded-xl text-xs transition-colors cursor-pointer border border-slate-700"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Ke Portal Peserta</span>
          </button>

          <button
            onClick={onLogout}
            className="inline-flex items-center justify-center gap-2 bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/30 font-semibold py-2.5 px-4 rounded-xl text-xs transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Ganti Akun</span>
          </button>
        </div>
      </div>
    </div>
  );
};
