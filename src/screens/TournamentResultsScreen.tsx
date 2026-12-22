import { RotateCcw, Trophy } from 'lucide-react';
import { FruitCatalog } from '../domain/fruitCatalog';
import { FruitGameEngine } from '../domain/fruitGameEngine';
import { AppLanguage, PlayerType, type MainUiState } from '../domain/models';
import {
  BotBadge,
  FeltSecondaryButton,
  GameTopBar,
  GoldPrimaryButton,
  PlayerAvatar,
} from '../components/CommonComponents';

interface TournamentResultsScreenProps {
  uiState: MainUiState;
  onPlayAgain: () => void;
  onBackHome: () => void;
}

export function TournamentResultsScreen({
  uiState,
  onPlayAgain,
  onBackHome,
}: TournamentResultsScreenProps) {
  const bn = uiState.settings.language === AppLanguage.BANGLA;
  const snap = uiState.snapshot;
  if (!snap) return null;

  const leaderboard = FruitGameEngine.computeLeaderboard(snap.players);
  const winners = leaderboard.filter((e) => e.rank === 1);
  const isSharedWin = winners.length > 1;

  return (
    <div className="relative z-10 flex min-h-screen w-full flex-col">
      <GameTopBar title={bn ? 'আম - জাম · টুর্নামেন্ট ফলাফল' : 'আম - জাম · Leaderboard'} />

      <div className="flex flex-1 justify-center px-5 pb-8 pt-2">
        <div className="w-full max-w-[560px] space-y-3.5">
          {/* Champion Card */}
          <div
            className={`flex flex-col items-center gap-2 rounded-3xl border-[1.8px] border-[#D4AF37] bg-[#175742]/92 p-6 text-center ${
              uiState.settings.reduceMotion ? '' : 'animate-trophy-pop'
            }`}
          >
            <Trophy className="h-14 w-14 text-[#F0D47E]" aria-hidden="true" />
            <h2 className="font-display text-3xl text-[#F0D47E]">
              {isSharedWin
                ? bn
                  ? 'যুগ্ম চ্যাম্পিয়ন!'
                  : 'Shared Champions!'
                : bn
                ? 'চ্যাম্পিয়ন!'
                : 'Tournament Champion!'}
            </h2>
            <p className="text-xl font-semibold text-[#FAF3E0]">
              {winners.map((w) => w.displayName).join(' & ')}
            </p>
            {winners[0] && (
              <p className="text-base font-semibold text-[#F0D47E] tabular-nums">
                {bn
                  ? `মোট ${FruitCatalog.toBanglaDigits(winners[0].totalPoints)} পয়েন্ট`
                  : `${winners[0].totalPoints} total points`}
              </p>
            )}
          </div>

          {/* Full sorted leaderboard with shared tie ranks */}
          <div className="space-y-2.5">
            {leaderboard.map((entry) => {
              const isChamp = entry.rank === 1;
              const isBot = entry.playerType === PlayerType.BOT;
              return (
                <div
                  key={entry.participantId}
                  className={`flex items-center gap-3 rounded-2xl border px-3.5 py-3 ${
                    isChamp
                      ? 'border-[#D4AF37] bg-[#175742]/80'
                      : 'border-[#28785D] bg-[#104332]/88'
                  }`}
                >
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-base font-bold tabular-nums ${
                      isChamp
                        ? 'bg-[#D4AF37] text-[#1E1A12]'
                        : 'bg-[#28785D] text-[#FAF3E0]'
                    }`}
                  >
                    {bn ? FruitCatalog.toBanglaDigits(entry.rank) : entry.rank}
                  </span>

                  <PlayerAvatar
                    avatarId={entry.avatarId}
                    size={42}
                    highlighted={isChamp}
                    isBot={isBot}
                  />

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`truncate text-base font-semibold ${
                          isChamp ? 'text-[#F0D47E]' : 'text-[#FAF3E0]'
                        }`}
                      >
                        {entry.displayName}
                      </span>
                      {isBot && <BotBadge label={bn ? 'কম্পিউটার' : 'Bot'} />}
                    </div>
                    {entry.isTied && (
                      <p className="text-[11px] font-medium text-[#F0D47E]">
                        {bn ? 'যুগ্ম অবস্থান' : 'Shared rank (tie)'}
                      </p>
                    )}
                  </div>

                  <p
                    className={`shrink-0 text-lg font-bold tabular-nums ${
                      isChamp ? 'text-[#F0D47E]' : 'text-[#FAF3E0]'
                    }`}
                  >
                    {bn
                      ? `${FruitCatalog.toBanglaDigits(entry.totalPoints)} প.`
                      : `${entry.totalPoints} pts`}
                  </p>
                </div>
              );
            })}
          </div>

          <div className="space-y-2.5 pt-2">
            <GoldPrimaryButton
              onClick={onPlayAgain}
              className="w-full"
              leadingIcon={<RotateCcw className="h-[18px] w-[18px]" />}
            >
              {bn ? 'আবার খেলুন' : 'Play Again'}
            </GoldPrimaryButton>
            <FeltSecondaryButton onClick={onBackHome} className="w-full">
              {bn ? 'হোমে ফিরে যান' : 'Back to Home'}
            </FeltSecondaryButton>
          </div>
        </div>
      </div>
    </div>
  );
}
