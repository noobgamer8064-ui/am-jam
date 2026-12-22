import React, { useState } from 'react';
import { ArrowLeft, Bot, Check, Copy, Share2, X } from 'lucide-react';
import { SupabaseConfig } from '../config/supabaseConfig';
import { FruitCatalog } from '../domain/fruitCatalog';
import { AppLanguage } from '../domain/models';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  leadingIcon?: React.ReactNode;
  children: React.ReactNode;
}

export function GoldPrimaryButton({
  leadingIcon,
  children,
  className = '',
  disabled,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled}
      className={`inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl bg-[#D4AF37] px-5 py-3 text-sm font-bold text-[#1E1A12] shadow-md transition-all duration-150 whitespace-nowrap hover:bg-[#E2BF49] active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F0D47E] disabled:bg-[#A98828]/30 disabled:text-[#B7C9C0]/55 disabled:shadow-none ${className}`}
      {...rest}
    >
      {leadingIcon && <span className="inline-flex shrink-0 items-center">{leadingIcon}</span>}
      <span className="truncate">{children}</span>
    </button>
  );
}

export function FeltSecondaryButton({
  leadingIcon,
  children,
  className = '',
  disabled,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled}
      className={`inline-flex min-h-[50px] items-center justify-center gap-2 rounded-2xl border border-[#D4AF37]/60 bg-[#104332]/75 px-4 py-3 text-sm font-semibold text-[#FAF3E0] transition-all duration-150 whitespace-nowrap hover:border-[#F0D47E] hover:bg-[#175742]/80 active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F0D47E] disabled:border-[#28785D]/40 disabled:text-[#B7C9C0]/50 ${className}`}
      {...rest}
    >
      {leadingIcon && <span className="inline-flex shrink-0 items-center">{leadingIcon}</span>}
      <span className="truncate">{children}</span>
    </button>
  );
}

interface GameTopBarProps {
  title: string;
  onBack?: () => void;
  trailing?: React.ReactNode;
}

export function GameTopBar({ title, onBack, trailing }: GameTopBarProps) {
  return (
    <header className="relative z-10 flex w-full items-center gap-2 px-3 py-2.5 sm:px-5">
      {onBack ? (
        <button
          type="button"
          onClick={onBack}
          aria-label="ফিরে যান"
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#F0D47E] transition-colors hover:bg-[#175742]/60 focus-visible:outline-2 focus-visible:outline-[#F0D47E]"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
      ) : (
        <div className="w-2 shrink-0" />
      )}
      <h1 className="font-display flex-1 truncate px-1 text-[24px] leading-tight text-[#FAF3E0]">
        {title}
      </h1>
      {trailing && <div className="shrink-0">{trailing}</div>}
    </header>
  );
}

interface PlayerAvatarProps {
  avatarId: string;
  size?: number;
  highlighted?: boolean;
  isBot?: boolean;
  className?: string;
}

export function PlayerAvatar({
  avatarId,
  size = 44,
  highlighted = false,
  isBot = false,
  className = '',
}: PlayerAvatarProps) {
  const [failed, setFailed] = useState(false);
  const option = FruitCatalog.avatarById(avatarId);
  const bg = isBot ? '#175742' : avatarId === FruitCatalog.COCONUT.id ? '#2A6249' : '#FBF5DF';
  const borderColor = highlighted
    ? '#F0D47E'
    : isBot
    ? 'rgba(86, 197, 139, 0.78)'
    : 'rgba(212, 175, 55, 0.65)';

  return (
    <div
      style={{
        width: size,
        height: size,
        backgroundColor: bg,
        border: `${highlighted ? 2.5 : 1.5}px solid ${borderColor}`,
      }}
      className={`flex shrink-0 items-center justify-center overflow-hidden rounded-full p-1 ${className}`}
    >
      {isBot ? (
        <Bot
          style={{ width: size * 0.56, height: size * 0.56 }}
          className="text-[#F0D47E]"
          aria-label="কম্পিউটার খেলোয়াড়"
        />
      ) : !failed ? (
        <img
          src={option.imageUrl}
          alt={option.banglaLabel}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="h-full w-full rounded-full object-contain"
        />
      ) : (
        <span className="font-display text-sm font-bold text-[#1E1A12]">
          {option.banglaLabel.charAt(0)}
        </span>
      )}
    </div>
  );
}

export function BotBadge({ label, className = '' }: { label: string; className?: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-lg border border-[#D4AF37]/55 bg-[#2A6249]/90 px-1.5 py-0.5 text-[10px] font-semibold text-[#FAF3E0] whitespace-nowrap ${className}`}
    >
      <Bot className="h-2.5 w-2.5 text-[#F0D47E]" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

interface RoomCodePillProps {
  code: string;
  label: string;
  onCopy: () => void;
  onShare: () => void;
}

export function RoomCodePill({ code, label, onCopy, onShare }: RoomCodePillProps) {
  return (
    <div className="flex items-center gap-2 rounded-[18px] border border-[#D4AF37]/65 bg-[#104332]/90 py-2 pl-4 pr-2">
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-medium text-[#B7C9C0]">{label}</p>
        <p className="font-mono text-2xl font-bold tracking-[0.22em] text-[#F0D47E] tabular-nums">
          {code}
        </p>
      </div>
      <button
        type="button"
        onClick={onCopy}
        aria-label="রুম কোড কপি করুন"
        className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#F0D47E] transition-colors hover:bg-[#175742]"
      >
        <Copy className="h-5 w-5" />
      </button>
      <button
        type="button"
        onClick={onShare}
        aria-label="রুম কোড শেয়ার করুন"
        className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#F0D47E] transition-colors hover:bg-[#175742]"
      >
        <Share2 className="h-5 w-5" />
      </button>
    </div>
  );
}

interface SupabaseSetupSheetProps {
  language: AppLanguage;
  onDismiss: () => void;
  onCopied?: (msg: string) => void;
}

export function SupabaseSetupSheet({ language, onDismiss, onCopied }: SupabaseSetupSheetProps) {
  const bn = language === AppLanguage.BANGLA;
  const [copied, setCopied] = useState(false);

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(SupabaseConfig.PROJECT_URL);
      setCopied(true);
      onCopied?.(bn ? 'Project URL কপি হয়েছে!' : 'Project URL copied!');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const steps = [
    {
      num: bn ? '১' : '1',
      title: bn ? 'Anonymous Sign-In চালু করুন' : 'Enable Anonymous Sign-In',
      body: bn
        ? 'ব্রাউজারে Supabase Dashboard খুলে Authentication → Sign In / Providers → Anonymous Sign-Ins চালু করে Save করুন।'
        : 'Open Supabase Dashboard → Authentication → Sign In / Providers → enable Anonymous Sign-Ins and Save.',
    },
    {
      num: bn ? '২' : '2',
      title: bn ? 'SQL স্কিমা প্রয়োগ করুন (০১–০৬)' : 'Run Fresh SQL Schema (01–06)',
      body: bn
        ? 'SQL Editor → New Query খুলে supabase/schema.sql একবারে, অথবা supabase/sql/ ফোল্ডারের 01 থেকে 06 ফাইল ক্রমানুসারে Run করুন।'
        : 'Open SQL Editor → New Query and run supabase/schema.sql once, or run supabase/sql/01 through 06 strictly in order.',
    },
    {
      num: bn ? '৩' : '3',
      title: bn ? 'কানেকশন টেস্ট করুন' : 'Verify Connection',
      body: bn
        ? 'সেটিংসে ফিরে গিয়ে “কানেকশন টেস্ট” চাপুন। স্কিমা প্রস্তুত দেখালে বন্ধু ও কম্পিউটারের সাথে ২–৭ জনের রুম তৈরি করে খেলা যাবে।'
        : 'Return to Settings and click Run Connection Test. Once schema is ready, create 2–7 player rooms with humans and bots.',
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#072219]/75 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="setup-guide-title"
      onClick={onDismiss}
    >
      <div
        className="max-h-[90vh] w-full max-w-[560px] overflow-y-auto rounded-t-3xl border border-[#28785D] bg-[#0B3325] p-5 text-[#FAF3E0] shadow-2xl sm:rounded-3xl sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-start justify-between gap-3">
          <h2 id="setup-guide-title" className="font-display text-2xl text-[#F0D47E]">
            {bn ? 'আম - জাম · সুপাবেজ সেটআপ নির্দেশিকা' : 'আম - জাম · Supabase Setup Guide'}
          </h2>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="বন্ধ করুন"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#B7C9C0] hover:bg-[#175742]/60 hover:text-[#FAF3E0]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mb-4 text-sm leading-relaxed text-[#B7C9C0]">
          {bn
            ? 'এই অ্যাপে পাবলিক Project URL ও Publishable Key আগে থেকেই যুক্ত আছে। কোনো Secret Key বা Edge Function লাগবে না—কম্পিউটারের চালও নিরাপদে PostgreSQL-এ চলে।'
            : 'The public Project URL and Publishable Key are already embedded. No Secret Key or Edge Function is needed—bot turns run safely inside PostgreSQL.'}
        </p>

        <div className="space-y-3">
          {steps.map((step) => (
            <div
              key={step.num}
              className="flex items-start gap-3 rounded-2xl border border-[#28785D]/70 bg-[#104332] p-3.5"
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#D4AF37] text-sm font-bold text-[#1E1A12]">
                {step.num}
              </span>
              <div className="space-y-1">
                <h3 className="text-base font-semibold text-[#FAF3E0]">{step.title}</h3>
                <p className="text-sm leading-relaxed text-[#B7C9C0]">{step.body}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-4 flex items-center gap-2 rounded-xl border border-[#28785D] bg-[#175742]/55 p-3">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-medium text-[#B7C9C0]">Project URL</p>
            <p className="truncate font-mono text-xs text-[#F0D47E]">
              {SupabaseConfig.PROJECT_URL}
            </p>
          </div>
          <button
            type="button"
            onClick={handleCopyUrl}
            aria-label="Copy Project URL"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[#F0D47E] hover:bg-[#104332]"
          >
            {copied ? <Check className="h-4 w-4 text-[#56C58B]" /> : <Copy className="h-4 w-4" />}
          </button>
        </div>

        <GoldPrimaryButton onClick={onDismiss} className="mt-5 w-full">
          {bn ? 'বুঝেছি' : 'Got It'}
        </GoldPrimaryButton>
      </div>
    </div>
  );
}

export function SnackbarToast({
  message,
  onDismiss,
}: {
  message: string | null;
  onDismiss: () => void;
}) {
  if (!message) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-5 left-1/2 z-50 flex w-[calc(100%-32px)] max-w-[460px] -translate-x-1/2 items-center justify-between gap-3 rounded-2xl border border-[#D4AF37]/50 bg-[#072219]/95 px-4 py-3 text-sm text-[#FAF3E0] shadow-xl"
    >
      <span className="leading-snug">{message}</span>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss"
        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#D4AF37] hover:bg-[#104332]"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
