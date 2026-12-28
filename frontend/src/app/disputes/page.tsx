'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  CreditCard,
  Flag,
  Info,
  RefreshCw,
  Send,
} from 'lucide-react';
import { api } from '@/lib/api';
import { SamsungLoader } from '@/components/SamsungLoader';

interface DisputeStage {
  title: string;
  sla: string;
  status: 'DONE' | 'CURRENT' | 'PENDING';
}

interface DisputeItem {
  id: string;
  disputeType: 'PIX_MED' | 'CARD_PURCHASE';
  referenceId: string;
  protocolCode: string;
  title: string;
  reason: string;
  amount: number;
  status: 'UNDER_REVIEW' | 'APPROVED_REFUNDED' | 'REJECTED';
  responsibleEntity: string;
  expectedDeadline: string;
  legalRuleSummary: string;
  timeline: DisputeStage[];
  createdAt?: string;
  resolvedAt?: string;
}

type DisputeFilter = 'ALL' | 'PIX_MED' | 'CARD_PURCHASE';

function formatBRL(v: number) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v);
}

function formatDate(raw?: string) {
  if (!raw) return '—';
  const d = new Date(raw);
  return Number.isNaN(d.getTime())
    ? raw
    : new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(d);
}

export default function DisputesPage() {
  const router = useRouter();
  const [disputes, setDisputes] = useState<DisputeItem[]>([]);
  const [filter, setFilter] = useState<DisputeFilter>('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function loadAll() {
    setLoading(true);
    setError('');
    try {
      const res = await api.get<DisputeItem[]>('/disputes');
      setDisputes(Array.isArray(res.data) ? res.data : []);
    } catch (err: any) {
      if (err.response?.status === 401) router.replace('/login');
      else setError('Não foi possível carregar suas contestações.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!localStorage.getItem('wallet_token')) {
      router.replace('/login');
      return;
    }
    loadAll();
  }, [router]);

  const pixCount = useMemo(() => disputes.filter((d) => d.disputeType === 'PIX_MED').length, [disputes]);
  const cardCount = useMemo(() => disputes.filter((d) => d.disputeType === 'CARD_PURCHASE').length, [disputes]);
  const visible = useMemo(() => (filter === 'ALL' ? disputes : disputes.filter((d) => d.disputeType === filter)), [disputes, filter]);

  return (
    <div className="max-w-[1480px] mx-auto px-4 sm:px-6 lg:px-10 py-8 space-y-6 sw-fade-in">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <Link href="/" className="inline-flex items-center gap-1.5 text-[13px] font-medium text-(--sw-text-secondary) hover:text-(--sw-text)">
            <ArrowLeft size={15} /> Voltar ao início
          </Link>
          <h1 className="text-[28px] lg:text-[32px] font-bold tracking-tight text-(--sw-text)">Contestações</h1>
          <p className="text-[13px] text-(--sw-text-secondary)">
            Acompanhe cada etapa, os prazos oficiais e os responsáveis pelas suas contestações de Pix (MED) e de compras no cartão.
          </p>
        </div>
        <button type="button" onClick={loadAll} className="inline-flex items-center gap-2 px-4 py-2.5 samsung-btn-outline text-[13px] font-semibold cursor-pointer self-start">
          <RefreshCw size={15} /> Atualizar
        </button>
      </header>

      {/* DOIS CARDS COMPARATIVOS EXPLICANDO AS 2 RESPONSABILIDADES E PRAZOS */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="samsung-card p-6 space-y-3">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-2 text-[15px] font-bold text-(--sw-text)">
              <Send size={17} className="text-(--sw-blue)" /> Contestação de Pix (MED · Banco Central)
            </span>
            <Link href="/extract" className="samsung-btn-outline px-3.5 py-1.5 text-[11.5px] font-semibold">
              Abrir no Extrato
            </Link>
          </div>
          <p className="text-[12.5px] text-(--sw-text-secondary) leading-relaxed">
            Regida pelo <strong>Mecanismo Especial de Devolução (MED)</strong> do Banco Central para casos de fraude, golpe ou falha operacional.
          </p>
          <ul className="text-[12px] text-(--sw-text-secondary) space-y-1">
            <li>• <strong>Prazo para abrir:</strong> até 80 dias após a transação Pix.</li>
            <li>• <strong>Análise entre bancos:</strong> até 7 dias corridos com bloqueio cautelar na conta destino.</li>
            <li>• <strong>Devolução:</strong> em até 96 horas após aprovação (conforme saldo recuperado).</li>
          </ul>
        </div>

        <div className="samsung-card p-6 space-y-3">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-2 text-[15px] font-bold text-(--sw-text)">
              <CreditCard size={17} className="text-(--sw-blue)" /> Contestação de Cartão (Chargeback Visa)
            </span>
            <Link href="/cards" className="samsung-btn-outline px-3.5 py-1.5 text-[11.5px] font-semibold">
              Abrir no Cartão
            </Link>
          </div>
          <p className="text-[12.5px] text-(--sw-text-secondary) leading-relaxed">
            Processo de <strong>Chargeback</strong> conduzido pelo emissor junto à bandeira Visa e ao estabelecimento comercial (compra não reconhecida, duplicidade ou desacordo comercial).
          </p>
          <ul className="text-[12px] text-(--sw-text-secondary) space-y-1">
            <li>• <strong>Prazo para abrir:</strong> até 120 dias da data da compra.</li>
            <li>• <strong>Análise preliminar:</strong> até 5 dias úteis pelo Banco Samsung.</li>
            <li>• <strong>Disputa na bandeira Visa:</strong> 30 a 45 dias (conclusão definitiva em até 90 dias).</li>
          </ul>
        </div>
      </section>

      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setFilter('ALL')} className={`px-4 py-2 text-[12.5px] font-semibold cursor-pointer ${filter === 'ALL' ? 'samsung-btn-tab-active' : 'samsung-btn-tab'}`}>
          Todas ({disputes.length})
        </button>
        <button type="button" onClick={() => setFilter('PIX_MED')} className={`px-4 py-2 text-[12.5px] font-semibold cursor-pointer ${filter === 'PIX_MED' ? 'samsung-btn-tab-active' : 'samsung-btn-tab'}`}>
          Pix · MED ({pixCount})
        </button>
        <button type="button" onClick={() => setFilter('CARD_PURCHASE')} className={`px-4 py-2 text-[12.5px] font-semibold cursor-pointer ${filter === 'CARD_PURCHASE' ? 'samsung-btn-tab-active' : 'samsung-btn-tab'}`}>
          Cartão · Chargeback ({cardCount})
        </button>
      </div>

      {error && <div className="p-3.5 rounded-2xl sw-alert-danger text-[13px] flex items-center gap-2"><AlertCircle size={16} /> <span>{error}</span></div>}

      {loading ? (
        <div className="samsung-card py-14"><SamsungLoader label="Carregando protocolos de contestação..." /></div>
      ) : visible.length === 0 ? (
        <div className="samsung-card p-12 text-center space-y-2">
          <Flag size={26} className="mx-auto text-(--sw-text-muted)" />
          <p className="text-[14px] font-semibold text-(--sw-text)">Nenhuma contestação encontrada nesta categoria.</p>
          <p className="text-[12.5px] text-(--sw-text-muted)">
            Para contestar um Pix, abra o comprovante no <strong>Extrato</strong>. Para compras no cartão, acesse <strong>Carteira → Detalhes do Cartão → Compras</strong>.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {visible.map((d) => (
            <div key={d.id} className="samsung-card p-6 space-y-5">
              <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-(--sw-blue-soft) text-(--sw-blue)">
                      {d.protocolCode}
                    </span>
                    <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-(--sw-surface-muted) text-(--sw-text-secondary)">
                      {d.disputeType === 'PIX_MED' ? 'Pix · MED (BACEN)' : 'Cartão · Chargeback Visa'}
                    </span>
                    <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                      d.status === 'APPROVED_REFUNDED'
                        ? 'bg-(--sw-success-bg) text-(--sw-success)'
                        : d.status === 'REJECTED'
                        ? 'bg-(--sw-danger-bg) text-(--sw-danger)'
                        : 'bg-(--sw-warning-bg) text-(--sw-warning)'
                    }`}>
                      {d.status === 'APPROVED_REFUNDED' ? 'Aprovada e estornada' : d.status === 'REJECTED' ? 'Improcedente' : 'Em andamento'}
                    </span>
                  </div>
                  <h2 className="text-[17px] font-bold text-(--sw-text)">{d.title}</h2>
                  <p className="text-[12.5px] text-(--sw-text-secondary)">Motivo informado: {d.reason}</p>
                  <p className="text-[11px] text-(--sw-text-muted)">Aberta em {formatDate(d.createdAt)}</p>
                </div>

                <div className="text-left lg:text-right shrink-0">
                  <p className="text-[11px] text-(--sw-text-muted)">Valor em análise</p>
                  <p className="text-[24px] font-extrabold text-(--sw-text) tabular-nums">{formatBRL(d.amount)}</p>
                </div>
              </div>

              {/* TIMELINE DE ETAPAS */}
              <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-3 pt-2 border-t border-(--sw-border)">
                {d.timeline.map((st, idx) => (
                  <div
                    key={idx}
                    className={`rounded-2xl p-3.5 border space-y-1 ${
                      st.status === 'DONE'
                        ? 'border-(--sw-success)/30 bg-(--sw-success-bg)/40'
                        : st.status === 'CURRENT'
                        ? 'border-(--sw-blue) bg-(--sw-blue-soft)'
                        : 'border-(--sw-border) bg-(--sw-surface-muted)'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10.5px] font-bold uppercase text-(--sw-text-muted)">{st.sla}</span>
                      {st.status === 'DONE' ? (
                        <CheckCircle2 size={14} className="text-(--sw-success)" />
                      ) : st.status === 'CURRENT' ? (
                        <Clock size={14} className="text-(--sw-blue)" />
                      ) : (
                        <span className="w-2.5 h-2.5 rounded-full bg-(--sw-border-strong)" />
                      )}
                    </div>
                    <p className="text-[12px] font-semibold text-(--sw-text) leading-snug">{st.title}</p>
                  </div>
                ))}
              </div>

              <div className="rounded-2xl bg-(--sw-surface-muted) p-3.5 text-[11.5px] text-(--sw-text-secondary) space-y-1">
                <p className="inline-flex items-center gap-1.5 font-semibold text-(--sw-text)">
                  <Info size={13} className="text-(--sw-blue)" /> Responsável: {d.responsibleEntity}
                </p>
                <p><strong>Prazo estimado:</strong> {d.expectedDeadline}</p>
                <p>{d.legalRuleSummary}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
