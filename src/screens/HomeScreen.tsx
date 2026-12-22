import { useMemo } from 'react';
import {
  AlertTriangle,
  HelpCircle,
  LogIn,
  Play,
  PlusCircle,
  RefreshCw,
  Settings,
} from 'lucide-react';
import { FruitCatalog } from '../domain/fruitCatalog';
import { AppLanguage, type GameCard, type MainUiState } from '../domain/models';
import {
  FeltSecondaryButton,
  GoldPrimaryButton,
  PlayerAvatar,
} from '../components/CommonComponents';
import { FruitPlayingCard } from '../components/PlayingCard';

interface HomeScreenProps {
  uiState: MainUiState;
  onPlayOnline: () => void;
  onCreateRoom: () => void;
  onJoinRoom: () => void;
  onReconnect: () => void;
  onOpenProfile: () => void;
  onOpenHowToPlay: () => void;
  onOpenSettings: () => void;
  onOpenSetupGuide: () => void;
}

export function HomeScreen({
  uiState,
  onPlayOnline,
  onCreateRoom,
  onJoinRoom,
  onReconnect,
  onOpenProfile,
  onOpenHowToPlay,
  onOpenSettings,
  onOpenSetupGuide,
}: HomeScreenProps) {
  const bn = uiState.settings.language === AppLanguage.BANGLA;

  const showcaseCards = useMemo<GameCard[]>(
    () => [
      { id: 'hero_jamun', fruitId: FruitCatalog.JAMUN.id, number: 2 },
      { id: 'hero_mango', fruitId: FruitCatalog.MANGO.id, number: 1 },
      { id: 'hero_coconut', fruitId: FruitCatalog.COCONUT.id, number: 0 },
      { id: 'hero_lychee', fruitId: FruitCatalog.LYCHEE.id, number: 3 },
      { id: 'hero_jackfruit', fruitId: FruitCatalog.JACKFRUIT.id, number: 4 },
    ],
    []
  );

  return (
    <div className="relative z-10 flex min-h-screen w-full justify-center px-5 py-4 sm:py-6">
      <div className="flex w-full max-w-[560px] flex-col items-center">
        {/* Top Profile & Settings row */}
        <div className="flex w-full items-center justify-between gap-3">
          <button
            type="button"
            onClick={onOpenProfile}
            className="flex min-w-0 items-center gap-2.5 rounded-3xl border border-[#D4AF37]/45 bg-[#104332]/85 py-1.5 pl-1.5 pr-4 text-left transition-colors hover:border-[#F0D47E]/80 hover:bg-[#175742]/80 focus-visible:outline-2 focus-visible:outline-[#F0D47E]"
          >
            <PlayerAvatar avatarId={uiState.settings.avatarId} size={36} />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-[#FAF3E0]">
                {uiState.settings.displayName.trim() ||
                  (bn ? 'প্রোফাইল সাজান' : 'Set Profile')}
              </p>
              <p className="text-[11px] font-medium text-[#B7C9C0]">
                {uiState.authSession
                  ? bn
                    ? 'সংযুক্ত'
                    : 'Signed in'
                  : bn
                  ? 'নাম ও অবতার'
                  : 'Name & avatar'}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            aria-label={bn ? 'সেটিংস' : 'Settings'}
            className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-[#28785D] bg-[#104332]/85 text-[#F0D47E] transition-colors hover:border-[#D4AF37] hover:bg-[#175742] focus-visible:outline-2 focus-visible:outline-[#F0D47E]"
          >
            <Settings className="h-5 w-5" />
          </button>
        </div>

        {/* Hero brand typography */}
        <div className="mt-7 text-center">
          <h1 className="font-display text-4xl font-bold tracking-wide text-[#F0D47E] sm:text-[46px]">
            আম - জাম
          </h1>
          <div className="mt-2 flex items-center justify-center gap-2" aria-hidden="true">
            <span className="h-[1.5px] w-9 bg-[#D4AF37]/55" />
            <span className="h-1.5 w-1.5 rounded-full bg-[#F0D47E]" />
            <span className="h-[1.5px] w-9 bg-[#D4AF37]/55" />
          </div>
          <p className="mt-2.5 text-[15px] leading-relaxed text-[#B7C9C0]">
            {bn
              ? '২–৭ জনের ঐতিহ্যবাহী তাস খেলা · বন্ধু ও কম্পিউটারের সাথে'
              : 'Classic 2–7 player card game · Human & computer players'}
          </p>
        </div>

        {/* Signature Fanned Card Showcase featuring Bangla-only art */}
        <div className="relative mt-6 flex h-[182px] w-full items-center justify-center">
          {showcaseCards.map((card, idx) => {
            const rel = idx - 2;
            const angle = rel * 11;
            const xOff = rel * 52;
            const yOff = rel * rel * 7;
            const zIndex = rel === 0 ? 10 : 5 - Math.abs(rel);
            return (
              <div
                key={card.id}
                className="absolute transition-transform duration-200 hover:-translate-y-2"
                style={{
                  width: '102px',
                  zIndex,
                  transform: `translate(${xOff}px, ${yOff}px) rotate(${angle}deg)`,
                }}
              >
                <FruitPlayingCard card={card} className="w-full" />
              </div>
            );
          })}
        </div>

        {/* Active room reconnect banner */}
        {uiState.lastRoomId && (
          <div className="mt-6 flex w-full items-center gap-3 rounded-2xl border border-[#D4AF37]/60 bg-[#175742]/85 p-3.5">
            <RefreshCw className="h-5 w-5 shrink-0 text-[#F0D47E]" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-[#FAF3E0]">
                {bn ? 'আগের রুমটি চালু আছে' : 'Previous room available'}
              </p>
              <p className="text-xs text-[#B7C9C0]">
                {bn ? 'এক ট্যাপে আবার যোগ দিন' : 'Click to reconnect to your seat'}
              </p>
            </div>
            <GoldPrimaryButton onClick={onReconnect} className="min-h-[44px] px-4 py-2 text-xs">
              {bn ? 'ফিরুন' : 'Rejoin'}
            </GoldPrimaryButton>
          </div>
        )}

        {/* Primary Play Online action */}
        <GoldPrimaryButton
          onClick={onPlayOnline}
          className="mt-6 w-full"
          leadingIcon={<Play className="h-5 w-5 fill-current" />}
        >
          {bn ? 'অনলাইনে খেলুন' : 'Play Online'}
        </GoldPrimaryButton>

        {/* Create / Join room pair */}
        <div className="mt-3 grid w-full grid-cols-2 gap-3">
          <FeltSecondaryButton
            onClick={onCreateRoom}
            leadingIcon={<PlusCircle className="h-[18px] w-[18px] text-[#F0D47E]" />}
          >
            {bn ? 'রুম তৈরি' : 'Create Room'}
          </FeltSecondaryButton>
          <FeltSecondaryButton
            onClick={onJoinRoom}
            leadingIcon={<LogIn className="h-[18px] w-[18px] text-[#F0D47E]" />}
          >
            {bn ? 'যোগ দিন' : 'Join Room'}
          </FeltSecondaryButton>
        </div>

        {/* How to Play & Settings quick row */}
        <div className="mt-3 grid w-full grid-cols-2 gap-3">
          <FeltSecondaryButton
            onClick={onOpenHowToPlay}
            leadingIcon={<HelpCircle className="h-[18px] w-[18px] text-[#F0D47E]" />}
          >
            {bn ? 'খেলার নিয়ম' : 'How to Play'}
          </FeltSecondaryButton>
          <FeltSecondaryButton
            onClick={onOpenSettings}
            leadingIcon={<Settings className="h-[18px] w-[18px] text-[#F0D47E]" />}
          >
            {bn ? 'সেটিংস' : 'Settings'}
          </FeltSecondaryButton>
        </div>

        {uiState.schemaMissingWarning && (
          <button
            type="button"
            onClick={onOpenSetupGuide}
            className="mt-4 flex w-full items-center gap-2.5 rounded-2xl border border-[#D4AF37]/70 bg-[#104332]/90 p-3 text-left transition-colors hover:bg-[#175742]"
          >
            <AlertTriangle className="h-5 w-5 shrink-0 text-[#F0D47E]" aria-hidden="true" />
            <span className="text-sm text-[#FAF3E0]">
              {bn
                ? 'সুপাবেজে আম - জাম স্কিমা চালু করতে ট্যাপ করুন (supabase/sql/)'
                : 'Click to open Supabase SQL setup guide for আম - জাম'}
            </span>
          </button>
        )}

        <div className="h-5" />
      </div>
    </div>
  );
}
