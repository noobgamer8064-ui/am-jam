import React, { useMemo } from 'react';
import { FruitCatalog } from '../domain/fruitCatalog';
import { AppLanguage, type GameCard } from '../domain/models';
import { GameTopBar } from '../components/CommonComponents';
import { FruitPlayingCard } from '../components/PlayingCard';

interface HowToPlayScreenProps {
  language: AppLanguage;
  onBack: () => void;
}

export function HowToPlayScreen({ language, onBack }: HowToPlayScreenProps) {
  const bn = language === AppLanguage.BANGLA;

  const sampleMangoSet = useMemo<GameCard[]>(
    () => [1, 2, 3, 4].map((n) => ({ id: `guide_mango_${n}`, fruitId: FruitCatalog.MANGO.id, number: n })),
    []
  );
  const sampleCoconut = useMemo<GameCard>(
    () => ({ id: 'guide_coconut', fruitId: FruitCatalog.COCONUT.id, number: 0 }),
    []
  );

  const fmt = (v: number) => (bn ? FruitCatalog.toBanglaDigits(v) : String(v));

  return (
    <div className="relative z-10 flex min-h-screen w-full flex-col">
      <GameTopBar
        title={bn ? 'আম - জাম · খেলার নিয়ম' : 'আম - জাম · How to Play'}
        onBack={onBack}
      />

      <div className="flex flex-1 justify-center px-5 pb-8 pt-2">
        <div className="w-full max-w-[560px] space-y-3.5">
          <RuleCard
            title={bn ? '১. একই ফলের ৪টি তাস মিলান' : '1. Collect Four Matching Fruits'}
          >
            <p className="text-sm leading-relaxed text-[#FAF3E0]">
              {bn
                ? 'প্রতিটি ফলের ৪টি তাস থাকে (সংখ্যা ১, ২, ৩, ৪)। সবার আগে একই ফলের ৪টি তাস জমা করতে পারলে আপনি সেই রাউন্ডে ১ম স্থান পাবেন।'
                : 'Each fruit has 4 numbered cards (১, ২, ৩, ৪). First player to hold all 4 of one fruit claims 1st place and reveals their set!'}
            </p>
            <div className="mt-2 grid grid-cols-4 gap-2">
              {sampleMangoSet.map((card) => (
                <FruitPlayingCard
                  key={card.id}
                  card={card}
                  compact
                  isGlowingWin
                  className="w-full"
                />
              ))}
            </div>
          </RuleCard>

          <RuleCard
            title={bn ? '২. বণ্টন ও পাসিং নিয়ম' : '2. Dealing & Circular Passing'}
          >
            <ul className="space-y-1.5 text-sm leading-relaxed text-[#FAF3E0]">
              {bn ? (
                <>
                  <li>• প্রথম প্লেয়ার ৫টি তাস পান, বাকিরা ৪টি করে পান।</li>
                  <li>• ঘড়ির কাঁটার দিকে প্রতিটি সক্রিয় প্লেয়ার ঠিক ১টি তাস পরের সক্রিয় প্লেয়ারকে পাস করবেন।</li>
                  <li>• যিনি ৪টি মিলিয়ে জিতে যাবেন, তার ৪টি তাস ডেক থেকে বাদ যাবে এবং পরের পাসিংয়ে তাকে বাদ দিয়ে পরের প্লেয়ারকে দেওয়া হবে।</li>
                  <li>• শেষে যে ১ জন বাকি থাকবেন, তিনি ০ পয়েন্ট পাবেন।</li>
                </>
              ) : (
                <>
                  <li>• First player starts with 5 cards; everyone else receives 4.</li>
                  <li>• Pass exactly 1 card clockwise to the next active player.</li>
                  <li>• Winning 4-card sets leave play and eliminated seats are skipped.</li>
                  <li>• The last remaining player receives 0 points.</li>
                </>
              )}
            </ul>
          </RuleCard>

          {/* Special Coconut card strategy box */}
          <div className="flex items-center gap-3.5 rounded-[18px] border border-[#D4AF37]/70 bg-[#2A6249]/65 p-4">
            <FruitPlayingCard
              card={sampleCoconut}
              compact
              className="w-[74px] shrink-0"
            />
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-[#F0D47E]">
                {bn ? 'ডাব তাসের কৌশল' : 'Coconut (ডাব) Strategy'}
              </h2>
              <p className="text-sm leading-relaxed text-[#FAF3E0]">
                {bn
                  ? 'পুরো ডেকে মাত্র ১টি সবুজ ডাব তাস থাকে। এটি কোনো জরিমানা, ওয়াইল্ডকার্ড বা ফলের সেট নয়। সাধারণ তাসের মতোই পাস করা যায়—সঠিক সময়ে ডাব পাস করে প্রতিপক্ষের জিত থামান!'
                  : 'There is only 1 green ডাব card per deck. It is NOT a penalty, wildcard, or 4-card set. Pass it defensively to slow down the next player!'}
              </p>
            </div>
          </div>

          <RuleCard title={bn ? '৩. ডেক তালিকা (৪N + ১)' : '3. Deck Composition (4N + 1)'}>
            <div className="overflow-hidden rounded-xl border border-[#28785D] bg-[#0B3325] p-2.5">
              <table className="w-full text-center text-sm tabular-nums">
                <thead>
                  <tr className="font-bold text-[#F0D47E]">
                    <th className="py-1">{bn ? 'প্লেয়ার' : 'Players'}</th>
                    <th className="py-1">{bn ? 'ফলের কার্ড' : 'Fruits'}</th>
                    <th className="py-1">{bn ? 'ডাব' : 'ডাব'}</th>
                    <th className="py-1">{bn ? 'মোট' : 'Total'}</th>
                  </tr>
                </thead>
                <tbody className="text-[#FAF3E0]">
                  {[2, 3, 4, 5, 6, 7].map((n) => (
                    <tr key={n} className="border-t border-[#28785D]/35">
                      <td className="py-1">{fmt(n)}</td>
                      <td className="py-1">{fmt(4 * n)}</td>
                      <td className="py-1">{fmt(1)}</td>
                      <td className="py-1 text-[#B7C9C0]">{fmt(4 * n + 1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </RuleCard>

          <RuleCard title={bn ? '৪. টুর্নামেন্ট ও স্কোরিং' : '4. Tournament & Scoring'}>
            <ul className="space-y-1.5 text-sm leading-relaxed text-[#FAF3E0]">
              {bn ? (
                <>
                  <li>• সর্বনিম্ন রাউন্ড সংখ্যা প্লেয়ার সংখ্যার সমান হতে হবে (৪ জন → কমপক্ষে ৪ রাউন্ড)।</li>
                  <li>• ৪ জনের ডিফল্ট পয়েন্ট: ১ম = ১০০, ২য় = ৫০, ৩য় = ১০, ৪র্থ = ০।</li>
                  <li>• হোস্ট ২–৭ জনের জন্য প্রতিটি স্থানের পয়েন্ট নিজের মতো সাজাতে পারবেন।</li>
                  <li>• সব রাউন্ডের মোট পয়েন্ট সমান হলে যুগ্ম অবস্থান (Tie) দেখানো হবে।</li>
                </>
              ) : (
                <>
                  <li>• Minimum rounds equal player count (4 players → at least 4 rounds).</li>
                  <li>• Default 4-player points: 1st = 100, 2nd = 50, 3rd = 10, 4th = 0.</li>
                  <li>• Host can customize scores for any 2–7 player match.</li>
                  <li>• Tied total scores share the same rank honestly.</li>
                </>
              )}
            </ul>
          </RuleCard>

          <RuleCard
            title={bn ? '৫. মানুষ ও কম্পিউটার খেলোয়াড়' : '5. Human & Computer Players'}
          >
            <ul className="space-y-1.5 text-sm leading-relaxed text-[#FAF3E0]">
              {bn ? (
                <>
                  <li>• মোট আসন ২–৭টি, কমপক্ষে ১ জন মানব খেলোয়াড় থাকতে হবে।</li>
                  <li>• বাকি আসনে সহজ, মাঝারি বা কঠিন স্তরের কম্পিউটার যুক্ত করা যায়।</li>
                  <li>• কম্পিউটারও ঠিক মানুষের মতো একই নিয়মে খেলে—নিজের হাত ও প্রকাশ্য তথ্য ছাড়া অন্য কারো তাস কখনো দেখতে পারে না।</li>
                </>
              ) : (
                <>
                  <li>• Total seats: 2–7 with at least 1 real human player.</li>
                  <li>• Fill remaining seats with Easy, Medium, or Hard computer players.</li>
                  <li>• Bots follow the exact same rules and can only see their own private hand and public game info.</li>
                </>
              )}
            </ul>
          </RuleCard>
        </div>
      </div>
    </div>
  );
}

function RuleCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2 rounded-[18px] border border-[#28785D] bg-[#104332]/88 p-4">
      <h2 className="text-base font-semibold text-[#F0D47E]">{title}</h2>
      {children}
    </section>
  );
}
