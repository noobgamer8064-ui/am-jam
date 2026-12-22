import { Play } from 'lucide-react';
import { FruitCatalog } from '../domain/fruitCatalog';
import {
  AppLanguage,
  isPlayerBot,
  snapCurrentRoundScores,
  snapIsHost,
  type MainUiState,
} from '../domain/models';
import {
  BotBadge,
  FeltSecondaryButton,
  GameTopBar,
  GoldPrimaryButton,
  PlayerAvatar,
} from '../components/CommonComponents';
import { FruitPlayingCard } from '../components/PlayingCard';

interface RoundResultsScreenProps {
  uiState: MainUiState;
  onStartNextRound: () => void;
  onBackToHome: () => void;
}

export function RoundResultsScreen({
  uiState,
  onStartNextRound,
  onBackToHome,
}: RoundResultsScreenProps) {
  const bn = uiState.settings.language === AppLanguage.BANGLA;
  const snap = uiState.snapshot;
  if (!snap) return null;

  const isHost = snapIsHost(snap);
  const roundScores = snapCurrentRoundScores(snap);

  return (
    <div className="relative z-10 flex min-h-screen w-full flex-col">
      <GameTopBar
        title={
          bn
            ? `আম - জাম · রাউন্ড ${FruitCatalog.toBanglaDigits(snap.room.currentRound)}`
            : `আম - জাম · Round ${snap.room.currentRound}`
        }
      />

      <div className="flex flex-1 justify-center px-5 pb-8 pt-2">
        <div className="w-full max-w-[560px] space-y-3">
          {roundScores.map((score) => {
            const player = snap.players.find((p) => p.participantId === score.participantId);
            const isWinner = score.placement === 1;
            const bot = player ? isPlayerBot(player) : false;

            return (
              <div
                key={`${score.roundNumber}_${score.participantId}`}
                className={`space-y-2.5 rounded-[18px] border p-3.5 ${
                  isWinner
                    ? 'border-[#D4AF37] bg-[#175742]'
                    : 'border-[#28785D] bg-[#104332]/88'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                      isWinner
                        ? 'bg-[#D4AF37] text-[#1E1A12]'
                        : 'bg-[#28785D] text-[#FAF3E0]'
                    }`}
                  >
                    {FruitCatalog.toOrdinal(score.placement, bn)}
                  </span>

                  {player && (
                    <PlayerAvatar
                      avatarId={player.avatarId}
                      size={40}
                      highlighted={isWinner}
                      isBot={bot}
                    />
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`truncate text-base font-semibold ${
                          isWinner ? 'text-[#F0D47E]' : 'text-[#FAF3E0]'
                        }`}
                      >
                        {player?.displayName ?? ''}
                      </span>
                      {bot && <BotBadge label={bn ? 'কম্পিউটার' : 'Bot'} />}
                    </div>
                    <p className="text-sm text-[#B7C9C0]">
                      {score.winningFruit
                        ? (() => {
                            const f = FruitCatalog.getById(score.winningFruit);
                            return bn
                              ? `বিজয়ী ফল: ${f.banglaName}`
                              : `Completed: ${f.banglaName}`;
                          })()
                        : bn
                        ? 'শেষ সক্রিয় প্লেয়ার'
                        : 'Last remaining player'}
                    </p>
                  </div>

                  <div className="shrink-0 text-right tabular-nums">
                    <p
                      className={`text-lg font-bold ${
                        score.points > 0 ? 'text-[#56C58B]' : 'text-[#B7C9C0]'
                      }`}
                    >
                      {bn ? `+${FruitCatalog.toBanglaDigits(score.points)}` : `+${score.points}`}
                    </p>
                    <p className="text-[11px] text-[#B7C9C0]">
                      {bn
                        ? `মোট ${FruitCatalog.toBanglaDigits(score.cumulativePoints)}`
                        : `Total ${score.cumulativePoints}`}
                    </p>
                  </div>
                </div>

                {score.winningCards.length > 0 && (
                  <div className="grid grid-cols-4 gap-2">
                    {score.winningCards.map((card) => (
                      <FruitPlayingCard
                        key={card.id}
                        card={card}
                        compact
                        isGlowingWin={isWinner}
                        className="w-full"
                      />
                    ))}
                  </div>
                )}
              </div>
            );
          })}

          <div className="space-y-2.5 pt-2">
            {isHost ? (
              <GoldPrimaryButton
                onClick={onStartNextRound}
                disabled={uiState.isBusy}
                className="w-full"
                leadingIcon={<Play className="h-5 w-5 fill-current" />}
              >
                {bn
                  ? `পরবর্তী রাউন্ড শুরু করুন (${FruitCatalog.toBanglaDigits(
                      snap.room.currentRound + 1
                    )}/${FruitCatalog.toBanglaDigits(snap.room.roundCount)})`
                  : `Start Round ${snap.room.currentRound + 1}/${snap.room.roundCount}`}
              </GoldPrimaryButton>
            ) : (
              <p className="py-2 text-center text-base font-medium text-[#F0D47E]">
                {bn
                  ? 'হোস্ট পরবর্তী রাউন্ড শুরু করার অপেক্ষায়...'
                  : 'Waiting for host to start next round...'}
              </p>
            )}

            <FeltSecondaryButton onClick={onBackToHome} className="w-full">
              {bn ? 'হোমে ফিরে যান' : 'Back to Home'}
            </FeltSecondaryButton>
          </div>
        </div>
      </div>
    </div>
  );
}
