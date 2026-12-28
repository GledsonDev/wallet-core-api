'use client';

import { QRCodeSVG } from 'qrcode.react';
import { SamsungLogo } from '@/components/SamsungLogo';
import { VisaLogo } from '@/components/VisaLogo';
import { tierLabel } from '@/lib/cardTiers';

export interface PdfInstallment {
  id: string;
  purchaseId: string;
  cardLast4: string;
  cardLabel: string;
  merchantName: string;
  category: string;
  channel: string;
  installmentNumber: number;
  totalInstallments: number;
  amount: number;
  pointsEarned: number;
  createdAt?: string;
}

export interface PdfInvoiceData {
  referenceMonth: string;
  closingDate: string;
  nextClosingDate?: string;
  bestPurchaseDate?: string;
  originalDueDate: string;
  dueDate: string;
  dueDateAdjusted: boolean;
  dueDateAdjustmentReason?: string | null;
  status: string;
  overdue?: boolean;
  totalAmount: number;
  paidAmount: number;
  remainingAmount: number;
  minimumPayment: number;
  monthlyInterestRate: number;
  interestCharged: number;
  fineCharged?: number;
  lateInterestCharged?: number;
  iofCharged?: number;
  totalPointsEarned?: number;
  pixCopyPaste?: string;
  boletoLinhaDigitavel?: string;
  boletoBarcode?: string;
  nossoNumero?: string;
  items: PdfInstallment[];
}

export interface PdfCardMeta {
  brand?: string;
  tier?: string;
  external?: boolean;
  issuerName?: string;
  holderName?: string;
  cardNumberMasked?: string;
  creditLimit?: number;
  usedLimit?: number;
  availableLimit?: number;
  annualFee?: number;
}

function formatBRL(v: number) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v);
}

function formatMonth(ym?: string) {
  if (!ym || !ym.includes('-')) return ym || '—';
  const [y, m] = ym.split('-');
  return new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(
    new Date(Number(y), Number(m) - 1, 1)
  );
}

function formatDate(raw?: string | null) {
  if (!raw) return '—';
  const d = new Date(raw.length === 10 ? `${raw}T12:00:00` : raw);
  return Number.isNaN(d.getTime())
    ? raw
    : new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(d);
}

function BarcodeSvg({ digits }: { digits: string }) {
  const clean = (digits || '99990000000000000000000000000000000000000000').replace(/\D/g, '');
  const bars: { x: number; w: number; black: boolean }[] = [];
  let x = 4;
  for (let i = 0; i < clean.length; i++) {
    const d = Number(clean[i]);
    const w1 = d % 2 === 0 ? 1.5 : 3;
    const w2 = d >= 5 ? 2.5 : 1.5;
    bars.push({ x, w: w1, black: true });
    x += w1;
    bars.push({ x, w: w2, black: false });
    x += w2;
  }
  return (
    <svg viewBox={`0 0 ${Math.max(200, x + 4)} 42`} className="w-full h-11" aria-label="Código de barras do boleto">
      {bars.filter((b) => b.black).map((b, idx) => (
        <rect key={idx} x={b.x} y={1} width={b.w} height={40} fill="#000000" />
      ))}
    </svg>
  );
}

export function InvoicePdfDocument({
  invoice,
  card,
  holderAddress,
  futureTotal,
}: {
  invoice: PdfInvoiceData;
  card: PdfCardMeta;
  holderAddress: string;
  futureTotal: number;
}) {
  const rate = Number(invoice.monthlyInterestRate || 0.12);
  const annualCet = (Math.pow(1 + rate + 0.0063, 12) - 1) * 100;
  const totalCharges =
    Number(invoice.interestCharged || 0) +
    Number(invoice.fineCharged || 0) +
    Number(invoice.lateInterestCharged || 0) +
    Number(invoice.iofCharged || 0);

  const grouped = new Map<string, { label: string; last4: string; items: PdfInstallment[]; subtotal: number }>();
  for (const item of invoice.items) {
    const key = `${item.cardLabel || 'Cartão Físico'}|${item.cardLast4 || '0000'}`;
    const bucket = grouped.get(key) || {
      label: item.cardLabel || 'Cartão Físico',
      last4: item.cardLast4 || '0000',
      items: [],
      subtotal: 0,
    };
    bucket.items.push(item);
    bucket.subtotal += Number(item.amount || 0);
    grouped.set(key, bucket);
  }

  return (
    <article className="hidden print:block print-sheet p-4 space-y-3.5 text-[#111827] bg-white">
      <style>{`@page { size: A4; margin: 9mm; }`}</style>

      {/* Cabeçalho compacto padrão Samsung */}
      <header className="flex items-start justify-between border-b-2 border-[#1428A0] pb-2.5">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <SamsungLogo variant="blue" className="h-3.5 w-auto" />
            <span className="text-[10px] font-bold text-[#1428A0] uppercase tracking-wider">
              Cartões · Fatura Mensal
            </span>
            {(!card.brand || card.brand.toUpperCase() === 'VISA') && (
              <VisaLogo variant="blue" className="h-3 w-auto" />
            )}
          </div>
          <h1 className="text-[18px] font-extrabold capitalize leading-tight">
            Fatura de {formatMonth(invoice.referenceMonth)}
          </h1>
          <p className="text-[10px] text-[#4b5563]">
            999 - Banco Samsung Brasil S.A. · CNPJ 99.845.900/0001-05 ·{' '}
            <strong>{card.brand || 'VISA'} {tierLabel(card.tier, card.external)}</strong> ({card.cardNumberMasked})
          </p>
        </div>

        <div className="text-right text-[10px] space-y-0.5 max-w-[260px]">
          <p className="font-bold text-[11px]">{card.holderName || 'TITULAR'}</p>
          <p className="text-[#4b5563] leading-snug">{holderAddress}</p>
        </div>
      </header>

      {/* Painel Compacto: Total, Vencimento, Ciclo, Limites e Rewards */}
      <section className="grid grid-cols-4 gap-2.5 bg-[#f4f6fb] border border-[#dce3f5] rounded-xl p-3 text-[10px] tabular-nums">
        <div>
          <p className="text-[#4b5563] font-semibold">Total a pagar</p>
          <p className="text-[17px] font-extrabold text-[#1428A0]">
            {formatBRL(Number(invoice.remainingAmount ?? invoice.totalAmount))}
          </p>
          <p className="text-[9.5px] text-[#4b5563]">Mínimo (15%): {formatBRL(Number(invoice.minimumPayment))}</p>
        </div>
        <div>
          <p className="text-[#4b5563] font-semibold">Vencimento</p>
          <p className="text-[15px] font-bold">{formatDate(invoice.dueDate)}</p>
          {invoice.dueDateAdjusted && (
            <p className="text-[8.5px] text-[#b45309]">Prorrogado de {formatDate(invoice.originalDueDate)}</p>
          )}
        </div>
        <div>
          <p className="text-[#4b5563] font-semibold">Datas da fatura</p>
          <p>Fechamento: <strong>{formatDate(invoice.closingDate)}</strong></p>
          <p>Próx. fech.: {formatDate(invoice.nextClosingDate)}</p>
          <p>Melhor dia: {formatDate(invoice.bestPurchaseDate)}</p>
        </div>
        <div>
          <p className="text-[#4b5563] font-semibold">Limites &amp; Pontos</p>
          <p>Limite total: <strong>{formatBRL(Number(card.creditLimit || 0))}</strong></p>
          <p>Disponível: <strong>{formatBRL(Number(card.availableLimit || 0))}</strong></p>
          <p>Rewards ciclo: <strong>+{invoice.totalPointsEarned || 0} pts</strong></p>
        </div>
      </section>

      {/* Resumo Financeiro + Encargos e CET lado a lado */}
      <section className="grid grid-cols-2 gap-3 text-[10px] tabular-nums break-inside-avoid">
        <div className="border border-[#e5e7eb] rounded-xl p-3 space-y-1">
          <h2 className="font-bold text-[11px] text-[#1428A0] border-b border-[#e5e7eb] pb-1">Resumo financeiro</h2>
          <div className="flex justify-between"><span>Compras e parcelas do ciclo</span><strong>{formatBRL(Number(invoice.totalAmount || 0))}</strong></div>
          <div className="flex justify-between"><span>Encargos (rotativo, multa, mora e IOF)</span><strong>{formatBRL(totalCharges)}</strong></div>
          <div className="flex justify-between"><span>Pagamentos e antecipações</span><strong className="text-[#047857]">- {formatBRL(Number(invoice.paidAmount || 0))}</strong></div>
          <div className="flex justify-between border-t border-[#e5e7eb] pt-1 font-bold"><span>Saldo a pagar</span><span>{formatBRL(Number(invoice.remainingAmount || 0))}</span></div>
          <div className="flex justify-between text-[#4b5563]"><span>Obrigações em faturas futuras</span><span>{formatBRL(futureTotal)}</span></div>
        </div>

        <div className="border border-[#e5e7eb] rounded-xl p-3 space-y-1">
          <h2 className="font-bold text-[11px] text-[#1428A0] border-b border-[#e5e7eb] pb-1">Encargos e opções de pagamento</h2>
          <div className="flex justify-between"><span>Rotativo (categoria)</span><strong>{(rate * 100).toFixed(2)}% a.m. (CET {annualCet.toFixed(1)}% a.a.)</strong></div>
          <div className="flex justify-between"><span>Atraso após vencimento</span><strong>Multa 2% + Mora 1% a.m.</strong></div>
          <div className="flex justify-between"><span>IOF financiamento</span><strong>0,38% fixo + 0,0082% ao dia</strong></div>
          <p className="text-[9px] text-[#4b5563] pt-1 border-t border-[#e5e7eb]">
            Encargos do rotativo e parcelamento sujeitos ao teto legal de 100% do principal (Lei nº 14.690/2023). Pagamentos realizados antes do vencimento abatem o saldo sem cobrança de encargos.
          </p>
        </div>
      </section>

      {/* 1 Único Recorte Editorial de Oferta do Banco Samsung (SVG vetorial nítido) */}
      <section className="break-inside-avoid rounded-xl overflow-hidden border border-[#dce3f5] bg-gradient-to-r from-[#0F1E54] via-[#1428A0] to-[#0072DE] text-white px-4 py-3 flex items-center justify-between gap-4">
        <div className="space-y-0.5">
          <p className="text-[9px] uppercase tracking-widest text-white/75 font-bold">Benefícios Banco Samsung</p>
          <p className="text-[12.5px] font-bold">Acompanhe metas no Desafio Samsung e amplie seus pontos todo mês</p>
          <p className="text-[9.5px] text-white/85">
            Ative o débito automático da fatura, gerencie até 10 cartões virtuais e troque pontos no Samsung Wallet.
          </p>
        </div>
        <svg viewBox="0 0 110 54" className="w-24 h-12 shrink-0" aria-hidden="true">
          <rect x="4" y="6" width="84" height="44" rx="8" fill="#ffffff" fillOpacity="0.16" stroke="#ffffff" strokeOpacity="0.45" />
          <rect x="14" y="16" width="16" height="11" rx="2.5" fill="#FDE68A" />
          <circle cx="94" cy="18" r="10" fill="#00A9E0" fillOpacity="0.9" />
          <circle cx="88" cy="36" r="6" fill="#00B388" fillOpacity="0.9" />
        </svg>
      </section>

      {/* Lançamentos Detalhados Separados por Cartão */}
      <section className="space-y-2">
        <h2 className="font-bold text-[12px] text-[#1428A0]">Lançamentos detalhados por cartão</h2>
        {grouped.size === 0 ? (
          <p className="text-[10px] text-[#6b7280] border border-[#e5e7eb] rounded-xl p-3 text-center">
            Sem compras registradas nesta fatura.
          </p>
        ) : (
          Array.from(grouped.values()).map((grp) => (
            <div key={`${grp.label}-${grp.last4}`} className="border border-[#e5e7eb] rounded-xl overflow-hidden break-inside-avoid">
              <div className="bg-[#f4f6fb] px-3 py-1.5 flex items-center justify-between text-[10px] font-bold">
                <span>{grp.label} · Final {grp.last4}</span>
                <span className="tabular-nums">Subtotal: {formatBRL(grp.subtotal)}</span>
              </div>
              <table className="w-full text-left text-[9.5px] border-collapse">
                <thead>
                  <tr className="border-b border-[#e5e7eb] text-[#6b7280]">
                    <th className="py-1 px-3">Estabelecimento</th>
                    <th className="py-1 px-2">Canal</th>
                    <th className="py-1 px-2">Parcela</th>
                    <th className="py-1 px-2 text-right">Rewards</th>
                    <th className="py-1 px-3 text-right">Valor</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#f3f4f6]">
                  {grp.items.map((it) => (
                    <tr key={it.id}>
                      <td className="py-1 px-3 font-medium">
                        {it.merchantName} <span className="text-[8.5px] text-[#6b7280]">({it.category})</span>
                      </td>
                      <td className="py-1 px-2">{it.channel === 'ONLINE' ? 'Online' : 'Loja física'}</td>
                      <td className="py-1 px-2 tabular-nums">
                        {it.totalInstallments > 1 ? `${it.installmentNumber}/${it.totalInstallments}` : 'À vista'}
                      </td>
                      <td className="py-1 px-2 text-right tabular-nums text-[#1428A0]">
                        {it.pointsEarned > 0 ? `+${it.pointsEarned} pts` : '—'}
                      </td>
                      <td className="py-1 px-3 text-right font-bold tabular-nums">{formatBRL(Number(it.amount))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))
        )}
      </section>

      {/* BLOCO DE PAGAMENTO PROTEGIDO CONTRA QUEBRA DE PÁGINA (PIX + BOLETO NUNCA CORTADOS!) */}
      <div className="break-inside-avoid space-y-3 pt-1" style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}>
        {invoice.pixCopyPaste && (
          <section className="border border-[#dce3f5] rounded-xl p-3 flex items-center gap-3.5 bg-[#fafbff]">
            <div className="p-1.5 bg-white border border-[#e5e7eb] rounded-lg shrink-0">
              <QRCodeSVG value={invoice.pixCopyPaste} size={76} level="M" />
            </div>
            <div className="min-w-0 space-y-1 text-[9.5px]">
              <p className="font-bold text-[11px] text-[#1428A0]">Pague com Pix e libere seu limite na hora</p>
              <p className="text-[#4b5563]">Escaneie o QR Code ou copie o código Pix abaixo:</p>
              <p className="font-mono text-[8px] break-all bg-white p-1.5 rounded border border-[#e5e7eb]">
                {invoice.pixCopyPaste}
              </p>
            </div>
          </section>
        )}

        {invoice.boletoLinhaDigitavel && (
          <section className="border-t-2 border-dashed border-[#9ca3af] pt-3 space-y-2 text-[9.5px]">
            <div className="flex items-center justify-between border-b border-[#111827] pb-1">
              <div className="flex items-center gap-2">
                <SamsungLogo variant="blue" className="h-3 w-auto" />
                <span className="font-bold text-[11px] border-l border-[#111827] pl-2">999-0</span>
              </div>
              <p className="font-mono text-[10.5px] font-bold tracking-wider">{invoice.boletoLinhaDigitavel}</p>
            </div>

            <div className="grid grid-cols-4 border border-[#d1d5db] divide-x divide-[#d1d5db]">
              <div className="p-1.5 col-span-3">
                <p className="text-[8px] uppercase text-[#6b7280]">Local de pagamento</p>
                <p className="font-semibold">Pagável em qualquer banco ou canal eletrônico até o vencimento</p>
              </div>
              <div className="p-1.5">
                <p className="text-[8px] uppercase text-[#6b7280]">Vencimento</p>
                <p className="font-bold tabular-nums">{formatDate(invoice.dueDate)}</p>
              </div>
            </div>

            <div className="grid grid-cols-4 border border-[#d1d5db] divide-x divide-[#d1d5db]">
              <div className="p-1.5 col-span-2">
                <p className="text-[8px] uppercase text-[#6b7280]">Beneficiário</p>
                <p className="font-semibold">999 - Banco Samsung Brasil S.A. · CNPJ 99.845.900/0001-05</p>
              </div>
              <div className="p-1.5">
                <p className="text-[8px] uppercase text-[#6b7280]">Nosso Número</p>
                <p className="font-mono">{invoice.nossoNumero}</p>
              </div>
              <div className="p-1.5">
                <p className="text-[8px] uppercase text-[#6b7280]">(=) Valor do Documento</p>
                <p className="font-bold tabular-nums">{formatBRL(Number(invoice.remainingAmount ?? invoice.totalAmount))}</p>
              </div>
            </div>

            <div className="border border-[#d1d5db] p-1.5">
              <p className="text-[8px] uppercase text-[#6b7280]">Pagador</p>
              <p className="font-semibold">{card.holderName} · {holderAddress}</p>
            </div>

            <div>
              <BarcodeSvg digits={invoice.boletoBarcode || ''} />
              <div className="flex justify-between text-[8px] text-[#6b7280] pt-0.5">
                <span>Central 24h: 4004-0999 / 0800 999 0000 · SAC: 0800 999 0001 · Ouvidoria: 0800 999 0002</span>
                <span>Ficha de Compensação</span>
              </div>
            </div>
          </section>
        )}
      </div>
    </article>
  );
}
