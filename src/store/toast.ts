"use client";
import { create } from "zustand";
interface ToastState {
  message: string | null;
  href: string | null;
  show: (message: string, href?: string) => void;
  clear: () => void;
}
export const useToast = create<ToastState>()((set) => ({
  message: null,
  href: null,
  show: (message, href) => set({ message, href: href ?? null }),
  clear: () => set({ message: null, href: null }),
}));
