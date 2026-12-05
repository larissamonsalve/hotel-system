'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { CargoFuncionario } from '@prisma/client';
import {
  CheckCircle2,
  Loader2,
  Palette,
  Plus,
  Save,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { DashboardOverviewData } from '@/services/admin-dashboard.service';
import MapaQuartosSection from './MapaQuartosSection';

interface GestaoHotelSectionProps {
  mode: 'quartos' | 'configuracoes';
  slug: string;
  cargoUsuario: CargoFuncionario;
  data: DashboardOverviewData;
}

const HEX_REGEX = /^#([0-9A-Fa-f]{6})$/;

function sanitizeHex(color: string, fallback: string): string {
  const trimmed = color?.trim() || '';
  return HEX_REGEX.test(trimmed) ? trimmed : fallback;
}

function isSafeLogoUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  return (
    (trimmed.startsWith('/') && !trimmed.startsWith('//')) ||
    trimmed.startsWith('https://')
  );
}

export default function GestaoHotelSection({
  mode,
  slug,
  cargoUsuario,
  data,
}: GestaoHotelSectionProps) {
  const router = useRouter();
  const isAdmin = cargoUsuario === CargoFuncionario.ADMIN;

  const [hotelNome, setHotelNome] = useState(data.hotel.nome);
  const [telefone, setTelefone] = useState(data.hotel.telefone || '');
  const [endereco, setEndereco] = useState(data.hotel.endereco || '');
  const [logoUrl, setLogoUrl] = useState(data.hotel.logoUrl || '');
  const [corPrincipal, setCorPrincipal] = useState(
    sanitizeHex(data.hotel.corPrincipal, '#1B2A41')
  );
  const [corSecundaria, setCorSecundaria] = useState(
    sanitizeHex(data.hotel.corSecundaria, '#8B1E32')
  );
  const [politica, setPolitica] = useState(data.hotel.politicaCancelamento || '');

  const [funcNome, setFuncNome] = useState('');
  const [funcUsuario, setFuncUsuario] = useState('');
  const [funcSenha, setFuncSenha] = useState('');
  const [funcCargo, setFuncCargo] = useState<CargoFuncionario>('RECEPCIONISTA');

  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ tipo: 'ok' | 'erro'; texto: string } | null>(
    null
  );

  if (mode === 'quartos') {
    return (
      <MapaQuartosSection
        slug={slug}
        cargoUsuario={cargoUsuario}
        data={data}
      />
    );
  }

  if (!isAdmin) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center">
        <p className="text-sm font-semibold text-slate-700">
          Acesso restrito ao perfil Administrador.
        </p>
      </div>
    );
  }

  const corPrimariaSegura = sanitizeHex(corPrincipal, '#1B2A41');
  const corSecundariaSegura = sanitizeHex(corSecundaria, '#8B1E32');

  const handleSalvarConfiguracoesSite = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (!HEX_REGEX.test(corPrincipal.trim()) || !HEX_REGEX.test(corSecundaria.trim())) {
      setFeedback({
        tipo: 'erro',
        texto: 'Informe cores válidas no formato hexadecimal (#RRGGBB).',
      });
      return;
    }

    if (!isSafeLogoUrl(logoUrl)) {
      setFeedback({
        tipo: 'erro',
        texto: 'A URL da logo deve começar com / ou https://.',
      });
      return;
    }

    setLoading(true);

    try {
      const res = await fetch(`/api/admin/${encodeURIComponent(slug)}/configuracoes`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nome: hotelNome.trim(),
          telefone: telefone.trim() || null,
          endereco: endereco.trim() || null,
          logoUrl: logoUrl.trim() || null,
          corPrincipal: corPrincipal.trim(),
          corSecundaria: corSecundaria.trim(),
          politicaCancelamento: politica.trim() || null,
        }),
      });

      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setFeedback({
          tipo: 'erro',
          texto: json.error || 'Erro ao salvar configurações do site público.',
        });
        return;
      }

      setFeedback({
        tipo: 'ok',
        texto:
          'Configurações do site público atualizadas! Site público, login e checkout já refletem as mudanças.',
      });
      router.refresh();
    } catch {
      setFeedback({ tipo: 'erro', texto: 'Erro de conexão com o servidor.' });
    } finally {
      setLoading(false);
    }
  };

  const handleCriarFuncionario = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setFeedback(null);

    try {
      const res = await fetch(`/api/admin/${encodeURIComponent(slug)}/funcionarios`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nome: funcNome.trim(),
          usuario: funcUsuario.trim().toLowerCase(),
          senha: funcSenha,
          cargo: funcCargo,
        }),
      });

      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setFeedback({
          tipo: 'erro',
          texto: json.error || 'Erro ao cadastrar colaborador.',
        });
        return;
      }

      setFuncNome('');
      setFuncUsuario('');
      setFuncSenha('');
      setFeedback({ tipo: 'ok', texto: 'Colaborador adicionado à equipe!' });
      router.refresh();
    } catch {
      setFeedback({ tipo: 'erro', texto: 'Erro de conexão com o servidor.' });
    } finally {
      setLoading(false);
    }
  };

  const handleToggleFuncionario = async (id: string, ativoAtual: boolean) => {
    const res = await fetch(`/api/admin/${encodeURIComponent(slug)}/funcionarios`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, ativo: !ativoAtual }),
    });
    if (res.ok) router.refresh();
  };

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          className={`p-4 rounded-2xl border text-sm font-semibold flex items-center gap-2.5 ${
            feedback.tipo === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          {feedback.tipo === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <ShieldAlert className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.texto}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleSalvarConfiguracoesSite}
          className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/80 p-6 sm:p-8 shadow-2xs space-y-5 transition-all"
        >
          <div className="flex items-center gap-3">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
              style={{ backgroundColor: `${corPrimariaSegura}14` }}
            >
              <Palette className="w-5 h-5" style={{ color: corPrimariaSegura }} />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                Configurações do site público
              </h2>
              <p className="text-xs text-slate-500">
                Personalize cores, logo, contato e política exibidos no site público, login e checkout
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nome do Hotel / Pousada
              </label>
              <input
                type="text"
                required
                maxLength={120}
                value={hotelNome}
                onChange={(e) => setHotelNome(e.target.value)}
                className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Telefone / WhatsApp Oficial
              </label>
              <input
                type="text"
                maxLength={30}
                value={telefone}
                onChange={(e) => setTelefone(e.target.value)}
                placeholder="(92) 99999-9999"
                className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Endereço Completo
              </label>
              <input
                type="text"
                maxLength={200}
                value={endereco}
                onChange={(e) => setEndereco(e.target.value)}
                className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                URL da Logo
              </label>
              <input
                type="text"
                maxLength={500}
                value={logoUrl}
                onChange={(e) => setLogoUrl(e.target.value)}
                placeholder="/logo-serpa.jpg"
                className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Cor Principal (Menu e Títulos)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={corPrimariaSegura}
                  onChange={(e) => setCorPrincipal(e.target.value)}
                  className="w-11 h-10 rounded-lg border border-slate-200 cursor-pointer"
                />
                <input
                  type="text"
                  maxLength={7}
                  value={corPrincipal}
                  onChange={(e) => setCorPrincipal(e.target.value)}
                  className="flex-1 px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm font-mono uppercase"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Cor Secundária (Botões e Destaques)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={corSecundariaSegura}
                  onChange={(e) => setCorSecundaria(e.target.value)}
                  className="w-11 h-10 rounded-lg border border-slate-200 cursor-pointer"
                />
                <input
                  type="text"
                  maxLength={7}
                  value={corSecundaria}
                  onChange={(e) => setCorSecundaria(e.target.value)}
                  className="flex-1 px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm font-mono uppercase"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Política de Cancelamento
            </label>
            <input
              type="text"
              maxLength={240}
              value={politica}
              onChange={(e) => setPolitica(e.target.value)}
              placeholder="Até 7 dias antes do check-in"
              className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="text-white font-bold py-3 px-6 rounded-xl text-sm inline-flex items-center gap-2 hover:opacity-95 transition-all disabled:opacity-60 cursor-pointer"
            style={{ backgroundColor: corSecundariaSegura }}
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            Salvar configurações do site
          </button>
        </form>

        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/80 p-6 shadow-2xs space-y-5">
          <div className="flex items-center gap-3">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
              style={{ backgroundColor: `${corPrimariaSegura}14` }}
            >
              <ShieldCheck className="w-5 h-5" style={{ color: corPrimariaSegura }} />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                Quadro de Funcionários
              </h2>
              <p className="text-xs text-slate-500">
                Controle de acessos da recepção e gerência
              </p>
            </div>
          </div>

          <form
            onSubmit={handleCriarFuncionario}
            className="space-y-3 bg-slate-50 p-4 rounded-xl border border-slate-100"
          >
            <p className="text-xs font-bold uppercase text-slate-500">Novo Colaborador</p>
            <input
              type="text"
              required
              maxLength={100}
              value={funcNome}
              onChange={(e) => setFuncNome(e.target.value)}
              placeholder="Nome do colaborador"
              className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm"
            />
            <input
              type="text"
              required
              maxLength={40}
              value={funcUsuario}
              onChange={(e) =>
                setFuncUsuario(
                  e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, '')
                )
              }
              placeholder="Nome de usuário (ex.: joao.recepcao)"
              className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="password"
                required
                minLength={6}
                maxLength={72}
                value={funcSenha}
                onChange={(e) => setFuncSenha(e.target.value)}
                placeholder="Senha inicial"
                className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm"
              />
              <select
                value={funcCargo}
                onChange={(e) => setFuncCargo(e.target.value as CargoFuncionario)}
                className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-xl text-sm"
              >
                <option value="RECEPCIONISTA">Recepcionista</option>
                <option value="ADMIN">Administrador</option>
              </select>
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-xl text-white text-xs font-bold flex items-center justify-center gap-1.5 hover:opacity-95 transition-all disabled:opacity-60 cursor-pointer"
              style={{ backgroundColor: corPrimariaSegura }}
            >
              <Plus className="w-4 h-4" /> Adicionar Funcionário
            </button>
          </form>

          <div className="divide-y divide-slate-100">
            {data.funcionarios.map((f) => (
              <div key={f.id} className="py-3 flex items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-slate-900">{f.nome}</p>
                  <p className="text-xs text-slate-500">
                    @{f.usuario} ·{' '}
                    <strong>
                      {f.cargo === 'ADMIN' ? 'Administrador' : 'Recepcionista'}
                    </strong>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleToggleFuncionario(f.id, f.ativo)}
                  className={`px-3 py-1 rounded-full text-[11px] font-bold transition-colors cursor-pointer ${
                    f.ativo
                      ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                      : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                  }`}
                >
                  {f.ativo ? 'Ativo' : 'Inativo'}
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}