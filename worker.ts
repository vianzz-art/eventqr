import { handleAsNodeRequest } from 'cloudflare:node';
import { DurableObject } from 'cloudflare:workers';
import { app } from './src/server/app';

app.listen(3000);

type RealtimeEnvironment = {
  EVENTQR_REALTIME: DurableObjectNamespace;
  EVENTQR_REALTIME_WEBHOOK_SECRET?: string;
};

type BroadcastPayload = {
  channel: string;
  type: string;
  at?: number;
};

export class EventQRRealtime extends DurableObject {
  async fetch(request: Request): Promise<Response> {
    if (request.method === 'POST' && new URL(request.url).pathname === '/broadcast') {
      const payload = (await request.json().catch(() => null)) as BroadcastPayload | null;
      const channel = String(payload?.channel || '').trim();

      if (!channel) {
        return Response.json({ success: false, error: 'channel required' }, { status: 400 });
      }

      const message = JSON.stringify({
        channel,
        type: payload?.type || 'DATA_CHANGED',
        at: payload?.at || Date.now(),
      });

      for (const ws of this.ctx.getWebSockets()) {
        try {
          ws.send(message);
        } catch {
          // Ignore closed/stale sessions.
        }
      }

      return Response.json({ success: true });
    }

    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response('Expected WebSocket upgrade', { status: 426 });
    }

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server);

    return new Response(null, {
      status: 101,
      webSocket: client,
    });
  }

  async webSocketMessage(ws: WebSocket, _message: string | ArrayBuffer): Promise<void> {
    // Clients are subscribers only. They cannot trigger broadcasts.
    try {
      ws.send(JSON.stringify({ type: 'CONNECTED' }));
    } catch {
      // Ignore stale socket.
    }
  }

  async webSocketClose(ws: WebSocket, code: number, reason: string): Promise<void> {
    try {
      ws.close(code, reason);
    } catch {
      // Ignore already-closed sockets.
    }
  }
}

export default {
  async fetch(request: Request, env: RealtimeEnvironment): Promise<Response> {
    // Install an internal hook used by src/server/app.ts through broadcastRealtime().
    globalThis.__EVENTQR_REALTIME_BROADCAST__ = async ({ channel, type, at }) => {
      const stub = env.EVENTQR_REALTIME.getByName(channel);
      await stub.fetch(
        new Request('https://eventqr.internal/broadcast', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ channel, type, at }),
        })
      );
    };

    const url = new URL(request.url);
    const upgrade = request.headers.get('Upgrade');

    if (url.pathname === '/api/realtime' && upgrade === 'websocket') {
      const channel = String(url.searchParams.get('channel') || '').trim();
      if (!channel) return new Response('channel required', { status: 400 });

      const stub = env.EVENTQR_REALTIME.getByName(channel);
      return stub.fetch(request);
    }

    if (url.pathname === '/api/realtime/broadcast' && request.method === 'POST') {
      const expectedSecret = env.EVENTQR_REALTIME_WEBHOOK_SECRET || '';
      const suppliedSecret = request.headers.get('x-eventqr-realtime-secret') || '';

      if (!expectedSecret || suppliedSecret !== expectedSecret) {
        return new Response('Unauthorized', { status: 401 });
      }

      const payload = (await request.json().catch(() => null)) as BroadcastPayload | null;
      const channel = String(payload?.channel || '').trim();
      if (!channel) return new Response('channel required', { status: 400 });

      const stub = env.EVENTQR_REALTIME.getByName(channel);
      return stub.fetch(
        new Request('https://eventqr.internal/broadcast', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            channel,
            type: payload?.type || 'DATA_CHANGED',
            at: payload?.at || Date.now(),
          }),
        })
      );
    }

    // Existing Express application remains the handler for all normal API requests.
    return handleAsNodeRequest(3000, request);
  },
};
