import React, { useState } from 'react';
import { Bot, CheckCircle2, Loader2, Minus, Plus, User } from 'lucide-react';
import { FruitCatalog } from '../domain/fruitCatalog';
import {
  AppLanguage,
  BOT_DIFFICULTIES,
  BotDifficulty,
  type MainUiState,
} from '../domain/models';
import { GameTopBar, GoldPrimaryButton } from '../components/CommonComponents';

interface CreateJoinScreenProps {
  uiState: MainUiState;
  initialJoinTab: boolean;
  onBack: () => void;
  onCreateRoom: (args: {
    maxPlayers: number;
    roundCount: number;
    scoreSchedule: number[];
    selectedFruits: string[];
    botCount: number;
    botDifficulty: BotDifficulty | null;
  }) => void;
  onJoinRoom: (code: string) => void;
}

export function CreateJoinScreen({
  uiState,
  initialJoinTab,
  onBack,
  onCreateRoom,
  onJoinRoom,
}: CreateJoinScreenProps) {
  const bn = uiState.settings.language === AppLanguage.BANGLA;
  const [isJoinTab, setIsJoinTab] = useState(initialJoinTab);

  const [playerCount, setPlayerCount] = useState(4);
  const [botCount, setBotCount] = useState(0);
  const [botDifficulty, setBotDifficulty] = useState<BotDifficulty>(BotDifficulty.MEDIUM);
  const [roundCount, setRoundCount] = useState(4);
  const [scoreScheduleText, setScoreScheduleText] = useState<string[]>(() =>
    FruitCatalog.defaultScoreSchedule(4).map(String)
  );
  const [selectedFruits, setSelectedFruits] = useState<string[]>(() =>
    FruitCatalog.defaultFruitsForCount(4)
  );
  const [joinCode, setJoinCode] = useState('');

  const maxBotsAllowed = Math.max(0, playerCount - 1);
  const humanCount = playerCount - botCount;

  const handlePlayerCountSelected = (newCount: number) => {
    setPlayerCount(newCount);
    if (botCount >= newCount) {
      setBotCount(newCount - 1);
    }
    if (roundCount < newCount) setRoundCount(newCount);
    setScoreScheduleText(FruitCatalog.defaultScoreSchedule(newCount).map(String));
    setSelectedFruits(FruitCatalog.defaultFruitsForCount(newCount));
  };

  const toggleFruit = (fruitId: string) => {
    setSelectedFruits((prev) => {
      if (prev.includes(fruitId)) {
        return prev.filter((id) => id !== fruitId);
      }
      if (prev.length < playerCount) {
        return [...prev, fruitId];
      }
      return prev;
    });
  };

  const parsedScores = scoreScheduleText.map((s) => {
    const parsed = parseInt(s, 10);
    return Number.isNaN(parsed) ? 0 : parsed;
  });
  const fruitValid = selectedFruits.length === playerCount;

  return (
    <div className="relative z-10 flex min-h-screen w-full flex-col">
      <GameTopBar
        title={
          bn
            ? isJoinTab
              ? 'আম - জাম · যোগ দিন'
              : 'আম - জাম · নতুন রুম'
            : isJoinTab
            ? 'আম - জাম · Join Room'
            : 'আম - জাম · Create Room'
        }
        onBack={onBack}
      />

      <div className="flex flex-1 justify-center px-5 pb-8 pt-2">
        <div className="w-full max-w-[560px] space-y-4">
          {/* Mode switch tabs */}
          <div className="grid grid-cols-2 gap-1 rounded-2xl border border-[#28785D] bg-[#104332] p-1">
            <button
              type="button"
              onClick={() => setIsJoinTab(false)}
              className={`h-12 rounded-xl text-sm font-bold transition-colors ${
                !isJoinTab
                  ? 'bg-[#D4AF37] text-[#1E1A12]'
                  : 'text-[#B7C9C0] hover:text-[#FAF3E0]'
              }`}
            >
              {bn ? 'রুম তৈরি' : 'Create Room'}
            </button>
            <button
              type="button"
              onClick={() => setIsJoinTab(true)}
              className={`h-12 rounded-xl text-sm font-bold transition-colors ${
                isJoinTab
                  ? 'bg-[#D4AF37] text-[#1E1A12]'
                  : 'text-[#B7C9C0] hover:text-[#FAF3E0]'
              }`}
            >
              {bn ? 'যোগ দিন' : 'Join Room'}
            </button>
          </div>

          {isJoinTab ? (
            <div className="flex flex-col items-center gap-4 rounded-[20px] border border-[#D4AF37]/45 bg-[#104332]/90 p-5 text-center">
              <h2 className="text-lg font-semibold text-[#FAF3E0]">
                {bn ? '৬-অক্ষরের রুম কোড লিখুন' : 'Enter 6-character room code'}
              </h2>
              <input
                type="text"
                inputMode="text"
                value={joinCode}
                onChange={(e) => {
                  const clean = e.target.value
                    .toUpperCase()
                    .replace(/[^A-Z0-9]/g, '')
                    .slice(0, 6);
                  setJoinCode(clean);
                }}
                placeholder="AB12CD"
                className="w-full rounded-xl border border-[#28785D] bg-[#0B3325] px-4 py-3 text-center font-mono text-2xl font-bold tracking-[0.28em] text-[#F0D47E] placeholder:text-[#B7C9C0]/35 focus:border-[#D4AF37] focus:outline-none"
              />
              <p className="text-sm text-[#B7C9C0]">
                {bn
                  ? 'হোস্টের স্ক্রিনে দেখানো রুম কোডটি দিয়ে সরাসরি একই টেবিলে যোগ দিন।'
                  : 'Ask the host for the room code displayed in their lobby to join the same table.'}
              </p>
              <GoldPrimaryButton
                onClick={() => onJoinRoom(joinCode)}
                disabled={joinCode.length !== 6 || uiState.isBusy}
                className="w-full"
                leadingIcon={
                  uiState.isBusy ? (
                    <Loader2 className="h-[18px] w-[18px] animate-spin" />
                  ) : undefined
                }
              >
                {bn ? 'রুমে প্রবেশ করুন' : 'Join Table'}
              </GoldPrimaryButton>
            </div>
          ) : (
            <>
              {/* 1. Player Configuration */}
              <SectionCard
                title={
                  bn
                    ? `খেলোয়াড় বিন্যাস (মোট ${FruitCatalog.toBanglaDigits(playerCount)} আসন)`
                    : `Player Setup (${playerCount} Total Seats)`
                }
              >
                <div className="space-y-2">
                  <p className="text-sm font-semibold text-[#FAF3E0]">
                    {bn ? 'মোট খেলোয়াড় (২–৭)' : 'Total Players (2–7)'}
                  </p>
                  <div className="grid grid-cols-6 gap-2">
                    {[2, 3, 4, 5, 6, 7].map((count) => {
                      const selected = count === playerCount;
                      return (
                        <button
                          key={count}
                          type="button"
                          onClick={() => handlePlayerCountSelected(count)}
                          className={`h-12 rounded-xl border text-base font-bold transition-colors tabular-nums ${
                            selected
                              ? 'border-[#F0D47E] bg-[#D4AF37] text-[#1E1A12]'
                              : 'border-[#28785D] bg-[#0B3325] text-[#FAF3E0] hover:border-[#D4AF37]/60'
                          }`}
                        >
                          {bn ? FruitCatalog.toBanglaDigits(count) : count}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="text-sm font-semibold text-[#FAF3E0]">
                    {bn
                      ? `কম্পিউটার খেলোয়াড় (০–${FruitCatalog.toBanglaDigits(maxBotsAllowed)})`
                      : `Computer Players (0–${maxBotsAllowed})`}
                  </p>
                  <div
                    className="grid gap-1.5"
                    style={{
                      gridTemplateColumns: `repeat(${maxBotsAllowed + 1}, minmax(0, 1fr))`,
                    }}
                  >
                    {Array.from({ length: maxBotsAllowed + 1 }, (_, i) => i).map((count) => {
                      const selected = count === botCount;
                      return (
                        <button
                          key={count}
                          type="button"
                          onClick={() => setBotCount(count)}
                          className={`h-12 rounded-xl border text-base font-bold transition-colors tabular-nums ${
                            selected
                              ? 'border-[#56C58B] bg-[#2A6249] text-[#F0D47E]'
                              : 'border-[#28785D] bg-[#0B3325] text-[#FAF3E0] hover:border-[#56C58B]/60'
                          }`}
                        >
                          {bn ? FruitCatalog.toBanglaDigits(count) : count}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Live visual seat summary */}
                <div className="space-y-2.5 rounded-2xl border border-[#D4AF37]/40 bg-[#0B3325] p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-semibold text-[#FAF3E0]">
                    <span className="inline-flex items-center gap-1.5">
                      <User className="h-4 w-4 text-[#F0D47E]" aria-hidden="true" />
                      {bn
                        ? `${FruitCatalog.toBanglaDigits(humanCount)} জন মানুষ`
                        : `${humanCount} Human`}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Bot className="h-4 w-4 text-[#56C58B]" aria-hidden="true" />
                      {bn
                        ? `${FruitCatalog.toBanglaDigits(botCount)} জন কম্পিউটার`
                        : `${botCount} Computer`}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {Array.from({ length: humanCount }).map((_, idx) => (
                      <span
                        key={`h_${idx}`}
                        title={idx === 0 ? 'Host' : 'Human'}
                        className="flex h-8 w-8 items-center justify-center rounded-full border border-[#D4AF37]/70 bg-[#175742] text-[#F0D47E]"
                      >
                        <User className="h-4 w-4" aria-hidden="true" />
                      </span>
                    ))}
                    {Array.from({ length: botCount }).map((_, idx) => (
                      <span
                        key={`b_${idx}`}
                        title="Computer"
                        className="flex h-8 w-8 items-center justify-center rounded-full border border-[#56C58B]/85 bg-[#2A6249] text-[#56C58B]"
                      >
                        <Bot className="h-4 w-4" aria-hidden="true" />
                      </span>
                    ))}
                  </div>

                  <p className="text-sm text-[#F0D47E]">
                    {bn
                      ? `মোট তাস: ${FruitCatalog.toBanglaDigits(4 * playerCount + 1)}টি (${FruitCatalog.toBanglaDigits(4 * playerCount)}টি ফলের কার্ড + ১টি ডাব)`
                      : `Total deck: ${4 * playerCount + 1} cards (${4 * playerCount} fruit cards + 1 ডাব)`}
                  </p>
                </div>

                {/* Computer Difficulty selector — only when botCount >= 1 */}
                {botCount >= 1 && (
                  <div className="space-y-2">
                    <p className="text-sm font-semibold text-[#FAF3E0]">
                      {bn ? 'কম্পিউটারের খেলার স্তর' : 'Computer Difficulty'}
                    </p>
                    <div className="grid grid-cols-3 gap-2">
                      {BOT_DIFFICULTIES.map((diff) => {
                        const selected = diff.raw === botDifficulty;
                        return (
                          <button
                            key={diff.raw}
                            type="button"
                            onClick={() => setBotDifficulty(diff.raw)}
                            className={`h-12 rounded-xl border text-sm font-bold transition-colors ${
                              selected
                                ? 'border-[#F0D47E] bg-[#D4AF37] text-[#1E1A12]'
                                : 'border-[#28785D] bg-[#0B3325] text-[#FAF3E0] hover:border-[#D4AF37]/60'
                            }`}
                          >
                            {bn ? diff.labelBn : diff.labelEn}
                          </button>
                        );
                      })}
                    </div>
                    <p className="text-xs text-[#B7C9C0]">
                      {(() => {
                        const meta = BOT_DIFFICULTIES.find((d) => d.raw === botDifficulty);
                        return bn ? meta?.descBn : meta?.descEn;
                      })()}
                    </p>
                  </div>
                )}
              </SectionCard>

              {/* 2. Round Count */}
              <SectionCard title={bn ? 'রাউন্ড সংখ্যা' : 'Tournament Rounds'}>
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm text-[#B7C9C0]">
                    {bn
                      ? `সর্বনিম্ন ${FruitCatalog.toBanglaDigits(playerCount)} রাউন্ড`
                      : `Minimum ${playerCount} rounds`}
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setRoundCount((r) => Math.max(playerCount, r - 1))}
                      disabled={roundCount <= playerCount}
                      aria-label="Decrease rounds"
                      className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#28785D] bg-[#0B3325] text-[#F0D47E] disabled:opacity-40"
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <span className="min-w-[44px] text-center text-2xl font-bold text-[#F0D47E] tabular-nums">
                      {bn ? FruitCatalog.toBanglaDigits(roundCount) : roundCount}
                    </span>
                    <button
                      type="button"
                      onClick={() => setRoundCount((r) => Math.min(21, r + 1))}
                      disabled={roundCount >= 21}
                      aria-label="Increase rounds"
                      className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#28785D] bg-[#0B3325] text-[#F0D47E] disabled:opacity-40"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </SectionCard>

              {/* 3. Fruit Selection */}
              <SectionCard
                title={
                  bn
                    ? `ফল নির্বাচন (${FruitCatalog.toBanglaDigits(selectedFruits.length)}/${FruitCatalog.toBanglaDigits(playerCount)})`
                    : `Select Fruits (${selectedFruits.length}/${playerCount})`
                }
              >
                <p className="text-sm text-[#B7C9C0]">
                  {bn
                    ? 'প্রতিটি নির্বাচিত ফলের ৪টি কার্ড (১–৪) ও ১টি বিশেষ সবুজ ডাব কার্ড থাকবে।'
                    : 'Each selected fruit contributes 4 cards (১–৪), plus 1 special green ডাব card.'}
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  {FruitCatalog.selectableFruits.map((fruit) => {
                    const isSelected = selectedFruits.includes(fruit.id);
                    return (
                      <button
                        key={fruit.id}
                        type="button"
                        onClick={() => toggleFruit(fruit.id)}
                        className={`flex items-center gap-2.5 rounded-2xl border p-2.5 text-left transition-colors ${
                          isSelected
                            ? 'border-[#D4AF37] bg-[#175742]'
                            : 'border-[#28785D]/60 bg-[#0B3325] hover:border-[#D4AF37]/45'
                        }`}
                      >
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#FBF5DF] p-0.5">
                          <img
                            src={fruit.illustrationUrl}
                            alt={fruit.banglaName}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-contain"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p
                            className={`truncate text-sm font-semibold ${
                              isSelected ? 'text-[#F0D47E]' : 'text-[#FAF3E0]'
                            }`}
                          >
                            {fruit.banglaName}
                          </p>
                          {!bn && (
                            <p className="truncate text-[11px] text-[#B7C9C0]">
                              {fruit.englishAccessibilityName}
                            </p>
                          )}
                        </div>
                        {isSelected && (
                          <CheckCircle2 className="h-[18px] w-[18px] shrink-0 text-[#56C58B]" />
                        )}
                      </button>
                    );
                  })}

                  {/* Automatic ডাব card indicator */}
                  <div className="flex items-center gap-2.5 rounded-2xl border border-[#D4AF37]/60 bg-[#2A6249]/90 p-2.5">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg">
                      <img
                        src={FruitCatalog.COCONUT.illustrationUrl}
                        alt="ডাব"
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-contain"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-[#F0D47E]">ডাব</p>
                      <p className="truncate text-[11px] text-[#FAF3E0]/85">
                        {bn ? 'স্বয়ংক্রিয় ১টি' : 'Always +1'}
                      </p>
                    </div>
                  </div>
                </div>
              </SectionCard>

              {/* 4. Editable Score Schedule */}
              <SectionCard title={bn ? 'পয়েন্ট তালিকা (প্রতি অবস্থান)' : 'Scoring Schedule'}>
                <div className="space-y-2">
                  {scoreScheduleText.map((val, idx) => (
                    <div key={idx} className="flex items-center justify-between gap-3">
                      <span
                        className={`text-sm font-semibold ${
                          idx === 0 ? 'text-[#F0D47E]' : 'text-[#FAF3E0]'
                        }`}
                      >
                        {bn
                          ? `${FruitCatalog.toOrdinal(idx + 1, true)} স্থান`
                          : `${FruitCatalog.toOrdinal(idx + 1, false)} Place`}
                      </span>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={val}
                        onChange={(e) => {
                          const clean = e.target.value.replace(/\D/g, '').slice(0, 4);
                          setScoreScheduleText((prev) =>
                            prev.map((item, i) => (i === idx ? clean : item))
                          );
                        }}
                        aria-label={`${idx + 1} place score`}
                        className="w-28 rounded-xl border border-[#28785D] bg-[#0B3325] px-3 py-2 text-right text-base font-bold text-[#F0D47E] tabular-nums focus:border-[#D4AF37] focus:outline-none"
                      />
                    </div>
                  ))}
                </div>
              </SectionCard>

              <GoldPrimaryButton
                onClick={() =>
                  onCreateRoom({
                    maxPlayers: playerCount,
                    roundCount,
                    scoreSchedule: parsedScores,
                    selectedFruits,
                    botCount,
                    botDifficulty: botCount > 0 ? botDifficulty : null,
                  })
                }
                disabled={!fruitValid || humanCount < 1 || uiState.isBusy}
                className="w-full"
                leadingIcon={
                  uiState.isBusy ? (
                    <Loader2 className="h-[18px] w-[18px] animate-spin" />
                  ) : undefined
                }
              >
                {bn ? 'রুম তৈরি করুন' : 'Create Room'}
              </GoldPrimaryButton>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function SectionCard({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-3 rounded-[18px] border border-[#28785D]/80 bg-[#104332]/88 p-4">
      <h2 className="text-base font-semibold text-[#F0D47E]">{title}</h2>
      {children}
    </section>
  );
}
