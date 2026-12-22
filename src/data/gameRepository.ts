import {
  AppLanguage,
  BotDifficulty,
  botDifficultyFromRaw,
  playerTypeFromRaw,
  roomStatusFromRaw,
  type AuthSession,
  type ConnectionTestResult,
  type GameCard,
  type GameEvent,
  type GameSnapshot,
  type PlayerInfo,
  type PlayerScoreEntry,
  type RoomInfo,
  type RoundInfo,
} from '../domain/models';
import { settingsStore } from './settingsStore';
import { SupabaseApiException, SupabaseClient } from './supabaseClient';

function makeUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function parseCardList(value: unknown): GameCard[] {
  return asArray(value)
    .map((item) => {
      const c = asRecord(item);
      if (!c || typeof c.id !== 'string' || typeof c.fruit_id !== 'string') return null;
      return {
        id: c.id,
        fruitId: c.fruit_id,
        number: typeof c.number === 'number' ? c.number : 0,
      };
    })
    .filter((x): x is GameCard => x !== null);
}

export class GameRepository {
  private readonly client = new SupabaseClient();

  getSavedSession(): AuthSession | null {
    return settingsStore.getSession();
  }

  async ensureAuthenticatedSession(): Promise<AuthSession> {
    const existing = settingsStore.getSession();
    if (existing) return existing;
    const created = await this.client.signInAnonymously();
    settingsStore.saveSession(created);
    return created;
  }

  async signInWithEmail(email: string, password: string): Promise<AuthSession> {
    const session = await this.client.signInWithEmail(email, password);
    settingsStore.saveSession(session);
    return session;
  }

  async signUpWithEmail(email: string, password: string): Promise<AuthSession> {
    const session = await this.client.signUpWithEmail(email, password);
    settingsStore.saveSession(session);
    return session;
  }

  signOut() {
    this.client.unsubscribe();
    settingsStore.saveSession(null);
    settingsStore.setLastRoomId(null);
  }

  async testConnection(): Promise<ConnectionTestResult> {
    return this.client.pingAndDiagnose();
  }

  async saveProfile(displayName: string, avatarId: string) {
    settingsStore.updateProfile(displayName, avatarId);
    const session = this.getSavedSession();
    if (!session) return;
    try {
      await this.withAutoRefresh(session, (token) =>
        this.client.callRpc(
          'ft_upsert_profile',
          {
            p_display_name: displayName.trim(),
            p_avatar_id: avatarId,
          },
          token
        )
      );
    } catch {
      // Profile stays saved locally even if server sync fails
    }
  }

  async createRoom(params: {
    maxPlayers: number;
    roundCount: number;
    scoreSchedule: number[];
    selectedFruits: string[];
    displayName: string;
    avatarId: string;
    botCount?: number;
    botDifficulty?: BotDifficulty | null;
  }): Promise<GameSnapshot> {
    const botCount = params.botCount ?? 0;
    const botDifficulty =
      botCount > 0 ? params.botDifficulty ?? BotDifficulty.MEDIUM : null;
    const session = await this.ensureAuthenticatedSession();
    const json = await this.withAutoRefresh(session, (token) =>
      this.client.callRpc(
        'ft_create_room',
        {
          p_max_players: params.maxPlayers,
          p_round_count: params.roundCount,
          p_score_schedule: params.scoreSchedule,
          p_selected_fruits: params.selectedFruits,
          p_display_name: params.displayName.trim(),
          p_avatar_id: params.avatarId,
          p_bot_count: botCount,
          p_bot_difficulty: botCount > 0 ? botDifficulty : null,
        },
        token
      )
    );
    const snap = this.parseSnapshot(json);
    settingsStore.setLastRoomId(snap.room.id);
    return snap;
  }

  async joinRoom(code: string, displayName: string, avatarId: string): Promise<GameSnapshot> {
    const session = await this.ensureAuthenticatedSession();
    const json = await this.withAutoRefresh(session, (token) =>
      this.client.callRpc(
        'ft_join_room',
        {
          p_code: code.trim().toUpperCase(),
          p_display_name: displayName.trim(),
          p_avatar_id: avatarId,
        },
        token
      )
    );
    const snap = this.parseSnapshot(json);
    settingsStore.setLastRoomId(snap.room.id);
    return snap;
  }

  async getGameView(roomId: string): Promise<GameSnapshot> {
    const session = await this.ensureAuthenticatedSession();
    const json = await this.withAutoRefresh(session, (token) =>
      this.client.callRpc('ft_get_game_view', { p_room_id: roomId }, token)
    );
    return this.parseSnapshot(json);
  }

  async setReady(roomId: string, isReady: boolean): Promise<GameSnapshot> {
    const session = await this.ensureAuthenticatedSession();
    const json = await this.withAutoRefresh(session, (token) =>
      this.client.callRpc(
        'ft_set_ready',
        { p_room_id: roomId, p_is_ready: isReady },
        token
      )
    );
    return this.parseSnapshot(json);
  }

  async startTournamentOrRound(roomId: string): Promise<GameSnapshot> {
    const session = await this.ensureAuthenticatedSession();
    const json = await this.withAutoRefresh(session, (token) =>
      this.client.callRpc('ft_start_tournament_or_round', { p_room_id: roomId }, token)
    );
    return this.parseSnapshot(json);
  }

  async passCard(
    roomId: string,
    cardId: string,
    idempotencyKey: string = makeUuid()
  ): Promise<GameSnapshot> {
    const session = await this.ensureAuthenticatedSession();
    const json = await this.withAutoRefresh(session, (token) =>
      this.client.callRpc(
        'ft_pass_card',
        {
          p_room_id: roomId,
          p_card_id: cardId,
          p_idempotency_key: idempotencyKey,
        },
        token
      )
    );
    return this.parseSnapshot(json);
  }

  async executeBotTurn(
    roomId: string,
    expectedRoundVersion: number,
    idempotencyKey: string = makeUuid()
  ): Promise<GameSnapshot> {
    const session = await this.ensureAuthenticatedSession();
    const json = await this.withAutoRefresh(session, (token) =>
      this.client.callRpc(
        'ft_execute_bot_turn',
        {
          p_room_id: roomId,
          p_expected_version: expectedRoundVersion,
          p_idempotency_key: idempotencyKey,
        },
        token
      )
    );
    return this.parseSnapshot(json);
  }

  async heartbeat(roomId: string): Promise<GameSnapshot> {
    const session = await this.ensureAuthenticatedSession();
    const json = await this.withAutoRefresh(session, (token) =>
      this.client.callRpc('ft_heartbeat', { p_room_id: roomId }, token)
    );
    return this.parseSnapshot(json);
  }

  async resolveTimeout(roomId: string, action: string): Promise<GameSnapshot | null> {
    const session = await this.ensureAuthenticatedSession();
    const json = await this.withAutoRefresh(session, (token) =>
      this.client.callRpc(
        'ft_resolve_timeout',
        { p_room_id: roomId, p_action: action },
        token
      )
    );
    if (json.closed === true) {
      settingsStore.setLastRoomId(null);
      return null;
    }
    return this.parseSnapshot(json);
  }

  async closeRoom(roomId: string) {
    try {
      const session = await this.ensureAuthenticatedSession();
      await this.withAutoRefresh(session, (token) =>
        this.client.callRpc('ft_close_room', { p_room_id: roomId }, token)
      );
    } catch {
      // Ignore close error on cleanup
    }
    this.client.unsubscribe();
    settingsStore.setLastRoomId(null);
  }

  subscribeToRoom(
    roomId: string,
    getAccessToken: () => string | null,
    onRoomChanged: () => void,
    onConnectionChanged: (connected: boolean) => void
  ) {
    this.client.subscribeToRoom(roomId, getAccessToken, onRoomChanged, onConnectionChanged);
  }

  reconnectRealtimeIfNeeded() {
    this.client.reconnectIfDisconnected();
  }

  unsubscribeRealtime() {
    this.client.unsubscribe();
  }

  private async withAutoRefresh(
    session: AuthSession,
    block: (token: string) => Promise<Record<string, unknown>>
  ): Promise<Record<string, unknown>> {
    try {
      return await block(session.accessToken);
    } catch (e) {
      if (e instanceof SupabaseApiException && e.isAuthExpired) {
        let refreshed: AuthSession;
        try {
          refreshed = await this.client.refreshSession(
            session.refreshToken,
            session.isAnonymous
          );
        } catch {
          refreshed = await this.client.signInAnonymously();
        }
        settingsStore.saveSession(refreshed);
        return await block(refreshed.accessToken);
      }
      throw e;
    }
  }

  localizedError(error: unknown, lang: AppLanguage): string {
    const bn = lang === AppLanguage.BANGLA;
    if (error instanceof SupabaseApiException) {
      if (error.isSchemaMissing) {
        return bn
          ? 'সুপাবেজে আম - জাম গেম স্কিমা পাওয়া যায়নি। সেটিংস → সেটআপ নির্দেশিকা দেখে supabase/schema.sql বা supabase/sql/ ফাইলগুলো চালান।'
          : 'Game schema not found on Supabase. Run supabase/schema.sql (or supabase/sql/ parts) from Settings → Setup Guide.';
      }
      const msg = error.message ?? '';
      if (error.code === 'ANON_AUTH_DISABLED') {
        return bn
          ? 'সুপাবেজ ড্যাশবোর্ডে Anonymous Sign-In চালু করুন অথবা ইমেইল দিয়ে সাইন ইন করুন।'
          : 'Enable Anonymous Sign-In in Supabase Dashboard or sign in with email.';
      }
      if (msg.includes('INVALID_BOT_COUNT')) {
        return bn ? 'অন্তত ১ জন মানব খেলোয়াড় থাকতে হবে।' : 'At least 1 human player is required.';
      }
      if (msg.includes('INVALID_BOT_DIFFICULTY')) {
        return bn
          ? 'সঠিক কম্পিউটার খেলার স্তর নির্বাচন করুন।'
          : 'Please select a valid computer difficulty.';
      }
      if (msg.includes('INVALID_ROOM_CODE')) {
        return bn ? 'সঠিক ৬-অক্ষরের রুম কোড দিন।' : 'Enter a valid 6-character room code.';
      }
      if (msg.includes('ROOM_NOT_FOUND')) {
        return bn ? 'এই কোডে কোনো রুম পাওয়া যায়নি।' : 'No room found with this code.';
      }
      if (msg.includes('ROOM_FULL')) {
        return bn ? 'এই রুমটি ইতিমধ্যে পূর্ণ হয়ে গেছে।' : 'This room is already full.';
      }
      if (msg.includes('ROOM_CLOSED')) {
        return bn ? 'এই রুমটি বন্ধ করা হয়েছে।' : 'This room has been closed.';
      }
      if (msg.includes('GAME_ALREADY_STARTED')) {
        return bn
          ? 'এই রুমে খেলা ইতিমধ্যে শুরু হয়ে গেছে।'
          : 'The game has already started in this room.';
      }
      if (msg.includes('PLAYERS_NOT_READY')) {
        return bn
          ? 'সবাই প্রস্তুত (Ready) হলে খেলা শুরু করতে পারবেন।'
          : 'All players must be Ready before starting.';
      }
      if (msg.includes('WAITING_FOR_PLAYERS')) {
        return bn
          ? 'সব মানব প্লেয়ার এখনো রুমে যোগ দেয়নি।'
          : 'Waiting for all human players to join.';
      }
      if (msg.includes('NOT_YOUR_TURN')) {
        return bn
          ? 'এখন আপনার চাল নয়—দয়া করে অপেক্ষা করুন।'
          : 'It is not your turn right now.';
      }
      if (msg.includes('CARD_NOT_OWNED')) {
        return bn ? 'এই তাসটি আপনার হাতে নেই।' : 'You do not own this card.';
      }
      if (msg.includes('HOST_ONLY')) {
        return bn
          ? 'শুধু রুমের হোস্ট এটি করতে পারবেন।'
          : 'Only the room host can do this.';
      }
      return (
        msg ||
        (bn ? 'সার্ভারের সাথে যোগাযোগ করা যায়নি।' : 'Could not complete server action.')
      );
    }
    return bn
      ? 'ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।'
      : 'Check your connection and try again.';
  }

  private parseSnapshot(root: Record<string, unknown>): GameSnapshot {
    const r = asRecord(root.room);
    if (!r) throw new Error('Invalid snapshot: missing room');

    const botCount = typeof r.bot_count === 'number' ? r.bot_count : 0;
    const rawDiff =
      typeof r.bot_difficulty === 'string' && r.bot_difficulty !== 'null'
        ? r.bot_difficulty
        : null;

    const room: RoomInfo = {
      id: String(r.id),
      code: String(r.code),
      hostId: String(r.host_id),
      status: roomStatusFromRaw(String(r.status ?? 'lobby')),
      maxPlayers: Number(r.max_players ?? 4),
      botCount,
      botDifficulty: botCount > 0 && rawDiff ? botDifficultyFromRaw(rawDiff) : null,
      roundCount: Number(r.round_count ?? 4),
      scoreSchedule: asArray(r.score_schedule).map((x) => Number(x)),
      selectedFruits: asArray(r.selected_fruits).map((x) => String(x)),
      currentRound: Number(r.current_round ?? 0),
      stateVersion: Number(r.state_version ?? 1),
      pauseReason:
        typeof r.pause_reason === 'string' && r.pause_reason !== 'null'
          ? r.pause_reason
          : null,
    };

    const rd = asRecord(root.round);
    const round: RoundInfo | null = rd
      ? {
          id: String(rd.id),
          roundNumber: Number(rd.round_number ?? 1),
          status: String(rd.status ?? ''),
          activeOrder: asArray(rd.active_order).map((x) => String(x)),
          eliminatedOrder: asArray(rd.eliminated_order).map((x) => String(x)),
          currentTurnParticipantId:
            typeof rd.current_turn_participant_id === 'string' &&
            rd.current_turn_participant_id !== 'null'
              ? rd.current_turn_participant_id
              : null,
          lastSenderParticipantId:
            typeof rd.last_sender_participant_id === 'string' &&
            rd.last_sender_participant_id !== 'null'
              ? rd.last_sender_participant_id
              : null,
          stateVersion: Number(rd.state_version ?? 1),
        }
      : null;

    const players: PlayerInfo[] = asArray(root.players).map((item) => {
      const p = asRecord(item) ?? {};
      const type = playerTypeFromRaw(String(p.player_type ?? 'human'));
      const pDiff =
        typeof p.bot_difficulty === 'string' && p.bot_difficulty !== 'null'
          ? p.bot_difficulty
          : null;
      return {
        participantId: String(p.participant_id ?? ''),
        playerType: type,
        botDifficulty: type === 'bot' && pDiff ? botDifficultyFromRaw(pDiff) : null,
        displayName: String(p.display_name ?? ''),
        avatarId: String(p.avatar_id ?? 'mango'),
        seatIndex: Number(p.seat_index ?? 0),
        isReady: Boolean(p.is_ready),
        isHost: Boolean(p.is_host),
        connectionStatus: String(p.connection_status ?? 'connected'),
        reconnectSecondsLeft:
          typeof p.reconnect_seconds_left === 'number' ? p.reconnect_seconds_left : null,
        cardCount: Number(p.card_count ?? 0),
        isEliminated: Boolean(p.is_eliminated),
        roundPlacement:
          typeof p.round_placement === 'number' ? p.round_placement : null,
        totalPoints: Number(p.total_points ?? 0),
      };
    });

    const myHand = parseCardList(root.my_hand);

    const scores: PlayerScoreEntry[] = asArray(root.scores).map((item) => {
      const s = asRecord(item) ?? {};
      return {
        roundNumber: Number(s.round_number ?? 1),
        participantId: String(s.participant_id ?? ''),
        placement: Number(s.placement ?? 1),
        points: Number(s.points ?? 0),
        cumulativePoints: Number(s.cumulative_points ?? 0),
        winningFruit:
          typeof s.winning_fruit === 'string' && s.winning_fruit !== 'null'
            ? s.winning_fruit
            : null,
        winningCards: parseCardList(s.winning_cards),
      };
    });

    const events: GameEvent[] = asArray(root.events).map((item) => {
      const ev = asRecord(item) ?? {};
      const payload = asRecord(ev.payload) ?? {};
      return {
        eventSeq: Number(ev.event_seq ?? 0),
        eventType: String(ev.event_type ?? ''),
        actorParticipantId:
          typeof ev.actor_participant_id === 'string' && ev.actor_participant_id !== 'null'
            ? ev.actor_participant_id
            : null,
        targetParticipantId:
          typeof ev.target_participant_id === 'string' && ev.target_participant_id !== 'null'
            ? ev.target_participant_id
            : null,
        fromSeat: typeof payload.from_seat === 'number' ? payload.from_seat : null,
        toSeat: typeof payload.to_seat === 'number' ? payload.to_seat : null,
        fruitId:
          typeof payload.fruit_id === 'string' && payload.fruit_id !== 'null'
            ? payload.fruit_id
            : null,
        placement: typeof payload.placement === 'number' ? payload.placement : null,
        points: typeof payload.points === 'number' ? payload.points : null,
      };
    });

    return {
      room,
      round,
      players,
      myUserId: String(root.my_user_id ?? ''),
      myParticipantId: String(root.my_participant_id ?? ''),
      myHand,
      scores,
      events,
      serverTime:
        typeof root.server_time === 'string' && root.server_time !== 'null'
          ? root.server_time
          : null,
    };
  }
}

export const gameRepository = new GameRepository();
