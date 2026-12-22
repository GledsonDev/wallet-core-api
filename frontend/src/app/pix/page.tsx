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
  FileText,
  KeyRound,
  QrCode,
  ScanLine,
  Search,
  Send,
  Trash2,
  Webhook,
} from 'lucide-react';
import { api } from '@/lib/api';

interface PixKeyDTO {
  id: string;
  accountId: string;
  keyValue: string;
  keyType: 'CPF' | 'EMAIL' | 'PHONE' | 'RANDOM';
}

interface DictEntry {
  key: string;
  keyType: string;
  account: {
    participant: string;
    branch: string;
    accountNumber: string;
    accountType: string;
    openingDate: string;
  };
  owner: {
    type: string;
    taxIdNumber: string;
    name: string;
  };
  creationDate: string;
  keyOwnershipDate: string;
  endToEndId: string;
}

interface BrCodeRes {
  type: string;
  txid: string;
  location?: string | null;
  brCode: string;
  crc16: string;
  status: string;
  expiresAt?: string | null;
  amount?: number | null;
}

interface ParseRes {
  valid: boolean;
  crcValid: boolean;
  expectedCrc?: string;
  receivedCrc?: string;
  type: string;
  gui?: string;
  pixKey?: string;
  dynamicUrl?: string;
  description?: string;
  amount?: string;
  merchantName?: string;
  merchantCity?: string;
  txid?: string;
  errors: string[];
  fields: { tag: string; length: number; value: string; label: string }[];
}

type TabKey = 'send' | 'receive' | 'parse' | 'keys';

function formatBRL(v: number) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v);
}

export default function PixPage() {
  const router = useRouter();
  const [tab, setTab] = useState<TabKey>('send');
  const [keys, setKeys] = useState<PixKeyDTO[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [destKey, setDestKey] = useState('');
  const [amount, setAmount] = useState('');
  const [infoPagador, setInfoPagador] = useState('');
  const [txidRef, setTxidRef] = useState('');
  const [dictResult, setDictResult] = useState<DictEntry | null>(null);
  const [dictError, setDictError] = useState('');
  const [dictLoading, setDictLoading] = useState(false);
  const [sendBusy, setSendBusy] = useState(false);
  const [sendError, setSendError] = useState('');
  const [sendReceipt, setSendReceipt] = useState<any>(null);

  const [qrMode, setQrMode] = useState<'STATIC' | 'DYNAMIC'>('DYNAMIC');
  const [qrKey, setQrKey] = useState('');
  const [qrAmount, setQrAmount] = useState('149.90');
  const [qrDesc, setQrDesc] = useState('Banco Samsung Teste');
  const [qrTxid, setQrTxid] = useState('PEDIDO98412');
  const [qrResult, setQrResult] = useState<BrCodeRes | null>(null);
  const [qrError, setQrError] = useState('');
  const [qrBusy, setQrBusy] = useState(false);

  const [parseInput, setParseInput] = useState('');
  const [parseResult, setParseResult] = useState<ParseRes | null>(null);
  const [parseBusy, setParseBusy] = useState(false);

  const [newKeyType, setNewKeyType] = useState<'CPF' | 'EMAIL' | 'PHONE' | 'RANDOM'>('RANDOM');
  const [newKeyValue, setNewKeyValue] = useState('');
  const [keyMsg, setKeyMsg] = useState('');
  const [keyErr, setKeyErr] = useState('');
  const [keyBusy, setKeyBusy] = useState(false);

  const [whAmount, setWhAmount] = useState('149.90');
  const [whKey, setWhKey] = useState('');
  const [whPayerName, setWhPayerName] = useState('Joao Silva Santos');
  const [whInfo, setWhInfo] = useState('Pagamento Galaxy Store - Pedido #98412');
  const [whTxid, setWhTxid] = useState('');
  const [whBusy, setWhBusy] = useState(false);
  const [whErr, setWhErr] = useState('');
  const [whResult, setWhResult] = useState<any>(null);

  async function loadKeys() {
    try {
      const res = await api.get<PixKeyDTO[]>('/pix/keys');
      const list = Array.isArray(res.data) ? res.data : [];
      setKeys(list);
      if (list.length > 0) {
        if (!qrKey) setQrKey(list[0].keyValue);
        if (!whKey) setWhKey(list[0].keyValue);
      }
    } catch (err: any) {
      if (err.response?.status === 401) router.replace('/login');
    }
  }

  useEffect(() => {
    const token = localStorage.getItem('wallet_token');
    if (!token) {
      router.replace('/login');
      return;
    }
    loadKeys();
  }, [router]);

  function copyText(text: string, id: string) {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1600);
  }

  async function handleDictLookup() {
    if (!destKey.trim()) return;
    setDictLoading(true);
    setDictError('');
    setDictResult(null);
    try {
      const res = await api.get<DictEntry>(`/dict/entries/${encodeURIComponent(destKey.trim())}`);
      setDictResult(res.data);
    } catch (err: any) {
      setDictError(
        err.response?.data?.title ||
          err.response?.data?.message ||
          'Chave não localizada no DICT.'
      );
    } finally {
      setDictLoading(false);
    }
  }

  async function handleSendPix(e: React.FormEvent) {
    e.preventDefault();
    setSendError('');
    setSendReceipt(null);
    const val = Number(amount.replace(',', '.'));
    if (!Number.isFinite(val) || val <= 0) {
      setSendError('Informe um valor válido maior que zero.');
      return;
    }
    setSendBusy(true);
    try {
      const res = await api.post('/pix', {
        destinationKey: destKey.trim(),
        amount: val,
        idempotencyKey: crypto.randomUUID(),
        infoPagador: infoPagador.trim() || undefined,
        txid: txidRef.trim() || undefined,
      });
      setSendReceipt(res.data);
      setAmount('');
      setInfoPagador('');
      setTxidRef('');
    } catch (err: any) {
      setSendError(
        err.response?.data?.message ||
          (typeof err.response?.data === 'string' ? err.response.data : null) ||
          'Erro ao processar transferência Pix.'
      );
    } finally {
      setSendBusy(false);
    }
  }

  async function handleGenerateBrCode(e: React.FormEvent) {
    e.preventDefault();
    setQrError('');
    setQrResult(null);
    setQrBusy(true);
    try {
      const val = qrAmount ? Number(qrAmount.replace(',', '.')) : undefined;
      if (qrMode === 'STATIC') {
        const res = await api.post<BrCodeRes>('/pix/brcode/static', {
          key: qrKey.trim(),
          amount: val && val > 0 ? val : null,
          description: qrDesc.trim() || null,
          txid: qrTxid.trim() || null,
        });
        setQrResult(res.data);
      } else {
        const res = await api.post<BrCodeRes>('/pix/brcode/dynamic', {
          amount: val && val > 0 ? val : null,
          infoPagador: qrDesc.trim() || null,
          expirationSeconds: 3600,
        });
        setQrResult(res.data);
        setWhTxid(res.data.txid);
      }
    } catch (err: any) {
      setQrError(err.response?.data?.message || 'Erro ao gerar BR Code.');
    } finally {
      setQrBusy(false);
    }
  }

  async function handleParseBrCode(e: React.FormEvent) {
    e.preventDefault();
    setParseBusy(true);
    setParseResult(null);
    try {
      const res = await api.post<ParseRes>('/pix/brcode/parse', {
        brCode: parseInput.trim(),
      });
      setParseResult(res.data);
    } finally {
      setParseBusy(false);
    }
  }

  async function handleRegisterKey(e: React.FormEvent) {
    e.preventDefault();
    setKeyMsg('');
    setKeyErr('');
    setKeyBusy(true);
    try {
      await api.post('/pix/keys', {
        keyType: newKeyType,
        keyValue: newKeyType === 'RANDOM' || newKeyType === 'CPF' ? '' : newKeyValue.trim(),
      });
      setNewKeyValue('');
      setKeyMsg('Chave registrada no DICT local.');
      await loadKeys();
    } catch (err: any) {
      setKeyErr(
        err.response?.data?.message ||
          (typeof err.response?.data === 'string' ? err.response.data : null) ||
          'Erro ao cadastrar chave Pix.'
      );
    } finally {
      setKeyBusy(false);
    }
  }

  async function handleDeleteKey(keyId: string) {
    setKeyMsg('');
    setKeyErr('');
    try {
      await api.delete(`/pix/keys/${keyId}`);
      setKeyMsg('Chave Pix descadastrada com sucesso.');
      await loadKeys();
    } catch (err: any) {
      setKeyErr(err.response?.data?.message || 'Erro ao descadastrar chave Pix.');
    }
  }

  async function handleSimulateWebhook(e: React.FormEvent) {
    e.preventDefault();
    setWhErr('');
    setWhResult(null);
    setWhBusy(true);
    try {
      const res = await api.post('/pix/webhook/simulate', {
        key: whKey || undefined,
        amount: Number(whAmount.replace(',', '.')),
        txid: whTxid.trim() || undefined,
        infoPagador: whInfo.trim() || undefined,
        payerName: whPayerName.trim() || undefined,
      });
      setWhResult(res.data);
    } catch (err: any) {
      setWhErr(err.response?.data?.message || 'Erro ao simular webhook.');
    } finally {
      setWhBusy(false);
    }
  }

  const tabs: { id: TabKey; label: string; icon: any }[] = [
    { id: 'send', label: 'Enviar Pix', icon: Send },
    { id: 'receive', label: 'Receber / QR', icon: QrCode },
    { id: 'parse', label: 'Validar BR Code', icon: ScanLine },
    { id: 'keys', label: 'Chaves & Webhook', icon: KeyRound },
  ];

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-8 py-8 space-y-6">
      <header className="space-y-2">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--sw-text-secondary)] hover:text-[var(--sw-text)] transition-colors"
        >
          <ArrowLeft size={15} />
          Voltar ao início
        </Link>
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2">
          <div>
            <h1 className="text-[28px] font-bold tracking-tight text-[var(--sw-text)]">
              Pix · Padrão BACEN
            </h1>
            <p className="text-[13px] text-[var(--sw-text-secondary)]">
              Consulta DICT, EndToEndId de 32 chars, BR Code EMV (CRC16-CCITT) e Webhook HMAC-SHA256.
            </p>
          </div>
          <span className="text-[11px] font-semibold text-[var(--sw-blue)] bg-[var(--sw-blue-soft)] px-3 py-1 rounded-full self-start tabular-nums">
            999 - Banco Samsung Brasil S.A. · Ag. 0001
          </span>
        </div>
      </header>

      <div className="flex flex-wrap gap-2">
        {tabs.map(({ id, label, icon: Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-[13px] font-semibold cursor-pointer ${
                active ? 'samsung-btn-tab-active' : 'samsung-btn-tab'
              }`}
            >
              <Icon size={15} />
              {label}
            </button>
          );
        })}
      </div>

      {tab === 'send' && (
        <section className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          <div className="samsung-card lg:col-span-3 p-7 space-y-5">
            <div>
              <h2 className="text-[18px] font-bold text-[var(--sw-text)]">Transferir via Pix</h2>
              <p className="text-[12px] text-[var(--sw-text-muted)]">
                Consulte o vínculo no DICT antes de confirmar a liquidação.
              </p>
            </div>

            {sendError && (
              <div className="p-3.5 rounded-2xl sw-alert-danger text-[13px] flex items-center gap-2">
                <AlertCircle size={16} className="shrink-0" />
                {sendError}
              </div>
            )}

            {sendReceipt && (
              <div className="p-4 rounded-2xl sw-alert-success text-[13px] space-y-2">
                <div className="flex items-center gap-2 font-bold">
                  <CheckCircle2 size={16} />
                  Pix enviado com sucesso ({formatBRL(Number(sendReceipt.amount ?? 0))})
                </div>
                {sendReceipt.endToEndId && (
                  <p className="font-mono text-[11px] break-all">
                    EndToEndId: {sendReceipt.endToEndId}
                  </p>
                )}
                {sendReceipt.counterpartyName && (
                  <p className="text-[12px]">
                    Recebedor: {sendReceipt.counterpartyName} ({sendReceipt.counterpartyDocumentMasked})
                  </p>
                )}
                {sendReceipt.id && (
                  <Link
                    href={`/extract/${sendReceipt.id}`}
                    className="inline-flex items-center gap-1.5 text-[12px] font-semibold underline"
                  >
                    <FileText size={14} />
                    Abrir comprovante oficial
                  </Link>
                )}
              </div>
            )}

            <form onSubmit={handleSendPix} className="space-y-4">
              <div>
                <label className="block text-[12px] font-semibold text-[var(--sw-text-secondary)] mb-1.5 ml-1">
                  Chave Pix (CPF, e-mail, +55 telefone ou EVP)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    required
                    value={destKey}
                    onChange={(e) => setDestKey(e.target.value)}
                    placeholder="f47ac10b-58cc-4372-a567-0e02b2c3d479"
                    className="flex-1 sw-input rounded-2xl px-4 py-3 text-[13px]"
                  />
                  <button
                    type="button"
                    onClick={handleDictLookup}
                    disabled={dictLoading || !destKey.trim()}
                    className="inline-flex items-center gap-1.5 px-4 samsung-btn-outline text-[12px] font-semibold disabled:opacity-40 cursor-pointer shrink-0"
                  >
                    <Search size={14} />
                    {dictLoading ? 'Buscando...' : 'DICT'}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[12px] font-semibold text-[var(--sw-text-secondary)] mb-1.5 ml-1">
                    Valor (R$)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="50.00"
                    className="w-full sw-input rounded-2xl px-4 py-3 text-[14px] font-semibold tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-semibold text-[var(--sw-text-secondary)] mb-1.5 ml-1">
                    txid (opcional)
                  </label>
                  <input
                    type="text"
                    maxLength={35}
                    value={txidRef}
                    onChange={(e) => setTxidRef(e.target.value)}
                    placeholder="Referência da cobrança"
                    className="w-full sw-input rounded-2xl px-4 py-3 text-[13px] font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[12px] font-semibold text-[var(--sw-text-secondary)] mb-1.5 ml-1">
                  Mensagem / infoPagador (opcional)
                </label>
                <input
                  type="text"
                  maxLength={140}
                  value={infoPagador}
                  onChange={(e) => setInfoPagador(e.target.value)}
                  placeholder="Ex.: Pagamento pedido #98412"
                  className="w-full sw-input rounded-2xl px-4 py-3 text-[13px]"
                />
              </div>

              <button
                type="submit"
                disabled={sendBusy}
                className="w-full samsung-btn-blue py-3.5 text-[14px] font-semibold flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                <Send size={16} />
                {sendBusy ? 'Liquidando...' : 'Enviar Pix agora'}
              </button>
            </form>
          </div>

          <div className="samsung-card lg:col-span-2 p-6 space-y-4">
            <h3 className="text-[14px] font-bold text-[var(--sw-text)]">
              Retorno DICT (GetEntryResponse)
            </h3>
            {dictError && (
              <div className="p-3 rounded-2xl sw-alert-danger text-[12px]">
                {dictError}
              </div>
            )}
            {dictResult ? (
              <div className="space-y-3 text-[12px]">
                <div className="p-3.5 rounded-2xl bg-[var(--sw-surface-muted)] border border-[var(--sw-border)] space-y-1">
                  <p className="font-bold text-[var(--sw-text)]">{dictResult.owner.name}</p>
                  <p className="text-[var(--sw-text-secondary)] tabular-nums">
                    CPF (LGPD): {dictResult.owner.taxIdNumber}
                  </p>
                  <p className="text-[var(--sw-text-secondary)] tabular-nums">
                    ISPB {dictResult.account.participant} · Ag. {dictResult.account.branch} · Conta {dictResult.account.accountNumber} ({dictResult.account.accountType})
                  </p>
                  <p className="text-[var(--sw-blue)] font-semibold">
                    Tipo: {dictResult.keyType}
                  </p>
                </div>
                <pre className="bg-[var(--sw-surface-muted)] border border-[var(--sw-border)] rounded-2xl p-3 text-[10px] font-mono overflow-x-auto text-[var(--sw-text)] leading-relaxed">
                  {JSON.stringify(dictResult, null, 2)}
                </pre>
              </div>
            ) : (
              <p className="text-[12px] text-[var(--sw-text-muted)] leading-relaxed">
                Clique em <strong className="text-[var(--sw-text)]">DICT</strong> ao lado do campo de chave para inspecionar o payload oficial de diretório antes de confirmar a transferência.
              </p>
            )}
          </div>
        </section>
      )}

      {tab === 'receive' && (
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="samsung-card p-7 space-y-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[18px] font-bold text-[var(--sw-text)]">Gerar QR Code Pix</h2>
              <div className="flex bg-[var(--sw-surface-muted)] p-1 rounded-full">
                {(['DYNAMIC', 'STATIC'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setQrMode(m)}
                    className={`px-3 py-1 rounded-full text-[11px] font-semibold cursor-pointer transition-colors ${
                      qrMode === m
                        ? 'bg-[var(--sw-btn-bg)] text-[var(--sw-btn-text)]'
                        : 'text-[var(--sw-text-secondary)] hover:text-[var(--sw-text)]'
                    }`}
                  >
                    {m === 'DYNAMIC' ? 'Dinâmico' : 'Estático'}
                  </button>
                ))}
              </div>
            </div>

            {qrError && (
              <div className="p-3 rounded-2xl sw-alert-danger text-[12px]">
                {qrError}
              </div>
            )}

            <form onSubmit={handleGenerateBrCode} className="space-y-4">
              {qrMode === 'STATIC' && (
                <div>
                  <label className="block text-[12px] font-semibold text-[var(--sw-text-secondary)] mb-1.5 ml-1">
                    Chave Pix recebedora
                  </label>
                  <input
                    type="text"
                    required
                    value={qrKey}
                    onChange={(e) => setQrKey(e.target.value)}
                    placeholder="Selecione ou informe uma chave"
                    className="w-full sw-input rounded-2xl px-4 py-3 text-[13px]"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[12px] font-semibold text-[var(--sw-text-secondary)] mb-1.5 ml-1">
                    Valor (R$)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={qrAmount}
                    onChange={(e) => setQrAmount(e.target.value)}
                    className="w-full sw-input rounded-2xl px-4 py-3 text-[14px] tabular-nums"
                  />
                </div>
                {qrMode === 'STATIC' && (
                  <div>
                    <label className="block text-[12px] font-semibold text-[var(--sw-text-secondary)] mb-1.5 ml-1">
                      txid (até 25 chars)
                    </label>
                    <input
                      type="text"
                      maxLength={25}
                      value={qrTxid}
                      onChange={(e) => setQrTxid(e.target.value)}
                      className="w-full sw-input rounded-2xl px-4 py-3 text-[13px] font-mono"
                    />
                  </div>
                )}
              </div>

              <div>
                <label className="block text-[12px] font-semibold text-[var(--sw-text-secondary)] mb-1.5 ml-1">
                  Descrição / infoPagador
                </label>
                <input
                  type="text"
                  maxLength={60}
                  value={qrDesc}
                  onChange={(e) => setQrDesc(e.target.value)}
                  className="w-full sw-input rounded-2xl px-4 py-3 text-[13px]"
                />
              </div>

              <button
                type="submit"
                disabled={qrBusy}
                className="w-full samsung-btn-primary py-3.5 text-[14px] font-semibold cursor-pointer disabled:opacity-50"
              >
                {qrBusy ? 'Gerando...' : `Gerar BR Code ${qrMode === 'DYNAMIC' ? 'Dinâmico' : 'Estático'}`}
              </button>
            </form>
          </div>

          <div className="samsung-card p-7 flex flex-col items-center justify-center gap-4 text-center">
            {qrResult ? (
              <>
                <div className="p-4 rounded-3xl bg-white border border-[#E5E5E7] shadow-sm">
                  <QRCodeSVG value={qrResult.brCode} size={200} level="M" marginSize={2} />
                </div>
                <div className="flex flex-wrap justify-center gap-2 text-[11px] font-semibold">
                  <span className="px-2.5 py-1 rounded-full bg-[var(--sw-success-bg)] text-[var(--sw-success)]">
                    CRC16: {qrResult.crc16}
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-[var(--sw-surface-muted)] text-[var(--sw-text)]">
                    {qrResult.type === 'DYNAMIC' ? 'EMV 010212' : 'Estático'}
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-[var(--sw-blue-soft)] text-[var(--sw-blue)]">
                    {qrResult.status}
                  </span>
                </div>
                <p className="text-[11px] font-mono text-[var(--sw-text-secondary)] break-all bg-[var(--sw-surface-muted)] border border-[var(--sw-border)] rounded-2xl p-3 w-full text-left">
                  {qrResult.brCode}
                </p>
                <div className="flex gap-2 w-full">
                  <button
                    type="button"
                    onClick={() => copyText(qrResult.brCode, 'brcode')}
                    className="flex-1 samsung-btn-blue py-2.5 text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {copiedId === 'brcode' ? <Check size={15} /> : <Copy size={15} />}
                    {copiedId === 'brcode' ? 'Copiado' : 'Pix Copia e Cola'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setParseInput(qrResult.brCode);
                      setTab('parse');
                    }}
                    className="px-4 samsung-btn-outline text-[13px] font-semibold cursor-pointer"
                  >
                    Validar
                  </button>
                </div>
              </>
            ) : (
              <div className="text-[var(--sw-text-muted)] space-y-2 py-10">
                <QrCode size={42} className="mx-auto opacity-60" strokeWidth={1.5} />
                <p className="text-[13px]">
                  Preencha os dados e gere um BR Code EMV real com checksum CRC16-CCITT.
                </p>
              </div>
            )}
          </div>
        </section>
      )}

      {tab === 'parse' && (
        <section className="samsung-card p-7 space-y-5">
          <div>
            <h2 className="text-[18px] font-bold text-[var(--sw-text)]">Validador &amp; Parser BR Code (TLV)</h2>
            <p className="text-[12px] text-[var(--sw-text-muted)]">
              Cole um Pix Copia e Cola estático ou dinâmico para auditar todas as tags EMV e o CRC16-CCITT.
            </p>
          </div>
          <form onSubmit={handleParseBrCode} className="space-y-3">
            <textarea
              rows={3}
              required
              value={parseInput}
              onChange={(e) => setParseInput(e.target.value)}
              placeholder="00020101021226..."
              className="w-full sw-input rounded-2xl p-4 text-[12px] font-mono"
            />
            <button
              type="submit"
              disabled={parseBusy}
              className="samsung-btn-primary px-6 py-2.5 text-[13px] font-semibold cursor-pointer"
            >
              {parseBusy ? 'Validando...' : 'Decodificar BR Code'}
            </button>
          </form>

          {parseResult && (
            <div className="space-y-4 pt-2">
              <div className="flex flex-wrap gap-2 text-[12px] font-semibold">
                <span
                  className={`px-3 py-1 rounded-full ${
                    parseResult.valid
                      ? 'bg-[var(--sw-success-bg)] text-[var(--sw-success)]'
                      : 'bg-[var(--sw-danger-bg)] text-[var(--sw-danger)]'
                  }`}
                >
                  {parseResult.valid ? 'Estrutura válida' : 'Inconsistências detectadas'}
                </span>
                <span
                  className={`px-3 py-1 rounded-full tabular-nums ${
                    parseResult.crcValid
                      ? 'bg-[var(--sw-success-bg)] text-[var(--sw-success)]'
                      : 'bg-[var(--sw-danger-bg)] text-[var(--sw-danger)]'
                  }`}
                >
                  CRC16: {parseResult.receivedCrc || '—'} (esperado {parseResult.expectedCrc || '—'})
                </span>
                <span className="px-3 py-1 rounded-full bg-[var(--sw-surface-muted)] text-[var(--sw-text)]">
                  Tipo: {parseResult.type}
                </span>
              </div>

              {parseResult.errors.length > 0 && (
                <ul className="p-3.5 rounded-2xl sw-alert-danger text-[12px] list-disc pl-6 space-y-1">
                  {parseResult.errors.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              )}

              {parseResult.pixKey && (
                <button
                  type="button"
                  onClick={() => {
                    setDestKey(parseResult.pixKey || '');
                    if (parseResult.amount) setAmount(parseResult.amount);
                    if (parseResult.txid && parseResult.txid !== '***') setTxidRef(parseResult.txid);
                    setTab('send');
                  }}
                  className="samsung-btn-blue px-5 py-2 text-[12px] font-semibold cursor-pointer"
                >
                  Usar chave e valor no envio Pix
                </button>
              )}

              <div className="overflow-x-auto border border-[var(--sw-border)] rounded-2xl">
                <table className="w-full text-left text-[12px]">
                  <thead className="bg-[var(--sw-surface-muted)] text-[var(--sw-text-secondary)]">
                    <tr>
                      <th className="py-2.5 px-4">Tag</th>
                      <th className="py-2.5 px-4">Descrição</th>
                      <th className="py-2.5 px-4">Tam.</th>
                      <th className="py-2.5 px-4">Valor</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--sw-border)] font-mono">
                    {parseResult.fields.map((f, idx) => (
                      <tr key={idx}>
                        <td className="py-2.5 px-4 font-bold text-[var(--sw-blue)]">{f.tag}</td>
                        <td className="py-2.5 px-4 font-sans text-[var(--sw-text-secondary)]">{f.label}</td>
                        <td className="py-2.5 px-4 tabular-nums text-[var(--sw-text-muted)]">{f.length}</td>
                        <td className="py-2.5 px-4 break-all text-[var(--sw-text)]">{f.value}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      )}

      {tab === 'keys' && (
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="space-y-6">
            <div className="samsung-card p-6 space-y-4">
              <h2 className="text-[17px] font-bold text-[var(--sw-text)]">Cadastrar chave Pix</h2>
              {keyMsg && (
                <div className="p-3 rounded-2xl sw-alert-success text-[12px]">
                  {keyMsg}
                </div>
              )}
              {keyErr && (
                <div className="p-3 rounded-2xl sw-alert-danger text-[12px]">
                  {keyErr}
                </div>
              )}
              <form onSubmit={handleRegisterKey} className="space-y-3">
                <select
                  value={newKeyType}
                  onChange={(e) => setNewKeyType(e.target.value as any)}
                  className="w-full sw-input rounded-2xl px-4 py-3 text-[13px]"
                >
                  <option value="RANDOM">EVP (Chave Aleatória)</option>
                  <option value="CPF">CPF do Titular</option>
                  <option value="EMAIL">E-mail</option>
                  <option value="PHONE">Telefone (+55...)</option>
                </select>
                {(newKeyType === 'EMAIL' || newKeyType === 'PHONE') && (
                  <input
                    type="text"
                    required
                    value={newKeyValue}
                    onChange={(e) => setNewKeyValue(e.target.value)}
                    placeholder={newKeyType === 'EMAIL' ? 'nome@exemplo.com' : '+5581999990000'}
                    className="w-full sw-input rounded-2xl px-4 py-3 text-[13px]"
                  />
                )}
                <button
                  type="submit"
                  disabled={keyBusy}
                  className="w-full samsung-btn-primary py-3 text-[13px] font-semibold cursor-pointer"
                >
                  {keyBusy ? 'Registrando...' : 'Registrar chave'}
                </button>
              </form>
            </div>

            <div className="samsung-card p-6 space-y-3">
              <h3 className="text-[15px] font-bold text-[var(--sw-text)]">Minhas chaves ({keys.length})</h3>
              {keys.length === 0 ? (
                <p className="text-[12px] text-[var(--sw-text-muted)]">Nenhuma chave cadastrada.</p>
              ) : (
                <ul className="space-y-2">
                  {keys.map((k) => (
                    <li
                      key={k.id}
                      className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-[var(--sw-surface-muted)] border border-[var(--sw-border)]"
                    >
                      <div className="min-w-0">
                        <span className="text-[10px] font-bold tracking-wider uppercase text-[var(--sw-blue)]">
                          {k.keyType === 'RANDOM' ? 'EVP · Aleatória' : k.keyType}
                        </span>
                        <p className="text-[12px] font-mono text-[var(--sw-text)] break-all">
                          {k.keyValue}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => copyText(k.keyValue, k.id)}
                          className="px-3 py-1.5 samsung-btn-outline text-[11px] font-semibold cursor-pointer"
                        >
                          {copiedId === k.id ? 'Copiada' : 'Copiar'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteKey(k.id)}
                          title="Descadastrar chave Pix"
                          className="p-2 rounded-full border border-[var(--sw-border)] text-[var(--sw-danger)] hover:bg-[var(--sw-danger-bg)] transition-colors cursor-pointer"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>


          <div className="samsung-card p-6 space-y-4">
            <div className="flex items-start gap-2.5">
              <Webhook size={19} className="text-[var(--sw-blue)] shrink-0 mt-0.5" />
              <div>
                <h2 className="text-[17px] font-bold text-[var(--sw-text)]">
                  Simular Webhook Pix (BACEN)
                </h2>
                <p className="text-[11px] text-[var(--sw-text-muted)] leading-relaxed">
                  Usa <code className="text-[var(--sw-text)]">POST /api/v1/pix/webhook/simulate</code> com o mesmo motor do receptor externo (<code className="text-[var(--sw-text)]">POST /api/v1/pix/webhook</code> protegido por HMAC-SHA256).
                </p>
              </div>
            </div>

            {whErr && (
              <div className="p-3 rounded-2xl sw-alert-danger text-[12px]">
                {whErr}
              </div>
            )}

            <form onSubmit={handleSimulateWebhook} className="space-y-3">
              <select
                value={whKey}
                onChange={(e) => setWhKey(e.target.value)}
                className="w-full sw-input rounded-2xl px-4 py-3 text-[12px] font-mono"
              >
                {keys.map((k) => (
                  <option key={k.id} value={k.keyValue}>
                    [{k.keyType === 'RANDOM' ? 'EVP' : k.keyType}] {k.keyValue}
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={whAmount}
                  onChange={(e) => setWhAmount(e.target.value)}
                  placeholder="149.90"
                  className="sw-input rounded-2xl px-4 py-3 text-[13px] tabular-nums"
                />
                <input
                  type="text"
                  value={whTxid}
                  onChange={(e) => setWhTxid(e.target.value)}
                  placeholder="txid (opcional)"
                  className="sw-input rounded-2xl px-4 py-3 text-[12px] font-mono"
                />
              </div>
              <input
                type="text"
                value={whPayerName}
                onChange={(e) => setWhPayerName(e.target.value)}
                placeholder="Nome do pagador fictício"
                className="w-full sw-input rounded-2xl px-4 py-3 text-[13px]"
              />
              <input
                type="text"
                value={whInfo}
                onChange={(e) => setWhInfo(e.target.value)}
                placeholder="infoPagador"
                className="w-full sw-input rounded-2xl px-4 py-3 text-[13px]"
              />
              <button
                type="submit"
                disabled={whBusy || keys.length === 0}
                className="w-full samsung-btn-blue py-3 text-[13px] font-semibold cursor-pointer disabled:opacity-40"
              >
                {whBusy ? 'Disparando...' : 'Simular recebimento Pix'}
              </button>
            </form>

            {whResult && (
              <div className="space-y-2 pt-2">
                <p className="text-[11px] font-mono text-[var(--sw-success)] break-all">
                  X-Pix-Signature: {whResult.signatureHeader}
                </p>
                <pre className="bg-[var(--sw-surface-muted)] border border-[var(--sw-border)] rounded-2xl p-3 text-[10px] font-mono overflow-x-auto max-h-64 text-[var(--sw-text)]">
                  {JSON.stringify(whResult, null, 2)}
                </pre>
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}