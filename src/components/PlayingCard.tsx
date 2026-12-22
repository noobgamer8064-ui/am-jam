import React, { useState } from 'react';
import { FruitCatalog } from '../domain/fruitCatalog';
import type { GameCard } from '../domain/models';

interface FruitPlayingCardProps {
  card: GameCard;
  isSelected?: boolean;
  isRejected?: boolean;
  isGlowingWin?: boolean;
  compact?: boolean;
  onClick?: () => void;
  className?: string;
  style?: React.CSSProperties;
}

/**
 * Mandatory Card Face Design:
 * (1) Bespoke botanical fruit illustration
 * (2) Fruit name written in BANGLA SCRIPT ONLY (no English/transliteration on face)
 * (3) Clear Bangla numeral (১–৪) for matching fruit sets; distinct jade-green design for ডাব Coconut.
 */
export function FruitPlayingCard({
  card,
  isSelected = false,
  isRejected = false,
  isGlowingWin = false,
  compact = false,
  onClick,
  className = '',
  style,
}: FruitPlayingCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const fruit = FruitCatalog.getById(card.fruitId);
  const isCoconut = FruitCatalog.isCoconut(card);
  const displayNumber = FruitCatalog.displayCardNumber(card);

  const accessibilityLabel = isCoconut
    ? 'ডাব special card'
    : `${fruit.banglaName} ${displayNumber} (${fruit.englishAccessibilityName} ${card.number})`;

  const borderColor = isGlowingWin
    ? '#F0D47E'
    : isSelected
    ? '#D4AF37'
    : isCoconut
    ? 'rgba(212, 175, 55, 0.72)'
    : '#D8C69C';

  const borderWidth = isSelected || isGlowingWin ? (compact ? 2 : 2.5) : 1.2;
  const shadow = isSelected || isGlowingWin
    ? '0 10px 22px rgba(212, 175, 55, 0.38), 0 4px 10px rgba(0, 0, 0, 0.45)'
    : compact
    ? '0 3px 8px rgba(0, 0, 0, 0.38)'
    : '0 6px 14px rgba(0, 0, 0, 0.42)';

  const Tag = onClick ? 'button' : 'div';

  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      aria-label={accessibilityLabel}
      aria-pressed={onClick ? isSelected : undefined}
      style={{
        aspectRatio: '0.70 / 1',
        backgroundColor: isCoconut ? '#2A6249' : '#FBF5DF',
        border: `${borderWidth}px solid ${borderColor}`,
        borderRadius: compact ? '10px' : '14px',
        boxShadow: shadow,
        ...style,
      }}
      className={`relative overflow-hidden select-none text-left transition-transform duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F0D47E] ${
        isRejected ? 'animate-card-shake' : ''
      } ${onClick ? 'cursor-pointer' : ''} ${className}`}
    >
      {/* Subtle heirloom inner hairline frame */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute"
        style={{
          inset: compact ? '3px' : '5px',
          borderRadius: compact ? '7px' : '10px',
          border: `${compact ? 0.7 : 1}px solid ${
            isCoconut ? 'rgba(212, 175, 55, 0.35)' : `${fruit.accentColor}40`
          }`,
        }}
      />

      {/* Centered botanical gouache illustration */}
      <div
        className="absolute inset-0 flex items-center justify-center"
        style={{
          paddingTop: compact ? '14px' : '22px',
          paddingBottom: compact ? '18px' : '30px',
          paddingLeft: compact ? '4px' : '6px',
          paddingRight: compact ? '4px' : '6px',
        }}
      >
        {!imgFailed ? (
          <img
            src={fruit.illustrationUrl}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-contain pointer-events-none"
            draggable={false}
          />
        ) : (
          <div
            className="flex h-full w-full items-center justify-center rounded-lg font-display text-2xl font-bold"
            style={{
              backgroundColor: isCoconut ? 'rgba(26, 66, 48, 0.6)' : 'rgba(240, 229, 195, 0.75)',
              color: isCoconut ? '#F0D47E' : fruit.accentColor,
            }}
          >
            {fruit.banglaName.charAt(0)}
          </div>
        )}
      </div>

      {/* Top-left numeral (Bangla ১–৪) or subtle botanical ornament for Coconut */}
      {isCoconut ? (
        <span
          aria-hidden="true"
          className="absolute leading-none"
          style={{
            color: 'rgba(240, 212, 126, 0.88)',
            fontSize: compact ? '10px' : '13px',
            left: compact ? '5px' : '8px',
            top: compact ? '4px' : '6px',
          }}
        >
          ✦
        </span>
      ) : (
        <span
          aria-hidden="true"
          className="font-display absolute leading-none"
          style={{
            color: fruit.accentColor,
            fontSize: compact ? '13px' : '20px',
            left: compact ? '6px' : '9px',
            top: compact ? '3px' : '6px',
          }}
        >
          {displayNumber}
        </span>
      )}

      {/* Subtle top-right color identity pip */}
      {!compact && (
        <span
          aria-hidden="true"
          className="absolute rounded-full"
          style={{
            width: '7px',
            height: '7px',
            top: '10px',
            right: '9px',
            backgroundColor: isCoconut ? '#F0D47E' : `${fruit.accentColor}CC`,
          }}
        />
      )}

      {/* Bottom-right rotated Bangla numeral for matching fruit cards */}
      {!isCoconut && !compact && (
        <span
          aria-hidden="true"
          className="font-display absolute leading-none rotate-180"
          style={{
            color: `${fruit.accentColor}D9`,
            fontSize: '15px',
            right: '9px',
            bottom: '5px',
          }}
        >
          {displayNumber}
        </span>
      )}

      {/* Bangla-ONLY fruit name banner centered at bottom of card face */}
      <div
        className="absolute inset-x-0 bottom-0 flex items-center justify-center"
        style={{
          paddingBottom: compact ? '4px' : '8px',
          paddingLeft: compact ? '3px' : '14px',
          paddingRight: compact ? '3px' : '14px',
        }}
      >
        <span
          className="font-display whitespace-nowrap text-center leading-tight"
          style={{
            color: isCoconut ? '#FAF3E0' : '#1E1A12',
            fontSize: compact ? '10px' : '15px',
          }}
        >
          {fruit.banglaName}
        </span>
      </div>

      {/* Selected or winning golden shimmer rim overlay */}
      {(isSelected || isGlowingWin) && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background: `linear-gradient(to bottom, rgba(240, 212, 126, ${
              isGlowingWin ? 0.16 : 0.08
            }), transparent, rgba(212, 175, 55, 0.08))`,
          }}
        />
      )}
    </Tag>
  );
}

interface CardBackViewProps {
  compact?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

/**
 * Ornate heirloom card back shown for opponent hands and face-down card transit.
 */
export function CardBackView({ compact = false, className = '', style }: CardBackViewProps) {
  return (
    <div
      aria-label="লুকানো তাস"
      style={{
        aspectRatio: '0.70 / 1',
        borderRadius: compact ? '6px' : '12px',
        padding: compact ? '2px' : '3.5px',
        backgroundColor: '#FBF5DF',
        boxShadow: compact
          ? '0 2px 6px rgba(0, 0, 0, 0.4)'
          : '0 6px 14px rgba(0, 0, 0, 0.42)',
        ...style,
      }}
      className={`overflow-hidden select-none ${className}`}
    >
      <div
        className="relative h-full w-full overflow-hidden"
        style={{
          borderRadius: compact ? '4px' : '9px',
          background: 'linear-gradient(135deg, #377A5C 0%, #2A6249 52%, #1A4230 100%)',
        }}
      >
        <svg viewBox="0 0 70 100" className="h-full w-full" preserveAspectRatio="none" aria-hidden="true">
          <rect
            x="7"
            y="8"
            width="56"
            height="84"
            rx="4"
            fill="none"
            stroke="rgba(212, 175, 55, 0.72)"
            strokeWidth={compact ? 2.5 : 1.4}
          />
          <polygon
            points="35,25 53,50 35,75 17,50"
            fill="rgba(240, 212, 126, 0.22)"
            stroke="rgba(212, 175, 55, 0.72)"
            strokeWidth={compact ? 2 : 1.2}
          />
          <circle cx="35" cy="50" r="5.5" fill="rgba(240, 212, 126, 0.7)" />
        </svg>
      </div>
    </div>
  );
}

interface FannedHandViewProps {
  cards: GameCard[];
  selectedCardId: string | null;
  rejectedCardId: string | null;
  dealTriggerVersion: number;
  reduceMotion: boolean;
  enabled: boolean;
  onCardSelected: (card: GameCard) => void;
}

/**
 * Interactive fanned arc displaying the local player's private hand.
 * Selected card lifts, straightens subtly, and glows with an antique gold border.
 */
export function FannedHandView({
  cards,
  selectedCardId,
  rejectedCardId,
  dealTriggerVersion,
  reduceMotion,
  enabled,
  onCardSelected,
}: FannedHandViewProps) {
  const count = cards.length;
  if (count === 0) return null;

  const mid = (count - 1) / 2;

  return (
    <div className="relative mx-auto flex h-[176px] w-full max-w-[560px] items-end justify-center pb-2">
      {cards.map((card, idx) => {
        const rel = idx - mid;
        const isSelected = card.id === selectedCardId;
        const isRejected = card.id === rejectedCardId;

        const baseRotation = rel * (count >= 5 ? 5.5 : 6.5);
        const arcDrop = Math.abs(rel) * Math.abs(rel) * 5.2;
        const targetLift = isSelected ? -26 : 0;
        const targetRot = isSelected ? rel * 1.2 : baseRotation;
        const targetScale = isSelected ? 1.08 : 1;
        const xSpreadPct = count <= 1 ? 0 : rel * (count >= 5 ? 64 : 74);

        return (
          <div
            key={`${dealTriggerVersion}_${card.id}`}
            className={`absolute bottom-2 ${reduceMotion ? '' : 'animate-deal-in'}`}
            style={{
              width: 'clamp(80px, 21vw, 108px)',
              left: '50%',
              marginLeft: 'calc(clamp(80px, 21vw, 108px) / -2)',
              zIndex: isSelected ? 25 : idx + 1,
              animationDelay: reduceMotion ? '0ms' : `${Math.min(idx * 65, 300)}ms`,
              transform: `translateX(${xSpreadPct}%) translateY(${arcDrop + targetLift}px) rotate(${targetRot}deg) scale(${targetScale})`,
              transition: reduceMotion
                ? 'none'
                : 'transform 200ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          >
            <FruitPlayingCard
              card={card}
              isSelected={isSelected}
              isRejected={isRejected}
              onClick={enabled ? () => onCardSelected(card) : undefined}
              className="w-full"
            />
          </div>
        );
      })}
    </div>
  );
}
