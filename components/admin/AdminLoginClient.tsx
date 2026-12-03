'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { Building2, Lock, Loader2, ShieldAlert, ArrowRight } from 'lucide-react';

interface AdminLoginClientProps {
  slug: string;
  hotelNome: string;
  hotelLogoUrl: string | null;
  corPrincipal: string;
  corSecundaria: string;
}

export default function AdminLoginClient({
  slug,
  hotelNome,
  hotelLogoUrl,
  corPrincipal,
  corSecundaria,
}: AdminLoginClientProps) {
  const router = useRouter();
  const [usuario, setUsuario] = useState('');
  const [senha, setSenha] = useState('');
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErro(null);

    try {
      const res = await fetch('/api/admin/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug, usuario, senha }),
      });

      const data = await res.json();
      if (!res.ok) {
        setErro(data.error || 'Falha ao realizar login.');
        return;
      }

      router.push(data.redirectUrl || `/admin/${slug}`);
      router.refresh();
    } catch {
      setErro('Erro de conexão com o servidor.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f4f6f5] flex items-center justify-center px-4 py-12 font-sans">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-sm border border-slate-200 overflow-hidden">
        <div
          className="px-8 py-8 text-white"
          style={{ backgroundColor: corPrincipal }}
        >
          <div className="flex items-center gap-3.5 mb-4">
            <div className="w-12 h-12 rounded-xl bg-white/15 border border-white/20 overflow-hidden relative flex items-center justify-center shrink-0">
              {hotelLogoUrl ? (
                <Image
                  src={hotelLogoUrl}
                  alt={`Logo ${hotelNome}`}
                  fill
                  unoptimized
                  className="object-cover"
                />
              ) : (
                <Building2 className="w-6 h-6 text-white" />
              )}
            </div>
            <div className="min-w-0">
              <p className="text-[11px] uppercase tracking-widest text-white/75 font-semibold">
                Painel Administrativo
              </p>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight truncate">
                {hotelNome}
              </h1>
            </div>
          </div>

          <p className="text-xs text-white/80">
            Informe seu nome de usuário e senha para acessar a gestão do estabelecimento.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="p-8 space-y-5">
          {erro && (
            <div className="p-3.5 bg-red-50 border border-red-100 text-red-600 rounded-xl text-xs font-medium flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{erro}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-2">
              Nome de usuário
            </label>
            <input
              type="text"
              required
              autoComplete="username"
              value={usuario}
              onChange={(e) => setUsuario(e.target.value)}
              placeholder="Ex.: larissa"
              className="w-full px-4 py-3.5 bg-slate-50 border border-slate-200 rounded-xl text-sm outline-none focus:bg-white focus:border-slate-400"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-2">
              Senha de acesso
            </label>
            <input
              type="password"
              required
              autoComplete="current-password"
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
              placeholder="••••••••"
              className="w-full px-4 py-3.5 bg-slate-50 border border-slate-200 rounded-xl text-sm outline-none focus:bg-white focus:border-slate-400"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full text-white font-bold py-3.5 px-6 rounded-xl transition-all flex items-center justify-center gap-2 text-sm hover:opacity-90 disabled:opacity-60 cursor-pointer"
            style={{ backgroundColor: corSecundaria }}
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Autenticando...
              </>
            ) : (
              <>
                Acessar painel
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>

          <p className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400 pt-2">
            <Lock className="w-3.5 h-3.5" />
            Ambiente restrito com isolamento Multi-Tenant
          </p>
        </form>
      </div>
    </div>
  );
}