import React, { useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Check,
  ClipboardPaste,
  FileJson,
  Sparkles,
  Plus,
  Trash2,
  X
} from 'lucide-react';
import {
  getDefaultWeights,
  LEAGUES,
  MAX_TOWN_HALL,
  type AccountStyle,
  type ArmyFocus,
  type ClashAccount,
  type GameJsonImportPreview,
  type MagicInventory,
  type PlayWindow,
  type PriorityWeights
} from '@coc-panel/shared';
import { api } from '../api/client';
import { readClipboardText } from '../utils/mobileNative';
import { GameIcon } from './GameIcon';
import { NumberStepper } from './NumberStepper';

interface OnboardingWizardProps {
  open: boolean;
  onClose: () => void;
  onCreated: (account: ClashAccount) => void;
}

const DAYS_PT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

const DEFAULT_SCHEDULE: PlayWindow[] = [
  { id: 'w_seg', dayOfWeek: 1, startTime: '19:30', endTime: '21:30', label: 'Noite' },
  { id: 'w_qua', dayOfWeek: 3, startTime: '19:30', endTime: '21:30', label: 'Noite' },
  { id: 'w_sex', dayOfWeek: 5, startTime: '19:30', endTime: '22:00', label: 'Sexta Farm' },
  { id: 'w_sab', dayOfWeek: 6, startTime: '14:00', endTime: '17:00', label: 'Tarde Sábado' },
  { id: 'w_dom', dayOfWeek: 0, startTime: '18:00', endTime: '21:00', label: 'Domingo' }
];

export const OnboardingWizard: React.FC<OnboardingWizardProps> = ({
  open,
  onClose,
  onCreated
}) => {
  const [step, setStep] = useState(1);
  const [name, setName] = useState('');
  const [tag, setTag] = useState('');
  const [townHall, setTownHall] = useState(17);
  const [buildersCount, setBuildersCount] = useState(6);
  const [goldPassDiscount, setGoldPassDiscount] = useState<0 | 10 | 15 | 20>(0);
  const [leagueId, setLeagueId] = useState('dragon');
  const [buildersApprentice, setBuildersApprentice] = useState(2);
  const [labAssistant, setLabAssistant] = useState(2);
  const [alchemist, setAlchemist] = useState(0);
  const [prospectorActive, setProspectorActive] = useState(false);

  // Importação de JSON oficial no cadastro
  const [rawJson, setRawJson] = useState('');
  const [jsonPreview, setJsonPreview] = useState<GameJsonImportPreview | null>(null);
  const [jsonError, setJsonError] = useState<string | null>(null);

  // Passo 2: Estratégia & Pesos
  const [style, setStyle] = useState<AccountStyle>('normal');
  const [armyFocus, setArmyFocus] = useState<ArmyFocus>('mixed');
  const [weights, setWeights] = useState<PriorityWeights>(getDefaultWeights('normal'));

  // Passo 3: Agenda & CWL
  const [schedule, setSchedule] = useState<PlayWindow[]>(DEFAULT_SCHEDULE);
  const [cwlEnabled, setCwlEnabled] = useState(true);
  const [cwlStart, setCwlStart] = useState(1);
  const [cwlEnd, setCwlEnd] = useState(8);
  const [warsPerWeek, setWarsPerWeek] = useState(2);
  const [winRate, setWinRate] = useState(0.65);

  // Passo 4: Itens Mágicos & Minérios
  const [magicItems, setMagicItems] = useState<MagicInventory>({
    hammer_of_building: 0,
    hammer_of_fighting: 0,
    hammer_of_spells: 0,
    hammer_of_heroes: 0,
    book_of_building: 0,
    book_of_fighting: 0,
    book_of_spells: 0,
    book_of_heroes: 0,
    book_of_everything: 0,
    builder_potion: 2,
    research_potion: 1,
    pet_potion: 0
  });
  const [leagueMedals, setLeagueMedals] = useState(0);
  const [estimatedCwlMedals, setEstimatedCwlMedals] = useState(280);
  const [ores, setOres] = useState({ shiny: 1000, glowy: 120, starry: 15 });

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleStyleChange = (next: AccountStyle) => {
    setStyle(next);
    setWeights(getDefaultWeights(next));
  };

  const handlePreviewJson = async () => {
    setJsonError(null);
    if (!rawJson.trim()) return;
    try {
      const preview = await api.previewJsonStandalone(rawJson);
      setJsonPreview(preview);
      if (preview.detectedTownHall) setTownHall(preview.detectedTownHall);
      if (preview.detectedTag && !tag) setTag(preview.detectedTag);
    } catch (err) {
      setJsonPreview(null);
      setJsonError(err instanceof Error ? err.message : 'JSON inválido.');
    }
  };

  const addWindow = () => {
    setSchedule((prev) => [
      ...prev,
      {
        id: `w_${Date.now()}`,
        dayOfWeek: 2,
        startTime: '20:00',
        endTime: '22:00',
        label: 'Sessão Extra'
      }
    ]);
  };

  const handleSubmit = async () => {
    if (!name.trim()) {
      setError('Dê um nome para sua conta (ex: "Principal" ou "Coringa CV16").');
      setStep(1);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const created = await api.createAccount({
        name: name.trim(),
        tag: tag.trim() || undefined,
        townHall,
        buildersCount,
        goldPassDiscount,
        leagueId,
        style,
        armyFocus,
        priorityWeights: weights,
        helpers: { buildersApprentice, labAssistant, alchemist, prospectorActive },
        cwl: {
          enabled: cwlEnabled,
          startDayOfMonth: cwlStart,
          endDayOfMonth: cwlEnd,
          regularWarDays: [1, 3, 5],
          warsPerWeek,
          estimatedWinRate: winRate
        },
        schedule,
        magicItems,
        leagueMedals,
        estimatedCwlMedals,
        ores,
        importRawJson: rawJson.trim() || undefined
      });
      onCreated(created);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao criar conta.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm">
      <div className="card-glass flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden border-amber-500/30">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div>
            <h2 className="text-lg font-bold text-amber-400 flex items-center gap-2">
              <Sparkles className="h-5 w-5" />
              Cadastro Interativo de Conta ({step}/4)
            </h2>
            <p className="text-xs text-slate-400">
              Extraímos todos os dados da sua vila e rotina para cálculos exatos de agenda e prioridade.
            </p>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Barra de passos */}
        <div className="grid grid-cols-4 gap-1 bg-obsidian-950/80 px-6 py-2.5 text-xs">
          {['1. Vila & JSON', '2. Estilo & Foco', '3. Agenda & CWL', '4. Itens & Minérios'].map(
            (label, idx) => (
              <button
                key={label}
                type="button"
                onClick={() => setStep(idx + 1)}
                className={`rounded-lg py-1.5 font-medium transition ${
                  step === idx + 1
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                    : step > idx + 1
                      ? 'text-emerald-400'
                      : 'text-slate-500'
                }`}
              >
                {label}
              </button>
            )
          )}
        </div>

        {/* Conteúdo */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {step === 1 && (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">Nome da Conta *</label>
                  <input
                    className="input-field"
                    placeholder="Ex: Vila Principal, Coringa CV16..."
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">
                    #TAG do Jogador (opcional para API oficial)
                  </label>
                  <input
                    className="input-field"
                    placeholder="#2PP9Q0..."
                    value={tag}
                    onChange={(e) => setTag(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <div>
                  <label className="mb-1 block text-xs text-slate-400">Centro de Vila (CV)</label>
                  <select
                    className="input-field"
                    value={townHall}
                    onChange={(e) => setTownHall(Number(e.target.value))}
                  >
                    {Array.from({ length: MAX_TOWN_HALL }, (_, i) => i + 1).map((th) => (
                      <option key={th} value={th}>
                        CV {th}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-400">Construtores</label>
                  <select
                    className="input-field"
                    value={buildersCount}
                    onChange={(e) => setBuildersCount(Number(e.target.value))}
                  >
                    {[2, 3, 4, 5, 6].map((b) => (
                      <option key={b} value={b}>
                        {b} Construtores
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-400">Passe Dourado</label>
                  <select
                    className="input-field"
                    value={goldPassDiscount}
                    onChange={(e) => setGoldPassDiscount(Number(e.target.value) as 0 | 10 | 15 | 20)}
                  >
                    <option value={0}>Sem Passe (0%)</option>
                    <option value={10}>10% Desconto</option>
                    <option value={15}>15% Desconto</option>
                    <option value={20}>20% Desconto</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-400">Liga Ranqueada</label>
                  <select
                    className="input-field"
                    value={leagueId}
                    onChange={(e) => setLeagueId(e.target.value)}
                  >
                    {LEAGUES.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.namePt}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 rounded-xl border border-slate-800 bg-obsidian-950/60 p-4">
                <div>
                  <label className="mb-1 flex justify-between text-xs text-slate-300">
                    <span>Aprendiz de Construtor (economiza {buildersApprentice}h/dia)</span>
                    <strong className="text-amber-400">Nv. {buildersApprentice}</strong>
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={8}
                    value={buildersApprentice}
                    onChange={(e) => setBuildersApprentice(Number(e.target.value))}
                    className="w-full accent-amber-500"
                  />
                </div>
                <div>
                  <label className="mb-1 flex justify-between text-xs text-slate-300">
                    <span>Assistente de Laboratório (economiza {labAssistant}h/dia)</span>
                    <strong className="text-cyan-400">Nv. {labAssistant}</strong>
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={12}
                    value={labAssistant}
                    onChange={(e) => setLabAssistant(Number(e.target.value))}
                    className="w-full accent-cyan-400"
                  />
                </div>
                <div>
                  <label className="mb-1 flex justify-between text-xs text-slate-300">
                    <span>Alquimista (converte recursos diariamente)</span>
                    <strong className="text-fuchsia-400">Nv. {alchemist}</strong>
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={7}
                    value={alchemist}
                    onChange={(e) => setAlchemist(Number(e.target.value))}
                    className="w-full accent-fuchsia-500"
                  />
                </div>
                <label className="flex items-center gap-2 text-xs text-slate-300 self-center">
                  <input
                    type="checkbox"
                    checked={prospectorActive}
                    onChange={(e) => setProspectorActive(e.target.checked)}
                    className="h-4 w-4 accent-amber-500"
                  />
                  Prospector ativo (Passe Dourado — conversão diária de Minérios)
                </label>
              </div>

              {/* Importação de JSON oficial do jogo já no cadastro */}
              <div className="space-y-2 rounded-xl border border-fuchsia-500/30 bg-fuchsia-950/15 p-4">
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-2 text-xs font-semibold text-fuchsia-300">
                    <FileJson className="h-4 w-4" />
                    Importar JSON Oficial do Clash of Clans (opcional, preenche TUDO!)
                  </label>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={async () => {
                        setJsonError(null);
                        try {
                          const txt = await readClipboardText();
                          setRawJson(txt);
                          const preview = await api.previewJsonStandalone(txt);
                          setJsonPreview(preview);
                          if (preview.detectedTownHall) setTownHall(preview.detectedTownHall);
                          if (preview.detectedTag && !tag) setTag(preview.detectedTag);
                        } catch (err) {
                          setJsonError(err instanceof Error ? err.message : 'Erro ao colar JSON.');
                        }
                      }}
                      className="btn-ghost py-1 text-xs"
                    >
                      <ClipboardPaste className="h-3.5 w-3.5" /> Colar JSON
                    </button>
                    <button
                      type="button"
                      onClick={handlePreviewJson}
                      disabled={!rawJson.trim()}
                      className="btn-ghost py-1 text-xs"
                    >
                      Analisar JSON
                    </button>
                  </div>
                </div>
                <p className="text-xs text-slate-400">
                  No jogo: Configurações → Mais Configurações → Exportar Dados da Vila → cole abaixo.
                </p>
                <textarea
                  rows={3}
                  value={rawJson}
                  onChange={(e) => setRawJson(e.target.value)}
                  placeholder='{"tag":"#...","buildings":[{"data":1000001,"lvl":16}, ...]}'
                  className="input-field font-mono text-xs"
                />
                {jsonError && <p className="text-xs text-rose-400">{jsonError}</p>}
                {jsonPreview && (
                  <div className="rounded-lg bg-emerald-950/40 border border-emerald-500/30 p-2.5 text-xs text-emerald-200">
                    <strong>{jsonPreview.summaryPt}</strong>
                    {jsonPreview.detectedTownHall && ` • CV detectado: ${jsonPreview.detectedTownHall}`}
                  </div>
                )}
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <div>
                <h3 className="mb-2 text-sm font-semibold text-slate-200">Estilo de Progressão</h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => handleStyleChange('normal')}
                    className={`rounded-2xl border p-4 text-left transition ${
                      style === 'normal'
                        ? 'border-amber-400 bg-amber-500/10'
                        : 'border-slate-800 bg-obsidian-950/60 hover:border-slate-700'
                    }`}
                  >
                    <div className="font-bold text-slate-100">Conta Normal (Maxing)</div>
                    <p className="mt-1 text-xs text-slate-400">
                      Equilibra ofensiva, heróis e todas as defesas antes de subir de CV.
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStyleChange('coringa')}
                    className={`rounded-2xl border p-4 text-left transition ${
                      style === 'coringa'
                        ? 'border-fuchsia-400 bg-fuchsia-500/10'
                        : 'border-slate-800 bg-obsidian-950/60 hover:border-slate-700'
                    }`}
                  >
                    <div className="font-bold text-fuchsia-300">Conta Coringa (Strategic Rush)</div>
                    <p className="mt-1 text-xs text-slate-400">
                      Foco extremo em Heróis, Ofensiva, Equipamentos e Depósitos; adia defesas leves (Canhões/Morteiros).
                    </p>
                  </button>
                </div>
              </div>

              <div>
                <h3 className="mb-2 text-sm font-semibold text-slate-200">
                  Foco do Laboratório & Pets (Tropas, Feitiços e Animais)
                </h3>
                <div className="grid grid-cols-3 gap-3">
                  {(
                    [
                      ['mixed', 'Misto (Meta Geral)', 'Equilibra as tropas/feitiços mais fortes do jogo'],
                      ['flying', 'Aéreo (Flying)', 'Dragões, Balões, Hydra, Clone, Gelo, Príncipe Servo'],
                      ['ground', 'Terrestre (Ground)', 'Cavaleira de Raiz, Curadoras, Valquíria, Cura, Crescimento']
                    ] as const
                  ).map(([val, title, desc]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setArmyFocus(val)}
                      className={`rounded-xl border p-3 text-left transition ${
                        armyFocus === val
                          ? 'border-amber-400 bg-amber-500/10'
                          : 'border-slate-800 bg-obsidian-950/60'
                      }`}
                    >
                      <div className="text-sm font-bold text-slate-100">{title}</div>
                      <p className="mt-1 text-[11px] text-slate-400">{desc}</p>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-3 rounded-xl border border-slate-800 bg-obsidian-950/60 p-4">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Ajuste Fino de Prioridades (Sliders)
                </h4>
                {(
                  [
                    ['offense', 'Ofensiva (Castelo, Lab, Acampamentos)'],
                    ['heroes', 'Heróis'],
                    ['coreDefenses', 'Defesas Core (Monólito, Águia, Inferno, Dispersor)'],
                    ['lightDefenses', 'Defesas Leves & Armadilhas'],
                    ['resources', 'Depósitos & Recursos'],
                    ['shortUpgrades', 'Preferência por Encaixe na Agenda (Anti-Idle)']
                  ] as const
                ).map(([key, label]) => (
                  <div key={key}>
                    <div className="flex justify-between text-xs text-slate-300">
                      <span>{label}</span>
                      <strong className="text-amber-400">{weights[key]}/10</strong>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={10}
                      value={weights[key]}
                      onChange={(e) =>
                        setWeights((prev) => ({ ...prev, [key]: Number(e.target.value) }))
                      }
                      className="w-full accent-amber-500"
                    />
                  </div>
                ))}
              </div>
            </>
          )}

          {step === 3 && (
            <>
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-slate-200">
                    Dias e Horários em que você tem tempo para jogar e farmar
                  </h3>
                  <p className="text-xs text-slate-400">
                    Usamos esses blocos para calcular o horário ideal de login e evitar construtores ociosos.
                  </p>
                </div>
                <button type="button" onClick={addWindow} className="btn-ghost text-xs">
                  <Plus className="h-3.5 w-3.5" /> Adicionar Bloco
                </button>
              </div>

              <div className="space-y-2">
                {schedule.map((w, idx) => (
                  <div
                    key={w.id}
                    className="grid grid-cols-12 items-center gap-2 rounded-xl border border-slate-800 bg-obsidian-950/70 p-2.5"
                  >
                    <select
                      className="input-field col-span-3 py-1.5 text-xs"
                      value={w.dayOfWeek}
                      onChange={(e) => {
                        const copy = [...schedule];
                        copy[idx] = { ...w, dayOfWeek: Number(e.target.value) };
                        setSchedule(copy);
                      }}
                    >
                      {DAYS_PT.map((d, i) => (
                        <option key={d} value={i}>
                          {d}
                        </option>
                      ))}
                    </select>
                    <input
                      type="time"
                      className="input-field col-span-3 py-1.5 text-xs"
                      value={w.startTime}
                      onChange={(e) => {
                        const copy = [...schedule];
                        copy[idx] = { ...w, startTime: e.target.value };
                        setSchedule(copy);
                      }}
                    />
                    <input
                      type="time"
                      className="input-field col-span-3 py-1.5 text-xs"
                      value={w.endTime}
                      onChange={(e) => {
                        const copy = [...schedule];
                        copy[idx] = { ...w, endTime: e.target.value };
                        setSchedule(copy);
                      }}
                    />
                    <input
                      type="text"
                      placeholder="Rótulo"
                      className="input-field col-span-2 py-1.5 text-xs"
                      value={w.label ?? ''}
                      onChange={(e) => {
                        const copy = [...schedule];
                        copy[idx] = { ...w, label: e.target.value };
                        setSchedule(copy);
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => setSchedule(schedule.filter((_, i) => i !== idx))}
                      className="col-span-1 flex justify-center text-rose-400 hover:text-rose-300"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>

              {/* Modo CWL & Guerras */}
              <div className="space-y-3 rounded-xl border border-slate-800 bg-obsidian-950/60 p-4">
                <label className="flex items-center gap-2 text-sm font-semibold text-amber-300">
                  <input
                    type="checkbox"
                    checked={cwlEnabled}
                    onChange={(e) => setCwlEnabled(e.target.checked)}
                    className="h-4 w-4 accent-amber-500"
                  />
                  Modo CWL (bloquear sugestão de colocar Heróis para dormir durante a Liga)
                </label>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div>
                    <label className="mb-1 block text-xs text-slate-400">CWL Início (dia mês)</label>
                    <NumberStepper
                      value={cwlStart}
                      onChange={setCwlStart}
                      min={1}
                      max={28}
                      size="sm"
                      ariaLabel="Dia início CWL"
                      className="w-full"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-slate-400">CWL Fim (dia mês)</label>
                    <NumberStepper
                      value={cwlEnd}
                      onChange={setCwlEnd}
                      min={1}
                      max={31}
                      size="sm"
                      ariaLabel="Dia fim CWL"
                      className="w-full"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-slate-400">Guerras/semana</label>
                    <NumberStepper
                      value={warsPerWeek}
                      onChange={setWarsPerWeek}
                      min={0}
                      max={3.5}
                      step={0.5}
                      size="sm"
                      ariaLabel="Guerras por semana"
                      className="w-full"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-slate-400">Taxa de vitória ({Math.round(winRate * 100)}%)</label>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={winRate}
                      onChange={(e) => setWinRate(Number(e.target.value))}
                      className="mt-2 w-full accent-amber-500"
                    />
                  </div>
                </div>
              </div>
            </>
          )}

          {step === 4 && (
            <>
              <div>
                <h3 className="mb-2 text-sm font-semibold text-slate-200">
                  Estoque Atual de Itens Mágicos
                </h3>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {(
                    [
                      ['hammer_of_building', 'Martelo Construção'],
                      ['hammer_of_fighting', 'Martelo Luta'],
                      ['hammer_of_spells', 'Martelo Feitiços'],
                      ['hammer_of_heroes', 'Martelo Heróis'],
                      ['book_of_building', 'Livro Construção'],
                      ['book_of_fighting', 'Livro Luta'],
                      ['book_of_spells', 'Livro Feitiços'],
                      ['book_of_heroes', 'Livro Heróis'],
                      ['book_of_everything', 'Livro de Tudo'],
                      ['builder_potion', 'Poção Construtor'],
                      ['research_potion', 'Poção Pesquisa'],
                      ['pet_potion', 'Poção Animais']
                    ] as const
                  ).map(([key, label]) => (
                    <div
                      key={key}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-obsidian-950/70 p-2.5"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <GameIcon entityId={key} size={30} />
                        <span className="truncate text-xs text-slate-200">{label}</span>
                      </div>
                      <NumberStepper
                        value={magicItems[key]}
                        onChange={(v) => setMagicItems((prev) => ({ ...prev, [key]: v }))}
                        min={0}
                        max={20}
                        size="sm"
                        ariaLabel={label}
                        valueClassName="text-amber-300"
                        className="w-[106px] shrink-0"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 rounded-xl border border-amber-500/30 bg-amber-500/5 p-3.5">
                <div>
                  <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                    <GameIcon entityId="war_medals" size={20} title="Medalhas de Liga (CWL)" />
                    <span>Medalhas de Liga (CWL) Atuais (máx 2500)</span>
                  </label>
                  <NumberStepper
                    value={leagueMedals}
                    onChange={setLeagueMedals}
                    min={0}
                    max={2500}
                    step={10}
                    ariaLabel="Medalhas de Liga Atuais"
                    valueClassName="text-amber-300 font-bold"
                    className="w-full"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-300">
                    Estimativa de Medalhas por CWL mensal
                  </label>
                  <NumberStepper
                    value={estimatedCwlMedals}
                    onChange={setEstimatedCwlMedals}
                    min={0}
                    max={1000}
                    step={10}
                    ariaLabel="Estimativa de Medalhas CWL"
                    className="w-full"
                  />
                </div>
              </div>

              <div>
                <h3 className="mb-2 text-sm font-semibold text-slate-200">
                  Minérios Atuais (para Calculadora de Equipamentos)
                </h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {(
                    [
                      ['shiny', 'Brilhante', 'ore_shiny', 100],
                      ['glowy', 'Reluzente', 'ore_glowy', 10],
                      ['starry', 'Estrelado', 'ore_starry', 5]
                    ] as const
                  ).map(([key, label, iconId, oreStep]) => (
                    <div key={key} className="rounded-xl border border-slate-800 bg-obsidian-950/70 p-3">
                      <div className="mb-2 flex items-center gap-2">
                        <GameIcon entityId={iconId} size={28} />
                        <span className="text-xs font-medium text-slate-300">{label}</span>
                      </div>
                      <NumberStepper
                        value={ores[key]}
                        onChange={(v) => setOres((prev) => ({ ...prev, [key]: v }))}
                        min={0}
                        step={oreStep}
                        ariaLabel={`Minério ${label}`}
                        className="w-full"
                      />
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {error && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-950/50 px-3.5 py-2.5 text-sm text-rose-200">
              {error}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-800 bg-obsidian-950/70 px-6 py-4">
          <button
            type="button"
            disabled={step === 1}
            onClick={() => setStep((s) => Math.max(1, s - 1))}
            className="btn-ghost"
          >
            <ChevronLeft className="h-4 w-4" /> Anterior
          </button>
          {step < 4 ? (
            <button type="button" onClick={() => setStep((s) => s + 1)} className="btn-gold">
              Próximo <ChevronRight className="h-4 w-4" />
            </button>
          ) : (
            <button type="button" disabled={saving} onClick={handleSubmit} className="btn-gold">
              <Check className="h-4 w-4" />
              {saving ? 'Criptografando e Salvando...' : 'Criar Conta'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
