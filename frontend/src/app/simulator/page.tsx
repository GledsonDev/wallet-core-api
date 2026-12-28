'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { SamsungLoader } from '@/components/SamsungLoader';

export default function SimulatorRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace('/security');
  }, [router]);

  return (
    <div className="max-w-md mx-auto py-24">
      <SamsungLoader label="Redirecionando para o acesso restrito..." />
    </div>
  );
}
