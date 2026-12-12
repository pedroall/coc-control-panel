import React, { useCallback, useEffect, useState } from 'react';
import {
  HardDrive,
  LayoutDashboard,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  Server,
  SlidersHorizontal
} from 'lucide-react';
import {
  api,
  getConnectionSettings,
  initConnectionMode,
  subscribeDataChanges,
  type HealthInfo,
  type OverviewResponse
} from './api/client';
import {
  applyAppUpdate,
  initAutoUpdater,
  type UpdateCheckResult
} from './utils/autoUpdater';
import { AccountOverview } from './components/AccountOverview';
import { AccountDetail } from './components/AccountDetail';
import { OnboardingWizard } from './components/OnboardingWizard';
import { ConnectionSettingsModal } from './components/ConnectionSettingsModal';
import { FooterDisclaimer } from './components/FooterDisclaimer';

export const App: React.FC = () => {
  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [connMode, setConnMode] = useState(getConnectionSettings().mode);
  const [auth, setAuth] = useState<{ authRequired: boolean; authenticated: boolean }>({
    authRequired: false,
    authenticated: true
  });
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);

  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(null);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [connOpen, setConnOpen] = useState(false);

  const [availableUpdate, setAvailableUpdate] = useState<UpdateCheckResult | null>(null);
  const [updatingApp, setUpdatingApp] = useState(false);
  const [updateMsg, setUpdateMsg] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    try {
      const data = await api.overview(7);
      setOverview(data);
    } catch {
      // erro tratado se auth necessária ou servidor offline
    } finally {
      setLoading(false);
    }
  }, []);

  const bootstrap = useCallback(async () => {
    setLoading(true);
    const settings = await initConnectionMode();
    setConnMode(settings.mode);
    try {
      const [h, a] = await Promise.all([api.health(), api.authStatus()]);
      setHealth(h);
      setAuth(a);
      if (a.authenticated) await loadOverview();
      else setLoading(false);
    } catch {
      setLoading(false);
    }
  }, [loadOverview]);

  useEffect(() => {
    bootstrap();
  }, [bootstrap]);

  // Inicializa auto-updater unificado (APK OTA + PWA SW + GitHub Pages + Localhost)
  useEffect(() => {
    initAutoUpdater((res) => {
      if (res.available) {
        setAvailableUpdate(res);
      }
    });
  }, []);

  // Atualização em tempo real: qualquer mutação em qualquer aba recarrega overview imediatamente
  useEffect(() => {
    const unsub = subscribeDataChanges(() => {
      setConnMode(getConnectionSettings().mode);
      loadOverview();
    });
    // Tick leve a cada 60s para manter agenda, scores e timers recém-concluídos vivos em tempo real
    const timer = setInterval(() => {
      loadOverview();
    }, 60_000);
    return () => {
      unsub();
      clearInterval(timer);
    };
  }, [loadOverview]);

  const handleApplyBannerUpdate = async () => {
    if (!availableUpdate) return;
    setUpdatingApp(true);
    setUpdateMsg(null);
    try {
      await applyAppUpdate(availableUpdate, (m) => setUpdateMsg(m));
    } catch (err) {
      setUpdateMsg(err instanceof Error ? err.message : 'Erro ao aplicar atualização.');
      setUpdatingApp(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    try {
      await api.login(password);
      setAuth({ authRequired: true, authenticated: true });
      loadOverview();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Senha inválida.');
    }
  };

  const handleSeedDemo = async () => {
    await api.seedDemo();
    loadOverview();
  };

  if (auth.authRequired && !auth.authenticated) {
    return (
      <div className="flex min-h-screen items-center justify-center p-4">
        <form onSubmit={handleLogin} className="surface-panel w-full max-w-sm space-y-4 p-6">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
              <Lock className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-100">Clash Control Panel</h1>
              <p className="text-xs text-slate-400">Acesso protegido via HTTPS / TLS 1.3</p>
            </div>
          </div>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Senha de acesso (.env)"
            className="input-field"
            autoFocus
          />
          {authError && <p className="text-xs text-rose-400">{authError}</p>}
          <button type="submit" className="btn-primary w-full">
            Entrar no Painel
          </button>
          <button
            type="button"
            onClick={() => setConnOpen(true)}
            className="btn-ghost w-full text-xs"
          >
            Usar Modo Autônomo (sem servidor)
          </button>
        </form>
        <ConnectionSettingsModal
          open={connOpen}
          onClose={() => setConnOpen(false)}
          onChanged={() => {
            setSelectedAccountId(null);
            bootstrap();
          }}
        />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col pb-[env(safe-area-inset-bottom)]">
      {/* Top Navbar — limpo, sólido, mobile-friendly */}
      <header className="sticky top-0 z-30 border-b border-slate-800/90 bg-[#0e121a] pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-4 py-3">
          <button
            onClick={() => setSelectedAccountId(null)}
            className="flex items-center gap-2.5 text-left min-w-0"
          >
            <img src="./icons/app-icon.svg" alt="Clash Control Panel" className="h-8 w-8 shrink-0" />
            <div className="min-w-0">
              <div className="truncate text-sm font-bold tracking-tight text-slate-100">
                Clash Control Panel
              </div>
              <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                {connMode === 'local' ? (
                  <span className="flex items-center gap-1 text-amber-400">
                    <HardDrive className="h-3 w-3" /> Autônomo (No Dispositivo)
                  </span>
                ) : (
                  <span className="flex items-center gap-1 text-emerald-400">
                    <Server className="h-3 w-3" />
                    {health?.tlsEnabled ? 'API HTTPS TLS 1.3' : 'API Conectada'}
                  </span>
                )}
              </div>
            </div>
          </button>

          <div className="flex items-center gap-1.5 sm:gap-2">
            {selectedAccountId && (
              <button
                onClick={() => setSelectedAccountId(null)}
                className="btn-ghost hidden sm:inline-flex py-1.5 text-xs"
              >
                <LayoutDashboard className="h-3.5 w-3.5" /> Contas
              </button>
            )}
            <button
              onClick={() => setConnOpen(true)}
              className="btn-ghost py-1.5 px-2.5 text-xs"
              title="Configurar Modo Autônomo, API Opcional, Atualizações OTA e Backup"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-slate-300" />
              <span className="hidden md:inline">
                {connMode === 'local' ? 'Config & Updates' : 'Conexão & Updates'}
              </span>
            </button>
            <button
              onClick={() => setWizardOpen(true)}
              className="btn-primary py-1.5 px-3 text-xs"
            >
              <Plus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Nova Conta</span>
            </button>
            {auth.authRequired && (
              <button
                onClick={async () => {
                  await api.logout();
                  setAuth({ authRequired: true, authenticated: false });
                }}
                className="btn-ghost p-2"
                title="Sair"
              >
                <LogOut className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        {/* Barra discreta quando há atualização automática disponível (APK OTA / PWA / Localhost) */}
        {availableUpdate && (
          <div className="border-t border-amber-500/30 bg-amber-500/10 px-4 py-2">
            <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-amber-200">
                <RefreshCw className={`h-3.5 w-3.5 text-amber-400 ${updatingApp ? 'animate-spin' : ''}`} />
                <span>
                  {updateMsg ||
                    `Nova atualização disponível (${availableUpdate.remoteVersion ? `v${availableUpdate.remoteVersion}` : 'pronta'}) — atualize sem reinstalar o app.`}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={updatingApp}
                  onClick={handleApplyBannerUpdate}
                  className="rounded-md bg-amber-500 px-2.5 py-1 text-[11px] font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
                >
                  {updatingApp ? 'Atualizando...' : 'Atualizar agora'}
                </button>
                {!updatingApp && (
                  <button
                    type="button"
                    onClick={() => setAvailableUpdate(null)}
                    className="text-[11px] text-slate-400 hover:text-slate-200"
                  >
                    Depois
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6">
        {selectedAccountId ? (
          <AccountDetail
            accountId={selectedAccountId}
            accounts={overview?.accounts ?? []}
            onSelectAccount={setSelectedAccountId}
            onBack={() => setSelectedAccountId(null)}
            onChanged={loadOverview}
          />
        ) : (
          <AccountOverview
            data={overview}
            loading={loading}
            onSelectAccount={setSelectedAccountId}
            onOpenNewAccount={() => setWizardOpen(true)}
            onSeedDemo={handleSeedDemo}
          />
        )}
      </main>

      <FooterDisclaimer />

      {/* Modais globais */}
      <OnboardingWizard
        open={wizardOpen}
        onClose={() => setWizardOpen(false)}
        onCreated={(acc) => {
          loadOverview();
          setSelectedAccountId(acc.id);
        }}
      />

      <ConnectionSettingsModal
        open={connOpen}
        onClose={() => setConnOpen(false)}
        onChanged={() => {
          setSelectedAccountId(null);
          bootstrap();
        }}
      />
    </div>
  );
};
