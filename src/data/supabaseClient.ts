import { SupabaseConfig } from '../config/supabaseConfig';
import type { AuthSession, ConnectionTestResult } from '../domain/models';

export class SupabaseApiException extends Error {
  public readonly code: string;
  public readonly httpStatus: number;
  public readonly isSchemaMissing: boolean;
  public readonly isAuthExpired: boolean;

  constructor(options: {
    code: string;
    httpStatus: number;
    message: string;
    isSchemaMissing?: boolean;
    isAuthExpired?: boolean;
  }) {
    super(options.message);
    this.name = 'SupabaseApiException';
    this.code = options.code;
    this.httpStatus = options.httpStatus;
    this.isSchemaMissing = options.isSchemaMissing ?? false;
    this.isAuthExpired = options.isAuthExpired ?? false;
  }
}

/**
 * Lightweight native fetch + WebSocket client for Supabase Auth, PostgREST RPCs,
 * and Realtime Phoenix WebSockets. Uses only the public Project URL and Publishable Key.
 */
export class SupabaseClient {
  private readonly baseUrl = SupabaseConfig.PROJECT_URL.replace(/\/+$/, '');
  private readonly apiKey = SupabaseConfig.PUBLISHABLE_KEY;

  private activeSocket: WebSocket | null = null;
  private heartbeatTimer: number | null = null;
  private reconnectTimer: number | null = null;
  private reconnectAttempts = 0;
  private shouldStayConnected = false;
  private currentSubscription: {
    roomId: string;
    getAccessToken: () => string | null;
    onRoomChanged: () => void;
    onConnectionChanged: (connected: boolean) => void;
  } | null = null;
  private msgRef = 1;

  async pingAndDiagnose(): Promise<ConnectionTestResult> {
    const start = performance.now();
    let serverReachable = false;
    let authAvailable = false;
    let schemaReady = false;

    try {
      // 1. Check Supabase Auth health endpoint
      const authResp = await fetch(`${this.baseUrl}/auth/v1/settings`, {
        method: 'GET',
        headers: { apikey: this.apiKey },
      });
      serverReachable = authResp.status >= 200 && authResp.status < 500;
      if (authResp.ok) {
        const json = (await authResp.json().catch(() => null)) as {
          external?: { anonymous_users?: boolean };
          disable_signup?: boolean;
        } | null;
        authAvailable =
          json?.external?.anonymous_users === true || json?.disable_signup === false;
      }

      // 2. Check custom SQL schema RPC (ft_ping)
      const rpcResp = await fetch(`${this.baseUrl}/rest/v1/rpc/ft_ping`, {
        method: 'POST',
        headers: {
          apikey: this.apiKey,
          'Content-Type': 'application/json',
        },
        body: '{}',
      });
      if (rpcResp.ok) {
        const json = (await rpcResp.json().catch(() => null)) as { ok?: boolean } | null;
        schemaReady = json?.ok === true;
      }

      const elapsed = Math.max(1, Math.round(performance.now() - start));
      let messageBn = '';
      let messageEn = '';

      if (serverReachable && schemaReady) {
        messageBn = `সুপাবেজ সার্ভার ও আম - জাম গেম স্কিমা সম্পূর্ণ প্রস্তুত (${elapsed}ms)।`;
        messageEn = `Supabase server and আম - জাম schema are ready (${elapsed}ms).`;
      } else if (serverReachable && !schemaReady) {
        messageBn = `সার্ভার সংযুক্ত (${elapsed}ms), তবে SQL স্কিমা এখনো প্রয়োগ করা হয়নি। সেটআপ নির্দেশিকা দেখে supabase/schema.sql বা supabase/sql/ ফাইলগুলো চালান।`;
        messageEn = `Server reachable (${elapsed}ms), but SQL schema is not deployed yet. Run supabase/schema.sql or supabase/sql/ parts in Supabase Dashboard.`;
      } else {
        messageBn = 'সুপাবেজ সার্ভারে পৌঁছানো যায়নি। ইন্টারনেট সংযোগ পরীক্ষা করুন।';
        messageEn = 'Could not reach Supabase server. Check your internet connection.';
      }

      return {
        serverReachable,
        schemaReady,
        authAvailable,
        latencyMs: elapsed,
        messageBn,
        messageEn,
      };
    } catch (e) {
      const elapsed = Math.max(1, Math.round(performance.now() - start));
      const detail = e instanceof Error ? e.message : 'offline';
      return {
        serverReachable: false,
        schemaReady: false,
        authAvailable: false,
        latencyMs: elapsed,
        messageBn: 'নেটওয়ার্ক সংযোগ ব্যর্থ: ইন্টারনেট পরীক্ষা করুন।',
        messageEn: `Network connection failed: ${detail}.`,
      };
    }
  }

  async signInAnonymously(): Promise<AuthSession> {
    return this.executeAuthRequest(`${this.baseUrl}/auth/v1/signup`, {}, true);
  }

  async signInWithEmail(email: string, password: string): Promise<AuthSession> {
    return this.executeAuthRequest(
      `${this.baseUrl}/auth/v1/token?grant_type=password`,
      { email: email.trim(), password },
      false
    );
  }

  async signUpWithEmail(email: string, password: string): Promise<AuthSession> {
    return this.executeAuthRequest(
      `${this.baseUrl}/auth/v1/signup`,
      { email: email.trim(), password },
      false
    );
  }

  async refreshSession(refreshToken: string, isAnon: boolean): Promise<AuthSession> {
    return this.executeAuthRequest(
      `${this.baseUrl}/auth/v1/token?grant_type=refresh_token`,
      { refresh_token: refreshToken },
      isAnon
    );
  }

  private async executeAuthRequest(
    url: string,
    body: Record<string, unknown>,
    isAnon: boolean
  ): Promise<AuthSession> {
    const resp = await fetch(url, {
      method: 'POST',
      headers: {
        apikey: this.apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
    const raw = await resp.text();
    if (!resp.ok) {
      const [parsedCode, parsedMsg] = this.parseErrorJson(raw);
      const lower = raw.toLowerCase();
      let code = parsedCode || 'AUTH_ERROR';
      if (lower.includes('anonymous_provider_disabled')) code = 'ANON_AUTH_DISABLED';
      else if (lower.includes('invalid_credentials')) code = 'INVALID_CREDENTIALS';
      else if (lower.includes('already_registered')) code = 'EMAIL_EXISTS';
      throw new SupabaseApiException({
        code,
        httpStatus: resp.status,
        message: parsedMsg,
      });
    }

    const json = JSON.parse(raw) as {
      access_token?: string;
      refresh_token?: string;
      user?: { id?: string; email?: string | null; is_anonymous?: boolean };
    };
    const accessToken = json.access_token ?? '';
    const refreshToken = json.refresh_token ?? '';
    const userId = json.user?.id ?? '';

    if (!accessToken || !userId) {
      throw new SupabaseApiException({
        code: 'EMAIL_CONFIRM_REQUIRED',
        httpStatus: resp.status,
        message: 'Please confirm your email address before signing in.',
      });
    }

    return {
      userId,
      accessToken,
      refreshToken,
      email: json.user?.email ?? null,
      isAnonymous: isAnon || json.user?.is_anonymous === true,
    };
  }

  async callRpc(
    functionName: string,
    params: Record<string, unknown>,
    accessToken: string
  ): Promise<Record<string, unknown>> {
    const resp = await fetch(`${this.baseUrl}/rest/v1/rpc/${functionName}`, {
      method: 'POST',
      headers: {
        apikey: this.apiKey,
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(params),
    });

    const raw = await resp.text();
    if (!resp.ok) {
      const [code, msg] = this.parseErrorJson(raw);
      const schemaMissing =
        code === 'PGRST202' ||
        code === '42883' ||
        raw.toLowerCase().includes('could not find the function');
      const authExpired =
        resp.status === 401 ||
        raw.toLowerCase().includes('jwt expired') ||
        code === 'AUTH_REQUIRED';
      throw new SupabaseApiException({
        code: code || 'RPC_ERROR',
        httpStatus: resp.status,
        message: msg || `Request failed (${resp.status})`,
        isSchemaMissing: schemaMissing,
        isAuthExpired: authExpired,
      });
    }

    if (!raw || raw.trim() === '' || raw.trim() === 'null') {
      return {};
    }
    return JSON.parse(raw) as Record<string, unknown>;
  }

  /**
   * Subscribes to public room state changes (rooms, room_participants, rounds, game_events).
   * Never subscribes to player_hands — private hands are ALWAYS fetched strictly via ft_get_game_view.
   */
  subscribeToRoom(
    roomId: string,
    getAccessToken: () => string | null,
    onRoomChanged: () => void,
    onConnectionChanged: (connected: boolean) => void
  ) {
    this.unsubscribe();
    this.shouldStayConnected = true;
    this.reconnectAttempts = 0;
    this.currentSubscription = {
      roomId,
      getAccessToken,
      onRoomChanged,
      onConnectionChanged,
    };
    this.openRealtimeSocket();
  }

  reconnectIfDisconnected() {
    if (!this.shouldStayConnected || !this.currentSubscription) return;
    const state = this.activeSocket?.readyState;
    if (state === WebSocket.OPEN || state === WebSocket.CONNECTING) return;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.reconnectAttempts = 0;
    this.openRealtimeSocket();
  }

  private openRealtimeSocket() {
    const sub = this.currentSubscription;
    if (!sub || !this.shouldStayConnected) return;
    const accessToken = sub.getAccessToken();
    if (!accessToken) {
      sub.onConnectionChanged(false);
      return;
    }

    const topic = `realtime:room_${sub.roomId}`;

    try {
      const ws = new WebSocket(SupabaseConfig.REALTIME_WSS_URL);
      this.activeSocket = ws;

      ws.onopen = () => {
        if (this.activeSocket !== ws) return;
        this.reconnectAttempts = 0;
        sub.onConnectionChanged(true);
        const latestToken = sub.getAccessToken() ?? accessToken;
        const joinPayload = {
          topic,
          event: 'phx_join',
          payload: {
            access_token: latestToken,
            config: {
              postgres_changes: [
                this.tableFilter('rooms', `id=eq.${sub.roomId}`),
                this.tableFilter('room_participants', `room_id=eq.${sub.roomId}`),
                this.tableFilter('rounds', `room_id=eq.${sub.roomId}`),
                this.tableFilter('game_events', `room_id=eq.${sub.roomId}`),
              ],
            },
          },
          ref: String(this.msgRef++),
        };
        ws.send(JSON.stringify(joinPayload));

        if (this.heartbeatTimer !== null) {
          window.clearInterval(this.heartbeatTimer);
        }
        this.heartbeatTimer = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(
              JSON.stringify({
                topic: 'phoenix',
                event: 'heartbeat',
                payload: {},
                ref: String(this.msgRef++),
              })
            );
          }
        }, 25_000);
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as { event?: string };
          if (msg.event === 'postgres_changes') {
            sub.onRoomChanged();
          }
        } catch {
          // Ignore malformed WS message
        }
      };

      ws.onerror = () => {
        if (this.activeSocket === ws) sub.onConnectionChanged(false);
      };

      ws.onclose = () => {
        if (this.heartbeatTimer !== null) {
          window.clearInterval(this.heartbeatTimer);
          this.heartbeatTimer = null;
        }
        if (this.activeSocket === ws) {
          this.activeSocket = null;
          sub.onConnectionChanged(false);
          if (this.shouldStayConnected) {
            const delay = Math.min(10_000, 1_500 * Math.pow(2, this.reconnectAttempts++));
            this.reconnectTimer = window.setTimeout(() => {
              this.reconnectTimer = null;
              this.openRealtimeSocket();
            }, delay);
          }
        }
      };
    } catch {
      sub.onConnectionChanged(false);
    }
  }

  unsubscribe() {
    this.shouldStayConnected = false;
    this.currentSubscription = null;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.heartbeatTimer !== null) {
      window.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.activeSocket) {
      const ws = this.activeSocket;
      this.activeSocket = null;
      try {
        ws.close(1000, 'Leaving room');
      } catch {
        // Ignore close error
      }
    }
  }

  private tableFilter(table: string, filter: string) {
    return {
      event: '*',
      schema: 'public',
      table,
      filter,
    };
  }

  private parseErrorJson(raw: string): [string, string] {
    try {
      const json = JSON.parse(raw) as Record<string, unknown>;
      const keys = ['message', 'msg', 'error_description', 'error'];
      let msg = '';
      for (const k of keys) {
        const val = json[k];
        if (typeof val === 'string' && val.trim() !== '' && val !== 'null') {
          msg = val;
          break;
        }
      }
      const code =
        typeof json.code === 'string' && json.code.trim() !== '' && json.code !== 'null'
          ? json.code
          : msg;
      return [code, msg];
    } catch {
      return ['', raw.slice(0, 180)];
    }
  }
}
