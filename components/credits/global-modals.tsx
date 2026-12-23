'use client';
import * as React from 'react';
import dynamic from 'next/dynamic';
import { useUi } from '@/lib/stores/ui';

const TopUpDialog = dynamic(() => import('./topup-dialog').then((m) => m.TopUpDialog));
const UpgradeDialog = dynamic(() => import('./upgrade-dialog').then((m) => m.UpgradeDialog));
const CommandMenu = dynamic(() => import('@/components/layout/command-menu').then((m) => m.CommandMenu));
const ConcurrencyDialog = dynamic(() => import('./concurrency-dialog').then((m) => m.ConcurrencyDialog));

/** Renders whichever global modal is open (useUi().openModal('topup'|'upgrade'|'search'|…)). Also binds ⌘K / Ctrl+K. */
export function GlobalModals() {
  const { modal, modalCtx, closeModal, openModal } = useUi();
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (useUi.getState().modal === 'search') closeModal(); else openModal('search');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openModal, closeModal]);
  const onOpenChange = (v: boolean) => { if (!v) closeModal(); };
  return (
    <>
      {modal === 'topup' && <TopUpDialog open onOpenChange={onOpenChange} needed={modalCtx.needed as number | undefined} />}
      {modal === 'upgrade' && <UpgradeDialog open onOpenChange={onOpenChange} reason={modalCtx.reason as string | undefined} values={modalCtx.values as Record<string, string | number> | undefined} />}
      {(modal === 'concurrency' || modal === 'boost') && <ConcurrencyDialog open kind={modal} onOpenChange={onOpenChange} />}
      {modal === 'search' && <CommandMenu open onOpenChange={onOpenChange} />}
    </>
  );
}
