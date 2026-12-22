export enum RoomStatus {
  LOBBY = 'lobby',
  PLAYING = 'playing',
  ROUND_RESULTS = 'round_results',
  TOURNAMENT_RESULTS = 'tournament_results',
  PAUSED = 'paused',
  CLOSED = 'closed',
}

export function roomStatusFromRaw(value: string | null | undefined): RoomStatus {
  const entries = Object.values(RoomStatus);
  return entries.find((s) => s === value) ?? RoomStatus.LOBBY;
}

export enum PlayerType {
  HUMAN = 'human',
  BOT = 'bot',
}

export function playerTypeFromRaw(value: string | null | undefined): PlayerType {
  if (value && value.toLowerCase() === PlayerType.BOT) return PlayerType.BOT;
  return PlayerType.HUMAN;
}

export enum BotDifficulty {
  EASY = 'easy',
  MEDIUM = 'medium',
  HARD = 'hard',
}

export interface BotDifficultyMeta {
  raw: BotDifficulty;
  labelBn: string;
  labelEn: string;
  descBn: string;
  descEn: string;
}

export const BOT_DIFFICULTIES: BotDifficultyMeta[] = [
  {
    raw: BotDifficulty.EASY,
    labelBn: 'সহজ',
    labelEn: 'Easy',
    descBn: 'সাধারণ বৈধ চাল দেয়',
    descEn: 'Simple legal moves',
  },
  {
    raw: BotDifficulty.MEDIUM,
    labelBn: 'মাঝারি',
    labelEn: 'Medium',
    descBn: 'নিজের সেট বাঁচায় ও ডাব ব্যবহার করে',
    descEn: 'Protects sets and uses ডাব defensively',
  },
  {
    raw: BotDifficulty.HARD,
    labelBn: 'কঠিন',
    labelEn: 'Hard',
    descBn: 'নিজের হাত ও প্রকাশ্য তথ্য বিশ্লেষণ করে খেলে',
    descEn: 'Strategic play using own hand & public info',
  },
];

export function botDifficultyFromRaw(value: string | null | undefined): BotDifficulty {
  if (!value) return BotDifficulty.MEDIUM;
  const lower = value.toLowerCase();
  if (lower === BotDifficulty.EASY) return BotDifficulty.EASY;
  if (lower === BotDifficulty.HARD) return BotDifficulty.HARD;
  return BotDifficulty.MEDIUM;
}

export function getBotDifficultyMeta(diff: BotDifficulty | null | undefined): BotDifficultyMeta {
  return BOT_DIFFICULTIES.find((d) => d.raw === diff) ?? BOT_DIFFICULTIES[1];
}

export enum AppLanguage {
  BANGLA = 'bn',
  ENGLISH = 'en',
}

export type AppRoute =
  | 'home'
  | 'profile'
  | 'create'
  | 'join'
  | 'lobby'
  | 'table'
  | 'round_results'
  | 'tournament_results'
  | 'how_to_play'
  | 'settings';

export interface GameCard {
  id: string;
  fruitId: string;
  /** 1..4 for fruit cards, 0 for special ডাব (coconut) card */
  number: number;
}

export interface PlayerInfo {
  participantId: string;
  playerType: PlayerType;
  botDifficulty: BotDifficulty | null;
  displayName: string;
  avatarId: string;
  seatIndex: number;
  isReady: boolean;
  isHost: boolean;
  connectionStatus: string;
  reconnectSecondsLeft: number | null;
  cardCount: number;
  isEliminated: boolean;
  roundPlacement: number | null;
  totalPoints: number;
}

export function isPlayerBot(p: PlayerInfo): boolean {
  return p.playerType === PlayerType.BOT;
}

export function isPlayerDisconnected(p: PlayerInfo): boolean {
  return !isPlayerBot(p) && p.connectionStatus === 'disconnected';
}

export interface RoomInfo {
  id: string;
  code: string;
  hostId: string;
  status: RoomStatus;
  maxPlayers: number;
  botCount: number;
  botDifficulty: BotDifficulty | null;
  roundCount: number;
  scoreSchedule: number[];
  selectedFruits: string[];
  currentRound: number;
  stateVersion: number;
  pauseReason: string | null;
}

export function getRequiredHumanCount(room: RoomInfo): number {
  return Math.max(1, room.maxPlayers - room.botCount);
}

export interface RoundInfo {
  id: string;
  roundNumber: number;
  status: string;
  activeOrder: string[];
  eliminatedOrder: string[];
  currentTurnParticipantId: string | null;
  lastSenderParticipantId: string | null;
  stateVersion: number;
}

export interface PlayerScoreEntry {
  roundNumber: number;
  participantId: string;
  placement: number;
  points: number;
  cumulativePoints: number;
  winningFruit: string | null;
  winningCards: GameCard[];
}

export interface LeaderboardEntry {
  /** Supports shared ranks on ties (e.g., 1, 1, 3) */
  rank: number;
  participantId: string;
  playerType: PlayerType;
  botDifficulty: BotDifficulty | null;
  displayName: string;
  avatarId: string;
  totalPoints: number;
  isTied: boolean;
}

export interface GameEvent {
  eventSeq: number;
  eventType: string;
  actorParticipantId: string | null;
  targetParticipantId: string | null;
  fromSeat: number | null;
  toSeat: number | null;
  fruitId: string | null;
  placement: number | null;
  points: number | null;
}

export interface GameSnapshot {
  room: RoomInfo;
  round: RoundInfo | null;
  players: PlayerInfo[];
  myUserId: string;
  myParticipantId: string;
  myHand: GameCard[];
  scores: PlayerScoreEntry[];
  events: GameEvent[];
  serverTime: string | null;
}

export interface AppSettings {
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  reduceMotion: boolean;
  language: AppLanguage;
  displayName: string;
  avatarId: string;
}

export interface AuthSession {
  userId: string;
  accessToken: string;
  refreshToken: string;
  email: string | null;
  isAnonymous: boolean;
}

export interface ConnectionTestResult {
  serverReachable: boolean;
  schemaReady: boolean;
  authAvailable: boolean;
  latencyMs: number;
  messageBn: string;
  messageEn: string;
}

export interface TransitCardAnimation {
  id: string;
  fromParticipantId: string;
  toParticipantId: string;
  isIncomingToMe: boolean;
  receivedCard?: GameCard | null;
}

export interface MainUiState {
  settings: AppSettings;
  authSession: AuthSession | null;
  isBusy: boolean;
  isPassing: boolean;
  isBotThinking: boolean;
  snapshot: GameSnapshot | null;
  selectedCardId: string | null;
  rejectedCardId: string | null;
  lastError: string | null;
  snackbarMessage: string | null;
  connectionTest: ConnectionTestResult | null;
  isTestingConnection: boolean;
  transitAnimation: TransitCardAnimation | null;
  dealTriggerVersion: number;
  winRevealBanner: string | null;
  isRealtimeConnected: boolean;
  schemaMissingWarning: boolean;
  lastRoomId: string | null;
  showSetupGuide: boolean;
}

// Helper snapshot selectors matching Models.kt computed properties
export function snapIsHost(snap: GameSnapshot): boolean {
  return snap.room.hostId === snap.myUserId;
}

export function snapMe(snap: GameSnapshot): PlayerInfo | undefined {
  return snap.players.find((p) => p.participantId === snap.myParticipantId);
}

export function snapCurrentTurnPlayer(snap: GameSnapshot): PlayerInfo | undefined {
  return snap.players.find((p) => p.participantId === snap.round?.currentTurnParticipantId);
}

export function snapIsMyTurn(snap: GameSnapshot): boolean {
  const me = snapMe(snap);
  return (
    snap.room.status === RoomStatus.PLAYING &&
    snap.round?.status === 'playing' &&
    snap.round.currentTurnParticipantId === snap.myParticipantId &&
    me?.isEliminated === false
  );
}

export function snapIsBotTurn(snap: GameSnapshot): boolean {
  const curr = snapCurrentTurnPlayer(snap);
  return (
    snap.room.status === RoomStatus.PLAYING &&
    snap.round?.status === 'playing' &&
    curr != null &&
    isPlayerBot(curr)
  );
}

/**
 * Determines which connected human client should trigger the idempotent server-side bot turn RPC
 * (host first, else lowest-seat connected human if host is disconnected).
 */
export function snapShouldTriggerBotTurn(snap: GameSnapshot): boolean {
  if (!snapIsBotTurn(snap)) return false;
  const hostPlayer = snap.players.find((p) => p.isHost && !isPlayerBot(p));
  if (hostPlayer && !isPlayerDisconnected(hostPlayer)) {
    return snap.myParticipantId === hostPlayer.participantId;
  }
  const connectedHumans = snap.players
    .filter((p) => !isPlayerBot(p) && !isPlayerDisconnected(p))
    .sort((a, b) => a.seatIndex - b.seatIndex);
  return connectedHumans[0]?.participantId === snap.myParticipantId;
}

export function snapNextActivePlayerAfterMe(snap: GameSnapshot): PlayerInfo | undefined {
  const active = snap.round?.activeOrder;
  if (!active || active.length < 2) return undefined;
  const idx = active.indexOf(snap.myParticipantId);
  if (idx < 0) return undefined;
  const nextId = active[(idx + 1) % active.length];
  return snap.players.find((p) => p.participantId === nextId);
}

export function snapCurrentRoundScores(snap: GameSnapshot): PlayerScoreEntry[] {
  return snap.scores
    .filter((s) => s.roundNumber === snap.room.currentRound)
    .sort((a, b) => a.placement - b.placement);
}

export function snapActiveDisconnectCountdown(snap: GameSnapshot): PlayerInfo | undefined {
  return snap.players.find(
    (p) => !isPlayerBot(p) && isPlayerDisconnected(p) && (p.reconnectSecondsLeft ?? -1) >= 0
  );
}
