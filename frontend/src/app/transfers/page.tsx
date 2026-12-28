'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  FileText,
  Info,
  QrCode,
  RotateCcw,
  Search,
  Send,
  Sparkles,
  UserCheck,
  Wallet,
} from 'lucide-react';
import { api } from '@/lib/api';
import { AuthStepUpModal } from '@/components/AuthStepUpModal';

type TransferTab = 'pix' | 'copypaste' | 'account' | 'ted';
type FundingSource = 'CHECKING' | 'CREDIT_CARD';

interface CreditCardOption {
  id: string;
  nickname: string;
  brand: string;
  tier: string;
  cardNumberMasked: string;
  creditLimit: number;
  availableLimit: number;
  dueDay: number;
}

interface TransferContext {
  balance: number;
  overdraftEnabled: boolean;
  overdraftLimit: number;
  overdraftUsed: number;
  overdraftAvailable: number;
  overdraftMonthlyRate: number;
  overdraftCetMonthly: number;
  overdraftCetAnnual: number;
  adEmergencyLimit: number;
  adFee: number;
  adMonthlyRate: number;
  creditCardMonthlyRate: number;
  creditCards: CreditCardOption[];
}

interface PixRecipient {
  found: boolean;
  sameAccount?: boolean;
  recipientName: string;
  documentMasked: string;
  bankCode: string;
  bankName: string;
  ispb: string;
  branch: string;
  accountNumber: string;
  keyType: string;
  keyValue: string;
}

interface TransferPreview {
  fundingSource: FundingSource;
  fundingMode: 'BALANCE_ONLY' | 'OVERDRAFT' | 'ADIANTAMENTO_DEPOSITANTE' | 'INSUFFICIENT' | 'CREDIT_CARD';
  canProceed: boolean;
  warningLevel: 'NONE' | 'INFO' | 'WARNING' | 'DANGER';
  cardLabel?: string;
  availableLimit?: number;
  principalAmount: number;
  fromBalance?: number;
  overdraftCovered?: number;
  adCovered?: number;
  installments?: number;
  installmentAmount?: number;
  feeAmount: number;
  monthlyInterestRate: number;
  interestAmount: number;
  iofAmount: number;
  cetMonthly: number;
  cetAnnual: number;
  totalAmount: number;
  requiresSpecialAcceptance: boolean;
  explanation: string;
}

interface ReceiptParty {
  name: string;
  bank: string;
  documentMasked?: string | null;
  pixKey?: string | null;
  pixKeyType?: string | null;
  branch?: string | null;
  accountNumber?: string | null;
}

interface TransferReceipt {
  id?: string;
  rail: string;
  railLabel: string;
  fundingMode: string;
  amount: number;
  totalCharged: number;
  installments: number;
  installmentAmount: number;
  feeAmount: number;
  interestAmount: number;
  iofAmount: number;
  sender?: ReceiptParty;
  recipient?: ReceiptParty;
  recipientLabel: string;
  destinationDetail: string;
  description?: string;
  endToEndId?: string | null;
  timestamp: string;
  message: string;
}

function formatBRL(v: number) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v);
}

function formatPct(rate: number) {
  return `${(Number(rate || 0) * 100).toFixed(2).replace('.', ',')}%`;
}

export default function TransfersPage() {
  const router = useRouter();
  const [tab, setTab] = useState<TransferTab>('pix');
  const [ctx, setCtx] = useState<TransferContext | null>(null);
  const [error, setError] = useState('');
  const [receipt, setReceipt] = useState<TransferReceipt | null>(null);
  const [copiedReceipt, setCopiedReceipt] = useState(false);

  // Destino Pix por Chave
  const [pixKey, setPixKey] = useState('');
  const [pixLookupBusy, setPixLookupBusy] = useState(false);
  const [pixLookupErr, setPixLookupErr] = useState('');
  const [pixRecipient, setPixRecipient] = useState<PixRecipient | null>(null);

  // Destino Pix Copia e Cola
  const [brCode, setBrCode] = useState('');
  const [parsedPix, setParsedPix] = useState<{ key?: string; amount?: number; merchantName?: string } | null>(null);

  // Destino Agência/Conta ou TED
  const [bankCode, setBankCode] = useState('001');
  const [bankName, setBankName] = useState('Banco do Brasil S.A.');
  const [branch, setBranch] = useState('0001');
  const [accNumber, setAccNumber] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [recipientCpf, setRecipientCpf] = useState('');

  // Valor, descrição e forma de pagamento (Conta Corrente ou Cartão de Crédito)
  const [amountInput, setAmountInput] = useState('');
  const [description, setDescription] = useState('');
  const [fundingSource, setFundingSource] = useState<FundingSource>('CHECKING');
  const [selectedCardId, setSelectedCardId] = useState('');
  const [installments, setInstallments] = useState(1);
  const [acceptSpecialCharges, setAcceptSpecialCharges] = useState(false);

  // Prévia de custos (juros, IOF, CET, Cheque Especial / AD)
  const [preview, setPreview] = useState<TransferPreview | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  // Step-up modal
  const [authOpen, setAuthOpen] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authErr, setAuthErr] = useState('');

  async function loadContext() {
    try {
      const res = await api.get<TransferContext>('/transfers/context');
      setCtx(res.data);
      if (res.data?.creditCards?.length > 0) {
        setSelectedCardId((prev) =>
          prev && res.data.creditCards.some((c) => c.id === prev) ? prev : res.data.creditCards[0].id
        );
      }
    } catch (err: any) {
      if (err.response?.status === 401) router.replace('/login');
    }
  }

  useEffect(() => {
    if (!localStorage.getItem('wallet_token')) {
      router.replace('/login');
      return;
    }
    loadContext();
  }, [router]);

  // Calcula prévia de juros / IOF / CET / Cheque Especial / AD em tempo real
  const numericAmount = Number(amountInput.replace(',', '.'));
  useEffect(() => {
    setAcceptSpecialCharges(false);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setPreview(null);
      return;
    }
    if (fundingSource === 'CREDIT_CARD' && !selectedCardId) {
      setPreview(null);
      return;
    }

    const timer = setTimeout(async () => {
      setPreviewLoading(true);
      try {
        const res = await api.post<TransferPreview>('/transfers/preview', {
          rail: tab === 'ted' ? 'TED' : tab === 'account' ? 'PIX_ACCOUNT' : tab === 'copypaste' ? 'PIX_COPY_PASTE' : 'PIX',
          destinationKey: pixKey.trim() || undefined,
          amount: numericAmount,
          fundingSource,
          cardId: fundingSource === 'CREDIT_CARD' ? selectedCardId : null,
          installments: fundingSource === 'CREDIT_CARD' ? installments : 1,
        });
        setPreview(res.data);
      } catch {
        setPreview(null);
      } finally {
        setPreviewLoading(false);
      }
    }, 200);

    return () => clearTimeout(timer);
  }, [numericAmount, fundingSource, selectedCardId, installments, tab, pixKey]);

  async function handleLookupPixKey(overrideKey?: string) {
    const target = (overrideKey ?? pixKey).trim();
    setPixLookupErr('');
    setPixRecipient(null);
    if (!target) {
      setPixLookupErr('Digite a chave Pix para identificar quem vai receber.');
      return;
    }
    setPixLookupBusy(true);
    try {
      const res = await api.post<PixRecipient>('/transfers/pix/lookup', { key: target });
      setPixRecipient(res.data);
      if (res.data.sameAccount) {
        setPixLookupErr('Esta chave pertence à sua própria conta.');
      }
    } catch (err: any) {
      setPixLookupErr(err.response?.data?.message || 'Chave Pix não encontrada.');
    } finally {
      setPixLookupBusy(false);
    }
  }

  async function handleParseBrCode() {
    setError('');
    setParsedPix(null);
    setPixRecipient(null);
    if (!brCode.trim()) return;
    try {
      const res = await api.post<any>('/pix/brcode/parse', { brCode: brCode.trim() });
      const d = res.data;
      const key = d.pixKey || d.key || d.merchantAccountInfo || '';
      setParsedPix({
        key,
        amount: Number(d.amount || 0),
        merchantName: d.merchantName || 'Recebedor Pix',
      });
      if (key) {
        setPixKey(key);
        await handleLookupPixKey(key);
      }
      if (d.amount && Number(d.amount) > 0) {
        setAmountInput(String(Number(d.amount).toFixed(2)));
      }
    } catch (err: any) {
      setError(err.response?.data?.message || 'Código Pix Copia e Cola inválido.');
    }
  }

  function handleValidateBeforeAuth(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    if (tab === 'pix' || tab === 'copypaste') {
      if (!pixRecipient || !pixRecipient.found) {
        setError('Consulte a chave Pix para conferir os dados do recebedor antes de transferir.');
        return;
      }
      if (pixRecipient.sameAccount) {
        setError('Não é possível transferir para a sua própria conta.');
        return;
      }
    } else {
      if (!recipientName.trim() || !branch.trim() || !accNumber.trim() || !bankCode.trim()) {
        setError('Preencha banco, agência, conta e nome do favorecido.');
        return;
      }
    }

    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError('Informe um valor válido maior que zero.');
      return;
    }
    if (!preview || !preview.canProceed) {
      setError(preview?.explanation || 'Não é possível prosseguir com a forma de pagamento selecionada.');
      return;
    }
    if (preview.requiresSpecialAcceptance && !acceptSpecialCharges) {
      setError('Confirme ciência das condições de Cheque Especial ou Adiantamento a Depositante.');
      return;
    }

    setAuthErr('');
    setAuthOpen(true);
  }

  async function handleConfirmTransfer(creds: { password: string; stoken: string }) {
    setAuthBusy(true);
    setAuthErr('');
    setError('');
    try {
      const rail = tab === 'ted' ? 'TED' : tab === 'account' ? 'PIX_ACCOUNT' : tab === 'copypaste' ? 'PIX_COPY_PASTE' : 'PIX';
      const res = await api.post<any>('/transfers/execute', {
        rail,
        destinationKey: tab === 'pix' || tab === 'copypaste' ? (pixRecipient?.keyValue || pixKey.trim()) : null,
        bankCode: tab === 'account' || tab === 'ted' ? bankCode.trim() : null,
        bankName: tab === 'account' || tab === 'ted' ? bankName.trim() : null,
        branch: tab === 'account' || tab === 'ted' ? branch.trim() : null,
        accountNumber: tab === 'account' || tab === 'ted' ? accNumber.trim() : null,
        recipientName: tab === 'account' || tab === 'ted' ? recipientName.trim() : pixRecipient?.recipientName,
        recipientCpf: tab === 'account' || tab === 'ted' ? recipientCpf.trim() : null,
        amount: numericAmount,
        description: description.trim() || null,
        fundingSource,
        cardId: fundingSource === 'CREDIT_CARD' ? selectedCardId : null,
        installments: fundingSource === 'CREDIT_CARD' ? installments : 1,
        acceptSpecialCharges,
        idempotencyKey: `trf-${crypto.randomUUID()}`,
        password: creds.password,
        stoken: creds.stoken,
      });

      const d = res.data;
      const nowFormatted = new Intl.DateTimeFormat('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }).format(new Date());

      setReceipt({
        id: d.transactionId,
        rail,
        sender: d.sender,
        recipient: d.recipient,
        railLabel:
          d.fundingMode === 'CREDIT_CARD'
            ? rail === 'TED'
              ? 'TED no Crédito'
              : 'Pix no Crédito'
            : rail === 'TED'
            ? 'TED enviada'
            : rail === 'PIX_ACCOUNT'
            ? 'Pix por Agência e Conta'
            : 'Pix enviado',
        fundingMode: d.fundingMode,
        amount: Number(d.amount || numericAmount),
        totalCharged: Number(d.totalCharged || numericAmount),
        installments: Number(d.installments || 1),
        installmentAmount: Number(d.installmentAmount || numericAmount),
        feeAmount: Number(d.feeAmount || 0),
        interestAmount: Number(d.interestAmount || 0),
        iofAmount: Number(d.iofAmount || 0),
        recipientLabel: d.recipientName || pixRecipient?.recipientName || recipientName,
        destinationDetail: d.destinationSummary || '',
        description: description.trim() || undefined,
        endToEndId: d.endToEndId,
        timestamp: nowFormatted,
        message: d.message || 'Transferência concluída!',
      });

      setAuthOpen(false);
      setAmountInput('');
      setDescription('');
      setAcceptSpecialCharges(false);
      setPreview(null);
      await loadContext();
    } catch (err: any) {
      setAuthErr(err.response?.data?.message || 'Não foi possível concluir a transferência.');
    } finally {
      setAuthBusy(false);
    }
  }

  function handleCopyReceipt() {
    if (!receipt) return;
    const isPixKeyTransfer = receipt.rail === 'PIX' || receipt.rail === 'PIX_COPY_PASTE';
    const text = [
      `COMPROVANTE · ${receipt.railLabel.toUpperCase()}`,
      `Valor: ${formatBRL(receipt.amount)}`,
      receipt.fundingMode === 'CREDIT_CARD'
        ? `Lançado na fatura: ${receipt.installments}x de ${formatBRL(receipt.installmentAmount)} (Total ${formatBRL(receipt.totalCharged)})`
        : '',
      `Data/Hora: ${receipt.timestamp}`,
      receipt.endToEndId ? `ID E2E: ${receipt.endToEndId}` : '',
      ``,
      `QUEM ENVIOU (PAGADOR):`,
      receipt.sender ? `Nome: ${receipt.sender.name}` : '',
      receipt.sender ? `Banco: ${receipt.sender.bank}` : `Banco: 999 - Banco Samsung Brasil S.A.`,
      receipt.sender?.documentMasked ? `CPF: ${receipt.sender.documentMasked}` : '',
      receipt.sender?.branch && receipt.sender?.accountNumber ? `Agência: ${receipt.sender.branch} | Conta: ${receipt.sender.accountNumber}` : '',
      ``,
      `QUEM RECEBEU (FAVORECIDO):`,
      `Nome: ${receipt.recipient?.name || receipt.recipientLabel}`,
      receipt.recipient?.bank ? `Banco: ${receipt.recipient.bank}` : '',
      receipt.recipient?.documentMasked ? `CPF/CNPJ: ${receipt.recipient.documentMasked}` : '',
      isPixKeyTransfer && receipt.recipient?.pixKey
        ? `Chave Pix: ${receipt.recipient.pixKey}`
        : receipt.recipient?.branch && receipt.recipient?.accountNumber
        ? `Agência: ${receipt.recipient.branch} | Conta: ${receipt.recipient.accountNumber}`
        : receipt.destinationDetail,
    ]
      .filter((line) => line !== undefined && line !== null)
      .join('\n');
    navigator.clipboard.writeText(text);
    setCopiedReceipt(true);
    setTimeout(() => setCopiedReceipt(false), 1800);
  }

  const recipientSummaryName =
    tab === 'pix' || tab === 'copypaste' ? pixRecipient?.recipientName : recipientName.trim();
  const recipientSummaryBank =
    tab === 'pix' || tab === 'copypaste'
      ? pixRecipient
        ? `${pixRecipient.bankCode} - ${pixRecipient.bankName}`
        : ''
      : bankCode && bankName
      ? `${bankCode} - ${bankName}`
      : '';
  const recipientSummaryAccount =
    tab === 'pix' || tab === 'copypaste'
      ? pixRecipient
        ? `Ag. ${pixRecipient.branch} · Cc. ${pixRecipient.accountNumber} · CPF ${pixRecipient.documentMasked}`
        : ''
      : branch && accNumber
      ? `Ag. ${branch} · Cc. ${accNumber}${recipientCpf ? ` · Doc. ${recipientCpf}` : ''}`
      : '';

  const submitLabel =
    tab === 'ted'
      ? fundingSource === 'CREDIT_CARD'
        ? 'Enviar TED no Crédito'
        : 'Enviar TED'
      : fundingSource === 'CREDIT_CARD'
      ? 'Transferir no Crédito'
      : tab === 'copypaste'
      ? 'Pagar Pix'
      : 'Transferir';

  return (
    <div className="max-w-[1480px] mx-auto px-4 sm:px-6 lg:px-10 py-8 space-y-6 sw-fade-in">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1.5">
          <Link href="/" className="inline-flex items-center gap-1.5 text-[13px] font-medium text-(--sw-text-secondary) hover:text-(--sw-text)">
            <ArrowLeft size={15} /> Voltar ao início
          </Link>
          <h1 className="text-[28px] lg:text-[32px] font-bold tracking-tight text-(--sw-text)">Transferências</h1>
          <p className="text-[13px] text-(--sw-text-secondary)">
            Escolha quem vai receber, defina se paga com saldo em conta ou cartão de crédito e revise todos os dados antes de confirmar.
          </p>
        </div>
        <Link href="/pix" className="samsung-btn-outline px-4 py-2 text-[12.5px] font-semibold self-start">
          Minhas Chaves &amp; QR Pix
        </Link>
      </header>

      <div className="flex flex-wrap gap-2">
        {[
          { id: 'pix', label: 'Pix por Chave', icon: Sparkles },
          { id: 'copypaste', label: 'Pix Copia e Cola', icon: QrCode },
          { id: 'account', label: 'Agência e Conta (Pix)', icon: Building2 },
          { id: 'ted', label: 'TED', icon: Send },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => {
              setTab(id as TransferTab);
              setError('');
              setPixLookupErr('');
              setReceipt(null);
            }}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-[12.5px] font-semibold cursor-pointer ${
              tab === id ? 'samsung-btn-tab-active' : 'samsung-btn-tab'
            }`}
          >
            <Icon size={14} /> {label}
          </button>
        ))}
      </div>

      {error && (
        <div className="p-3.5 rounded-2xl sw-alert-danger text-[13px] flex items-center gap-2">
          <AlertCircle size={16} className="shrink-0" /> <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* COLUNA ESQUERDA: DADOS DO RECEBEDOR + VALOR + FORMA DE PAGAMENTO */}
        <form onSubmit={handleValidateBeforeAuth} className="xl:col-span-7 samsung-card sw-card-enter p-6 sm:p-7 space-y-6">
          {/* 1. DESTINATÁRIO */}
          <div className="space-y-3">
            <h2 className="text-[15px] font-bold text-(--sw-text)">1. Quem vai receber</h2>

            {tab === 'pix' && (
              <div className="space-y-2.5">
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    type="text"
                    value={pixKey}
                    onChange={(e) => {
                      setPixKey(e.target.value);
                      if (pixRecipient) setPixRecipient(null);
                      setPixLookupErr('');
                    }}
                    placeholder="Digite a chave Pix (CPF, e-mail, celular ou aleatória)"
                    className="flex-1 sw-input rounded-2xl px-4 py-3 text-[13.5px]"
                  />
                  <button
                    type="button"
                    disabled={pixLookupBusy}
                    onClick={() => handleLookupPixKey()}
                    className="samsung-btn-primary px-5 py-3 text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    <Search size={15} /> {pixLookupBusy ? 'Consultando...' : 'Consultar'}
                  </button>
                </div>

                {pixLookupErr && (
                  <p className="text-[12px] text-(--sw-danger) flex items-center gap-1.5">
                    <AlertCircle size={14} /> {pixLookupErr}
                  </p>
                )}

                {pixRecipient && !pixRecipient.sameAccount && (
                  <div className="rounded-2xl bg-(--sw-success-bg)/55 border border-(--sw-success)/30 p-4 flex items-start gap-3 sw-pop-in">
                    <span className="w-9 h-9 rounded-full bg-(--sw-success) text-white flex items-center justify-center shrink-0">
                      <UserCheck size={17} />
                    </span>
                    <div className="text-[12.5px] space-y-0.5 min-w-0">
                      <p className="font-bold text-(--sw-text) text-[14px]">{pixRecipient.recipientName}</p>
                      <p className="text-(--sw-text-secondary)">
                        {pixRecipient.bankCode} - {pixRecipient.bankName}
                      </p>
                      <p className="text-[11.5px] text-(--sw-text-muted) font-mono">
                        CPF {pixRecipient.documentMasked} · Ag. {pixRecipient.branch} · Cc. {pixRecipient.accountNumber}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}

            {tab === 'copypaste' && (
              <div className="space-y-3">
                <textarea
                  rows={3}
                  value={brCode}
                  onChange={(e) => setBrCode(e.target.value)}
                  placeholder="Cole aqui o código Pix Copia e Cola..."
                  className="w-full sw-input rounded-2xl p-4 text-[12.5px] font-mono"
                />
                <button
                  type="button"
                  onClick={handleParseBrCode}
                  className="samsung-btn-primary px-5 py-2.5 text-[12.5px] font-semibold cursor-pointer"
                >
                  Identificar destinatário
                </button>

                {pixRecipient && (
                  <div className="rounded-2xl bg-(--sw-success-bg)/55 border border-(--sw-success)/30 p-4 flex items-start gap-3 sw-pop-in">
                    <UserCheck size={18} className="text-(--sw-success) shrink-0 mt-0.5" />
                    <div className="text-[12.5px] space-y-0.5">
                      <p className="font-bold text-(--sw-text)">{pixRecipient.recipientName}</p>
                      <p className="text-(--sw-text-secondary)">{pixRecipient.bankCode} - {pixRecipient.bankName}</p>
                      <p className="text-[11.5px] text-(--sw-text-muted) font-mono">
                        CPF {pixRecipient.documentMasked} · Chave {pixRecipient.keyValue}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}

            {(tab === 'account' || tab === 'ted') && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input type="text" required value={bankCode} onChange={(e) => setBankCode(e.target.value)} placeholder="Código do banco" className="sw-input rounded-2xl px-4 py-2.5 text-[13px] font-mono" />
                  <input type="text" required value={bankName} onChange={(e) => setBankName(e.target.value)} placeholder="Nome do banco" className="sm:col-span-2 sw-input rounded-2xl px-4 py-2.5 text-[13px]" />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <input type="text" required value={branch} onChange={(e) => setBranch(e.target.value)} placeholder="Agência" className="sw-input rounded-2xl px-4 py-2.5 text-[13px] font-mono" />
                  <input type="text" required value={accNumber} onChange={(e) => setAccNumber(e.target.value)} placeholder="Conta com dígito" className="sw-input rounded-2xl px-4 py-2.5 text-[13px] font-mono" />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input type="text" required value={recipientName} onChange={(e) => setRecipientName(e.target.value)} placeholder="Nome completo do favorecido" className="sw-input rounded-2xl px-4 py-2.5 text-[13px]" />
                  <input type="text" value={recipientCpf} onChange={(e) => setRecipientCpf(e.target.value)} placeholder="CPF ou CNPJ" className="sw-input rounded-2xl px-4 py-2.5 text-[13px] font-mono" />
                </div>
              </div>
            )}
          </div>

          {/* 2. VALOR E DESCRIÇÃO */}
          <div className="space-y-3 pt-4 border-t border-(--sw-border)">
            <h2 className="text-[15px] font-bold text-(--sw-text)">2. Valor da transferência</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-(--sw-text-secondary) mb-1">Valor (R$)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  placeholder="0,00"
                  className="w-full sw-input rounded-2xl px-4 py-3 text-[18px] font-extrabold tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-(--sw-text-secondary) mb-1">Descrição (opcional)</label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Ex.: Pagamento, aluguel"
                  className="w-full sw-input rounded-2xl px-4 py-3 text-[13.5px]"
                />
              </div>
            </div>
          </div>

          {/* 3. FORMA DE PAGAMENTO (CONTA CORRENTE OU CARTÃO DE CRÉDITO) */}
          <div className="space-y-3 pt-4 border-t border-(--sw-border)">
            <h2 className="text-[15px] font-bold text-(--sw-text)">3. Como deseja pagar</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setFundingSource('CHECKING')}
                className={`p-4 rounded-2xl border text-left transition-all cursor-pointer space-y-1 ${
                  fundingSource === 'CHECKING'
                    ? 'border-(--sw-blue) bg-(--sw-blue-soft)/60 ring-2 ring-(--sw-blue)/20'
                    : 'border-(--sw-border) bg-(--sw-surface-muted)'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 text-[13.5px] font-bold text-(--sw-text)">
                    <Wallet size={16} className="text-(--sw-blue)" /> Conta Corrente
                  </span>
                  {fundingSource === 'CHECKING' && <CheckCircle2 size={16} className="text-(--sw-blue)" />}
                </div>
                <p className="text-[12px] text-(--sw-text-secondary) tabular-nums">
                  Saldo: <strong>{ctx ? formatBRL(ctx.balance) : '—'}</strong>
                </p>
                {ctx?.overdraftEnabled && (
                  <p className="text-[11px] text-(--sw-text-muted) tabular-nums">
                    Cheque Especial disp.: {formatBRL(ctx.overdraftAvailable)}
                  </p>
                )}
              </button>

              <button
                type="button"
                disabled={!ctx || ctx.creditCards.length === 0}
                onClick={() => setFundingSource('CREDIT_CARD')}
                className={`p-4 rounded-2xl border text-left transition-all cursor-pointer space-y-1 disabled:opacity-45 ${
                  fundingSource === 'CREDIT_CARD'
                    ? 'border-(--sw-blue) bg-(--sw-blue-soft)/60 ring-2 ring-(--sw-blue)/20'
                    : 'border-(--sw-border) bg-(--sw-surface-muted)'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 text-[13.5px] font-bold text-(--sw-text)">
                    <CreditCard size={16} className="text-(--sw-blue)" /> Cartão de Crédito
                  </span>
                  {fundingSource === 'CREDIT_CARD' && <CheckCircle2 size={16} className="text-(--sw-blue)" />}
                </div>
                <p className="text-[12px] text-(--sw-text-secondary)">
                  {ctx && ctx.creditCards.length > 0
                    ? `Pague na fatura em até 12x · ${formatPct(ctx.creditCardMonthlyRate)} a.m.`
                    : 'Nenhum cartão de crédito Banco Samsung ativo'}
                </p>
              </button>
            </div>

            {fundingSource === 'CREDIT_CARD' && ctx && ctx.creditCards.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-(--sw-text-secondary) mb-1">Cartão Banco Samsung</label>
                  <select
                    value={selectedCardId}
                    onChange={(e) => setSelectedCardId(e.target.value)}
                    className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13px]"
                  >
                    {ctx.creditCards.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nickname} · {c.cardNumberMasked} (Disp.: {formatBRL(c.availableLimit)})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-(--sw-text-secondary) mb-1">Parcelas</label>
                  <select
                    value={installments}
                    onChange={(e) => setInstallments(Number(e.target.value))}
                    className="w-full sw-input rounded-2xl px-3.5 py-2.5 text-[13px]"
                  >
                    {[1, 2, 3, 4, 5, 6, 8, 10, 12].map((n) => (
                      <option key={n} value={n}>{n}x</option>
                    ))}
                  </select>
                </div>
              </div>
            )}
          </div>

          {/* Aceite explícito quando acionar Cheque Especial ou Adiantamento a Depositante */}
          {preview?.requiresSpecialAcceptance && (
            <label className="flex items-start gap-2.5 p-4 rounded-2xl sw-alert-warning text-[12px] cursor-pointer">
              <input
                type="checkbox"
                checked={acceptSpecialCharges}
                onChange={(e) => setAcceptSpecialCharges(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                Estou ciente de que esta transferência utilizará{' '}
                <strong>
                  {preview.fundingMode === 'ADIANTAMENTO_DEPOSITANTE'
                    ? 'Adiantamento a Depositante'
                    : 'Cheque Especial'}
                </strong>{' '}
                com as taxas, juros ({formatPct(preview.monthlyInterestRate)} a.m.), IOF e CET ({formatPct(preview.cetMonthly)} a.m. / {formatPct(preview.cetAnnual)} a.a.) informados no resumo ao lado.
              </span>
            </label>
          )}

          <button
            type="submit"
            disabled={
              previewLoading ||
              !preview ||
              !preview.canProceed ||
              ((tab === 'pix' || tab === 'copypaste') && (!pixRecipient || pixRecipient.sameAccount))
            }
            className="w-full samsung-btn-blue py-3.5 text-[14px] font-semibold cursor-pointer disabled:opacity-40"
          >
            {submitLabel}
          </button>
        </form>

        {/* COLUNA DIREITA: COMPROVANTE ANIMADO (APÓS ENVIAR) OU REVISÃO DETALHADA DO RECEBEDOR E CUSTOS */}
        <div className="xl:col-span-5">
          {receipt ? (
            <div key={receipt.timestamp} className="samsung-card sw-pop-in p-7 space-y-5 border border-(--sw-success)/35">
              <div className="flex flex-col items-center text-center space-y-3">
                <div className="relative flex items-center justify-center w-20 h-20">
                  <span className="absolute inset-0 rounded-full bg-(--sw-success)/25 sw-pulse-ring" />
                  <span className="relative w-16 h-16 rounded-full bg-(--sw-success-bg) flex items-center justify-center">
                    <svg viewBox="0 0 36 36" className="w-10 h-10" aria-hidden="true">
                      <path
                        className="sw-check-draw"
                        d="M9 18.5 L15.5 25 L27.5 11.5"
                        fill="none"
                        stroke="var(--sw-success)"
                        strokeWidth="3.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </span>
                </div>

                <div className="space-y-1">
                  <span className="inline-block text-[10.5px] font-bold uppercase tracking-wider px-3 py-0.5 rounded-full bg-(--sw-success-bg) text-(--sw-success)">
                    {receipt.railLabel} · Concluído
                  </span>
                  <h2 className="text-[20px] font-extrabold text-(--sw-text)">{receipt.message}</h2>
                  <p className="text-[30px] font-extrabold text-(--sw-blue) tabular-nums">
                    {formatBRL(receipt.amount)}
                  </p>
                </div>
              </div>

              <div className="space-y-3 text-[12px]">
                {/* QUEM RECEBEU (FAVORECIDO) */}
                <div className="rounded-2xl bg-(--sw-surface-muted) px-4 py-3 space-y-1.5">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-(--sw-blue)">Quem recebeu</p>
                  <div className="flex justify-between gap-3">
                    <span className="text-(--sw-text-muted)">Nome</span>
                    <strong className="text-(--sw-text) text-right">{receipt.recipient?.name || receipt.recipientLabel}</strong>
                  </div>
                  {receipt.recipient?.bank && (
                    <div className="flex justify-between gap-3">
                      <span className="text-(--sw-text-muted)">Banco</span>
                      <span className="text-(--sw-text) text-right">{receipt.recipient.bank}</span>
                    </div>
                  )}
                  {receipt.recipient?.documentMasked && (
                    <div className="flex justify-between gap-3">
                      <span className="text-(--sw-text-muted)">CPF/CNPJ</span>
                      <span className="font-mono text-(--sw-text)">{receipt.recipient.documentMasked}</span>
                    </div>
                  )}
                  {(receipt.rail === 'PIX' || receipt.rail === 'PIX_COPY_PASTE') && receipt.recipient?.pixKey ? (
                    <div className="flex justify-between gap-3">
                      <span className="text-(--sw-text-muted)">Chave Pix</span>
                      <span className="font-mono text-[11.5px] text-(--sw-text) text-right break-all">{receipt.recipient.pixKey}</span>
                    </div>
                  ) : (
                    receipt.recipient?.branch && receipt.recipient?.accountNumber && (
                      <div className="flex justify-between gap-3">
                        <span className="text-(--sw-text-muted)">Agência e Conta</span>
                        <span className="font-mono text-(--sw-text)">
                          Ag. {receipt.recipient.branch} · Cc. {receipt.recipient.accountNumber}
                        </span>
                      </div>
                    )
                  )}
                </div>

                {/* QUEM ENVIOU (PAGADOR) */}
                {receipt.sender && (
                  <div className="rounded-2xl bg-(--sw-surface-muted) px-4 py-3 space-y-1.5">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-(--sw-text-muted)">Quem enviou</p>
                    <div className="flex justify-between gap-3">
                      <span className="text-(--sw-text-muted)">Nome</span>
                      <strong className="text-(--sw-text) text-right">{receipt.sender.name}</strong>
                    </div>
                    <div className="flex justify-between gap-3">
                      <span className="text-(--sw-text-muted)">Banco</span>
                      <span className="text-(--sw-text) text-right">{receipt.sender.bank}</span>
                    </div>
                    {receipt.sender.documentMasked && (
                      <div className="flex justify-between gap-3">
                        <span className="text-(--sw-text-muted)">CPF</span>
                        <span className="font-mono text-(--sw-text)">{receipt.sender.documentMasked}</span>
                      </div>
                    )}
                    {receipt.sender.branch && receipt.sender.accountNumber && (
                      <div className="flex justify-between gap-3">
                        <span className="text-(--sw-text-muted)">Agência e Conta</span>
                        <span className="font-mono text-(--sw-text)">
                          Ag. {receipt.sender.branch} · Cc. {receipt.sender.accountNumber}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {/* DADOS DA OPERAÇÃO */}
                <dl className="divide-y divide-(--sw-border) rounded-2xl bg-(--sw-surface-muted) px-4 py-1">
                  {receipt.fundingMode === 'CREDIT_CARD' && (
                    <div className="py-2 flex justify-between gap-3 tabular-nums">
                      <dt className="text-(--sw-text-muted)">Lançado na fatura</dt>
                      <dd className="font-bold text-(--sw-text) text-right">
                        {receipt.installments}x de {formatBRL(receipt.installmentAmount)} ({formatBRL(receipt.totalCharged)})
                      </dd>
                    </div>
                  )}
                  {receipt.description && (
                    <div className="py-2 flex justify-between gap-3">
                      <dt className="text-(--sw-text-muted)">Descrição</dt>
                      <dd className="text-(--sw-text) text-right">{receipt.description}</dd>
                    </div>
                  )}
                  <div className="py-2 flex justify-between gap-3">
                    <dt className="text-(--sw-text-muted)">Data e hora</dt>
                    <dd className="font-semibold text-(--sw-text) tabular-nums">{receipt.timestamp}</dd>
                  </div>
                  {receipt.endToEndId && (
                    <div className="py-2 space-y-0.5">
                      <dt className="text-(--sw-text-muted) text-[11px]">ID da transação (E2E)</dt>
                      <dd className="font-mono text-[10.5px] text-(--sw-text) break-all">{receipt.endToEndId}</dd>
                    </div>
                  )}
                </dl>
              </div>

              <div className="flex flex-wrap gap-2.5">
                {receipt.id && (
                  <Link href={`/extract/${receipt.id}`} className="flex-1 samsung-btn-blue py-2.5 px-4 text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5">
                    <FileText size={14} /> Comprovante completo
                  </Link>
                )}
                <button type="button" onClick={handleCopyReceipt} className="samsung-btn-outline py-2.5 px-4 text-[12.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                  {copiedReceipt ? <Check size={14} /> : <Copy size={14} />}
                  {copiedReceipt ? 'Copiado!' : 'Copiar'}
                </button>
                <button type="button" onClick={() => setReceipt(null)} className="w-full samsung-btn-outline py-2 text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer">
                  <RotateCcw size={13} /> Nova transferência
                </button>
              </div>
            </div>
          ) : (
            <div className="samsung-card sw-card-enter sw-stagger-2 p-6 space-y-5">
              <h2 className="text-[16px] font-bold text-(--sw-text)">Resumo da transferência</h2>

              {/* Dados do Destinatário */}
              <div className="rounded-2xl bg-(--sw-surface-muted) p-4 space-y-1.5 text-[12.5px]">
                <p className="text-[10.5px] font-bold uppercase tracking-wider text-(--sw-text-muted)">Destinatário</p>
                {recipientSummaryName ? (
                  <>
                    <p className="text-[15px] font-bold text-(--sw-text)">{recipientSummaryName}</p>
                    <p className="text-(--sw-text-secondary)">{recipientSummaryBank}</p>
                    <p className="text-[11.5px] font-mono text-(--sw-text-muted)">{recipientSummaryAccount}</p>
                  </>
                ) : (
                  <p className="text-(--sw-text-muted)">
                    {tab === 'pix' || tab === 'copypaste'
                      ? 'Consulte a chave ou código Pix ao lado para visualizar o nome, CPF mascarado e banco do recebedor.'
                      : 'Preencha os dados bancários do favorecido ao lado.'}
                  </p>
                )}
              </div>

              {/* Detalhamento de Custos, Juros, IOF, CET e Cobertura */}
              {preview ? (
                <div className="space-y-4">
                  <dl className="divide-y divide-(--sw-border) text-[12.5px] tabular-nums">
                    <div className="py-2 flex justify-between">
                      <dt className="text-(--sw-text-secondary)">Valor a receber pelo destino</dt>
                      <dd className="font-bold text-(--sw-text)">{formatBRL(preview.principalAmount)}</dd>
                    </div>
                    <div className="py-2 flex justify-between">
                      <dt className="text-(--sw-text-secondary)">Forma de pagamento</dt>
                      <dd className="font-semibold text-(--sw-text)">
                        {preview.fundingMode === 'CREDIT_CARD'
                          ? 'Cartão de Crédito'
                          : preview.fundingMode === 'OVERDRAFT'
                          ? 'Conta + Cheque Especial'
                          : preview.fundingMode === 'ADIANTAMENTO_DEPOSITANTE'
                          ? 'Conta + Adiantamento a Depositante'
                          : 'Saldo em Conta Corrente'}
                      </dd>
                    </div>

                    {preview.fundingMode === 'CREDIT_CARD' && (
                      <>
                        <div className="py-2 flex justify-between">
                          <dt className="text-(--sw-text-secondary)">Taxa de juros</dt>
                          <dd className="font-semibold text-(--sw-text)">{formatPct(preview.monthlyInterestRate)} a.m.</dd>
                        </div>
                        <div className="py-2 flex justify-between">
                          <dt className="text-(--sw-text-secondary)">Juros da operação</dt>
                          <dd className="font-semibold text-(--sw-text)">{formatBRL(preview.interestAmount)}</dd>
                        </div>
                        <div className="py-2 flex justify-between">
                          <dt className="text-(--sw-text-secondary)">IOF (0,38% + 0,0082% a.d.)</dt>
                          <dd className="font-semibold text-(--sw-text)">{formatBRL(preview.iofAmount)}</dd>
                        </div>
                        <div className="py-2 flex justify-between">
                          <dt className="text-(--sw-text-secondary)">CET (Custo Efetivo Total)</dt>
                          <dd className="font-bold text-(--sw-blue)">
                            {formatPct(preview.cetMonthly)} a.m. ({formatPct(preview.cetAnnual)} a.a.)
                          </dd>
                        </div>
                        <div className="py-2.5 flex justify-between text-[14px]">
                          <dt className="font-bold text-(--sw-text)">Total na fatura ({preview.installments}x)</dt>
                          <dd className="font-extrabold text-(--sw-blue)">
                            {preview.installments}x de {formatBRL(preview.installmentAmount || preview.totalAmount)}
                            <span className="block text-[11px] font-semibold text-(--sw-text-muted) text-right">
                              Total: {formatBRL(preview.totalAmount)}
                            </span>
                          </dd>
                        </div>
                      </>
                    )}

                    {(preview.fundingMode === 'OVERDRAFT' || preview.fundingMode === 'ADIANTAMENTO_DEPOSITANTE') && (
                      <>
                        <div className="py-2 flex justify-between">
                          <dt className="text-(--sw-text-secondary)">Debitado do saldo em conta</dt>
                          <dd className="font-semibold text-(--sw-text)">{formatBRL(preview.fromBalance || 0)}</dd>
                        </div>
                        {Number(preview.overdraftCovered || 0) > 0 && (
                          <div className="py-2 flex justify-between">
                            <dt className="text-(--sw-text-secondary)">Coberto pelo Cheque Especial</dt>
                            <dd className="font-bold text-(--sw-warning)">{formatBRL(preview.overdraftCovered || 0)}</dd>
                          </div>
                        )}
                        {Number(preview.adCovered || 0) > 0 && (
                          <div className="py-2 flex justify-between">
                            <dt className="text-(--sw-text-secondary)">Adiantamento a Depositante (AD)</dt>
                            <dd className="font-bold text-(--sw-danger)">{formatBRL(preview.adCovered || 0)}</dd>
                          </div>
                        )}
                        {Number(preview.feeAmount || 0) > 0 && (
                          <div className="py-2 flex justify-between">
                            <dt className="text-(--sw-text-secondary)">Tarifa Avaliação Emergencial (AD)</dt>
                            <dd className="font-bold text-(--sw-danger)">{formatBRL(preview.feeAmount)}</dd>
                          </div>
                        )}
                        <div className="py-2 flex justify-between">
                          <dt className="text-(--sw-text-secondary)">Taxa de juros</dt>
                          <dd className="font-semibold text-(--sw-text)">{formatPct(preview.monthlyInterestRate)} a.m.</dd>
                        </div>
                        <div className="py-2 flex justify-between">
                          <dt className="text-(--sw-text-secondary)">IOF (0,38% + 0,0082% a.d.)</dt>
                          <dd className="font-semibold text-(--sw-text)">~ {formatBRL(preview.iofAmount)} (em 30d)</dd>
                        </div>
                        <div className="py-2 flex justify-between">
                          <dt className="text-(--sw-text-secondary)">CET estimado</dt>
                          <dd className="font-bold text-(--sw-danger)">
                            {formatPct(preview.cetMonthly)} a.m. ({formatPct(preview.cetAnnual)} a.a.)
                          </dd>
                        </div>
                      </>
                    )}

                    {preview.fundingMode === 'BALANCE_ONLY' && (
                      <>
                        <div className="py-2 flex justify-between">
                          <dt className="text-(--sw-text-secondary)">Tarifa, juros e IOF</dt>
                          <dd className="font-bold text-(--sw-success)">R$ 0,00 (Isento)</dd>
                        </div>
                        <div className="py-2.5 flex justify-between text-[14px]">
                          <dt className="font-bold text-(--sw-text)">Total debitado</dt>
                          <dd className="font-extrabold text-(--sw-blue)">{formatBRL(preview.totalAmount)}</dd>
                        </div>
                      </>
                    )}
                  </dl>

                  <div
                    className={`p-3.5 rounded-2xl text-[12px] flex items-start gap-2 ${
                      preview.warningLevel === 'DANGER'
                        ? 'sw-alert-danger'
                        : preview.warningLevel === 'WARNING'
                        ? 'sw-alert-warning'
                        : 'bg-(--sw-surface-muted) text-(--sw-text-secondary)'
                    }`}
                  >
                    {preview.warningLevel === 'DANGER' || preview.warningLevel === 'WARNING' ? (
                      <AlertTriangle size={15} className="shrink-0 mt-0.5" />
                    ) : (
                      <Info size={15} className="shrink-0 mt-0.5 text-(--sw-blue)" />
                    )}
                    <span>{preview.explanation}</span>
                  </div>
                </div>
              ) : (
                <p className="text-[12.5px] text-(--sw-text-muted)">
                  Informe o valor para visualizar o detalhamento de taxas, juros, IOF e CET antes de transferir.
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      <AuthStepUpModal
        open={authOpen}
        title="Confirmar transferência"
        busy={authBusy}
        error={authErr}
        onClose={() => {
          setAuthOpen(false);
          setAuthErr('');
        }}
        onConfirm={handleConfirmTransfer}
      />
    </div>
  );
}
