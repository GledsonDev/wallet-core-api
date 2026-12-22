'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { QRCodeSVG } from 'qrcode.react';
import {
  ArrowDown,
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Printer,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { api } from '@/lib/api';
import { SamsungLogo } from '@/components/SamsungLogo';

interface PartyInfo {
  name: string;
  documentMasked: string;
  institutionName: string;
  ispb: string;
  branch: string;
  accountNumber: string;
  accountType: string;
}

interface IssuerInfo {
  appName: string;
  legalName: string;
  compeCode: string;
  ispb: string;
  cnpj: string;
  sandbox: boolean;
  disclaimer: string;
}

interface ReceiptData {
  transactionId: string;
  direction: 'IN' | 'OUT';
  operationLabel: string;
  status: string;
  amount: number;
  createdAt?: string | null;
  endToEndId?: string | null;
  txid?: string | null;
  infoPagador?: string | null;
  pixKeyType?: string | null;
  idempotencyKey?: string | null;
  authenticationCode: string;
  payer: PartyInfo;
  receiver: PartyInfo;
  issuer: IssuerInfo;
}

interface VerifyData {
  valid: boolean;
  message: string;
  endToEndId?: string | null;
  status?: string | null;
}

function formatBRL(v: number) {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(v);
}

function formatFullDate(raw?: string | null) {
  if (!raw) return '—';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(d);
}

export default function ReceiptDetailPage() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const transactionId = typeof params?.id === 'string' ? params.id : '';

  const [receipt, setReceipt] = useState<ReceiptData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [origin, setOrigin] = useState('');
  const [verifyState, setVerifyState] = useState<VerifyData | null>(null);
  const [verifying, setVerifying] = useState(false);

  useEffect(() => {
    setOrigin(window.location.origin);
    const token = localStorage.getItem('wallet_token');
    if (!token) {
      router.replace('/login');
      return;
    }
    if (!transactionId) return;

    let active = true;
    setLoading(true);
    setError('');
    api
      .get<ReceiptData>(`/receipts/${transactionId}`)
      .then((res) => {
        if (active) setReceipt(res.data);
      })
      .catch((err: any) => {
        if (!active) return;
        if (err.response?.status === 401) {
          router.replace('/login');
        } else {
          setError(
            err.response?.data?.message ||
              'Não foi possível carregar este comprovante.'
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [router, transactionId]);

  function copy(value: string, key: string) {
    navigator.clipboard.writeText(value);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1600);
  }

  async function handleVerify() {
    if (!receipt) return;
    setVerifying(true);
    setVerifyState(null);
    try {
      const res = await api.get<VerifyData>(
        `/receipts/verify/${receipt.transactionId}?code=${encodeURIComponent(
          receipt.authenticationCode
        )}`
      );
      setVerifyState(res.data);
    } catch {
      setVerifyState({
        valid: false,
        message: 'Erro ao consultar autenticidade do comprovante.',
      });
    } finally {
      setVerifying(false);
    }
  }

  const qrValue =
    receipt && origin
      ? `${origin}/extract/${receipt.transactionId}?verify=${encodeURIComponent(
          receipt.authenticationCode
        )}`
      : receipt?.authenticationCode || '';

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-8 py-8 space-y-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/extract"
          className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--sw-text-secondary)] hover:text-[var(--sw-text)] transition-colors"
        >
          <ArrowLeft size={15} />
          Voltar ao extrato
        </Link>

        {receipt && (
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleVerify}
              disabled={verifying}
              className="inline-flex items-center gap-1.5 px-4 py-2 samsung-btn-outline text-[12px] font-semibold cursor-pointer disabled:opacity-50"
            >
              <ShieldCheck size={14} className="text-[var(--sw-blue)]" />
              {verifying ? 'Verificando...' : 'Validar autenticidade'}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="samsung-btn-primary inline-flex items-center gap-2 px-5 py-2 text-[12px] font-semibold cursor-pointer"
            >
              <Printer size={14} />
              Exportar PDF / Imprimir
            </button>
          </div>
        )}
      </div>

      {verifyState && (
        <div
          className={`no-print p-4 rounded-2xl text-[13px] flex items-center gap-2.5 ${
            verifyState.valid ? 'sw-alert-success' : 'sw-alert-danger'
          }`}
        >
          {verifyState.valid ? (
            <CheckCircle2 size={17} className="shrink-0" />
          ) : (
            <XCircle size={17} className="shrink-0" />
          )}
          <span className="font-medium">{verifyState.message}</span>
        </div>
      )}

      {loading ? (
        <div className="samsung-card p-10 space-y-4">
          <div className="h-8 w-48 rounded-xl bg-[var(--sw-surface-muted)] animate-pulse" />
          <div className="h-14 w-64 rounded-xl bg-[var(--sw-surface-muted)] animate-pulse" />
          <div className="h-40 rounded-2xl bg-[var(--sw-surface-muted)] animate-pulse" />
        </div>
      ) : error || !receipt ? (
        <div className="samsung-card p-10 text-center space-y-3">
          <p className="text-[14px] font-semibold text-[var(--sw-danger)]">
            {error || 'Comprovante indisponível.'}
          </p>
          <Link
            href="/extract"
            className="inline-block text-[13px] font-semibold text-[var(--sw-blue)] hover:underline"
          >
            Voltar ao extrato
          </Link>
        </div>
      ) : (
        <article className="print-sheet samsung-card p-7 sm:p-10 space-y-8">
          <header className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 border-b border-[var(--sw-border)] pb-6">
            <div>
              <div className="flex items-center gap-2.5">
                <SamsungLogo className="h-[18px] w-auto" />
                <span className="h-4 w-px bg-[var(--sw-border)]" />
                <span className="text-[15px] font-bold tracking-tight text-[var(--sw-text)]">
                  Wallet
                </span>
              </div>
              <h1 className="text-[22px] font-bold tracking-tight text-[var(--sw-text)] mt-3">
                Comprovante de {receipt.operationLabel}
              </h1>
              <p className="text-[12px] text-[var(--sw-text-secondary)] mt-1">
                {formatFullDate(receipt.createdAt)}
              </p>
            </div>

            <div className="sm:text-right text-[11px] text-[var(--sw-text-secondary)] space-y-0.5 tabular-nums">
              <p className="font-bold text-[var(--sw-text)]">{receipt.issuer.legalName}</p>
              <p>
                COMPE {receipt.issuer.compeCode} · ISPB {receipt.issuer.ispb}
              </p>
              <p>CNPJ {receipt.issuer.cnpj}</p>
              {receipt.issuer.sandbox && (
                <span className="inline-block mt-1 px-2 py-0.5 rounded-full bg-[var(--sw-surface-muted)] text-[var(--sw-text-secondary)] font-semibold uppercase tracking-wider text-[9px] border border-[var(--sw-border)]">
                  Documento Sandbox
                </span>
              )}
            </div>
          </header>

          <section className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--sw-text-muted)]">
                Valor da operação
              </p>
              <p className="text-[38px] font-bold tracking-tight text-[var(--sw-text)] tabular-nums leading-tight">
                {formatBRL(Number(receipt.amount ?? 0))}
              </p>
            </div>

            <span
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[12px] font-semibold ${
                receipt.status === 'COMPLETED'
                  ? 'bg-[var(--sw-success-bg)] text-[var(--sw-success)]'
                  : receipt.status === 'FAILED'
                  ? 'bg-[var(--sw-danger-bg)] text-[var(--sw-danger)]'
                  : 'bg-[var(--sw-warning-bg)] text-[var(--sw-warning)]'
              }`}
            >
              <CheckCircle2 size={14} />
              {receipt.status || 'COMPLETED'}
            </span>
          </section>

          <section className="space-y-3">
            <div className="rounded-2xl bg-[var(--sw-surface-muted)] border border-[var(--sw-border)] p-5 space-y-2">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--sw-text-muted)]">
                Pagador (Origem)
              </p>
              <p className="text-[16px] font-bold text-[var(--sw-text)]">
                {receipt.payer.name}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[12px] text-[var(--sw-text-secondary)] tabular-nums">
                <p>
                  Documento: <strong className="text-[var(--sw-text)]">{receipt.payer.documentMasked}</strong>
                </p>
                <p>
                  Instituição: <strong className="text-[var(--sw-text)]">{receipt.payer.institutionName}</strong>
                </p>
                <p>
                  ISPB: <strong className="text-[var(--sw-text)]">{receipt.payer.ispb}</strong>
                </p>
                <p>
                  Ag. {receipt.payer.branch} · Conta {receipt.payer.accountNumber} ({receipt.payer.accountType})
                </p>
              </div>
            </div>

            <div className="flex justify-center">
              <span className="w-8 h-8 rounded-full bg-[var(--sw-surface)] border border-[var(--sw-border)] flex items-center justify-center text-[var(--sw-blue)]">
                <ArrowDown size={16} />
              </span>
            </div>

            <div className="rounded-2xl bg-[var(--sw-surface-muted)] border border-[var(--sw-border)] p-5 space-y-2">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--sw-blue)]">
                Recebedor (Destino)
              </p>
              <p className="text-[16px] font-bold text-[var(--sw-text)]">
                {receipt.receiver.name}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[12px] text-[var(--sw-text-secondary)] tabular-nums">
                <p>
                  Documento: <strong className="text-[var(--sw-text)]">{receipt.receiver.documentMasked}</strong>
                </p>
                <p>
                  Instituição: <strong className="text-[var(--sw-text)]">{receipt.receiver.institutionName}</strong>
                </p>
                <p>
                  ISPB: <strong className="text-[var(--sw-text)]">{receipt.receiver.ispb}</strong>
                </p>
                <p>
                  Ag. {receipt.receiver.branch} · Conta {receipt.receiver.accountNumber} ({receipt.receiver.accountType})
                </p>
              </div>
            </div>
          </section>

          <section className="space-y-3">
            <h2 className="text-[13px] font-bold uppercase tracking-wider text-[var(--sw-text-muted)]">
              Dados da liquidação
            </h2>
            <dl className="divide-y divide-[var(--sw-border)] border-y border-[var(--sw-border)] text-[12px]">
              <div className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                <dt className="text-[var(--sw-text-secondary)]">ID da transação</dt>
                <dd className="font-mono text-[var(--sw-text)] break-all">{receipt.transactionId}</dd>
              </div>
              {receipt.endToEndId && (
                <div className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                  <dt className="text-[var(--sw-text-secondary)]">EndToEndId (BACEN)</dt>
                  <dd className="flex items-center gap-2 font-mono text-[var(--sw-text)] break-all">
                    <span>{receipt.endToEndId}</span>
                    <button
                      type="button"
                      onClick={() => copy(receipt.endToEndId!, 'e2e')}
                      className="no-print p-1 rounded-full hover:bg-[var(--sw-surface-muted)] text-[var(--sw-text-secondary)] cursor-pointer"
                      aria-label="Copiar EndToEndId"
                    >
                      {copiedKey === 'e2e' ? <Check size={13} /> : <Copy size={13} />}
                    </button>
                  </dd>
                </div>
              )}
              {receipt.txid && (
                <div className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                  <dt className="text-[var(--sw-text-secondary)]">txid</dt>
                  <dd className="font-mono text-[var(--sw-text)] break-all">{receipt.txid}</dd>
                </div>
              )}
              {receipt.pixKeyType && (
                <div className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                  <dt className="text-[var(--sw-text-secondary)]">Tipo de chave (DICT)</dt>
                  <dd className="font-semibold text-[var(--sw-text)]">{receipt.pixKeyType}</dd>
                </div>
              )}
              {receipt.infoPagador && (
                <div className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                  <dt className="text-[var(--sw-text-secondary)]">Mensagem (infoPagador)</dt>
                  <dd className="text-[var(--sw-text)] sm:text-right">{receipt.infoPagador}</dd>
                </div>
              )}
              {receipt.idempotencyKey && (
                <div className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                  <dt className="text-[var(--sw-text-secondary)]">Chave de idempotência</dt>
                  <dd className="font-mono text-[var(--sw-text-secondary)] break-all">
                    {receipt.idempotencyKey}
                  </dd>
                </div>
              )}
            </dl>
          </section>

          <footer className="flex flex-col sm:flex-row sm:items-center justify-between gap-6 pt-2">
            <div className="space-y-2 min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--sw-text-muted)]">
                Código de autenticação (HMAC-SHA256)
              </p>
              <div className="flex items-center gap-2">
                <span className="font-mono text-[14px] font-bold text-[var(--sw-blue)] tracking-wide">
                  {receipt.authenticationCode}
                </span>
                <button
                  type="button"
                  onClick={() => copy(receipt.authenticationCode, 'auth')}
                  className="no-print p-1.5 rounded-full hover:bg-[var(--sw-surface-muted)] text-[var(--sw-text-secondary)] cursor-pointer"
                  aria-label="Copiar código de autenticação"
                >
                  {copiedKey === 'auth' ? <Check size={14} /> : <Copy size={14} />}
                </button>
              </div>
              <p className="text-[11px] text-[var(--sw-text-muted)] leading-relaxed max-w-md">
                {receipt.issuer.disclaimer}
              </p>
            </div>

            {qrValue && (
              <div className="shrink-0 p-2.5 rounded-2xl border border-[#E5E5E7] bg-white self-start">
                <QRCodeSVG value={qrValue} size={96} level="M" />
              </div>
            )}
          </footer>
        </article>
      )}
    </div>
  );
}