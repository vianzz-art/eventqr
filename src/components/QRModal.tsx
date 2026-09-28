import React, { useState } from 'react';
import { X, Download, Copy, Check, Printer, ShieldCheck } from 'lucide-react';
import { Participant } from '../types';
import { downloadQrPng } from '../services/qrService';

interface QRModalProps {
  participant: Participant | null;
  qrDataUrl: string;
  isOpen: boolean;
  onClose: () => void;
  eventName: string;
}

export const QRModal: React.FC<QRModalProps> = ({
  participant,
  qrDataUrl,
  isOpen,
  onClose,
  eventName,
}) => {
  const [copied, setCopied] = useState(false);

  if (!isOpen || !participant) return null;

  const handleCopy = () => {
    navigator.clipboard.writeText(participant.id);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    downloadQrPng(qrDataUrl, `${participant.id}.png`);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-sm sm:max-w-md p-6 shadow-2xl relative text-slate-100">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Header */}
        <div className="text-center mb-4">
          <span className="text-[11px] uppercase tracking-wider font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
            Official QR Pass
          </span>
          <h3 className="text-lg font-bold text-white mt-1.5 truncate">{eventName}</h3>
          <p className="text-xs text-slate-400">Tunjukkan QR Code ini kepada panitia saat Check-in</p>
        </div>

        {/* QR Code Container */}
        <div className="bg-white p-6 rounded-2xl shadow-inner flex flex-col items-center justify-center mx-auto max-w-[260px] border-4 border-slate-800">
          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt={`QR Code ${participant.id}`}
              className="w-52 h-52 object-contain"
            />
          ) : (
            <div className="w-52 h-52 flex items-center justify-center text-slate-400 text-xs">
              Memuat QR Code...
            </div>
          )}
          <div className="mt-2 text-center">
            <span className="font-mono font-bold text-slate-900 text-base tracking-wider">
              {participant.id}
            </span>
          </div>
        </div>

        {/* Participant Details */}
        <div className="mt-4 bg-slate-800/60 rounded-xl p-3.5 border border-slate-700/50 space-y-1.5 text-xs">
          <div className="flex justify-between items-center">
            <span className="text-slate-400">Nama Lengkap</span>
            <span className="font-semibold text-white truncate max-w-[180px]">
              {participant.fullName}
            </span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-slate-400">Kelas</span>
            <span className="font-medium text-slate-200">{participant.className}</span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-slate-400">Jumlah Photo</span>
            <span className="font-bold text-emerald-400">{participant.photoCount} Lembar</span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-slate-400">Total Pembayaran</span>
            <span className="font-bold text-white">
              Rp {participant.totalPayment.toLocaleString('id-ID')}
            </span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-slate-400">QR Status</span>
            <span
              className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                participant.qrStatus === 'DIGUNAKAN'
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'bg-teal-500/20 text-teal-300'
              }`}
            >
              {participant.qrStatus}
            </span>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="mt-5 grid grid-cols-2 gap-2">
          <button
            onClick={handleDownload}
            className="flex items-center justify-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-medium py-2.5 px-3 rounded-xl text-xs transition-colors shadow active:scale-95 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Download PNG</span>
          </button>

          <button
            onClick={handleCopy}
            className="flex items-center justify-center gap-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium py-2.5 px-3 rounded-xl text-xs transition-colors border border-slate-700 active:scale-95 cursor-pointer"
          >
            {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
            <span>{copied ? 'Tersalin!' : 'Salin ID'}</span>
          </button>
        </div>

        <button
          onClick={handlePrint}
          className="w-full mt-2 flex items-center justify-center gap-1.5 py-2 text-slate-400 hover:text-slate-200 text-xs transition-colors cursor-pointer"
        >
          <Printer className="w-3.5 h-3.5" />
          <span>Cetak Tiket / Simpan PDF</span>
        </button>
      </div>
    </div>
  );
};
