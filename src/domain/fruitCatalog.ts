import type { GameCard } from './models';

export interface FruitDefinition {
  id: string;
  banglaName: string;
  englishAccessibilityName: string;
  isCore: boolean;
  isSpecial?: boolean;
  illustrationUrl: string;
  accentColor: string;
}

export interface AvatarOption {
  id: string;
  banglaLabel: string;
  englishLabel: string;
  imageUrl: string;
  ringColor: string;
}

/**
 * Confirmed fruit catalogue:
 * Core 4: Mango (আম), Jamun (জাম), Jackfruit (কাঁঠাল), Lychee (লিচু)
 * Optional 3 (for 5–7 players): Guava (পেয়ারা), Pineapple (আনারস), Watermelon (তরমুজ)
 * Special single card: Coconut (ডাব) — distinct green design, NOT a 4-card set.
 */
export const FRUIT_MANGO: FruitDefinition = {
  id: 'mango',
  banglaName: 'আম',
  englishAccessibilityName: 'Mango',
  isCore: true,
  illustrationUrl: '/assets/images/img_fruit_mango.jpg',
  accentColor: '#D47B0A',
};

export const FRUIT_JAMUN: FruitDefinition = {
  id: 'jamun',
  banglaName: 'জাম',
  englishAccessibilityName: 'Jamun',
  isCore: true,
  illustrationUrl: '/assets/images/img_fruit_jamun.jpg',
  accentColor: '#4F2169',
};

export const FRUIT_JACKFRUIT: FruitDefinition = {
  id: 'jackfruit',
  banglaName: 'কাঁঠাল',
  englishAccessibilityName: 'Jackfruit',
  isCore: true,
  illustrationUrl: '/assets/images/img_fruit_jackfruit.jpg',
  accentColor: '#6B6A1A',
};

export const FRUIT_LYCHEE: FruitDefinition = {
  id: 'lychee',
  banglaName: 'লিচু',
  englishAccessibilityName: 'Lychee',
  isCore: true,
  illustrationUrl: '/assets/images/img_fruit_lychee.jpg',
  accentColor: '#B8292F',
};

export const FRUIT_GUAVA: FruitDefinition = {
  id: 'guava',
  banglaName: 'পেয়ারা',
  englishAccessibilityName: 'Guava',
  isCore: false,
  illustrationUrl: '/assets/images/img_fruit_guava.jpg',
  accentColor: '#4E8C4A',
};

export const FRUIT_PINEAPPLE: FruitDefinition = {
  id: 'pineapple',
  banglaName: 'আনারস',
  englishAccessibilityName: 'Pineapple',
  isCore: false,
  illustrationUrl: '/assets/images/img_fruit_pineapple.jpg',
  accentColor: '#C98A16',
};

export const FRUIT_WATERMELON: FruitDefinition = {
  id: 'watermelon',
  banglaName: 'তরমুজ',
  englishAccessibilityName: 'Watermelon',
  isCore: false,
  illustrationUrl: '/assets/images/img_fruit_watermelon.jpg',
  accentColor: '#C4303B',
};

export const FRUIT_COCONUT: FruitDefinition = {
  id: 'coconut',
  banglaName: 'ডাব',
  englishAccessibilityName: 'Coconut',
  isCore: false,
  isSpecial: true,
  illustrationUrl: '/assets/images/img_fruit_coconut.jpg',
  accentColor: '#EBD38C',
};

export const SELECTABLE_FRUITS: FruitDefinition[] = [
  FRUIT_MANGO,
  FRUIT_JAMUN,
  FRUIT_JACKFRUIT,
  FRUIT_LYCHEE,
  FRUIT_GUAVA,
  FRUIT_PINEAPPLE,
  FRUIT_WATERMELON,
];

export const CORE_FRUITS: FruitDefinition[] = SELECTABLE_FRUITS.filter((f) => f.isCore);

const ALL_BY_ID: Record<string, FruitDefinition> = [...SELECTABLE_FRUITS, FRUIT_COCONUT].reduce(
  (acc, f) => {
    acc[f.id] = f;
    return acc;
  },
  {} as Record<string, FruitDefinition>
);

export const AVATAR_OPTIONS: AvatarOption[] = [
  ...SELECTABLE_FRUITS.map((fruit) => ({
    id: fruit.id,
    banglaLabel: fruit.banglaName,
    englishLabel: fruit.englishAccessibilityName,
    imageUrl: fruit.illustrationUrl,
    ringColor: fruit.accentColor,
  })),
  {
    id: FRUIT_COCONUT.id,
    banglaLabel: FRUIT_COCONUT.banglaName,
    englishLabel: FRUIT_COCONUT.englishAccessibilityName,
    imageUrl: FRUIT_COCONUT.illustrationUrl,
    ringColor: FRUIT_COCONUT.accentColor,
  },
];

const BANGLA_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

export const FruitCatalog = {
  MANGO: FRUIT_MANGO,
  JAMUN: FRUIT_JAMUN,
  JACKFRUIT: FRUIT_JACKFRUIT,
  LYCHEE: FRUIT_LYCHEE,
  GUAVA: FRUIT_GUAVA,
  PINEAPPLE: FRUIT_PINEAPPLE,
  WATERMELON: FRUIT_WATERMELON,
  COCONUT: FRUIT_COCONUT,
  selectableFruits: SELECTABLE_FRUITS,
  coreFruits: CORE_FRUITS,
  avatarOptions: AVATAR_OPTIONS,

  getById(id: string): FruitDefinition {
    return ALL_BY_ID[id] ?? FRUIT_MANGO;
  },

  isCoconut(card: GameCard): boolean {
    return card.fruitId === FRUIT_COCONUT.id;
  },

  displayCardNumber(card: GameCard): string {
    return card.fruitId === FRUIT_COCONUT.id ? '' : FruitCatalog.toBanglaCardNumber(card.number);
  },

  avatarById(id: string): AvatarOption {
    return AVATAR_OPTIONS.find((a) => a.id === id) ?? AVATAR_OPTIONS[0];
  },

  defaultFruitsForCount(playerCount: number): string[] {
    const clamped = Math.min(7, Math.max(2, playerCount));
    return SELECTABLE_FRUITS.slice(0, clamped).map((f) => f.id);
  },

  defaultScoreSchedule(playerCount: number): number[] {
    switch (playerCount) {
      case 2:
        return [100, 0];
      case 3:
        return [100, 50, 0];
      case 4:
        return [100, 50, 10, 0];
      case 5:
        return [100, 60, 30, 10, 0];
      case 6:
        return [100, 70, 45, 25, 10, 0];
      case 7:
        return [100, 75, 55, 35, 20, 10, 0];
      default:
        return [100, 50, 10, 0];
    }
  },

  toBanglaDigits(value: number): string {
    return String(value)
      .split('')
      .map((ch) => {
        const code = ch.charCodeAt(0);
        if (code >= 48 && code <= 57) {
          return BANGLA_DIGITS[code - 48];
        }
        return ch;
      })
      .join('');
  },

  toBanglaCardNumber(num: number): string {
    switch (num) {
      case 1:
        return '১';
      case 2:
        return '২';
      case 3:
        return '৩';
      case 4:
        return '৪';
      default:
        return '';
    }
  },

  toOrdinal(rank: number, useBangla: boolean): string {
    if (!useBangla) {
      if (rank === 1) return '1st';
      if (rank === 2) return '2nd';
      if (rank === 3) return '3rd';
      return `${rank}th`;
    }
    switch (rank) {
      case 1:
        return '১ম';
      case 2:
        return '২য়';
      case 3:
        return '৩য়';
      case 4:
        return '৪র্থ';
      case 5:
        return '৫ম';
      case 6:
        return '৬ষ্ঠ';
      case 7:
        return '৭ম';
      default:
        return `${FruitCatalog.toBanglaDigits(rank)}তম`;
    }
  },
};
