import React from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Cloud,
  FileText,
  Globe,
  Info,
  Loader2,
  Network,
  Sparkles,
  Vibrate,
  Volume2,
} from 'lucide-react';
import { SupabaseConfig } from '../config/supabaseConfig';
import { AppLanguage, type MainUiState } from '../domain/models';
import {
  FeltSecondaryButton,
  GameTopBar,
  GoldPrimaryButton,
} from '../components/CommonComponents';

interface SettingsScreenProps {
  uiState: MainUiState;
  onBack: () => void;
  onSoundChange: (enabled: boolean) => void;
  onHapticsChange: (enabled: boolean) => void;
  onReduceMotionChange: (enabled: boolean) => void;
  onLanguageChange: (language: AppLanguage) => void;
  onTestConnection: () => void;
  onOpenSetupGuide: () => void;
}

export function SettingsScreen({
  uiState,
  onBack,
  onSoundChange,
  onHapticsChange,
  onReduceMotionChange,
  onLanguageChange,
  onTestConnection,
  onOpenSetupGuide,
}: SettingsScreenProps) {
  const bn = uiState.settings.language === AppLanguage.BANGLA;
  const result = uiState.connectionTest;

  return (
    <div className="relative z-10 flex min-h-screen w-full flex-col">
      <GameTopBar title={bn ? 'সেটিংস' : 'Settings'} onBack={onBack} />

      <div className="flex flex-1 justify-center px-5 pb-8 pt-2">
        <div className="w-full max-w-[560px] space-y-3.5">
          {/* Gameplay toggles */}
          <section className="space-y-3 rounded-[18px] border border-[#28785D] bg-[#104332]/88 p-4">
            <h2 className="text-base font-semibold text-[#F0D47E]">
              {bn ? 'খেলার অভিজ্ঞতা' : 'Gameplay Experience'}
            </h2>
            <ToggleRow
              icon={<Volume2 className="h-5 w-5 text-[#F0D47E]" />}
              title={bn ? 'শব্দ (Sound)' : 'Sound Effects'}
              checked={uiState.settings.soundEnabled}
              onChange={onSoundChange}
            />
            <ToggleRow
              icon={<Vibrate className="h-5 w-5 text-[#F0D47E]" />}
              title={bn ? 'হ্যাপটিক স্পর্শ' : 'Haptics'}
              checked={uiState.settings.hapticsEnabled}
              onChange={onHapticsChange}
            />
            <ToggleRow
              icon={<Sparkles className="h-5 w-5 text-[#F0D47E]" />}
              title={bn ? 'কম অ্যানিমেশন (Reduce Motion)' : 'Reduce Motion'}
              checked={uiState.settings.reduceMotion}
              onChange={onReduceMotionChange}
            />
          </section>

          {/* Language selector */}
          <section className="space-y-2.5 rounded-[18px] border border-[#28785D] bg-[#104332]/88 p-4">
            <div className="flex items-center gap-2">
              <Globe className="h-5 w-5 text-[#F0D47E]" aria-hidden="true" />
              <h2 className="text-base font-semibold text-[#F0D47E]">
                {bn ? 'অ্যাপের ভাষা' : 'Interface Language'}
              </h2>
            </div>
            <p className="text-sm text-[#B7C9C0]">
              {bn
                ? 'দ্রষ্টব্য: তাসের গায়ে ফলের নাম ও সংখ্যা সবসময় বাংলাতেই থাকবে।'
                : 'Note: Card faces always display fruit names and numerals in Bangla script.'}
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => onLanguageChange(AppLanguage.BANGLA)}
                className={`h-12 rounded-xl border text-sm font-semibold transition-colors ${
                  bn
                    ? 'border-[#F0D47E] bg-[#D4AF37] text-[#1E1A12]'
                    : 'border-[#28785D] bg-[#0B3325] text-[#FAF3E0] hover:border-[#D4AF37]/60'
                }`}
              >
                বাংলা
              </button>
              <button
                type="button"
                onClick={() => onLanguageChange(AppLanguage.ENGLISH)}
                className={`h-12 rounded-xl border text-sm font-semibold transition-colors ${
                  !bn
                    ? 'border-[#F0D47E] bg-[#D4AF37] text-[#1E1A12]'
                    : 'border-[#28785D] bg-[#0B3325] text-[#FAF3E0] hover:border-[#D4AF37]/60'
                }`}
              >
                English
              </button>
            </div>
          </section>

          {/* Live Supabase Connection Test */}
          <section className="space-y-3 rounded-[18px] border border-[#D4AF37]/50 bg-[#104332]/88 p-4">
            <div className="flex items-center gap-2">
              <Network className="h-5 w-5 text-[#F0D47E]" aria-hidden="true" />
              <h2 className="text-base font-semibold text-[#F0D47E]">
                {bn ? 'সুপাবেজ কানেকশন টেস্ট' : 'Supabase Connection Test'}
              </h2>
            </div>

            {result && (
              <div
                className="space-y-2 rounded-xl border bg-[#0B3325] p-3"
                style={{
                  borderColor:
                    result.serverReachable && result.schemaReady
                      ? 'rgba(86, 197, 139, 0.6)'
                      : result.serverReachable
                      ? 'rgba(230, 180, 76, 0.6)'
                      : 'rgba(200, 69, 59, 0.6)',
                }}
              >
                <div className="flex items-start gap-2">
                  {result.schemaReady ? (
                    <Cloud className="mt-0.5 h-[18px] w-[18px] shrink-0 text-[#56C58B]" />
                  ) : (
                    <AlertCircle
                      className={`mt-0.5 h-[18px] w-[18px] shrink-0 ${
                        result.serverReachable ? 'text-[#E6B44C]' : 'text-[#C8453B]'
                      }`}
                    />
                  )}
                  <p className="text-sm text-[#FAF3E0]">
                    {bn ? result.messageBn : result.messageEn}
                  </p>
                </div>
                <div className="flex flex-wrap gap-3 text-xs font-medium">
                  <StatusItem label={bn ? 'সার্ভার' : 'Server'} ok={result.serverReachable} />
                  <StatusItem label={bn ? 'স্কিমা' : 'Schema'} ok={result.schemaReady} />
                  <StatusItem label={bn ? 'অথ' : 'Auth'} ok={result.authAvailable} />
                </div>
              </div>
            )}

            <GoldPrimaryButton
              onClick={onTestConnection}
              disabled={uiState.isTestingConnection}
              className="w-full"
              leadingIcon={
                uiState.isTestingConnection ? (
                  <Loader2 className="h-[18px] w-[18px] animate-spin" />
                ) : undefined
              }
            >
              {uiState.isTestingConnection
                ? bn
                  ? 'পরীক্ষা হচ্ছে...'
                  : 'Testing...'
                : bn
                ? 'কানেকশন টেস্ট করুন'
                : 'Run Connection Test'}
            </GoldPrimaryButton>

            <FeltSecondaryButton
              onClick={onOpenSetupGuide}
              className="w-full"
              leadingIcon={<FileText className="h-[18px] w-[18px] text-[#F0D47E]" />}
            >
              {bn ? 'সুপাবেজ সেটআপ নির্দেশিকা দেখুন' : 'Open Supabase Setup Guide'}
            </FeltSecondaryButton>
          </section>

          {/* Version info */}
          <div className="flex items-center gap-2.5 rounded-2xl border border-[#28785D]/50 bg-[#104332]/65 p-3.5">
            <Info className="h-[18px] w-[18px] shrink-0 text-[#B7C9C0]" aria-hidden="true" />
            <div>
              <p className="text-base font-semibold text-[#F0D47E]">আম - জাম</p>
              <p className="text-sm text-[#B7C9C0]">
                {bn
                  ? `অ্যাপ সংস্করণ ${SupabaseConfig.APP_VERSION}`
                  : `App Version ${SupabaseConfig.APP_VERSION}`}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function ToggleRow({
  icon,
  title,
  checked,
  onChange,
}: {
  icon: React.ReactNode;
  title: string;
  checked: boolean;
  onChange: (val: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3 py-0.5">
      <div className="flex items-center gap-2.5">
        <span aria-hidden="true">{icon}</span>
        <span className="text-[15px] text-[#FAF3E0]">{title}</span>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative h-7 w-12 shrink-0 rounded-full border transition-colors ${
          checked
            ? 'border-[#F0D47E] bg-[#D4AF37]'
            : 'border-[#28785D] bg-[#0B3325]'
        }`}
      >
        <span
          className={`absolute top-0.5 h-5 w-5 rounded-full transition-transform ${
            checked
              ? 'translate-x-5.5 bg-[#1E1A12]'
              : 'translate-x-0.5 bg-[#B7C9C0]'
          }`}
        />
      </button>
    </div>
  );
}

function StatusItem({ label, ok }: { label: string; ok: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1 ${
        ok ? 'text-[#56C58B]' : 'text-[#E6B44C]'
      }`}
    >
      {ok ? (
        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
      ) : (
        <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
      )}
      <span>{label}</span>
    </span>
  );
}
