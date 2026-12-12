import React, { useState } from 'react';
import {
  CheckCircle2,
  Download,
  Globe,
  HardDrive,
  Lock,
  RefreshCw,
  Server,
  Upload,
  Wifi,
  X,
  ArrowUpRight
} from 'lucide-react';
import { api, getConnectionSettings, setConnectionSettings } from '../api/client';
import type { ExecutionMode } from '../api/connectionConfig';
import {
  applyAppUpdate,
  checkForAppUpdate,
  getAppTarget,
  getBuildVersion,
  getPinnedOtaHosts,
  getTargetLabelPt,
  isOtaSignatureEnforced,
  validateOtaPagesUrl,
  type UpdateCheckResult
} from '../utils/autoUpdater';

interface ConnectionSettingsModalProps {
  open: boolean;
  onClose: () => void;
  onChanged: () => void;
}

/**
 * Modal de Conexão, API Opcional, Atualizações Automáticas (GitHub Pages / OTA) & Backup Local.
 */
export const ConnectionSettingsModal: React.FC<ConnectionSettingsModalProps> = ({
  open,
  onClose,
  onChanged
}) => {
  const initial = getConnectionSettings();
  const [mode, setMode] = useState<ExecutionMode>(initial.mode);
  const [remoteUrl, setRemoteUrl] = useState(initial.remoteUrl);
  const [githubPagesUrl, setGithubPagesUrl] = useState(initial.githubPagesUrl);
  const [testing, setTesting] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [applyingUpdate, setApplyingUpdate] = useState(false);
  const [updateResult, setUpdateResult] = useState<UpdateCheckResult | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [backupText, setBackupText] = useState('');

  if (!open) return null;

  const target = getAppTarget();
  const currentVersion = getBuildVersion();
  const pinnedHosts = getPinnedOtaHosts();
  const signatureEnforced = isOtaSignatureEnforced();

  const validateRemoteHttps = (raw: string): string | null => {
    const trimmed = raw.trim();
    if (!trimmed) return null; // vazio = mesma origem
    try {
      const u = new URL(trimmed);
      if (u.protocol !== 'https:') {
        return 'Por segurança, a URL da API remota precisa usar HTTPS (https://).';
      }
      return null;
    } catch {
      return 'URL do servidor remoto inválida.';
    }
  };

  const handleTest = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    const urlErr = validateRemoteHttps(remoteUrl);
    if (urlErr) {
      setErrorMsg(urlErr);
      return;
    }
    setTesting(true);
    try {
      const health = await api.testRemoteServer(remoteUrl);
      setStatusMsg(
        `Servidor conectado! Versão: v${health.version || '1.0.0'} · TLS: ${health.tlsEnabled ? 'Ativo' : 'Proxy'} · DB Criptografado`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? `Não foi possível conectar: ${err.message}`
          : 'Falha ao conectar ao servidor informado.'
      );
    } finally {
      setTesting(false);
    }
  };

  const handleSave = () => {
    setErrorMsg(null);
    if (mode === 'remote') {
      const urlErr = validateRemoteHttps(remoteUrl);
      if (urlErr) {
        setErrorMsg(urlErr);
        return;
      }
    }
    if (githubPagesUrl.trim()) {
      const otaCheck = validateOtaPagesUrl(githubPagesUrl);
      if (!otaCheck.ok) {
        setErrorMsg(otaCheck.error);
        return;
      }
    }
    setConnectionSettings({ mode, remoteUrl, githubPagesUrl });
    onChanged();
    onClose();
  };

  const handleCheckUpdate = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    if (githubPagesUrl.trim()) {
      const otaCheck = validateOtaPagesUrl(githubPagesUrl);
      if (!otaCheck.ok) {
        setErrorMsg(otaCheck.error);
        return;
      }
    }
    setCheckingUpdate(true);
    // Persiste a URL do GitHub Pages validada antes de checar
    setConnectionSettings({ mode, remoteUrl, githubPagesUrl });
    try {
      const res = await checkForAppUpdate(githubPagesUrl);
      setUpdateResult(res);
      if (res.error) {
        setErrorMsg(res.error);
      } else if (res.available) {
        setStatusMsg(
          `Nova versão disponível: v${res.remoteVersion ?? 'nova'} (atual: v${res.currentVersion}). Clique em "Aplicar Atualização" para atualizar agora.`
        );
      } else {
        setStatusMsg(`Você já está na versão mais recente (v${res.currentVersion}).`);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao verificar atualizações.');
    } finally {
      setCheckingUpdate(false);
    }
  };

  const handleApplyUpdate = async () => {
    if (!updateResult) return;
    setApplyingUpdate(true);
    setErrorMsg(null);
    try {
      await applyAppUpdate(updateResult, (msg) => setStatusMsg(msg));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha ao aplicar atualização.');
      setApplyingUpdate(false);
    }
  };

  const handleExportBackup = () => {
    const json = api.exportLocalBackup();
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `clash-panel-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatusMsg('Backup JSON baixado com sucesso!');
  };

  const handleImportBackup = () => {
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const count = api.importLocalBackup(backupText);
      setBackupText('');
      setStatusMsg(`${count} conta(s) importada(s) para o armazenamento local!`);
      onChanged();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Backup JSON inválido.');
    }
  };

  const handlePushToRemote = async () => {
    setTesting(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const pushed = await api.syncLocalToRemote(remoteUrl);
      setStatusMsg(`${pushed} conta(s) local(is) enviada(s) para o servidor remoto!`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao enviar contas para o servidor.');
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="surface-panel flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div>
            <h2 className="text-base font-bold text-slate-100">
              Configurações, Atualizações OTA & API Opcional
            </h2>
            <p className="text-xs text-slate-400">
              Funciona 100% independente no dispositivo. Suporta updates automáticos via GitHub Pages em APK, PWA e Localhost.
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {/* Escolha de Modo */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setMode('local')}
              className={`rounded-xl border p-4 text-left transition-colors ${
                mode === 'local'
                  ? 'border-amber-500 bg-amber-500/10'
                  : 'border-slate-800 bg-[#0d1017] hover:border-slate-700'
              }`}
            >
              <div className="flex items-center gap-2 font-semibold text-slate-100 text-sm">
                <HardDrive className="h-4 w-4 text-amber-400" />
                Modo Autônomo (Local)
              </div>
              <p className="mt-1 text-xs text-slate-400">
                100% no celular/navegador. Sem depender de servidor, internet ou API. Ideal para APK, PWA e GitHub Pages.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setMode('remote')}
              className={`rounded-xl border p-4 text-left transition-colors ${
                mode === 'remote'
                  ? 'border-amber-500 bg-amber-500/10'
                  : 'border-slate-800 bg-[#0d1017] hover:border-slate-700'
              }`}
            >
              <div className="flex items-center gap-2 font-semibold text-slate-100 text-sm">
                <Server className="h-4 w-4 text-emerald-400" />
                API / Servidor Opcional
              </div>
              <p className="mt-1 text-xs text-slate-400">
                Conecta ao seu servidor desktop HTTPS para banco criptografado centralizado e API oficial do Clash.
              </p>
            </button>
          </div>

          {/* Configuração da URL do Servidor Opcional */}
          {mode === 'remote' && (
            <div className="surface-subtle p-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">
                  URL da API / Servidor (deixe vazio para usar o mesmo endereço do site)
                </label>
                <div className="flex gap-2">
                  <input
                    type="url"
                    value={remoteUrl}
                    onChange={(e) => setRemoteUrl(e.target.value)}
                    placeholder="https://10.234.116.108:8443"
                    className="input-field"
                  />
                  <button
                    type="button"
                    disabled={testing}
                    onClick={handleTest}
                    className="btn-secondary shrink-0 text-xs"
                  >
                    <Wifi className="h-3.5 w-3.5" />
                    {testing ? 'Testando...' : 'Testar'}
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="text-[11px] text-slate-400">
                  Já tem contas salvas localmente no celular?
                </span>
                <button
                  type="button"
                  disabled={testing}
                  onClick={handlePushToRemote}
                  className="btn-ghost py-1 text-xs"
                >
                  <ArrowUpRight className="h-3.5 w-3.5" /> Enviar contas locais p/ Servidor
                </button>
              </div>
            </div>
          )}

          {/* Atualizações Automáticas (GitHub Pages / OTA para APK, PWA e Localhost) */}
          <div className="surface-subtle p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="flex items-center gap-1.5 text-xs font-semibold text-slate-100">
                  <Globe className="h-3.5 w-3.5 text-amber-400" />
                  Atualizações Automáticas (GitHub Pages / OTA)
                </h3>
                <p className="text-[11px] text-slate-400">
                  Plataforma: <strong className="text-slate-200">{getTargetLabelPt(target)}</strong> ·
                  Versão instalada: <strong className="text-amber-300 num-tabular">v{currentVersion}</strong>
                </p>
              </div>
              <button
                type="button"
                disabled={checkingUpdate || applyingUpdate}
                onClick={handleCheckUpdate}
                className="btn-secondary py-1.5 text-xs"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${checkingUpdate ? 'animate-spin' : ''}`} />
                {checkingUpdate ? 'Verificando...' : 'Verificar'}
              </button>
            </div>

            <div>
              <label className="mb-1 block text-[11px] text-slate-400">
                URL HTTPS do GitHub Pages (onde ficam <code>/ota/version.json</code> e <code>/ota/bundle.zip</code>)
              </label>
              <input
                type="url"
                value={githubPagesUrl}
                onChange={(e) => setGithubPagesUrl(e.target.value)}
                placeholder="https://pedroall.github.io/coc-control-panel"
                className="input-field py-1.5 text-xs"
              />
              <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                <span className="inline-flex items-center gap-1 text-emerald-400">
                  <Lock className="h-3 w-3" /> HTTPS + SHA-256 obrigatórios
                </span>
                {pinnedHosts.length > 0 && (
                  <span>· Domínio fixado: <strong className="text-slate-200">{pinnedHosts.join(', ')}</strong></span>
                )}
                {signatureEnforced && (
                  <span className="text-emerald-400">· Assinatura ECDSA P-256 ativa</span>
                )}
              </div>
            </div>

            {updateResult?.available && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-2">
                <span className="text-xs text-amber-200">
                  Nova versão pronta: <strong>v{updateResult.remoteVersion}</strong>
                </span>
                <button
                  type="button"
                  disabled={applyingUpdate}
                  onClick={handleApplyUpdate}
                  className="btn-primary py-1 px-3 text-xs"
                >
                  {applyingUpdate ? 'Aplicando...' : 'Aplicar Atualização'}
                </button>
              </div>
            )}
          </div>

          {/* Backup & Restauração Local (para APK autônomo) */}
          <div className="surface-subtle p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xs font-semibold text-slate-200">
                  Backup & Transferência de Contas (Modo Local)
                </h3>
                <p className="text-[11px] text-slate-400">
                  Exporte ou importe todas as suas contas em 1 arquivo JSON.
                </p>
              </div>
              <button type="button" onClick={handleExportBackup} className="btn-ghost py-1.5 text-xs">
                <Download className="h-3.5 w-3.5" /> Exportar Backup
              </button>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={backupText}
                onChange={(e) => setBackupText(e.target.value)}
                placeholder="Cole o JSON de backup aqui para restaurar contas..."
                className="input-field py-1.5 text-xs"
              />
              <button
                type="button"
                disabled={!backupText.trim()}
                onClick={handleImportBackup}
                className="btn-ghost py-1.5 text-xs shrink-0"
              >
                <Upload className="h-3.5 w-3.5" /> Restaurar
              </button>
            </div>
          </div>

          {statusMsg && (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-950/30 px-3 py-2 text-xs text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{statusMsg}</span>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-xs text-rose-200">
              {errorMsg}
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-800 px-5 py-3.5">
          <button type="button" onClick={onClose} className="btn-ghost text-xs">
            Cancelar
          </button>
          <button type="button" onClick={handleSave} className="btn-primary text-xs">
            Salvar Configurações
          </button>
        </div>
      </div>
    </div>
  );
};
