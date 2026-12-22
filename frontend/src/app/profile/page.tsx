'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  CheckCircle2,
  KeyRound,
  Save,
  Trash2,
  UserCircle2,
} from 'lucide-react';
import { api } from '@/lib/api';

interface AccountMe {
  id: string;
  ownerName: string;
  balance: number;
  status: string;
  email?: string | null;
  phone?: string | null;
  documentMasked?: string;
  accountNumber?: string;
  branch?: string;
  institutionName?: string;
  rewardsPoints?: number;
}

function formatBRL(v: number) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v);
}

export default function ProfilePage() {
  const router = useRouter();
  const [account, setAccount] = useState<AccountMe | null>(null);
  const [loading, setLoading] = useState(true);

  const [ownerName, setOwnerName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState('');
  const [profileErr, setProfileErr] = useState('');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPwd, setSavingPwd] = useState(false);
  const [pwdMsg, setPwdMsg] = useState('');
  const [pwdErr, setPwdErr] = useState('');

  const [closePassword, setClosePassword] = useState('');
  const [closeReason, setCloseReason] = useState('');
  const [confirmClose, setConfirmClose] = useState(false);
  const [closing, setClosing] = useState(false);
  const [closeErr, setCloseErr] = useState('');

  async function loadProfile() {
    setLoading(true);
    try {
      const res = await api.get<AccountMe>('/accounts/me');
      setAccount(res.data);
      setOwnerName(res.data.ownerName || '');
      setEmail(res.data.email || '');
      setPhone(res.data.phone || '');
    } catch (err: any) {
      if (err.response?.status === 401) router.replace('/login');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const token = localStorage.getItem('wallet_token');
    if (!token) {
      router.replace('/login');
      return;
    }
    loadProfile();
  }, [router]);

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    setProfileMsg('');
    setProfileErr('');
    try {
      const res = await api.put<AccountMe>('/accounts/me', {
        ownerName: ownerName.trim(),
        email: email.trim(),
        phone: phone.trim(),
      });
      setAccount(res.data);
      setProfileMsg('Dados cadastrais atualizados com sucesso.');
    } catch (err: any) {
      setProfileErr(err.response?.data?.message || 'Erro ao atualizar perfil.');
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setPwdMsg('');
    setPwdErr('');
    if (newPassword.length < 6) {
      setPwdErr('A nova senha deve ter pelo menos 6 caracteres.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwdErr('As senhas novas não coincidem.');
      return;
    }
    setSavingPwd(true);
    try {
      await api.put('/accounts/me', {
        currentPassword,
        newPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPwdMsg('Senha alterada com sucesso.');
    } catch (err: any) {
      setPwdErr(err.response?.data?.message || 'Erro ao alterar senha.');
    } finally {
      setSavingPwd(false);
    }
  }

  async function handleCloseAccount(e: React.FormEvent) {
    e.preventDefault();
    setCloseErr('');
    if (!confirmClose) {
      setCloseErr('Marque a confirmação de encerramento definitivo.');
      return;
    }
    setClosing(true);
    try {
      await api.post('/accounts/me/close', {
        password: closePassword,
        reason: closeReason.trim() || undefined,
      });
      localStorage.removeItem('wallet_token');
      router.replace('/login');
    } catch (err: any) {
      setCloseErr(err.response?.data?.message || 'Não foi possível encerrar a conta.');
    } finally {
      setClosing(false);
    }
  }

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-8 py-8 space-y-4">
        <div className="samsung-card h-36 animate-pulse bg-[var(--sw-surface-muted)]" />
        <div className="samsung-card h-64 animate-pulse bg-[var(--sw-surface-muted)]" />
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-8 py-8 space-y-6">
      <header className="space-y-1.5">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--sw-text-secondary)] hover:text-[var(--sw-text)] transition-colors"
        >
          <ArrowLeft size={15} />
          Voltar ao início
        </Link>
        <h1 className="text-[28px] font-bold tracking-tight text-[var(--sw-text)]">
          Perfil &amp; Gestão da Conta
        </h1>
        <p className="text-[13px] text-[var(--sw-text-secondary)]">
          Atualize seus dados cadastrais, altere sua senha ou encerre sua conta.
        </p>
      </header>

      {/* Resumo Institucional */}
      <section className="samsung-card p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <div className="w-12 h-12 rounded-full bg-[var(--sw-blue-soft)] text-[var(--sw-blue)] flex items-center justify-center shrink-0">
            <UserCircle2 size={28} />
          </div>
          <div className="min-w-0">
            <p className="text-[18px] font-bold text-[var(--sw-text)] truncate">
              {account?.ownerName}
            </p>
            <p className="text-[12px] text-[var(--sw-text-secondary)] tabular-nums">
              {account?.institutionName || '999 - Banco Samsung Brasil S.A.'} · Ag.{' '}
              {account?.branch || '0001'} · Conta {account?.accountNumber || '—'}
            </p>
            <p className="text-[11px] text-[var(--sw-text-muted)] tabular-nums mt-0.5">
              CPF: {account?.documentMasked || '***.***.***-**'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap sm:flex-col items-start sm:items-end gap-1.5 shrink-0">
          <span className="text-[10px] font-semibold px-2.5 py-0.5 rounded-full bg-[var(--sw-success-bg)] text-[var(--sw-success)]">
            {account?.status || 'ACTIVE'}
          </span>
          <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[var(--sw-blue)] tabular-nums">
            <Award size={14} />
            {(account?.rewardsPoints ?? 0).toLocaleString('pt-BR')} pts Rewards
          </span>
          <span className="text-[12px] font-bold tabular-nums text-[var(--sw-text)]">
            Saldo: {formatBRL(Number(account?.balance ?? 0))}
          </span>
        </div>
      </section>

      {/* Editar Dados */}
      <section className="samsung-card p-6 sm:p-7 space-y-4">
        <h2 className="text-[17px] font-bold text-[var(--sw-text)]">
          Dados cadastrais
        </h2>
        {profileMsg && (
          <div className="p-3 rounded-2xl sw-alert-success text-[12px] flex items-center gap-2">
            <CheckCircle2 size={15} /> {profileMsg}
          </div>
        )}
        {profileErr && (
          <div className="p-3 rounded-2xl sw-alert-danger text-[12px]">{profileErr}</div>
        )}

        <form onSubmit={handleSaveProfile} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-[12px] font-semibold text-[var(--sw-text-secondary)] mb-1.5 ml-1">
                Nome completo
              </label>
              <input
                type="text"
                required
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                className="w-full sw-input rounded-2xl px-4 py-3 text-[14px]"
              />
            </div>

            <div>
              <label className="block text-[12px] font-semibold text-[var(--sw-text-secondary)] mb-1.5 ml-1">
                E-mail
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nome@exemplo.com"
                className="w-full sw-input rounded-2xl px-4 py-3 text-[14px]"
              />
            </div>

            <div>
              <label className="block text-[12px] font-semibold text-[var(--sw-text-secondary)] mb-1.5 ml-1">
                Telefone
              </label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+55 81 99999-0000"
                className="w-full sw-input rounded-2xl px-4 py-3 text-[14px] tabular-nums"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={savingProfile}
            className="samsung-btn-primary px-6 py-3 text-[13px] font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <Save size={15} />
            {savingProfile ? 'Salvando...' : 'Salvar alterações'}
          </button>
        </form>
      </section>

      {/* Alterar Senha */}
      <section className="samsung-card p-6 sm:p-7 space-y-4">
        <div className="flex items-center gap-2">
          <KeyRound size={18} className="text-[var(--sw-blue)]" />
          <h2 className="text-[17px] font-bold text-[var(--sw-text)]">Alterar senha</h2>
        </div>

        {pwdMsg && (
          <div className="p-3 rounded-2xl sw-alert-success text-[12px] flex items-center gap-2">
            <CheckCircle2 size={15} /> {pwdMsg}
          </div>
        )}
        {pwdErr && (
          <div className="p-3 rounded-2xl sw-alert-danger text-[12px]">{pwdErr}</div>
        )}

        <form onSubmit={handleChangePassword} className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <input
            type="password"
            required
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            placeholder="Senha atual"
            className="sw-input rounded-2xl px-4 py-3 text-[13px]"
          />
          <input
            type="password"
            required
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="Nova senha (mín. 6)"
            className="sw-input rounded-2xl px-4 py-3 text-[13px]"
          />
          <input
            type="password"
            required
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Confirmar nova senha"
            className="sw-input rounded-2xl px-4 py-3 text-[13px]"
          />
          <div className="sm:col-span-3">
            <button
              type="submit"
              disabled={savingPwd}
              className="samsung-btn-outline px-6 py-2.5 text-[13px] font-semibold cursor-pointer disabled:opacity-50"
            >
              {savingPwd ? 'Atualizando...' : 'Atualizar senha'}
            </button>
          </div>
        </form>
      </section>

      {/* Zona de Perigo: Encerramento */}
      <section className="samsung-card p-6 sm:p-7 space-y-4 border-[var(--sw-danger-border)]">
        <div className="flex items-start gap-3">
          <AlertTriangle size={20} className="text-[var(--sw-danger)] shrink-0 mt-0.5" />
          <div>
            <h2 className="text-[17px] font-bold text-[var(--sw-danger)]">
              Encerrar conta e cancelar cartões
            </h2>
            <p className="text-[12px] text-[var(--sw-text-secondary)] mt-1 leading-relaxed">
              Esta ação encerra a conta no Banco Samsung Brasil S.A., cancela automaticamente todos os cartões vinculados e remove suas chaves Pix do DICT. O saldo precisa estar em <strong>R$ 0,00</strong>.
            </p>
          </div>
        </div>

        {closeErr && (
          <div className="p-3 rounded-2xl sw-alert-danger text-[12px]">{closeErr}</div>
        )}

        <form onSubmit={handleCloseAccount} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <input
              type="password"
              required
              value={closePassword}
              onChange={(e) => setClosePassword(e.target.value)}
              placeholder="Confirme sua senha atual"
              className="sw-input rounded-2xl px-4 py-3 text-[13px]"
            />
            <input
              type="text"
              maxLength={240}
              value={closeReason}
              onChange={(e) => setCloseReason(e.target.value)}
              placeholder="Motivo (opcional)"
              className="sw-input rounded-2xl px-4 py-3 text-[13px]"
            />
          </div>

          <label className="flex items-center gap-2.5 text-[12px] text-[var(--sw-text-secondary)] cursor-pointer">
            <input
              type="checkbox"
              checked={confirmClose}
              onChange={(e) => setConfirmClose(e.target.checked)}
              className="rounded accent-[#c81e1e]"
            />
            Entendo que esta ação é irreversível e cancelará todos os meus cartões.
          </label>

          <button
            type="submit"
            disabled={closing}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#c81e1e] hover:bg-[#a61818] text-white text-[13px] font-semibold cursor-pointer disabled:opacity-50 transition-colors"
          >
            <Trash2 size={15} />
            {closing ? 'Encerrando conta...' : 'Encerrar conta definitivamente'}
          </button>
        </form>
      </section>
    </div>
  );
}