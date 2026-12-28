'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Flag,
  Printer,
  ShieldCheck,
  X,
} from 'lucide-react';
import { api } from '@/lib/api';
import { SamsungLogo } from '@/components/SamsungLogo';
import { SamsungLoader } from '@/components/SamsungLoader';
import { AuthStepUpModal } from '@/components/AuthStepUpModal';

interface ReceiptData {
  transactionId?: string;
  id?: string;
  amount: number;
  type: string;
  status: string;
  infoPagador?: string;
  description?: string;
  endToEndId?: string;
  counterpartyName?: string;
  ownerName?: string;
  createdAt?: string;
  authenticationCode?: string;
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

export default function ReceiptDetailPage() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const txId = typeof params?.id === 'string' ? params.id : '';

  const [receipt, setReceipt] = useState<ReceiptData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [disputeOpen, setDisputeOpen] = useState(false);
  const [disputeReason, setDisputeReason] = useState('');
  const [authOpen, setAuthOpen] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authErr, setAuthErr] = useState('');

  useEffect(() => {
    if (!localStorage.getItem('wallet_token')) {
      router.replace('/login');
      return;
    }
    async function load() {
      setLoading(true);
      try {
        const res = await api.get<ReceiptData>(`/transactions/${txId}/receipt`);
        setReceipt(res.data);
      } catch {
        // Fallback caso o endpoint seja /transactions
        try {
          const listRes = await api.get<ReceiptData[]>('/transactions');
          const found = (listRes.data || []).find((t) => (t.id || t.transactionId) === txId);
          if (found) setReceipt(found);
          else setError('Comprovante não encontrado.');
        } catch {
          setError('Não foi possível carregar o comprovante.');
        }
      } finally {
        setLoading(false);
      }
    }
    if (txId) load();
  }, [router, txId]);

  async function handleConfirmDispute(creds: { password: string; stoken: string }) {
    setAuthBusy(true);
    setAuthErr('');
    try {
      await api.post('/disputes/pix', {
        referenceId: txId,
        reason: disputeReason.trim(),
        password: creds.password,
        stoken: creds.stoken,
      });
      setAuthOpen(false);
      setDisputeOpen(false);
      setDisputeReason('');
      setNotice('Contestação MED registrada! O valor entrou em acompanhamento cautelar.');
    } catch (err: any) {
      setAuthErr(err.response?.data?.message || 'Erro ao registrar contestação.');
    } finally {
      setAuthBusy(false);
    }
  }

  const desc = receipt?.infoPagador || receipt?.description || 'Movimentação financeira';
  const isInvoicePayment = desc.toLowerCase().includes('fatura');
  const isTed = desc.toLowerCase().includes('ted');
  const titleLabel = isInvoicePayment
    ? 'Comprovante de Pagamento de Fatura'
    : isTed
    ? 'Comprovante de Transferência TED'
    : receipt?.endToEndId || desc.toLowerCase().includes('pix')
    ? 'Comprovante de Transferência Pix'
    : 'Comprovante Bancário';

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-8 space-y-5 sw-fade-in">
      <div className="no-print flex items-center justify-between">
        <Link href="/extract" className="inline-flex items-center gap-1.5 text-[13px] font-medium text-(--sw-text-secondary) hover:text-(--sw-text)">
          <ArrowLeft size={15} /> Voltar ao extrato
        </Link>
        <div className="flex gap-2">
          {!isInvoicePayment && receipt && (
            <button
              type="button"
              onClick={() => setDisputeOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-(--sw-border) text-(--sw-danger) text-[12px] font-semibold hover:bg-(--sw-danger-bg) cursor-pointer"
            >
              <Flag size={13} /> Contestar (MED)
            </button>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            className="samsung-btn-blue inline-flex items-center gap-1.5 px-4 py-2 text-[12px] font-semibold cursor-pointer"
          >
            <Printer size={13} /> Salvar PDF / Imprimir
          </button>
        </div>
      </div>

      {notice && <div className="p-3.5 rounded-2xl sw-alert-success text-[13px]">{notice}</div>}
      {error && (
        <div className="p-3.5 rounded-2xl sw-alert-danger text-[13px] flex items-center gap-2">
          <AlertCircle size={16} /> <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="samsung-card py-14"><SamsungLoader label="Gerando comprovante..." /></div>
      ) : receipt ? (
        <article className="samsung-card print-sheet p-7 space-y-6">
          <header className="flex items-start justify-between border-b border-(--sw-border) pb-5">
            <div className="space-y-1.5">
              <SamsungLogo className="h-4 w-auto" />
              <h1 className="text-[20px] font-bold text-(--sw-text)">{titleLabel}</h1>
              <p className="text-[11.5px] text-(--sw-text-muted)">
                999 - Banco Samsung Brasil S.A. · CNPJ 99.845.900/0001-05 · ISPB 99845900
              </p>
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] font-bold px-3 py-1 rounded-full bg-(--sw-success-bg) text-(--sw-success)">
              <CheckCircle2 size={13} /> Efetivado
            </span>
          </header>

          <div className="rounded-2xl bg-(--sw-surface-muted) p-5 text-center space-y-1">
            <p className="text-[11px] uppercase tracking-wider font-semibold text-(--sw-text-muted)">
              Valor da operação
            </p>
            <p className="text-[32px] font-extrabold text-(--sw-text) tabular-nums">
              {formatBRL(Number(receipt.amount || 0))}
            </p>
            <p className="text-[12px] text-(--sw-text-secondary) tabular-nums">
              {formatDateTime(receipt.createdAt)}
            </p>
          </div>

          <dl className="divide-y divide-(--sw-border) text-[13px]">
            <div className="py-3 flex justify-between gap-4">
              <dt className="text-(--sw-text-muted)">Instituição Pagadora</dt>
              <dd className="font-semibold text-(--sw-text) text-right">999 - Banco Samsung Brasil S.A.</dd>
            </div>
            <div className="py-3 flex justify-between gap-4">
              <dt className="text-(--sw-text-muted)">Tipo de Operação</dt>
              <dd className="font-semibold text-(--sw-text) text-right">
                {isInvoicePayment ? 'Liquidação de Fatura de Cartão de Crédito' : receipt.type === 'CREDIT' ? 'Crédito em Conta' : 'Débito em Conta'}
              </dd>
            </div>
            <div className="py-3 flex justify-between gap-4">
              <dt className="text-(--sw-text-muted)">Detalhamento</dt>
              <dd className="font-semibold text-(--sw-text) text-right max-w-sm">{desc}</dd>
            </div>
            {receipt.counterpartyName && (
              <div className="py-3 flex justify-between gap-4">
                <dt className="text-(--sw-text-muted)">Contraparte</dt>
                <dd className="font-semibold text-(--sw-text) text-right">{receipt.counterpartyName}</dd>
              </div>
            )}
            {receipt.endToEndId && (
              <div className="py-3 flex justify-between gap-4">
                <dt className="text-(--sw-text-muted)">ID Fim-a-Fim (E2E)</dt>
                <dd className="font-mono text-[11.5px] text-(--sw-text) text-right break-all">{receipt.endToEndId}</dd>
              </div>
            )}
            <div className="py-3 flex justify-between gap-4">
              <dt className="text-(--sw-text-muted)">Autenticação Bancária</dt>
              <dd className="font-mono text-[11.5px] text-(--sw-text) text-right break-all">
                {receipt.authenticationCode || txId}
              </dd>
            </div>
          </dl>

          <footer className="pt-4 border-t border-(--sw-border) flex items-center gap-2 text-[11px] text-(--sw-text-muted)">
            <ShieldCheck size={15} className="text-(--sw-blue) shrink-0" />
            <span>
              Transação autenticada por senha pessoal e SToken de uso único · SAC 0800 999 0000 · Ouvidoria 0800 999 0001 (Sandbox).
            </span>
          </footer>
        </article>
      ) : null}

      {disputeOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-[2px]">
          <div className="samsung-card sw-modal-in w-full max-w-md p-7 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[18px] font-bold text-(--sw-text)">Contestar Pix (MED)</h2>
              <button type="button" onClick={() => setDisputeOpen(false)} className="p-2 rounded-full hover:bg-(--sw-surface-muted) cursor-pointer"><X size={18} /></button>
            </div>
            <p className="text-[12px] text-(--sw-text-secondary)">
              O Mecanismo Especial de Devolução (MED) inicia análise cautelar e registra o valor em bloqueio/disputa.
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setAuthErr('');
                setAuthOpen(true);
              }}
              className="space-y-3"
            >
              <textarea rows={3} required value={disputeReason} onChange={(e) => setDisputeReason(e.target.value)} placeholder="Descreva o motivo (ex.: golpe, fraude, erro operacional)..." className="w-full sw-input rounded-2xl p-3.5 text-[13px]" />
              <button type="submit" className="w-full samsung-btn-blue py-3 text-[13px] font-semibold cursor-pointer">
                Continuar para senha e SToken
              </button>
            </form>
          </div>
        </div>
      )}

      <AuthStepUpModal
        open={authOpen}
        title="Autorizar abertura de contestação MED"
        busy={authBusy}
        error={authErr}
        onClose={() => { setAuthOpen(false); setAuthErr(''); }}
        onConfirm={handleConfirmDispute}
      />
    </div>
  );
}
