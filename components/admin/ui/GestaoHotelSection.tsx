'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { CargoFuncionario, StatusQuarto } from '@prisma/client';
import { Plus, Save, Loader2, Palette, ShieldCheck, BedDouble } from 'lucide-react';
import { DashboardOverviewData } from '@/services/admin-dashboard.service';

interface GestaoHotelSectionProps {
  mode: 'quartos' | 'configuracoes';
  slug: string;
  cargoUsuario: CargoFuncionario;
  data: DashboardOverviewData;
}

function formatBRL(val: number): string {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val);
}

export default function GestaoHotelSection({
  mode,
  slug,
  cargoUsuario,
  data,
}: GestaoHotelSectionProps) {
  const router = useRouter();
  const isAdmin = cargoUsuario === CargoFuncionario.ADMIN;

  // Estados para Quarto (Novo / Edição)
  const [quartoEditId, setQuartoEditId] = useState<string | null>(null);
  const [numero, setNumero] = useState('');
  const [tipo, setTipo] = useState('');
  const [capacidade, setCapacidade] = useState('2');
  const [valorDiaria, setValorDiaria] = useState('');
  const [statusQuarto, setStatusQuarto] = useState<StatusQuarto>('DISPONIVEL');
  const [descricao, setDescricao] = useState('');
  const [imagemUrl, setImagemUrl] = useState('');

  // Estados para Configurações White-Label
  const [hotelNome, setHotelNome] = useState(data.hotel.nome);
  const [telefone, setTelefone] = useState(data.hotel.telefone || '');
  const [endereco, setEndereco] = useState(data.hotel.endereco || '');
  const [logoUrl, setLogoUrl] = useState(data.hotel.logoUrl || '');
  const [corPrincipal, setCorPrincipal] = useState(data.hotel.corPrincipal);
  const [corSecundaria, setCorSecundaria] = useState(data.hotel.corSecundaria);
  const [politica, setPolitica] = useState(data.hotel.politicaCancelamento || '');

  // Estados para Novo Funcionário (por nome de usuário)
  const [funcNome, setFuncNome] = useState('');
  const [funcUsuario, setFuncUsuario] = useState('');
  const [funcSenha, setFuncSenha] = useState('');
  const [funcCargo, setFuncCargo] = useState<CargoFuncionario>('RECEPCIONISTA');

  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ tipo: 'ok' | 'erro'; texto: string } | null>(
    null
  );

  const handleSalvarQuarto = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setFeedback(null);

    try {
      const metodo = quartoEditId ? 'PATCH' : 'POST';
      const res = await fetch(`/api/admin/${slug}/quartos`, {
        method: metodo,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(quartoEditId ? { id: quartoEditId } : {}),
          numero,
          tipo,
          capacidade: Number(capacidade),
          valorDiaria: Number(valorDiaria),
          status: statusQuarto,
          descricao,
          imagemUrl,
        }),
      });

      const json = await res.json();
      if (!res.ok) {
        setFeedback({ tipo: 'erro', texto: json.error || 'Erro ao salvar acomodação.' });
        return;
      }

      setQuartoEditId(null);
      setNumero('');
      setTipo('');
      setValorDiaria('');
      setDescricao('');
      setImagemUrl('');
      setFeedback({ tipo: 'ok', texto: 'Acomodação salva com sucesso!' });
      router.refresh();
    } finally {
      setLoading(false);
    }
  };

  const selecionarQuartoParaEditar = (q: DashboardOverviewData['quartos'][number]) => {
    setQuartoEditId(q.id);
    setNumero(q.numero);
    setTipo(q.tipo);
    setCapacidade(String(q.capacidade));
    setValorDiaria(String(q.valorDiaria));
    setStatusQuarto(q.status);
    setDescricao(q.descricao || '');
    setImagemUrl(q.imagemUrl || '');
    setFeedback(null);
  };

  const handleSalvarWhiteLabel = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setFeedback(null);

    try {
      const res = await fetch(`/api/admin/${slug}/configuracoes`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nome: hotelNome,
          telefone,
          endereco,
          logoUrl,
          corPrincipal,
          corSecundaria,
          politicaCancelamento: politica,
        }),
      });

      const json = await res.json();
      if (!res.ok) {
        setFeedback({ tipo: 'erro', texto: json.error || 'Erro ao salvar parâmetros.' });
        return;
      }

      setFeedback({
        tipo: 'ok',
        texto: 'Identidade White-Label atualizada! Landing page, login e checkout já refletem as mudanças.',
      });
      router.refresh();
    } finally {
      setLoading(false);
    }
  };

  const handleCriarFuncionario = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setFeedback(null);

    try {
      const res = await fetch(`/api/admin/${slug}/funcionarios`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nome: funcNome,
          usuario: funcUsuario,
          senha: funcSenha,
          cargo: funcCargo,
        }),
      });

      const json = await res.json();
      if (!res.ok) {
        setFeedback({ tipo: 'erro', texto: json.error || 'Erro ao cadastrar funcionário.' });
        return;
      }

      setFuncNome('');
      setFuncUsuario('');
      setFuncSenha('');
      setFeedback({ tipo: 'ok', texto: 'Funcionário adicionado à equipe!' });
      router.refresh();
    } finally {
      setLoading(false);
    }
  };

  const handleToggleFuncionario = async (id: string, ativoAtual: boolean) => {
    const res = await fetch(`/api/admin/${slug}/funcionarios`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, ativo: !ativoAtual }),
    });
    if (res.ok) router.refresh();
  };

  if (mode === 'quartos') {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/80 p-6 shadow-2xs">
          <div className="flex items-center gap-2.5 mb-5">
            <BedDouble className="w-5 h-5" style={{ color: data.hotel.corPrincipal }} />
            <h2 className="text-lg font-semibold text-slate-900">
              Mapa de Quartos e Tarifas ({data.quartos.length})
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {data.quartos.map((q) => (
              <div
                key={q.id}
                className="p-4 rounded-2xl border border-slate-200 hover:border-slate-300 transition-all flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      Quarto {q.numero}
                    </span>
                    <span
                      className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                        q.status === 'DISPONIVEL'
                          ? 'bg-emerald-50 text-emerald-700'
                          : q.status === 'OCUPADO'
                            ? 'bg-red-50 text-red-700'
                            : q.status === 'RESERVADO'
                              ? 'bg-amber-50 text-amber-700'
                              : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {q.status}
                    </span>
                  </div>
                  <h3 className="font-bold text-slate-900">{q.tipo}</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Até {q.capacidade} hóspedes · Diária:{' '}
                    <strong className="text-slate-800">{formatBRL(q.valorDiaria)}</strong>
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => selecionarQuartoParaEditar(q)}
                  className="mt-4 text-xs font-bold self-start hover:underline cursor-pointer"
                  style={{ color: data.hotel.corPrincipal }}
                >
                  Editar acomodação / tarifa →
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/80 p-6 shadow-2xs">
          <h3 className="text-base font-semibold text-slate-900 mb-1">
            {quartoEditId ? `Editando Quarto ${numero}` : 'Nova Acomodação'}
          </h3>
          <p className="text-xs text-slate-500 mb-5">
            {isAdmin
              ? 'Gerencie capacidade, tarifa da diária e disponibilidade.'
              : 'Perfil Recepcionista: permitido atualizar apenas o status físico do quarto.'}
          </p>

          {feedback && (
            <div
              className={`mb-4 p-3 rounded-xl text-xs font-semibold ${
                feedback.tipo === 'ok'
                  ? 'bg-emerald-50 text-emerald-800'
                  : 'bg-red-50 text-red-700'
              }`}
            >
              {feedback.texto}
            </div>
          )}

          <form onSubmit={handleSalvarQuarto} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Número</label>
                <input
                  type="text"
                  required
                  disabled={!isAdmin}
                  value={numero}
                  onChange={(e) => setNumero(e.target.value)}
                  placeholder="101"
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm disabled:bg-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Capacidade
                </label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  required
                  disabled={!isAdmin}
                  value={capacidade}
                  onChange={(e) => setCapacidade(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm disabled:bg-slate-100"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Tipo / Nome Comercial
              </label>
              <input
                type="text"
                required
                disabled={!isAdmin}
                value={tipo}
                onChange={(e) => setTipo(e.target.value)}
                placeholder="Quarto Casal"
                className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm disabled:bg-slate-100"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tarifa Diária (R$)
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  disabled={!isAdmin}
                  value={valorDiaria}
                  onChange={(e) => setValorDiaria(e.target.value)}
                  placeholder="289.00"
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm disabled:bg-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Status</label>
                <select
                  value={statusQuarto}
                  onChange={(e) => setStatusQuarto(e.target.value as StatusQuarto)}
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm bg-white"
                >
                  <option value="DISPONIVEL">Disponível</option>
                  <option value="RESERVADO">Reservado</option>
                  <option value="OCUPADO">Ocupado</option>
                  <option value="MANUTENCAO">Manutenção</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                URL da Foto (opcional)
              </label>
              <input
                type="text"
                disabled={!isAdmin}
                value={imagemUrl}
                onChange={(e) => setImagemUrl(e.target.value)}
                placeholder="/quarto-casal.jpg"
                className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm disabled:bg-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Descrição curta
              </label>
              <textarea
                rows={2}
                disabled={!isAdmin}
                value={descricao}
                onChange={(e) => setDescricao(e.target.value)}
                className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm disabled:bg-slate-100"
              />
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="submit"
                disabled={loading || (!isAdmin && !quartoEditId)}
                className="flex-1 text-white font-bold py-3 px-4 rounded-xl text-sm flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-50 cursor-pointer"
                style={{ backgroundColor: data.hotel.corSecundaria }}
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                {quartoEditId ? 'Salvar Alterações' : 'Cadastrar Quarto'}
              </button>
              {quartoEditId && (
                <button
                  type="button"
                  onClick={() => {
                    setQuartoEditId(null);
                    setNumero('');
                    setTipo('');
                    setValorDiaria('');
                  }}
                  className="px-4 py-3 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 cursor-pointer"
                >
                  Cancelar
                </button>
              )}
            </div>
          </form>
        </div>
      </div>
    );
  }

  // MODO CONFIGURAÇÕES WHITE-LABEL + QUADRO DE FUNCIONÁRIOS
  if (!isAdmin) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center">
        <p className="text-sm font-semibold text-slate-700">
          Acesso restrito ao perfil Administrador / Gerente.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          className={`p-4 rounded-xl text-sm font-semibold ${
            feedback.tipo === 'ok' ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700'
          }`}
        >
          {feedback.texto}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Parâmetros White-Label */}
        <form
          onSubmit={handleSalvarWhiteLabel}
          className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/80 p-6 sm:p-8 shadow-2xs space-y-5"
        >
          <div className="flex items-center gap-2.5">
            <Palette className="w-5 h-5" style={{ color: corPrincipal }} />
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                Parâmetros White-Label do Estabelecimento
              </h2>
              <p className="text-xs text-slate-500">
                Personalize cores, logo, contato e política exibidos na Landing Page, Login e Checkout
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
                Cor Principal (Sidebar e Títulos)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={corPrincipal}
                  onChange={(e) => setCorPrincipal(e.target.value)}
                  className="w-11 h-10 rounded-lg border border-slate-200 cursor-pointer"
                />
                <input
                  type="text"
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
                  value={corSecundaria}
                  onChange={(e) => setCorSecundaria(e.target.value)}
                  className="w-11 h-10 rounded-lg border border-slate-200 cursor-pointer"
                />
                <input
                  type="text"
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
              value={politica}
              onChange={(e) => setPolitica(e.target.value)}
              placeholder="Até 7 dias antes do check-in"
              className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="text-white font-bold py-3 px-6 rounded-xl text-sm inline-flex items-center gap-2 hover:opacity-90 cursor-pointer"
            style={{ backgroundColor: corSecundaria }}
          >
            <Save className="w-4 h-4" />
            Salvar Parâmetros White-Label
          </button>
        </form>

        {/* Quadro de Funcionários */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/80 p-6 shadow-2xs space-y-5">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5" style={{ color: data.hotel.corPrincipal }} />
            <div>
              <h2 className="text-lg font-semibold text-slate-900">Quadro de Funcionários</h2>
              <p className="text-xs text-slate-500">Controle de acessos por unidade hoteleira</p>
            </div>
          </div>

          <form onSubmit={handleCriarFuncionario} className="space-y-3 bg-slate-50 p-4 rounded-xl">
            <p className="text-xs font-bold uppercase text-slate-500">Novo Colaborador</p>
            <input
              type="text"
              required
              value={funcNome}
              onChange={(e) => setFuncNome(e.target.value)}
              placeholder="Nome do colaborador"
              className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm"
            />
            <input
              type="text"
              required
              value={funcUsuario}
              onChange={(e) => setFuncUsuario(e.target.value.toLowerCase().replace(/\s+/g, ''))}
              placeholder="Nome de usuário (ex.: joao.recepcao)"
              className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="password"
                required
                minLength={6}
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
              className="w-full py-2.5 rounded-xl text-white text-xs font-bold flex items-center justify-center gap-1.5 hover:opacity-90 cursor-pointer"
              style={{ backgroundColor: data.hotel.corPrincipal }}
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
                    @{f.usuario} · <strong>{f.cargo}</strong>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleToggleFuncionario(f.id, f.ativo)}
                  className={`px-3 py-1 rounded-full text-[11px] font-bold cursor-pointer ${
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