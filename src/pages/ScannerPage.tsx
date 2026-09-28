import React, { useState, useEffect, useRef } from 'react';
import jsQR from 'jsqr';
import {
  Camera,
  CameraOff,
  UserCheck,
  AlertTriangle,
  CheckCircle,
  XCircle,
  Volume2,
  VolumeX,
  Clock,
  Scan,
} from 'lucide-react';
import { Participant, AdminRole } from '../types';

interface ScannerPageProps {
  participants: Participant[];
  adminRole: AdminRole | null;
  adminName: string;
  onExecuteCheckIn: (p: Participant) => Promise<{
    success: boolean;
    message: string;
    participant: Participant;
    alreadyCheckedIn?: boolean;
  }>;
  onRefreshData?: () => Promise<void>;
  navigate: (route: string) => void;
}

export const ScannerPage: React.FC<ScannerPageProps> = ({
  participants,
  adminRole,
  adminName,
  onExecuteCheckIn,
  onRefreshData,
  navigate,
}) => {
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [scannedId, setScannedId] = useState<string | null>(null);
  const [matchedParticipant, setMatchedParticipant] = useState<Participant | null>(null);
  const [scanStatus, setScanStatus] = useState<
    'IDLE' | 'NOT_FOUND' | 'UNVERIFIED_PAYMENT' | 'ALREADY_CHECKED_IN' | 'CANCELLED' | 'READY_FOR_CHECKIN' | 'SUCCESS'
  >('IDLE');
  const [statusMessage, setStatusMessage] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [manualInput, setManualInput] = useState('');
  const [recentCheckins, setRecentCheckins] = useState<Participant[]>([]);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const animFrameIdRef = useRef<number | null>(null);
  const lastScannedTimeRef = useRef<number>(0);

  // Refs avoid stale React state inside the camera animation loop.
  const cameraActiveRef = useRef(false);
  const scanningRef = useRef(false);
  const processingRef = useRef(false);

  // Play audio chime
  const playSound = (type: 'beep' | 'success' | 'warning' | 'error') => {
    if (!soundEnabled) return;
    try {
      const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.connect(gain);
      gain.connect(audioCtx.destination);

      if (type === 'beep') {
        osc.frequency.setValueAtTime(800, audioCtx.currentTime);
        gain.gain.setValueAtTime(0.2, audioCtx.currentTime);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.1);
      } else if (type === 'success') {
        osc.frequency.setValueAtTime(587.33, audioCtx.currentTime); // D5
        osc.frequency.setValueAtTime(880, audioCtx.currentTime + 0.1); // A5
        gain.gain.setValueAtTime(0.25, audioCtx.currentTime);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.25);
      } else if (type === 'warning' || type === 'error') {
        osc.frequency.setValueAtTime(300, audioCtx.currentTime);
        gain.gain.setValueAtTime(0.3, audioCtx.currentTime);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.3);
      }
    } catch (e) {
      // AudioContext policy
    }
  };

  // Scanner loop using jsQR.
  // IMPORTANT: use refs instead of the cameraActive state so the loop
  // does not stop because of a stale closure from the first render.
  const tick = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;

    if (
      !cameraActiveRef.current ||
      !scanningRef.current ||
      processingRef.current ||
      !video ||
      !canvas ||
      video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA ||
      video.videoWidth <= 0 ||
      video.videoHeight <= 0
    ) {
      animFrameIdRef.current = cameraActiveRef.current
        ? requestAnimationFrame(tick)
        : null;
      return;
    }

    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      animFrameIdRef.current = requestAnimationFrame(tick);
      return;
    }

    // Keep the source resolution for reliable detection, but ensure a valid
    // canvas is always allocated after the camera reports its real dimensions.
    if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
    }

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    try {
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const code = jsQR(imageData.data, imageData.width, imageData.height, {
        inversionAttempts: 'attemptBoth',
      });

      if (code?.data) {
        const now = Date.now();

        // Prevent duplicate callbacks from the same QR while the UI updates.
        if (now - lastScannedTimeRef.current > 1200) {
          lastScannedTimeRef.current = now;
          scanningRef.current = false;
          handleDetectedCode(code.data);
          animFrameIdRef.current = null;
          return;
        }
      }
    } catch (error) {
      console.warn('QR decode error:', error);
    }

    animFrameIdRef.current = requestAnimationFrame(tick);
  };

  // Start video stream
  const startCamera = async () => {
    setCameraError(null);

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('getUserMedia is not supported in this browser.');
      }

      // Stop any previous stream before starting another one.
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }

      cameraActiveRef.current = false;
      scanningRef.current = false;

      const constraints: MediaStreamConstraints = {
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
          frameRate: { ideal: 30, max: 30 },
        },
        audio: false,
      };

      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;

      const video = videoRef.current;
      if (!video) {
        stream.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        throw new Error('Elemen kamera belum siap.');
      }

      video.srcObject = stream;
      video.setAttribute('playsinline', 'true');
      video.muted = true;

      // Wait for actual camera metadata before starting decode.
      await new Promise<void>((resolve) => {
        if (video.readyState >= HTMLMediaElement.HAVE_METADATA) {
          resolve();
          return;
        }

        const onLoadedMetadata = () => {
          video.removeEventListener('loadedmetadata', onLoadedMetadata);
          resolve();
        };

        video.addEventListener('loadedmetadata', onLoadedMetadata, { once: true });
      });

      await video.play();

      setCameraActive(true);
      cameraActiveRef.current = true;
      scanningRef.current = true;
      lastScannedTimeRef.current = 0;

      if (animFrameIdRef.current !== null) {
        cancelAnimationFrame(animFrameIdRef.current);
      }
      animFrameIdRef.current = requestAnimationFrame(tick);
    } catch (err: any) {
      console.error('Camera access error:', err);

      cameraActiveRef.current = false;
      scanningRef.current = false;

      const message = String(err?.message || '').toLowerCase();

      if (err?.name === 'NotAllowedError' || message.includes('permission')) {
        setCameraError('Izin kamera ditolak. Izinkan kamera untuk situs ini lalu tekan Coba Lagi.');
      } else if (err?.name === 'NotFoundError') {
        setCameraError('Kamera tidak ditemukan pada perangkat ini.');
      } else if (err?.name === 'NotReadableError') {
        setCameraError('Kamera sedang digunakan aplikasi lain. Tutup aplikasi yang memakai kamera lalu coba lagi.');
      } else {
        setCameraError('Tidak dapat mengakses kamera. Pastikan izin kamera telah diberikan di browser.');
      }

      setCameraActive(false);
    }
  };

  // Stop video stream
  const stopCamera = () => {
    cameraActiveRef.current = false;
    scanningRef.current = false;
    processingRef.current = false;

    if (animFrameIdRef.current !== null) {
      cancelAnimationFrame(animFrameIdRef.current);
      animFrameIdRef.current = null;
    }

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }

    if (videoRef.current) {
      videoRef.current.pause();
      videoRef.current.srcObject = null;
    }

    setCameraActive(false);
  };

  useEffect(() => {
    startCamera();

    return () => {
      stopCamera();
    };
    // The scanner should initialize exactly once when this page mounts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleDetectedCode = (code: string) => {
    const raw = code.trim();
    if (!raw) return;

    playSound('beep');
    setScannedId(raw);

    // QR payload may be a plain ID/token OR a URL containing the ID.
    let normalizedValue = raw;

    try {
      const parsed = new URL(raw);
      const candidate =
        parsed.searchParams.get('id') ||
        parsed.searchParams.get('registrationId') ||
        parsed.searchParams.get('registration_id') ||
        parsed.searchParams.get('ticket') ||
        parsed.searchParams.get('token');

      if (candidate) {
        normalizedValue = candidate;
      } else {
        const lastSegment = parsed.pathname.split('/').filter(Boolean).pop();
        if (lastSegment) normalizedValue = lastSegment;
      }
    } catch {
      // Plain-text QR payload; keep raw value.
    }

    const cleanRaw = normalizedValue.trim().toUpperCase();
    const cleanDigits = normalizedValue.replace(/\D/g, '');

    // Match participant by Registration ID, QR Token, or WhatsApp.
    const found = participants.find(
      (p) =>
        p.id.toUpperCase() === cleanRaw ||
        p.qrToken.toUpperCase() === cleanRaw ||
        (cleanDigits && p.whatsapp.replace(/\D/g, '') === cleanDigits)
    );

    if (!found) {
      setScanStatus('NOT_FOUND');
      setStatusMessage('QR TIDAK VALID / DATA TIDAK DITEMUKAN');
      setMatchedParticipant(null);
      playSound('error');
      return;
    }

    setMatchedParticipant(found);

    // Validate QR Status and Used Time
    if (found.qrStatus === 'DIGUNAKAN' || found.usedTime) {
      setScanStatus('ALREADY_CHECKED_IN');
      setStatusMessage(
        `QR SUDAH DIGUNAKAN! (Waktu: ${found.usedTime ? new Date(found.usedTime).toLocaleTimeString('id-ID') : 'Tercatat'} oleh ${found.officer || 'Petugas'})`
      );
      playSound('warning');
      return;
    }

    if (found.qrStatus === 'DIBATALKAN' || found.paymentStatus === 'DITOLAK') {
      setScanStatus('CANCELLED');
      setStatusMessage('PENDAFTARAN DIBATALKAN / DITOLAK. Tidak dapat check-in.');
      playSound('error');
      return;
    }

    if (found.paymentStatus === 'MENUNGGU VERIFIKASI' || found.paymentStatus === 'BELUM BAYAR') {
      setScanStatus('UNVERIFIED_PAYMENT');
      setStatusMessage(`PEMBAYARAN ${found.paymentStatus}. Total: Rp ${found.totalPayment.toLocaleString('id-ID')}`);
      playSound('warning');
      return;
    }

    // Ready for check-in
    setScanStatus('READY_FOR_CHECKIN');
    setStatusMessage(`VALID! Peserta siap Check-in (${found.photoCount} Photo)`);
  };

  const handleConfirmCheckIn = async () => {
    if (!matchedParticipant || processingRef.current) return;

    processingRef.current = true;
    setIsProcessing(true);
    try {
      const result = await onExecuteCheckIn(matchedParticipant);
      if (result.success) {
        setScanStatus('SUCCESS');
        setStatusMessage(result.message);
        setMatchedParticipant(result.participant);
        setRecentCheckins((prev) => [result.participant, ...prev.slice(0, 9)]);
        playSound('success');
      } else {
        if (result.alreadyCheckedIn) {
          setScanStatus('ALREADY_CHECKED_IN');
          setStatusMessage(result.message);
          setMatchedParticipant(result.participant);
          playSound('warning');
        } else {
          setScanStatus('CANCELLED');
          setStatusMessage(result.message);
          playSound('error');
        }
      }
    } catch (err: any) {
      setScanStatus('CANCELLED');
      setStatusMessage(err?.message || 'Terjadi kesalahan saat memproses check-in.');
      playSound('error');
    } finally {
      processingRef.current = false;
      setIsProcessing(false);
    }
  };

  const handleResetScanner = () => {
    setScannedId(null);
    setMatchedParticipant(null);
    setScanStatus('IDLE');
    setStatusMessage('');
    processingRef.current = false;
    scanningRef.current = cameraActiveRef.current;

    if (cameraActiveRef.current && animFrameIdRef.current === null) {
      animFrameIdRef.current = requestAnimationFrame(tick);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 py-6 px-4 sm:px-6 lg:px-8">
      <div className="max-w-xl mx-auto">
        {/* Top Header */}
        <div className="flex items-center justify-between mb-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-white flex items-center gap-2">
              <Scan className="w-6 h-6 text-emerald-400" />
              <span>QR Code Scanner</span>
            </h1>
            <p className="text-xs text-slate-400">
              Petugas: <span className="text-emerald-400 font-semibold">{adminName || 'Panitia'}</span> ({adminRole || 'CHECKIN'})
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setSoundEnabled(!soundEnabled)}
              title={soundEnabled ? 'Matikan Suara' : 'Nyalakan Suara'}
              className="p-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-400 hover:text-white transition-colors cursor-pointer"
            >
              {soundEnabled ? <Volume2 className="w-4 h-4 text-emerald-400" /> : <VolumeX className="w-4 h-4" />}
            </button>
            <button
              onClick={cameraActive ? stopCamera : startCamera}
              className={`p-2 rounded-xl border transition-colors cursor-pointer ${
                cameraActive
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                  : 'bg-slate-900 border-slate-800 text-slate-400'
              }`}
            >
              {cameraActive ? <Camera className="w-4 h-4" /> : <CameraOff className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Camera Viewport / Scanning Area */}
        <div className="relative bg-black rounded-3xl overflow-hidden shadow-2xl border-2 border-slate-800 aspect-[4/3] flex items-center justify-center mb-5">
          <video
            ref={videoRef}
            className="w-full h-full object-cover"
            playsInline
            muted
          />
          <canvas ref={canvasRef} className="hidden" />

          {/* Visual Scanner Overlay */}
          {cameraActive && (
            <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
              <div className="w-60 h-60 border-2 border-dashed border-emerald-400/80 rounded-2xl relative shadow-[0_0_50px_rgba(16,185,129,0.2)]">
                {/* Corner markers */}
                <div className="absolute -top-1 -left-1 w-6 h-6 border-t-4 border-l-4 border-emerald-400 rounded-tl-lg" />
                <div className="absolute -top-1 -right-1 w-6 h-6 border-t-4 border-r-4 border-emerald-400 rounded-tr-lg" />
                <div className="absolute -bottom-1 -left-1 w-6 h-6 border-b-4 border-l-4 border-emerald-400 rounded-bl-lg" />
                <div className="absolute -bottom-1 -right-1 w-6 h-6 border-b-4 border-r-4 border-emerald-400 rounded-br-lg" />

                {/* Animated Laser Beam */}
                <div className="w-full h-0.5 bg-gradient-to-r from-transparent via-emerald-400 to-transparent animate-pulse absolute top-1/2 -translate-y-1/2 shadow-lg shadow-emerald-400" />
              </div>
              <span className="absolute bottom-4 text-[11px] font-medium bg-slate-900/80 text-emerald-300 px-3 py-1 rounded-full border border-emerald-500/30 backdrop-blur-sm">
                Arahkan kamera ke QR Code peserta
              </span>
            </div>
          )}

          {!cameraActive && (
            <div className="text-center p-6 text-slate-400">
              <CameraOff className="w-12 h-12 mx-auto mb-2 text-slate-600" />
              <p className="text-xs">Kamera tidak aktif</p>
              <button
                onClick={startCamera}
                className="mt-3 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold px-4 py-2 rounded-xl transition-colors cursor-pointer"
              >
                Aktifkan Kamera
              </button>
            </div>
          )}

          {cameraError && (
            <div className="absolute inset-0 bg-slate-950/90 flex flex-col items-center justify-center p-6 text-center text-rose-400 text-xs">
              <AlertTriangle className="w-10 h-10 mb-2" />
              <p className="font-semibold mb-3">{cameraError}</p>
              <button
                onClick={startCamera}
                className="bg-slate-800 text-white px-4 py-2 rounded-xl font-medium cursor-pointer"
              >
                Coba Lagi
              </button>
            </div>
          )}
        </div>

        {/* Manual Input Fallback */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 mb-5 shadow-lg">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (manualInput.trim()) {
                handleDetectedCode(manualInput);
                setManualInput('');
              }
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={manualInput}
              onChange={(e) => setManualInput(e.target.value)}
              placeholder="Atau ketik ID: PHOTO-001 / No HP..."
              className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 uppercase font-mono"
            />
            <button
              type="submit"
              className="bg-slate-800 hover:bg-slate-700 text-slate-200 px-4 py-2 rounded-xl text-xs font-semibold border border-slate-700 cursor-pointer"
            >
              Cari
            </button>
          </form>
        </div>

        {/* Scan Result Status Card */}
        {scanStatus !== 'IDLE' && (
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 sm:p-6 shadow-2xl mb-6 animate-in fade-in">
            {/* Status Header */}
            <div className="flex items-center gap-3 mb-4 pb-3 border-b border-slate-800">
              {scanStatus === 'SUCCESS' && <CheckCircle className="w-7 h-7 text-emerald-400" />}
              {scanStatus === 'READY_FOR_CHECKIN' && <UserCheck className="w-7 h-7 text-teal-400" />}
              {scanStatus === 'ALREADY_CHECKED_IN' && <Clock className="w-7 h-7 text-amber-400" />}
              {scanStatus === 'UNVERIFIED_PAYMENT' && <AlertTriangle className="w-7 h-7 text-amber-400" />}
              {(scanStatus === 'NOT_FOUND' || scanStatus === 'CANCELLED') && (
                <XCircle className="w-7 h-7 text-rose-400" />
              )}

              <div>
                <h3 className="font-bold text-sm text-white">{statusMessage}</h3>
                <span className="font-mono text-xs text-slate-400">ID: {scannedId}</span>
              </div>
            </div>

            {/* Participant Details if found (Official Fields C to H) */}
            {matchedParticipant && (
              <div className="space-y-2.5 text-xs mb-5 bg-slate-950/60 p-4 rounded-2xl border border-slate-800">
                <div className="flex justify-between items-center">
                  <span className="text-slate-400">Nama Lengkap</span>
                  <span className="font-bold text-white text-sm">{matchedParticipant.fullName}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-400">Kelas</span>
                  <span className="text-slate-200 font-semibold">{matchedParticipant.className || '-'}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-400">Nomor WhatsApp</span>
                  <span className="font-mono text-slate-300">{matchedParticipant.whatsapp}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-400">Jumlah Photo</span>
                  <span className="text-emerald-400 font-bold">{matchedParticipant.photoCount} Lembar</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-400">Total Pembayaran</span>
                  <span className="font-bold text-white">
                    Rp {matchedParticipant.totalPayment.toLocaleString('id-ID')}
                  </span>
                </div>
                <div className="flex justify-between items-center pt-2 border-t border-slate-800">
                  <span className="text-slate-400">Status Pembayaran</span>
                  <span
                    className={`font-bold px-2 py-0.5 rounded text-[10px] ${
                      matchedParticipant.paymentStatus === 'LUNAS'
                        ? 'bg-emerald-500/20 text-emerald-400'
                        : matchedParticipant.paymentStatus === 'MENUNGGU VERIFIKASI'
                        ? 'bg-amber-500/20 text-amber-300'
                        : 'bg-rose-500/20 text-rose-300'
                    }`}
                  >
                    {matchedParticipant.paymentStatus}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-400">QR Status</span>
                  <span className="font-bold text-white">{matchedParticipant.qrStatus}</span>
                </div>
                {matchedParticipant.usedTime && (
                  <div className="flex justify-between items-center text-amber-400 pt-1 border-t border-slate-800">
                    <span>Waktu Digunakan</span>
                    <span className="font-mono text-[11px]">
                      {new Date(matchedParticipant.usedTime).toLocaleString('id-ID')}
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Actions */}
            <div className="flex gap-2">
              {scanStatus === 'READY_FOR_CHECKIN' && (
                <button
                  disabled={isProcessing}
                  onClick={handleConfirmCheckIn}
                  className="flex-1 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black py-3 px-4 rounded-xl text-sm transition-all active:scale-95 shadow-lg shadow-emerald-500/20 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <UserCheck className="w-5 h-5" />
                  <span>{isProcessing ? 'Memproses di Google Sheets...' : 'LAKUKAN CHECK-IN'}</span>
                </button>
              )}

              {scanStatus === 'UNVERIFIED_PAYMENT' && (
                <button
                  disabled={isProcessing}
                  onClick={handleConfirmCheckIn}
                  className="flex-1 bg-amber-600 hover:bg-amber-500 text-white font-bold py-3 px-4 rounded-xl text-xs transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>Check-in Khusus (Dispensasi)</span>
                </button>
              )}

              <button
                onClick={handleResetScanner}
                className="bg-slate-800 hover:bg-slate-700 text-slate-200 px-4 py-3 rounded-xl text-xs font-semibold border border-slate-700 cursor-pointer"
              >
                Scan Selanjutnya
              </button>
            </div>
          </div>
        )}

        {/* Recent Session Scans */}
        {recentCheckins.length > 0 && (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
            <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3 flex items-center justify-between">
              <span>Riwayat Check-in Sesi Ini ({recentCheckins.length})</span>
            </h4>
            <div className="divide-y divide-slate-800/80 max-h-48 overflow-y-auto text-xs">
              {recentCheckins.map((p, idx) => (
                <div key={idx} className="py-2 flex items-center justify-between">
                  <div>
                    <span className="font-semibold text-white block">
                      {p.fullName} ({p.className})
                    </span>
                    <span className="font-mono text-[10px] text-slate-400">
                      {p.id} • {p.photoCount} Photo
                    </span>
                  </div>
                  <span className="text-[10px] text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
                    Berhasil Check-in
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
