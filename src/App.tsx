/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import * as LucideIcons from 'lucide-react';
import { 
  Upload, 
  Cpu, 
  Eye, 
  Download, 
  ChevronRight, 
  Figma, 
  Layers, 
  Zap,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  LogOut,
  History,
  Play,
  Menu,
  HelpCircle,
  Video,
  Link as LinkIcon,
  Settings,
  X,
  Activity,
  Home,
  XCircle,
  Plus,
  Trash2,
  CreditCard,
} from 'lucide-react';
import { GoogleGenAI, Type, GenerateContentResponse } from "@google/genai";
import ReactCrop, { type Crop, type PixelCrop, centerCrop, makeAspectCrop } from 'react-image-crop';
import 'react-image-crop/dist/ReactCrop.css';

import { supabase, type Profile, type UserUsage, type Wallet } from './lib/supabase';
import { useCart } from './contexts/CartContext';
import { User as SupabaseUser } from '@supabase/supabase-js';
import designRules from './design_rules.json';
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
  LabelList,
  Cell,
} from 'recharts';

// --- Types ---
// Removed window.aistudio types as requested

// --- Constants ---
/** URL base da API (vazio = same origin). Use VITE_API_URL quando o frontend está em outro domínio (ex: Supabase). */
const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
const PENDING_PIX_KEY = 'visionfig_pending_pix_id';

// --- Admin Components ---
const AddTokensButton = ({ email, onSuccess, apiFetch }: { email: string; onSuccess: () => void; apiFetch: (url: string, opts?: any) => Promise<Response> }) => {
  const [tokens, setTokens] = useState(600);
  const [loading, setLoading] = useState(false);
  const addTokens = async () => {
    if (tokens <= 0) return;
    setLoading(true);
    try {
      const res = await apiFetch(`/api/admin/users/${encodeURIComponent(email)}/tokens`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tokens })
      });
      if (res.ok) {
        onSuccess();
      }
    } catch (e) {
      console.error('Add tokens:', e);
    } finally {
      setLoading(false);
    }
  };
  return (
    <div className="flex items-center gap-1">
      <input
        type="number"
        min={1}
        max={10000}
        value={tokens}
        onChange={(e) => setTokens(Math.max(0, parseInt(e.target.value, 10) || 0))}
        className="w-16 px-2 py-1 bg-black/40 border border-white/10 rounded text-xs text-zinc-300"
      />
      <button
        onClick={addTokens}
        disabled={loading}
        className="px-2 py-1 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 rounded text-[10px] font-bold"
      >
        {loading ? '...' : '+'}
      </button>
    </div>
  );
};

const AdminStatsView = ({ apiFetch }: { apiFetch: any }) => {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const res = await apiFetch('/api/admin/stats');
        if (res.ok) {
          setData(await res.json());
        }
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    };
    fetchStats();
  }, [apiFetch]);

  if (loading) return (
    <div className="flex-1 flex items-center justify-center">
      <div className="w-10 h-10 border-4 border-red-500/20 border-t-red-500 rounded-full animate-spin" />
    </div>
  );

  if (!data) return <div className="text-center text-zinc-500">Erro ao carregar dados.</div>;

  const { stats, recent_activity } = data;

  return (
    <div className="flex-1 overflow-y-auto space-y-10 pr-2 custom-scrollbar">
      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <div className="p-6 rounded-3xl bg-white/5 border border-white/10 space-y-2">
          <p className="text-xs font-bold text-zinc-500 uppercase tracking-widest">Total de Telas</p>
          <p className="text-4xl font-light">{stats.total_screens || 0}</p>
        </div>
        <div className="p-6 rounded-3xl bg-white/5 border border-white/10 space-y-2">
          <p className="text-xs font-bold text-zinc-500 uppercase tracking-widest">Tokens Usados</p>
          <p className="text-4xl font-light">
            {(((stats.total_input_tokens || 0) + (stats.total_output_tokens || 0)) / 1000).toFixed(1)}k
          </p>
          <p className="text-[10px] text-zinc-500">In: {stats.total_input_tokens || 0} | Out: {stats.total_output_tokens || 0}</p>
        </div>
        <div className="p-6 rounded-3xl bg-red-500/10 border border-red-500/20 space-y-2">
          <p className="text-xs font-bold text-red-500/70 uppercase tracking-widest">Custo Total (Est.)</p>
          <p className="text-4xl font-light text-red-400">R$ {(stats.total_cost_brl || 0).toFixed(2)}</p>
          <p className="text-[10px] text-red-500/50">Baseado em Gemini 1.5 Pro</p>
        </div>
        <div className="p-6 rounded-3xl bg-white/5 border border-white/10 space-y-2">
          <p className="text-xs font-bold text-zinc-500 uppercase tracking-widest">Custo Médio / Tela</p>
          <p className="text-4xl font-light">
            R$ {stats.total_screens ? (stats.total_cost_brl / stats.total_screens).toFixed(2) : '0.00'}
          </p>
        </div>
      </div>

      {/* Activity Table */}
      <div className="space-y-4">
        <h4 className="text-sm font-bold text-zinc-400 uppercase tracking-widest">Atividade Recente</h4>
        <div className="overflow-hidden rounded-2xl border border-white/5 bg-white/5">
          <table className="w-full text-left text-sm">
            <thead className="bg-white/5 text-zinc-500 text-[10px] uppercase tracking-wider">
              <tr>
                <th className="px-6 py-4 font-bold">Usuário</th>
                <th className="px-6 py-4 font-bold">Data</th>
                <th className="px-6 py-4 font-bold">Tokens</th>
                <th className="px-6 py-4 font-bold">Custo (R$)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {recent_activity.map((item: any) => (
                <tr key={item.id} className="hover:bg-white/5 transition-colors">
                  <td className="px-6 py-4 font-medium text-zinc-300">{item.user_email}</td>
                  <td className="px-6 py-4 text-zinc-500">{new Date(item.created_at).toLocaleString()}</td>
                  <td className="px-6 py-4 text-zinc-400">
                    {item.tokens_charged ?? ((item.input_tokens || 0) + (item.output_tokens || 0))}
                  </td>
                  <td className="px-6 py-4 font-mono text-red-400">
                    R$ {(item.cost_brl || 0).toFixed(3)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

// --- Admin Dashboard Estratégico ---
const AdminDashboardView = ({ apiFetch }: { apiFetch: any }) => {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [filterMonth, setFilterMonth] = useState<string>("");
  const [filterYear, setFilterYear] = useState<string>(new Date().getFullYear().toString());
  const [filterDateFrom, setFilterDateFrom] = useState<string>("");
  const [filterDateTo, setFilterDateTo] = useState<string>("");
  const [globalKeyConfigured, setGlobalKeyConfigured] = useState<boolean | null>(null);
  const [globalKeyLimitStatus, setGlobalKeyLimitStatus] = useState<'unlimited' | 'limited' | 'not_configured' | 'error' | null>(null);
  const [testingKey, setTestingKey] = useState(false);
  const [testKeyResult, setTestKeyResult] = useState<string | null>(null);
  const [globalKeyInput, setGlobalKeyInput] = useState("");
  const [savingKey, setSavingKey] = useState(false);

  const fetchDashboard = useCallback(async () => {
    setLoading(true);
    setData(null);
    try {
      const params = new URLSearchParams();
      if (filterDateFrom && filterDateTo) {
        params.set("dateFrom", filterDateFrom);
        params.set("dateTo", filterDateTo);
      } else if (filterMonth && filterYear) {
        params.set("month", filterMonth);
        params.set("year", filterYear);
      }
      const res = await apiFetch(`/api/admin/dashboard?${params.toString()}`);
      const contentType = res.headers.get("content-type") || "";
      if (!res.ok) {
        const text = await res.text();
        throw new Error(text || `HTTP ${res.status}`);
      }
      if (!contentType.includes("application/json")) {
        throw new Error("Resposta não é JSON. Verifique se VITE_API_URL aponta para o backend correto.");
      }
      setData(await res.json());
    } catch (e) {
      console.error("[Dashboard]", e);
      setData({ _error: String(e instanceof Error ? e.message : e) });
    } finally {
      setLoading(false);
    }
  }, [apiFetch, filterMonth, filterYear, filterDateFrom, filterDateTo]);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  useEffect(() => {
    const fetchKeyStatus = async () => {
      try {
        const res = await apiFetch("/api/admin/global-key-status");
        if (res.ok) {
          const { configured, keyLimitStatus } = await res.json();
          setGlobalKeyConfigured(configured);
          setGlobalKeyLimitStatus(keyLimitStatus ?? null);
        }
      } catch (e) {
        console.error("[Admin] Key status:", e);
      }
    };
    fetchKeyStatus();
  }, [apiFetch]);

  const testGlobalKey = async () => {
    setTestingKey(true);
    setTestKeyResult(null);
    try {
      const res = await apiFetch("/api/admin/global-key-status");
      if (res.ok) {
        const { configured, keyLimitStatus } = await res.json();
        setGlobalKeyConfigured(configured);
        setGlobalKeyLimitStatus(keyLimitStatus ?? null);
        if (!configured) {
          setTestKeyResult("Nenhuma chave configurada.");
        } else if (keyLimitStatus === "unlimited") {
          setTestKeyResult("Cota em vigor.");
        } else if (keyLimitStatus === "limited") {
          setTestKeyResult("Cota excedida.");
        } else if (keyLimitStatus === "error" || keyLimitStatus === "not_configured") {
          setTestKeyResult(keyLimitStatus === "error" ? "Erro ao testar a chave." : "Chave não configurada.");
        } else {
          setTestKeyResult("Cota em vigor.");
        }
      }
    } catch (e) {
      setTestKeyResult("Falha ao conectar com o servidor.");
    } finally {
      setTestingKey(false);
    }
  };

  const saveGlobalKey = async () => {
    setSavingKey(true);
    try {
      const res = await apiFetch("/api/admin/global-key", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gemini_api_key: globalKeyInput })
      });
      if (res.ok) {
        setGlobalKeyConfigured(!!globalKeyInput.trim());
        setGlobalKeyInput("");
        setTestKeyResult(null);
      }
    } catch (e) {
      console.error("[Admin] Save key:", e);
    } finally {
      setSavingKey(false);
    }
  };

  if (loading) return (
    <div className="flex-1 flex items-center justify-center">
      <div className="w-10 h-10 border-4 border-red-500/20 border-t-red-500 rounded-full animate-spin" />
    </div>
  );
  if (!data) return <div className="text-center text-zinc-500">Erro ao carregar dashboard.</div>;
  if (data._error) return (
    <div className="p-8 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-400 space-y-2">
      <p className="font-bold">Erro ao carregar dashboard</p>
      <p className="text-sm">{data._error}</p>
      <p className="text-xs text-zinc-500">Se o app está em outro domínio, configure VITE_API_URL no .env apontando para o backend (ex: http://localhost:3000).</p>
    </div>
  );

  const { users, financial, trend, funnel, avgWalletBalance, avgTokensBalance } = data;
  const fmt = (n: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(n);
  const funnelData = [
    { name: "Cadastrados", value: funnel.registered, fill: "#3b82f6" },
    { name: "Utilizaram", value: funnel.utilized, fill: "#8b5cf6" },
    { name: "Recarregaram", value: funnel.recharged, fill: "#10b981" },
  ];
  const costVsRevenueData = [
    { name: "Custo API", value: financial.apiCost, fill: "#ef4444" },
    { name: "Receita", value: financial.revenue, fill: "#10b981" },
  ];

  return (
    <div className="space-y-10">
      {/* Configurar API - chave global (Supabase app_secrets) */}
      <div className="p-6 rounded-2xl bg-white/5 border border-white/10">
        <h4 className="text-sm font-bold text-zinc-400 uppercase tracking-widest mb-4">Configurar API</h4>
        <p className="text-xs text-zinc-500 mb-4">Chave GEMINI_API_KEY armazenada no Supabase. Consumida por todos os usuários do sistema.</p>
        <div className="flex flex-wrap gap-4 items-end">
          <div className="flex-1 min-w-[280px]">
            <label className="block text-xs font-bold text-zinc-500 uppercase mb-1">GEMINI_API_KEY</label>
            <input
              type="password"
              value={globalKeyInput}
              onChange={(e) => setGlobalKeyInput(e.target.value)}
              placeholder={globalKeyConfigured ? "••••••••••••••••" : "Cole sua chave da API Gemini"}
              className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-3 text-sm text-zinc-300 placeholder-zinc-600 focus:outline-none focus:border-blue-500"
            />
          </div>
          <button
            onClick={saveGlobalKey}
            disabled={savingKey || !globalKeyInput.trim()}
            className="px-6 py-3 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed rounded-xl text-sm font-bold transition-all"
          >
            {savingKey ? "Salvando..." : "Salvar"}
          </button>
          <button
            onClick={testGlobalKey}
            disabled={testingKey || !globalKeyConfigured}
            title={!globalKeyConfigured ? "Configure e salve a chave primeiro" : "Faz uma chamada à API Gemini para verificar a cota"}
            className="px-6 py-3 bg-zinc-600 hover:bg-zinc-500 disabled:opacity-50 disabled:cursor-not-allowed rounded-xl text-sm font-bold transition-all"
          >
            {testingKey ? "Testando..." : "Testar chave"}
          </button>
        </div>
        {testKeyResult && (
          <p className={`mt-2 text-sm font-medium ${
            testKeyResult.includes("em vigor") ? "text-emerald-400" :
            testKeyResult.includes("excedida") ? "text-amber-400" :
            "text-zinc-400"
          }`}>
            {testKeyResult}
          </p>
        )}
        {globalKeyConfigured !== null && !testKeyResult && (
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <p className={`text-xs ${globalKeyConfigured ? "text-emerald-400" : "text-amber-400"}`}>
              {globalKeyConfigured ? "Chave configurada" : "Nenhuma chave configurada"}
            </p>
            {globalKeyLimitStatus && globalKeyConfigured && (
              <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                globalKeyLimitStatus === 'unlimited' ? 'bg-emerald-500/20 text-emerald-400' :
                globalKeyLimitStatus === 'limited' ? 'bg-amber-500/20 text-amber-400' :
                globalKeyLimitStatus === 'error' ? 'bg-red-500/20 text-red-400' :
                'bg-zinc-500/20 text-zinc-400'
              }`}>
                {globalKeyLimitStatus === 'unlimited' ? 'Sem limite (faturamento)' :
                 globalKeyLimitStatus === 'limited' ? 'Com limite (quota gratuita)' :
                 globalKeyLimitStatus === 'error' ? 'Erro ao testar' : 'Desconhecido'}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Filtros */}
      <div className="flex flex-wrap gap-4 items-end p-4 rounded-2xl bg-white/5 border border-white/10">
        <div>
          <label className="block text-xs font-bold text-zinc-500 uppercase mb-1">Mês</label>
          <select
            value={filterMonth}
            onChange={(e) => { setFilterMonth(e.target.value); setFilterDateFrom(""); setFilterDateTo(""); }}
            className="bg-black/40 border border-white/10 rounded-xl px-4 py-2 text-sm text-zinc-300"
          >
            <option value="">Todos</option>
            {[1,2,3,4,5,6,7,8,9,10,11,12].map((m) => (
              <option key={m} value={m}>{new Date(2000, m-1).toLocaleString('pt-BR', { month: 'long' })}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-bold text-zinc-500 uppercase mb-1">Ano</label>
          <select
            value={filterYear}
            onChange={(e) => setFilterYear(e.target.value)}
            className="bg-black/40 border border-white/10 rounded-xl px-4 py-2 text-sm text-zinc-300"
          >
            {[2024, 2025, 2026].map((y) => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-bold text-zinc-500 uppercase mb-1">De</label>
          <input
            type="date"
            value={filterDateFrom}
            onChange={(e) => { setFilterDateFrom(e.target.value); setFilterMonth(""); }}
            className="bg-black/40 border border-white/10 rounded-xl px-4 py-2 text-sm text-zinc-300"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-zinc-500 uppercase mb-1">Até</label>
          <input
            type="date"
            value={filterDateTo}
            onChange={(e) => setFilterDateTo(e.target.value)}
            className="bg-black/40 border border-white/10 rounded-xl px-4 py-2 text-sm text-zinc-300"
          />
        </div>
        <button
          onClick={fetchDashboard}
          className="px-4 py-2 bg-blue-600 hover:bg-blue-500 rounded-xl text-sm font-bold transition-all"
        >
          Aplicar
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        <div className="p-6 rounded-2xl bg-white/5 border border-white/10">
          <p className="text-xs font-bold text-zinc-500 uppercase tracking-widest mb-1">Total Usuários</p>
          <p className="text-3xl font-bold">{users.total}</p>
        </div>
        <div className="p-6 rounded-2xl bg-white/5 border border-white/10">
          <p className="text-xs font-bold text-zinc-500 uppercase tracking-widest mb-1">Usuários Ativos</p>
          <p className="text-3xl font-bold text-blue-400">{users.active}</p>
        </div>
        <div className="p-6 rounded-2xl bg-white/5 border border-white/10">
          <p className="text-xs font-bold text-zinc-500 uppercase tracking-widest mb-1">Tokens médio / design</p>
          <p className="text-3xl font-bold text-purple-400">{users.avgTokensPerDesign ?? 0}</p>
        </div>
        <div className="p-6 rounded-2xl bg-red-500/10 border border-red-500/20">
          <p className="text-xs font-bold text-red-500/70 uppercase tracking-widest mb-1">Investimento em APIs</p>
          <p className="text-3xl font-bold text-red-400">{fmt(financial.totalApiInvestment)}</p>
        </div>
        <div className="p-6 rounded-2xl bg-white/5 border border-white/10">
          <p className="text-xs font-bold text-zinc-500 uppercase tracking-widest mb-1">Saldo Médio (R$)</p>
          <p className="text-3xl font-bold">{fmt(avgWalletBalance ?? 0)}</p>
        </div>
        <div className="p-6 rounded-2xl bg-white/5 border border-white/10">
          <p className="text-xs font-bold text-zinc-500 uppercase tracking-widest mb-1">Tokens Médio / Usuário</p>
          <p className="text-3xl font-bold">{Math.round(avgTokensBalance ?? 0)}</p>
        </div>
      </div>

      {/* Custo vs Receita + Lucro */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 p-6 rounded-2xl bg-white/5 border border-white/10">
          <h4 className="text-sm font-bold text-zinc-400 uppercase tracking-widest mb-4">Custo API vs Receita</h4>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={costVsRevenueData} layout="vertical" margin={{ left: 20, right: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#333" />
                <XAxis type="number" tick={{ fill: "#94a3b8" }} tickFormatter={(v) => fmt(v)} />
                <YAxis type="category" dataKey="name" tick={{ fill: "#94a3b8" }} width={80} />
                <Tooltip formatter={(v: number) => fmt(v)} contentStyle={{ background: "#1e293b", border: "1px solid #334155" }} />
                <Bar dataKey="value" radius={[0, 4, 4, 0]}>
                  {costVsRevenueData.map((_, i) => (
                    <Cell key={i} fill={costVsRevenueData[i].fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="p-6 rounded-2xl bg-white/5 border border-white/10 flex flex-col justify-center">
          <p className="text-xs font-bold text-zinc-500 uppercase tracking-widest mb-2">Lucro / Prejuízo (período)</p>
          <p className={`text-4xl font-bold ${financial.profit >= 0 ? "text-emerald-400" : "text-red-400"}`}>
            {fmt(financial.profit)}
          </p>
          <p className="text-xs text-zinc-500 mt-2">
            Receita: {fmt(financial.revenue)} | Custo API: {fmt(financial.apiCost)}
          </p>
        </div>
      </div>

      {/* Tendência de Uso */}
      <div className="p-6 rounded-2xl bg-white/5 border border-white/10">
        <h4 className="text-sm font-bold text-zinc-400 uppercase tracking-widest mb-4">Tendência de Uso (últimos 12 meses)</h4>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={trend} margin={{ top: 5, right: 20, left: 20, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#333" />
              <XAxis dataKey="month" tick={{ fill: "#94a3b8" }} />
              <YAxis yAxisId="left" tick={{ fill: "#94a3b8" }} tickFormatter={(v) => v.toLocaleString()} />
              <YAxis yAxisId="right" orientation="right" tick={{ fill: "#94a3b8" }} tickFormatter={(v) => fmt(v)} />
              <Tooltip
                formatter={(value: number, name: string) => [name === "api_cost" ? fmt(value) : value, name === "api_cost" ? "Custo API" : name === "active_users" ? "Usuários Ativos" : "Designs"]}
                contentStyle={{ background: "#1e293b", border: "1px solid #334155" }}
              />
              <Legend />
              <Line yAxisId="left" type="monotone" dataKey="active_users" stroke="#3b82f6" strokeWidth={2} name="Usuários Ativos" dot={{ fill: "#3b82f6" }} />
              <Line yAxisId="left" type="monotone" dataKey="designs_count" stroke="#8b5cf6" strokeWidth={2} name="Designs Gerados" dot={{ fill: "#8b5cf6" }} />
              <Line yAxisId="right" type="monotone" dataKey="api_cost" stroke="#ef4444" strokeWidth={2} name="Custo API" dot={{ fill: "#ef4444" }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Funil de Usuários */}
      <div className="p-6 rounded-2xl bg-white/5 border border-white/10">
        <h4 className="text-sm font-bold text-zinc-400 uppercase tracking-widest mb-4">Fluxo de Usuários (Funil)</h4>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={funnelData} layout="vertical" margin={{ left: 20, right: 20 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#333" />
              <XAxis type="number" tick={{ fill: "#94a3b8" }} />
              <YAxis type="category" dataKey="name" tick={{ fill: "#94a3b8" }} width={100} />
              <Tooltip contentStyle={{ background: "#1e293b", border: "1px solid #334155" }} />
              <Bar dataKey="value" radius={[0, 4, 4, 0]}>
                {funnelData.map((entry, i) => (
                  <Cell key={i} fill={entry.fill} />
                ))}
                <LabelList dataKey="value" position="right" fill="#94a3b8" />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};

export default function App() {
  const [currentStep, setCurrentStep] = useState(0);
  const [image, setImage] = useState<string | null>(null);
  const [videoUrl, setVideoUrl] = useState<string>('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [svgResult, setSvgResult] = useState<string | null>(null);
  const [imageMap, setImageMap] = useState<Record<string, string>>({});

  const renderedSvg = React.useMemo(() => {
    if (!svgResult) return null;
    let finalSvg = svgResult;
    Object.entries(imageMap).forEach(([original, mapped]) => {
      const escapedOriginal = original.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const safeMapped = mapped.replace(/\$/g, '$$'); // escape $ in replacement
      finalSvg = finalSvg.replace(new RegExp(escapedOriginal, 'g'), safeMapped);
    });
    return finalSvg;
  }, [svgResult, imageMap]);
  const [useAutoLayout, setUseAutoLayout] = useState(true);
  const [user, setUser] = useState<any | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [usage, setUsage] = useState<UserUsage | null>(null);
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [useApiForUsage, setUseApiForUsage] = useState(false); // true = usuário Google (dados via API)
  const [isAuthChecking, setIsAuthChecking] = useState(true);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [isPlansPageOpen, setIsPlansPageOpen] = useState(false);
  const cart = useCart();
  const { packages, setPackages, selectedPackage, setSelectedPackage, paymentView, setPaymentView, paymentResult, setPaymentResult, paymentPixQr, setPaymentPixQr, clearCart } = cart;
  const [paymentProcessing, setPaymentProcessing] = useState(false);
  const [paymentMethodTab, setPaymentMethodTab] = useState<'pix' | 'card'>('pix');
  const [mpPublicKey, setMpPublicKey] = useState<string | null>(null);
  const [pixPaymentId, setPixPaymentId] = useState<string | null>(null);
  const [pixPollingStatus, setPixPollingStatus] = useState<'waiting' | 'confirmed' | 'error'>('waiting');
  const [customAmount, setCustomAmount] = useState<string>('');
  const [adminUsers, setAdminUsers] = useState<any[]>([]);
  const [copySuccess, setCopySuccess] = useState<string | null>(null);
  const [rating, setRating] = useState<number | null>(null);
  const [isSavingStrategy, setIsSavingStrategy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [imageLoadingStatus, setImageLoadingStatus] = useState<Record<string, 'loading' | 'success' | 'error'>>({});
  const [isRegeneratingImages, setIsRegeneratingImages] = useState(false);
  const [library, setLibrary] = useState<any[]>([]);
  const [isHistoryPageOpen, setIsHistoryPageOpen] = useState(false);
  const [sharedLayout, setSharedLayout] = useState<any>(null);
  const [isPreparingFigma, setIsPreparingFigma] = useState(false);
  const [isAIConfigOpen, setIsAIConfigOpen] = useState(false);
  const [editingEngine, setEditingEngine] = useState<any>(null);
  const [aiEngines, setAiEngines] = useState<any[]>([]);
  const [aiFailures, setAiFailures] = useState<any[]>([]);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<'general' | 'api' | 'engines'>('general');
  const [persistentRules, setPersistentRules] = useState('');
  const [skipRealisticImages, setSkipRealisticImages] = useState(false);
  const skipRealisticImagesRef = useRef(skipRealisticImages);
  useEffect(() => {
    skipRealisticImagesRef.current = skipRealisticImages;
  }, [skipRealisticImages]);
  const [showRealisticImagesConfirm, setShowRealisticImagesConfirm] = useState(false);
  const [isPreparingAnalysis, setIsPreparingAnalysis] = useState(false);
  const [userGeminiKey, setUserGeminiKey] = useState(() => localStorage.getItem('gemini_api_key') || '');
  const [userPollinationsKey, setUserPollinationsKey] = useState(() => localStorage.getItem('pollinations_api_key') || '');
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [currentLayoutId, setCurrentLayoutId] = useState<number | null>(null);
  const [lastDesignTokens, setLastDesignTokens] = useState<{ input: number; output: number } | null>(null);
  const [auditLog, setAuditLog] = useState<any[]>([]);
  const [isAuditModalOpen, setIsAuditModalOpen] = useState(false);
  const [selectedAuditLog, setSelectedAuditLog] = useState<any[]>([]);
  const [hasGeminiKey, setHasGeminiKey] = useState(false);
  const [isAdminDashboardOpen, setIsAdminDashboardOpen] = useState(false);
  const [adminTab, setAdminTab] = useState<'stats' | 'users'>('stats');
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isTestingKey, setIsTestingKey] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);
  const [loginMode, setLoginMode] = useState<'login' | 'signup'>('login');
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginName, setLoginName] = useState('');
  const [avatarImgError, setAvatarImgError] = useState(false);

  useEffect(() => {
    setAvatarImgError(false);
  }, [user?.email, user?.picture]);

  const testGeminiKey = async () => {
    if (!userGeminiKey.trim()) {
      setTestResult({ success: false, message: "Por favor, insira uma chave para testar." });
      return;
    }
    setIsTestingKey(true);
    setTestResult(null);
    try {
      const ai = new GoogleGenAI({ apiKey: userGeminiKey.trim() });
      const response = await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: "Respond with 'OK' if you can hear me.",
      });
      if (response.text) {
        setTestResult({ success: true, message: "Conexão bem-sucedida! Sua chave está funcionando corretamente." });
      } else {
        throw new Error("Resposta vazia da IA.");
      }
    } catch (err: any) {
      console.error("Key test failed:", err);
      const errorDetail = err.message || JSON.stringify(err);
      let msg = `Falha na conexão: ${errorDetail}`;
      if (errorDetail.includes("403") || errorDetail.includes("PERMISSION_DENIED") || errorDetail.includes("API_KEY_INVALID")) {
        msg = "Chave inválida ou sem permissão (Erro 403). Verifique se copiou a chave corretamente.";
      } else if (errorDetail.includes("429") || errorDetail.includes("RESOURCE_EXHAUSTED")) {
        msg = "Limite de cota atingido para esta chave (Erro 429). Tente novamente em um minuto.";
      } else if (errorDetail.includes("404") || errorDetail.includes("MODEL_NOT_FOUND")) {
        msg = "Modelo não encontrado ou não disponível para esta chave (Erro 404).";
      }
      setTestResult({ success: false, message: msg });
    } finally {
      setIsTestingKey(false);
    }
  };

  const isAdmin = user?.role === 'ADMIN';

  // Fechar painel admin e aba engines se usuário deixar de ser admin
  useEffect(() => {
    if (!isAdmin) {
      if (isAdminDashboardOpen) setIsAdminDashboardOpen(false);
      if (settingsTab === 'engines' || settingsTab === 'api') setSettingsTab('general');
    }
  }, [isAdmin]);

  // Check for Gemini API Key availability
  useEffect(() => {
    const checkKey = () => {
      const geminiEngine = aiEngines.find(e => e.name === 'Nano Bananas Gemini' && e.is_active === 1);
      if (geminiEngine?.api_key || userGeminiKey || process.env.GEMINI_API_KEY) {
        setHasGeminiKey(true);
      } else {
        setHasGeminiKey(false);
      }
    };
    checkKey();
  }, [aiEngines, userGeminiKey]);

  const handleConnectGemini = () => {
    setIsSettingsOpen(true);
  };

  // Sync audit log to DB
  useEffect(() => {
    if (currentLayoutId && user && auditLog.length > 1) {
      const timer = setTimeout(() => {
        apiFetch('/api/rag/save', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: currentLayoutId,
            user_email: user.email,
            audit_log: auditLog
          })
        }).catch(err => console.error("Failed to sync audit log", err));
      }, 2000); // Debounce sync
      return () => clearTimeout(timer);
    }
  }, [auditLog, currentLayoutId, user]);

  // --- Cropping State ---
  const [crop, setCrop] = useState<Crop>();
  const [completedCrop, setCompletedCrop] = useState<PixelCrop>();
  const [isCropping, setIsCropping] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);

  const onImageLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const { width, height } = e.currentTarget;
    const initialCrop = centerCrop(
      makeAspectCrop(
        {
          unit: '%',
          width: 90,
        },
        width / height,
        width,
        height
      ),
      width,
      height
    );
    setCrop(initialCrop);
  };

  const handleCropComplete = async () => {
    if (completedCrop && imgRef.current) {
      const canvas = document.createElement('canvas');
      const scaleX = imgRef.current.naturalWidth / imgRef.current.width;
      const scaleY = imgRef.current.naturalHeight / imgRef.current.height;
      canvas.width = completedCrop.width;
      canvas.height = completedCrop.height;
      const ctx = canvas.getContext('2d');

      if (ctx) {
        ctx.drawImage(
          imgRef.current,
          completedCrop.x * scaleX,
          completedCrop.y * scaleY,
          completedCrop.width * scaleX,
          completedCrop.height * scaleY,
          0,
          0,
          completedCrop.width,
          completedCrop.height
        );
        const base64Image = canvas.toDataURL('image/png');
        setImage(base64Image);
        setIsCropping(false);
      }
    }
  };
  const [version] = useState('1.0.6'); // Cache busting version
  const sessionIdRef = useRef<string | null>(localStorage.getItem('session_id'));

  const apiFetch = useCallback(async (url: string, options: RequestInit = {}) => {
    const headers = { ...(options.headers || {}) } as Record<string, string>;
    if (sessionIdRef.current) {
      headers['x-session-id'] = sessionIdRef.current;
    }
    const fullUrl = url.startsWith('http') ? url : `${API_BASE}${url}`;
    return fetch(fullUrl, {
      ...options,
      headers,
      credentials: 'include'
    });
  }, []);

  // Fetch User Info (REMOVED - Using Supabase)
  /*
  const fetchUser = useCallback(async () => {
    ...
  }, [apiFetch]);
  */

  useEffect(() => {
    // fetchUser(); // REMOVED

    const handleMessage = (event: MessageEvent) => {
      console.log(`[Auth v${version}] Message received from popup:`, event.data);
      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        const sid = event.data.sessionId;
        console.log(`[Auth v${version}] SessionID received:`, sid);
        if (sid) {
          sessionIdRef.current = sid;
          localStorage.setItem('session_id', sid);
          console.log(`[Auth v${version}] SessionID saved to localStorage`);
        } else {
          console.warn(`[Auth v${version}] OAUTH_AUTH_SUCCESS received but sessionId is missing!`);
        }
        console.log(`[Auth v${version}] Triggering user fetch...`);
        // fetchUser(); // REMOVED
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [version]);

  // Fetch AI Engines (todos)
  useEffect(() => {
    fetchAiEngines();
  }, []);

  // Fetch AI Failures apenas para admin (evita 403 para não-admins)
  useEffect(() => {
    if (user?.role === 'ADMIN') fetchAiFailures();
  }, [user?.role]);

  // Fetch User Settings
  useEffect(() => {
    if (user) {
      const fetchSettings = async () => {
        try {
          const res = await apiFetch(`/api/settings?email=${user.email}`);
          if (res.ok) {
            const data = await res.json();
            setPersistentRules(data.persistent_rules || '');
            setSkipRealisticImages(data.skip_realistic_images === 1);
            const gKey = data.gemini_api_key || '';
            const pKey = data.pollinations_api_key || '';
            setUserGeminiKey(gKey);
            setUserPollinationsKey(pKey);
            if (gKey) localStorage.setItem('gemini_api_key', gKey);
            if (pKey) localStorage.setItem('pollinations_api_key', pKey);
          }
        } catch (err) {
          console.error("Failed to fetch settings", err);
        }
      };
      fetchSettings();
    }
  }, [user, apiFetch]);

  const saveSettings = async () => {
    setIsSavingSettings(true);
    const trimmedGeminiKey = userGeminiKey.trim();
    const trimmedPollinationsKey = userPollinationsKey.trim();
    
    try {
      const res = await apiFetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_email: user?.email || 'default',
          persistent_rules: persistentRules,
          skip_realistic_images: skipRealisticImages ? 1 : 0,
          gemini_api_key: trimmedGeminiKey,
          pollinations_api_key: trimmedPollinationsKey
        })
      });
      if (res.ok) {
        setUserGeminiKey(trimmedGeminiKey);
        setUserPollinationsKey(trimmedPollinationsKey);
        localStorage.setItem('gemini_api_key', trimmedGeminiKey);
        localStorage.setItem('pollinations_api_key', trimmedPollinationsKey);
        await fetchAiEngines();
        setIsSettingsOpen(false);
      }
    } catch (err) {
      console.error("Failed to save settings", err);
    } finally {
      setIsSavingSettings(false);
    }
  };

  const fetchAiFailures = async () => {
    try {
      const res = await apiFetch('/api/ai-failures');
      if (res.ok) {
        const data = await res.json();
        setAiFailures(data);
      }
    } catch (err) {
      console.error("Failed to fetch AI failures", err);
    }
  };

  const fetchAiEngines = async () => {
    try {
      const res = await apiFetch('/api/ai-engines');
      if (res.ok) {
        const data = await res.json();
        setAiEngines(data);
      }
    } catch (err) {
      console.error("Failed to fetch AI engines", err);
    }
  };

  const fetchAdminUsers = async () => {
    try {
      const res = await apiFetch('/api/admin/users');
      if (res.ok) {
        const data = await res.json();
        setAdminUsers(data);
      }
    } catch (err) {
      console.error("Failed to fetch admin users", err);
    }
  };

  // Atualiza tabela de usuários sempre que entrar na aba
  useEffect(() => {
    if (isAdminDashboardOpen && adminTab === 'users') {
      fetchAdminUsers();
    }
  }, [isAdminDashboardOpen, adminTab]);

  const saveAiEngine = async (engine: any) => {
    try {
      const res = await apiFetch('/api/ai-engines', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(engine)
      });
      if (res.ok) {
        fetchAiEngines();
        setEditingEngine(null);
      }
    } catch (err) {
      console.error("Failed to save AI engine", err);
    }
  };

  const deleteAiEngine = async (id: number) => {
    // Restricted: Cannot delete default engines
    return;
  };

  // Helper for Gemini with retry logic
  const callGeminiWithRetry = async (ai: any, params: any, maxRetries = 5) => {
    let lastError: any;
    for (let i = 0; i < maxRetries; i++) {
      try {
        return await ai.models.generateContent(params);
      } catch (err: any) {
        lastError = err;
        const errorMsg = typeof err.message === 'string' ? err.message : JSON.stringify(err);
        if (errorMsg.includes("quota") || errorMsg.includes("429") || errorMsg.includes("RESOURCE_EXHAUSTED")) {
          console.warn(`[Gemini] Quota/Rate limit hit, retry ${i + 1}/${maxRetries} after delay...`);
          // Wait longer each time: 3s, 6s, 12s, 24s, 48s
          await new Promise(resolve => setTimeout(resolve, Math.pow(2, i) * 3000));
          continue;
        }
        throw err; // Not a quota error, throw immediately
      }
    }
    throw lastError;
  };

  const processSvgImages = async (svg: string, forceRealistic?: boolean) => {
    const parser = new DOMParser();
    const doc = parser.parseFromString(svg, 'image/svg+xml');
    const images = doc.querySelectorAll('image');
    const newStatus: Record<string, 'loading' | 'success' | 'error'> = {};
    images.forEach((img) => {
      const h = img.getAttribute('href') || img.getAttributeNS('http://www.w3.org/1999/xlink', 'href');
      if (h?.startsWith('/api/image-proxy')) newStatus[h] = 'loading';
    });
    setImageLoadingStatus(newStatus);

    const imageTasks = Array.from(images).map(async (img) => {
      const originalHref = img.getAttribute('href') || img.getAttributeNS('http://www.w3.org/1999/xlink', 'href');
      if (!originalHref || !originalHref.startsWith('/api/image-proxy')) return;
      const urlParams = new URLSearchParams(originalHref.split('?')[1]);
      const prompt = urlParams.get('prompt') || '';
      const width = parseInt(urlParams.get('width') || '1024');
      const height = parseInt(urlParams.get('height') || '1024');
      const urlParamsForFetch = forceRealistic ? new URLSearchParams(originalHref.split('?')[1]) : null;
      if (urlParamsForFetch) urlParamsForFetch.set('type', 'realistic');
      const fetchHref = urlParamsForFetch ? `/api/image-proxy?${urlParamsForFetch.toString()}` : originalHref;

      setImageLoadingStatus(prev => ({ ...prev, [originalHref]: 'loading' }));
      try {
        const defaultEngine = aiEngines.find(e => e.is_default === 1 && e.is_active === 1) || aiEngines.find(e => e.is_active === 1);
        const geminiEngine = aiEngines.find(e => e.name === 'Nano Bananas Gemini' && e.is_active === 1);

        const tryGemini = async () => {
          try {
            const dataUri = await generateImageWithGemini(prompt, width, height);
            setImageMap(prev => ({ ...prev, [originalHref]: dataUri }));
            setImageLoadingStatus(prev => ({ ...prev, [originalHref]: 'success' }));
            setAuditLog(prev => [...prev, { engine: 'Gemini (Image)', status: 'success', prompt: prompt.substring(0, 50) + '...', timestamp: new Date().toISOString() }]);
            return true;
          } catch (e: any) {
            const isQuota = e.message?.includes('429') || e.message?.includes('quota');
            setAuditLog(prev => [...prev, { engine: 'Gemini (Image)', status: 'failure', error: isQuota ? 'Quota Exceeded' : e.message, prompt: prompt.substring(0, 50) + '...', timestamp: new Date().toISOString() }]);
            return false;
          }
        };

        const tryProxy = async () => {
          try {
            const response = await fetch(fetchHref);
            if (!response.ok) throw new Error(`Proxy failed: ${response.status}`);
            const blob = await response.blob();
            return new Promise<boolean>((resolve) => {
              const reader = new FileReader();
              reader.onloadend = () => {
                const dataUri = reader.result as string;
                setImageMap(prev => ({ ...prev, [originalHref]: dataUri }));
                setImageLoadingStatus(prev => ({ ...prev, [originalHref]: 'success' }));
                setAuditLog(prev => [...prev, { engine: defaultEngine?.name || 'Proxy Engine', status: 'success', prompt: prompt.substring(0, 50) + '...', timestamp: new Date().toISOString() }]);
                resolve(true);
              };
              reader.onerror = () => resolve(false);
              reader.readAsDataURL(blob);
            });
          } catch (e) {
            setAuditLog(prev => [...prev, { engine: defaultEngine?.name || 'Proxy Engine', status: 'failure', prompt: prompt.substring(0, 50) + '...', timestamp: new Date().toISOString() }]);
            return false;
          }
        };

        // Com imagens realistas, priorizar Gemini (melhor para fotos de pessoas)
        if (forceRealistic && geminiEngine) {
          if (await tryGemini()) return;
          if (await tryProxy()) return;
        } else if (defaultEngine?.name === 'Nano Bananas Gemini') {
          if (await tryGemini()) return;
          if (await tryProxy()) return;
        } else {
          if (await tryProxy()) return;
          if (geminiEngine && await tryGemini()) return;
        }
        setImageLoadingStatus(prev => ({ ...prev, [originalHref]: 'error' }));
        fetchAiFailures();
      } catch (err) {
        setImageLoadingStatus(prev => ({ ...prev, [originalHref]: 'error' }));
      }
    });

    await Promise.all(imageTasks);
  };

  const generateImageWithGemini = async (prompt: string, width: number, height: number) => {
    try {
      const geminiEngine = aiEngines.find(e => e.name === 'Nano Bananas Gemini');
      // Prioritize: User Personal Key -> DB Engine Key -> Env Key
      const apiKey = (userGeminiKey || geminiEngine?.api_key || process.env.GEMINI_API_KEY || '').trim();
      
      if (!apiKey || apiKey === 'undefined' || apiKey === 'null') {
        throw new Error("Nenhuma chave de API Gemini disponível. Configure sua chave nas configurações.");
      }

      const ai = new GoogleGenAI({ apiKey });
      const response = await callGeminiWithRetry(ai, {
        model: 'gemini-2.5-flash-image',
        contents: {
          parts: [{ text: prompt }],
        },
        config: {
          imageConfig: {
            aspectRatio: width > height ? "16:9" : width < height ? "9:16" : "1:1",
          },
        },
      });
      
      if (!response.candidates || response.candidates.length === 0) {
        throw new Error("No candidates returned from Gemini");
      }
      
      const candidate = response.candidates[0];
      if (!candidate.content || !candidate.content.parts) {
        throw new Error("Candidate content or parts missing");
      }

      for (const part of candidate.content.parts) {
        if (part.inlineData) {
          return `data:image/png;base64,${part.inlineData.data}`;
        }
      }
      throw new Error("No image data returned from Gemini");
    } catch (err: any) {
      console.error("Gemini image generation error:", err);
      
      // Handle 429/Quota error
      const errStr = typeof err === 'string' ? err : (err.message || JSON.stringify(err));
      if (errStr.includes('429') || errStr.includes('RESOURCE_EXHAUSTED') || errStr.includes('quota')) {
        throw new Error("Quota do Gemini excedida. Por favor, verifique seu plano no Google AI Studio ou tente novamente mais tarde.");
      }
      
      throw err;
    }
  };

  // Fetch library when user changes or history page is opened
  useEffect(() => {
    if (user && isHistoryPageOpen) {
      fetchLibrary();
    }
  }, [user, isHistoryPageOpen]);

  const fetchLibrary = async () => {
    if (!user) return;
    try {
      const res = await apiFetch(`/api/library?email=${encodeURIComponent(user.email)}`);
      if (res.ok) {
        const data = await res.json();
        setLibrary(data);
      }
    } catch (err) {
      console.error("Failed to fetch library", err);
    }
  };

  const deleteFromLibrary = async (id: number) => {
    try {
      const res = await apiFetch(`/api/library/${id}`, { method: 'DELETE' });
      if (res.ok) {
        setLibrary(prev => prev.filter(item => item.id !== id));
      }
    } catch (err) {
      console.error("Failed to delete", err);
    }
  };

  const shareLayout = async (id: number) => {
    try {
      const res = await apiFetch(`/api/library/share/${id}`, { method: 'POST' });
      if (res.ok) {
        const { share_id } = await res.json();
        const shareUrl = `${window.location.origin}/share/${share_id}`;
        await navigator.clipboard.writeText(shareUrl);
        setCopySuccess('Link de compartilhamento copiado!');
        setTimeout(() => setCopySuccess(null), 3000);
        fetchLibrary(); // Refresh to show shared status
      }
    } catch (err) {
      console.error("Failed to share", err);
    }
  };

  // --- Google Auth (REMOVED - Using Supabase) ---
  /*
  const handleLogin = async () => {
    setIsLoggingIn(true);
    try {
      // Pass the current origin so the server knows where to redirect back to
      const currentOrigin = window.location.origin;
      const res = await fetch(`${API_BASE}/api/auth/google/url?origin=${encodeURIComponent(currentOrigin)}`, { credentials: 'include' });
      const { url } = await res.json();
      window.open(url, 'google_auth', 'width=600,height=700');
    } catch (err) {
      console.error("Failed to initiate login", err);
      setError("Falha ao iniciar o login com Google.");
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
      sessionIdRef.current = null;
      localStorage.removeItem('session_id');
      setUser(null);
      setLibrary([]);
      setIsLibraryOpen(false);
    } catch (err) {
      console.error("Failed to logout", err);
    }
  };
  */

  // --- Clipboard & Export ---



  const prepareSvgForFigma = async (svg: string) => {
    setIsPreparingFigma(true);
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(svg, 'image/svg+xml');
      const useRealistic = !skipRealisticImagesRef.current;

      // Ensure standard namespaces are present for Figma compatibility
      const svgEl = doc.documentElement;
      if (svgEl.tagName.toLowerCase() === 'svg') {
        if (!svgEl.getAttribute('xmlns')) {
          svgEl.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
        }
        if (!svgEl.getAttribute('xmlns:xlink')) {
          svgEl.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');
        }
        
        // Ensure explicit width/height for Figma
        const viewBox = svgEl.getAttribute('viewBox');
        if (viewBox && (!svgEl.getAttribute('width') || !svgEl.getAttribute('height'))) {
          const parts = viewBox.split(/\s+/).filter(Boolean);
          if (parts.length === 4) {
            svgEl.setAttribute('width', parts[2]);
            svgEl.setAttribute('height', parts[3]);
          }
        }
      }

      const images = doc.querySelectorAll('image');
      
      const promises = Array.from(images).map(async (img) => {
        const href = img.getAttribute('href') || img.getAttributeNS('http://www.w3.org/1999/xlink', 'href');
        if (!href) return;

        // If it's already a data URI, we're good
        if (href.startsWith('data:')) return;

        // Check if we have it in our image map (most should be here now)
        if (imageMap[href]) {
          const dataUri = imageMap[href];
          img.setAttribute('href', dataUri);
          try { img.setAttributeNS('http://www.w3.org/1999/xlink', 'href', dataUri); } catch (_) {}
          return;
        }

        // Fallback: If it's a proxy URL and NOT in map, fetch with type=realistic when option is active
        if (href.startsWith('/api/image-proxy') || href.startsWith('http')) {
          try {
            let fetchUrl = href.startsWith('/') ? `${window.location.origin}${href}` : href;
            if (useRealistic && fetchUrl.includes('/api/image-proxy')) {
              const u = new URL(fetchUrl);
              u.searchParams.set('type', 'realistic');
              fetchUrl = u.toString();
            }
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 10000); // 10s timeout per image (realistic can take longer)
            
            const response = await fetch(fetchUrl, { signal: controller.signal });
            clearTimeout(timeoutId);
            
            if (!response.ok) throw new Error(`Failed to fetch image: ${response.status}`);
            const blob = await response.blob();
            return new Promise<void>((resolve) => {
              const imgObj = new Image();
              imgObj.onload = () => {
                const canvas = document.createElement('canvas');
                // Keep images at full size for Figma (preview is scaled separately)
                const maxDim = 2048;
                let width = imgObj.width;
                let height = imgObj.height;
                
                if (width > maxDim || height > maxDim) {
                  if (width > height) {
                    height = (height / width) * maxDim;
                    width = maxDim;
                  } else {
                    width = (width / height) * maxDim;
                    height = maxDim;
                  }
                }
                
                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext('2d');
                if (ctx) {
                  ctx.drawImage(imgObj, 0, 0, width, height);
                  const dataUri = canvas.toDataURL('image/jpeg', 0.8); // Compress as JPEG
                  img.setAttribute('href', dataUri);
                  setImageMap(prev => ({ ...prev, [href]: dataUri }));
                }
                resolve();
              };
              imgObj.onerror = () => resolve();
              imgObj.src = URL.createObjectURL(blob);
            });
          } catch (e) {
            console.warn("Failed to embed image", href, e);
            // If it fails, we leave the URL as is or we could remove it
            // For Figma, a broken URL is better than a hang
          }
        }
      });

      // Wait for all embedding tasks with a global timeout (longer when fetching realistic images)
      const globalTimeout = useRealistic ? 45000 : 15000;
      await Promise.race([
        Promise.all(promises),
        new Promise((_, reject) => setTimeout(() => reject(new Error("Timeout embedding images")), globalTimeout))
      ]);
      
      const serialized = new XMLSerializer().serializeToString(doc);
      // Clean up whitespace to reduce size and improve compatibility
      const optimized = serialized.replace(/>\s+</g, '><').trim();
      // Add XML declaration which Figma sometimes expects for better detection
      return `<?xml version="1.0" encoding="UTF-8"?>\n${optimized}`;
    } catch (err) {
      console.error("Error preparing SVG:", err);
      return svg; // Return original SVG as fallback
    } finally {
      setIsPreparingFigma(false);
    }
  };

  const handleCopyAsSVG = async () => {
    if (!renderedSvg) return;
    try {
      // O método que funcionava: writeText com o SVG bruto (código)
      await navigator.clipboard.writeText(renderedSvg);
      setCopySuccess('SVG');
      setTimeout(() => setCopySuccess(null), 3000);
    } catch (err) {
      console.error('Failed to copy SVG:', err);
      setError("Falha ao copiar. Use 'Baixar SVG'.");
      try {
        const blob = new Blob([renderedSvg], { type: 'image/svg+xml' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `figma-layout-${Date.now()}.svg`;
        a.click();
        URL.revokeObjectURL(url);
        setCopySuccess('SVG baixado!');
        setTimeout(() => setCopySuccess(null), 3000);
      } catch (e) {
        console.error('Download fallback failed:', e);
      }
    }
  };

  const handleCopyAsPNG = async () => {
    if (!renderedSvg) return;
    setIsPreparingFigma(true);
    try {
      const figmaSvg = await prepareSvgForFigma(renderedSvg);
      const svgBlob = new Blob([figmaSvg], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(svgBlob);
      
      const img = new Image();
      img.onload = async () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width || 1440;
        canvas.height = img.height || 900;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = 'white';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0);
          
          canvas.toBlob(async (blob) => {
            if (blob && navigator.clipboard && window.ClipboardItem) {
              try {
                await navigator.clipboard.write([
                  new ClipboardItem({ 'image/png': blob })
                ]);
                setCopySuccess('PNG');
                setTimeout(() => setCopySuccess(null), 3000);
              } catch (err) {
                console.error("Failed to copy PNG:", err);
                setError("Falha ao copiar imagem. Tente baixar o SVG.");
              }
            }
            URL.revokeObjectURL(url);
          }, 'image/png');
        }
        setIsPreparingFigma(false);
      };
      img.onerror = () => {
        setIsPreparingFigma(false);
        setError("Erro ao processar imagem para cópia.");
      };
      img.src = url;
    } catch (err) {
      console.error("Error copying as PNG:", err);
      setIsPreparingFigma(false);
    }
  };

  const handleCopyCode = async () => {
    if (!renderedSvg) return;
    setIsPreparingFigma(true);
    try {
      const figmaSvg = await prepareSvgForFigma(renderedSvg);
      await navigator.clipboard.writeText(figmaSvg);
      setCopySuccess('SVG');
      setTimeout(() => setCopySuccess(null), 3000);
    } catch (err) {
      console.error("Failed to copy for Figma:", err);
      setError("Falha ao copiar. Tente novamente.");
    } finally {
      setIsPreparingFigma(false);
    }
  };

  const handleDownloadSVG = async () => {
    if (!renderedSvg) return;
    setIsPreparingFigma(true);
    try {
      const figmaSvg = await prepareSvgForFigma(renderedSvg);
      const blob = new Blob([figmaSvg], { type: 'image/svg+xml' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `figma-layout-${Date.now()}.svg`;
      a.click();
      URL.revokeObjectURL(url);
      setCopySuccess('SVG baixado! Arraste o arquivo no Figma.');
      setTimeout(() => setCopySuccess(null), 4000);
    } catch (err) {
      setError("Falha ao baixar SVG.");
    } finally {
      setIsPreparingFigma(false);
    }
  };

  // --- Auth Integration (Server-side Google + Supabase Sync) ---
  const fetchUser = useCallback(async () => {
    try {
      const res = await apiFetch('/api/auth/me');
      const ct = res.headers.get('content-type') || '';
      let userData: any = null;
      if (ct.includes('application/json')) {
        try {
          userData = await res.json();
        } catch (_) {
          setUser(null);
          setProfile(null);
          setUsage(null);
          setWallet(null);
          setUseApiForUsage(false);
          return;
        }
      } else {
        const text = await res.text();
        if (text.startsWith('<') || text.startsWith('<!')) {
          console.error("API retornou HTML em vez de JSON. Se o frontend está em outro domínio, configure VITE_API_URL no .env apontando para o backend (ex: http://localhost:3000).");
        }
        setUser(null);
        setProfile(null);
        setUsage(null);
        setWallet(null);
        setUseApiForUsage(false);
        return;
      }
      if (res.ok && userData === null) {
        setUser(null);
        setProfile(null);
        setUsage(null);
        setWallet(null);
        setUseApiForUsage(false);
        return;
      }
      if (res.ok) {
        setUser(userData);
        if (userData.profile) setProfile(userData.profile);
        if (userData.usage) {
          setUsage(userData.usage);
          setUseApiForUsage(true);
        } else setUseApiForUsage(false);
        if (userData.wallet) {
          setWallet(userData.wallet);
        } else if (userData.email) {
          const walletRes = await apiFetch('/api/wallet');
          if (walletRes.ok && walletRes.headers.get('content-type')?.includes('application/json')) {
            try {
              const walletData = await walletRes.json();
              setWallet(walletData);
            } catch (_) {}
          }
        }
      } else {
        setUser(null);
        setProfile(null);
        setUsage(null);
        setWallet(null);
        setUseApiForUsage(false);
      }
    } catch (err) {
      console.error("Failed to fetch user", err);
      setUser(null);
      setProfile(null);
      setUsage(null);
      setWallet(null);
      setUseApiForUsage(false);
    } finally {
      setIsAuthChecking(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    fetchUser();

    const handleMessage = (event: MessageEvent) => {
      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        if (event.data.sessionId) {
          localStorage.setItem('session_id', event.data.sessionId);
          sessionIdRef.current = event.data.sessionId;
        }
        fetchUser();
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [fetchUser]);

  // Sync profile/usage/wallet apenas para usuários Supabase Auth (profiles, user_usage, wallets).
  // Usuários Google: dados vêm do backend (user_usage, wallets) - não rodar sync.
  useEffect(() => {
    if (!user || !user.email) return;
    if (useApiForUsage) return; // Google: dados já vieram do /api/auth/me

    const isSupabaseAuthUser = user.id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(user.id));
    if (!isSupabaseAuthUser) return;

    const syncToSupabase = async () => {
      const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
      const isConfigured = supabaseUrl && !supabaseUrl.includes('placeholder-ignore');
      if (!isConfigured) return;

      try {
        const { data: profileData, error: profileError } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', user.id)
          .maybeSingle();

        if (profileError) throw profileError;
        if (profileData) setProfile(profileData);

        const { data: usageData, error: usageError } = await supabase
          .from('user_usage')
          .select('*')
          .eq('user_id', user.id)
          .maybeSingle();

        if (!usageError) {
          setUsage(usageData);
          setUseApiForUsage(false);
        }

        const { data: walletData, error: walletError } = await supabase
          .from('wallets')
          .select('*')
          .eq('user_id', user.id)
          .maybeSingle();

        if (!walletError) setWallet(walletData);
      } catch (err) {
        console.error('Supabase sync failed:', err);
      }
    };

    syncToSupabase();
  }, [user, useApiForUsage]);

  const handleLogin = async () => {
    setIsLoggingIn(true);
    setError(null);
    try {
      const currentOrigin = window.location.origin;
      const res = await fetch(`${API_BASE}/api/auth/google/url?origin=${encodeURIComponent(currentOrigin)}`, { credentials: 'include' });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.detail || data?.error || "Login com Google não configurado. Verifique GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET no servidor.");
        return;
      }
      const url = data?.url;
      if (!url) {
        setError("Resposta inválida do servidor.");
        return;
      }
      window.open(url, 'google_auth', 'width=600,height=700');
    } catch (err) {
      console.error("Failed to initiate login", err);
      setError("Falha ao iniciar o login com Google.");
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLoginEmail = async () => {
    if (!loginEmail.trim() || !loginPassword.trim()) {
      setError("Preencha email e senha.");
      return;
    }
    setIsLoggingIn(true);
    setError(null);
    try {
      const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
      const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_DEFAULT_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY;
      if (!supabaseUrl || !supabaseKey || supabaseUrl.includes('placeholder')) {
        setError("Supabase não configurado. Adicione VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_DEFAULT_KEY no .env");
        return;
      }
      if (loginMode === 'signup') {
        const { data, error } = await supabase.auth.signUp({
          email: loginEmail.trim(),
          password: loginPassword,
          options: { data: { full_name: loginName.trim() || loginEmail.split('@')[0] } }
        });
        if (error) {
          // 422: usuário já cadastrado → tentar login (não tentar se for erro de senha fraca)
          const msg = (error.message || '').toLowerCase();
          const isPasswordError = msg.includes('password') || msg.includes('weak') || msg.includes('characters');
          const isUserExists = msg.includes('already registered') || msg.includes('user already') || (error.status === 422 && !isPasswordError);
          if (isUserExists) {
            const signIn = await supabase.auth.signInWithPassword({ email: loginEmail.trim(), password: loginPassword });
            if (signIn.error) throw signIn.error;
            if (signIn.data.session) {
              const bridgeRes = await fetch(`${API_BASE}/api/auth/supabase-session`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ access_token: signIn.data.session.access_token }),
                credentials: 'include'
              });
              if (!bridgeRes.ok) throw new Error("Falha ao criar sessão");
              const { sessionId } = await bridgeRes.json();
              if (sessionId) {
                localStorage.setItem('session_id', sessionId);
                sessionIdRef.current = sessionId;
              }
              await fetchUser();
              setLoginEmail('');
              setLoginPassword('');
              setLoginName('');
            }
            setIsLoggingIn(false);
            return;
          }
          throw error;
        }
        if (data.user && !data.session) {
          setError("Cadastro realizado! Verifique seu email para confirmar a conta.");
          setLoginPassword('');
          setIsLoggingIn(false);
          return;
        }
        if (data.session) {
          const bridgeRes = await fetch(`${API_BASE}/api/auth/supabase-session`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ access_token: data.session.access_token }),
            credentials: 'include'
          });
          if (!bridgeRes.ok) throw new Error("Falha ao criar sessão");
          const { sessionId } = await bridgeRes.json();
          if (sessionId) {
            localStorage.setItem('session_id', sessionId);
            sessionIdRef.current = sessionId;
          }
          await fetchUser();
          setLoginEmail('');
          setLoginPassword('');
          setLoginName('');
        }
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: loginEmail.trim(),
          password: loginPassword
        });
        if (error) throw error;
        if (data.session) {
          const bridgeRes = await fetch(`${API_BASE}/api/auth/supabase-session`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ access_token: data.session.access_token }),
            credentials: 'include'
          });
          if (!bridgeRes.ok) throw new Error("Falha ao criar sessão");
          const { sessionId } = await bridgeRes.json();
          if (sessionId) {
            localStorage.setItem('session_id', sessionId);
            sessionIdRef.current = sessionId;
          }
          await fetchUser();
          setLoginEmail('');
          setLoginPassword('');
        }
      }
    } catch (err: any) {
      setError(err.message || "Falha no login. Verifique email e senha.");
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    try {
      try { await supabase.auth.signOut(); } catch (_) {}
      await apiFetch('/api/auth/logout', { method: 'POST' });
      setUser(null);
      setProfile(null);
      setUsage(null);
      setWallet(null);
      setUseApiForUsage(false);
      setIsHistoryPageOpen(false);
      sessionIdRef.current = null;
      localStorage.removeItem('session_id');
      setLoginEmail('');
      setLoginPassword('');
      setLoginName('');
    } catch (err) {
      console.error("Failed to logout", err);
    }
  };

  const CardPaymentForm = ({ publicKey, amount, userEmail, onSuccess, onValidationError, disabled }: {
    publicKey: string | null;
    amount: string;
    userEmail: string;
    onSuccess: (data: { token: string; payment_method_id: string; issuer_id?: string; installments?: number; identificationType?: string; identificationNumber?: string }) => void;
    onValidationError?: (msg: string) => void;
    disabled: boolean;
  }) => {
    const formRef = useRef<HTMLFormElement>(null);
    const onSuccessRef = useRef(onSuccess);
    const onValidationErrorRef = useRef(onValidationError);
    const [formId] = useState(() => 'mp-card-form-' + Date.now());
    onSuccessRef.current = onSuccess;
    onValidationErrorRef.current = onValidationError;

    // Garante amount com 2 decimais e valores nunca undefined (evita erro .replace no SDK)
    const safeAmount = Number(amount || 0).toFixed(2);
    const safeEmail = String(userEmail ?? '');

    useEffect(() => {
      if (!publicKey) return;
      const MercadoPago = (window as any).MercadoPago;
      if (!MercadoPago) return;
      const timer = setTimeout(() => {
        const formEl = document.getElementById(formId);
        if (!formEl) return;
        if ((window as any).__mpCardFormInit?.has(formId)) return;
        try {
          ((window as any).__mpCardFormInit ??= new Set()).add(formId);
          const mp = new MercadoPago(publicKey);
          const cardForm = mp.cardForm({
            amount: safeAmount,
            iframe: true,
            form: {
              id: formId,
              cardNumber: { id: formId + '-card-number', placeholder: 'Número do cartão' },
              expirationDate: { id: formId + '-expiry', placeholder: 'MM/YY' },
              securityCode: { id: formId + '-cvv', placeholder: 'CVV' },
              cardholderName: { id: formId + '-holder', placeholder: 'Nome no cartão' },
              issuer: { id: formId + '-issuer', placeholder: 'Banco emissor' },
              installments: { id: formId + '-installments', placeholder: 'Parcelas' },
              identificationType: { id: formId + '-doc-type', placeholder: 'Tipo de documento' },
              identificationNumber: { id: formId + '-doc-number', placeholder: 'CPF' },
              cardholderEmail: { id: formId + '-email', placeholder: 'E-mail' },
            },
            callbacks: {
              onFormMounted: (err: any) => { if (err) console.warn('CardForm mount:', err); },
              onError: (err: any) => {
                console.warn('CardForm error:', err);
                const cb = onValidationErrorRef.current;
                if (!cb) return;
                const first = Array.isArray(err) ? err[0] : err;
                const d = first?.data ?? first;
                const msgs = Array.isArray(d?.errorMessages) ? d.errorMessages : [];
                const field = d?.field;
                const fieldLabel = field === 'expirationDate' ? 'Data de validade' : field === 'cardNumber' ? 'Número do cartão' : field === 'securityCode' ? 'CVV' : field || 'cartão';
                const txt = msgs.length
                  ? `${fieldLabel}: ${msgs.join(', ')}`
                  : first?.message || first?.cause
                    ? String(first.message || first.cause)
                    : `Não foi possível criar o token. Verifique os dados (número, validade MM/AA, CVV, nome, CPF). Use credenciais de teste (chave TEST-...) para cartões de teste.`;
                cb(txt);
              },
              onSubmit: (e: Event) => {
                e.preventDefault();
                if (disabled) return;
                const data = cardForm.getCardFormData();
                if (data.token) {
                  onSuccessRef.current({
                    token: data.token,
                    payment_method_id: data.paymentMethodId,
                    issuer_id: data.issuerId,
                    installments: Number(data.installments) || 1,
                    identificationType: data.identificationType,
                    identificationNumber: data.identificationNumber,
                  });
                }
              },
            },
          });
        } catch (err) {
          console.error('CardForm init:', err);
        }
      }, 250);
      return () => clearTimeout(timer);
    }, [publicKey, safeAmount, formId]);

    if (!publicKey) {
      return (
        <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-400 text-sm">
          Mercado Pago não configurado. Configure as credenciais no painel.
        </div>
      );
    }

    return (
      <form id={formId} className="space-y-4 max-w-md" ref={formRef}>
        <style>{`
          #${formId} input, #${formId} select { color: #f4f4f5 !important; background-color: transparent !important; border: none !important; outline: none !important; }
          #${formId} input::placeholder { color: #71717a !important; }
          [id^="${formId}-card-number"], [id^="${formId}-expiry"], [id^="${formId}-cvv"] { display: block !important; min-height: 44px !important; width: 100% !important; pointer-events: auto !important; }
          [id^="${formId}-card-number"] iframe, [id^="${formId}-expiry"] iframe, [id^="${formId}-cvv"] iframe { width: 100% !important; min-height: 44px !important; display: block !important; pointer-events: auto !important; }
        `}</style>
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2">
            <label className="block text-xs font-bold text-zinc-400 uppercase tracking-wider mb-1">Número do cartão</label>
            <div id={formId + '-card-number'} className="min-h-[44px] w-full px-3 py-2 rounded-lg bg-zinc-800/90 border border-zinc-600/50" />
          </div>
          <div>
            <label className="block text-xs font-bold text-zinc-400 uppercase tracking-wider mb-1">Validade</label>
            <div id={formId + '-expiry'} className="min-h-[44px] w-full px-3 py-2 rounded-lg bg-zinc-800/90 border border-zinc-600/50" />
            <p className="mt-1 text-[10px] text-zinc-500">Formato: MM/AA (ex: 11/30)</p>
          </div>
          <div>
            <label className="block text-xs font-bold text-zinc-400 uppercase tracking-wider mb-1">CVV</label>
            <div id={formId + '-cvv'} className="min-h-[44px] w-full px-3 py-2 rounded-lg bg-zinc-800/90 border border-zinc-600/50" />
          </div>
          <div className="col-span-2">
            <label className="block text-xs font-bold text-zinc-400 uppercase tracking-wider mb-1">Nome no cartão</label>
            <input id={formId + '-holder'} type="text" placeholder="Como está no cartão" className="w-full h-11 px-3 rounded-lg bg-zinc-800/90 border border-zinc-600/50 text-zinc-100 placeholder-zinc-500 focus:border-emerald-500/50 focus:ring-1 focus:ring-emerald-500/30" />
          </div>
          <div>
            <label className="block text-xs font-bold text-zinc-400 uppercase tracking-wider mb-1">CPF</label>
            <input id={formId + '-doc-number'} type="text" placeholder="000.000.000-00" className="w-full h-11 px-3 rounded-lg bg-zinc-800/90 border border-zinc-600/50 text-zinc-100 placeholder-zinc-500 focus:border-emerald-500/50 focus:ring-1 focus:ring-emerald-500/30" />
          </div>
          <div>
            <label className="block text-xs font-bold text-zinc-400 uppercase tracking-wider mb-1">Parcelas</label>
            <select id={formId + '-installments'} className="w-full h-11 px-3 rounded-lg bg-zinc-800/90 border border-zinc-600/50 text-zinc-100 focus:border-emerald-500/50 focus:ring-1 focus:ring-emerald-500/30" />
          </div>
        </div>
        <input id={formId + '-email'} type="hidden" value={safeEmail} />
        <select id={formId + '-doc-type'} className="hidden" defaultValue="CPF">
          <option value="CPF">CPF</option>
        </select>
        <select id={formId + '-issuer'} className="hidden" />
        <button type="submit" disabled={disabled} className="w-full py-4 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 font-bold rounded-2xl transition-all active:scale-95">
          {disabled ? 'Processando...' : 'Pagar com cartão'}
        </button>
      </form>
    );
  };

  useEffect(() => {
    if (isPlansPageOpen) {
      apiFetch('/api/packages').then(r => r.ok && r.json()).then(d => Array.isArray(d) && setPackages(d));
      apiFetch('/api/payment/public-key').then(r => r.ok && r.json()).then(d => d?.publicKey && setMpPublicKey(d.publicKey));
      setPaymentMethodTab('pix');
      try {
        const stored = localStorage.getItem(PENDING_PIX_KEY);
        setPendingPixId(stored);
      } catch (_) {}
    }
  }, [isPlansPageOpen, apiFetch]);

  const [pendingPixId, setPendingPixId] = useState<string | null>(() => {
    try { return localStorage.getItem(PENDING_PIX_KEY); } catch { return null; }
  });
  const [isCancellingPix, setIsCancellingPix] = useState(false);

  const handlePayPix = async () => {
    if (!selectedPackage || !user) return;
    setPaymentProcessing(true);
    setPaymentPixQr(null);
    setPixPaymentId(null);
    setPixPollingStatus('waiting');
    setError(null);
    try {
      const res = await apiFetch('/api/payment/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify((selectedPackage.id === 'custom' || selectedPackage.slug === 'custom')
          ? { custom_amount: selectedPackage.price_brl, payment_method: 'pix' }
          : { package_id: selectedPackage.id, package_slug: selectedPackage.slug, payment_method: 'pix' }
        )
      });
      const data = await res.json();
      if (res.ok && data.success) {
        if (data.status === 'approved') {
          try { localStorage.removeItem(PENDING_PIX_KEY); } catch (_) {}
          setPendingPixId(null);
          fetchUser();
          setPaymentResult({ success: true, message: 'Pagamento aprovado! Seus tokens foram creditados.' });
          setPaymentView('confirmation');
        } else if (data.qr_code) {
          setPaymentPixQr({ qr_code: data.qr_code, qr_code_base64: data.qr_code_base64 });
          setPixPaymentId(String(data.payment_id));
          try { localStorage.setItem(PENDING_PIX_KEY, String(data.payment_id)); } catch (_) {}
          setPendingPixId(String(data.payment_id));
        } else {
          setPaymentResult({ success: true, message: 'Pix em processamento. Aguardando confirmação.' });
          setPaymentView('confirmation');
        }
      } else {
        setPaymentResult({ success: false, message: data?.error || 'Falha ao criar pagamento' });
        setPaymentView('confirmation');
      }
    } catch (e) {
      setPaymentResult({ success: false, message: 'Falha ao processar. Tente novamente.' });
      setPaymentView('confirmation');
    } finally {
      setPaymentProcessing(false);
    }
  };

  const handleCancelPendingPix = async () => {
    const id = pendingPixId || (typeof localStorage !== 'undefined' ? localStorage.getItem(PENDING_PIX_KEY) : null);
    if (!id) return;
    setIsCancellingPix(true);
    setError(null);
    try {
      const res = await apiFetch('/api/payment/cancel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ payment_id: id })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success !== false) {
        try { localStorage.removeItem(PENDING_PIX_KEY); } catch (_) {}
        setPendingPixId(null);
        setPixPaymentId(null);
        setPaymentPixQr(null);
      } else {
        setError(data?.error || 'Não foi possível cancelar o pagamento.');
      }
    } catch (e) {
      setError('Falha ao cancelar. Tente novamente.');
    } finally {
      setIsCancellingPix(false);
    }
  };

  // Polling automático do PIX: verifica a cada 5s enquanto QR code estiver visível
  useEffect(() => {
    if (!pixPaymentId || !paymentPixQr) return;
    let active = true;
    const poll = async () => {
      try {
        const res = await apiFetch(`/api/payment/status/${pixPaymentId}`);
        if (!res.ok || !active) return;
        const data = await res.json();
        if (data.status === 'approved') {
          active = false;
          try { localStorage.removeItem(PENDING_PIX_KEY); } catch (_) {}
          setPendingPixId(null);
          setPixPollingStatus('confirmed');
          setPaymentPixQr(null);
          setPixPaymentId(null);
          fetchUser();
          setPaymentResult({ success: true, message: 'Pix confirmado! Seus tokens foram creditados.' });
          setPaymentView('confirmation');
        }
      } catch (_) {}
    };
    poll();
    const interval = setInterval(poll, 5000);
    return () => { active = false; clearInterval(interval); };
  }, [pixPaymentId, paymentPixQr]);

  const handlePayCard = async (cardData: { token: string; payment_method_id: string; issuer_id?: string; installments?: number; identificationType?: string; identificationNumber?: string }) => {
    if (!selectedPackage || !user) return;
    setPaymentProcessing(true);
    setError(null);
    try {
      const res = await apiFetch('/api/payment/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...((selectedPackage.id === 'custom' || selectedPackage.slug === 'custom')
            ? { custom_amount: selectedPackage.price_brl }
            : { package_id: selectedPackage.id, package_slug: selectedPackage.slug }),
          payment_method: 'card',
          card_token: cardData.token,
          payment_method_id: cardData.payment_method_id,
          issuer_id: cardData.issuer_id,
          installments: cardData.installments || 1,
          payer_identification_type: cardData.identificationType,
          payer_identification_number: cardData.identificationNumber
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        if (data.status === 'approved' || data.wallet_updated) {
          fetchUser();
          setPaymentResult({ success: true, message: 'Pagamento aprovado! Seus tokens foram creditados.' });
          setPaymentView('confirmation');
        } else {
          setPaymentResult({ success: true, message: 'Pagamento em processamento. Seus tokens serão creditados em breve.' });
          setPaymentView('confirmation');
        }
      } else {
        setPaymentResult({ success: false, message: data?.error || 'Falha no pagamento' });
        setPaymentView('confirmation');
      }
    } catch (e) {
      setPaymentResult({ success: false, message: 'Falha ao processar.' });
      setPaymentView('confirmation');
    } finally {
      setPaymentProcessing(false);
    }
  };

  const PlansPage = () => (
    <AnimatePresence>
      {isPlansPageOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[200] flex flex-col bg-[#050505]"
        >
          <nav className="border-b border-white/5 bg-black/50 backdrop-blur-md px-6 h-16 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 bg-gradient-to-tr from-blue-500 to-purple-600 rounded-xl flex items-center justify-center">
                <Zap className="w-4 h-4" />
              </div>
              <div className="flex items-center gap-3 text-blue-400">
                <CreditCard className="w-5 h-5" />
                <h3 className="text-lg font-bold">Planos</h3>
              </div>
            </div>
            <button
              onClick={() => { setIsPlansPageOpen(false); clearCart(); }}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-white/5 border border-white/10 text-zinc-400 hover:text-white hover:bg-white/10 transition-all text-sm font-medium"
            >
              <ArrowRight className="w-4 h-4 rotate-180" />
              Sair
            </button>
          </nav>

          <div className="flex-1 overflow-y-auto p-8 max-w-6xl mx-auto w-full custom-scrollbar">
            <div className="space-y-8">
              <div>
                <h2 className="text-3xl font-bold tracking-tight mb-2">
                  {paymentView === 'packages' ? 'Escolha seu pacote' : 'Confirmar pagamento'}
                </h2>
                <p className="text-zinc-400">
                  {paymentView === 'packages' ? 'Mais tokens, mais designs. Pagamento seguro via Mercado Pago.' : 'Finalize o pagamento para receber seus tokens.'}
                </p>
              </div>

              {paymentView === 'confirmation' ? (
                <div className="max-w-md mx-auto py-12 text-center space-y-6">
                  <motion.div
                    initial={{ scale: 0.8, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    className={`w-24 h-24 mx-auto rounded-full flex items-center justify-center ${paymentResult?.success !== false ? 'bg-emerald-500/20' : 'bg-red-500/20'}`}
                  >
                    {paymentResult?.success !== false ? (
                      <CheckCircle2 className="w-12 h-12 text-emerald-500" />
                    ) : (
                      <XCircle className="w-12 h-12 text-red-500" />
                    )}
                  </motion.div>
                  <div>
                    <h3 className={`text-2xl font-bold mb-2 ${paymentResult?.success !== false ? 'text-emerald-400' : 'text-red-400'}`}>
                      {paymentResult?.success !== false ? 'Pagamento realizado!' : 'Falha no pagamento'}
                    </h3>
                    <p className="text-zinc-400">
                      {paymentResult?.message || (paymentResult?.success !== false ? 'Seus tokens foram creditados com sucesso.' : 'Ocorreu um erro ao processar o pagamento.')}
                    </p>
                  </div>
                  <button
                    onClick={() => { setIsPlansPageOpen(false); clearCart(); }}
                    className="inline-flex items-center gap-2 px-8 py-4 bg-emerald-600 hover:bg-emerald-500 font-bold rounded-2xl transition-all active:scale-95"
                  >
                    <Home className="w-5 h-5" />
                    Ir para início
                  </button>
                </div>
              ) : paymentView === 'packages' ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                  {(packages.length ? packages : [
                    { id: '1', name: 'Standard', slug: 'standard', price_brl: 29.9, tokens_included: 3000, features: ['3.000 tokens', '~6 designs'], is_popular: false },
                    { id: '2', name: 'Premium', slug: 'premium', price_brl: 59.9, tokens_included: 8000, features: ['8.000 tokens', '~16 designs', 'Melhor custo/token'], is_popular: true },
                    { id: '3', name: 'Ultimate', slug: 'ultimate', price_brl: 99.9, tokens_included: 15000, features: ['15.000 tokens', '~30 designs'], is_popular: false },
                  ]).map((pkg) => (
                    <button
                      key={pkg.id}
                      onClick={() => {
                        if (!user) { setError('Faça login para comprar pacotes.'); return; }
                        setSelectedPackage(pkg); setPaymentView('checkout'); setPaymentPixQr(null);
                      }}
                      className={`relative p-6 rounded-3xl border-2 text-left transition-all hover:scale-[1.02] ${
                        pkg.is_popular
                          ? 'border-emerald-500/60 bg-gradient-to-b from-emerald-500/10 to-transparent shadow-lg shadow-emerald-500/10'
                          : 'border-white/10 bg-white/5 hover:border-white/20'
                      }`}
                    >
                      {pkg.is_popular && (
                        <div className="absolute -top-2 left-1/2 -translate-x-1/2 px-3 py-1 bg-emerald-500 text-[10px] font-bold uppercase tracking-widest rounded-full text-black">
                          Mais Popular
                        </div>
                      )}
                      <p className="text-sm font-bold text-zinc-500 uppercase tracking-widest mb-2">{pkg.name}</p>
                      <div className="border-b border-white/10 pb-4 mb-4">
                        <span className="text-4xl font-bold">R$ {(pkg.price_brl ?? 0).toFixed(2).replace('.', ',')}</span>
                      </div>
                      <ul className="space-y-2 text-sm text-zinc-300">
                        {(Array.isArray(pkg.features) ? pkg.features : []).map((f: string, i: number) => (
                          <li key={i} className="flex items-center gap-2">
                            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                            {f}
                          </li>
                        ))}
                      </ul>
                      <div className="mt-6 py-3 px-4 rounded-xl bg-white/5 text-center font-bold text-sm">
                        Começar agora
                      </div>
                    </button>
                  ))}

                  {/* Plano Personalizado */}
                  <div className="relative p-6 rounded-3xl border-2 border-dashed border-white/20 bg-white/5 flex flex-col min-w-0 overflow-hidden">
                    <p className="text-sm font-bold text-zinc-500 uppercase tracking-widest mb-2">Personalizado</p>
                    <p className="text-xs text-zinc-500 mb-4">Escolha o valor que quiser (mín. R$ 1,00)</p>
                    <div className="flex items-center gap-2 mb-3 min-w-0">
                      <span className="text-zinc-400 font-bold text-lg shrink-0">R$</span>
                      <input
                        type="number"
                        min={1}
                        step={0.01}
                        placeholder="0,00"
                        value={customAmount}
                        onChange={(e) => setCustomAmount(e.target.value)}
                        onClick={(e) => e.stopPropagation()}
                        className="flex-1 min-w-0 w-0 bg-transparent border-b border-white/20 focus:border-emerald-500 outline-none text-2xl font-bold py-1 text-white placeholder-zinc-600 transition-colors"
                      />
                    </div>
                    {customAmount && Number(customAmount) >= 1 ? (
                      <div className="flex items-center gap-2 mb-4 text-emerald-400 text-sm font-semibold">
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        {Math.floor(Number(customAmount) * 100).toLocaleString('pt-BR')} tokens
                      </div>
                    ) : (
                      <div className="mb-4 text-zinc-600 text-sm">
                        Digite um valor para ver os tokens
                      </div>
                    )}
                    <div className="mt-auto">
                      <button
                        disabled={!customAmount || Number(customAmount) < 1}
                        onClick={() => {
                          if (!user) { setError('Faça login para comprar pacotes.'); return; }
                          const amt = Math.round(Number(customAmount) * 100) / 100;
                          setSelectedPackage({
                            id: 'custom',
                            name: 'Personalizado',
                            slug: 'custom',
                            price_brl: amt,
                            tokens_included: Math.floor(amt * 100),
                            features: [`${Math.floor(amt * 100).toLocaleString('pt-BR')} tokens`],
                            is_popular: false,
                          });
                          setPaymentView('checkout');
                          setPaymentPixQr(null);
                        }}
                        className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-white/10 disabled:text-zinc-600 disabled:cursor-not-allowed text-center font-bold text-sm transition-all"
                      >
                        Continuar
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-6">
                  <div className="p-6 rounded-2xl bg-white/5 border border-white/10">
                    <div className="flex justify-between items-center mb-4">
                      <div>
                        <p className="text-lg font-bold">{selectedPackage?.name}</p>
                        <p className="text-2xl font-bold text-emerald-400">{selectedPackage?.tokens_included?.toLocaleString()} tokens</p>
                      </div>
                      <p className="text-2xl font-bold">R$ {(selectedPackage?.price_brl ?? 0).toFixed(2).replace('.', ',')}</p>
                    </div>
                    <button
                      onClick={() => { clearCart(); }}
                      className="text-sm text-zinc-500 hover:text-white"
                    >
                      ← Trocar pacote
                    </button>
                  </div>

                  {paymentPixQr ? (
                    <div className="p-6 rounded-2xl bg-white/5 border border-white/10 text-center space-y-4">
                      <p className="font-bold">Escaneie o QR Code ou copie o código Pix</p>
                      {paymentPixQr.qr_code_base64 && (
                        <img src={`data:image/png;base64,${paymentPixQr.qr_code_base64}`} alt="Pix QR" className="mx-auto w-48 h-48" />
                      )}
                      <button
                        onClick={() => navigator.clipboard.writeText(paymentPixQr.qr_code).then(() => setCopySuccess('Código copiado!'))}
                        className="w-full px-3 py-2 rounded-lg bg-zinc-800 border border-zinc-700 text-xs text-zinc-400 font-mono break-all text-left hover:bg-zinc-700 transition-colors"
                      >
                        {paymentPixQr.qr_code}
                      </button>
                      <div className="flex items-center justify-center gap-2 text-sm text-zinc-400">
                        <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                        Aguardando confirmação do pagamento...
                      </div>
                      <p className="text-xs text-zinc-500">Seus tokens serão creditados automaticamente assim que o Pix for confirmado.</p>
                      <button
                        onClick={handleCancelPendingPix}
                        disabled={isCancellingPix}
                        className="text-sm text-zinc-500 hover:text-amber-400 transition-colors"
                      >
                        {isCancellingPix ? 'Cancelando...' : 'Cancelar este pagamento e gerar novo QR'}
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {(pendingPixId || (typeof localStorage !== 'undefined' && localStorage.getItem(PENDING_PIX_KEY))) && (
                        <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30">
                          <p className="text-sm font-medium text-amber-200 mb-3">
                            Existe um pagamento PIX que não foi processado. Deseja cancelar e iniciar um novo?
                          </p>
                          <button
                            onClick={handleCancelPendingPix}
                            disabled={isCancellingPix}
                            className="px-4 py-2 bg-amber-600 hover:bg-amber-500 disabled:opacity-50 rounded-xl text-sm font-bold transition-all"
                          >
                            {isCancellingPix ? 'Cancelando...' : 'Cancelar pagamento e iniciar novo'}
                          </button>
                        </div>
                      )}
                      {error && (
                        <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm flex items-center justify-between">
                          <span>{error}</span>
                          <button onClick={() => setError(null)} className="p-1 hover:bg-red-500/20 rounded">
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                      <div className="flex items-center gap-3 p-4 rounded-2xl bg-zinc-800/50 border border-white/5">
                        <LucideIcons.CreditCard className="w-10 h-10 text-emerald-400" />
                        <div>
                          <p className="font-bold">Pagamento Seguro</p>
                          <p className="text-xs text-zinc-500">Processado via Mercado Pago (Pix ou Cartão)</p>
                        </div>
                      </div>
                      <div className="flex gap-2 p-1 rounded-xl bg-white/5 border border-white/5">
                        <button
                          onClick={() => { setPaymentMethodTab('pix'); setError(null); }}
                          className={`flex-1 py-2.5 rounded-lg font-bold text-sm transition-all ${paymentMethodTab === 'pix' ? 'bg-emerald-600 text-white' : 'text-zinc-400 hover:text-white'}`}
                        >
                          Pix
                        </button>
                        <button
                          onClick={() => { setPaymentMethodTab('card'); setError(null); }}
                          className={`flex-1 py-2.5 rounded-lg font-bold text-sm transition-all ${paymentMethodTab === 'card' ? 'bg-emerald-600 text-white' : 'text-zinc-400 hover:text-white'}`}
                        >
                          Cartão
                        </button>
                      </div>
                      {paymentMethodTab === 'pix' ? (
                        <button
                          onClick={handlePayPix}
                          disabled={paymentProcessing || !!(pendingPixId || (typeof localStorage !== 'undefined' && localStorage.getItem(PENDING_PIX_KEY)))}
                          className="w-full py-4 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 font-bold rounded-2xl transition-all active:scale-95"
                          title={pendingPixId ? 'Cancele o pagamento pendente antes de gerar um novo' : undefined}
                        >
                          {paymentProcessing ? 'Processando...' : 'Pagar com Pix'}
                        </button>
                      ) : (
                        <CardPaymentForm
                          publicKey={mpPublicKey}
                          amount={Number(selectedPackage?.price_brl ?? 0).toFixed(2)}
                          userEmail={user?.email ?? ''}
                          onSuccess={handlePayCard}
                          onValidationError={(msg) => setError(msg)}
                          disabled={paymentProcessing}
                        />
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  // --- Image Handling ---
  const handleImageFile = (file: File) => {
    if (file && file.type.startsWith('image/')) {
      setError(null);
      const reader = new FileReader();
      reader.onload = (f) => {
        setImage(f.target?.result as string);
        setCurrentStep(1);
      };
      reader.readAsDataURL(file);
    }
  };

  const onImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleImageFile(file);
  };

  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      // Allow pasting if we are on the upload step or if we want to replace the image
      if (currentStep > 1 && currentStep !== 0) return; 

      const items = e.clipboardData?.items;
      if (items) {
        for (let i = 0; i < items.length; i++) {
          if (items[i].type.indexOf('image') !== -1) {
            const file = items[i].getAsFile();
            if (file) {
              handleImageFile(file);
              break;
            }
          }
        }
      }
    };

    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [currentStep]);

  // --- AI Analysis ---
  const runAnalysis = async () => {
    if (!image && !videoUrl) return;

    // Check for API Key before starting
    let geminiEngine = aiEngines.find(e => e.name === 'Nano Bananas Gemini' && e.is_active === 1);
    let trimmedUserKey = (userGeminiKey || '').trim();
    let trimmedEngineKey = (geminiEngine?.api_key || '').trim();
    const trimmedEnvKey = (process.env.GEMINI_API_KEY || '').trim();

    let effectiveApiKey = trimmedUserKey || trimmedEngineKey || trimmedEnvKey;
    if (effectiveApiKey === 'undefined' || effectiveApiKey === 'null') effectiveApiKey = '';

    // Se não tem chave, refetch settings e ai-engines (admin pode ter salvo a chave global)
    if (!effectiveApiKey && user) {
      try {
        const [settingsRes, enginesRes] = await Promise.all([
          apiFetch(`/api/settings?email=${user.email}`),
          apiFetch('/api/ai-engines')
        ]);
        if (settingsRes.ok) {
          const data = await settingsRes.json();
          const gKey = (data.gemini_api_key || '').trim();
          if (gKey) {
            setUserGeminiKey(gKey);
            localStorage.setItem('gemini_api_key', gKey);
            effectiveApiKey = gKey;
            trimmedUserKey = gKey;
          }
        }
        if (!effectiveApiKey && enginesRes.ok) {
          const engines = await enginesRes.json();
          setAiEngines(engines);
          geminiEngine = engines.find((e: any) => e.name === 'Nano Bananas Gemini' && e.is_active === 1);
          trimmedEngineKey = (geminiEngine?.api_key || '').trim();
          effectiveApiKey = trimmedEngineKey || effectiveApiKey;
        }
      } catch (_) { /* ignora */ }
    }

    if (effectiveApiKey === 'undefined' || effectiveApiKey === 'null') effectiveApiKey = '';

    const keySource = trimmedUserKey ? 'Chave Pessoal' : (trimmedEngineKey ? 'Chave Global (Sistema)' : 'Chave de Emergência (Env)');
    const maskedKey = effectiveApiKey ? `${effectiveApiKey.substring(0, 6)}...${effectiveApiKey.substring(effectiveApiKey.length - 4)}` : 'NENHUMA';

    if (!effectiveApiKey) {
      setError("Nenhuma chave de API configurada. Você pode adicionar sua própria chave Gemini nas Configurações para usar o sistema.");
      setIsAnalyzing(false);
      setIsPreparingAnalysis(false);
      return;
    }

    setIsAnalyzing(true);
    setError(null);

    // --- Verificação de saldo e tokens antes de gerar (mín. R$ 7 ≈ taxa R$ 6 + tokens) ---
    if (user && wallet) {
      const balanceBRL = Number(wallet.balance ?? 0);
      const tokensBal = Math.floor(Number(wallet.tokens_balance ?? 0));
      if (balanceBRL < 7) {
        setError("Saldo insuficiente. Recarregue para continuar.");
        setIsAnalyzing(false);
        setIsPreparingAnalysis(false);
        setIsPlansPageOpen(true);
        return;
      }
      if (tokensBal < 500) {
        setError("Tokens insuficientes. Recarregue para continuar.");
        setIsAnalyzing(false);
        setIsPreparingAnalysis(false);
        setIsPlansPageOpen(true);
        return;
      }
    }

    setImageLoadingStatus({});
    setCurrentLayoutId(null);
    const initialAudit = [
      { engine: 'Sistema', status: 'info', message: `Iniciando análise com ${keySource} (${maskedKey})`, timestamp: new Date().toISOString(), type: 'info' },
      { engine: 'Gemini (Estrutura)', status: 'success', timestamp: new Date().toISOString(), type: 'structure' }
    ];
    
    if (!geminiEngine) {
      initialAudit.push({ engine: 'Sistema', status: 'warning', message: 'Aviso: Motor global não encontrado na lista.', timestamp: new Date().toISOString(), type: 'info' });
    }
    setAuditLog(initialAudit);
    
    try {
      // Fetch RAG context
      let ragContext = "";
      try {
        const ragRes = await apiFetch('/api/rag/examples');
        if (ragRes.ok) {
          const examples = await ragRes.json();
          ragContext = `
            PREVIOUS SUCCESSFUL SVG STRATEGIES:
            ${examples.excellent.map((e: any) => e.structure_json).join('\n')}
          `;
        }
      } catch (e) {
        console.warn("Could not fetch RAG context", e);
      }

      let svg: string = "";
      let usedEngine = "Gemini 3 Flash";

      // Re-instantiate to ensure latest key is used (effectiveApiKey já validado no início)
        let currentApiKey = effectiveApiKey;
        
        if (!currentApiKey) {
          throw new Error("Chave de API não encontrada. Por favor, adicione sua chave Gemini nas Configurações.");
        }

        const ai = new GoogleGenAI({ apiKey: currentApiKey });
        
        let contents: any;
        let systemInstruction = `You are a world-class UI engineer and SVG expert. Your task is to analyze UI content and produce a PERFECT, high-fidelity SVG that can be imported into Figma. You must identify every detail: colors, rounded corners, icons, images, font weights, and complex nested layouts.

DESIGN PRINCIPLES & HEURISTICS (MANDATORY):
1. NIELSEN'S HEURISTICS:
   - Visibility of system status.
   - Match between system and the real world.
   - User control and freedom.
   - Consistency and standards.
   - Error prevention.
   - Recognition rather than recall.
   - Flexibility and efficiency of use.
   - Aesthetic and minimalist design.
   - Help users recognize, diagnose, and recover from errors.
   - Help and documentation.
2. DON NORMAN'S PRINCIPLES:
   - Affordance: The design must suggest its function.
   - Signifiers: Use clear indicators for where actions should occur.
   - Mapping: The relationship between controls and their effects should be intuitive.
   - Feedback: Provide immediate and clear information about the results of an action.
   - Constraints: Limit the possible actions to prevent errors.
   - Conceptual Model: The design should help the user form a mental model of how it works.

3. DESIGN RULES (from design_rules.json - STRICTLY APPLY):
   Follow this pipeline and rules when analyzing and generating the SVG:
   ${JSON.stringify(designRules, null, 2)}
   - ANALYSIS PIPELINE: Execute the steps in order: detect_canvas_bounds → identify_major_layout_regions → detect_components → group_by_proximity → detect_text_hierarchy → detect_images_and_backgrounds → detect_colors_and_styles → apply_autolayout → generate_figma_structure.
   - Apply canvas_rules, layout_rules, component_detection, typography_rules, color_rules, image_rules, effects_rules, autolayout_rules, responsive_rules, and figma_output_rules as specified above.

${skipRealisticImagesRef.current ? `IMAGE POLICY (STRICT - NO REALISTIC IMAGES):
- DO NOT generate or request realistic images, photos of people, objects, places, or landscapes.
- USE simple geometric placeholders, abstract patterns, or solid color blocks for all image areas.
- The 'type' in the image-proxy URL MUST be 'mockup' or 'illustration' (never 'realistic').
- If an image is needed, use a very simple abstract icon or a placeholder with a label like "Image Placeholder".` : `IMAGE POLICY:
- MANDATORY: You must ensure every image area is filled with a photorealistic image.
- Even if the original UI uses abstract graphics or placeholders, you should prefer generating high-quality realistic photos (people, objects, nature, architecture) to make the design feel premium and complete.
- Never leave empty spaces or generic placeholders.`}

REPLICATION & CORRECTION POLICY:
- REPLICATE the provided design as closely as possible.
- CORRECT any design flaws that violate the heuristics and principles above (e.g., poor contrast, inconsistent spacing, unclear buttons).
- TYPOGRAPHY: Identify font family, size, weight, and spacing. Replicate them precisely to maintain perfect hierarchy. If the original design has poor hierarchy, adjust it slightly to follow best practices while staying true to the brand.
- NO BLUR/EMBAÇADO: DO NOT add feGaussianBlur, backdrop-filter, frosted glass, or any blur effect to components unless the reference image EXPLICITLY shows that effect. Only replicate blur when it is clearly visible in the source.

ICON POLICY:
- DO NOT RECREATE ICONS from scratch using basic paths if they look like standard library icons.
- IDENTIFY the icon style (outlined, filled, two-tone) and type.
- USE Ant Design Icons (antd) as the default library.
- USE Google Search to find the exact SVG paths for the identified icons if you don't have them in your knowledge base.
- If the design requires a very different style, search for a compatible icon library online and use its paths.
- Ensure icons are clean, professional, and consistent with the design's aesthetic.`;
      let tools: any[] = [{ googleSearch: {} }];

      const userRules = persistentRules ? `\n\nADDITIONAL USER-DEFINED RULES (STRICTLY FOLLOW):\n${persistentRules}` : "";

      const pollinationsEngine = aiEngines.find(e => e.name === 'Pollinations.ai');
      // PRIORITIZE USER KEY for Pollinations and TRIM it
      let effectiveKey = (userPollinationsKey || pollinationsEngine?.api_key || '').trim();
      if (effectiveKey === 'undefined' || effectiveKey === 'null') effectiveKey = '';
      const keyParam = effectiveKey ? `&key=${effectiveKey}` : '';

      if (videoUrl) {
        tools = [{ urlContext: {} }];
        contents = {
          parts: [
            { text: `Analyze the video at this URL: ${videoUrl}. 
              
              This is a video that may contain MULTIPLE screens or states. 
              Your goal is to reconstruct ALL distinct screens found in the video.
              
              OUTPUT REQUIREMENTS:
              1. Generate a single SVG containing ALL screens.
              2. Group each screen into a large <g> tag (e.g., <g id="Screen-1-Home">, <g id="Screen-2-Checkout">).
              3. Arrange the screens side-by-side or in a grid within the SVG.
              4. For each screen, maintain high fidelity: colors, rounded corners, icons (using Ant Design Icons as default), and text.
              5. Use <g> tags within each screen to group elements (Header, Hero, etc.).
              6. ICONS: Do not recreate icons manually. Identify the icon, search for its Ant Design equivalent (or another compatible library if the style differs significantly), and use the official SVG path.
              7. ${skipRealisticImagesRef.current ? 'IMAGE POLICY (NO REALISTIC IMAGES): Every image area MUST contain a simple abstract placeholder or mockup graphic. DO NOT use realistic photos.' : 'MANDATORY REALISTIC IMAGES & BACKGROUNDS: Every image area, including BACKGROUNDS, MUST contain a photorealistic image.'}
                 - Identify background images even if they have gradients, transparency, or filters (blur, darkening, color overlays) on top.
                 - REPLICATE EFFECTS: Use SVG <defs> for gradients and filters. Use overlapping <rect> tags with opacity for color overlays. DO NOT add feGaussianBlur, backdrop-filter, or frosted/glass effects unless they EXPLICITLY exist in the reference image.
                 - If the exact background cannot be identified, generate an EQUIVALENT ${skipRealisticImagesRef.current ? 'abstract' : 'realistic'} image that maintains the same visual intent.
                 - The 'id' of the <image> MUST be a detailed English prompt.
                 - The 'href' MUST be: '/api/image-proxy?prompt=[detailed_prompt_from_id]&width=[width]&height=[height]&type=[CHOOSE: ${skipRealisticImagesRef.current ? 'illustration, or mockup' : 'realistic, illustration, or mockup'}]${keyParam}'.
                  - EXTREMELY IMPORTANT: ${skipRealisticImagesRef.current ? "Choose 'illustration' for icons or drawings. Choose 'mockup' for UI elements. NEVER choose 'realistic'." : "MANDATORY for people: ANY image with people, faces, portraits, human figures, or photographs of persons MUST use type='realistic'. Also use 'realistic' for objects, landscapes, and backgrounds. Use 'illustration' only for icons/drawings. Use 'mockup' only for UI elements."}
              7. Use 'Inter' as the primary font-family.
              
              CRITICAL:
              - If the video shows a flow, capture the key states.
              - The final SVG must be a "master component" containing all screens.
              - Return ONLY the raw <svg>...</svg> code.
              
              ${userRules}
              
              ${ragContext}` }
          ]
        };
      } else if (image) {
        const base64Data = image.split(',')[1];
        contents = [
          {
            parts: [
              { text: `
                Transform this UI screenshot into a high-fidelity, componentized SVG for Figma.
                Your goal is PERFECT visual fidelity and structural organization.
                
                CRITICAL INSTRUCTIONS:
                1. ANALYZE EVERY PIXEL: Do not just return a background. Identify every button, text block, icon, and image.
                2. COMPONENT STRUCTURE: Use <g> tags to group related elements logically (e.g., <g id="Navbar">, <g id="Hero-Section">, <g id="Feature-Card-1">).
                3. FIGMA COMPATIBILITY: Use descriptive 'id' attributes. Figma uses these as layer names.
                4. STYLING: Include all hex colors, border-radii (rx/ry), shadows (using filters if possible, or simple rects), and precise positioning.
                5. ICONS: DO NOT RECREATE ICONS manually. Identify the style and type of each icon. Use Ant Design Icons as the default library. If the style is significantly different, use Google Search to find a compatible library and use its SVG paths. Ensure consistency across all icons.
                6. ${skipRealisticImagesRef.current ? 'IMAGE POLICY (NO REALISTIC IMAGES): Every image area MUST contain a simple abstract placeholder or mockup graphic. DO NOT use realistic photos.' : 'MANDATORY REALISTIC IMAGES & BACKGROUNDS: Every image area, including BACKGROUNDS, MUST contain a photorealistic image.'}
                   - Identify background images even if they have gradients, transparency, or filters (blur, darkening, color overlays) on top.
                   - REPLICATE EFFECTS: Use SVG <defs> for gradients and filters. Use overlapping <rect> tags with opacity for color overlays. DO NOT add feGaussianBlur, backdrop-filter, or frosted/glass effects unless they EXPLICITLY exist in the reference image.
                   - If the exact background cannot be identified, generate an EQUIVALENT ${skipRealisticImagesRef.current ? 'abstract' : 'realistic'} image that maintains the same visual intent.
                   - The 'id' of the <image> MUST be a detailed English prompt.
                   - The 'href' MUST be: '/api/image-proxy?prompt=[detailed_prompt_from_id]&width=[width]&height=[height]&type=[CHOOSE: ${skipRealisticImagesRef.current ? 'illustration, or mockup' : 'realistic, illustration, or mockup'}]${keyParam}'.
                   - EXTREMELY IMPORTANT: ${skipRealisticImagesRef.current ? "Choose 'illustration' for icons or drawings. Choose 'mockup' for UI elements. NEVER choose 'realistic'." : "MANDATORY for people: ANY image with people, faces, portraits, human figures, or photographs of persons MUST use type='realistic'. Also use 'realistic' for objects, landscapes, and backgrounds. Use 'illustration' only for icons/drawings. Use 'mockup' only for UI elements."}
                7. TYPOGRAPHY: Use 'Inter' or 'sans-serif'. Specify font-size, font-weight, and text-anchor. Ensure text is wrapped in <text> tags.
                8. DIMENSIONS: The <svg> viewBox must match the aspect ratio of the input image.
                
                OUTPUT FORMAT:
                Return ONLY the raw <svg>...</svg> code. No markdown, no explanations.
                
                ${userRules}
                
                ${ragContext}
              ` },
              { inlineData: { mimeType: "image/png", data: base64Data } }
            ]
          }
        ];
      }

      let inputTokens = 0;
      let outputTokens = 0;
      let costBrl = 0;

      try {
        const response = await callGeminiWithRetry(ai, {
          model: "gemini-3-flash-preview",
          contents,
          config: {
            systemInstruction,
            tools,
            responseMimeType: "text/plain",
          }
        });

        // Extract usage metadata
        const usage = response.usageMetadata;
        inputTokens = usage?.promptTokenCount || 0;
        outputTokens = usage?.candidatesTokenCount || 0;
        
        // Pricing for Gemini 1.5 Pro (approximate)
        // $3.50 / 1M input, $10.50 / 1M output
        // Conversion rate USD to BRL: 5.80
        const costUsd = (inputTokens * 3.5 / 1000000) + (outputTokens * 10.5 / 1000000);
        costBrl = costUsd * 5.80;

        svg = response.text || '';
      } catch (geminiError: any) {
      console.warn("[Analysis] Gemini failed, checking for key issues...", geminiError);
      
      const errorMsg = typeof geminiError.message === 'string' ? geminiError.message : JSON.stringify(geminiError);
      
      if (errorMsg.includes("API_KEY_INVALID") || errorMsg.includes("not valid")) {
        throw new Error("Sua chave de API do Gemini é inválida ou expirou. Por favor, verifique-a nas Configurações.");
      }

      if (errorMsg.includes("quota") || errorMsg.includes("429") || errorMsg.includes("RESOURCE_EXHAUSTED")) {
        throw new Error("Limite de cota ou tokens atingido (Quota/TPM Exceeded). Como o design é complexo, o Google bloqueou a requisição temporariamente. Por favor, aguarde 30 segundos e tente novamente, ou use uma chave com faturamento ativado.");
      }

      throw new Error(`A IA falhou em gerar o design: ${errorMsg}. Verifique sua conexão e chave de API.`);
    }
    
    // Clean up markdown if present
    if (svg.includes('```svg')) {
      svg = svg.split('```svg')[1].split('```')[0].trim();
    } else if (svg.includes('```xml')) {
      svg = svg.split('```xml')[1].split('```')[0].trim();
    } else if (svg.includes('```html')) {
      svg = svg.split('```html')[1].split('```')[0].trim();
    } else if (svg.includes('```')) {
      svg = svg.split('```')[1].split('```')[0].trim();
    }

    if (!svg.startsWith('<svg')) {
      // Try to find the svg tag
      const match = svg.match(/<svg[\s\S]*<\/svg>/);
      if (match) {
        svg = match[0];
      } else {
        throw new Error("A IA não conseguiu gerar um código SVG válido para este design. Tente usar uma imagem mais simples ou verifique se sua chave de API do Google AI está ativa.");
      }
    }
      
    setSvgResult(svg);
    setLastDesignTokens({ input: inputTokens, output: outputTokens });

      // Débito de tokens ao concluir análise (usuário logado)
      if (user) {
        const debitRes = await apiFetch('/api/usage/debit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            input_tokens: inputTokens,
            output_tokens: outputTokens,
            cost_brl: costBrl,
            idempotency_key: crypto.randomUUID()
          })
        });
        if (!debitRes.ok) {
          const data = await debitRes.json().catch(() => ({}));
          const msg = data?.error || (debitRes.status === 404 ? 'Endpoint de débito não encontrado. Reinicie o servidor.' : 'Falha ao debitar tokens');
          throw new Error(msg);
        }
        const debitData = await debitRes.json().catch(() => ({}));
        if (debitData.balance !== undefined || debitData.tokens_balance !== undefined) {
          setWallet((prev) => prev ? {
            ...prev,
            balance: debitData.balance ?? prev.balance,
            tokens_balance: debitData.tokens_balance ?? prev.tokens_balance,
            tokens_used: debitData.tokens_charged != null
              ? Math.floor(Number(prev.tokens_used ?? 0)) + debitData.tokens_charged
              : prev.tokens_used
          } : prev);
        }
        fetchUser();
      }
      
      // Auto-save to library and update usage if user is logged in
      if (user) {
        try {
          // 1. Save to library (we'll use a 'layouts' table in Supabase)
          // For now, let's just update the usage and credits
          
          if (usage) {
            let newGenerated = usage.designs_generated;
            let newCredits = usage.total_credits;

            if (newGenerated < usage.monthly_limit) {
              newGenerated += 1;
            } else if (newCredits > 0) {
              newCredits -= 1;
            }

            if (useApiForUsage) {
              const res = await apiFetch('/api/user/usage', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ designs_generated: newGenerated, total_credits: newCredits })
              });
              if (res.ok) setUsage(await res.json());
            } else {
              await supabase.from('user_usage').update({ designs_generated: newGenerated, total_credits: newCredits }).eq('user_id', user.id);
              const { data: updatedUsage } = await supabase.from('user_usage').select('*').eq('user_id', user.id).single();
              setUsage(updatedUsage);
            }
          }

          // Optional: Save the SVG to a 'layouts' table if you have one
          /*
          await supabase.from('layouts').insert({
            user_id: user.id,
            image_url: image || videoUrl,
            svg_content: svg,
            input_tokens: inputTokens,
            output_tokens: outputTokens,
            cost_brl: costBrl
          });
          */
        } catch (err: any) {
          console.error("Failed to update usage", err);
        }
      }
      
      // Process images (realistic when skipRealisticImages is false - use ref for latest value)
      await processSvgImages(svg, !skipRealisticImagesRef.current);
      setCurrentStep(2);
    } catch (error: any) {
      console.error("Analysis failed:", error);
      setError(error.message || "Ocorreu um erro inesperado durante a análise.");
    } finally {
      setIsAnalyzing(false);
      setIsPreparingAnalysis(false);
    }
  };

  const saveStrategyToRAG = async (val: number) => {
    setRating(val);
    if (svgResult && user) {
      setIsSavingStrategy(true);
      try {
        const payload: Record<string, unknown> = {
          id: currentLayoutId,
          user_email: user.email,
          image_url: image,
          structure_json: svgResult,
          confidence: 1,
          rating: val,
          is_positive_strategy: val >= 4,
          audit_log: auditLog
        };
        if (lastDesignTokens) {
          payload.input_tokens = lastDesignTokens.input;
          payload.output_tokens = lastDesignTokens.output;
        }
        const saveRes = await apiFetch('/api/rag/save', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const saveData = saveRes.ok ? await saveRes.json() : null;
        if (saveData?.id && !currentLayoutId) setCurrentLayoutId(saveData.id);

        // Atualizar saldo e uso em tempo real
        fetchUser();

        // Sync usage (increment designs_generated)
        if (profile && usage) {
          const newGen = (usage.designs_generated || 0) + 1;
          if (useApiForUsage) {
            const res = await apiFetch('/api/user/usage', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ designs_generated: newGen })
            });
            if (res.ok) setUsage(await res.json());
          } else {
            const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
            if (supabaseUrl && !supabaseUrl.includes('placeholder-ignore')) {
              await supabase.from('user_usage').update({ designs_generated: newGen }).eq('user_id', profile.id);
              const { data: newUsage } = await supabase.from('user_usage').select('*').eq('user_id', profile.id).single();
              setUsage(newUsage);
            }
          }
        }
      } catch (error) {
        console.error("Failed to save strategy:", error);
      } finally {
        setIsSavingStrategy(false);
      }
    }
  };

  // --- Renderers ---
  return (
    <div className="min-h-screen bg-[#050505] text-white font-sans selection:bg-blue-500/30">
      {/* Global Loading Overlay */}
      <AnimatePresence>
        {(isAuthChecking || isLoggingIn) && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[9999] bg-[#050505] flex flex-col items-center justify-center gap-6"
          >
            <div className="relative">
              <div className="w-16 h-16 border-4 border-white/5 rounded-full" />
              <motion.div 
                className="absolute inset-0 border-4 border-t-blue-500 border-r-transparent border-b-transparent border-l-transparent rounded-full"
                animate={{ rotate: 360 }}
                transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
              />
            </div>
            <div className="flex flex-col items-center gap-2">
              <h3 className="text-xl font-semibold tracking-tight">
                {isLoggingIn ? 'Finalizando autenticação...' : 'Validando usuário e permissões...'}
              </h3>
              <p className="text-zinc-500 text-sm">Verificando tipo de acesso. Aguarde.</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence mode="wait">
        {!user ? (
          <motion.div 
            key="login"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="min-h-screen bg-[#050505] flex items-center justify-center relative overflow-hidden"
          >
            {/* Background Glows */}
            <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] bg-blue-600/20 blur-[120px] rounded-full" />
            <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] bg-purple-600/20 blur-[120px] rounded-full" />
            
            {/* Branding no topo à esquerda */}
            <div className="absolute top-6 left-6 z-20 flex items-center gap-3">
              <div className="w-9 h-9 bg-gradient-to-tr from-blue-500 to-purple-600 rounded-xl flex items-center justify-center shadow-lg shadow-blue-500/20">
                <Zap className="text-white w-4 h-4" />
              </div>
              <div>
                <h1 className="text-lg font-bold text-white tracking-tight">Vision2Figma</h1>
                <p className="text-[11px] text-zinc-500">Transform screenshots into structured Figma layouts using Google AI.</p>
              </div>
            </div>
            
            <motion.div 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="z-10 text-center space-y-8 max-w-md p-8 rounded-3xl border border-white/10 bg-white/5 backdrop-blur-xl relative"
            >
              <div className="absolute top-4 right-4 text-[10px] text-zinc-600 font-mono">v{version}</div>

              {/* Email / Senha */}
              <div className="space-y-4 text-left">
                {loginMode === 'signup' && (
                  <div>
                    <label className="block text-xs font-bold text-zinc-500 uppercase tracking-widest mb-1.5">Nome</label>
                    <input
                      type="text"
                      value={loginName}
                      onChange={(e) => setLoginName(e.target.value)}
                      placeholder="Seu nome"
                      disabled={isLoggingIn}
                      className="w-full px-4 py-3 bg-black/40 border border-white/10 rounded-xl text-sm text-zinc-300 placeholder-zinc-600 focus:outline-none focus:ring-2 focus:ring-purple-500/50 disabled:opacity-50 disabled:cursor-not-allowed"
                    />
                  </div>
                )}
                <div>
                  <label className="block text-xs font-bold text-zinc-500 uppercase tracking-widest mb-1.5">Email</label>
                  <input
                    type="email"
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder="seu@email.com"
                    disabled={isLoggingIn}
                    className="w-full px-4 py-3 bg-black/40 border border-white/10 rounded-xl text-sm text-zinc-300 placeholder-zinc-600 focus:outline-none focus:ring-2 focus:ring-purple-500/50 disabled:opacity-50 disabled:cursor-not-allowed"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-zinc-500 uppercase tracking-widest mb-1.5">Senha</label>
                  <input
                    type="password"
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="••••••••"
                    disabled={isLoggingIn}
                    className="w-full px-4 py-3 bg-black/40 border border-white/10 rounded-xl text-sm text-zinc-300 placeholder-zinc-600 focus:outline-none focus:ring-2 focus:ring-purple-500/50 disabled:opacity-50 disabled:cursor-not-allowed"
                  />
                </div>
                {error && (
                  <p className="text-sm text-red-400">{error}</p>
                )}
                <button
                  onClick={handleLoginEmail}
                  disabled={isLoggingIn}
                  className="w-full py-3 bg-purple-600 hover:bg-purple-500 disabled:opacity-50 disabled:cursor-not-allowed font-semibold rounded-xl text-white transition-all flex items-center justify-center gap-2"
                >
                  {isLoggingIn ? (
                    <>
                      <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      {loginMode === 'login' ? 'Entrando...' : 'Criando conta e entrando...'}
                    </>
                  ) : (
                    loginMode === 'login' ? 'Entrar' : 'Criar conta'
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => { setLoginMode(loginMode === 'login' ? 'signup' : 'login'); setError(null); }}
                  disabled={isLoggingIn}
                  className="w-full text-sm text-zinc-500 hover:text-zinc-300 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {loginMode === 'login' ? 'Não tem conta? Cadastre-se' : 'Já tem conta? Entrar'}
                </button>
              </div>

              <div className="relative">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-white/10" />
                </div>
                <div className="relative flex justify-center text-xs">
                  <span className="px-2 bg-transparent text-zinc-500">ou</span>
                </div>
              </div>

              <button 
                onClick={handleLogin}
                disabled={isLoggingIn}
                className="w-full py-4 bg-white text-black font-semibold rounded-xl flex items-center justify-center gap-3 hover:bg-zinc-200 transition-all active:scale-95 disabled:opacity-50"
              >
                <img src="https://www.google.com/favicon.ico" className="w-5 h-5" alt="Google" />
                Continue with Google
              </button>

              <div className="pt-4 text-center">
                <button 
                  onClick={() => {
                    setIsAuthChecking(true);
                    fetchUser();
                  }}
                  className="text-xs text-zinc-500 hover:text-zinc-300 underline underline-offset-4"
                >
                  Já se autenticou? Clique aqui para verificar
                </button>
              </div>
            </motion.div>
          </motion.div>
        ) : (
          <motion.div 
            key="app"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="flex flex-col min-h-screen"
          >
            {/* Navigation */}
            <nav className="border-b border-white/5 bg-black/50 backdrop-blur-md sticky top-0 z-50">
        <div className="w-full px-6 h-20 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-gradient-to-tr from-blue-500 to-purple-600 rounded-xl flex items-center justify-center">
              <Zap className="w-5 h-5" />
            </div>
            <span className="text-xl font-bold tracking-tight">Vision2Figma</span>
          </div>
          
            <div className="flex items-center gap-6">
              <div className="flex items-center gap-3 px-4 py-2 rounded-full bg-white/5 border border-white/10">
                <div className="w-6 h-6 rounded-full bg-gradient-to-tr from-blue-500 to-purple-600 flex items-center justify-center overflow-hidden shrink-0">
                  {user.picture && !avatarImgError ? (
                    <img
                      src={user.picture}
                      className="w-full h-full object-cover"
                      alt=""
                      onError={() => setAvatarImgError(true)}
                    />
                  ) : (
                    <span className="text-xs font-bold text-white">
                      {(user.name || user.email || '?').charAt(0).toUpperCase()}
                    </span>
                  )}
                </div>
                <span className="text-sm font-medium text-zinc-300">{user.name || user.email}</span>
              </div>
              <button
                onClick={async () => {
                  setIsSidebarOpen(true);
                  if (user) {
                    await fetchUser();
                    try {
                      const wRes = await apiFetch('/api/wallet');
                      if (wRes.ok) setWallet(await wRes.json());
                    } catch (_) {}
                  }
                }}
                className="p-2 rounded-full bg-white/5 border border-white/10 text-zinc-400 hover:text-white transition-all"
                title="Menu"
              >
                <Menu className="w-5 h-5" />
              </button>
            </div>
        </div>
      </nav>

      {/* Sidebar Menu */}
      <AnimatePresence>
        {isSidebarOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsSidebarOpen(false)}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[200]"
            />
            <motion.div
              initial={{ x: 320 }}
              animate={{ x: 0 }}
              exit={{ x: 320 }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="fixed right-0 top-0 bottom-0 w-80 bg-zinc-900 border-l border-white/10 z-[201] flex flex-col shadow-2xl"
            >
              <div className="p-6 border-b border-white/5 flex items-center justify-between">
                <span className="font-bold text-lg">Menu</span>
                <button onClick={() => setIsSidebarOpen(false)} className="p-2 hover:bg-white/5 rounded-full transition-colors">
                  <X className="w-5 h-5 text-zinc-500" />
                </button>
              </div>
              <div className="flex-1 flex flex-col gap-1 p-4">
                <button
                  onClick={() => {
                    setIsHistoryPageOpen(true);
                    setIsSidebarOpen(false);
                  }}
                  className="flex items-center gap-3 px-4 py-3 rounded-xl hover:bg-white/5 text-zinc-300 hover:text-white transition-all text-left"
                >
                  <History className="w-5 h-5 shrink-0" />
                  <span className="font-medium">Histórico</span>
                </button>
                {isAdmin && (
                  <button
                    onClick={() => {
                      setIsAdminDashboardOpen(true);
                      setAdminTab('stats');
                      setIsSidebarOpen(false);
                    }}
                    className="flex items-center gap-3 px-4 py-3 rounded-xl hover:bg-red-500/10 text-red-400 hover:text-red-300 transition-all text-left"
                  >
                    <LucideIcons.ShieldAlert className="w-5 h-5 shrink-0" />
                    <span className="font-medium">Dashboard</span>
                  </button>
                )}
                <button
                  onClick={() => {
                    setSettingsTab('general');
                    setIsSettingsOpen(true);
                    setIsSidebarOpen(false);
                  }}
                  className={`flex items-center gap-3 px-4 py-3 rounded-xl text-left transition-all ${
                    hasGeminiKey ? 'hover:bg-white/5 text-zinc-300' : 'bg-amber-500/10 text-amber-500 hover:bg-amber-500/20'
                  }`}
                >
                  <Settings className="w-5 h-5 shrink-0" />
                  <span className="font-medium">{hasGeminiKey ? 'Configurações' : 'Configurar API'}</span>
                  {aiFailures.length > 0 && <span className="w-2 h-2 bg-red-500 rounded-full ml-auto" />}
                </button>
                {user && (
                  <>
                    <div className="flex items-center gap-3 px-4 py-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
                      <LucideIcons.Wallet className="w-5 h-5 shrink-0" />
                      <span className="font-medium">
                        Saldo: {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(wallet?.balance ?? 0))}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 px-4 py-3 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-400">
                      <Activity className="w-5 h-5 shrink-0" />
                      <span className="font-medium">
                        Uso: {Math.floor(Number(wallet?.tokens_used ?? 0))} de {Math.floor(Number(wallet?.tokens_balance ?? 0)) + Math.floor(Number(wallet?.tokens_used ?? 0))}
                      </span>
                    </div>
                  </>
                )}
                <button
                  onClick={() => {
                    setIsSidebarOpen(false);
                    setIsPlansPageOpen(true);
                  }}
                  className="flex items-center gap-3 px-4 py-3 rounded-xl hover:bg-white/5 text-zinc-400 hover:text-white transition-all text-left"
                >
                  <CreditCard className="w-5 h-5 shrink-0" />
                  <span className="font-medium">Pagamento</span>
                </button>
                <div className="flex-1" />
                <button
                  onClick={() => {
                    setIsSidebarOpen(false);
                    handleLogout();
                  }}
                  className="flex items-center gap-3 px-4 py-3 rounded-xl hover:bg-red-500/10 text-red-400 hover:text-red-300 transition-all text-left mt-4"
                >
                  <LogOut className="w-5 h-5 shrink-0" />
                  <span className="font-medium">Sair</span>
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      <main className="flex-1 w-full max-w-[1580px] mx-auto px-6 py-6 flex flex-col">
        {/* Shared View Indicator */}
        {sharedLayout && (
          <div className="mb-8 p-6 rounded-3xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-between">
            <div className="flex items-center gap-4 text-emerald-400">
              <div className="w-10 h-10 rounded-full bg-emerald-500/20 flex items-center justify-center">
                <Eye className="w-5 h-5" />
              </div>
              <div>
                <h4 className="font-bold uppercase tracking-widest text-xs">Modo de Visualização</h4>
                <p className="text-sm text-emerald-400/80">Você está visualizando um design compartilhado.</p>
              </div>
            </div>
            <button 
              onClick={() => {
                window.history.pushState({}, '', '/');
                setSharedLayout(null);
                setCurrentStep(0);
                setSvgResult(null);
                setImage(null);
                setVideoUrl('');
              }}
              className="px-6 py-2 bg-emerald-500 text-white rounded-xl text-xs font-bold hover:bg-emerald-400 transition-all active:scale-95"
            >
              Criar Novo Design
            </button>
          </div>
        )}

        {/* Wizard Content */}
        <div className={`flex-1 flex flex-col min-h-0 ${(currentStep === 1 || currentStep === 2) && !sharedLayout && !isAnalyzing ? 'pb-32' : ''}`}>
          <div className="flex-1 flex flex-col min-h-0">
            <AnimatePresence mode="wait">
              {currentStep === 0 && (
                <motion.div 
                  key="step-0"
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 20 }}
                  className="flex flex-col gap-6 items-center px-[8rem]"
                >
                  <div className="flex-1 w-full h-full min-h-[calc(100vh-220px)]  rounded-3xl border-2 border-dashed border-zinc-800 bg-zinc-900/50 flex flex-col items-center justify-center gap-6 group hover:border-blue-500/50 transition-all cursor-pointer relative overflow-hidden">
                    <input 
                      type="file" 
                      className="absolute inset-0 opacity-0 cursor-pointer" 
                      onChange={onImageUpload}
                      accept="image/*"
                    />
                    <div className="w-24 h-24 rounded-full bg-zinc-800 flex items-center justify-center group-hover:scale-110 transition-transform">
                      <Upload className="w-10 h-10 text-zinc-400 group-hover:text-blue-400" />
                    </div>
                    <div className="text-center">
                      <h3 className="text-2xl font-bold mb-2">Arraste ou cole sua captura de tela aqui</h3>
                      <p className="text-zinc-500">PNG, JPG ou WebP até 10MB</p>
                    </div>
                  </div>

                  <div className="relative">
                    <div className="absolute inset-0 flex items-center">
                      <div className="w-full border-t border-white/5"></div>
                    </div>
                    <div className="hidden relative flex justify-center text-xs uppercase">
                      <span className="bg-[#050505] px-4 text-zinc-500 font-bold tracking-widest">OU ANALISAR VÍDEO</span>
                    </div>
                  </div>

                  <div className="hidden p-8 rounded-3xl bg-white/5 border border-white/10 space-y-4">
                    <div className="flex items-center gap-3 text-blue-400 mb-2">
                      <Video className="w-5 h-5" />
                      <h4 className="font-bold uppercase tracking-widest text-sm">Video URL Analysis</h4>
                    </div>
                    <div className="flex gap-3">
                      <div className="relative flex-1">
                        <LinkIcon className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-zinc-500" />
                        <input 
                          type="text"
                          value={videoUrl}
                          onChange={(e) => setVideoUrl(e.target.value)}
                          placeholder="Cole o link do vídeo (YouTube, Vimeo, MP4 direto...)"
                          className="w-full pl-12 pr-4 py-4 bg-black/40 border border-white/10 rounded-xl focus:outline-none focus:border-blue-500 transition-all"
                        />
                      </div>
                      <button 
                        onClick={() => {
                          if (videoUrl) setCurrentStep(1);
                        }}
                        disabled={!videoUrl}
                        className="px-8 py-4 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed rounded-xl font-bold transition-all active:scale-95"
                      >
                        Analisar vídeo
                      </button>
                    </div>
                    <p className="text-[10px] text-zinc-500 italic">
                      Nota: A IA irá assistir ao vídeo para identificar todas as telas e estados.
                    </p>
                  </div>
                </motion.div>
              )}

              {currentStep === 1 && (
                <motion.div 
                  key="step-1"
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 20 }}
                  className="flex flex-col gap-8 items-center"
                >
                  <div className="w-[1440px] min-h-[calc(100vh-220px)] relative rounded-3xl border border-white/10 shadow-2xl bg-zinc-900 p-16 flex items-center justify-center">
                    {image ? (
                      <div className="relative group">
                        <img src={image} className="max-w-full h-auto rounded-xl shadow-2xl" alt="Upload" />
                        {!isAnalyzing && (
                          <button 
                            onClick={() => setIsCropping(true)}
                            className="absolute top-4 right-4 p-3 bg-blue-600 hover:bg-blue-500 rounded-full shadow-xl opacity-0 group-hover:opacity-100 transition-all flex items-center gap-2 font-bold"
                          >
                            <LucideIcons.Crop className="w-5 h-5" />
                            Recortar Imagem
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="flex flex-col items-center gap-4 text-zinc-500">
                        <Video className="w-12 h-12 opacity-20" />
                        <div className="text-center">
                          <p className="font-bold">Modo análise de vídeo</p>
                          <p className="text-xs max-w-[200px]">{videoUrl}</p>
                        </div>
                      </div>
                    )}
                    {isAnalyzing && (
                      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm flex flex-col items-center justify-center gap-6">
                        <div className="w-16 h-16 border-4 border-blue-500 border-t-transparent rounded-full animate-spin" />
                        <div className="text-center space-y-2">
                          <h3 className="text-2xl font-bold">Analisando {videoUrl ? 'vídeo' : 'estrutura'}...</h3>
                          <p className="text-zinc-400">O Gemini está identificando componentes e hierarquia</p>
                        </div>
                      </div>
                    )}
                  </div>
                  
                  {!isAnalyzing && error && (
                    <div className="space-y-6">
                      <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 flex items-center gap-3 text-red-400">
                        <AlertCircle className="w-5 h-5" />
                        <p className="text-sm font-medium">{error}</p>
                      </div>
                    </div>
                  )}
                </motion.div>
              )}

              {currentStep === 2 && svgResult && (
                <motion.div 
                  key="step-2"
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 20 }}
                  className="flex flex-col gap-8"
                >
                  <div className="bg-zinc-900 rounded-3xl border border-white/10 p-8 relative">
                    <div className="absolute top-4 left-4 flex items-center gap-4 z-50">
                      <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-black/40 backdrop-blur border border-white/10 text-[10px] uppercase tracking-widest font-bold text-zinc-400">
                        <Eye className="w-3 h-3" /> Área de visualização
                      </div>
                      <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-blue-500/20 backdrop-blur border border-blue-500/30 text-[10px] uppercase tracking-widest font-bold text-blue-400">
                        <Zap className="w-3 h-3" /> Modo alta fidelidade
                      </div>
                    </div>
                    <div 
                      className="mt-12 mx-auto rounded-xl border border-white/5 shadow-inner bg-white overflow-hidden"
                      style={{ 
                        width: 'min(720px, 100%)',
                        height: '450px',
                      }}
                    >
                      <div 
                        className="relative w-full h-full origin-top-left"
                        style={{ 
                          width: '1440px', 
                          minHeight: '900px',
                          transform: 'scale(0.5)',
                        }}
                        dangerouslySetInnerHTML={{ __html: renderedSvg || '' }}
                      />
                    </div>
                  </div>

                  {/* Image Generation Status */}
                  {Object.keys(imageLoadingStatus).length > 0 && (
                    <div className="p-6 rounded-2xl bg-white/5 border border-white/10 space-y-4">
                      <div className="flex items-center justify-between">
                        <h4 className="text-xs font-bold text-zinc-500 uppercase tracking-widest flex items-center gap-2">
                          <LucideIcons.Activity className="w-4 h-4" />
                          Status da Geração de Imagens
                        </h4>
                        <div className="flex items-center gap-3">
                          <span className="text-[10px] font-mono text-zinc-500">
                            {Object.values(imageLoadingStatus).filter(s => s === 'success').length} / {Object.keys(imageLoadingStatus).length} Concluído
                          </span>
                          <button
                            onClick={async () => {
                              if (!svgResult || isRegeneratingImages) return;
                              setIsRegeneratingImages(true);
                              setImageMap(prev => {
                                const next = { ...prev };
                                Object.keys(imageLoadingStatus).forEach(h => delete next[h]);
                                return next;
                              });
                              await processSvgImages(svgResult, !skipRealisticImages);
                              setIsRegeneratingImages(false);
                            }}
                            disabled={isRegeneratingImages}
                            className="px-3 py-1.5 rounded-lg bg-blue-600/20 border border-blue-500/30 text-blue-400 text-[10px] font-bold uppercase tracking-wider hover:bg-blue-600/30 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5"
                          >
                            {isRegeneratingImages ? (
                              <>
                                <div className="w-3 h-3 border-2 border-blue-400/30 border-t-blue-400 rounded-full animate-spin" />
                                Regenerando...
                              </>
                            ) : (
                              <>
                                <LucideIcons.RefreshCw className="w-3 h-3" />
                                Regenerar imagens
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
                        {Object.entries(imageLoadingStatus).map(([url, status], idx) => (
                          <div key={idx} className="flex items-center gap-2 p-2 rounded-lg bg-black/20 border border-white/5">
                            <div className={`w-2 h-2 rounded-full ${
                              status === 'loading' ? 'bg-blue-500 animate-pulse' : 
                              status === 'success' ? 'bg-emerald-500' : 'bg-red-500'
                            }`} />
                            <span className="text-[9px] font-mono truncate text-zinc-400">
                              {new URLSearchParams(url.split('?')[1]).get('type') || 'imagem'} {idx + 1}
                            </span>
                          </div>
                        ))}
                      </div>
                      {Object.values(imageLoadingStatus).some(s => s === 'error') && (
                        <p className="text-[10px] text-red-400 flex items-center gap-1">
                          <AlertCircle className="w-3 h-3" />
                          Algumas imagens falharam. Verifique as configurações dos motores de IA.
                        </p>
                      )}
                    </div>
                  )}
                  
                  <div className="p-8 rounded-3xl bg-white/5 border border-white/10">
                    <div className="space-y-4">
                      <div className="space-y-1">
                        <h4 className="text-lg font-semibold">Avalie o resultado</h4>
                        <p className="text-zinc-400 text-sm">Sua avaliação ajuda a melhorar a precisão da IA.</p>
                      </div>
                      <div className="flex flex-col gap-2">
                        <div className="flex items-center gap-2">
                          {[0, 1, 2, 3, 4, 5].map((val) => (
                            <button
                              key={val}
                              onClick={() => saveStrategyToRAG(val)}
                              disabled={isSavingStrategy}
                              className={`w-10 h-10 rounded-lg border transition-all flex items-center justify-center font-bold ${
                                rating === val 
                                  ? val === 5 ? 'bg-emerald-600 border-emerald-500 text-white scale-110' :
                                    val === 4 ? 'bg-blue-600 border-blue-500 text-white scale-110' :
                                    'bg-red-600 border-red-500 text-white scale-110'
                                  : 'bg-white/5 border-white/10 text-zinc-400 hover:bg-white/10'
                              }`}
                            >
                              {val}
                            </button>
                          ))}
                          {rating !== null && (
                            <motion.span 
                              initial={{ opacity: 0, x: -10 }}
                              animate={{ opacity: 1, x: 0 }}
                              className={`text-xs font-medium flex items-center gap-1 ml-2 ${
                                rating === 5 ? 'text-emerald-400' :
                                rating === 4 ? 'text-blue-400' :
                                'text-red-400'
                              }`}
                            >
                              <CheckCircle2 className="w-3 h-3" /> 
                              {rating === 5 ? 'Estratégia Excelente!' :
                               rating === 4 ? 'Estratégia Aceitável' :
                               'Exemplo Ruim Registrado'}
                            </motion.span>
                          )}
                        </div>
                        <div className="flex justify-between text-[10px] text-zinc-500 px-1 uppercase tracking-wider">
                          <span>Ruim</span>
                          <span className="ml-12">Aceitável</span>
                          <span>Excelente</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </motion.div>
              )}

              {currentStep === 3 && (
                <motion.div 
                  key="step-3"
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 20 }}
                  className="flex-1 flex flex-col gap-12 min-h-0 justify-center"
                >
                  <div className="text-center space-y-4">
                    <div className="w-24 h-24 bg-green-500/10 border-2 border-green-500/50 rounded-full flex items-center justify-center mx-auto">
                      <CheckCircle2 className="w-12 h-12 text-green-500" />
                    </div>
                    <h2 className="text-3xl font-bold">Design Finalizado!</h2>
                    <p className="text-zinc-400 max-w-md mx-auto">Seu layout foi exportado com sucesso. Você pode encontrá-lo no Figma ou na sua pasta de downloads.</p>
                    <button 
                      onClick={() => {
                        setCurrentStep(0);
                        setSvgResult(null);
                        setImage(null);
                        setVideoUrl('');
                        setRating(null);
                        setImageMap({});
                        setImageLoadingStatus({});
                      }}
                      className="mt-8 px-12 py-4 bg-blue-600 hover:bg-blue-500 rounded-xl font-bold flex items-center gap-2 transition-all shadow-lg shadow-blue-600/20 mx-auto"
                    >
                      <ArrowRight className="w-5 h-5 rotate-180" />
                      Ir para início
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* Barra flutuante fixa - oculta durante conversão do design */}
        {!sharedLayout && !isAnalyzing && (currentStep === 1 || currentStep === 2) && (
          <div className="fixed bottom-[64px] left-0 right-0 z-50 flex justify-center px-6 pointer-events-none">
            <div className="pointer-events-auto max-w-[1580px] w-full mx-auto flex items-center justify-between p-5 rounded-2xl bg-black/80 backdrop-blur-xl border border-white/10 shadow-2xl">
              {currentStep === 1 && !isAnalyzing && (
                <>
                  <div className="space-y-0.5">
                    <h4 className="text-lg font-semibold">Pronto para reconstrução</h4>
                    <p className="text-zinc-400 text-sm">As regras de design serão aplicadas automaticamente.</p>
                  </div>
                  <div className="flex items-center gap-6">
                    {image && (
                      <div className="flex items-center gap-3 px-4 py-2 rounded-xl bg-white/5 border border-white/10" title="Ao ativar, as imagens reais identificadas no design serão geradas obrigatoriamente">
                        <span className="text-sm font-medium text-zinc-300">Imagens realistas</span>
                        <button
                          onClick={() => {
                            if (skipRealisticImages) {
                              setShowRealisticImagesConfirm(true);
                            } else {
                              setSkipRealisticImages(true);
                            }
                          }}
                          className={`w-12 h-6 rounded-full transition-all relative ${skipRealisticImages ? 'bg-zinc-700' : 'bg-blue-600'}`}
                        >
                          <div className={`absolute top-1 w-4 h-4 rounded-full bg-white transition-all ${skipRealisticImages ? 'left-1' : 'left-7'}`} />
                        </button>
                        <span className={`text-xs font-medium ${skipRealisticImages ? 'text-zinc-500' : 'text-blue-400'}`}>
                          {skipRealisticImages ? 'Desativado' : 'Ativado'}
                        </span>
                      </div>
                    )}
                    <button 
                      onClick={() => {
                        if (isPreparingAnalysis || isAnalyzing) return;
                        setIsPreparingAnalysis(true);
                        setTimeout(() => runAnalysis(), 50);
                      }}
                      disabled={isPreparingAnalysis || isAnalyzing}
                      className="px-8 py-4 bg-blue-600 hover:bg-blue-500 rounded-xl font-bold flex items-center gap-3 transition-all active:scale-95 shadow-lg shadow-blue-600/20 disabled:opacity-70 disabled:cursor-not-allowed"
                    >
                      {isPreparingAnalysis || isAnalyzing ? (
                        <>
                          <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                          {isPreparingAnalysis ? 'Preparando...' : 'Analisando...'}
                        </>
                      ) : (
                        <>
                          Iniciar Análise IA
                          <ArrowRight className="w-5 h-5" />
                        </>
                      )}
                    </button>
                  </div>
                </>
              )}
              {currentStep === 2 && svgResult && (
                <>
                  <button 
                    onClick={() => setCurrentStep(1)}
                    className="px-8 py-4 bg-zinc-800 hover:bg-zinc-700 rounded-xl font-bold transition-all"
                  >
                    Voltar
                  </button>
                  <button 
                    onClick={handleCopyAsSVG}
                    className="px-6 py-4 bg-blue-600 hover:bg-blue-500 rounded-xl font-bold flex items-center gap-2 transition-all"
                    title="Copiar código SVG para colar no Figma (Ctrl+V)"
                  >
                    <Figma className="w-5 h-5" />
                    Exportar para Figma
                  </button>
                  <button 
                    onClick={() => setCurrentStep(3)}
                    className="px-8 py-4 bg-emerald-600 hover:bg-emerald-500 rounded-xl font-bold flex items-center gap-3 transition-all"
                  >
                    Finalizar
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-white/5 py-6 bg-black/20 backdrop-blur-sm">
        <div className="w-full px-6 flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-zinc-500">
            <Zap className="w-4 h-4" />
            <span className="text-sm">Desenvolvido com Google Gemini 3.1 Pro</span>
          </div>
          <div className="flex gap-8 text-sm text-zinc-500">
            <a href="#" className="hover:text-white transition-colors">Documentação</a>
            <a href="#" className="hover:text-white transition-colors">Plugin Figma</a>
            <a href="#" className="hover:text-white transition-colors">Privacidade</a>
          </div>
          <div className="text-sm text-zinc-600">
            © 2026 Vision2Figma AI. Todos os direitos reservados.
          </div>
        </div>
      </footer>

      {/* Snack: confirmação ao ativar imagens realistas */}
      <AnimatePresence>
        {showRealisticImagesConfirm && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.95 }}
            className="fixed bottom-24 left-1/2 -translate-x-1/2 z-[110] px-6 py-4 rounded-2xl bg-zinc-800/95 backdrop-blur-xl border border-amber-500/30 shadow-2xl max-w-md"
          >
            <p className="text-sm text-zinc-200 mb-4">
              Imagens realistas gastam mais tokens. Ative essa opção apenas se o uso for indispensável.
            </p>
            <div className="flex gap-3 justify-end">
              <button
                onClick={() => setShowRealisticImagesConfirm(false)}
                className="px-4 py-2 rounded-xl bg-zinc-700 hover:bg-zinc-600 text-zinc-300 font-medium transition-all"
              >
                Cancelar
              </button>
              <button
                onClick={() => {
                  setSkipRealisticImages(false);
                  setShowRealisticImagesConfirm(false);
                }}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-medium transition-all"
              >
                Confirmar
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Toast Feedback */}
      <AnimatePresence>
        {copySuccess && (
          <motion.div 
            initial={{ opacity: 0, y: 50, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.9 }}
            className="fixed bottom-8 left-1/2 -translate-x-1/2 z-[100] px-6 py-3 bg-green-500 text-white rounded-full font-bold shadow-2xl shadow-green-500/40 flex items-center gap-3"
          >
            <CheckCircle2 className="w-5 h-5" />
            {copySuccess === 'SVG' ? 'Design copiado! Cole (Ctrl+V) no Figma.' : 
             copySuccess === 'PNG' ? 'Imagem copiada! Cole no Figma.' :
             copySuccess === 'Código' ? 'Código copiado!' :
             'Copiado com sucesso!'}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Cropping Modal */}
      <AnimatePresence>
        {isCropping && image && (
          <div className="fixed inset-0 z-[300] flex items-center justify-center p-6">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsCropping(false)}
              className="absolute inset-0 bg-black/90 backdrop-blur-md"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="relative w-full max-w-5xl max-h-[90vh] bg-zinc-900 border border-white/10 rounded-3xl p-8 shadow-2xl flex flex-col gap-6"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3 text-blue-400">
                  <LucideIcons.Crop className="w-6 h-6" />
                  <h3 className="text-xl font-bold">Recortar Imagem</h3>
                </div>
                <div className="flex items-center gap-3">
                  <button 
                    onClick={() => setIsCropping(false)}
                    className="px-6 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-zinc-400 transition-all font-bold"
                  >
                    Cancelar
                  </button>
                  <button 
                    onClick={handleCropComplete}
                    className="px-6 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white transition-all font-bold flex items-center gap-2"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    Aplicar Recorte
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-auto bg-black/40 rounded-2xl p-8 flex items-start justify-center">
                <ReactCrop
                  crop={crop}
                  onChange={c => setCrop(c)}
                  onComplete={c => setCompletedCrop(c)}
                >
                  <img 
                    ref={imgRef}
                    src={image} 
                    onLoad={onImageLoad}
                    className="max-w-full object-contain"
                    alt="Crop source" 
                  />
                </ReactCrop>
              </div>

              <p className="text-center text-zinc-500 text-sm">
                Arraste as alças para ajustar a área que deseja converter.
              </p>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Audit Log Modal */}
      <AnimatePresence>
        {isAuditModalOpen && (
          <div className="fixed inset-0 z-[400] flex items-center justify-center p-6">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsAuditModalOpen(false)}
              className="absolute inset-0 bg-black/80 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="relative w-full max-w-2xl bg-zinc-900 border border-white/10 rounded-3xl p-8 shadow-2xl flex flex-col gap-6"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3 text-blue-400">
                  <Activity className="w-6 h-6" />
                  <h3 className="text-xl font-bold">Log de Auditoria IA</h3>
                </div>
                <button 
                  onClick={() => setIsAuditModalOpen(false)}
                  className="p-2 hover:bg-white/5 rounded-full transition-colors"
                >
                  <X className="w-5 h-5 text-zinc-500" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto pr-2 space-y-3">
                {selectedAuditLog.length === 0 ? (
                  <p className="text-center text-zinc-500 py-8">Nenhum log disponível para este design.</p>
                ) : (
                  selectedAuditLog.map((log, i) => (
                    <div key={i} className="p-4 rounded-xl bg-white/5 border border-white/10 flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <div className={`w-2 h-2 rounded-full ${log.status === 'success' ? 'bg-emerald-500' : 'bg-red-500'}`} />
                        <div>
                          <p className="text-sm font-bold">{log.engine}</p>
                          <p className="text-[10px] text-zinc-500 truncate max-w-xs">{log.prompt || 'Geração de Estrutura'}</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <span className={`text-[10px] font-bold uppercase tracking-widest ${log.status === 'success' ? 'text-emerald-400' : 'text-red-400'}`}>
                          {log.status === 'success' ? 'Sucesso' : 'Falha'}
                        </span>
                        <p className="text-[10px] text-zinc-600">{new Date(log.timestamp).toLocaleTimeString()}</p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Plans Page - Fullscreen */}
      <PlansPage />

      {/* History Page - Fullscreen */}
      <AnimatePresence>
        {isHistoryPageOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[200] flex flex-col bg-[#050505]"
          >
            <nav className="border-b border-white/5 bg-black/50 backdrop-blur-md px-6 h-16 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 bg-gradient-to-tr from-blue-500 to-purple-600 rounded-xl flex items-center justify-center">
                  <Zap className="w-4 h-4" />
                </div>
                <div className="flex items-center gap-3 text-blue-400">
                  <History className="w-5 h-5" />
                  <h3 className="text-lg font-bold">Histórico</h3>
                </div>
              </div>
              <button
                onClick={() => setIsHistoryPageOpen(false)}
                className="flex items-center gap-2 px-4 py-2 rounded-xl bg-white/5 border border-white/10 text-zinc-400 hover:text-white hover:bg-white/10 transition-all text-sm font-medium"
              >
                <ArrowRight className="w-4 h-4 rotate-180" />
                Sair
              </button>
            </nav>

            <div className="flex-1 overflow-y-auto p-8 max-w-6xl mx-auto w-full custom-scrollbar">
              {library.length === 0 ? (
                <div className="min-h-[50vh] flex flex-col items-center justify-center text-zinc-500 gap-4">
                  <Layers className="w-16 h-16 opacity-20" />
                  <p className="text-lg">Nenhum design salvo ainda.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {library.map((item) => (
                    <div key={item.id} className="p-6 rounded-2xl bg-white/5 border border-white/10 space-y-4 group">
                      <div className="aspect-video rounded-xl bg-white overflow-hidden relative flex items-center justify-center">
                        <div 
                          className="origin-center"
                          style={{ width: 1440, height: 900, transform: 'scale(0.28)' }}
                          dangerouslySetInnerHTML={{ __html: item.structure_json }}
                        />
                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-3">
                          <button 
                            onClick={async () => {
                              setSvgResult(item.structure_json);
                              setCurrentStep(2);
                              setIsHistoryPageOpen(false);
                              setCurrentLayoutId(item.id);
                              try {
                                const log = JSON.parse(item.audit_log || '[]');
                                setAuditLog(log);
                              } catch (e) {
                                setAuditLog([]);
                              }
                              await processSvgImages(item.structure_json, !skipRealisticImages);
                            }}
                            className="p-3 bg-blue-600 rounded-full hover:scale-110 transition-transform"
                          >
                            <Eye className="w-5 h-5" />
                          </button>
                        </div>
                      </div>
                      <div className="flex items-center justify-between">
                        <div className="flex flex-col gap-1">
                          <div className="text-[10px] text-zinc-500 font-mono">
                            {new Date(item.created_at).toLocaleDateString()}
                          </div>
                          <button 
                            onClick={() => {
                              try {
                                setSelectedAuditLog(JSON.parse(item.audit_log || '[]'));
                                setIsAuditModalOpen(true);
                              } catch (e) {
                                setSelectedAuditLog([]);
                              }
                            }}
                            className="text-[10px] text-blue-400 hover:text-blue-300 flex items-center gap-1 font-bold uppercase tracking-wider"
                          >
                            <Activity className="w-3 h-3" /> Auditoria
                          </button>
                        </div>
                        <div className="flex items-center gap-2">
                          <button 
                            onClick={async () => {
                              try {
                                await navigator.clipboard.writeText(item.structure_json);
                                setCopySuccess('SVG');
                                setTimeout(() => setCopySuccess(null), 3000);
                              } catch (err) {
                                setError("Falha ao copiar. Tente novamente.");
                              }
                            }}
                            className="p-2 rounded-lg border border-white/10 text-zinc-400 hover:text-blue-400 hover:bg-blue-500/10 transition-all"
                            title="Exportar para Figma (Ctrl+V)"
                          >
                            <Figma className="w-4 h-4" />
                          </button>
                          <button 
                            onClick={() => shareLayout(item.id)}
                            className={`p-2 rounded-lg border border-white/10 transition-all ${item.is_shared ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30' : 'hover:bg-white/5 text-zinc-400'}`}
                            title={item.is_shared ? "Copiar link de compartilhamento" : "Compartilhar"}
                          >
                            <LinkIcon className="w-4 h-4" />
                          </button>
                          <button 
                            onClick={() => deleteFromLibrary(item.id)}
                            className="p-2 rounded-lg border border-white/10 text-zinc-400 hover:text-red-400 hover:bg-red-500/10 transition-all"
                            title="Excluir"
                          >
                            <LucideIcons.Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Admin Dashboard - Fullscreen */}
      <AnimatePresence>
        {isAdminDashboardOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[300] flex flex-col bg-[#050505]"
          >
            {/* Admin Top Navigation */}
            <nav className="border-b border-white/5 bg-black/50 backdrop-blur-md px-6 h-16 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-6">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 bg-gradient-to-tr from-blue-500 to-purple-600 rounded-xl flex items-center justify-center">
                    <Zap className="w-4 h-4" />
                  </div>
                  <span className="text-lg font-bold tracking-tight">Vision2Figma</span>
                </div>
                <div className="flex gap-1">
                  <button 
                    onClick={() => setAdminTab('stats')}
                    className={`px-5 py-2.5 rounded-xl text-sm font-bold transition-all flex items-center gap-2 ${adminTab === 'stats' ? 'bg-red-500/20 text-red-400 border border-red-500/30' : 'text-zinc-500 hover:text-zinc-300 hover:bg-white/5'}`}
                  >
                    <LucideIcons.BarChart3 className="w-4 h-4" />
                    Dashboard
                  </button>
                  <button 
                    onClick={() => setAdminTab('users')}
                    className={`px-5 py-2.5 rounded-xl text-sm font-bold transition-all flex items-center gap-2 ${adminTab === 'users' ? 'bg-purple-500/20 text-purple-400 border border-purple-500/30' : 'text-zinc-500 hover:text-zinc-300 hover:bg-white/5'}`}
                  >
                    <LucideIcons.Users className="w-4 h-4" />
                    Usuários
                  </button>
                </div>
              </div>
              <button 
                onClick={() => setIsAdminDashboardOpen(false)}
                className="flex items-center gap-2 px-4 py-2 rounded-xl bg-white/5 border border-white/10 text-zinc-400 hover:text-white hover:bg-white/10 transition-all text-sm font-medium"
              >
                <ArrowRight className="w-4 h-4 rotate-180" />
                Voltar ao App
              </button>
            </nav>

            <div className="flex-1 overflow-hidden flex flex-col">
              {adminTab === 'stats' ? (
                <div className="flex-1 overflow-y-auto p-8 max-w-7xl mx-auto w-full custom-scrollbar">
                  <AdminDashboardView apiFetch={apiFetch} />
                </div>
              ) : (
                <div className="flex-1 overflow-y-auto p-8 max-w-7xl mx-auto w-full custom-scrollbar">
                  <div className="space-y-8">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div className="p-6 rounded-2xl bg-white/5 border border-white/10">
                        <p className="text-xs font-bold text-zinc-500 uppercase tracking-widest mb-1">Total de Usuários</p>
                        <p className="text-3xl font-bold">{adminUsers.length}</p>
                      </div>
                      <div className="p-6 rounded-2xl bg-white/5 border border-white/10">
                        <p className="text-xs font-bold text-zinc-500 uppercase tracking-widest mb-1">Total Cobrado</p>
                        <p className="text-3xl font-bold text-emerald-400">
                          {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(
                            adminUsers.reduce((acc, u) => acc + (u.total_charged || 0), 0)
                          )}
                        </p>
                      </div>
                      <div className="p-6 rounded-2xl bg-white/5 border border-white/10">
                        <p className="text-xs font-bold text-zinc-500 uppercase tracking-widest mb-1">Lucro Operacional</p>
                        <p className="text-3xl font-bold text-purple-400">
                          {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(
                            adminUsers.reduce((acc, u) => acc + (u.profit ?? (u.total_charged || 0) - (u.total_real_cost || 0) - (u.mp_fee || 0)), 0)
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="flex justify-end mb-4">
                      <button
                        onClick={async () => {
                          try {
                            const res = await apiFetch('/api/admin/users/grant-initial-tokens', {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ tokens: 600 })
                            });
                            if (res.ok) {
                              const data = await res.json();
                              fetchAdminUsers();
                              alert(`${data.updated} usuário(s) receberam 600 tokens.`);
                            }
                          } catch (e) {
                            console.error(e);
                          }
                        }}
                        className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 rounded-xl text-sm font-bold"
                      >
                        Conceder 600 tokens a quem tem 0
                      </button>
                    </div>
                    <div className="rounded-2xl border border-white/5 overflow-hidden">
                      <div className="overflow-x-auto overflow-y-auto max-h-[60vh] custom-scrollbar">
                        <table className="w-full text-left border-collapse min-w-[1400px]">
                          <thead className="sticky top-0 z-10 bg-zinc-900/95 backdrop-blur-sm border-b border-white/5">
                            <tr>
                              <th className="px-4 py-3 text-[10px] font-bold text-zinc-500 uppercase tracking-widest whitespace-nowrap">ID</th>
                              <th className="px-4 py-3 text-[10px] font-bold text-zinc-500 uppercase tracking-widest whitespace-nowrap">Avatar</th>
                              <th className="px-4 py-3 text-[10px] font-bold text-zinc-500 uppercase tracking-widest whitespace-nowrap">Usuário</th>
                              <th className="px-4 py-3 text-[10px] font-bold text-zinc-500 uppercase tracking-widest whitespace-nowrap">Role</th>
                              <th className="px-4 py-3 text-[10px] font-bold text-zinc-500 uppercase tracking-widest whitespace-nowrap">Criado em</th>
                              <th className="px-4 py-3 text-[10px] font-bold text-zinc-500 uppercase tracking-widest whitespace-nowrap">Último login</th>
                              <th className="px-4 py-3 text-[10px] font-bold text-zinc-500 uppercase tracking-widest whitespace-nowrap">Status</th>
                              <th className="px-4 py-3 text-[10px] font-bold text-zinc-500 uppercase tracking-widest whitespace-nowrap">Uso</th>
                              <th className="px-4 py-3 text-[10px] font-bold text-zinc-500 uppercase tracking-widest whitespace-nowrap">Saldo</th>
                              <th className="px-4 py-3 text-[10px] font-bold text-zinc-500 uppercase tracking-widest whitespace-nowrap">Tokens</th>
                              <th className="px-4 py-3 text-[10px] font-bold text-zinc-500 uppercase tracking-widest whitespace-nowrap">Designs</th>
                              <th className="px-4 py-3 text-[10px] font-bold text-zinc-500 uppercase tracking-widest whitespace-nowrap">Custo Real</th>
                              <th className="px-4 py-3 text-[10px] font-bold text-zinc-500 uppercase tracking-widest whitespace-nowrap">Cobrado</th>
                              <th className="px-4 py-3 text-[10px] font-bold text-zinc-500 uppercase tracking-widest whitespace-nowrap">Transações</th>
                              <th className="px-4 py-3 text-[10px] font-bold text-zinc-500 uppercase tracking-widest whitespace-nowrap">Custo MP</th>
                              <th className="px-4 py-3 text-[10px] font-bold text-zinc-500 uppercase tracking-widest whitespace-nowrap">Lucro</th>
                              <th className="px-4 py-3 text-[10px] font-bold text-zinc-500 uppercase tracking-widest whitespace-nowrap">Ações</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-white/5">
                            {adminUsers.map((u) => {
                              const bal = Number(u.balance ?? u.credit_balance ?? 0);
                              const tokensUsed = Math.floor(Number(u.tokens_used ?? 0));
                              const tokensBal = Math.floor(Number(u.tokens_balance ?? 0));
                              const tokensTotal = tokensBal + tokensUsed;
                              const statusColor = tokensBal <= 0 ? 'bg-red-500' : tokensBal < 500 ? 'bg-amber-500' : 'bg-emerald-500';
                              const usagePct = (u.monthly_limit || 10) > 0 ? Math.min(100, ((u.designs_generated ?? u.design_count ?? 0) / (u.monthly_limit || 10)) * 100) : 0;
                              const fmtDate = (d: string | null | undefined) => d ? new Date(d).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';
                              return (
                                <tr key={u.id || u.email} className="hover:bg-white/5 transition-colors">
                                  <td className="px-4 py-3">
                                    <span className="text-[10px] font-mono text-zinc-500 truncate max-w-[80px] block" title={u.id}>{u.id ? String(u.id).slice(0, 8) + '…' : '—'}</span>
                                  </td>
                                  <td className="px-4 py-3">
                                    {u.picture ? (
                                      <img src={u.picture} alt="" className="w-8 h-8 rounded-full object-cover border border-white/10" />
                                    ) : (
                                      <div className="w-8 h-8 rounded-full bg-zinc-700 flex items-center justify-center text-xs font-bold text-zinc-400">
                                        {(u.name || u.email || '?')[0].toUpperCase()}
                                      </div>
                                    )}
                                  </td>
                                  <td className="px-4 py-3">
                                    <div className="flex flex-col min-w-[140px]">
                                      <span className="text-sm font-bold text-zinc-200">{u.name || '—'}</span>
                                      <span className="text-[10px] text-zinc-500 truncate">{u.email}</span>
                                    </div>
                                  </td>
                                  <td className="px-4 py-3">
                                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${u.role === 'ADMIN' ? 'bg-purple-500/20 text-purple-400' : 'bg-zinc-700/50 text-zinc-400'}`}>{u.role || 'USER'}</span>
                                  </td>
                                  <td className="px-4 py-3 text-xs text-zinc-400 whitespace-nowrap">{fmtDate(u.created_at)}</td>
                                  <td className="px-4 py-3 text-xs text-zinc-400 whitespace-nowrap">{fmtDate(u.last_login_at)}</td>
                                  <td className="px-4 py-3">
                                    <span className={`inline-flex w-2.5 h-2.5 rounded-full ${statusColor} shrink-0`} title={`Tokens: ${tokensBal}`} />
                                  </td>
                                  <td className="px-4 py-3">
                                    <div className="flex items-center gap-2 min-w-[100px]">
                                      <div className="flex-1 h-1.5 bg-zinc-800 rounded-full overflow-hidden">
                                        <div
                                          className={`h-full rounded-full transition-all ${usagePct >= 100 ? 'bg-red-500' : usagePct >= 80 ? 'bg-amber-500' : 'bg-blue-500'}`}
                                          style={{ width: `${Math.min(100, usagePct)}%` }}
                                        />
                                      </div>
                                      <span className="text-[10px] font-mono text-zinc-400 whitespace-nowrap">
                                        {u.designs_generated ?? u.design_count ?? 0}/{u.monthly_limit ?? 10}
                                      </span>
                                    </div>
                                  </td>
                                  <td className="px-4 py-3">
                                    <span className="text-xs font-mono text-emerald-400">
                                      {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(bal)}
                                    </span>
                                  </td>
                                  <td className="px-4 py-3">
                                    <span className="text-xs font-mono text-blue-400">
                                      {tokensUsed} / {tokensTotal}
                                    </span>
                                  </td>
                                  <td className="px-4 py-3">
                                    <span className="text-xs font-mono text-zinc-300">{u.design_count ?? u.designs_generated ?? 0}</span>
                                  </td>
                                  <td className="px-4 py-3">
                                    <span className="text-xs font-mono text-red-400/70">
                                      {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(u.total_real_cost || 0)}
                                    </span>
                                  </td>
                                  <td className="px-4 py-3">
                                    <span className="text-xs font-mono text-emerald-400">
                                      {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(u.total_charged || 0)}
                                    </span>
                                  </td>
                                  <td className="px-4 py-3">
                                    <span className="text-xs font-mono text-zinc-400">{u.tx_count ?? 0}</span>
                                  </td>
                                  <td className="px-4 py-3">
                                    <span className="text-xs font-mono text-amber-400/80" title="R$ 0,50 por transação">
                                      {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(u.mp_fee ?? 0)}
                                    </span>
                                  </td>
                                  <td className="px-4 py-3">
                                    <span className="text-xs font-bold font-mono text-purple-400">
                                      {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(u.profit ?? (u.total_charged || 0) - (u.total_real_cost || 0) - (u.mp_fee || 0))}
                                    </span>
                                  </td>
                                  <td className="px-4 py-3">
                                    <AddTokensButton email={u.email} onSuccess={fetchAdminUsers} apiFetch={apiFetch} />
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* AI Engines Configuration Modal - REMOVED, integrated into Settings */}

      {/* Settings Modal */}
      <AnimatePresence>
        {isSettingsOpen && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-6">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsSettingsOpen(false)}
              className="absolute inset-0 bg-black/80 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="relative w-full max-w-4xl max-h-[90vh] bg-zinc-900 border border-white/10 rounded-3xl overflow-hidden shadow-2xl flex flex-col"
            >
              <div className="p-6 border-b border-white/5 flex items-center justify-between bg-black/20">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-purple-500/10 rounded-xl flex items-center justify-center">
                    <Settings className="w-5 h-5 text-purple-400" />
                  </div>
                  <div>
                    <h3 className="text-xl font-bold">Configurações do Sistema</h3>
                    <p className="text-xs text-zinc-500">Central de controle de IA, regras e chaves de API</p>
                  </div>
                </div>
                <button onClick={() => setIsSettingsOpen(false)} className="p-2 hover:bg-white/5 rounded-full transition-colors">
                  <X className="w-6 h-6 text-zinc-500" />
                </button>
              </div>

              {/* Tabs */}
              <div className="flex border-b border-white/5 bg-black/10">
                <button 
                  onClick={() => setSettingsTab('general')}
                  className={`px-8 py-4 text-sm font-bold transition-all border-b-2 ${settingsTab === 'general' ? 'border-purple-500 text-white bg-white/5' : 'border-transparent text-zinc-500 hover:text-zinc-300'}`}
                >
                  Geral & Regras
                </button>
                {isAdmin && (
                  <button 
                    onClick={() => setSettingsTab('api')}
                    className={`px-8 py-4 text-sm font-bold transition-all border-b-2 ${settingsTab === 'api' ? 'border-purple-500 text-white bg-white/5' : 'border-transparent text-zinc-500 hover:text-zinc-300'}`}
                  >
                    Chaves de API
                  </button>
                )}
                {isAdmin && (
                  <button 
                    onClick={() => setSettingsTab('engines')}
                    className={`px-8 py-4 text-sm font-bold transition-all border-b-2 ${settingsTab === 'engines' ? 'border-purple-500 text-white bg-white/5' : 'border-transparent text-zinc-500 hover:text-zinc-300'}`}
                  >
                    Motores de IA (Admin)
                  </button>
                )}
              </div>

              <div className="flex-1 overflow-y-auto p-8 space-y-8 custom-scrollbar">
                {settingsTab === 'general' && (
                  <motion.div 
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    className="space-y-8"
                  >
                    <div className="space-y-3">
                      <label className="text-xs font-bold text-zinc-500 uppercase tracking-widest flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4" />
                        Regras Obrigatórias e Persistentes
                      </label>
                      <p className="text-xs text-zinc-400">
                        Insira aqui regras que a IA deve seguir estritamente em todos os novos designs.
                      </p>
                      <textarea 
                        value={persistentRules}
                        onChange={(e) => setPersistentRules(e.target.value)}
                        placeholder="Ex: Use sempre a paleta de cores da marca X..."
                        className="w-full h-40 bg-black/40 border border-white/10 rounded-xl p-4 text-sm text-zinc-300 focus:outline-none focus:ring-2 focus:ring-purple-500/50 transition-all resize-none"
                      />
                    </div>

                  </motion.div>
                )}

                {settingsTab === 'api' && isAdmin && (
                  <motion.div 
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    className="space-y-8"
                  >
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-bold text-zinc-500 uppercase tracking-widest flex items-center gap-2">
                          <LucideIcons.Key className="w-4 h-4" />
                          Chave Gemini do Sistema
                        </label>
                        {hasGeminiKey && (
                          <span className="px-2 py-0.5 bg-emerald-500/20 text-emerald-400 text-[10px] font-bold rounded uppercase">Ativa</span>
                        )}
                      </div>
                      <p className="text-xs text-zinc-400">
                        Esta chave será usada por todos os usuários do sistema.
                      </p>
                      <div className="relative">
                        <input 
                          type="password"
                          value={userGeminiKey}
                          onChange={(e) => setUserGeminiKey(e.target.value)}
                          placeholder="AIzaSy..."
                          className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-4 text-sm text-zinc-300 focus:outline-none focus:ring-2 focus:ring-purple-500/50 transition-all font-mono"
                        />
                        <button 
                          onClick={testGeminiKey}
                          disabled={isTestingKey || !userGeminiKey.trim()}
                          className="absolute right-3 top-1/2 -translate-y-1/2 px-4 py-2 bg-white/5 hover:bg-white/10 disabled:opacity-50 rounded-lg text-[10px] font-bold uppercase tracking-widest transition-all"
                        >
                          {isTestingKey ? 'Testando...' : 'Testar Chave'}
                        </button>
                      </div>
                      
                      {testResult && (
                        <motion.div 
                          initial={{ opacity: 0, y: -10 }}
                          animate={{ opacity: 1, y: 0 }}
                          className={`p-4 rounded-xl text-xs font-medium flex items-center gap-3 ${testResult.success ? 'bg-emerald-500/10 border border-emerald-500/20 text-emerald-400' : 'bg-red-500/10 border border-red-500/20 text-red-400'}`}
                        >
                          {testResult.success ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
                          {testResult.message}
                        </motion.div>
                      )}
                      <div className="p-4 rounded-xl bg-amber-500/5 border border-amber-500/10 flex items-start gap-3">
                        <AlertCircle className="w-4 h-4 text-amber-500 mt-0.5" />
                        <div className="space-y-1">
                          <p className="text-[10px] text-amber-400 font-bold uppercase">Aviso sobre Chaves Gratuitas</p>
                          <p className="text-[10px] text-amber-200/70">
                            Chaves gratuitas do Gemini têm limites rígidos (ex: 2 RPM). Se receber erro de Quota, aguarde 1 minuto ou use uma chave com faturamento ativado.
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-4 pt-4 border-t border-white/5">
                      <label className="text-xs font-bold text-zinc-500 uppercase tracking-widest flex items-center gap-2">
                        <LucideIcons.Image className="w-4 h-4" />
                        Chave Pollinations do Sistema (Opcional)
                      </label>
                      <p className="text-xs text-zinc-400">
                        Chave global para geração de imagens via Pollinations.ai.
                      </p>
                      <input 
                        type="password"
                        value={userPollinationsKey}
                        onChange={(e) => setUserPollinationsKey(e.target.value)}
                        placeholder="Sua chave Pollinations..."
                        className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-4 text-sm text-zinc-300 focus:outline-none focus:ring-2 focus:ring-purple-500/50 transition-all font-mono"
                      />
                    </div>
                  </motion.div>
                )}

                {settingsTab === 'engines' && isAdmin && (
                  <motion.div 
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    className="space-y-8"
                  >
                    {/* Failures Warning */}
                    {aiFailures.length > 0 && (
                      <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 space-y-3">
                        <div className="flex items-center gap-2 text-red-400 font-bold text-sm">
                          <LucideIcons.AlertTriangle className="w-4 h-4" />
                          Falhas Recentes Detectadas
                        </div>
                        <div className="space-y-1">
                          {aiFailures.slice(0, 3).map((f, i) => (
                            <div key={i} className="text-[10px] text-zinc-400 flex justify-between">
                              <span>{f.engine_name}: {f.error_message}</span>
                              <span className="text-zinc-600">{new Date(f.created_at).toLocaleTimeString()}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {aiEngines.map((engine) => (
                        <div key={engine.id} className="p-6 rounded-2xl bg-white/5 border border-white/10 space-y-4 group relative">
                          <div className="flex items-start justify-between">
                            <div className="space-y-1">
                              <div className="flex items-center gap-2">
                                <h5 className="font-bold text-lg">{engine.name}</h5>
                                {engine.is_default === 1 && (
                                  <span className="px-2 py-0.5 bg-blue-500/20 text-blue-400 text-[10px] font-bold rounded uppercase">Default</span>
                                )}
                              </div>
                              <p className="text-xs text-zinc-500 uppercase tracking-widest">{engine.type}</p>
                            </div>
                            <div className={`w-3 h-3 rounded-full ${engine.is_active ? 'bg-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.4)]' : 'bg-zinc-700'}`} />
                          </div>

                          <div className="flex items-center gap-2 pt-2">
                            <button 
                              onClick={() => setEditingEngine(engine)}
                              className="flex-1 py-2 bg-white/5 hover:bg-white/10 rounded-lg text-xs font-bold transition-all"
                            >
                              Configurar Motor
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>

                    {editingEngine && (
                      <div className="p-8 rounded-3xl bg-white/5 border border-blue-500/30 space-y-6">
                        <div className="flex items-center justify-between">
                          <h4 className="text-lg font-bold">{editingEngine.id ? 'Editar Motor' : 'Novo Motor'}</h4>
                          <button onClick={() => setEditingEngine(null)} className="text-zinc-500 hover:text-white">
                            <X className="w-5 h-5" />
                          </button>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                          <div className="space-y-2">
                            <label className="text-xs font-bold text-zinc-500 uppercase tracking-widest">Nome</label>
                            <input 
                              type="text"
                              value={editingEngine.name}
                              onChange={(e) => setEditingEngine({...editingEngine, name: e.target.value})}
                              className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-blue-500"
                            />
                          </div>
                          <div className="space-y-2">
                            <label className="text-xs font-bold text-zinc-500 uppercase tracking-widest">Tipo</label>
                            <select 
                              value={editingEngine.type}
                              onChange={(e) => setEditingEngine({...editingEngine, type: e.target.value})}
                              className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-blue-500"
                            >
                              <option value="realistic">Realistic</option>
                              <option value="illustration">Illustration</option>
                              <option value="mockup">Mockup UI</option>
                            </select>
                          </div>
                        </div>
                        <div className="flex gap-4">
                          <button 
                            onClick={() => saveAiEngine(editingEngine)}
                            className="flex-1 py-3 bg-blue-600 hover:bg-blue-500 rounded-xl font-bold transition-all"
                          >
                            Salvar Motor
                          </button>
                          <button 
                            onClick={() => setEditingEngine(null)}
                            className="px-6 py-3 bg-zinc-800 hover:bg-zinc-700 rounded-xl font-bold transition-all"
                          >
                            Cancelar
                          </button>
                        </div>
                      </div>
                    )}
                  </motion.div>
                )}
              </div>

              <div className="p-6 border-t border-white/5 bg-black/20 flex items-center justify-end gap-4">
                <button 
                  onClick={() => setIsSettingsOpen(false)}
                  className="px-6 py-2 text-sm font-bold text-zinc-400 hover:text-white transition-colors"
                >
                  Fechar
                </button>
                <button 
                  onClick={saveSettings}
                  disabled={isSavingSettings}
                  className="px-8 py-3 bg-purple-600 hover:bg-purple-500 disabled:opacity-50 rounded-xl text-sm font-bold transition-all flex items-center gap-2 shadow-lg shadow-purple-600/20"
                >
                  {isSavingSettings ? (
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" />
                  )}
                  Salvar Configurações
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </motion.div>
  )}
</AnimatePresence>
</div>
  );
}
