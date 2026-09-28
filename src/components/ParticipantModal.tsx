import React, { useState } from 'react';
import {
  X,
  UserCheck,
  RotateCcw,
  CheckCircle,
  AlertTriangle,
  ExternalLink,
  ShieldAlert,
  Clock,
  QrCode,
  Coins,
  Camera,
  Trash2,
} from 'lucide-react';
import { Participant, AdminRole, PaymentStatus } from '../types';

interface ParticipantModalProps {
  participant: Participant | null;
  isOpen: boolean;
  onClose: () => void;
  adminRole: AdminRole | null;
  onCheckIn: (p: Participant) => Promise<void>;
  onUndoCheckIn: (p: Participant, reason: string) => Promise<void>;
  onUpdatePayment: (p: Participant, status: PaymentStatus) => Promise<void>;
  onShowQR: (p: Participant) => void;
  onDelete?: (p: Participant) => Promise<any>;
}

export const ParticipantModal: React.FC<ParticipantModalProps> = ({
  participant,
  isOpen,
  onClose,
  adminRole,
  onCheckIn,
  onUndoCheckIn,
  onUpdatePayment,
  onShowQR,
  onDelete,
}) => {
  const [undoReason, setUndoReason] = useState('');
  const [showUndoConfirm, setShowUndoConfirm] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);

  if (!isOpen || !participant) return null;

  const canCheckIn = adminRole === 'SUPER_ADMIN' || adminRole === 'ADMIN' || adminRole === 'CHECKIN';
  const canUndoCheckIn = adminRole === 'SUPER_ADMIN' || adminRole === 'ADMIN';
  const canVerifyPayment = adminRole === 'SUPER_ADMIN' || adminRole === 'ADMIN' || adminRole === 'FINANCE';

  const handleExecuteCheckIn = async () => {
    setIsProcessing(true);
    try {
      await onCheckIn(participant);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleExecuteUndo = async () => {
    if (!undoReason.trim()) {
      alert('Mohon masukkan alasan pembatalan check-in.');
      return;
    }
    setIsProcessing(true);
    try {
      await onUndoCheckIn(participant, undoReason);
      setShowUndoConfirm(false);
      setUndoReason('');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-lg p-6 shadow-2xl relative text-slate-100 max-h-[90vh] overflow-y-auto">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Title */}
        <div className="flex items-center gap-3 mb-5">
          <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center font-bold text-lg">
            {participant.fullName.charAt(0)}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-xl font-bold text-white">{participant.fullName}</h3>
              <span className="font-mono text-xs px-2 py-0.5 rounded bg-slate-800 text-emerald-400 font-bold border border-slate-700">
                {participant.id}
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Kelas: <span className="text-slate-200 font-semibold">{participant.className}</span> • Waktu:{' '}
              {participant.timestamp ? new Date(participant.timestamp).toLocaleString('id-ID') : '-'}
            </p>
          </div>
        </div>

        {/* Details Grid (Official Columns C to P) */}
        <div className="grid grid-cols-2 gap-3 mb-5 text-xs">
          <div className="bg-slate-800/60 p-3 rounded-xl border border-slate-700/50">
            <span className="text-slate-400 block mb-1">Nomor WhatsApp</span>
            <span className="font-mono font-medium text-white">{participant.whatsapp || '-'}</span>
          </div>

          <div className="bg-slate-800/60 p-3 rounded-xl border border-slate-700/50">
            <span className="text-slate-400 block mb-1">Jumlah Photo</span>
            <span className="font-bold text-emerald-400">{participant.photoCount} Lembar</span>
          </div>

          <div className="bg-slate-800/60 p-3 rounded-xl border border-slate-700/50">
            <span className="text-slate-400 block mb-1">Harga Per Photo</span>
            <span className="font-medium text-slate-300">
              Rp {participant.pricePerPhoto.toLocaleString('id-ID')}
            </span>
          </div>

          <div className="bg-slate-800/60 p-3 rounded-xl border border-slate-700/50">
            <span className="text-slate-400 block mb-1">Total Pembayaran</span>
            <span className="font-bold text-white">
              Rp {participant.totalPayment.toLocaleString('id-ID')}
            </span>
          </div>

          <div className="bg-slate-800/60 p-3 rounded-xl border border-slate-700/50">
            <span className="text-slate-400 block mb-1">Status Pembayaran</span>
            <span
              className={`inline-block px-2 py-0.5 rounded text-[11px] font-bold ${
                participant.paymentStatus === 'LUNAS'
                  ? 'bg-emerald-500/20 text-emerald-400'
                  : participant.paymentStatus === 'MENUNGGU VERIFIKASI'
                  ? 'bg-amber-500/20 text-amber-300'
                  : 'bg-rose-500/20 text-rose-400'
              }`}
            >
              {participant.paymentStatus}
            </span>
          </div>

          <div className="bg-slate-800/60 p-3 rounded-xl border border-slate-700/50">
            <span className="text-slate-400 block mb-1">QR Status</span>
            <span
              className={`inline-block px-2 py-0.5 rounded text-[11px] font-bold ${
                participant.qrStatus === 'DIGUNAKAN'
                  ? 'bg-emerald-500/20 text-emerald-400'
                  : participant.qrStatus === 'AKTIF'
                  ? 'bg-teal-500/20 text-teal-300'
                  : 'bg-slate-700 text-slate-300'
              }`}
            >
              {participant.qrStatus}
            </span>
          </div>
        </div>

        {/* QR Token & Bukti Transfer Info */}
        <div className="bg-slate-950 p-3.5 rounded-xl border border-slate-800 mb-5 text-xs space-y-2">
          <div className="flex justify-between items-center">
            <span className="text-slate-400">QR Token Unik:</span>
            <span className="font-mono text-emerald-400 text-[11px]">{participant.qrToken || participant.id}</span>
          </div>
          {participant.verificationTime && (
            <div className="flex justify-between items-center">
              <span className="text-slate-400">Waktu Verifikasi:</span>
              <span className="text-slate-300">{new Date(participant.verificationTime).toLocaleString('id-ID')}</span>
            </div>
          )}
          {participant.paymentProof && (
            <div className="flex justify-between items-center">
              <span className="text-slate-400">Bukti Transfer:</span>
              <a
                href={participant.paymentProof}
                target="_blank"
                rel="noreferrer"
                className="text-emerald-400 hover:underline flex items-center gap-1 font-medium"
              >
                <span>Lihat Bukti</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          )}
          {participant.officer && (
            <div className="flex justify-between items-center">
              <span className="text-slate-400">Petugas Terakhir:</span>
              <span className="text-slate-300">{participant.officer}</span>
            </div>
          )}
          {participant.notes && (
            <div className="pt-2 border-t border-slate-800 text-slate-400">
              <span className="block font-semibold mb-0.5">Catatan:</span>
              <p className="text-slate-300">{participant.notes}</p>
            </div>
          )}
        </div>

        {/* Check-in History */}
        {participant.qrStatus === 'DIGUNAKAN' && (
          <div className="mb-5 p-3.5 bg-emerald-500/10 border border-emerald-500/20 rounded-xl text-xs space-y-1">
            <div className="flex items-center gap-1.5 text-emerald-400 font-semibold">
              <CheckCircle className="w-4 h-4" />
              <span>QR Sudah Digunakan (Check-in Selesai)</span>
            </div>
            <div className="text-slate-300 flex items-center gap-1.5 text-[11px]">
              <Clock className="w-3.5 h-3.5 text-slate-400" />
              <span>Waktu: {participant.usedTime ? new Date(participant.usedTime).toLocaleString('id-ID') : 'Tercatat'}</span>
            </div>
          </div>
        )}

        {/* Undo Confirm Form */}
        {showUndoConfirm ? (
          <div className="mb-4 p-4 bg-amber-500/10 border border-amber-500/30 rounded-2xl text-xs space-y-3">
            <div className="flex items-center gap-2 text-amber-400 font-bold">
              <AlertTriangle className="w-4 h-4" />
              <span>Batalkan Status Check-in?</span>
            </div>
            <p className="text-slate-400 text-[11px]">
              Tindakan ini akan mengembalikan status QR menjadi AKTIF sehingga dapat di-scan ulang.
            </p>
            <input
              type="text"
              value={undoReason}
              onChange={(e) => setUndoReason(e.target.value)}
              placeholder="Alasan pembatalan (wajib)..."
              className="w-full bg-slate-950 border border-slate-700 rounded-xl p-2.5 text-white focus:outline-none focus:border-amber-400 text-xs"
            />
            <div className="flex gap-2 justify-end">
              <button
                onClick={() => setShowUndoConfirm(false)}
                className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
              >
                Batal
              </button>
              <button
                disabled={isProcessing}
                onClick={handleExecuteUndo}
                className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-semibold cursor-pointer"
              >
                {isProcessing ? 'Memproses...' : 'Konfirmasi Undo'}
              </button>
            </div>
          </div>
        ) : null}

        {/* Delete Confirmation Box */}
        {showDeleteConfirm ? (
          <div className="mb-4 p-4 rounded-2xl bg-rose-950/30 border border-rose-900/50 space-y-3 animate-in fade-in">
            <div className="flex items-center gap-2 text-rose-400 font-bold text-xs">
              <AlertTriangle className="w-4 h-4" />
              <span>Yakin ingin menghapus peserta ini?</span>
            </div>
            <p className="text-[11px] text-slate-300 leading-relaxed">
              Baris di Google Sheets DATABASE akan dihapus, dan responseId akan di-tombstone di SYNC_HISTORY sehingga tidak akan pernah di-import ulang saat auto-sync berjalan.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(false)}
                className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300 text-xs font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isProcessing}
                onClick={async () => {
                  if (onDelete) {
                    setIsProcessing(true);
                    try {
                      await onDelete(participant);
                      onClose();
                    } finally {
                      setIsProcessing(false);
                    }
                  }
                }}
                className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs cursor-pointer disabled:opacity-50"
              >
                {isProcessing ? 'Menghapus...' : 'Ya, Hapus Permanen'}
              </button>
            </div>
          </div>
        ) : null}

        {/* Action Buttons */}
        <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-800">
          <button
            onClick={() => onShowQR(participant)}
            className="flex-1 bg-slate-800 hover:bg-slate-700 text-slate-200 py-2.5 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 border border-slate-700 cursor-pointer"
          >
            <QrCode className="w-4 h-4 text-emerald-400" />
            <span>Tampilkan QR</span>
          </button>

          {canCheckIn && participant.qrStatus !== 'DIGUNAKAN' && (
            <button
              disabled={isProcessing}
              onClick={handleExecuteCheckIn}
              className="flex-1 bg-emerald-600 hover:bg-emerald-500 text-white py-2.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <UserCheck className="w-4 h-4" />
              <span>{isProcessing ? 'Memproses...' : 'Check-in Manual'}</span>
            </button>
          )}

          {canUndoCheckIn && participant.qrStatus === 'DIGUNAKAN' && !showUndoConfirm && (
            <button
              onClick={() => setShowUndoConfirm(true)}
              className="bg-amber-600/20 hover:bg-amber-600/30 text-amber-300 border border-amber-500/30 py-2.5 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Undo Check-in</span>
            </button>
          )}

          {canVerifyPayment && participant.paymentStatus !== 'LUNAS' && (
            <button
              onClick={() => onUpdatePayment(participant, 'LUNAS')}
              className="bg-blue-600 hover:bg-blue-500 text-white py-2.5 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <CheckCircle className="w-4 h-4" />
              <span>Setujui Lunas</span>
            </button>
          )}

          {canUndoCheckIn && onDelete && !showDeleteConfirm && (
            <button
              onClick={() => setShowDeleteConfirm(true)}
              title="Hapus Peserta"
              className="bg-rose-600/20 hover:bg-rose-600/30 text-rose-400 border border-rose-500/30 py-2.5 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              <span>Hapus</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
