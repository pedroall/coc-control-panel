import type { ScheduledLoginBlock } from '@coc-panel/shared';
import { isCapacitorNative } from '../api/connectionConfig';

/**
 * Lê texto da área de transferência (usa plugin nativo do Capacitor no APK se disponível,
 * com fallback para Clipboard API do navegador) — 1 toque para colar o JSON do Clash of Clans!
 */
export async function readClipboardText(): Promise<string> {
  if (isCapacitorNative()) {
    try {
      const { Clipboard } = await import('@capacitor/clipboard');
      const res = await Clipboard.read();
      if (res.value) return res.value;
    } catch {
      // fallback below
    }
  }
  if (navigator.clipboard?.readText) {
    return navigator.clipboard.readText();
  }
  throw new Error('Área de transferência indisponível neste navegador — cole manualmente com Ctrl+V.');
}

/**
 * Agenda notificações locais para os próximos horários ideais de login e farm.
 * No APK Android usa @capacitor/local-notifications (dispara mesmo com o app fechado!);
 * No navegador usa Notification API padrão.
 */
export async function scheduleFarmNotifications(blocks: ScheduledLoginBlock[]): Promise<string> {
  const upcoming = blocks
    .filter((b) => b.finishingUpgrades.length > 0 && new Date(b.idealLoginIso).getTime() > Date.now() + 60_000)
    .slice(0, 12);

  if (isCapacitorNative()) {
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    const perm = await LocalNotifications.requestPermissions();
    if (perm.display !== 'granted') {
      throw new Error('Permissão de notificação negada no Android.');
    }

    // Cancela agendamentos anteriores do painel
    const pending = await LocalNotifications.getPending();
    if (pending.notifications.length > 0) {
      await LocalNotifications.cancel({ notifications: pending.notifications });
    }

    if (upcoming.length === 0) {
      return 'Permissão ativa! Assim que houver timers próximos, os alarmes serão agendados automaticamente.';
    }

    await LocalNotifications.schedule({
      notifications: upcoming.map((b, idx) => ({
        id: 1000 + idx,
        title: `Clash Panel — Hora de Farmar (${b.finishingUpgrades.length} pronto${b.finishingUpgrades.length > 1 ? 's' : ''})`,
        body: b.finishingUpgrades
          .slice(0, 3)
          .map((u) => `${u.accountName}: ${u.entityNamePt} Nv.${u.toLevel}`)
          .join(' • '),
        schedule: { at: new Date(b.idealLoginIso) }
      }))
    });
    return `${upcoming.length} alarme(s) nativo(s) agendado(s) no Android!`;
  }

  if (!('Notification' in window)) {
    throw new Error('Seu navegador não suporta notificações.');
  }
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') {
    throw new Error('Permissão de notificação negada.');
  }
  new Notification('Clash Control Panel', {
    body:
      upcoming.length > 0
        ? `Alertas ativos! Próximo login ideal: ${new Date(upcoming[0].idealLoginIso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`
        : 'Alertas de horário ideal de farm ativados!'
  });
  return 'Notificações ativadas com sucesso!';
}
