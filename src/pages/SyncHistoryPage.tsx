import React, { useState } from 'react';
import {
  History,
  CheckCircle,
  AlertTriangle,
  XCircle,
  Clock,
  RefreshCw,
  Search,
  Filter,
  Eye,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { SyncHistoryItem, SyncStatus, AdminRole } from '../types';

interface SyncHistoryPageProps {
  history: SyncHistoryItem[];
  adminRole: AdminRole | null;
  adminName: string;
  onRefreshHistory: () => Promise<void>;
  onRetryFailed: () => Promise<void>;
  isRetrying?: boolean;
}

export const SyncHistoryPage: React.FC<SyncHistoryPageProps> = ({
  history,
  adminRole,
  adminName,
  onRefreshHistory,
  onRetryFailed,
  isRetrying = false,
}) => {
  const [filter, setFilter] = useState<'ALL' | SyncStatus>('ALL');
  const [search, setSearch] = useState('');
  const [selectedItem, setSelectedItem] = useState<SyncHistoryItem | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const filtered = history.filter((item) => {
    const matchesFilter = filter === 'ALL' || item.syncStatus === filter;
    const q = search.toLowerCase();
    const matchesSearch =
      !q ||
      item.responseId.toLowerCase().includes(q) ||
      item.registrationId.toLowerCase().includes(q) ||
      item.errorMessage.toLowerCase().includes(q) ||
      item.processedBy.toLowerCase().includes(q);
    return matchesFilter && matchesSearch;
  });

  const failedCount = history.filter((h) => h.syncStatus === 'FAILED').length;
  const successCount = history.filter((h) => h.syncStatus === 'SUCCESS').length;
  const skippedCount = history.filter((h) => h.syncStatus === 'SKIPPED').length;
  const dupCount = history.filter((h) => h.syncStatus === 'DUPLICATE').length;

  const canRetry = adminRole === 'SUPER_ADMIN' || adminRole === 'ADMIN';

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-[10px] uppercase font-bold tracking-widest px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                Sync Audit Sheet
              </span>
              <span className="text-xs text-slate-400">Sheet: SYNC_HISTORY</span>
            </div>
            <h1 className="text-2xl font-black text-white flex items-center gap-2.5">
              <History className="w-6 h-6 text-emerald-400" />
              <span>Riwayat Sinkronisasi Google Forms</span>
            </h1>
            <p className="text-xs text-slate-400 mt-1">
              Setiap response Google Form dilacak menggunakan <code className="text-emerald-400">responseId</code> unik untuk mencegah duplikasi.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canRetry && failedCount > 0 && (
              <button
                disabled={isRetrying}
                onClick={onRetryFailed}
                className="bg-amber-600 hover:bg-amber-500 text-white font-bold px-4 py-2 rounded-xl text-xs flex items-center gap-1.5 transition-all active:scale-95 shadow cursor-pointer disabled:opacity-50"
              >
                <RotateCcw className={`w-3.5 h-3.5 ${isRetrying ? 'animate-spin' : ''}`} />
                <span>{isRetrying ? 'Memproses Ulang...' : `Retry ${failedCount} Gagal`}</span>
              </button>
            )}

            <button
              disabled={isRefreshing}
              onClick={async () => {
                setIsRefreshing(true);
                await onRefreshHistory();
                setIsRefreshing(false);
              }}
              className="bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 font-medium px-3.5 py-2 rounded-xl text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>Refresh History</span>
            </button>
          </div>
        </div>

        {/* Stats Row */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
            <span className="text-slate-400 text-xs block mb-1">Berhasil Disinkron</span>
            <span className="text-2xl font-black text-emerald-400">{successCount}</span>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
            <span className="text-slate-400 text-xs block mb-1">Sudah Pernah Sync (Skipped)</span>
            <span className="text-2xl font-black text-slate-300">{skippedCount}</span>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
            <span className="text-slate-400 text-xs block mb-1">Duplikat Terdeteksi</span>
            <span className="text-2xl font-black text-blue-400">{dupCount}</span>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
            <span className="text-slate-400 text-xs block mb-1">Gagal Diproses</span>
            <span className="text-2xl font-black text-rose-400">{failedCount}</span>
          </div>
        </div>

        {/* Filter and Search Bar */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 mb-6 flex flex-col md:flex-row gap-3 items-center justify-between shadow-lg">
          <div className="flex flex-wrap gap-1.5 w-full md:w-auto">
            {(['ALL', 'SUCCESS', 'SKIPPED', 'DUPLICATE', 'FAILED'] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setFilter(tab)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                  filter === tab
                    ? 'bg-emerald-500 text-slate-950 font-bold'
                    : 'bg-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          <div className="relative w-full md:w-64">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari Response ID / ID Peserta..."
              className="w-full pl-9 pr-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
            />
          </div>
        </div>

        {/* History Table */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950/80 text-slate-400 border-b border-slate-800 text-[11px] uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-4">Waktu Sync</th>
                  <th className="py-3 px-4">Response ID (Forms)</th>
                  <th className="py-3 px-4">Registration ID</th>
                  <th className="py-3 px-4">Status Sync</th>
                  <th className="py-3 px-4">Durasi</th>
                  <th className="py-3 px-4">Petugas</th>
                  <th className="py-3 px-4 text-right">Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-500 text-xs">
                      Belum ada riwayat sinkronisasi yang sesuai.
                    </td>
                  </tr>
                ) : (
                  filtered.map((item, idx) => (
                    <tr
                      key={idx}
                      onClick={() => setSelectedItem(item)}
                      className="hover:bg-slate-800/30 transition-colors cursor-pointer"
                    >
                      <td className="py-3 px-4 font-mono text-slate-400 text-[11px]">
                        {item.syncTime ? new Date(item.syncTime).toLocaleString('id-ID') : '-'}
                      </td>
                      <td className="py-3 px-4 font-mono text-white text-[11px] truncate max-w-[140px]">
                        {item.responseId}
                      </td>
                      <td className="py-3 px-4 font-mono font-bold text-emerald-400">
                        {item.registrationId !== '-' ? item.registrationId : '-'}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${
                            item.syncStatus === 'SUCCESS'
                              ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                              : item.syncStatus === 'SKIPPED'
                              ? 'bg-slate-800 text-slate-300 border border-slate-700'
                              : item.syncStatus === 'DUPLICATE'
                              ? 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                              : 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                          }`}
                        >
                          {item.syncStatus}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-400 text-[11px]">
                        {item.processingDuration || '-'}
                      </td>
                      <td className="py-3 px-4 text-slate-300">{item.processedBy}</td>
                      <td className="py-3 px-4 text-right">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedItem(item);
                          }}
                          className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Detail Modal */}
        {selectedItem && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in">
            <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-lg p-6 shadow-2xl relative text-slate-100">
              <div className="flex items-center justify-between pb-3 border-b border-slate-800 mb-4">
                <div>
                  <h3 className="font-bold text-white text-base">Detail Riwayat Sinkronisasi</h3>
                  <span className="font-mono text-xs text-slate-400">Sync ID: {selectedItem.syncId}</span>
                </div>
                <button
                  onClick={() => setSelectedItem(null)}
                  className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                >
                  ✕
                </button>
              </div>

              <div className="space-y-2.5 text-xs bg-slate-950 p-4 rounded-2xl border border-slate-800 mb-5">
                <div className="flex justify-between">
                  <span className="text-slate-400">Status Sinkronisasi:</span>
                  <span className="font-bold text-emerald-400">{selectedItem.syncStatus}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Google Form Response ID:</span>
                  <span className="font-mono text-white">{selectedItem.responseId}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Registration ID:</span>
                  <span className="font-mono font-bold text-emerald-400">{selectedItem.registrationId}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Waktu Respon Masuk:</span>
                  <span className="text-slate-300">
                    {selectedItem.responseCreateTime ? new Date(selectedItem.responseCreateTime).toLocaleString('id-ID') : '-'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Waktu Sinkronisasi:</span>
                  <span className="text-slate-300">
                    {selectedItem.syncTime ? new Date(selectedItem.syncTime).toLocaleString('id-ID') : '-'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Durasi Pemrosesan:</span>
                  <span className="font-mono text-slate-300">{selectedItem.processingDuration}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Diproses Oleh:</span>
                  <span className="text-slate-300">{selectedItem.processedBy}</span>
                </div>
                {selectedItem.errorCode && (
                  <div className="flex justify-between text-rose-400 pt-2 border-t border-slate-800">
                    <span>Error Code:</span>
                    <span className="font-mono font-bold">{selectedItem.errorCode}</span>
                  </div>
                )}
                {selectedItem.errorMessage && (
                  <div className="pt-2 border-t border-slate-800 text-slate-300">
                    <span className="text-slate-400 block mb-1">Pesan / Keterangan:</span>
                    <p className="bg-slate-900 p-2.5 rounded-xl font-mono text-[11px] text-slate-200">
                      {selectedItem.errorMessage}
                    </p>
                  </div>
                )}
              </div>

              <div className="flex justify-end">
                <button
                  onClick={() => setSelectedItem(null)}
                  className="bg-slate-800 hover:bg-slate-700 text-slate-200 px-5 py-2.5 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
