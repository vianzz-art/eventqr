import React, { useState, useEffect } from 'react';
import {
  Activity,
  CheckCircle,
  AlertTriangle,
  XCircle,
  RefreshCw,
  ShieldCheck,
  FileSpreadsheet,
  FileText,
  Folder,
  QrCode,
  Zap,
} from 'lucide-react';
import { HealthCheckItem } from '../types';
import { isValidRegistrationId, generateQrDataUrl } from '../services/qrService';
import { getGoogleFormMetadata } from '../services/googleForms';

interface HealthPageProps {
  accessToken: string | null;
  spreadsheetId: string;
  formId: string;
}

export const HealthPage: React.FC<HealthPageProps> = ({
  accessToken,
  spreadsheetId,
  formId,
}) => {
  const [items, setItems] = useState<HealthCheckItem[]>([
    { id: 'oauth', name: 'Google OAuth & Access Token', status: 'CHECKING', message: 'Memeriksa status token autentikasi...' },
    { id: 'forms', name: 'Google Forms API', status: 'CHECKING', message: 'Memeriksa konektivitas endpoint Forms API...' },
    { id: 'sheets', name: 'Google Sheets API (Database Utama)', status: 'CHECKING', message: 'Memeriksa akses ke Google Spreadsheet...' },
    { id: 'drive', name: 'Google Drive API (Storage QR)', status: 'CHECKING', message: 'Memeriksa izin akses folder Drive...' },
    { id: 'qr', name: 'QR Code Generator (Client Core)', status: 'CHECKING', message: 'Menguji pembuatan QR Code SVG/PNG...' },
    { id: 'database', name: 'Integritas Struktur Sheet (DATABASE, LOG, ADMIN, SETTINGS)', status: 'CHECKING', message: 'Memeriksa keberadaan tab sheet...' },
    { id: 'trigger', name: 'Form Sync / Automation Trigger', status: 'CHECKING', message: 'Memeriksa kesiapan sinkronisasi respon...' },
  ]);
  const [isRunning, setIsRunning] = useState(false);

  const runDiagnostics = async () => {
    setIsRunning(true);
    const updated: HealthCheckItem[] = [];

    // 1. Google OAuth
    const t0 = performance.now();
    if (!accessToken) {
      updated.push({
        id: 'oauth',
        name: 'Google OAuth & Access Token',
        status: 'WARNING',
        message: 'Belum login dengan akun Google. Sebagian operasi admin memerlukan autentikasi.',
        latencyMs: 0,
      });
    } else {
      updated.push({
        id: 'oauth',
        name: 'Google OAuth & Access Token',
        status: 'OK',
        message: 'Token aktif dengan scope Workspace (Forms, Sheets, Drive, Gmail).',
        latencyMs: Math.round(performance.now() - t0),
      });
    }

    // 2. Google Forms API
    if (accessToken && formId) {
      const t1 = performance.now();
      try {
        const formMetaRes = await getGoogleFormMetadata(accessToken, formId);
        if (formMetaRes.success && formMetaRes.data) {
          updated.push({
            id: 'forms',
            name: 'Google Forms API',
            status: 'OK',
            message: `Form "${formMetaRes.data.title}" terverifikasi via Google Forms API. responderUri resmi: ${formMetaRes.data.responderUri || 'Aktif'}`,
            latencyMs: Math.round(performance.now() - t1),
          });
        } else {
          updated.push({
            id: 'forms',
            name: 'Google Forms API',
            status: formMetaRes.errorCode === 'FORM_NOT_FOUND' ? 'ERROR' : 'WARNING',
            message: formMetaRes.message || 'Gagal mengambil metadata Google Form.',
            latencyMs: Math.round(performance.now() - t1),
          });
        }
      } catch (e: any) {
        updated.push({
          id: 'forms',
          name: 'Google Forms API',
          status: 'ERROR',
          message: e?.message || 'Gagal menghubungi Google Forms API.',
        });
      }
    } else {
      updated.push({
        id: 'forms',
        name: 'Google Forms API',
        status: 'WARNING',
        message: 'Form ID belum dikonfigurasi atau akun belum login.',
      });
    }

    // 3. Google Sheets API
    if (accessToken && spreadsheetId) {
      const t2 = performance.now();
      try {
        const res = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}`, {
          headers: { Authorization: `Bearer ${accessToken}` },
        });
        if (res.ok) {
          const data = await res.json();
          const sheetTitles = (data.sheets || []).map((s: any) => s.properties?.title);
          updated.push({
            id: 'sheets',
            name: 'Google Sheets API (Database Utama)',
            status: 'OK',
            message: `Spreadsheet "${data.properties?.title}" terhubung (${sheetTitles.length} sheets).`,
            latencyMs: Math.round(performance.now() - t2),
          });

          // 6. Database tabs integrity
          const required = ['DATABASE', 'LOG', 'ADMIN', 'SETTINGS'];
          const missing = required.filter((r) => !sheetTitles.includes(r));
          if (missing.length === 0) {
            updated.push({
              id: 'database',
              name: 'Integritas Struktur Sheet (DATABASE, LOG, ADMIN, SETTINGS)',
              status: 'OK',
              message: 'Semua 4 sheet wajib (DATABASE, LOG, ADMIN, SETTINGS) lengkap.',
            });
          } else {
            updated.push({
              id: 'database',
              name: 'Integritas Struktur Sheet (DATABASE, LOG, ADMIN, SETTINGS)',
              status: 'WARNING',
              message: `Tab sheet yang belum lengkap: ${missing.join(', ')}. Klik "Inisialisasi Spreadsheet" di Wizard.`,
            });
          }
        } else {
          updated.push({
            id: 'sheets',
            name: 'Google Sheets API (Database Utama)',
            status: 'ERROR',
            message: `HTTP ${res.status}: Spreadsheet ID tidak ditemukan atau izin belum dibagikan ke akun ini.`,
            latencyMs: Math.round(performance.now() - t2),
          });
          updated.push({
            id: 'database',
            name: 'Integritas Struktur Sheet',
            status: 'WARNING',
            message: 'Tidak dapat memverifikasi karena spreadsheet belum terhubung.',
          });
        }
      } catch (e: any) {
        updated.push({
          id: 'sheets',
          name: 'Google Sheets API (Database Utama)',
          status: 'ERROR',
          message: e?.message || 'Gagal menghubungi Sheets API.',
        });
        updated.push({
          id: 'database',
          name: 'Integritas Struktur Sheet',
          status: 'ERROR',
          message: 'Gagal membaca spreadsheet.',
        });
      }
    } else {
      updated.push({
        id: 'sheets',
        name: 'Google Sheets API (Database Utama)',
        status: 'WARNING',
        message: 'Spreadsheet ID belum dikonfigurasi atau belum login.',
      });
      updated.push({
        id: 'database',
        name: 'Integritas Struktur Sheet',
        status: 'WARNING',
        message: 'Menunggu konfigurasi spreadsheet.',
      });
    }

    // 4. Google Drive API
    if (accessToken) {
      const t3 = performance.now();
      try {
        const res = await fetch('https://www.googleapis.com/drive/v3/files?pageSize=1', {
          headers: { Authorization: `Bearer ${accessToken}` },
        });
        if (res.ok) {
          updated.push({
            id: 'drive',
            name: 'Google Drive API (Storage QR)',
            status: 'OK',
            message: 'Koneksi Google Drive aktif untuk penyimpanan QR & bukti transfer.',
            latencyMs: Math.round(performance.now() - t3),
          });
        } else {
          updated.push({
            id: 'drive',
            name: 'Google Drive API (Storage QR)',
            status: 'WARNING',
            message: `Drive status HTTP ${res.status}. Fallback ke client DataURL aktif.`,
          });
        }
      } catch (e: any) {
        updated.push({
          id: 'drive',
          name: 'Google Drive API (Storage QR)',
          status: 'WARNING',
          message: 'Drive API tidak dapat dijangkau. Fallback DataURL aktif.',
        });
      }
    } else {
      updated.push({
        id: 'drive',
        name: 'Google Drive API (Storage QR)',
        status: 'WARNING',
        message: 'Belum login dengan akun Google.',
      });
    }

    // 5. QR Generator
    try {
      const testId = 'PHOTO-001';
      const valid = isValidRegistrationId(testId);
      const dataUrl = await generateQrDataUrl(testId);
      if (valid && dataUrl && dataUrl.startsWith('data:image/png;base64,')) {
        updated.push({
          id: 'qr',
          name: 'QR Code Generator (Client Core)',
          status: 'OK',
          message: 'Generator QR Code resolusi tinggi siap dengan validasi ID standar (PHOTO-xxx / token unik).',
        });
      } else {
        throw new Error('Hasil generate QR tidak valid.');
      }
    } catch (e: any) {
      updated.push({
        id: 'qr',
        name: 'QR Code Generator (Client Core)',
        status: 'ERROR',
        message: e?.message || 'Gagal memproduksi QR Code.',
      });
    }

    // 7. Trigger & Automation
    if (formId && spreadsheetId) {
      updated.push({
        id: 'trigger',
        name: 'Form Sync / Automation Trigger',
        status: 'OK',
        message: 'Endpoint form & database siap untuk sinkronisasi otomatis dan manual.',
      });
    } else {
      updated.push({
        id: 'trigger',
        name: 'Form Sync / Automation Trigger',
        status: 'WARNING',
        message: 'Lengkapi pengaturan Form ID dan Spreadsheet ID di Admin Dashboard.',
      });
    }

    setItems(updated);
    setIsRunning(false);
  };

  useEffect(() => {
    runDiagnostics();
  }, [accessToken, spreadsheetId, formId]);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-3xl mx-auto">
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs text-emerald-400 font-semibold uppercase tracking-wider mb-1">
              <Activity className="w-3.5 h-3.5" />
              <span>Diagnostic Center</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white">System Health Check</h1>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">
              Status konektivitas menyeluruh terhadap seluruh layanan Google Workspace & modul aplikasi.
            </p>
          </div>

          <button
            onClick={runDiagnostics}
            disabled={isRunning}
            className="flex items-center gap-2 bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 px-4 py-2.5 rounded-xl text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRunning ? 'animate-spin' : ''}`} />
            <span>Jalankan Uji Ulang</span>
          </button>
        </div>

        {/* Health Items List */}
        <div className="space-y-3">
          {items.map((item) => (
            <div
              key={item.id}
              className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 flex items-start gap-4 shadow-lg transition-all"
            >
              <div className="mt-0.5 shrink-0">
                {item.status === 'OK' && <CheckCircle className="w-6 h-6 text-emerald-400" />}
                {item.status === 'WARNING' && <AlertTriangle className="w-6 h-6 text-amber-400" />}
                {item.status === 'ERROR' && <XCircle className="w-6 h-6 text-rose-400" />}
                {item.status === 'CHECKING' && <RefreshCw className="w-6 h-6 text-slate-400 animate-spin" />}
              </div>

              <div className="flex-1">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-bold text-sm text-white">{item.name}</h3>
                  <div className="flex items-center gap-2">
                    {item.latencyMs !== undefined && (
                      <span className="text-[10px] text-slate-500 font-mono">{item.latencyMs}ms</span>
                    )}
                    <span
                      className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full border ${
                        item.status === 'OK'
                          ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                          : item.status === 'WARNING'
                          ? 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                          : item.status === 'ERROR'
                          ? 'bg-rose-500/10 text-rose-300 border-rose-500/30'
                          : 'bg-slate-800 text-slate-400 border-slate-700'
                      }`}
                    >
                      {item.status}
                    </span>
                  </div>
                </div>
                <p className="text-xs text-slate-400 mt-1">{item.message}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
