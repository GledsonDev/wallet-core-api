'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { QRCodeSVG } from 'qrcode.react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  KeyRound,
  Plus,
  QrCode,
  RefreshCw,
  Send,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { api } from '@/lib/api';
import { SamsungLoader } from '@/components/SamsungLoader';

interface PixKeyItem {
  id: string;
  keyType: string;
  keyValue: string;
}

export default function PixKeysPage() {
  const router = useRouter();
  const [keys, setKeys] = useState<PixKeyItem[]>([]);
  const [cpfMasked, setCpfMasked] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  // Nova chave
  const [keyType, setKeyType] = useState('RANDOM');
  const [keyValue, setKeyValue] = useState('');
  const [busyKey, setBusyKey] = useState(false);

  // Cobrança QR Code
  const [chargeAmount, setChargeAmount] = useState('');
  const [chargeInfo, setChargeInfo] = useState('');
  const [qrPayload, setQrPayload] = useState('');
  const [copiedQr, setCopiedQr] = useState(false);
  const [busyQr, setBusyQr] = useState(false);

  async function loadKeys() {
    setLoading(true);
    setError('');
    try {
      const [kRes, pRes] = await Promise.all([
        api.get<PixKeyItem[]>('/pix/keys'),
        api.get<{ cpfMasked?: string }>('/profile').catch(() => ({ data: {} as { cpfMasked?: string } })),
      ]);
      setKeys(Array.isArray(kRes.data) ? kRes.data : []);
      if (pRes.data?.cpfMasked) setCpfMasked(pRes.data.cpfMasked);
    } catch (err: any) {
      if (err.response?.status === 401) router.replace('/login');
      else setError('Não foi possível carregar suas chaves Pix.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!localStorage.getItem('wallet_token')) {
      router.replace('/login');
      return;
    }
    loadKeys();
  }, [router]);

  const hasCpfKey = keys.some((k) => (k.keyType || '').toUpperCase() === 'CPF');
  const needsManualInput = keyType === 'EMAIL' || keyType === 'PHONE';

  async function handleRegisterKey(e: React.FormEvent) {
    e.preventDefault();
    setBusyKey(true);
    setError('');
    setNotice('');
    try {
      await api.post('/pix/keys', {
        keyType,
        // Para CPF e RANDOM o backend usa automaticamente o CPF do titular / gera EVP
        keyValue: needsManualInput ? keyValue.trim() : '',
      });
      setKeyValue('');
      setNotice(
        keyType === 'CPF'
          ? 'Seu CPF foi cadastrado como chave Pix com sucesso!'
          : 'Chave Pix cadastrada com sucesso!'
      );
      await loadKeys();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Erro ao cadastrar chave Pix.');
    } finally {
      setBusyKey(false);
    }
  }

  async function handleDeleteKey(id: string) {
    try {
      await api.delete(`/pix/keys/${id}`);
      setNotice('Chave Pix removida.');
      await loadKeys();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Erro ao remover chave.');
    }
  }

  async function handleGenerateQr(e: React.FormEvent) {
    e.preventDefault();
    setBusyQr(true);
    setError('');
    try {
      const res = await api.post<{ brCode?: string; payload?: string }>('/pix/brcode/dynamic', {
        amount: chargeAmount ? Number(chargeAmount.replace(',', '.')) : 0,
        infoPagador: chargeInfo.trim() || 'Recebimento Pix',
      });
      setQrPayload(res.data?.brCode || res.data?.payload || '');
    } catch (err: any) {
      setError(err.response?.data?.message || 'Cadastre ao menos uma chave Pix para gerar QR Code.');
    } finally {
      setBusyQr(false);
    }
  }

  return (
    <div className="max-w-[1480px] mx-auto px-4 sm:px-6 lg:px-10 py-8 space-y-6 sw-fade-in">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <Link href="/" className="inline-flex items-center gap-1.5 text-[13px] font-medium text-(--sw-text-secondary) hover:text-(--sw-text)">
            <ArrowLeft size={15} /> Voltar ao início
          </Link>
          <h1 className="text-[28px] lg:text-[32px] font-bold tracking-tight text-(--sw-text)">Minhas Chaves e QR Pix</h1>
          <p className="text-[13px] text-(--sw-text-secondary)">
            Gerencie suas chaves Pix cadastradas e gere QR Codes para receber pagamentos na hora.
          </p>
        </div>
        <div className="flex gap-2">
          <Link href="/transfers" className="samsung-btn-blue inline-flex items-center gap-1.5 px-5 py-2.5 text-[13px] font-semibold">
            <Send size={14} /> Enviar Pix
          </Link>
          <button type="button" onClick={loadKeys} className="inline-flex items-center gap-2 px-4 py-2.5 samsung-btn-outline text-[13px] font-semibold cursor-pointer">
            <RefreshCw size={15} /> Atualizar
          </button>
        </div>
      </header>

      {notice && <div className="p-3.5 rounded-2xl sw-alert-success text-[13px] flex items-center gap-2"><CheckCircle2 size={16} /> <span>{notice}</span></div>}
      {error && <div className="p-3.5 rounded-2xl sw-alert-danger text-[13px] flex items-center gap-2"><AlertCircle size={16} /> <span>{error}</span></div>}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* MINHAS CHAVES */}
        <section className="lg:col-span-7 samsung-card sw-card-enter sw-stagger-1 p-6 space-y-5">
          <div className="flex items-center gap-2">
            <KeyRound size={18} className="text-(--sw-blue)" />
            <h2 className="text-[17px] font-bold text-(--sw-text)">Chaves Pix cadastradas ({keys.length})</h2>
          </div>

          <form onSubmit={handleRegisterKey} className="space-y-3">
            <div className="flex flex-col sm:flex-row gap-2.5">
              <select
                value={keyType}
                onChange={(e) => {
                  setKeyType(e.target.value);
                  setKeyValue('');
                  setError('');
                }}
                className="sw-input rounded-2xl px-4 py-2.5 text-[13px]"
              >
                <option value="RANDOM">Chave Aleatória (EVP)</option>
                <option value="CPF" disabled={hasCpfKey}>
                  {hasCpfKey ? 'Meu CPF (já cadastrado)' : 'Meu CPF'}
                </option>
                <option value="EMAIL">E-mail</option>
                <option value="PHONE">Celular</option>
              </select>

              {needsManualInput && (
                <input
                  type={keyType === 'EMAIL' ? 'email' : 'text'}
                  required
                  value={keyValue}
                  onChange={(e) => setKeyValue(e.target.value)}
                  placeholder={keyType === 'EMAIL' ? 'nome@exemplo.com' : '+5511999990000'}
                  className="flex-1 sw-input rounded-2xl px-4 py-2.5 text-[13px]"
                />
              )}

              <button
                type="submit"
                disabled={busyKey || (keyType === 'CPF' && hasCpfKey)}
                className="samsung-btn-blue inline-flex items-center justify-center gap-1.5 px-5 py-2.5 text-[12.5px] font-semibold cursor-pointer disabled:opacity-50"
              >
                <Plus size={14} /> {busyKey ? 'Registrando...' : keyType === 'CPF' ? 'Cadastrar meu CPF' : 'Registrar chave'}
              </button>
            </div>

            {keyType === 'CPF' && (
              <div className="rounded-2xl bg-(--sw-surface-muted) border border-(--sw-border) px-4 py-2.5 text-[12px] text-(--sw-text-secondary) flex items-center gap-2">
                <ShieldCheck size={15} className="text-(--sw-blue) shrink-0" />
                <span>
                  A chave Pix CPF vincula automaticamente o CPF do titular da conta
                  {cpfMasked ? (
                    <> (<strong className="font-mono text-(--sw-text)">{cpfMasked}</strong>)</>
                  ) : null}
                  , sem necessidade de digitação.
                </span>
              </div>
            )}
          </form>

          {loading ? (
            <SamsungLoader label="Carregando chaves..." size="sm" />
          ) : keys.length === 0 ? (
            <p className="text-[13px] text-(--sw-text-muted) bg-(--sw-surface-muted) rounded-2xl p-6 text-center">
              Você ainda não cadastrou nenhuma chave Pix.
            </p>
          ) : (
            <ul className="divide-y divide-(--sw-border)">
              {keys.map((k) => (
                <li key={k.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-(--sw-blue-soft) text-(--sw-blue)">{k.keyType}</span>
                    <p className="font-mono text-[13px] font-semibold text-(--sw-text) break-all mt-1">{k.keyValue}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button type="button" onClick={() => navigator.clipboard.writeText(k.keyValue)} className="p-2 rounded-full hover:bg-(--sw-surface-muted) cursor-pointer" title="Copiar chave">
                      <Copy size={14} />
                    </button>
                    <button type="button" onClick={() => handleDeleteKey(k.id)} className="p-2 rounded-full text-(--sw-danger) hover:bg-(--sw-danger-bg) cursor-pointer" title="Excluir chave">
                      <Trash2 size={14} />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* RECEBER / COBRANÇA QR CODE */}
        <section className="lg:col-span-5 samsung-card sw-card-enter sw-stagger-2 p-6 space-y-4 self-start">
          <div className="flex items-center gap-2">
            <QrCode size={18} className="text-(--sw-blue)" />
            <h2 className="text-[17px] font-bold text-(--sw-text)">Cobrar com QR Code Pix</h2>
          </div>

          <form onSubmit={handleGenerateQr} className="space-y-3">
            <input type="number" step="0.01" min="0.01" required value={chargeAmount} onChange={(e) => setChargeAmount(e.target.value)} placeholder="Valor a receber (R$)" className="w-full sw-input rounded-2xl px-4 py-2.5 text-[14px] font-bold tabular-nums" />
            <input type="text" value={chargeInfo} onChange={(e) => setChargeInfo(e.target.value)} placeholder="Descrição da cobrança (opcional)" className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13px]" />
            <button type="submit" disabled={busyQr} className="w-full samsung-btn-primary py-3 text-[13px] font-semibold cursor-pointer disabled:opacity-50">
              {busyQr ? 'Gerando...' : 'Gerar QR Code Pix'}
            </button>
          </form>

          {qrPayload && (
            <div className="rounded-2xl bg-(--sw-surface-muted) p-4 flex flex-col items-center gap-3">
              <div className="p-3 bg-white rounded-2xl border border-[#e5e7eb]">
                <QRCodeSVG value={qrPayload} size={156} level="M" />
              </div>
              <p className="font-mono text-[10px] break-all text-(--sw-text-secondary) text-center">{qrPayload}</p>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(qrPayload);
                  setCopiedQr(true);
                  setTimeout(() => setCopiedQr(false), 1600);
                }}
                className="samsung-btn-outline inline-flex items-center gap-1.5 px-4 py-2 text-[12px] font-semibold cursor-pointer"
              >
                {copiedQr ? <Check size={14} /> : <Copy size={14} />}
                {copiedQr ? 'Copiado!' : 'Copiar Pix Copia e Cola'}
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
