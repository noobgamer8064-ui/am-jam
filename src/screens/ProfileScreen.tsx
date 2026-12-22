import { useEffect, useState } from 'react';
import { Check, LogOut, User } from 'lucide-react';
import { FruitCatalog } from '../domain/fruitCatalog';
import { AppLanguage, type MainUiState } from '../domain/models';
import {
  FeltSecondaryButton,
  GameTopBar,
  GoldPrimaryButton,
  PlayerAvatar,
} from '../components/CommonComponents';

interface ProfileScreenProps {
  uiState: MainUiState;
  onBack: () => void;
  onSaveProfile: (name: string, avatarId: string) => void;
  onEmailAuth: (email: string, password: string, isSignUp: boolean) => void;
  onSignOut: () => void;
}

export function ProfileScreen({
  uiState,
  onBack,
  onSaveProfile,
  onEmailAuth,
  onSignOut,
}: ProfileScreenProps) {
  const bn = uiState.settings.language === AppLanguage.BANGLA;
  const [name, setName] = useState(uiState.settings.displayName);
  const [selectedAvatar, setSelectedAvatar] = useState(uiState.settings.avatarId);

  const [showEmailForm, setShowEmailForm] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSignUp, setIsSignUp] = useState(false);

  useEffect(() => {
    setName(uiState.settings.displayName);
  }, [uiState.settings.displayName]);

  useEffect(() => {
    setSelectedAvatar(uiState.settings.avatarId);
  }, [uiState.settings.avatarId]);

  const session = uiState.authSession;

  return (
    <div className="relative z-10 flex min-h-screen w-full flex-col">
      <GameTopBar title={bn ? 'প্রোফাইল' : 'Profile'} onBack={onBack} />

      <div className="flex flex-1 justify-center px-5 pb-8 pt-2">
        <div className="flex w-full max-w-[540px] flex-col items-center gap-5">
          <PlayerAvatar avatarId={selectedAvatar} size={92} highlighted />

          <div className="w-full space-y-1.5">
            <label htmlFor="profile-name" className="block text-sm font-semibold text-[#F0D47E]">
              {bn ? 'আপনার নাম' : 'Display Name'}
            </label>
            <div className="relative">
              <User
                className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-[#F0D47E]"
                aria-hidden="true"
              />
              <input
                id="profile-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value.slice(0, 24))}
                placeholder={bn ? 'যেমন: রাকিব, তানিয়া' : 'e.g., Rakib, Tania'}
                className="w-full rounded-2xl border border-[#28785D] bg-[#104332]/70 py-3 pl-11 pr-4 text-base text-[#FAF3E0] placeholder:text-[#B7C9C0]/55 focus:border-[#D4AF37] focus:outline-none"
              />
            </div>
          </div>

          <div className="w-full space-y-2.5">
            <h2 className="text-base font-semibold text-[#F0D47E]">
              {bn ? 'অবতার নির্বাচন করুন' : 'Choose an Avatar'}
            </h2>
            <div className="grid grid-cols-4 gap-2.5">
              {FruitCatalog.avatarOptions.map((avatar) => {
                const isSelected = avatar.id === selectedAvatar;
                return (
                  <button
                    key={avatar.id}
                    type="button"
                    onClick={() => setSelectedAvatar(avatar.id)}
                    className={`flex flex-col items-center gap-1 rounded-2xl border px-1 py-2.5 transition-colors ${
                      isSelected
                        ? 'border-2 border-[#D4AF37] bg-[#175742]'
                        : 'border-[#28785D]/60 bg-[#104332]/70 hover:border-[#D4AF37]/50'
                    }`}
                  >
                    <PlayerAvatar
                      avatarId={avatar.id}
                      size={46}
                      highlighted={isSelected}
                    />
                    <span
                      className={`max-w-full truncate text-[11px] font-medium ${
                        isSelected ? 'text-[#F0D47E]' : 'text-[#FAF3E0]'
                      }`}
                    >
                      {bn ? avatar.banglaLabel : avatar.englishLabel}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <GoldPrimaryButton
            onClick={() => onSaveProfile(name, selectedAvatar)}
            disabled={uiState.isBusy}
            className="w-full"
            leadingIcon={<Check className="h-[18px] w-[18px]" />}
          >
            {bn ? 'প্রোফাইল সংরক্ষণ করুন' : 'Save Profile'}
          </GoldPrimaryButton>

          {/* Optional Supabase account status / Email Auth card */}
          <div className="w-full space-y-3 rounded-[18px] border border-[#28785D] bg-[#104332]/85 p-4">
            <h2 className="text-base font-semibold text-[#FAF3E0]">
              {bn ? 'অ্যাকাউন্টের অবস্থা' : 'Account Status'}
            </h2>

            {session ? (
              <>
                <p className="text-sm text-[#56C58B]">
                  {session.email
                    ? bn
                      ? `ইমেইল: ${session.email}`
                      : `Email: ${session.email}`
                    : bn
                    ? 'অতিথি সেশন সক্রিয় (Anonymous Auth)'
                    : 'Guest session active (Anonymous Auth)'}
                </p>
                <FeltSecondaryButton
                  onClick={onSignOut}
                  className="w-full"
                  leadingIcon={<LogOut className="h-[18px] w-[18px] text-[#F0D47E]" />}
                >
                  {bn ? 'সাইন আউট' : 'Sign Out'}
                </FeltSecondaryButton>
              </>
            ) : (
              <p className="text-sm leading-relaxed text-[#B7C9C0]">
                {bn
                  ? 'রুম তৈরি বা যোগ দিলে স্বয়ংক্রিয়ভাবে নিরাপদ সেশন চালু হবে, অথবা চাইলে ইমেইল দিয়ে সাইন ইন করুন।'
                  : 'A secure session starts automatically when creating/joining a room, or sign in with email below.'}
              </p>
            )}

            <FeltSecondaryButton
              onClick={() => setShowEmailForm((v) => !v)}
              className="w-full"
            >
              {showEmailForm
                ? bn
                  ? 'ইমেইল ফর্ম লুকান'
                  : 'Hide Email Sign-In'
                : bn
                ? 'ইমেইল দিয়ে সাইন ইন / রেজিস্টার'
                : 'Email Sign In / Register'}
            </FeltSecondaryButton>

            {showEmailForm && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  onEmailAuth(email, password, isSignUp);
                }}
                className="space-y-3 pt-1"
              >
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={bn ? 'ইমেইল' : 'Email'}
                  className="w-full rounded-xl border border-[#28785D] bg-[#0B3325] px-3.5 py-2.5 text-sm text-[#FAF3E0] placeholder:text-[#B7C9C0]/55 focus:border-[#D4AF37] focus:outline-none"
                />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={
                    bn ? 'পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)' : 'Password (min 6 chars)'
                  }
                  className="w-full rounded-xl border border-[#28785D] bg-[#0B3325] px-3.5 py-2.5 text-sm text-[#FAF3E0] placeholder:text-[#B7C9C0]/55 focus:border-[#D4AF37] focus:outline-none"
                />
                <div className="flex gap-2">
                  <GoldPrimaryButton
                    type="submit"
                    disabled={uiState.isBusy}
                    className="flex-1"
                  >
                    {isSignUp
                      ? bn
                        ? 'অ্যাকাউন্ট তৈরি'
                        : 'Sign Up'
                      : bn
                      ? 'সাইন ইন'
                      : 'Sign In'}
                  </GoldPrimaryButton>
                  <FeltSecondaryButton onClick={() => setIsSignUp((v) => !v)}>
                    {isSignUp ? (bn ? 'লগইন' : 'Login') : bn ? 'নতুন?' : 'New?'}
                  </FeltSecondaryButton>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
