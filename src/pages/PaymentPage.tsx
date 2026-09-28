import React, { useState } from 'react';
import {
  CreditCard,
  CheckCircle,
  XCircle,
  ExternalLink,
  Search,
  ShieldAlert,
  Eye,
  FileImage,
  Sparkles,
} from 'lucide-react';
import { Participant, AdminRole, PaymentStatus } from '../types';

interface PaymentPageProps {
  participants: Participant[];
  adminRole: AdminRole | null;
  adminName: string;
  onUpdatePayment: (p: Participant, status: PaymentStatus, notes?: string) => Promise<void>;
  onRefreshData?: () => Promise<void>;
}

export const PaymentPage: React.FC<PaymentPageProps> = ({
  participants,
  adminRole,
  adminName,
  onUpdatePayment,
  onRefreshData,
}) => {
  const [filter, setFilter] = useState<'ALL' | 'MENUNGGU VERIFIKASI' | 'LUNAS' | 'DITOLAK'>('ALL');
  const [search, setSearch] = useState('');
  const [selectedProof, setSelectedProof] = useState<{ url: string; participant: Participant } | null>(null);
  const [processingId, setProcessingId] = useState<string | null>(null);

  // Role validation: CHECKIN is NOT allowed to verify payments
  const hasFinanceAccess =
    adminRole === 'SUPER_ADMIN' || adminRole === 'ADMIN' || adminRole === 'FINANCE';

  if (!hasFinanceAccess) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-8 max-w-md text-center">
          <ShieldAlert className="w-12 h-12 text-rose-400 mx-auto mb-3" />
          <h2 className="text-xl font-bold text-white mb-2">Akses Dibatasi (Finance Only)</h2>
          <p className="text-xs text-slate-400 leading-relaxed">
            Peran akun Anda saat ini adalah <span className="text-emerald-400 font-semibold">{adminRole || 'GUEST'}</span>. Hanya peran SUPER_ADMIN, ADMIN, atau FINANCE yang memiliki hak akses verifikasi pembayaran.
          </p>
        </div>
      </div>
    );
  }

  const filtered = participants
    .filter((p) => {
      const matchesFilter = filter === 'ALL' || p.paymentStatus === filter;
      const q = search.toLowerCase();
      const matchesSearch =
        !q ||
        p.id.toLowerCase().includes(q) ||
        p.fullName.toLowerCase().includes(q) ||
        p.className.toLowerCase().includes(q) ||
        p.whatsapp.toLowerCase().includes(q);
      return matchesFilter && matchesSearch;
    })
    .sort((a, b) => {
      const timeA = a.timestamp ? new Date(a.timestamp).getTime() : 0;
      const timeB = b.timestamp ? new Date(b.timestamp).getTime() : 0;
      if (timeB !== timeA) return timeB - timeA;
      return b.id.localeCompare(a.id, undefined, { numeric: true });
    });

  const handleAction = async (p: Participant, status: PaymentStatus) => {
    setProcessingId(p.id);
    try {
      await onUpdatePayment(p, status);
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="text-2xl font-black text-white flex items-center gap-2.5">
              <CreditCard className="w-6 h-6 text-emerald-400" />
              <span>Verifikasi Pembayaran Peserta</span>
            </h1>
            <p className="text-xs text-slate-400 mt-1">
              Petugas Finance: <span className="text-emerald-400 font-semibold">{adminName}</span> ({adminRole})
            </p>
          </div>

          {onRefreshData && (
            <button
              onClick={onRefreshData}
              className="text-xs bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800 px-3.5 py-2 rounded-xl transition-colors self-start sm:self-auto cursor-pointer"
            >
              Refresh Data Sheets
            </button>
          )}
        </div>

        {/* Filters and Search */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 mb-6 flex flex-col md:flex-row gap-3 items-center justify-between shadow-lg">
          <div className="flex flex-wrap gap-1.5 w-full md:w-auto">
            {(['ALL', 'MENUNGGU VERIFIKASI', 'LUNAS', 'DITOLAK'] as const).map((tab) => (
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
              placeholder="Cari ID / Nama / Kelas / WhatsApp..."
              className="w-full pl-9 pr-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
            />
          </div>
        </div>

        {/* Payment Table */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950/80 text-slate-400 border-b border-slate-800 text-[11px] uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-4">ID & Timestamp</th>
                  <th className="py-3 px-4">Nama & Kelas</th>
                  <th className="py-3 px-4">WhatsApp</th>
                  <th className="py-3 px-4">Jumlah & Total</th>
                  <th className="py-3 px-4">Bukti Transfer</th>
                  <th className="py-3 px-4">Status & QR</th>
                  <th className="py-3 px-4 text-right">Aksi Finance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-500 text-xs">
                      Tidak ada data pendaftaran yang sesuai filter.
                    </td>
                  </tr>
                ) : (
                  filtered.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-800/30 transition-colors">
                      <td className="py-3 px-4">
                        <span className="font-mono font-bold text-white block">{p.id}</span>
                        <span className="text-[10px] text-slate-500">
                          {p.timestamp ? new Date(p.timestamp).toLocaleDateString('id-ID') : '-'}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <span className="font-semibold text-white block">{p.fullName}</span>
                        <span className="text-slate-400 text-[11px]">Kelas: {p.className}</span>
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-300">
                        {p.whatsapp || '-'}
                      </td>
                      <td className="py-3 px-4">
                        <span className="font-bold text-emerald-400 block">
                          Rp {p.totalPayment.toLocaleString('id-ID')}
                        </span>
                        <span className="text-slate-400 text-[10px]">
                          {p.photoCount} lembar @ Rp {p.pricePerPhoto.toLocaleString('id-ID')}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        {p.paymentProof ? (
                          p.paymentProof.startsWith('http') ? (
                            <div className="flex items-center gap-1.5">
                              <button
                                onClick={() => setSelectedProof({ url: p.paymentProof, participant: p })}
                                className="inline-flex items-center gap-1 text-[11px] text-emerald-400 hover:text-emerald-300 bg-emerald-500/10 hover:bg-emerald-500/20 px-2 py-1 rounded-lg border border-emerald-500/20 transition-colors cursor-pointer"
                              >
                                <Eye className="w-3 h-3" />
                                <span>Lihat Bukti</span>
                              </button>
                              <a
                                href={p.paymentProof}
                                target="_blank"
                                rel="noreferrer"
                                className="text-slate-400 hover:text-white p-1"
                                title="Buka tautan asli di tab baru"
                              >
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            </div>
                          ) : (
                            <span className="font-mono text-slate-400 truncate max-w-[120px] block" title={p.paymentProof}>
                              {p.paymentProof}
                            </span>
                          )
                        ) : (
                          <span className="text-slate-500 italic text-[11px]">Belum upload</span>
                        )}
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
                        <span className="block text-[10px] text-slate-500 mt-0.5">
                          QR: {p.qrStatus}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {p.paymentStatus !== 'LUNAS' && (
                            <button
                              disabled={processingId === p.id}
                              onClick={() => handleAction(p, 'LUNAS')}
                              className="inline-flex items-center gap-1 bg-emerald-600 hover:bg-emerald-500 text-white px-2.5 py-1 rounded-lg font-medium text-[11px] transition-colors cursor-pointer disabled:opacity-50"
                            >
                              <CheckCircle className="w-3.5 h-3.5" />
                              <span>Setujui</span>
                            </button>
                          )}
                          {p.paymentStatus !== 'DITOLAK' && (
                            <button
                              disabled={processingId === p.id}
                              onClick={() => handleAction(p, 'DITOLAK')}
                              className="inline-flex items-center gap-1 bg-rose-600/80 hover:bg-rose-500 text-white px-2.5 py-1 rounded-lg font-medium text-[11px] transition-colors cursor-pointer disabled:opacity-50"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>Tolak</span>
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

        {/* Modal Preview Bukti Transfer */}
        {selectedProof && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in">
            <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-lg p-6 shadow-2xl relative text-slate-100">
              <div className="flex items-center justify-between pb-3 border-b border-slate-800 mb-4">
                <div>
                  <h3 className="font-bold text-white text-sm">Bukti Transfer Pembayaran</h3>
                  <span className="font-mono text-xs text-slate-400">
                    {selectedProof.participant.id} - {selectedProof.participant.fullName} ({selectedProof.participant.className})
                  </span>
                </div>
                <button
                  onClick={() => setSelectedProof(null)}
                  className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
                >
                  ✕
                </button>
              </div>

              <div className="bg-black rounded-2xl overflow-hidden max-h-[60vh] flex items-center justify-center p-2 mb-4 border border-slate-800">
                {selectedProof.url.match(/\.(jpeg|jpg|gif|png|webp)($|\?)/i) || selectedProof.url.includes('drive.google.com') ? (
                  <img
                    src={selectedProof.url}
                    alt="Bukti Transfer"
                    className="max-h-[55vh] object-contain rounded-xl"
                    onError={(e) => {
                      (e.target as any).style.display = 'none';
                    }}
                  />
                ) : (
                  <div className="p-8 text-center text-slate-400 text-xs">
                    <FileImage className="w-12 h-12 mx-auto mb-2 text-slate-600" />
                    <p className="mb-2">Tautan bukti transfer berupa file eksternal.</p>
                    <a
                      href={selectedProof.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white px-3 py-1.5 rounded-xl font-semibold text-xs"
                    >
                      <span>Buka File di Tab Baru</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between text-xs">
                <div>
                  <span className="text-slate-400 block text-[11px]">Total Tagihan:</span>
                  <span className="font-bold text-emerald-400 text-sm">
                    Rp {selectedProof.participant.totalPayment.toLocaleString('id-ID')}
                  </span>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => {
                      handleAction(selectedProof.participant, 'LUNAS');
                      setSelectedProof(null);
                    }}
                    className="bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2 rounded-xl font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <CheckCircle className="w-4 h-4" />
                    <span>Konfirmasi LUNAS</span>
                  </button>
                  <button
                    onClick={() => {
                      handleAction(selectedProof.participant, 'DITOLAK');
                      setSelectedProof(null);
                    }}
                    className="bg-rose-600 hover:bg-rose-500 text-white px-3 py-2 rounded-xl font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <XCircle className="w-4 h-4" />
                    <span>Tolak</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
