import type { ReactNode } from "react";
import { create } from "zustand";

export interface Confirmation {
  title: string;
  description?: string;
  body?: ReactNode;
  confirm: string;
  danger?: boolean;
  onConfirm: () => void;
}

export const useConfirm = create<{ request: Confirmation | null }>()(() => ({
  request: null,
}));

export const askToConfirm = (request: Confirmation) => useConfirm.setState({ request });
export const closeConfirm = () => useConfirm.setState({ request: null });
