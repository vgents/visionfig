/**
 * Context para gerenciar o carrinho de compras e pacote selecionado.
 * Persiste no localStorage para recuperar no checkout.
 */

import React, { createContext, useContext, useState, useCallback, useEffect } from 'react';

const CART_STORAGE_KEY = 'visionfig_cart';

export type PackageItem = {
  id: string;
  name: string;
  slug: string;
  price_brl: number;
  tokens_included: number;
  balance_brl?: number;
  features?: string[];
  is_popular?: boolean;
  sort_order?: number;
};

export type PaymentResult = { success: boolean; message?: string } | null;

type CartContextValue = {
  packages: PackageItem[];
  setPackages: (p: PackageItem[]) => void;
  selectedPackage: PackageItem | null;
  setSelectedPackage: (p: PackageItem | null) => void;
  paymentView: 'packages' | 'checkout' | 'confirmation';
  setPaymentView: (v: 'packages' | 'checkout' | 'confirmation') => void;
  paymentResult: PaymentResult;
  setPaymentResult: (r: PaymentResult) => void;
  paymentPixQr: { qr_code: string; qr_code_base64?: string } | null;
  setPaymentPixQr: (q: { qr_code: string; qr_code_base64?: string } | null) => void;
  clearCart: () => void;
};

const CartContext = createContext<CartContextValue | null>(null);

function loadFromStorage(): PackageItem | null {
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (data && typeof data.id !== 'undefined' && data.name) return data as PackageItem;
    return null;
  } catch {
    return null;
  }
}

function saveToStorage(pkg: PackageItem | null) {
  try {
    if (pkg) {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(pkg));
    } else {
      localStorage.removeItem(CART_STORAGE_KEY);
    }
  } catch {
    // ignore
  }
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [packages, setPackages] = useState<PackageItem[]>([]);
  const [selectedPackage, setSelectedPackageState] = useState<PackageItem | null>(null);
  const [paymentView, setPaymentView] = useState<'packages' | 'checkout' | 'confirmation'>('packages');
  const [paymentResult, setPaymentResult] = useState<PaymentResult>(null);
  const [paymentPixQr, setPaymentPixQr] = useState<{ qr_code: string; qr_code_base64?: string } | null>(null);

  useEffect(() => {
    const stored = loadFromStorage();
    if (stored) {
      setSelectedPackageState(stored);
      setPaymentView('checkout');
    }
  }, []);

  const setSelectedPackage = useCallback((pkg: PackageItem | null) => {
    setSelectedPackageState(pkg);
    saveToStorage(pkg);
  }, []);

  const clearCart = useCallback(() => {
    setSelectedPackageState(null);
    setPaymentPixQr(null);
    setPaymentResult(null);
    setPaymentView('packages');
    saveToStorage(null);
  }, []);

  const value: CartContextValue = {
    packages,
    setPackages,
    selectedPackage,
    setSelectedPackage,
    paymentView,
    setPaymentView,
    paymentResult,
    setPaymentResult,
    paymentPixQr,
    setPaymentPixQr,
    clearCart,
  };

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used within CartProvider');
  return ctx;
}
