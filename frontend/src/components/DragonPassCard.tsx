'use client';

import { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Calendar, Plane, Trash2, Users } from 'lucide-react';
import { SamsungLogo } from '@/components/SamsungLogo';
import { VisaLogo } from '@/components/VisaLogo';
import { tierLabel } from '@/lib/cardTiers';

export interface DragonPassItem {
  id: string;
  cardId: string;
  cardTier: string;
  airportCode: string;
  loungeName: string;
  guestsCount: number;
  qrToken: string;
  complimentary: boolean;
  feeUsd: number;
  holderName?: string;
  cardNumberMasked?: string;
}

function DragonPassEmblem() {
  return (
    <div className="inline-flex items-center gap-1.5">
      <svg viewBox="0 0 28 28" className="w-5 h-5" aria-hidden="true">
        <rect width="28" height="28" rx="7" fill="#E11D48" />
        <path
          d="M7 18.5C9.2 14.2 12.6 11.5 18.8 9.2C17.2 13.8 14.8 17.4 10.6 19.6L16.5 19.6C18.8 19.6 20.6 18 21.2 15.8"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span className="text-[11px] font-extrabold tracking-tight text-white">
        DRAGON<span className="text-[#FDA4AF]">PASS</span>
      </span>
    </div>
  );
}

export function DragonPassCard({
  pass,
  holderName,
  cardMasked,
  onCancel,
}: {
  pass: DragonPassItem;
  holderName: string;
  cardMasked?: string;
  onCancel: (id: string) => void;
}) {
  const [validUntil, setValidUntil] = useState('31/12/2026');
  useEffect(() => {
    setValidUntil(`31/12/${new Date().getFullYear()}`);
  }, []);
  const memberCode = (pass.qrToken || 'DP9990000000').replace(/[^A-Z0-9]/gi, '').slice(0, 14).toUpperCase();

  return (
    <div className="rounded-3xl overflow-hidden border border-(--sw-border) shadow-sm bg-(--sw-surface)">
      {/* Topo Escuro Estilo Passe Real Visa Airport Companion + DragonPass */}
      <div className="bg-gradient-to-br from-[#0B1221] via-[#132247] to-[#1D3B8B] text-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <DragonPassEmblem />
            <span className="h-3.5 w-px bg-white/25" />
            <span className="text-[10px] font-semibold uppercase tracking-wider text-white/80">
              Visa Airport Companion
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <SamsungLogo variant="white" className="h-2.5 w-auto" />
            <VisaLogo variant="white" className="h-3 w-auto" />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-2 min-w-0">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/15 text-[10.5px] font-bold">
              <Plane size={11} />
              <span>{pass.airportCode}</span>
              <span>·</span>
              <span>Visa {tierLabel(pass.cardTier, false)}</span>
            </div>
            <h3 className="text-[17px] font-bold leading-snug">{pass.loungeName}</h3>

            <div className="grid grid-cols-2 gap-x-5 gap-y-1.5 text-[11px] pt-1">
              <div>
                <p className="text-[9.5px] uppercase tracking-wider text-white/60">Titular</p>
                <p className="font-semibold truncate">{pass.holderName || holderName || 'TITULAR'}</p>
              </div>
              <div>
                <p className="text-[9.5px] uppercase tracking-wider text-white/60">Emissor</p>
                <p className="font-semibold">Banco Samsung S.A.</p>
              </div>
              <div>
                <p className="text-[9.5px] uppercase tracking-wider text-white/60">Código Membro</p>
                <p className="font-mono font-bold tracking-wider">{memberCode}</p>
              </div>
              <div>
                <p className="text-[9.5px] uppercase tracking-wider text-white/60">Validade do Passe</p>
                <p className="font-semibold inline-flex items-center gap-1 tabular-nums">
                  <Calendar size={10} /> {validUntil}
                </p>
              </div>
            </div>
          </div>

          <div className="p-2.5 rounded-2xl bg-white shrink-0 self-start sm:self-center shadow-md text-center space-y-1">
            <QRCodeSVG value={pass.qrToken} size={96} level="M" />
            <p className="text-[8.5px] font-mono font-bold text-[#111827] tracking-wider">
              {memberCode.slice(-8)}
            </p>
          </div>
        </div>
      </div>

      {/* Rodapé informativo */}
      <div className="px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-[11.5px] bg-(--sw-surface-muted)">
        <div className="flex flex-wrap items-center gap-3 text-(--sw-text-secondary)">
          <span className="inline-flex items-center gap-1 font-semibold text-(--sw-text)">
            <Users size={13} className="text-(--sw-blue)" /> Titular + {pass.guestsCount} convidado(s)
          </span>
          {cardMasked && <span className="font-mono text-[11px]">{cardMasked}</span>}
          <span
            className={`text-[10.5px] font-bold px-2.5 py-0.5 rounded-full ${
              pass.complimentary
                ? 'bg-(--sw-success-bg) text-(--sw-success)'
                : 'bg-(--sw-warning-bg) text-(--sw-warning)'
            }`}
          >
            {pass.complimentary ? 'Acesso incluso' : `Tarifa US$ ${Number(pass.feeUsd).toFixed(2)}`}
          </span>
        </div>

        <button
          type="button"
          onClick={() => onCancel(pass.id)}
          className="inline-flex items-center gap-1 text-[11px] font-semibold text-(--sw-danger) hover:underline cursor-pointer"
        >
          <Trash2 size={12} /> Cancelar passe
        </button>
      </div>
    </div>
  );
}
