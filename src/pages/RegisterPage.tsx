import React, { useState, useEffect } from 'react';
import {
  ExternalLink,
  CheckCircle,
  HelpCircle,
  ArrowRight,
  ShieldAlert,
  Sparkles,
  Copy,
  Check,
  RefreshCw,
  Lock,
  Settings,
  FileCheck,
  Eye,
  AlertTriangle,
} from 'lucide-react';
import { getGoogleFormMetadata, FormMetadataResult } from '../services/googleForms';

interface RegisterPageProps {
  navigate: (route: string) => void;
  eventName: string;
  formUrl: string;
  formId: string;
  accessToken: string | null;
  onOpenLogin?: () => void;
  onUpdateFormUrl?: (url: string) => void;
}

export const RegisterPage: React.FC<RegisterPageProps> = ({
  navigate,
  eventName,
  formUrl,
  formId,
  accessToken,
  onOpenLogin,
  onUpdateFormUrl,
}) => {
  const [loading, setLoading] = useState(false);
  const [formMeta, setFormMeta] = useState<FormMetadataResult | null>(null);
  const [errorInfo, setErrorInfo] = useState<{ errorCode: string; message: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [showEmbeddedPreview, setShowEmbeddedPreview] = useState(false);
  const [iframeError, setIframeError] = useState(false);

  // Fetch official Google Form metadata via Google Forms API
  const fetchMetadata = async () => {
    if (!formId || !formId.trim()) {
      setFormMeta(null);
      setErrorInfo(null);
      return;
    }

    if (!accessToken) {
      // If we don't have an active token yet but have a pre-saved official responderUri
      if (formUrl && formUrl.startsWith('https://docs.google.com/forms/d/e/')) {
        setFormMeta({
          formId,
          title: `PENDAFTARAN ${eventName}`,
          description: 'Formulir resmi pendaftaran peserta acara.',
          responderUri: formUrl,
          isPublished: true,
          isAcceptingResponses: true,
          editUrl: `https://docs.google.com/forms/d/${formId}/edit`,
        });
        setErrorInfo(null);
        return;
      }
      return;
    }

    setLoading(true);
    setErrorInfo(null);
    setIframeError(false);

    try {
      const result = await getGoogleFormMetadata(accessToken, formId);

      if (result.success && result.data) {
        setFormMeta(result.data);
        setErrorInfo(null);

        // If responderUri exists and differs from cached formUrl, sync it
        if (result.data.responderUri && onUpdateFormUrl && result.data.responderUri !== formUrl) {
          onUpdateFormUrl(result.data.responderUri);
        }
      } else {
        setFormMeta(null);
        setErrorInfo({
          errorCode: result.errorCode || 'FORM_API_ERROR',
          message: result.message || 'Google Form tidak ditemukan atau tidak dapat diakses.',
        });
      }
    } catch (err: any) {
      setFormMeta(null);
      setErrorInfo({
        errorCode: 'FORM_API_ERROR',
        message: err?.message || 'Terjadi kesalahan saat memanggil Google Forms API.',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMetadata();
  }, [formId, accessToken]);

  // Open the official Google Form responder URL in a new tab
  const handleOpenForm = () => {
    const url = formMeta?.responderUri || formUrl;
    if (url) {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  };

  // Copy responder URL to clipboard
  const handleCopyFormLink = async () => {
    const url = formMeta?.responderUri || formUrl;
    if (!url) return;

    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(url);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = url;
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch (e) {
      console.warn('Failed to copy to clipboard:', e);
    }
  };

  // Active responderUri
  const activeResponderUri = formMeta?.responderUri || formUrl;
  const isFormReady = Boolean(activeResponderUri && formMeta?.isAcceptingResponses !== false);
  const formTitle = formMeta?.title || `PENDAFTARAN ${eventName}`;
  const formDescription =
    formMeta?.description ||
    'Formulir resmi pendaftaran peserta acara. Harap mengisi data dengan benar.';

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-4xl mx-auto">
        {/* Header Breadcrumb */}
        <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs text-emerald-400 font-semibold uppercase tracking-wider mb-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Google Forms API Integration</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white">
              {formTitle}
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">
              {formDescription}
            </p>
          </div>

          <button
            onClick={() => navigate('/lookup')}
            className="self-start sm:self-auto flex items-center gap-1.5 text-xs text-slate-300 hover:text-emerald-400 bg-slate-900 border border-slate-800 px-3.5 py-2.5 rounded-xl transition-colors cursor-pointer"
          >
            <span>Sudah daftar? Cek QR</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Loading State */}
        {loading && (
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-8 text-center shadow-xl mb-8">
            <RefreshCw className="w-8 h-8 text-emerald-400 animate-spin mx-auto mb-3" />
            <h3 className="text-base font-bold text-white">Menghubungkan ke Google Forms API...</h3>
            <p className="text-xs text-slate-400 mt-1">
              Mengambil metadata resmi dan responderUri untuk Form ID: <span className="font-mono text-emerald-400">{formId}</span>
            </p>
          </div>
        )}

        {/* Case 1: Form ID not configured */}
        {!formId && !loading && (
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-8 text-center space-y-4 mb-8 shadow-xl">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-400 flex items-center justify-center mx-auto">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-bold text-white">Google Form ID Belum Dikonfigurasi</h3>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              FORM_ID belum dimasukkan ke dalam pengaturan acara. Panitia dapat membuat Google Form otomatis atau memasukkan FORM_ID melalui menu Admin.
            </p>
            <button
              onClick={() => navigate('/admin')}
              className="bg-emerald-600 hover:bg-emerald-500 text-white font-semibold px-4 py-2.5 rounded-xl text-xs transition-colors cursor-pointer"
            >
              Buka Pengaturan Admin
            </button>
          </div>
        )}

        {/* Case 2: Error from Google Forms API */}
        {errorInfo && !loading && (
          <div className="bg-slate-900 border border-rose-500/30 rounded-3xl p-6 sm:p-8 text-slate-100 shadow-xl mb-8">
            <div className="flex items-start gap-4">
              <div className="w-10 h-10 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 flex items-center justify-center shrink-0 mt-0.5">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/30">
                    {errorInfo.errorCode}
                  </span>
                  <h3 className="text-base font-bold text-white">Google Form Tidak Dapat Diakses</h3>
                </div>
                <p className="text-xs text-slate-300 mt-2 leading-relaxed">
                  {errorInfo.message}
                </p>

                <div className="mt-4 flex flex-wrap gap-2">
                  {errorInfo.errorCode === 'UNAUTHORIZED' && onOpenLogin && (
                    <button
                      onClick={onOpenLogin}
                      className="bg-white hover:bg-slate-100 text-slate-900 font-bold px-4 py-2 rounded-xl text-xs transition-all flex items-center gap-2 cursor-pointer shadow"
                    >
                      <Lock className="w-3.5 h-3.5" />
                      <span>Masuk dengan Akun Google</span>
                    </button>
                  )}

                  <button
                    onClick={fetchMetadata}
                    className="bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium px-4 py-2 rounded-xl text-xs border border-slate-700 transition-colors flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Coba Lagi</span>
                  </button>

                  <button
                    onClick={() => navigate('/admin')}
                    className="bg-slate-800 hover:bg-slate-700 text-emerald-400 font-medium px-4 py-2 rounded-xl text-xs border border-slate-700 transition-colors flex items-center gap-1.5 cursor-pointer"
                  >
                    <Settings className="w-3.5 h-3.5" />
                    <span>Periksa Pengaturan Form di Admin</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Case 3: Need OAuth login to fetch metadata if no token and no cached URL */}
        {!accessToken && !formUrl && formId && !loading && !errorInfo && (
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 text-center space-y-4 mb-8 shadow-xl">
            <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto">
              <Lock className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-bold text-white">Autentikasi Google Diperlukan</h3>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              Untuk membaca metadata resmi dan responderUri dari Google Form (ID: {formId}), silakan login dengan akun Google.
            </p>
            {onOpenLogin && (
              <button
                onClick={onOpenLogin}
                className="bg-white hover:bg-slate-100 text-slate-900 font-bold px-5 py-2.5 rounded-xl text-xs transition-all shadow cursor-pointer"
              >
                Masuk dengan Akun Google
              </button>
            )}
          </div>
        )}

        {/* Case 4: Form is NOT ready / Not accepting responses */}
        {formMeta && (!formMeta.isAcceptingResponses || !formMeta.responderUri) && !loading && (
          <div className="bg-slate-900 border border-amber-500/30 rounded-3xl p-6 sm:p-8 text-slate-100 shadow-xl mb-8">
            <div className="flex items-start gap-4">
              <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="flex-1">
                <span className="font-mono text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30">
                  Status: TIDAK TERSEDIA
                </span>
                <h3 className="text-lg font-black text-amber-400 mt-2">
                  FORM BELUM SIAP MENERIMA PENDAFTARAN
                </h3>
                <p className="text-xs text-slate-300 mt-1">
                  Google Form ini belum dipublikasikan atau tombol penerimaan tanggapan (&quot;Accepting responses&quot;) sedang dimatikan di Google Forms.
                </p>

                <div className="mt-5">
                  <a
                    href={formMeta.editUrl || `https://docs.google.com/forms/d/${formId}/edit`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold px-5 py-2.5 rounded-xl text-xs transition-all shadow cursor-pointer"
                  >
                    <span>BUKA PENGATURAN FORM</span>
                    <ExternalLink className="w-4 h-4" />
                  </a>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Case 5: Form is READY & AVAILABLE (Official responderUri found) */}
        {isFormReady && !loading && (
          <div className="space-y-6 mb-8">
            {/* Main Form Info & Action Card */}
            <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl relative overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-5 border-b border-slate-800">
                <div>
                  <span className="text-[10px] uppercase tracking-wider font-bold text-slate-400 block mb-1">
                    Google Form Resmi
                  </span>
                  <h2 className="text-xl sm:text-2xl font-black text-white">
                    {formTitle}
                  </h2>
                </div>

                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                    <span>Status: TERSEDIA</span>
                  </span>
                </div>
              </div>

              {/* Status Message */}
              <div className="my-5 p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-slate-200 flex items-center gap-3">
                <CheckCircle className="w-5 h-5 text-emerald-400 shrink-0" />
                <div>
                  <strong className="text-white block font-semibold">Google Form siap digunakan.</strong>
                  <span className="text-slate-400 text-[11px]">
                    Formulir resmi Google Forms siap menerima tanggapan pendaftaran peserta.
                  </span>
                </div>
              </div>

              {/* Official Responder URI Preview Banner */}
              <div className="bg-slate-950/80 p-3.5 rounded-xl border border-slate-800 flex items-center justify-between gap-3 text-xs mb-6">
                <div className="min-w-0">
                  <span className="text-[10px] text-slate-500 uppercase font-semibold block">
                    URL Resmi Peserta (responderUri):
                  </span>
                  <span className="font-mono text-emerald-400 truncate block text-[11px] sm:text-xs">
                    {activeResponderUri}
                  </span>
                </div>
              </div>

              {/* Primary Call-to-Action Buttons */}
              <div className="flex flex-col sm:flex-row gap-3">
                <button
                  onClick={handleOpenForm}
                  className="flex-1 flex items-center justify-center gap-2.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black py-4 px-6 rounded-2xl shadow-lg shadow-emerald-500/20 transition-all active:scale-[0.98] text-sm sm:text-base cursor-pointer"
                >
                  <FileCheck className="w-5 h-5" />
                  <span>BUKA FORM PENDAFTARAN</span>
                  <ExternalLink className="w-4 h-4 ml-1 opacity-80" />
                </button>

                <button
                  onClick={handleCopyFormLink}
                  className="flex items-center justify-center gap-2 bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold py-4 px-5 rounded-2xl border border-slate-700 transition-colors text-xs sm:text-sm cursor-pointer"
                >
                  {copied ? (
                    <>
                      <Check className="w-4 h-4 text-emerald-400" />
                      <span className="text-emerald-300">Link Tersalin!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4 text-slate-400" />
                      <span>SALIN LINK FORM</span>
                    </>
                  )}
                </button>
              </div>

              {/* Optional Preview Toggle */}
              <div className="mt-6 pt-5 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-400">
                <span>Ingin melihat pratinjau halaman formulir di layar ini?</span>
                <button
                  onClick={() => setShowEmbeddedPreview(!showEmbeddedPreview)}
                  className="text-emerald-400 hover:text-emerald-300 font-medium underline flex items-center gap-1 cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>{showEmbeddedPreview ? 'Sembunyikan Pratinjau' : 'Tampilkan Pratinjau'}</span>
                </button>
              </div>
            </div>

            {/* Embedded Preview (Only when requested, without Drive Viewer) */}
            {showEmbeddedPreview && (
              <div className="bg-slate-900 border border-slate-800 rounded-3xl p-3 sm:p-5 shadow-xl animate-in fade-in">
                <div className="flex items-center justify-between pb-3 px-2 border-b border-slate-800 text-xs text-slate-400">
                  <span className="font-semibold text-slate-300">Pratinjau Form (responderUri)</span>
                  <button
                    onClick={handleOpenForm}
                    className="text-emerald-400 hover:text-emerald-300 flex items-center gap-1 font-medium"
                  >
                    <span>Buka di Tab Baru</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </button>
                </div>

                {iframeError ? (
                  <div className="py-12 px-6 text-center space-y-3">
                    <p className="text-slate-300 text-xs">
                      Browser Anda membatasi pemuatan sematan langsung (iframe security policy).
                    </p>
                    <button
                      onClick={handleOpenForm}
                      className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold px-5 py-2.5 rounded-xl text-xs transition-colors"
                    >
                      BUKA FORM PENDAFTARAN
                    </button>
                  </div>
                ) : (
                  <div className="w-full h-[650px] mt-3 rounded-2xl overflow-hidden bg-white">
                    <iframe
                      src={`${activeResponderUri}?embedded=true`}
                      width="100%"
                      height="100%"
                      frameBorder="0"
                      marginHeight={0}
                      marginWidth={0}
                      title="Google Form Pendaftaran Resmi"
                      onError={() => setIframeError(true)}
                      className="w-full h-full"
                    >
                      Memuat Google Form...
                    </iframe>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Official 5 Questions Reference List */}
        <div className="mt-8 bg-slate-900/50 border border-slate-800/80 rounded-3xl p-6">
          <h3 className="font-bold text-sm text-white mb-3 flex items-center gap-2">
            <CheckCircle className="w-4 h-4 text-emerald-400" />
            <span>Struktur Field Pertanyaan Resmi Formulir:</span>
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 text-xs">
            <div className="p-3 bg-slate-900 rounded-xl border border-slate-800">
              <span className="text-emerald-400 font-semibold block mb-0.5">1. Nama Lengkap</span>
              <span className="text-slate-400 text-[11px]">Tipe: Short Answer (Wajib)</span>
            </div>
            <div className="p-3 bg-slate-900 rounded-xl border border-slate-800">
              <span className="text-emerald-400 font-semibold block mb-0.5">2. Nomor WhatsApp</span>
              <span className="text-slate-400 text-[11px]">Tipe: Short Answer (Wajib)</span>
            </div>
            <div className="p-3 bg-slate-900 rounded-xl border border-slate-800">
              <span className="text-emerald-400 font-semibold block mb-0.5">3. Kelas</span>
              <span className="text-slate-400 text-[11px]">Tipe: Short Answer (Wajib)</span>
            </div>
            <div className="p-3 bg-slate-900 rounded-xl border border-slate-800">
              <span className="text-emerald-400 font-semibold block mb-0.5">4. Jumlah Photo</span>
              <span className="text-slate-400 text-[11px]">Tipe: Number / Short Answer (Wajib)</span>
            </div>
            <div className="p-3 bg-slate-900 rounded-xl border border-slate-800 sm:col-span-2 md:col-span-1">
              <span className="text-emerald-400 font-semibold block mb-0.5">5. Bukti Pembayaran</span>
              <span className="text-slate-400 text-[11px]">Tipe: File Upload / Link URL Transfer</span>
            </div>
          </div>
        </div>

        {/* Step After Submission */}
        <div className="mt-6 p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-slate-300 flex items-start gap-3">
          <HelpCircle className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
          <div>
            <span className="font-semibold text-white block mb-0.5">Langkah Setelah Mengisi Form:</span>
            <span>
              Setelah Anda menekan tombol Submit di Google Form, tanggapan Anda akan otomatis tersimpan. Anda dapat mengecek status pendaftaran dan mendapatkan QR Code tiket masuk di halaman{' '}
              <button
                onClick={() => navigate('/lookup')}
                className="text-emerald-400 underline font-medium hover:text-emerald-300 cursor-pointer"
              >
                Cek Pendaftaran & Unduh QR Code
              </button>
              .
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
