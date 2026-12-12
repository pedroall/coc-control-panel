import React, { useState } from 'react';
import {
  ClipboardPaste,
  FileJson,
  RefreshCw,
  Save,
  Trash2,
  Plus,
  CheckCircle2,
  ArrowRight
} from 'lucide-react';
import {
  getDefaultWeights,
  LEAGUES,
  MAX_TOWN_HALL,
  normalizeLeagueId,
  type ClashAccount,
  type GameJsonImportPreview
} from '@coc-panel/shared';
import { api, type AccountInsightsResponse } from '../../api/client';
import { readClipboardText } from '../../utils/mobileNative';
import { GameIcon } from '../GameIcon';
import { ActionGuidanceBanner } from '../ActionGuidanceBanner';
import { NumberStepper } from '../NumberStepper';

interface ProfileImportTabProps {
  insights: AccountInsightsResponse;
  onRefresh: () => void;
  onDeleted: () => void;
}

const DAYS_PT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

export const ProfileImportTab: React.FC<ProfileImportTabProps> = ({
  insights,
  onRefresh,
  onDeleted
}) => {
  const { account } = insights;
  const [draft, setDraft] = useState<ClashAccount>({
    ...account,
    leagueId: normalizeLeagueId(account.leagueId)
  });
  const [saving, setSaving] = useState(false);
  const [syncingApi, setSyncingApi] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Importação JSON oficial + Diff visual
  const [rawJson, setRawJson] = useState('');
  const [diffPreview, setDiffPreview] = useState<GameJsonImportPreview | null>(null);
  const [applyingJson, setApplyingJson] = useState(false);

  const handleSaveProfile = async () => {
    setSaving(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await api.updateAccount(account.id, draft);
      setStatusMsg('Perfil e agenda atualizados no banco criptografado!');
      onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao salvar perfil.');
    } finally {
      setSaving(false);
    }
  };

  const handleSyncApi = async () => {
    setSyncingApi(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await api.syncCocApi(account.id);
      setStatusMsg(
        `API Oficial sincronizada (${res.playerName}): ${res.syncedFields} campos atualizados!`
      );
      onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro na sincronização via API.');
    } finally {
      setSyncingApi(false);
    }
  };

  const handlePreviewJson = async () => {
    setErrorMsg(null);
    setDiffPreview(null);
    try {
      const preview = await api.previewJsonAccount(account.id, rawJson);
      setDiffPreview(preview);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'JSON inválido.');
    }
  };

  const handleApplyJson = async () => {
    setApplyingJson(true);
    setErrorMsg(null);
    try {
      const res = await api.applyJsonAccount(account.id, rawJson);
      setDiffPreview(null);
      setRawJson('');
      setStatusMsg(`Importação aplicada! ${res.preview.summaryPt}`);
      onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao aplicar JSON.');
    } finally {
      setApplyingJson(false);
    }
  };

  const handleDelete = async () => {
    if (!confirm(`Tem certeza que deseja excluir a conta "${account.name}"?`)) return;
    await api.deleteAccount(account.id);
    onDeleted();
  };

  const lastImportText = account.lastJsonImportAt
    ? new Date(account.lastJsonImportAt).toLocaleString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit'
      })
    : 'Nunca importado';

  return (
    <div className="space-y-6">
      <ActionGuidanceBanner
        tone={!account.lastJsonImportAt || account.schedule.length === 0 ? 'warning' : 'info'}
        title="Mantenha sua vila calibrada para cálculos precisos"
        summary={`Última importação do JSON oficial: ${lastImportText}. ${account.schedule.length === 0 ? 'Você ainda não cadastrou seus horários livres semanais — adicione abaixo para ativar os horários ideais de login.' : `Você tem ${account.schedule.length} bloco(s) semanal(is) configurado(s) alimentando a agenda inteligente.`}`}
        bullets={[
          'Reimporte o JSON do jogo sempre que subir de CV ou concluir vários upgrades para ver o Diff Visual antes de aplicar.',
          'Manter Passe Dourado, Aprendiz, Assistente e dias de CWL corretos garante previsões exatas em todas as abas.'
        ]}
      />

      {statusMsg && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/40 px-4 py-3 text-sm text-emerald-200">
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 px-4 py-3 text-sm text-rose-200">
          {errorMsg}
        </div>
      )}

      {/* Importação Oficial de JSON com Visual Diff + API Oficial */}
      <div className="card-glass p-5 space-y-4 border-fuchsia-500/35">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 text-base font-bold text-fuchsia-300">
              <FileJson className="h-5 w-5" />
              Importar Dados Oficiais do Jogo (JSON com Diff Visual) & API
            </h3>
            <p className="text-xs text-slate-400">
              No Clash of Clans: Configurações → Mais Configurações → Exportar Dados da Vila. Cole
              abaixo para detectar automaticamente construções, heróis, tropas, pets, equipamentos e
              timers!
            </p>
          </div>
          <button
            type="button"
            onClick={handleSyncApi}
            disabled={syncingApi || !draft.tag}
            className="btn-ghost text-xs"
            title="Sincroniza tropas, feitiços, heróis, pets e equipamentos via COC_API_KEY no backend"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncingApi ? 'animate-spin' : ''}`} />
            Sincronizar API Oficial ({draft.tag || 'sem #TAG'})
          </button>
        </div>

        <textarea
          rows={4}
          value={rawJson}
          onChange={(e) => setRawJson(e.target.value)}
          placeholder='Cole aqui o JSON exportado do Clash of Clans: {"tag":"#...","buildings":[...],"heroes":[...]}'
          className="input-field font-mono text-xs"
        />

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={async () => {
              setErrorMsg(null);
              try {
                const txt = await readClipboardText();
                setRawJson(txt);
                const preview = await api.previewJsonAccount(account.id, txt);
                setDiffPreview(preview);
              } catch (err) {
                setErrorMsg(err instanceof Error ? err.message : 'Erro ao colar JSON.');
              }
            }}
            className="btn-ghost text-xs"
          >
            <ClipboardPaste className="h-3.5 w-3.5" /> Colar do Jogo (1 Toque)
          </button>
          <button
            type="button"
            disabled={!rawJson.trim()}
            onClick={handlePreviewJson}
            className="btn-secondary text-xs"
          >
            Gerar Diff Visual
          </button>
        </div>

        {diffPreview && (
          <div className="space-y-3 rounded-2xl border border-amber-500/40 bg-obsidian-950/90 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm font-bold text-amber-300">{diffPreview.summaryPt}</div>
              <button
                type="button"
                disabled={applyingJson}
                onClick={handleApplyJson}
                className="btn-gold py-1.5 text-xs"
              >
                <CheckCircle2 className="h-4 w-4" />
                {applyingJson ? 'Aplicando...' : 'Confirmar e Aplicar Alterações'}
              </button>
            </div>

            {diffPreview.changes.length > 0 && (
              <div className="grid max-h-60 grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
                {diffPreview.changes.map((c) => (
                  <div
                    key={c.entityId}
                    className="flex items-center gap-2 rounded-xl border border-slate-800 bg-obsidian-900 p-2 text-xs"
                  >
                    <GameIcon entityId={c.entityId} size={32} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-semibold text-slate-100">{c.namePt}</div>
                      <div className="flex items-center gap-1 text-emerald-400 font-bold">
                        <span>Nv.{c.previousLevel}</span>
                        <ArrowRight className="h-3 w-3" />
                        <span>Nv.{c.newLevel}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {diffPreview.detectedHelpers && (
              <div className="rounded-xl border border-fuchsia-500/30 bg-fuchsia-950/30 px-3 py-2 text-xs text-fuchsia-200">
                Ajudantes detectados no JSON:{' '}
                {diffPreview.detectedHelpers.buildersApprentice !== undefined &&
                  `Aprendiz Nv.${diffPreview.detectedHelpers.buildersApprentice} `}
                {diffPreview.detectedHelpers.labAssistant !== undefined &&
                  `• Assistente Lab Nv.${diffPreview.detectedHelpers.labAssistant} `}
                {diffPreview.detectedHelpers.alchemist !== undefined &&
                  `• Alquimista Nv.${diffPreview.detectedHelpers.alchemist} `}
                {diffPreview.detectedHelpers.prospectorActive !== undefined &&
                  `• Prospector ${diffPreview.detectedHelpers.prospectorActive ? 'Ativo' : 'Inativo'}`}
              </div>
            )}

            {diffPreview.detectedTimers.length > 0 && (
              <div className="space-y-1">
                <div className="text-xs font-semibold text-cyan-300">
                  Timers ativos detectados no JSON:
                </div>
                <div className="flex flex-wrap gap-2">
                  {diffPreview.detectedTimers.map((t) => (
                    <span
                      key={`${t.entityId}-${t.toLevel}`}
                      className="rounded-lg border border-cyan-500/30 bg-cyan-950/40 px-2.5 py-1 text-xs text-cyan-200"
                    >
                      {t.namePt} → Nv.{t.toLevel} ({Math.round(t.remainingSeconds / 3600)}h restantes)
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Dados da Conta, Estilo, Helpers & CWL */}
      <div className="card-glass p-5 space-y-5">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-100">Configurações da Conta & Rotina</h3>
          <button onClick={handleSaveProfile} disabled={saving} className="btn-gold text-xs">
            <Save className="h-4 w-4" /> {saving ? 'Salvando...' : 'Salvar Alterações'}
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs text-slate-400">Nome</label>
            <input
              className="input-field py-2"
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-400">#TAG</label>
            <input
              className="input-field py-2"
              value={draft.tag ?? ''}
              onChange={(e) => setDraft({ ...draft, tag: e.target.value })}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-400">Centro de Vila</label>
            <select
              className="input-field py-2"
              value={draft.townHall}
              onChange={(e) => setDraft({ ...draft, townHall: Number(e.target.value) })}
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
              className="input-field py-2"
              value={draft.buildersCount}
              onChange={(e) => setDraft({ ...draft, buildersCount: Number(e.target.value) })}
            >
              {[2, 3, 4, 5, 6].map((b) => (
                <option key={b} value={b}>
                  {b} Construtores
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs text-slate-400">Estilo</label>
            <select
              className="input-field py-2"
              value={draft.style}
              onChange={(e) => {
                const st = e.target.value as 'normal' | 'coringa';
                setDraft({ ...draft, style: st, priorityWeights: getDefaultWeights(st) });
              }}
            >
              <option value="normal">Normal (Maxing)</option>
              <option value="coringa">Coringa (Strategic Rush)</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-400">Foco do Exército</label>
            <select
              className="input-field py-2"
              value={draft.armyFocus}
              onChange={(e) =>
                setDraft({ ...draft, armyFocus: e.target.value as 'mixed' | 'flying' | 'ground' })
              }
            >
              <option value="mixed">Misto (Mixed)</option>
              <option value="flying">Aéreo (Flying)</option>
              <option value="ground">Terrestre (Ground)</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-400">Passe Dourado</label>
            <select
              className="input-field py-2"
              value={draft.goldPassDiscount}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  goldPassDiscount: Number(e.target.value) as 0 | 10 | 15 | 20
                })
              }
            >
              <option value={0}>0% (F2P)</option>
              <option value={10}>10%</option>
              <option value={15}>15%</option>
              <option value={20}>20%</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-400">Liga Ranqueada</label>
            <select
              className="input-field py-2"
              value={normalizeLeagueId(draft.leagueId)}
              onChange={(e) => setDraft({ ...draft, leagueId: e.target.value })}
            >
              {LEAGUES.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.namePt}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Ajudantes & CWL */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 rounded-xl border border-slate-800 bg-obsidian-950/60 p-4">
          <div className="space-y-3">
            <h4 className="text-xs font-bold uppercase text-slate-400">Ajudantes Diários</h4>
            <div>
              <div className="flex justify-between text-xs text-slate-300">
                <span>Aprendiz de Construtor</span>
                <strong className="text-amber-400">Nv.{draft.helpers.buildersApprentice}</strong>
              </div>
              <input
                type="range"
                min={0}
                max={8}
                value={draft.helpers.buildersApprentice}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    helpers: { ...draft.helpers, buildersApprentice: Number(e.target.value) }
                  })
                }
                className="w-full accent-amber-500"
              />
            </div>
            <div>
              <div className="flex justify-between text-xs text-slate-300">
                <span>Assistente de Laboratório</span>
                <strong className="text-cyan-400">Nv.{draft.helpers.labAssistant}</strong>
              </div>
              <input
                type="range"
                min={0}
                max={12}
                value={draft.helpers.labAssistant}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    helpers: { ...draft.helpers, labAssistant: Number(e.target.value) }
                  })
                }
                className="w-full accent-cyan-400"
              />
            </div>
            <div>
              <div className="flex justify-between text-xs text-slate-300">
                <span>Alquimista (conversão de recursos)</span>
                <strong className="text-fuchsia-400">Nv.{draft.helpers.alchemist ?? 0}</strong>
              </div>
              <input
                type="range"
                min={0}
                max={7}
                value={draft.helpers.alchemist ?? 0}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    helpers: { ...draft.helpers, alchemist: Number(e.target.value) }
                  })
                }
                className="w-full accent-fuchsia-500"
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={Boolean(draft.helpers.prospectorActive)}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    helpers: { ...draft.helpers, prospectorActive: e.target.checked }
                  })
                }
                className="accent-amber-500"
              />
              Prospector ativo (Passe Dourado — conversão diária de Minérios)
            </label>
          </div>

          <div className="space-y-3">
            <label className="flex items-center gap-2 text-xs font-bold text-amber-300">
              <input
                type="checkbox"
                checked={draft.cwl.enabled}
                onChange={(e) =>
                  setDraft({ ...draft, cwl: { ...draft.cwl, enabled: e.target.checked } })
                }
                className="accent-amber-500"
              />
              Trava de Heróis na CWL (dias {draft.cwl.startDayOfMonth} a {draft.cwl.endDayOfMonth})
            </label>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-[11px] text-slate-400">Início CWL</label>
                <NumberStepper
                  value={draft.cwl.startDayOfMonth}
                  onChange={(v) =>
                    setDraft({
                      ...draft,
                      cwl: { ...draft.cwl, startDayOfMonth: v }
                    })
                  }
                  min={1}
                  max={28}
                  size="sm"
                  ariaLabel="Dia início CWL"
                  className="w-full"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-slate-400">Fim CWL</label>
                <NumberStepper
                  value={draft.cwl.endDayOfMonth}
                  onChange={(v) =>
                    setDraft({
                      ...draft,
                      cwl: { ...draft.cwl, endDayOfMonth: v }
                    })
                  }
                  min={1}
                  max={31}
                  size="sm"
                  ariaLabel="Dia fim CWL"
                  className="w-full"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-slate-400">Guerras/sem</label>
                <NumberStepper
                  value={draft.cwl.warsPerWeek}
                  onChange={(v) =>
                    setDraft({
                      ...draft,
                      cwl: { ...draft.cwl, warsPerWeek: v }
                    })
                  }
                  min={0}
                  max={3.5}
                  step={0.5}
                  size="sm"
                  ariaLabel="Guerras por semana"
                  className="w-full"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Blocos de Horário de Jogo */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold uppercase text-slate-400">
              Agenda de Disponibilidade Semanal
            </h4>
            <button
              type="button"
              onClick={() =>
                setDraft({
                  ...draft,
                  schedule: [
                    ...draft.schedule,
                    {
                      id: `w_${Date.now()}`,
                      dayOfWeek: 1,
                      startTime: '20:00',
                      endTime: '22:00',
                      label: 'Bloco'
                    }
                  ]
                })
              }
              className="btn-ghost py-1 text-xs"
            >
              <Plus className="h-3.5 w-3.5" /> Novo Horário
            </button>
          </div>
          {draft.schedule.map((w, idx) => (
            <div
              key={w.id}
              className="grid grid-cols-12 items-center gap-2 rounded-xl border border-slate-800 bg-obsidian-950/70 p-2"
            >
              <select
                className="input-field col-span-3 py-1.5 text-xs"
                value={w.dayOfWeek}
                onChange={(e) => {
                  const s = [...draft.schedule];
                  s[idx] = { ...w, dayOfWeek: Number(e.target.value) };
                  setDraft({ ...draft, schedule: s });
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
                  const s = [...draft.schedule];
                  s[idx] = { ...w, startTime: e.target.value };
                  setDraft({ ...draft, schedule: s });
                }}
              />
              <input
                type="time"
                className="input-field col-span-3 py-1.5 text-xs"
                value={w.endTime}
                onChange={(e) => {
                  const s = [...draft.schedule];
                  s[idx] = { ...w, endTime: e.target.value };
                  setDraft({ ...draft, schedule: s });
                }}
              />
              <input
                type="text"
                className="input-field col-span-2 py-1.5 text-xs"
                value={w.label ?? ''}
                onChange={(e) => {
                  const s = [...draft.schedule];
                  s[idx] = { ...w, label: e.target.value };
                  setDraft({ ...draft, schedule: s });
                }}
              />
              <button
                type="button"
                onClick={() =>
                  setDraft({
                    ...draft,
                    schedule: draft.schedule.filter((_, i) => i !== idx)
                  })
                }
                className="col-span-1 flex justify-center text-rose-400"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>

        <div className="flex justify-end border-t border-slate-800 pt-4">
          <button
            type="button"
            onClick={handleDelete}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-950/30 px-3 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-900/40"
          >
            <Trash2 className="h-3.5 w-3.5" /> Excluir Conta Permanentemente
          </button>
        </div>
      </div>
    </div>
  );
};
