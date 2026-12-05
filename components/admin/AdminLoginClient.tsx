'use client';

import React, { useMemo, useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import {
  Building2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  ShieldAlert,
  ShieldCheck,
  User,
} from 'lucide-react';

interface AdminLoginClientProps {
  slug: string;
  hotelNome: string;
  hotelLogoUrl: string | null;
  corPrincipal: string;
  corSecundaria: string;
}

const HEX_REGEX = /^#([0-9A-Fa-f]{6})$/;

function sanitizeHex(color: string, fallback: string): string {
  const trimmed = color?.trim() || '';
  return HEX_REGEX.test(trimmed) ? trimmed : fallback;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return `#${[clamp(r), clamp(g), clamp(b)]
    .map((x) => x.toString(16).padStart(2, '0'))
    .join('')}`;
}

function mixHex(hexA: string, hexB: string, weightB: number): string {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const w = Math.max(0, Math.min(1, weightB));
  return rgbToHex(
    a.r * (1 - w) + b.r * w,
    a.g * (1 - w) + b.g * w,
    a.b * (1 - w) + b.b * w
  );
}

function hexToRgba(hex: string, alpha: number): string {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function getRelativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

function isSafeImageSrc(url: string | null): url is string {
  if (!url) return false;
  const trimmed = url.trim();
  return trimmed.startsWith('/') || trimmed.startsWith('https://');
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
  const [mostrarSenha, setMostrarSenha] = useState(false);
  const [lembrarMe, setLembrarMe] = useState(true);
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);
  const [logoErro, setLogoErro] = useState(false);

  const palette = useMemo(() => {
    const primary = sanitizeHex(corPrincipal, '#1B2A41');
    const secondary = sanitizeHex(corSecundaria, '#8B1E32');

    const bgDeep = mixHex(primary, '#0b111e', 0.45);
    const bgMid = mixHex(primary, '#1e293b', 0.2);
    const headerStart = primary;
    const headerEnd = mixHex(primary, secondary, 0.28);

    const btnHover = mixHex(secondary, '#000000', 0.14);
    const btnTextLight = getRelativeLuminance(secondary) < 0.45;

    return {
      primary,
      secondary,
      bgDeep,
      bgMid,
      headerStart,
      headerEnd,
      primaryRing: hexToRgba(primary, 0.18),
      secondaryGlow: hexToRgba(secondary, 0.28),
      primaryGlow: hexToRgba(primary, 0.35),
      btnBg: secondary,
      btnHover,
      btnText: btnTextLight ? '#ffffff' : '#0f172a',
    };
  }, [corPrincipal, corSecundaria]);

  const logoValida =
    !logoErro && isSafeImageSrc(hotelLogoUrl) ? hotelLogoUrl.trim() : null;

  const triggerError = (mensagem: string) => {
    setErro(mensagem);
    setShakeKey((prev) => prev + 1);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;

    const usuarioNormalizado = usuario.trim().toLowerCase();
    if (usuarioNormalizado.length < 3) {
      triggerError('Informe um nome de usuário válido.');
      return;
    }

    setLoading(true);
    setErro(null);

    try {
      const res = await fetch('/api/admin/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slug,
          usuario: usuarioNormalizado,
          senha,
          lembrarMe,
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        redirectUrl?: string;
      };

      if (!res.ok) {
        triggerError(data.error || 'Falha ao realizar login.');
        return;
      }

      router.push(data.redirectUrl || `/admin/${slug}`);
      router.refresh();
    } catch {
      triggerError('Erro de conexão com o servidor. Tente novamente.');
    } finally {
      setLoading(false);
    }
  };

  const cssVars = {
    '--hotel-primary': palette.primary,
    '--hotel-secondary': palette.secondary,
    '--hotel-ring': palette.primaryRing,
  } as React.CSSProperties;

  return (
    <div
      style={{
        ...cssVars,
        background: `linear-gradient(135deg, ${palette.bgDeep} 0%, ${palette.primary} 55%, ${palette.bgMid} 100%)`,
      }}
      className="relative min-h-dvh w-full overflow-hidden flex items-center justify-center p-4 font-sans select-none"
    >
      <style>{`
        @keyframes hsCardFadeUp {
          0% { opacity: 0; transform: translateY(14px) scale(0.98); }
          100% { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes hsAmbientPulse {
          0%, 100% { transform: scale(1); opacity: 0.55; }
          50% { transform: scale(1.08); opacity: 0.8; }
        }
        @keyframes hsErrorShake {
          0%, 100% { transform: translateX(0); }
          20% { transform: translateX(-6px); }
          40% { transform: translateX(6px); }
          60% { transform: translateX(-4px); }
          80% { transform: translateX(4px); }
        }
        .hs-card-in {
          animation: hsCardFadeUp 0.5s cubic-bezier(0.16, 1, 0.3, 1) forwards;
        }
        .hs-ambient {
          animation: hsAmbientPulse 7s ease-in-out infinite;
        }
        .hs-shake {
          animation: hsErrorShake 0.4s ease-in-out;
        }
        @media (prefers-reduced-motion: reduce) {
          .hs-card-in, .hs-ambient, .hs-shake {
            animation: none !important;
          }
        }
      `}</style>

      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <div
          className="hs-ambient absolute -top-28 -left-28 w-96 h-96 rounded-full blur-3xl"
          style={{ backgroundColor: palette.secondaryGlow }}
        />
        <div
          className="hs-ambient absolute -bottom-32 -right-24 w-96 h-96 rounded-full blur-3xl"
          style={{ backgroundColor: palette.primaryGlow, animationDelay: '2.5s' }}
        />
        <div
          className="absolute inset-0 opacity-[0.04]"
          style={{
            backgroundImage:
              'radial-gradient(circle at 1px 1px, rgba(255,255,255,0.9) 1px, transparent 0)',
            backgroundSize: '24px 24px',
          }}
        />
      </div>

      <div className="hs-card-in relative z-10 w-full max-w-[360px]">
        <div
          key={shakeKey}
          className={`w-full rounded-3xl overflow-hidden bg-white shadow-[0_24px_60px_-15px_rgba(0,0,0,0.55)] ring-1 ring-white/15 ${
            erro ? 'hs-shake' : ''
          }`}
        >
          <div
            className="relative px-6 py-7 flex items-center justify-center overflow-hidden"
            style={{
              background: `linear-gradient(145deg, ${palette.headerStart} 0%, ${palette.headerEnd} 100%)`,
            }}
          >
            <h1 className="sr-only">Painel Administrativo - {hotelNome}</h1>

            <div
              className="pointer-events-none absolute -right-10 -top-10 w-36 h-36 rounded-full border border-white/10"
              aria-hidden="true"
            />
            <div
              className="pointer-events-none absolute -left-12 -bottom-14 w-40 h-40 rounded-full border border-white/10"
              aria-hidden="true"
            />
            <div
              className="pointer-events-none absolute w-36 h-36 rounded-full bg-white/5 blur-xl"
              aria-hidden="true"
            />

            <div className="relative z-10 w-28 h-28 rounded-2xl bg-white shadow-lg ring-4 ring-white/20 overflow-hidden flex items-center justify-center transition-transform duration-300 hover:scale-105">
              {logoValida ? (
                <Image
                  src={logoValida}
                  alt={`Logo ${hotelNome}`}
                  fill
                  sizes="112px"
                  priority
                  unoptimized
                  onError={() => setLogoErro(true)}
                  className="object-cover"
                />
              ) : (
                <Building2
                  className="w-12 h-12"
                  style={{ color: palette.primary }}
                />
              )}
            </div>

            <div
              className="absolute bottom-0 inset-x-0 h-1"
              style={{ backgroundColor: palette.secondary }}
              aria-hidden="true"
            />
          </div>

          <form
            onSubmit={handleSubmit}
            className="px-6 pt-5 pb-6 space-y-3.5 select-text"
          >
            <div className="flex items-center justify-between mb-1">
              <h2
                className="text-base font-bold tracking-tight"
                style={{ color: palette.primary }}
              >
                Acesso da equipe
              </h2>
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400">
                <ShieldCheck className="w-3.5 h-3.5" style={{ color: palette.primary }} />
                Restrito
              </span>
            </div>

            {erro && (
              <div
                role="alert"
                className="p-3 bg-red-50 border border-red-200/80 text-red-700 rounded-xl text-xs font-semibold flex items-start gap-2 transition-all"
              >
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                <span>{erro}</span>
              </div>
            )}

            <div>
              <label
                htmlFor="admin-usuario"
                className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1"
              >
                Usuário
              </label>
              <div className="group flex items-center rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 transition-all duration-200 focus-within:bg-white focus-within:border-[var(--hotel-primary)] focus-within:ring-3 focus-within:ring-[var(--hotel-ring)]">
                <User
                  className="w-4 h-4 mr-2.5 shrink-0 text-slate-400 transition-colors duration-200 group-focus-within:text-[var(--hotel-primary)]"
                />
                <input
                  id="admin-usuario"
                  type="text"
                  required
                  maxLength={40}
                  autoComplete="username"
                  spellCheck={false}
                  value={usuario}
                  onChange={(e) => setUsuario(e.target.value)}
                  placeholder="Digite seu usuário"
                  className="w-full bg-transparent text-sm text-slate-800 placeholder:text-slate-400 font-medium outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="admin-senha"
                className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1"
              >
                Senha
              </label>
              <div className="group flex items-center rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 transition-all duration-200 focus-within:bg-white focus-within:border-[var(--hotel-primary)] focus-within:ring-3 focus-within:ring-[var(--hotel-ring)]">
                <Lock
                  className="w-4 h-4 mr-2.5 shrink-0 text-slate-400 transition-colors duration-200 group-focus-within:text-[var(--hotel-primary)]"
                />
                <input
                  id="admin-senha"
                  type={mostrarSenha ? 'text' : 'password'}
                  required
                  minLength={6}
                  maxLength={72}
                  autoComplete="current-password"
                  value={senha}
                  onChange={(e) => setSenha(e.target.value)}
                  placeholder="••••••••"
                  className="w-full bg-transparent text-sm text-slate-800 placeholder:text-slate-400 font-medium outline-none pr-2"
                />
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => setMostrarSenha((prev) => !prev)}
                  aria-label={mostrarSenha ? 'Ocultar senha' : 'Mostrar senha'}
                  className="p-0.5 rounded-md text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
                >
                  {mostrarSenha ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between pt-0.5">
              <button
                type="button"
                role="switch"
                aria-checked={lembrarMe}
                onClick={() => setLembrarMe((prev) => !prev)}
                className="inline-flex items-center gap-2 cursor-pointer group"
              >
                <span
                  className="relative inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors duration-300"
                  style={{
                    backgroundColor: lembrarMe ? palette.primary : '#cbd5e1',
                  }}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform duration-300 ${
                      lembrarMe ? 'translate-x-4' : 'translate-x-0'
                    }`}
                  />
                </span>
                <span className="text-xs font-medium text-slate-600 group-hover:text-slate-800 transition-colors">
                  Manter conectado
                </span>
              </button>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="group relative w-full overflow-hidden rounded-xl py-3 px-5 text-sm font-bold tracking-wide shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:shadow-md active:translate-y-0 active:scale-[0.99] disabled:opacity-65 disabled:pointer-events-none cursor-pointer flex items-center justify-center gap-2"
              style={{
                background: `linear-gradient(135deg, ${palette.btnBg} 0%, ${palette.btnHover} 100%)`,
                color: palette.btnText,
              }}
            >
              <span
                className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/20 to-transparent transition-transform duration-700 group-hover:translate-x-full"
                aria-hidden="true"
              />
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Autenticando...</span>
                </>
              ) : (
                <span>Entrar no painel</span>
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}