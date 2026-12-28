'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  CheckCircle2,
  QrCode,
  Send,
  Sparkles,
} from 'lucide-react';
import { api } from '@/lib/api';
import { AuthStepUpModal } from '@/components/AuthStepUpModal';

type TransferTab = 'pix' | 'copypaste' | 'account' | 'ted';

export default function TransfersPage() {
  const router = useRouter();
  const [tab, setTab] = useState<TransferTab>('pix');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  // Pix padrão
  const [pixKey, setPixKey] = useState('');
  const [pixAmount, setPixAmount] = useState('');
  const [pixInfo, setPixInfo] = useState('');

  // Pix Copia e Cola
  const [brCode, setBrCode] = useState('');
  const [parsedPix, setParsedPix] = useState<{ key?: string; amount?: number; merchantName?: string } | null>(null);

  // Agência & Conta / TED
  const [bankCode, setBankCode] = useState('001');
  const [bankName, setBankName] = useState('Banco do Brasil S.A.');
  const [branch, setBranch] = useState('0001');
  const [accNumber, setAccNumber] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [recipientCpf, setRecipientCpf] = useState('');
  const [bankAmount, setBankAmount] = useState('');
  const [bankDesc, setBankDesc] = useState('');

  const [authOpen, setAuthOpen] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authErr, setAuthErr] = useState('');

  useEffect(() => {
    if (!localStorage.getItem('wallet_token')) router.replace('/login');
  }, [router]);

  async function handleParseBrCode() {
    setError('');
    setParsedPix(null);
    try {
      const res = await api.post<any>('/pix/brcode/parse', { brCode: brCode.trim() });
      const d = res.data;
      setParsedPix({
        key: d.pixKey || d.key || d.merchantAccountInfo,
        amount: Number(d.amount || 0),
        merchantName: d.merchantName || 'Recebedor Pix',
      });
      if (d.pixKey || d.key) setPixKey(d.pixKey || d.key);
      if (d.amount) setPixAmount(String(d.amount));
    } catch (err: any) {
      setError(err.response?.data?.message || 'Código Pix Copia e Cola inválido.');
    }
  }

  async function handleConfirmTransfer(creds: { password: string; stoken: string }) {
    setAuthBusy(true);
    setAuthErr('');
    setNotice('');
    try {
      if (tab === 'pix' || tab === 'copypaste') {
        const keyToSend = tab === 'copypaste' ? parsedPix?.key || pixKey : pixKey;
        const amt = Number((tab === 'copypaste' && parsedPix?.amount ? String(parsedPix.amount) : pixAmount).replace(',', '.'));
        const res = await api.post<{ id?: string; transactionId?: string }>('/pix', {
          destinationKey: keyToSend.trim(),
          amount: amt,
          infoPagador: pixInfo.trim() || (tab === 'copypaste' ? 'Pix Copia e Cola' : 'Transferência Pix'),
          idempotencyKey: `pix-${crypto.randomUUID()}`,
          password: creds.password,
          stoken: creds.stoken,
        });
        setNotice(`Pix de R$ ${amt.toFixed(2)} enviado instantaneamente!`);
        setPixKey('');
        setPixAmount('');
        setBrCode('');
        setParsedPix(null);
        const txId = res.data?.transactionId || res.data?.id;
        if (txId) setNotice(`Pix enviado com sucesso! Comprovante disponível no Extrato.`);
      } else {
        const res = await api.post<{ message: string; transactionId?: string }>('/transfers/bank', {
          rail: tab === 'ted' ? 'TED' : 'PIX_ACCOUNT',
          bankCode,
          bankName,
          branch,
          accountNumber: accNumber,
          recipientName,
          recipientCpf,
          amount: Number(bankAmount.replace(',', '.')),
          description: bankDesc,
          password: creds.password,
          stoken: creds.stoken,
        });
        setNotice(res.data?.message || 'Transferência realizada com sucesso!');
        setBankAmount('');
        setAccNumber('');
      }
      setAuthOpen(false);
    } catch (err: any) {
      setAuthErr(err.response?.data?.message || 'Erro ao autorizar transferência.');
    } finally {
      setAuthBusy(false);
    }
  }

  return (
    <div className="max-w-[1480px] mx-auto px-4 sm:px-6 lg:px-10 py-8 space-y-6 sw-fade-in">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1.5">
          <Link href="/" className="inline-flex items-center gap-1.5 text-[13px] font-medium text-(--sw-text-secondary) hover:text-(--sw-text)">
            <ArrowLeft size={15} /> Voltar ao início
          </Link>
          <h1 className="text-[28px] font-bold tracking-tight text-(--sw-text)">Transferências</h1>
          <p className="text-[13px] text-(--sw-text-secondary)">
            Pix é a opção padrão recomendada (gratuito e instantâneo 24h), com suporte a Copia e Cola, Agência/Conta e TED.
          </p>
        </div>
        <Link href="/pix" className="samsung-btn-outline px-4 py-2 text-[12px] font-semibold self-start">
          Gerenciar Chaves &amp; QR Pix
        </Link>
      </header>

      <div className="flex flex-wrap gap-2">
        {[
          { id: 'pix', label: 'Pix por Chave (Padrão)', icon: Sparkles },
          { id: 'copypaste', label: 'Pix Copia e Cola', icon: QrCode },
          { id: 'account', label: 'Agência e Conta (Pix)', icon: Building2 },
          { id: 'ted', label: 'TED Bancária', icon: Send },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => { setTab(id as TransferTab); setError(''); setNotice(''); }}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-[12.5px] font-semibold cursor-pointer ${
              tab === id ? 'samsung-btn-tab-active' : 'samsung-btn-tab'
            }`}
          >
            <Icon size={14} /> {label}
          </button>
        ))}
      </div>

      {notice && <div className="p-3.5 rounded-2xl sw-alert-success text-[13px] flex items-center gap-2"><CheckCircle2 size={16} /> <span>{notice}</span></div>}
      {error && <div className="p-3.5 rounded-2xl sw-alert-danger text-[13px] flex items-center gap-2"><AlertCircle size={16} /> <span>{error}</span></div>}

      <div className="samsung-card p-7 space-y-5">
        {tab === 'pix' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setAuthErr('');
              setAuthOpen(true);
            }}
            className="space-y-4"
          >
            <input type="text" required value={pixKey} onChange={(e) => setPixKey(e.target.value)} placeholder="Chave Pix (CPF, e-mail, celular ou chave aleatória)" className="w-full sw-input rounded-2xl px-4 py-3 text-[13.5px]" />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input type="number" step="0.01" min="0.01" required value={pixAmount} onChange={(e) => setPixAmount(e.target.value)} placeholder="Valor R$" className="sw-input rounded-2xl px-4 py-3 text-[14px] font-bold tabular-nums" />
              <input type="text" value={pixInfo} onChange={(e) => setPixInfo(e.target.value)} placeholder="Descrição (opcional)" className="sw-input rounded-2xl px-4 py-3 text-[13.5px]" />
            </div>
            <button type="submit" className="w-full samsung-btn-blue py-3.5 text-[14px] font-semibold cursor-pointer">
              Transferir via Pix (senha + SToken)
            </button>
          </form>
        )}

        {tab === 'copypaste' && (
          <div className="space-y-4">
            <textarea rows={3} value={brCode} onChange={(e) => setBrCode(e.target.value)} placeholder="Cole aqui o código EMV Pix Copia e Cola..." className="w-full sw-input rounded-2xl p-4 text-[12.5px] font-mono" />
            <button type="button" onClick={handleParseBrCode} className="samsung-btn-outline px-5 py-2.5 text-[12.5px] font-semibold cursor-pointer">
              Ler código Pix
            </button>
            {parsedPix && (
              <div className="rounded-2xl bg-(--sw-surface-muted) p-4 space-y-2 text-[13px]">
                <p>Recebedor: <strong>{parsedPix.merchantName}</strong></p>
                <p>Chave/Destino: <span className="font-mono text-[12px]">{parsedPix.key || 'QR Dinâmico'}</span></p>
                {parsedPix.amount ? <p>Valor: <strong className="text-(--sw-blue)">R$ {parsedPix.amount.toFixed(2)}</strong></p> : (
                  <input type="number" step="0.01" min="0.01" value={pixAmount} onChange={(e) => setPixAmount(e.target.value)} placeholder="Informe o valor R$" className="sw-input rounded-2xl px-4 py-2 text-[13px]" />
                )}
                <button type="button" onClick={() => { setAuthErr(''); setAuthOpen(true); }} className="w-full samsung-btn-blue py-3 text-[13px] font-semibold cursor-pointer mt-2">
                  Confirmar pagamento Pix Copia e Cola
                </button>
              </div>
            )}
          </div>
        )}

        {(tab === 'account' || tab === 'ted') && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setAuthErr('');
              setAuthOpen(true);
            }}
            className="space-y-3.5"
          >
            {tab === 'ted' && (
              <div className="p-3 rounded-2xl bg-(--sw-blue-soft) text-(--sw-blue) text-[12px]">
                Dica: o <strong>Pix por Agência e Conta</strong> cai na hora 24/7. A <strong>TED</strong> opera em dias úteis no horário bancário (06h30–17h).
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input type="text" required value={bankCode} onChange={(e) => setBankCode(e.target.value)} placeholder="Código COMPE (ex.: 001)" className="sw-input rounded-2xl px-4 py-2.5 text-[13px] font-mono" />
              <input type="text" required value={bankName} onChange={(e) => setBankName(e.target.value)} placeholder="Instituição" className="sm:col-span-2 sw-input rounded-2xl px-4 py-2.5 text-[13px]" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input type="text" required value={branch} onChange={(e) => setBranch(e.target.value)} placeholder="Agência" className="sw-input rounded-2xl px-4 py-2.5 text-[13px] font-mono" />
              <input type="text" required value={accNumber} onChange={(e) => setAccNumber(e.target.value)} placeholder="Conta com dígito" className="sw-input rounded-2xl px-4 py-2.5 text-[13px] font-mono" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input type="text" required value={recipientName} onChange={(e) => setRecipientName(e.target.value)} placeholder="Nome completo do favorecido" className="sw-input rounded-2xl px-4 py-2.5 text-[13px]" />
              <input type="text" value={recipientCpf} onChange={(e) => setRecipientCpf(e.target.value)} placeholder="CPF/CNPJ do favorecido" className="sw-input rounded-2xl px-4 py-2.5 text-[13px] font-mono" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input type="number" step="0.01" min="0.01" required value={bankAmount} onChange={(e) => setBankAmount(e.target.value)} placeholder="Valor R$" className="sw-input rounded-2xl px-4 py-2.5 text-[14px] font-bold tabular-nums" />
              <input type="text" value={bankDesc} onChange={(e) => setBankDesc(e.target.value)} placeholder="Descrição (opcional)" className="sw-input rounded-2xl px-4 py-2.5 text-[13px]" />
            </div>
            <button type="submit" className="w-full samsung-btn-blue py-3.5 text-[14px] font-semibold cursor-pointer">
              {tab === 'ted' ? 'Enviar TED (senha + SToken)' : 'Enviar Pix por Agência e Conta (senha + SToken)'}
            </button>
          </form>
        )}
      </div>

      <AuthStepUpModal
        open={authOpen}
        title="Autorizar transferência"
        busy={authBusy}
        error={authErr}
        onClose={() => { setAuthOpen(false); setAuthErr(''); }}
        onConfirm={handleConfirmTransfer}
      />
    </div>
  );
}
