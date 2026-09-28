import React, { useState } from 'react';
import {
  Users,
  UserPlus,
  ShieldCheck,
  ShieldAlert,
  CheckCircle,
  XCircle,
  RefreshCw,
  AlertTriangle,
  Mail,
  User,
  Shield,
} from 'lucide-react';
import { AdminUser, AdminRole } from '../types';

interface ManageAdminsPageProps {
  admins: AdminUser[];
  currentAdminRole: AdminRole | null;
  currentAdminEmail: string;
  currentAdminName: string;
  onAddAdmin: (newAdmin: { name: string; email: string; role: AdminRole }) => Promise<void>;
  onUpdateRole: (email: string, role: AdminRole) => Promise<void>;
  onToggleActive: (email: string, active: boolean) => Promise<void>;
  onRefreshAdmins: () => Promise<void>;
}

export const ManageAdminsPage: React.FC<ManageAdminsPageProps> = ({
  admins,
  currentAdminRole,
  currentAdminEmail,
  currentAdminName,
  onAddAdmin,
  onUpdateRole,
  onToggleActive,
  onRefreshAdmins,
}) => {
  const [isAdding, setIsAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newRole, setNewRole] = useState<AdminRole>('ADMIN');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmDeactivate, setConfirmDeactivate] = useState<AdminUser | null>(null);

  // Strictly check SUPER_ADMIN access
  if (currentAdminRole !== 'SUPER_ADMIN') {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-8 max-w-md text-center">
          <ShieldAlert className="w-12 h-12 text-rose-400 mx-auto mb-3" />
          <h2 className="text-xl font-bold text-white mb-2">Akses Dibatasi (Super Admin Only)</h2>
          <p className="text-xs text-slate-400 leading-relaxed">
            Halaman Kelola Admin hanya dapat diakses oleh SUPER_ADMIN. Peran akun Anda saat ini adalah{' '}
            <span className="text-emerald-400 font-semibold">{currentAdminRole || 'GUEST'}</span>.
          </p>
        </div>
      </div>
    );
  }

  const handleCreateAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newEmail.trim()) {
      alert('Nama dan Email Google wajib diisi.');
      return;
    }
    if (!newEmail.includes('@')) {
      alert('Format email tidak valid.');
      return;
    }

    setIsSubmitting(true);
    try {
      await onAddAdmin({
        name: newName.trim(),
        email: newEmail.trim().toLowerCase(),
        role: newRole,
      });
      setNewName('');
      setNewEmail('');
      setNewRole('ADMIN');
      setIsAdding(false);
    } catch (err: any) {
      alert(`Gagal menambah admin: ${err?.message}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleExecuteToggle = async () => {
    if (!confirmDeactivate) return;
    try {
      await onToggleActive(confirmDeactivate.email, !confirmDeactivate.active);
      setConfirmDeactivate(null);
    } catch (err: any) {
      alert(`Error: ${err?.message}`);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-5xl mx-auto">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-[10px] uppercase font-bold tracking-widest px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                Akses Kontrol Super Admin
              </span>
              <span className="text-xs text-slate-400">Sheet: ADMIN</span>
            </div>
            <h1 className="text-2xl font-black text-white flex items-center gap-2.5">
              <Users className="w-6 h-6 text-emerald-400" />
              <span>Kelola Admin & Co-Admin</span>
            </h1>
            <p className="text-xs text-slate-400 mt-1">
              Tambahkan akun Google panitia lain dengan peran terbatas (ADMIN, FINANCE, CHECKIN).
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setIsAdding(true)}
              className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold px-4 py-2.5 rounded-xl text-xs flex items-center gap-1.5 transition-all active:scale-95 shadow cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>Tambah Admin</span>
            </button>
            <button
              onClick={onRefreshAdmins}
              className="bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-700 p-2.5 rounded-xl transition-colors cursor-pointer"
              title="Refresh daftar admin"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Add Admin Form Modal */}
        {isAdding && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in">
            <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-md p-6 shadow-2xl relative text-slate-100">
              <div className="flex items-center justify-between pb-3 border-b border-slate-800 mb-5">
                <h3 className="font-bold text-white text-base flex items-center gap-2">
                  <UserPlus className="w-4 h-4 text-emerald-400" />
                  <span>Tambah Admin Baru</span>
                </h3>
                <button
                  onClick={() => setIsAdding(false)}
                  className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleCreateAdmin} className="space-y-4 text-xs">
                <div>
                  <label className="text-slate-300 font-semibold block mb-1.5">Nama Petugas / Panitia</label>
                  <input
                    type="text"
                    required
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="Contoh: Budi Santoso"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="text-slate-300 font-semibold block mb-1.5">Email Akun Google</label>
                  <input
                    type="email"
                    required
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="nama@gmail.com"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-white font-mono focus:outline-none focus:border-emerald-500"
                  />
                  <span className="text-[10px] text-slate-500 mt-1 block">
                    Panitia wajib login menggunakan akun Google dengan email ini.
                  </span>
                </div>

                <div>
                  <label className="text-slate-300 font-semibold block mb-1.5">Peran / Hak Akses (Role)</label>
                  <select
                    value={newRole}
                    onChange={(e) => setNewRole(e.target.value as AdminRole)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-emerald-500"
                  >
                    <option value="ADMIN">ADMIN (Peserta, Scanner, Check-in, Sync, Log)</option>
                    <option value="FINANCE">FINANCE (Peserta, Pembayaran, Bukti Transfer)</option>
                    <option value="CHECKIN">CHECKIN (Scanner, Lookup Peserta, Check-in saja)</option>
                  </select>
                </div>

                <div className="pt-2 flex gap-2 justify-end">
                  <button
                    type="button"
                    onClick={() => setIsAdding(false)}
                    className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 hover:text-white"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold px-5 py-2 rounded-xl transition-all shadow disabled:opacity-50"
                  >
                    {isSubmitting ? 'Menyimpan...' : 'Simpan Admin'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Confirmation Modal for Deactivation */}
        {confirmDeactivate && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in">
            <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-md p-6 shadow-2xl relative text-slate-100">
              <div className="flex items-center gap-3 mb-4 text-amber-400">
                <AlertTriangle className="w-6 h-6 shrink-0" />
                <h3 className="font-bold text-white text-base">Konfirmasi Ubah Status Admin</h3>
              </div>
              <p className="text-xs text-slate-300 mb-5 leading-relaxed">
                Anda akan {confirmDeactivate.active ? 'menonaktifkan' : 'mengaktifkan kembali'} akses untuk{' '}
                <strong>{confirmDeactivate.name}</strong> ({confirmDeactivate.email}).
                {confirmDeactivate.role === 'SUPER_ADMIN' && (
                  <span className="block text-rose-400 mt-2 font-semibold">
                    PERINGATAN: Ini adalah akun SUPER_ADMIN.
                  </span>
                )}
              </p>
              <div className="flex gap-2 justify-end text-xs">
                <button
                  onClick={() => setConfirmDeactivate(null)}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 hover:text-white"
                >
                  Batal
                </button>
                <button
                  onClick={handleExecuteToggle}
                  className={`px-4 py-2 rounded-xl font-bold ${
                    confirmDeactivate.active
                      ? 'bg-rose-600 hover:bg-rose-500 text-white'
                      : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                  }`}
                >
                  Ya, {confirmDeactivate.active ? 'Nonaktifkan' : 'Aktifkan'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Admin List Table */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950/80 text-slate-400 border-b border-slate-800 text-[11px] uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-4">Nama Petugas</th>
                  <th className="py-3 px-4">Email Google</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Dibuat Pada</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {admins.map((adm) => (
                  <tr key={adm.adminId} className="hover:bg-slate-800/30 transition-colors">
                    <td className="py-3 px-4 font-semibold text-white">
                      {adm.name}
                      {adm.email === currentAdminEmail && (
                        <span className="ml-2 text-[10px] bg-emerald-500/20 text-emerald-400 px-2 py-0.5 rounded-full border border-emerald-500/30">
                          Anda
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-300">{adm.email}</td>
                    <td className="py-3 px-4">
                      {adm.role === 'SUPER_ADMIN' ? (
                        <span className="inline-block px-2.5 py-0.5 rounded text-[10px] font-bold bg-purple-500/20 text-purple-300 border border-purple-500/30">
                          SUPER_ADMIN
                        </span>
                      ) : (
                        <select
                          value={adm.role}
                          onChange={(e) => onUpdateRole(adm.email, e.target.value as AdminRole)}
                          className="bg-slate-950 border border-slate-800 rounded-lg px-2 py-1 text-white text-[11px] focus:outline-none focus:border-emerald-500"
                        >
                          <option value="ADMIN">ADMIN</option>
                          <option value="FINANCE">FINANCE</option>
                          <option value="CHECKIN">CHECKIN</option>
                        </select>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${
                          adm.active
                            ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                            : 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                        }`}
                      >
                        {adm.active ? 'AKTIF' : 'NONAKTIF'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-400 text-[11px]">
                      {adm.createdAt ? new Date(adm.createdAt).toLocaleDateString('id-ID') : '-'}
                    </td>
                    <td className="py-3 px-4 text-right">
                      {adm.role !== 'SUPER_ADMIN' && (
                        <button
                          onClick={() => setConfirmDeactivate(adm)}
                          className={`text-[11px] font-medium px-2.5 py-1 rounded-lg border transition-colors cursor-pointer ${
                            adm.active
                              ? 'bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border-rose-500/20'
                              : 'bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border-emerald-500/20'
                          }`}
                        >
                          {adm.active ? 'Nonaktifkan' : 'Aktifkan'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
