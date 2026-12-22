import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Loader2,
  PauseCircle,
  RefreshCw,
  Send,
  WifiOff,
} from 'lucide-react';
import { FruitCatalog } from '../domain/fruitCatalog';
import {
  AppLanguage,
  RoomStatus,
  isPlayerBot,
  isPlayerDisconnected,
  snapActiveDisconnectCountdown,
  snapCurrentTurnPlayer,
  snapIsBotTurn,
  snapIsHost,
  snapIsMyTurn,
  snapMe,
  snapNextActivePlayerAfterMe,
  type GameCard,
  type MainUiState,
  type PlayerInfo,
} from '../domain/models';
import {
  BotBadge,
  FeltSecondaryButton,
  GoldPrimaryButton,
  PlayerAvatar,
} from '../components/CommonComponents';
import {
  CardBackView,
  FannedHandView,
  FruitPlayingCard,
} from '../components/PlayingCard';

interface GameTableScreenProps {
  uiState: MainUiState;
  onSelectCard: (card: GameCard) => void;
  onPassCard: () => void;
  onLeaveTable: () => void;
  onExtendTimeout: () => void;
  onCloseTimedOutRoom: () => void;
}

export function GameTableScreen({
  uiState,
  onSelectCard,
  onPassCard,
  onLeaveTable,
  onExtendTimeout,
  onCloseTimedOutRoom,
}: GameTableScreenProps) {
  const bn = uiState.settings.language === AppLanguage.BANGLA;
  const snap = uiState.snapshot;

  const [transitProgress, setTransitProgress] = useState(0);

  useEffect(() => {
    if (!uiState.transitAnimation || uiState.settings.reduceMotion) {
      setTransitProgress(0);
      return;
    }
    let rafId = 0;
    const start = performance.now();
    const duration = 460;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      setTransitProgress(t);
      if (t < 1) rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [uiState.transitAnimation, uiState.settings.reduceMotion]);

  const mySeat = snap ? snapMe(snap)?.seatIndex ?? 0 : 0;
  const opponents = useMemo(() => {
    if (!snap) return [];
    const sorted = [...snap.players].sort((a, b) => a.seatIndex - b.seatIndex);
    const rotated = sorted.sort((a, b) => {
      const ad = (a.seatIndex - mySeat + snap.room.maxPlayers) % snap.room.maxPlayers;
      const bd = (b.seatIndex - mySeat + snap.room.maxPlayers) % snap.room.maxPlayers;
      return ad - bd;
    });
    return rotated.filter((p) => p.participantId !== snap.myParticipantId);
  }, [snap, mySeat]);

  if (!snap) return null;

  const me = snapMe(snap);
  const isHost = snapIsHost(snap);
  const isMyTurn = snapIsMyTurn(snap);
  const isBotTurn = snapIsBotTurn(snap);
  const currentTurnPlayer = snapCurrentTurnPlayer(snap);
  const nextRecipient = snapNextActivePlayerAfterMe(snap);
  const disconnectedPlayer = snapActiveDisconnectCountdown(snap);
  const isPaused = snap.room.status === RoomStatus.PAUSED;
  const isBotThinkingTurn = isBotTurn && !isPaused;

  const canPass =
    isMyTurn && uiState.selectedCardId !== null && !uiState.isPassing && !isPaused;

  const passLabel = uiState.isPassing
    ? bn
      ? 'পাস হচ্ছে...'
      : 'Passing...'
    : isBotThinkingTurn
    ? bn
      ? 'কম্পিউটারের চাল চলছে...'
      : 'Computer is thinking...'
    : !isMyTurn
    ? bn
      ? 'অন্যের চালের অপেক্ষা...'
      : 'Waiting for your turn...'
    : uiState.selectedCardId === null
    ? bn
      ? '১টি তাস নির্বাচন করুন'
      : 'Select 1 card to pass'
    : nextRecipient
    ? bn
      ? `পাস করুন → ${nextRecipient.displayName}`
      : `Pass → ${nextRecipient.displayName}`
    : bn
    ? 'পাস করুন'
    : 'Pass Card';

  const transit = uiState.transitAnimation;

  return (
    <div className="relative z-10 flex h-dvh w-full flex-col overflow-hidden">
      {/* Compact Table Header */}
      <header className="flex items-center justify-between gap-2 px-3 py-2 sm:px-5">
        <div className="flex min-w-0 items-center gap-1.5">
          <button
            type="button"
            onClick={onLeaveTable}
            aria-label={bn ? 'ফিরে যান' : 'Back'}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#F0D47E] hover:bg-[#175742]/60"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div className="min-w-0">
            <p className="truncate text-base font-semibold text-[#F0D47E]">
              {bn
                ? `রাউন্ড ${FruitCatalog.toBanglaDigits(snap.room.currentRound)}/${FruitCatalog.toBanglaDigits(snap.room.roundCount)}`
                : `Round ${snap.room.currentRound}/${snap.room.roundCount}`}
            </p>
            <p className="truncate text-[11px] font-medium text-[#B7C9C0]">
              {bn
                ? `আম - জাম · রুম: ${snap.room.code}`
                : `আম - জাম · Room: ${snap.room.code}`}
            </p>
          </div>
        </div>
        <div className="shrink-0 rounded-xl border border-[#D4AF37]/45 bg-[#104332]/85 px-3 py-1.5 text-sm font-semibold text-[#F0D47E] tabular-nums">
          {bn
            ? `পয়েন্ট: ${FruitCatalog.toBanglaDigits(me?.totalPoints ?? 0)}`
            : `Pts: ${me?.totalPoints ?? 0}`}
        </div>
      </header>

      {/* Disconnect 60s countdown strip */}
      {disconnectedPlayer && !isPaused && (
        <div className="mx-4 mb-1 flex items-center gap-2 rounded-xl border border-[#C8453B] bg-[#C8453B]/25 px-3 py-2 text-sm font-semibold text-[#FAF3E0]">
          <WifiOff className="h-4 w-4 shrink-0 text-[#F0D47E]" aria-hidden="true" />
          <span className="truncate">
            {bn
              ? `${disconnectedPlayer.displayName} সংযোগ বিচ্ছিন্ন — অপেক্ষা ${FruitCatalog.toBanglaDigits(
                  disconnectedPlayer.reconnectSecondsLeft ?? 0
                )} সে.`
              : `${disconnectedPlayer.displayName} disconnected — holding seat ${
                  disconnectedPlayer.reconnectSecondsLeft ?? 0
                }s`}
          </span>
        </div>
      )}

      {/* Main Oval Tabletop Area */}
      <main className="relative mx-auto w-full max-w-[960px] flex-1 overflow-hidden px-2">
        {/* Oval stitched gold felt rail */}
        <svg
          className="pointer-events-none absolute inset-0 h-full w-full"
          viewBox="0 0 1000 500"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <ellipse
            cx="500"
            cy="255"
            rx="420"
            ry="185"
            fill="rgba(23, 87, 66, 0.35)"
            stroke="rgba(212, 175, 55, 0.42)"
            strokeWidth="2.5"
          />
          <ellipse
            cx="500"
            cy="255"
            rx="402"
            ry="170"
            fill="none"
            stroke="rgba(212, 175, 55, 0.24)"
            strokeWidth="1.2"
            strokeDasharray="12 10"
          />
        </svg>

        {/* Center clockwise medallion & live turn badge */}
        <div className="pointer-events-none absolute left-1/2 top-[53%] flex h-[168px] w-[168px] -translate-x-1/2 -translate-y-1/2 items-center justify-center">
          <svg
            viewBox="0 0 164 164"
            className={`absolute inset-0 h-full w-full ${
              uiState.settings.reduceMotion
                ? 'animate-spin-clockwise-reduced'
                : 'animate-spin-clockwise'
            }`}
            aria-hidden="true"
          >
            <circle
              cx="82"
              cy="82"
              r="72"
              fill="none"
              stroke="rgba(212, 175, 55, 0.35)"
              strokeWidth="2"
              strokeDasharray="16 12"
            />
            <path
              d="M 140 42 A 72 72 0 0 1 151 98"
              fill="none"
              stroke="rgba(240, 212, 126, 0.85)"
              strokeWidth="3"
              strokeLinecap="round"
            />
            <path
              d="M 24 122 A 72 72 0 0 1 13 66"
              fill="none"
              stroke="rgba(240, 212, 126, 0.85)"
              strokeWidth="3"
              strokeLinecap="round"
            />
          </svg>

          <div
            className={`flex h-[126px] w-[126px] flex-col items-center justify-center rounded-full border-[1.5px] bg-[#0B3325]/92 p-3 text-center ${
              isMyTurn
                ? 'border-[#F0D47E]'
                : isBotThinkingTurn
                ? 'border-[#56C58B]'
                : 'border-[#28785D]'
            }`}
          >
            <p
              className={`line-clamp-2 text-sm font-bold leading-snug ${
                isMyTurn
                  ? 'text-[#F0D47E]'
                  : isBotThinkingTurn
                  ? 'text-[#56C58B]'
                  : 'text-[#FAF3E0]'
              }`}
            >
              {isMyTurn
                ? bn
                  ? 'আপনার চাল!'
                  : 'Your Turn!'
                : isBotThinkingTurn
                ? bn
                  ? 'কম্পিউটারের চাল'
                  : "Bot's Turn"
                : currentTurnPlayer?.displayName ?? (bn ? 'অপেক্ষা' : 'Waiting')}
            </p>
            {isMyTurn && nextRecipient ? (
              <p className="mt-1 max-w-full truncate text-[11px] font-medium text-[#56C58B]">
                → {nextRecipient.displayName}
              </p>
            ) : isBotThinkingTurn && currentTurnPlayer ? (
              <p className="mt-1 inline-flex max-w-full items-center gap-1 text-[11px] text-[#B7C9C0]">
                <Loader2 className="h-3 w-3 shrink-0 animate-spin text-[#56C58B]" />
                <span className="truncate">{currentTurnPlayer.displayName}</span>
              </p>
            ) : (
              <p className="mt-1 text-[11px] text-[#B7C9C0]">
                {bn ? 'ঘড়ির কাঁটার দিকে ↻' : 'Clockwise ↻'}
              </p>
            )}
          </div>
        </div>

        {/* Opponents around upper oval arc (1..6 opponents for 2..7 player games) */}
        {opponents.map((opp, idx) => {
          const count = opponents.length;
          const angleDeg = count === 1 ? 270 : 194 + (152 * idx) / (count - 1);
          const rad = (angleDeg * Math.PI) / 180;
          const leftPct = 50 + Math.cos(rad) * 38;
          const topPct = 54 + Math.sin(rad) * 36;
          const isTurn =
            snap.round?.currentTurnParticipantId === opp.participantId &&
            snap.room.status === RoomStatus.PLAYING;

          return (
            <div
              key={opp.participantId}
              className="absolute -translate-x-1/2 -translate-y-1/2"
              style={{
                left: `${leftPct}%`,
                top: `${topPct}%`,
                zIndex: isTurn ? 12 : 4,
              }}
            >
              <OpponentSeatChip
                player={opp}
                isCurrentTurn={isTurn}
                useBangla={bn}
                dense={count >= 5}
              />
            </div>
          );
        })}

        {/* Live curved card transit animation (only after confirmed server pass) */}
        {transit && !uiState.settings.reduceMotion && (
          <div
            className="pointer-events-none absolute z-30"
            style={{
              width: '64px',
              left: `calc(50% + ${
                Math.sin(transitProgress * Math.PI) *
                68 *
                (transit.isIncomingToMe ? -1 : 1)
              }px)`,
              top: `${
                transit.isIncomingToMe
                  ? 22 + transitProgress * 64
                  : 86 - transitProgress * 64
              }%`,
              transform: `translate(-50%, -50%) perspective(600px) rotateY(${Math.min(
                180,
                Math.max(
                  0,
                  transit.isIncomingToMe && transitProgress > 0.55
                    ? (1 - transitProgress) * 180
                    : transitProgress * 180
                )
              )}deg)`,
            }}
          >
            {transit.isIncomingToMe && transitProgress > 0.55 && transit.receivedCard ? (
              <FruitPlayingCard card={transit.receivedCard} compact className="w-full" />
            ) : (
              <CardBackView compact className="w-full" />
            )}
          </div>
        )}

        {/* Four-of-a-kind public reveal banner */}
        {uiState.winRevealBanner && (
          <div className="animate-banner-in absolute left-1/2 top-3 z-40 flex items-center gap-2 rounded-2xl bg-[#D4AF37] px-4 py-2.5 text-sm font-bold text-[#1E1A12] shadow-xl">
            <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span className="whitespace-nowrap">{uiState.winRevealBanner}</span>
          </div>
        )}

        {/* Safe Paused Unresolved State Overlay after 60s reconnect timeout */}
        {isPaused && (
          <div className="absolute inset-0 z-50 flex items-center justify-center bg-[#072219]/75 p-5">
            <div className="flex w-full max-w-[440px] flex-col items-center gap-3 rounded-[22px] border-[1.5px] border-[#D4AF37] bg-[#0B3325] p-6 text-center shadow-2xl">
              <PauseCircle className="h-11 w-11 text-[#F0D47E]" aria-hidden="true" />
              <h2 className="font-display text-2xl text-[#F0D47E]">
                {bn ? 'খেলা সাময়িকভাবে বিরত আছে' : 'Game Paused Safely'}
              </h2>
              <p className="text-sm leading-relaxed text-[#FAF3E0]">
                {bn
                  ? '৬০ সেকেন্ডের অপেক্ষা শেষ হয়েছে। স্বয়ংক্রিয়ভাবে কাউকে বাদ বা বট যুক্ত করা হয়নি। হোস্ট পরবর্তী সিদ্ধান্ত নেবেন।'
                  : 'The 60-second reconnect hold expired. No player was auto-eliminated or replaced by a bot. Host decides how to proceed.'}
              </p>
              {isHost ? (
                <div className="mt-1 flex w-full flex-col gap-2.5">
                  <GoldPrimaryButton
                    onClick={onExtendTimeout}
                    className="w-full"
                    leadingIcon={<RefreshCw className="h-[18px] w-[18px]" />}
                  >
                    {bn ? 'আরও ৬০ সেকেন্ড অপেক্ষা করুন' : 'Extend Hold +60s'}
                  </GoldPrimaryButton>
                  <FeltSecondaryButton onClick={onCloseTimedOutRoom} className="w-full">
                    {bn ? 'রুম বন্ধ করুন' : 'Close Room'}
                  </FeltSecondaryButton>
                </div>
              ) : (
                <p className="text-sm font-semibold text-[#E6B44C]">
                  {bn
                    ? 'হোস্টের সিদ্ধান্তের জন্য অপেক্ষা করা হচ্ছে...'
                    : 'Waiting for host policy decision...'}
                </p>
              )}
            </div>
          </div>
        )}
      </main>

      {/* Local Private Hand & Pass Action Zone */}
      <footer className="rounded-t-3xl border-t border-[#D4AF37]/30 bg-[#072219]/65 px-3 pb-3 pt-2">
        <div className="mx-auto flex w-full max-w-[560px] flex-col items-center">
          {me?.isEliminated ? (
            <div className="my-6 flex items-center gap-2.5 rounded-2xl border border-[#D4AF37] bg-[#175742]/85 px-5 py-3 text-base font-semibold text-[#F0D47E]">
              <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>
                {bn
                  ? `আপনার ৪টি তাস মিলেছে! (${FruitCatalog.toOrdinal(
                      me.roundPlacement ?? 1,
                      true
                    )} স্থান)`
                  : `Four-of-a-kind complete! (${FruitCatalog.toOrdinal(
                      me.roundPlacement ?? 1,
                      false
                    )} place)`}
              </span>
            </div>
          ) : (
            <>
              <FannedHandView
                cards={snap.myHand}
                selectedCardId={uiState.selectedCardId}
                rejectedCardId={uiState.rejectedCardId}
                dealTriggerVersion={uiState.dealTriggerVersion}
                reduceMotion={uiState.settings.reduceMotion}
                enabled={isMyTurn && !uiState.isPassing && !isPaused}
                onCardSelected={onSelectCard}
              />

              <GoldPrimaryButton
                onClick={onPassCard}
                disabled={!canPass}
                className="mt-1.5 w-full"
                leadingIcon={
                  uiState.isPassing ? (
                    <Loader2 className="h-[18px] w-[18px] animate-spin" />
                  ) : (
                    <Send className="h-[18px] w-[18px]" />
                  )
                }
              >
                {passLabel}
              </GoldPrimaryButton>
            </>
          )}
        </div>
      </footer>
    </div>
  );
}

function OpponentSeatChip({
  player,
  isCurrentTurn,
  useBangla,
  dense = false,
}: {
  player: PlayerInfo;
  isCurrentTurn: boolean;
  useBangla: boolean;
  dense?: boolean;
}) {
  const bot = isPlayerBot(player);
  const disconnected = isPlayerDisconnected(player);

  return (
    <div
      className={`flex flex-col items-center rounded-2xl border px-1.5 py-1.5 text-center transition-colors sm:px-2 ${
        dense ? 'w-[84px] sm:w-[108px] md:w-[116px]' : 'w-[104px] sm:w-[116px]'
      } ${
        player.isEliminated
          ? 'bg-[#104332]/75'
          : isCurrentTurn
          ? 'bg-[#1E6A51] shadow-lg'
          : 'bg-[#0B3325]/92'
      } ${
        disconnected
          ? 'border-[#C8453B]'
          : isCurrentTurn
          ? 'border-2 border-[#F0D47E]'
          : player.isEliminated
          ? 'border-[#56C58B]/70'
          : 'border-[#28785D]'
      }`}
    >
      <div className="relative">
        <PlayerAvatar
          avatarId={player.avatarId}
          size={36}
          highlighted={isCurrentTurn}
          isBot={bot}
        />
        {disconnected && (
          <span
            aria-label="সংযোগ বিচ্ছিন্ন"
            className="absolute -right-1 -top-1 flex h-[18px] w-[18px] items-center justify-center rounded-full bg-[#C8453B] text-[#FAF3E0]"
          >
            <WifiOff className="h-2.5 w-2.5" />
          </span>
        )}
      </div>

      <p
        className={`mt-1 w-full truncate text-xs font-semibold ${
          isCurrentTurn ? 'text-[#F0D47E]' : 'text-[#FAF3E0]'
        }`}
      >
        {player.displayName}
      </p>

      {bot && (
        <BotBadge label={useBangla ? 'কম্পিউটার' : 'Bot'} className="mt-0.5" />
      )}

      {player.isEliminated && player.roundPlacement !== null ? (
        <p className="mt-0.5 text-[11px] font-bold text-[#56C58B]">
          {FruitCatalog.toOrdinal(player.roundPlacement, useBangla)}
        </p>
      ) : (
        <div className="mt-1 flex items-center justify-center gap-0.5">
          {Array.from({ length: Math.min(5, Math.max(0, player.cardCount)) }).map((_, i) => (
            <CardBackView key={i} compact className="w-[12px]" />
          ))}
          <span className="ml-1 text-[11px] font-bold text-[#B7C9C0] tabular-nums">
            {useBangla ? FruitCatalog.toBanglaDigits(player.cardCount) : player.cardCount}
          </span>
        </div>
      )}
    </div>
  );
}
