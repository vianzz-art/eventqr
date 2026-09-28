import React from 'react';
import {
  QrCode,
  Search,
  ExternalLink,
  Sparkles,
  Camera,
  ShieldCheck,
  Clock,
  ArrowRight,
} from 'lucide-react';

interface LandingPageProps {
  navigate: (route: string) => void;
  eventName: string;
  formUrl: string;
  spreadsheetId: string;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  navigate,
  eventName,
  formUrl,
}) => {
  const handleOpenRegister = () => {
    if (formUrl && formUrl.startsWith('https://docs.google.com/forms/')) {
      window.open(formUrl, '_blank', 'noopener,noreferrer');
    } else {
      navigate('/daftar');
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Hero Section */}
      <section className="relative overflow-hidden pt-14 pb-20 border-b border-slate-800">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-teal-900/20 via-slate-950/0 to-slate-950 pointer-events-none" />

        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center relative z-10">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-semibold mb-6">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Pendaftaran & Tiket PhotoBooth Resmi</span>
          </div>

          <h1 className="text-3xl sm:text-5xl lg:text-6xl font-black tracking-tight text-white leading-tight">
            EventQR
            <span className="block mt-2 text-2xl sm:text-4xl font-extrabold bg-gradient-to-r from-emerald-400 to-teal-300 bg-clip-text text-transparent">
              {eventName || 'Festival Teknologi & Inovasi 2026'}
            </span>
          </h1>

          <p className="mt-4 text-sm sm:text-base text-slate-400 max-w-xl mx-auto leading-relaxed">
            Pendaftaran PhotoBooth peserta via Google Form resmi dan pengambilan tiket QR Code untuk verifikasi saat sesi photo.
          </p>

          {/* Core Public CTAs */}
          <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              onClick={handleOpenRegister}
              className="w-full sm:w-auto flex items-center justify-center gap-2.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black px-8 py-4 rounded-2xl shadow-xl shadow-emerald-500/20 transition-all active:scale-95 cursor-pointer text-sm sm:text-base"
            >
              <span>DAFTAR SEKARANG</span>
              <ExternalLink className="w-4 h-4" />
            </button>

            <button
              onClick={() => navigate('/cek-tiket')}
              className="w-full sm:w-auto flex items-center justify-center gap-2 bg-slate-900 hover:bg-slate-800 text-slate-100 font-bold px-7 py-4 rounded-2xl border border-slate-700 transition-all active:scale-95 cursor-pointer text-sm sm:text-base"
            >
              <Search className="w-4 h-4 text-emerald-400" />
              <span>CEK TIKET / QR</span>
            </button>
          </div>
        </div>
      </section>

      {/* 3 Step Participant Journey */}
      <section className="py-16 max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-12">
          <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
            Alur Pendaftaran Peserta
          </h2>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            3 langkah mudah untuk mendaftar dan mendapatkan tiket QR Anda
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Step 1 */}
          <div className="bg-slate-900/70 border border-slate-800/80 rounded-2xl p-6 relative">
            <div className="w-10 h-10 rounded-xl bg-purple-500/10 border border-purple-500/20 text-purple-400 flex items-center justify-center font-bold mb-4">
              1
            </div>
            <h3 className="font-bold text-white text-base mb-2">Isi Google Form</h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Klik &quot;Daftar Sekarang&quot; untuk mengisi formulir Google Form resmi: Nama Lengkap, Nomor WhatsApp, Kelas, Jumlah Photo, dan Bukti Transfer.
            </p>
          </div>

          {/* Step 2 */}
          <div className="bg-slate-900/70 border border-slate-800/80 rounded-2xl p-6 relative">
            <div className="w-10 h-10 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-400 flex items-center justify-center font-bold mb-4">
              2
            </div>
            <h3 className="font-bold text-white text-base mb-2">Dapatkan ID Peserta</h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Setelah submit, sistem mencatat data dan menerbitkan Registration ID unik Anda untuk pengambilan tiket.
            </p>
          </div>

          {/* Step 3 */}
          <div className="bg-slate-900/70 border border-slate-800/80 rounded-2xl p-6 relative">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center font-bold mb-4">
              3
            </div>
            <h3 className="font-bold text-white text-base mb-2">Unduh QR Code</h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Buka menu &quot;Cek Tiket / QR&quot;, masukkan Registration ID Anda, lalu unduh atau tunjukkan QR Code kepada panitia di lokasi booth.
            </p>
          </div>
        </div>

        {/* Quick Check Box */}
        <div className="mt-12 bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-bold text-white">Sudah mengisi formulir pendaftaran?</h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Cek status pembayaran dan cetak tiket QR Code Anda secara instan.
            </p>
          </div>
          <button
            onClick={() => navigate('/cek-tiket')}
            className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold px-6 py-3 rounded-xl text-xs flex items-center gap-2 transition-all active:scale-95 shadow cursor-pointer shrink-0"
          >
            <span>Cek Tiket Saya</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </section>
    </div>
  );
};
