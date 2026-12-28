'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Flag,
  Printer,
  ShieldCheck,
  X,
} from 'lucide-react';
import { api } from '@/lib/api';
import { SamsungLogo } from '@/components/SamsungLogo';
import { SamsungLoader } from '@/components/SamsungLoader';
import { AuthStepUpModal } from '@/components/AuthStepUpModal';

interface ReceiptParty {
  name?: string | null;
  bank?: string | null;
  documentMasked?: string | null;
  pixKey?: string | null;
  pixKeyType?: string | null;
  branch?: string | null;
  accountNumber?: string | null;
}

interface TransactionReceiptResponse {
  id: string;
  type: 'CREDIT' | 'DEBIT' | string;
  status: string;
  amount: number;
  createdAt?: string;
  railLabel: string;
  isPixKeyTransfer: boolean;
  isAccountTransfer: boolean;
  endToEndId?: string | null;
  txid?: string | null;
  description?: string | null;
  sender?: ReceiptParty;
  recipient?: ReceiptParty;
  hasDispute: boolean;
  canDisputePix: boolean;
}

function formatBRL(v: number) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v);
}

function formatDateTime(raw?: string) {
  if (!raw) return '—';
  const d = new Date(raw);
  return Number.isNaN(d.getTime())
    ? raw
    : new Intl.DateTimeFormat('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }).format(d);
}

function sanitizeFilenamePart(raw?: string | null) {
  if (!raw) return '';
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 32);
}

function buildReceiptPdfTitle(r: TransactionReceiptResponse) {
  const tipo = sanitizeFilenamePart(r.railLabel) || 'Comprovante';
  const contraparte = sanitizeFilenamePart(
    (r.type || '').toUpperCase() === 'CREDIT' ? r.sender?.name : r.recipient?.name
  );
  const valor = Number(r.amount || 0).toFixed(2).replace('.', ',');
  const d = r.createdAt ? new Date(r.createdAt) : new Date();
  const dataStr = Number.isNaN(d.getTime())
    ? ''
    : `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()}`;
  return ['Comprovante', tipo, contraparte, `R$${valor}`, dataStr].filter(Boolean).join('_');
}

export default function ExtractReceiptPage() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const txId = typeof params?.id === 'string' ? params.id : '';

  const [receipt, setReceipt] = useState<TransactionReceiptResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [copied, setCopied] = useState(false);

  // Contestação Pix MED
  const [disputeOpen, setDisputeOpen] = useState(false);
  const [disputeReason, setDisputeReason] = useState('');
  const [disputeErr, setDisputeErr] = useState('');
  const [authOpen, setAuthOpen] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authErr, setAuthErr] = useState('');

  async function loadReceipt() {
    if (!txId) return;
    setLoading(true);
    setError('');
    try {
      const res = await api.get<TransactionReceiptResponse>(`/statement/receipt/${txId}`);
      setReceipt(res.data);
    } catch (err: any) {
      if (err.response?.status === 401) router.replace('/login');
      else setError(err.response?.data?.message || 'Não foi possível carregar o comprovante desta transação.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!localStorage.getItem('wallet_token')) {
      router.replace('/login');
      return;
    }
    loadReceipt();
  }, [router, txId]);

  useEffect(() => {
    if (!receipt) return;
    const prevTitle = document.title;
    document.title = buildReceiptPdfTitle(receipt);
    return () => {
      document.title = prevTitle || 'Samsung Wallet';
    };
  }, [receipt]);

  function handlePrintPdf() {
    if (!receipt) return;
    const pdfTitle = buildReceiptPdfTitle(receipt);
    document.title = pdfTitle;
    window.print();
  }

  function handleCopy() {
    if (!receipt) return;
    const rec = receipt.recipient;
    const snd = receipt.sender;
    const text = [
      `COMPROVANTE · ${receipt.railLabel.toUpperCase()}`,
      `999 - Banco Samsung Brasil S.A.`,
      `Valor: ${formatBRL(Number(receipt.amount || 0))}`,
      `Data/Hora: ${formatDateTime(receipt.createdAt)}`,
      receipt.endToEndId ? `ID E2E: ${receipt.endToEndId}` : '',
      '',
      'QUEM RECEBEU (FAVORECIDO):',
      rec?.name ? `Nome: ${rec.name}` : '',
      rec?.bank ? `Banco: ${rec.bank}` : '',
      rec?.documentMasked ? `CPF/CNPJ: ${rec.documentMasked}` : '',
      receipt.isPixKeyTransfer && rec?.pixKey
        ? `Chave Pix: ${rec.pixKey}`
        : rec?.branch && rec?.accountNumber
        ? `Agência: ${rec.branch} | Conta: ${rec.accountNumber}`
        : '',
      '',
      'QUEM ENVIOU (PAGADOR):',
      snd?.name ? `Nome: ${snd.name}` : '',
      snd?.bank ? `Banco: ${snd.bank}` : '',
      snd?.documentMasked ? `CPF: ${snd.documentMasked}` : '',
      snd?.branch && snd?.accountNumber ? `Agência: ${snd.branch} | Conta: ${snd.accountNumber}` : '',
      '',
      receipt.description ? `Descrição: ${receipt.description}` : '',
      `Autenticação: ${receipt.id}`,
    ]
      .filter((line) => line !== undefined)
      .join('\n');

    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  async function handleConfirmDispute(creds: { password: string; stoken: string }) {
    if (!receipt) return;
    setAuthBusy(true);
    setAuthErr('');
    try {
      await api.post('/disputes/pix', {
        referenceId: receipt.id,
        reason: disputeReason.trim(),
        password: creds.password,
        stoken: creds.stoken,
      });
      setAuthOpen(false);
      setDisputeOpen(false);
      setDisputeReason('');
      setNotice('Contestação Pix (MED) registrada. Acompanhe o andamento em Contestações.');
      await loadReceipt();
    } catch (err: any) {
      setAuthErr(err.response?.data?.message || 'Não foi possível registrar a contestação.');
    } finally {
      setAuthBusy(false);
    }
  }

  const isCredit = (receipt?.type || '').toUpperCase() === 'CREDIT';

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6 sw-fade-in">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <Link href="/extract" className="inline-flex items-center gap-1.5 text-[13px] font-medium text-(--sw-text-secondary) hover:text-(--sw-text)">
          <ArrowLeft size={15} /> Voltar ao extrato
        </Link>

        {receipt && (
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={handleCopy} className="samsung-btn-outline inline-flex items-center gap-1.5 px-4 py-2 text-[12px] font-semibold cursor-pointer">
              {copied ? <Check size={14} /> : <Copy size={14} />}
              {copied ? 'Copiado!' : 'Copiar comprovante'}
            </button>
            <button type="button" onClick={handlePrintPdf} className="samsung-btn-blue inline-flex items-center gap-1.5 px-4 py-2 text-[12px] font-semibold cursor-pointer">
              <Printer size={14} /> Imprimir / PDF
            </button>
          </div>
        )}
      </div>

      {notice && (
        <div className="no-print p-3.5 rounded-2xl sw-alert-success text-[13px] flex items-center gap-2">
          <CheckCircle2 size={16} /> <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="p-3.5 rounded-2xl sw-alert-danger text-[13px] flex items-center gap-2">
          <AlertCircle size={16} /> <span>{error}</span>
        </div>
      )}

      {loading || !receipt ? (
        !error && (
          <div className="samsung-card py-16">
            <SamsungLoader label="Carregando comprovante..." />
          </div>
        )
      ) : (
        <article className="samsung-card print-sheet sw-card-enter p-6 sm:p-8 space-y-6">
          {/* Faixa de identificação clara para PDF salvo / impressão */}
          <div className="hidden print:flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-[#334155] border-b border-[#cbd5e1] pb-2">
            <span>999 - Banco Samsung Brasil S.A. · Comprovante Oficial</span>
            <span>{receipt.railLabel} · {formatDateTime(receipt.createdAt)}</span>
          </div>

          {/* Cabeçalho do Comprovante */}
          <header className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-(--sw-border) pb-5">
            <div className="space-y-2">
              <div className="flex items-center gap-2.5">
                <span className="print:hidden"><SamsungLogo className="h-3.5 w-auto" /></span><span className="hidden print:inline-block"><SamsungLogo variant="blue" className="h-3.5 w-auto" /></span>
                <span className="h-3.5 w-px bg-(--sw-border)" />
                <span className="text-[12px] font-bold text-(--sw-text-secondary)">
                  999 - Banco Samsung Brasil S.A.
                </span>
              </div>
              <h1 className="text-[22px] font-extrabold text-(--sw-text)">
                Comprovante · {receipt.railLabel}
              </h1>
              <p className="text-[12px] text-(--sw-text-muted) tabular-nums">
                Realizada em <strong>{formatDateTime(receipt.createdAt)}</strong>
              </p>
            </div>

            <div className="text-left sm:text-right space-y-1">
              <span className="inline-flex items-center gap-1 text-[11px] font-bold px-3 py-1 rounded-full bg-(--sw-success-bg) text-(--sw-success)">
                <CheckCircle2 size={13} /> Efetivada
              </span>
              <p className={`text-[30px] font-extrabold tabular-nums ${isCredit ? 'text-(--sw-success)' : 'text-(--sw-text)'}`}>
                {isCredit ? '+' : '-'} {formatBRL(Number(receipt.amount || 0))}
              </p>
            </div>
          </header>

          {/* BLOCOS LADO A LADO: QUEM RECEBEU + QUEM ENVIOU */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* QUEM RECEBEU (FAVORECIDO) */}
            {receipt.recipient && (
              <section className="rounded-2xl bg-(--sw-surface-muted) border border-(--sw-border) p-5 space-y-2.5 text-[12.5px]">
                <p className="text-[11px] font-bold uppercase tracking-wider text-(--sw-blue)">
                  Quem recebeu (Favorecido)
                </p>
                <dl className="space-y-2">
                  <div>
                    <dt className="text-[10.5px] text-(--sw-text-muted)">Nome</dt>
                    <dd className="font-bold text-(--sw-text) text-[14px]">{receipt.recipient.name || '—'}</dd>
                  </div>
                  <div>
                    <dt className="text-[10.5px] text-(--sw-text-muted)">Instituição / Banco</dt>
                    <dd className="font-semibold text-(--sw-text)">{receipt.recipient.bank || '—'}</dd>
                  </div>
                  {receipt.recipient.documentMasked && (
                    <div>
                      <dt className="text-[10.5px] text-(--sw-text-muted)">CPF / CNPJ</dt>
                      <dd className="font-mono font-semibold text-(--sw-text)">{receipt.recipient.documentMasked}</dd>
                    </div>
                  )}
                  {receipt.isPixKeyTransfer && receipt.recipient.pixKey ? (
                    <div>
                      <dt className="text-[10.5px] text-(--sw-text-muted)">
                        Chave Pix {receipt.recipient.pixKeyType ? `(${receipt.recipient.pixKeyType})` : ''}
                      </dt>
                      <dd className="font-mono text-[12px] font-semibold text-(--sw-text) break-all">
                        {receipt.recipient.pixKey}
                      </dd>
                    </div>
                  ) : null}
                  {receipt.recipient.branch && receipt.recipient.accountNumber && (
                    <div>
                      <dt className="text-[10.5px] text-(--sw-text-muted)">Agência e Conta</dt>
                      <dd className="font-mono font-semibold text-(--sw-text)">
                        Ag. {receipt.recipient.branch} · Cc. {receipt.recipient.accountNumber}
                      </dd>
                    </div>
                  )}
                </dl>
              </section>
            )}

            {/* QUEM ENVIOU (PAGADOR) */}
            {receipt.sender && (
              <section className="rounded-2xl bg-(--sw-surface-muted) border border-(--sw-border) p-5 space-y-2.5 text-[12.5px]">
                <p className="text-[11px] font-bold uppercase tracking-wider text-(--sw-text-muted)">
                  Quem enviou (Pagador)
                </p>
                <dl className="space-y-2">
                  <div>
                    <dt className="text-[10.5px] text-(--sw-text-muted)">Nome</dt>
                    <dd className="font-bold text-(--sw-text) text-[14px]">{receipt.sender.name || '—'}</dd>
                  </div>
                  <div>
                    <dt className="text-[10.5px] text-(--sw-text-muted)">Instituição / Banco</dt>
                    <dd className="font-semibold text-(--sw-text)">{receipt.sender.bank || '—'}</dd>
                  </div>
                  {receipt.sender.documentMasked && (
                    <div>
                      <dt className="text-[10.5px] text-(--sw-text-muted)">CPF</dt>
                      <dd className="font-mono font-semibold text-(--sw-text)">{receipt.sender.documentMasked}</dd>
                    </div>
                  )}
                  {receipt.sender.branch && receipt.sender.accountNumber && (
                    <div>
                      <dt className="text-[10.5px] text-(--sw-text-muted)">Agência e Conta</dt>
                      <dd className="font-mono font-semibold text-(--sw-text)">
                        Ag. {receipt.sender.branch} · Cc. {receipt.sender.accountNumber}
                      </dd>
                    </div>
                  )}
                </dl>
              </section>
            )}
          </div>

          {/* DETALHES DA TRANSAÇÃO */}
          <dl className="divide-y divide-(--sw-border) rounded-2xl border border-(--sw-border) px-5 py-1 text-[12.5px]">
            <div className="py-3 flex justify-between gap-4">
              <dt className="text-(--sw-text-muted)">Modalidade</dt>
              <dd className="font-bold text-(--sw-text) text-right">{receipt.railLabel}</dd>
            </div>
            {receipt.description && (
              <div className="py-3 flex justify-between gap-4">
                <dt className="text-(--sw-text-muted)">Descrição</dt>
                <dd className="text-(--sw-text) text-right">{receipt.description}</dd>
              </div>
            )}
            {receipt.endToEndId && (
              <div className="py-3 flex flex-col sm:flex-row sm:justify-between gap-1">
                <dt className="text-(--sw-text-muted)">ID da transação (EndToEndId)</dt>
                <dd className="font-mono text-[11.5px] font-semibold text-(--sw-text) break-all sm:text-right">
                  {receipt.endToEndId}
                </dd>
              </div>
            )}
            <div className="py-3 flex flex-col sm:flex-row sm:justify-between gap-1">
              <dt className="text-(--sw-text-muted)">Código de autenticação</dt>
              <dd className="font-mono text-[11.5px] text-(--sw-text-secondary) break-all sm:text-right">
                {receipt.id}
              </dd>
            </div>
          </dl>

          {/* Ação de Contestação Pix MED (quando aplicável) */}
          <div className="no-print flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-(--sw-border)">
            <span className="inline-flex items-center gap-1.5 text-[11.5px] text-(--sw-text-muted)">
              <ShieldCheck size={14} className="text-(--sw-blue)" />
              Comprovante autenticado · SAC 0800 999 0001 · Ouvidoria 0800 999 0002
            </span>

            {receipt.hasDispute ? (
              <Link href="/disputes" className="text-[12px] font-bold text-(--sw-warning) hover:underline">
                Contestação em andamento · Acompanhar
              </Link>
            ) : (
              receipt.canDisputePix && (
                <button
                  type="button"
                  onClick={() => {
                    setDisputeErr('');
                    setDisputeReason('');
                    setDisputeOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-(--sw-danger) hover:underline cursor-pointer"
                >
                  <Flag size={13} /> Contestar Pix (MED)
                </button>
              )
            )}
          </div>
        </article>
      )}

      {/* MODAL CONTESTAR PIX MED */}
      {disputeOpen && receipt && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/55 backdrop-blur-[2px] p-4 flex items-center justify-center">
          <div className="samsung-card sw-modal-in w-full max-w-md p-7 space-y-4 my-auto">
            <div className="flex items-center justify-between">
              <h2 className="text-[18px] font-bold text-(--sw-text)">Contestar Pix (MED)</h2>
              <button type="button" onClick={() => setDisputeOpen(false)} className="p-2 rounded-full hover:bg-(--sw-surface-muted) cursor-pointer">
                <X size={18} />
              </button>
            </div>
            <p className="text-[12px] text-(--sw-text-secondary)">
              Protocolo oficial do Mecanismo Especial de Devolução (Banco Central) para casos de fraude, golpe ou falha operacional.
            </p>
            {disputeErr && <div className="p-3 rounded-2xl sw-alert-danger text-[12px]">{disputeErr}</div>}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!disputeReason.trim()) {
                  setDisputeErr('Descreva o motivo da contestação.');
                  return;
                }
                setAuthErr('');
                setAuthOpen(true);
              }}
              className="space-y-3"
            >
              <textarea
                rows={3}
                required
                value={disputeReason}
                onChange={(e) => setDisputeReason(e.target.value)}
                placeholder="Explique o ocorrido..."
                className="w-full sw-input rounded-2xl p-3.5 text-[13px]"
              />
              <button type="submit" className="w-full samsung-btn-blue py-3 text-[13px] font-semibold cursor-pointer">
                Enviar contestação
              </button>
            </form>
          </div>
        </div>
      )}

      <AuthStepUpModal
        open={authOpen}
        title="Confirmar contestação Pix"
        busy={authBusy}
        error={authErr}
        onClose={() => {
          setAuthOpen(false);
          setAuthErr('');
        }}
        onConfirm={handleConfirmDispute}
      />
    </div>
  );
}
