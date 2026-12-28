'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Info } from 'lucide-react';
import { TopNavbar } from '@/components/TopNavbar';
import { SessionTimeoutGuard } from '@/components/SessionTimeoutGuard';
import { api } from '@/lib/api';
import { DEFAULT_INSTITUTION, InstitutionInfo } from '@/lib/institution';

const AUTH_ROUTES = ['/login', '/register'];
const PUBLIC_LEGAL_ROUTES = ['/seguranca', '/privacidade', '/termos'];

function AppShellInner({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isAuthPage = AUTH_ROUTES.includes(pathname || '');
  const isPublicLegalPage = PUBLIC_LEGAL_ROUTES.includes(pathname || '');
  const [institution, setInstitution] = useState<InstitutionInfo>(DEFAULT_INSTITUTION);
  const [ownerName, setOwnerName] = useState<string>('');

  useEffect(() => {
    let active = true;
    api
      .get<InstitutionInfo>('/institution')
      .then((res) => {
        if (active && res.data?.legalName) setInstitution(res.data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (isAuthPage || isPublicLegalPage) {
      setOwnerName('');
      return;
    }
    const token = localStorage.getItem('wallet_token');
    if (!token) return;

    let active = true;
    api
      .get<{ ownerName?: string }>('/accounts/me')
      .then((res) => {
        if (active && res.data?.ownerName) setOwnerName(res.data.ownerName);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isAuthPage, pathname]);

  if (isPublicLegalPage) {
    return <main className="min-h-screen w-full">{children}</main>;
  }

  if (isAuthPage) {
    if (pathname === '/login') {
      return <main className="min-h-screen w-full">{children}</main>;
    }
    return (
      <main className="min-h-screen w-full flex items-center justify-center p-4 sm:p-6">
        {children}
      </main>
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      <Suspense fallback={null}>
        <TopNavbar institution={institution} ownerName={ownerName} />
      </Suspense>

      <main className="flex-1">{children}</main>

      <footer className="no-print border-t border-(--sw-border) bg-(--sw-surface) mt-12">
        <div className="max-w-[1480px] mx-auto px-4 sm:px-6 lg:px-10 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11.5px] text-(--sw-text-muted)">
          <span className="inline-flex items-center gap-1.5">
            <Info size={13} className="text-(--sw-blue) shrink-0" />
            <span>
              {institution.compeCode} - {institution.legalName} · CNPJ {institution.cnpj}
            </span>
          </span>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <Link href="/seguranca" className="hover:text-(--sw-text) hover:underline">Segurança</Link>
            <Link href="/privacidade" className="hover:text-(--sw-text) hover:underline">Privacidade (LGPD)</Link>
            <Link href="/termos" className="hover:text-(--sw-text) hover:underline">Termos e Condições</Link>
            <span className="hidden md:inline">· Central 24h: 4004-0999 · SAC: 0800 999 0001 · Ouvidoria: 0800 999 0002</span>
          </div>
        </div>
      </footer>

      <Suspense fallback={null}>
        <SessionTimeoutGuard />
      </Suspense>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="min-h-screen" />}>
      <AppShellInner>{children}</AppShellInner>
    </Suspense>
  );
}
