export type RealtimeEventType =
  | 'DATA_CHANGED'
  | 'PARTICIPANT_CREATED'
  | 'PARTICIPANT_UPDATED'
  | 'PARTICIPANT_DELETED'
  | 'PAYMENT_UPDATED'
  | 'CHECKIN_UPDATED'
  | 'ADMIN_UPDATED'
  | 'SETTINGS_UPDATED';

type BroadcastHook = (event: {
  channel: string;
  type: RealtimeEventType;
  at: number;
}) => Promise<void>;

declare global {
  // eslint-disable-next-line no-var
  var __EVENTQR_REALTIME_BROADCAST__: BroadcastHook | undefined;
}

export async function broadcastRealtime(
  channel: string | undefined,
  type: RealtimeEventType = 'DATA_CHANGED'
): Promise<void> {
  const cleanChannel = String(channel || '').trim();
  if (!cleanChannel) return;

  const hook = globalThis.__EVENTQR_REALTIME_BROADCAST__;
  if (typeof hook !== 'function') return;

  try {
    await hook({
      channel: cleanChannel,
      type,
      at: Date.now(),
    });
  } catch (error) {
    console.warn('Realtime broadcast notice:', error);
  }
}
