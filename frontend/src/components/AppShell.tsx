'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Info } from 'lucide-react';
import { TopNavbar } from '@/components/TopNavbar';
import { SessionTimeoutGuard } from './SessionTimeoutGuard';
import { api } from '@/lib/api';
import { DEFAULT_INSTITUTION, InstitutionInfo } from '@/lib/institution';

const AUTH_ROUTES = ['/login', '/register'];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isAuthPage = AUTH_ROUTES.includes(pathname);
  const [institution, setInstitution] =
    useState<InstitutionInfo>(DEFAULT_INSTITUTION);
  const [ownerName, setOwnerName] = useState<string>('');

  useEffect(() => {
    let active = true;
    api
      .get<InstitutionInfo>('/institution')
      .then((res) => {
        if (active && res.data?.legalName) {
          setInstitution(res.data);
        }
      })
      .catch(() => {});

    const token =
      typeof window !== 'undefined' ? localStorage.getItem('wallet_token') : null;
    if (token && !isAuthPage) {
      api
        .get<{ ownerName?: string }>('/accounts/me')
        .then((res) => {
          if (active && res.data?.ownerName) {
            setOwnerName(res.data.ownerName);
          }
        })
        .catch(() => {});
    }

    return () => {
      active = false;
    };
  }, [isAuthPage, pathname]);

  if (isAuthPage) {
    return (
      <div className="min-h-screen bg-(--sw-canvas) text-(--sw-text) flex flex-col">
        <div className="w-full border-b border-(--sw-border) bg-(--sw-surface) px-4 py-2 text-center text-[11px] font-medium text-(--sw-text-secondary) flex items-center justify-center gap-1.5">
          <Info size={13} className="text-(--sw-blue) shrink-0" />
          <span>{institution.disclaimer}</span>
        </div>
        <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
          {children}
        </main>
        <footer className="py-4 px-6 text-center text-[11px] text-(--sw-text-muted)">
          {institution.compeCode} - {institution.legalName} · CNPJ{' '}
          <span className="tabular-nums">{institution.cnpj}</span> (Sandbox)
        </footer>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-(--sw-canvas) text-(--sw-text) flex flex-col">
      <TopNavbar institution={institution} ownerName={ownerName} />
      <SessionTimeoutGuard />
      <main className="flex-1">{children}</main>

      <footer className="no-print border-t border-(--sw-border) bg-(--sw-surface) px-6 py-4 text-[11px] text-(--sw-text-muted)">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <p>
            <strong className="font-semibold text-(--sw-text)">
              {institution.compeCode} - {institution.legalName}
            </strong>{' '}
            · Agência {institution.defaultBranch} · CNPJ{' '}
            <span className="tabular-nums">{institution.cnpj}</span>
          </p>
          <p>Simulador educacional (Sandbox) · Não utiliza dados reais.</p>
        </div>
      </footer>
    </div>
  );
}