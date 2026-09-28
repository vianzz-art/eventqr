import React, { useState, useEffect } from 'react';
import {
  Search,
  Download,
  Copy,
  Check,
  QrCode,
  ShieldCheck,
  AlertCircle,
  Clock,
  Sparkles,
  Printer,
  FileCheck,
} from 'lucide-react';
import { Participant, PublicTicket } from '../types';
import { generateQrDataUrl, downloadQrPng } from '../services/qrService';

interface LookupPageProps {
  participants?: Participant[];
  eventName: string;
  onRefreshData?: () => Promise<void>;
  isPublic?: boolean;
}

export const LookupPage: React.FC<LookupPageProps> = ({
  participants = [],
  eventName,
  onRefreshData,
  isPublic = false,
}) => {
  const [query, setQuery] = useState('');
  const [searched, setSearched] = useState(false);
  const [selectedTicket, setSelectedTicket] = useState<PublicTicket | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  // Check URL query parameters on load e.g. /cek-tiket?id=PHOTO-001
  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const idParam = urlParams.get('id');
    if (idParam) {
      setQuery(idParam);
      handleSearch(idParam);
    }
  }, [participants]);

  const handleSearch = async (customQuery?: string) => {
    const q = (customQuery || query).trim();
    if (!q) return;

    setSearched(true);
    setSearchError(null);
    setIsSearching(true);
    const cleanQ = q.toUpperCase();

    try {
      // 1. First try secure public endpoint: /api/public/ticket/:id
      const res = await fetch(`/api/public/ticket/${encodeURIComponent(cleanQ)}`);
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.ticket) {
          setSelectedTicket(data.ticket);
          const url = await generateQrDataUrl(data.ticket.id);
          setQrDataUrl(url);
          setIsSearching(false);
          return;
        }
      }

      // 2. If client has local participants array, fallback search
      if (participants.length > 0) {
        const found = participants.find(
          (p) =>
            p.id.toUpperCase() === cleanQ ||
            p.qrToken.toUpperCase() === cleanQ ||
            p.fullName.toLowerCase().includes(q.toLowerCase())
        );

        if (found) {
          const sanitized: PublicTicket = {
            id: found.id,
            fullName: found.fullName,
            className: found.className,
            photoCount: found.photoCount,
            totalPayment: found.totalPayment,
            paymentStatus: found.paymentStatus,
            qrStatus: found.qrStatus,
            qrToken: found.qrToken,
            usedTime: found.usedTime,
          };
          setSelectedTicket(sanitized);
          const url = await generateQrDataUrl(found.id);
          setQrDataUrl(url);
          setIsSearching(false);
          return;
        }
      }

      setSelectedTicket(null);
      setQrDataUrl('');
      setSearchError('Tiket pendaftaran tidak ditemukan. Pastikan Registration ID sesuai (contoh: PHOTO-001).');
    } catch (err: any) {
      setSelectedTicket(null);
      setQrDataUrl('');
      setSearchError(err?.message || 'Gagal mencari tiket pendaftaran.');
    } finally {
      setIsSearching(false);
    }
  };

  const handleCopyId = () => {
    if (selectedTicket) {
      navigator.clipboard.writeText(selectedTicket.id);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleDownloadQr = () => {
    if (selectedTicket && qrDataUrl) {
      downloadQrPng(qrDataUrl, `${selectedTicket.id}.png`);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-2xl mx-auto">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-semibold mb-3">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Portal Peserta Resmi</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white">
            Cek Tiket & Unduh QR Code
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-2">
            Masukkan Registration ID (contoh: PHOTO-001) yang Anda dapatkan setelah pendaftaran untuk melihat status dan tiket QR.
          </p>
        </div>

        {/* Search Input Box */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xl mb-8">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSearch();
            }}
            className="flex flex-col sm:flex-row gap-2"
          >
            <div className="relative flex-1">
              <Search className="w-5 h-5 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Masukkan Registration ID (contoh: PHOTO-001)..."
                className="w-full pl-11 pr-4 py-3 bg-slate-950 border border-slate-700/80 rounded-xl text-white placeholder-slate-500 text-sm focus:outline-none focus:border-emerald-500 transition-colors uppercase font-mono"
              />
            </div>
            <button
              type="submit"
              disabled={isSearching}
              className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold px-6 py-3 rounded-xl transition-all active:scale-95 shadow-lg shadow-emerald-500/20 text-sm cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Search className="w-4 h-4" />
              <span>{isSearching ? 'Mencari...' : 'Cari Tiket'}</span>
            </button>
          </form>

          {onRefreshData && (
            <div className="mt-3 text-right">
              <button
                type="button"
                onClick={onRefreshData}
                className="text-[11px] text-slate-400 hover:text-emerald-400 transition-colors underline cursor-pointer"
              >
                Refresh data terbaru
              </button>
            </div>
          )}
        </div>

        {/* Search Result Card */}
        {selectedTicket ? (
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl animate-in fade-in relative overflow-hidden">
            {/* Status Ribbon */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-6 border-b border-slate-800">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                  TIKET PENDAFTARAN RESMI
                </span>
                <span className="font-mono text-xl sm:text-2xl font-black text-emerald-400 tracking-wider">
                  {selectedTicket.id}
                </span>
              </div>
              <div className="flex gap-2">
                <span
                  className={`px-3 py-1 rounded-full text-xs font-bold ${
                    selectedTicket.qrStatus === 'DIGUNAKAN'
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                      : selectedTicket.qrStatus === 'AKTIF'
                      ? 'bg-teal-500/20 text-teal-300 border border-teal-500/30'
                      : 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                  }`}
                >
                  QR: {selectedTicket.qrStatus}
                </span>
                <span
                  className={`px-3 py-1 rounded-full text-xs font-bold ${
                    selectedTicket.paymentStatus === 'LUNAS'
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                      : selectedTicket.paymentStatus === 'MENUNGGU VERIFIKASI'
                      ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                      : 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                  }`}
                >
                  {selectedTicket.paymentStatus}
                </span>
              </div>
            </div>

            {/* QR Code Presentation */}
            <div className="my-8 flex flex-col items-center justify-center">
              <div className="bg-white p-6 rounded-3xl shadow-xl border-4 border-slate-800 relative">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt={`QR Code ${selectedTicket.id}`}
                    className="w-56 h-56 sm:w-64 sm:h-64 object-contain"
                  />
                ) : (
                  <div className="w-56 h-56 flex items-center justify-center text-slate-400 text-xs">
                    Membuat QR Code...
                  </div>
                )}
                <div className="text-center mt-2">
                  <span className="font-mono font-bold text-slate-950 text-sm tracking-widest">
                    {selectedTicket.id}
                  </span>
                </div>
              </div>
              <p className="text-xs text-slate-400 mt-4 text-center max-w-sm">
                Tunjukkan QR Code ini pada saat pengambilan photo di lokasi untuk proses verifikasi check-in.
              </p>
            </div>

            {/* Sanitized Public Info (No WhatsApp, No Proofs, No Private Admin data) */}
            <div className="bg-slate-950/60 rounded-2xl p-5 border border-slate-800 space-y-3 text-xs mb-6">
              <div className="flex justify-between items-center py-1 border-b border-slate-800/80">
                <span className="text-slate-400">Nama Lengkap</span>
                <span className="font-bold text-white text-sm">{selectedTicket.fullName}</span>
              </div>
              <div className="flex justify-between items-center py-1 border-b border-slate-800/80">
                <span className="text-slate-400">Kelas</span>
                <span className="font-medium text-slate-200">{selectedTicket.className || '-'}</span>
              </div>
              <div className="flex justify-between items-center py-1 border-b border-slate-800/80">
                <span className="text-slate-400">Jumlah Photo</span>
                <span className="font-semibold text-emerald-400">
                  {selectedTicket.photoCount} Lembar
                </span>
              </div>
              <div className="flex justify-between items-center py-1 border-b border-slate-800/80">
                <span className="text-slate-400">Total Pembayaran</span>
                <span className="font-black text-emerald-400 text-sm">
                  Rp {selectedTicket.totalPayment.toLocaleString('id-ID')}
                </span>
              </div>
              <div className="flex justify-between items-center py-1">
                <span className="text-slate-400">Status Pembayaran</span>
                <span
                  className={`font-bold px-2 py-0.5 rounded text-[11px] ${
                    selectedTicket.paymentStatus === 'LUNAS'
                      ? 'text-emerald-400 bg-emerald-500/10'
                      : 'text-amber-300 bg-amber-500/10'
                  }`}
                >
                  {selectedTicket.paymentStatus}
                </span>
              </div>
            </div>

            {/* Check-in info if checked-in */}
            {selectedTicket.qrStatus === 'DIGUNAKAN' && (
              <div className="mb-6 p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs flex items-center gap-3">
                <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
                <div>
                  <span className="font-bold text-emerald-300 block">QR Telah Digunakan (Check-in Selesai)</span>
                  <span className="text-slate-400 text-[11px]">
                    Waktu digunakan:{' '}
                    {selectedTicket.usedTime
                      ? new Date(selectedTicket.usedTime).toLocaleString('id-ID')
                      : 'Tercatat'}
                  </span>
                </div>
              </div>
            )}

            {/* Action Buttons */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <button
                onClick={handleDownloadQr}
                className="flex items-center justify-center gap-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold py-3 px-4 rounded-xl text-xs transition-all active:scale-95 shadow cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>DOWNLOAD QR</span>
              </button>

              <button
                onClick={handleCopyId}
                className="flex items-center justify-center gap-2 bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold py-3 px-4 rounded-xl text-xs transition-colors border border-slate-700 cursor-pointer"
              >
                {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                <span>{copied ? 'ID Tersalin!' : 'COPY ID'}</span>
              </button>

              <button
                onClick={() => window.print()}
                className="flex items-center justify-center gap-2 bg-slate-800/80 hover:bg-slate-700 text-slate-300 font-medium py-3 px-4 rounded-xl text-xs transition-colors border border-slate-700 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>CETAK TIKET</span>
              </button>
            </div>
          </div>
        ) : searched ? (
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-8 text-center">
            <AlertCircle className="w-12 h-12 text-rose-400 mx-auto mb-3" />
            <h3 className="text-lg font-bold text-white">Data Pendaftaran Tidak Ditemukan</h3>
            <p className="text-xs text-slate-400 max-w-md mx-auto mt-1 mb-5">
              {searchError || `Tidak ditemukan tiket dengan Registration ID "${query}". Pastikan Anda memasukkan Registration ID yang terdaftar (contoh: PHOTO-001).`}
            </p>
            <button
              onClick={() => {
                setQuery('');
                setSearched(false);
                setSearchError(null);
              }}
              className="bg-slate-800 hover:bg-slate-700 text-slate-200 px-5 py-2.5 rounded-xl text-xs font-semibold cursor-pointer"
            >
              Cari Ulang
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
};
