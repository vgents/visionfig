/// <reference types="vite/client" />
import { createClient } from '@supabase/supabase-js';

const getSupabaseClient = () => {
  const url = import.meta.env.VITE_SUPABASE_URL;
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_DEFAULT_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY;

  const placeholderUrl = 'https://placeholder-ignore.supabase.co';
  const placeholderKey = 'placeholder-key';

  const isValid = (u: string | undefined): u is string => {
    if (!u) return false;
    try {
      const parsed = new URL(u);
      return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch {
      return false;
    }
  };

  const finalUrl = isValid(url) ? url : placeholderUrl;
  const finalKey = key || placeholderKey;

  if (!isValid(url) || !key) {
    console.warn('Supabase configuration is missing or invalid. Using placeholder client.');
  }

  try {
    return createClient(finalUrl, finalKey);
  } catch (e) {
    console.error('Failed to create Supabase client:', e);
    return createClient(placeholderUrl, placeholderKey);
  }
};

export const supabase = getSupabaseClient();

// Types for our database
export type Profile = {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
  email: string | null;
  updated_at: string;
};

export type UserUsage = {
  user_id: string;
  designs_generated: number;
  monthly_limit: number;
  total_credits: number;
  last_reset_date: string;
};

export type Wallet = {
  user_id: string;
  balance: number;         // saldo em reais (BRL)
  tokens_balance?: number; // tokens disponíveis
  tokens_used?: number;    // tokens consumidos (para "Uso: x de y")
  currency: string;
  updated_at: string;
};

export type Transaction = {
  id: string;
  user_id: string;
  amount: number;
  currency: string;
  status: 'pending' | 'approved' | 'rejected' | 'cancelled';
  payment_method: 'pix' | 'credit_card' | null;
  mercado_pago_id: string | null;
  external_reference: string | null;
  description: string | null;
  created_at: string;
};
