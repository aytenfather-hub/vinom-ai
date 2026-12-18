'use client';
import { create } from 'zustand';

/** Global UI state: one modal at a time (top-up, upgrade, search …). */
export type ModalName = 'topup' | 'upgrade' | 'search' | 'concurrency' | 'boost' | 'share';
interface UiState {
  modal: ModalName | null;
  modalCtx: Record<string, unknown>;
  openModal: (m: ModalName, ctx?: Record<string, unknown>) => void;
  closeModal: () => void;
  mobileNavOpen: boolean;
  setMobileNav: (v: boolean) => void;
}
export const useUi = create<UiState>((set) => ({
  modal: null,
  modalCtx: {},
  openModal: (modal, modalCtx = {}) => set({ modal, modalCtx }),
  closeModal: () => set({ modal: null, modalCtx: {} }),
  mobileNavOpen: false,
  setMobileNav: (mobileNavOpen) => set({ mobileNavOpen }),
}));
