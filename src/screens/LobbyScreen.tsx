import { CheckCircle2, Crown, Hourglass, Play } from 'lucide-react';
import { FruitCatalog } from '../domain/fruitCatalog';
import {
  AppLanguage,
  getBotDifficultyMeta,
  getRequiredHumanCount,
  isPlayerBot,
  snapIsHost,
  snapMe,
  type MainUiState,
} from '../domain/models';
import {
  BotBadge,
  FeltSecondaryButton,
  GameTopBar,
  GoldPrimaryButton,
  PlayerAvatar,
  RoomCodePill,
} from '../components/CommonComponents';

interface LobbyScreenProps {
  uiState: MainUiState;
  onBackLeave: () => void;
  onToggleReady: () => void;
  onStartGame: () => void;
  onCopiedNotice: (msg: string) => void;
}

export function LobbyScreen({
  uiState,
  onBackLeave,
  onToggleReady,
  onStartGame,
  onCopiedNotice,
}: LobbyScreenProps) {
  const bn = uiState.settings.language === AppLanguage.BANGLA;
  const snap = uiState.snapshot;
  if (!snap) return null;

  const isHost = snapIsHost(snap);
  const me = snapMe(snap);
  const allJoined = snap.players.length === snap.room.maxPlayers;
  const allReady = allJoined && snap.players.every((p) => p.isReady);
  const missingHumans = Math.max(0, snap.room.maxPlayers - snap.players.length);
  const roomDiff = snap.room.botDifficulty ? getBotDifficultyMeta(snap.room.botDifficulty) : null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(snap.room.code);
      onCopiedNotice(bn ? 'রুম কোড কপি হয়েছে!' : 'Room code copied!');
    } catch {
      onCopiedNotice(snap.room.code);
    }
  };

  const handleShare = async () => {
    const shareText = bn
      ? `আম - জাম খেলতে যোগ দাও! রুম কোড: ${snap.room.code}`
      : `Join my আম - জাম room! Code: ${snap.room.code}`;
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({ title: 'আম - জাম', text: shareText });
        return;
      } catch {
        // Fallback to clipboard copy
      }
    }
    try {
      await navigator.clipboard.writeText(shareText);
      onCopiedNotice(bn ? 'আমন্ত্রণ লিংক কপি হয়েছে!' : 'Invite message copied!');
    } catch {
      onCopiedNotice(shareText);
    }
  };

  return (
    <div className="relative z-10 flex min-h-screen w-full flex-col">
      <GameTopBar
        title={bn ? 'আম - জাম · অপেক্ষার কক্ষ' : 'আম - জাম · Lobby'}
        onBack={onBackLeave}
        trailing={
          <span
            className={`mr-1 inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] font-medium text-[#FAF3E0] ${
              uiState.isRealtimeConnected ? 'bg-[#56C58B]/20' : 'bg-[#E6B44C]/20'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                uiState.isRealtimeConnected ? 'bg-[#56C58B]' : 'bg-[#E6B44C]'
              }`}
            />
            {uiState.isRealtimeConnected
              ? bn
                ? 'লাইভ'
                : 'Live'
              : bn
              ? 'সংযুক্ত হচ্ছে'
              : 'Syncing'}
          </span>
        }
      />

      <div className="flex flex-1 justify-center px-5 pb-8 pt-2">
        <div className="w-full max-w-[560px] space-y-4">
          <RoomCodePill
            code={snap.room.code}
            label={bn ? 'বন্ধুদের পাঠানোর রুম কোড' : 'Share this Room Code'}
            onCopy={handleCopy}
            onShare={handleShare}
          />

          {/* Match rules summary */}
          <div className="space-y-1.5 rounded-2xl border border-[#28785D] bg-[#104332]/85 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-base font-semibold text-[#F0D47E]">
                {bn
                  ? `${FruitCatalog.toBanglaDigits(snap.room.maxPlayers)} আসন · ${FruitCatalog.toBanglaDigits(snap.room.roundCount)} রাউন্ড`
                  : `${snap.room.maxPlayers} Seats · ${snap.room.roundCount} Rounds`}
              </p>
              <p className="text-sm font-semibold text-[#B7C9C0] tabular-nums">
                {bn
                  ? `${FruitCatalog.toBanglaDigits(4 * snap.room.maxPlayers + 1)} তাস`
                  : `${4 * snap.room.maxPlayers + 1} cards`}
              </p>
            </div>
            <p className="text-sm font-semibold text-[#56C58B]">
              {bn
                ? `মানুষ: ${FruitCatalog.toBanglaDigits(getRequiredHumanCount(snap.room))} · কম্পিউটার: ${FruitCatalog.toBanglaDigits(snap.room.botCount)}${
                    roomDiff ? ` (${roomDiff.labelBn})` : ''
                  }`
                : `Humans: ${getRequiredHumanCount(snap.room)} · Computer: ${snap.room.botCount}${
                    roomDiff ? ` (${roomDiff.labelEn})` : ''
                  }`}
            </p>
            <p className="text-sm text-[#FAF3E0]">
              {snap.room.selectedFruits
                .map((id) => FruitCatalog.getById(id).banglaName)
                .join(' · ')}{' '}
              + ডাব
            </p>
          </div>

          {/* Player seats */}
          <h2 className="text-base font-semibold text-[#F0D47E]">
            {bn
              ? `আসনসমূহ (${FruitCatalog.toBanglaDigits(snap.players.length)}/${FruitCatalog.toBanglaDigits(snap.room.maxPlayers)})`
              : `Player Seats (${snap.players.length}/${snap.room.maxPlayers})`}
          </h2>

          <div className="space-y-2.5">
            {Array.from({ length: snap.room.maxPlayers }).map((_, seat) => {
              const player = snap.players.find((p) => p.seatIndex === seat);
              const bot = player ? isPlayerBot(player) : false;
              return (
                <div
                  key={seat}
                  className={`flex items-center gap-3 rounded-2xl border px-3.5 py-2.5 ${
                    player ? 'bg-[#175742]/70' : 'bg-[#0B3325]/60'
                  } ${
                    player?.isReady ? 'border-[#56C58B]/60' : 'border-[#28785D]/60'
                  }`}
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#D4AF37]/50 bg-[#104332] text-xs font-bold text-[#F0D47E] tabular-nums">
                    {bn ? FruitCatalog.toBanglaDigits(seat + 1) : seat + 1}
                  </span>

                  {player ? (
                    <>
                      <PlayerAvatar
                        avatarId={player.avatarId}
                        size={42}
                        highlighted={player.isHost}
                        isBot={bot}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate text-base font-semibold text-[#FAF3E0]">
                            {player.displayName}
                          </span>
                          {player.isHost && (
                            <Crown
                              className="h-4 w-4 shrink-0 text-[#F0D47E]"
                              aria-label="রুমের হোস্ট"
                            />
                          )}
                          {bot && (
                            <BotBadge
                              label={(() => {
                                const d = getBotDifficultyMeta(player.botDifficulty);
                                return bn
                                  ? `কম্পিউটার · ${d.labelBn}`
                                  : `Bot · ${d.labelEn}`;
                              })()}
                            />
                          )}
                        </div>
                        <p className="text-xs text-[#B7C9C0]">
                          {bot
                            ? bn
                              ? 'কম্পিউটার খেলোয়াড় (প্রস্তুত)'
                              : 'Computer player (Ready)'
                            : player.participantId === snap.myParticipantId
                            ? bn
                              ? 'আপনি'
                              : 'You'
                            : player.isHost
                            ? bn
                              ? 'হোস্ট'
                              : 'Host'
                            : bn
                            ? 'মানব খেলোয়াড়'
                            : 'Human player'}
                        </p>
                      </div>
                      {player.isReady ? (
                        <CheckCircle2
                          className="h-5 w-5 shrink-0 text-[#56C58B]"
                          aria-label="প্রস্তুত"
                        />
                      ) : (
                        <Hourglass
                          className="h-5 w-5 shrink-0 text-[#E6B44C]"
                          aria-label="অপেক্ষায়"
                        />
                      )}
                    </>
                  ) : (
                    <p className="py-2 text-sm text-[#B7C9C0]/70">
                      {bn ? 'মানব খেলোয়াড়ের অপেক্ষায়...' : 'Waiting for human player...'}
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          {/* Ready / Start controls */}
          {isHost ? (
            <div className="space-y-2.5 pt-1">
              {!allReady && (
                <p className="text-sm text-[#E6B44C]">
                  {!allJoined
                    ? bn
                      ? `শুরু করতে আরও ${FruitCatalog.toBanglaDigits(missingHumans)} জন মানব প্লেয়ার প্রয়োজন।`
                      : `Waiting for ${missingHumans} more human player(s) to join.`
                    : bn
                    ? 'সবাই প্রস্তুত (Ready) হলে খেলা শুরু করতে পারবেন।'
                    : 'Waiting for everyone to mark Ready.'}
                </p>
              )}
              <GoldPrimaryButton
                onClick={onStartGame}
                disabled={!allReady || uiState.isBusy}
                className="w-full"
                leadingIcon={<Play className="h-5 w-5 fill-current" />}
              >
                {bn ? 'টুর্নামেন্ট শুরু করুন' : 'Start Tournament'}
              </GoldPrimaryButton>
            </div>
          ) : (
            <GoldPrimaryButton
              onClick={onToggleReady}
              disabled={uiState.isBusy}
              className="w-full"
            >
              {me?.isReady
                ? bn
                  ? 'প্রস্তুতি বাতিল করুন'
                  : 'Cancel Ready'
                : bn
                ? 'আমি প্রস্তুত (Ready)'
                : "I'm Ready"}
            </GoldPrimaryButton>
          )}

          <FeltSecondaryButton onClick={onBackLeave} className="w-full">
            {isHost
              ? bn
                ? 'রুম বন্ধ করুন'
                : 'Close Room'
              : bn
              ? 'রুম ছাড়ুন'
              : 'Leave Room'}
          </FeltSecondaryButton>
        </div>
      </div>
    </div>
  );
}
