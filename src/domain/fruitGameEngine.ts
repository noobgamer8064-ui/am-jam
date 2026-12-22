import { FruitCatalog } from './fruitCatalog';
import {
  BotDifficulty,
  type GameCard,
  type LeaderboardEntry,
  type PlayerInfo,
} from './models';

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 7;
export const MAX_ROUNDS = 21;

export type ValidationResult =
  | { valid: true }
  | { valid: false; code: string; messageBn: string; messageEn: string };

export interface EliminationRecord {
  participantId: string;
  placement: number;
  points: number;
  winningFruit: string | null;
  winningCards: GameCard[];
}

export interface LocalRoundState {
  playerOrder: string[];
  activeOrder: string[];
  eliminatedOrder: string[];
  hands: Record<string, GameCard[]>;
  currentTurnParticipantId: string | null;
  scoreSchedule: number[];
  eliminations: EliminationRecord[];
  isFinished: boolean;
}

export type PassResult =
  | {
      ok: true;
      nextState: LocalRoundState;
      passedCard: GameCard;
      receiverId: string;
      eliminations: EliminationRecord[];
      roundFinished: boolean;
    }
  | {
      ok: false;
      code: string;
      messageBn: string;
      messageEn: string;
    };

function shuffleArray<T>(items: T[], rng: () => number = Math.random): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function pickRandom<T>(items: T[], rng: () => number = Math.random): T {
  return items[Math.floor(rng() * items.length)];
}

/**
 * Pure, deterministic domain game engine matching the exact server-side PostgreSQL RPC rules
 * for both human and computer (AI bot) players.
 */
export const FruitGameEngine = {
  MIN_PLAYERS,
  MAX_PLAYERS,
  MAX_ROUNDS,

  expectedDeckSize(playerCount: number): number {
    return 4 * playerCount + 1;
  },

  maxBotsForPlayerCount(maxPlayers: number): number {
    return Math.max(0, maxPlayers - 1);
  },

  validateRoomConfig(
    maxPlayers: number,
    roundCount: number,
    selectedFruits: string[],
    scoreSchedule: number[],
    botCount = 0,
    botDifficulty: BotDifficulty | null = botCount > 0 ? BotDifficulty.MEDIUM : null
  ): ValidationResult {
    if (maxPlayers < MIN_PLAYERS || maxPlayers > MAX_PLAYERS) {
      return {
        valid: false,
        code: 'INVALID_PLAYER_COUNT',
        messageBn: 'মোট প্লেয়ার সংখ্যা ২ থেকে ৭-এর মধ্যে হতে হবে।',
        messageEn: 'Player count must be between 2 and 7.',
      };
    }
    if (botCount < 0 || botCount >= maxPlayers) {
      return {
        valid: false,
        code: 'INVALID_BOT_COUNT',
        messageBn: `অন্তত ১ জন মানব খেলোয়াড় থাকতে হবে (সর্বোচ্চ ${FruitCatalog.toBanglaDigits(maxPlayers - 1)} জন কম্পিউটার)।`,
        messageEn: `At least 1 human player is required (max ${maxPlayers - 1} bots).`,
      };
    }
    if (botCount > 0 && botDifficulty === null) {
      return {
        valid: false,
        code: 'INVALID_BOT_DIFFICULTY',
        messageBn: 'কম্পিউটারের খেলার স্তর নির্বাচন করুন।',
        messageEn: 'Select a computer difficulty.',
      };
    }
    if (roundCount < maxPlayers || roundCount > MAX_ROUNDS) {
      return {
        valid: false,
        code: 'INVALID_ROUND_COUNT',
        messageBn: `রাউন্ড সংখ্যা কমপক্ষে প্লেয়ার সংখ্যার সমান (${FruitCatalog.toBanglaDigits(maxPlayers)}) হতে হবে।`,
        messageEn: `Round count must be at least ${maxPlayers}.`,
      };
    }
    const allowedIds = new Set(FruitCatalog.selectableFruits.map((f) => f.id));
    if (selectedFruits.length !== maxPlayers || new Set(selectedFruits).size !== maxPlayers) {
      return {
        valid: false,
        code: 'INVALID_FRUIT_COUNT',
        messageBn: `ঠিক ${FruitCatalog.toBanglaDigits(maxPlayers)}টি ভিন্ন ফল নির্বাচন করুন।`,
        messageEn: `Select exactly ${maxPlayers} distinct fruits.`,
      };
    }
    if (selectedFruits.some((id) => !allowedIds.has(id))) {
      return {
        valid: false,
        code: 'UNKNOWN_FRUIT',
        messageBn: 'অবৈধ ফল নির্বাচন করা হয়েছে।',
        messageEn: 'Unknown fruit selected.',
      };
    }
    if (scoreSchedule.length !== maxPlayers || scoreSchedule.some((s) => s < 0 || !Number.isInteger(s))) {
      return {
        valid: false,
        code: 'INVALID_SCORE_SCHEDULE',
        messageBn: 'প্রতিটি অবস্থানের স্কোর ০ বা তার বেশি পূর্ণসংখ্যা হতে হবে।',
        messageEn: 'Each placement score must be a non-negative integer.',
      };
    }
    return { valid: true };
  },

  /**
   * Builds exact 4N + 1 deck: 4 numbered cards (১–৪) per fruit plus 1 special ডাব (coconut) card.
   */
  buildDeck(selectedFruits: string[]): GameCard[] {
    const cards: GameCard[] = [];
    for (const fruitId of selectedFruits) {
      if (fruitId === FruitCatalog.COCONUT.id) {
        throw new Error('ডাব cannot be selected as a 4-card fruit set');
      }
      for (let num = 1; num <= 4; num++) {
        cards.push({
          id: `${fruitId}_${num}`,
          fruitId,
          number: num,
        });
      }
    }
    cards.push({
      id: 'coconut_special',
      fruitId: FruitCatalog.COCONUT.id,
      number: 0,
    });
    return cards;
  },

  /**
   * Deals 5 cards to starter (first player) and 4 cards to every other player using the full 4N+1 deck.
   * Re-shuffles up to 12 attempts to avoid dealing an immediate pre-pass four-of-a-kind.
   */
  dealRound(
    playerOrder: string[],
    selectedFruits: string[],
    scoreSchedule: number[],
    starterIndex = 0,
    rng: () => number = Math.random
  ): LocalRoundState {
    const safeStarter = ((starterIndex % playerOrder.length) + playerOrder.length) % playerOrder.length;
    let finalHands: Record<string, GameCard[]> = {};

    for (let attempt = 0; attempt < 12; attempt++) {
      const shuffled = shuffleArray(FruitGameEngine.buildDeck(selectedFruits), rng);
      const hands: Record<string, GameCard[]> = {};
      let cursor = 0;
      let hasInstantWin = false;

      playerOrder.forEach((pid, idx) => {
        const count = idx === safeStarter ? 5 : 4;
        const dealt = shuffled.slice(cursor, cursor + count);
        cursor += count;
        if (FruitGameEngine.findWinningFruit(dealt) !== null) {
          hasInstantWin = true;
        }
        hands[pid] = dealt;
      });

      finalHands = hands;
      if (!hasInstantWin) break;
    }

    return {
      playerOrder,
      activeOrder: [...playerOrder],
      eliminatedOrder: [],
      hands: finalHands,
      currentTurnParticipantId: playerOrder[safeStarter],
      scoreSchedule: [...scoreSchedule],
      eliminations: [],
      isFinished: false,
    };
  },

  /**
   * Detects 4 cards of the same fruit. ডাব (coconut) is NEVER a winning four-card set.
   */
  findWinningFruit(hand: GameCard[]): string | null {
    const counts = new Map<string, number>();
    for (const card of hand) {
      if (card.fruitId === FruitCatalog.COCONUT.id) continue;
      const next = (counts.get(card.fruitId) ?? 0) + 1;
      counts.set(card.fruitId, next);
      if (next >= 4) return card.fruitId;
    }
    return null;
  },

  nextActivePlayerId(activeOrder: string[], currentParticipantId: string): string | null {
    if (activeOrder.length < 2) return null;
    const idx = activeOrder.indexOf(currentParticipantId);
    if (idx < 0) return null;
    return activeOrder[(idx + 1) % activeOrder.length];
  },

  /**
   * FAIR BOT CARD SELECTION — mirrors server-side SQL `ft_choose_bot_card` exactly.
   * Accepts ONLY the bot's own private hand and public revealed fruits.
   */
  chooseBotCard(
    hand: GameCard[],
    difficulty: BotDifficulty,
    publicRevealedFruits: Set<string> = new Set(),
    rng: () => number = Math.random
  ): GameCard {
    if (hand.length === 0) throw new Error('Bot hand must not be empty');
    if (hand.length === 1) return hand[0];

    const coconut = hand.find((c) => c.fruitId === FruitCatalog.COCONUT.id) ?? null;
    const fruitCounts = new Map<string, number>();
    for (const card of hand) {
      if (card.fruitId === FruitCatalog.COCONUT.id) continue;
      fruitCounts.set(card.fruitId, (fruitCounts.get(card.fruitId) ?? 0) + 1);
    }

    const sortedEntries = Array.from(fruitCounts.entries()).sort((a, b) => {
      if (b[1] !== a[1]) return b[1] - a[1];
      return a[0].localeCompare(b[0]);
    });
    const topFruit = sortedEntries[0]?.[0] ?? null;
    const topCount = sortedEntries[0]?.[1] ?? 0;

    const allCounts = new Map<string, number>();
    for (const card of hand) {
      allCounts.set(card.fruitId, (allCounts.get(card.fruitId) ?? 0) + 1);
    }

    switch (difficulty) {
      case BotDifficulty.EASY: {
        if (topCount >= 3 && rng() < 0.35) {
          const others = hand.filter((c) => c.fruitId !== topFruit);
          return others.length > 0 ? pickRandom(others, rng) : pickRandom(hand, rng);
        }
        return pickRandom(hand, rng);
      }

      case BotDifficulty.MEDIUM: {
        if (topCount >= 2 && coconut && rng() < 0.65) {
          return coconut;
        }
        const others = hand.filter((c) => c.fruitId !== topFruit);
        const candidates = others.length > 0 ? others : hand;
        const score = (card: GameCard) =>
          (card.fruitId === FruitCatalog.COCONUT.id ? 0 : 10) + (allCounts.get(card.fruitId) ?? 1);
        const bestScore = Math.min(...candidates.map(score));
        const tied = candidates.filter((c) => score(c) === bestScore);
        return pickRandom(tied, rng);
      }

      case BotDifficulty.HARD: {
        if (coconut && topCount >= 2) {
          return coconut;
        }
        const others = hand.filter((c) => c.fruitId !== topFruit);
        const candidates = others.length > 0 ? others : hand;
        return [...candidates].sort((a, b) => {
          const aCoco = a.fruitId === FruitCatalog.COCONUT.id ? 0 : 1;
          const bCoco = b.fruitId === FruitCatalog.COCONUT.id ? 0 : 1;
          if (aCoco !== bCoco) return aCoco - bCoco;

          const aRev = publicRevealedFruits.has(a.fruitId) ? 0 : 1;
          const bRev = publicRevealedFruits.has(b.fruitId) ? 0 : 1;
          if (aRev !== bRev) return aRev - bRev;

          const aCnt = allCounts.get(a.fruitId) ?? 1;
          const bCnt = allCounts.get(b.fruitId) ?? 1;
          if (aCnt !== bCnt) return aCnt - bCnt;

          return a.id.localeCompare(b.id);
        })[0];
      }
    }
  },

  applyPass(state: LocalRoundState, senderId: string, cardId: string): PassResult {
    if (state.isFinished) {
      return {
        ok: false,
        code: 'ROUND_NOT_ACTIVE',
        messageBn: 'এই রাউন্ড শেষ হয়ে গেছে।',
        messageEn: 'Round has already ended.',
      };
    }
    if (state.currentTurnParticipantId !== senderId) {
      return {
        ok: false,
        code: 'NOT_YOUR_TURN',
        messageBn: 'এখন আপনার চাল নয়।',
        messageEn: 'It is not your turn.',
      };
    }
    if (!state.activeOrder.includes(senderId)) {
      return {
        ok: false,
        code: 'PLAYER_NOT_ACTIVE',
        messageBn: 'আপনি এই রাউন্ডে আর সক্রিয় নন।',
        messageEn: 'You are not active in this round.',
      };
    }
    const senderHand = state.hands[senderId] ?? [];
    const card = senderHand.find((c) => c.id === cardId);
    if (!card) {
      return {
        ok: false,
        code: 'CARD_NOT_OWNED',
        messageBn: 'নির্বাচিত তাসটি আপনার হাতে নেই।',
        messageEn: 'Selected card is not in your hand.',
      };
    }
    const receiverId = FruitGameEngine.nextActivePlayerId(state.activeOrder, senderId);
    if (!receiverId) {
      return {
        ok: false,
        code: 'NO_RECIPIENT',
        messageBn: 'পাস করার জন্য কোনো সক্রিয় প্লেয়ার নেই।',
        messageEn: 'No active recipient available.',
      };
    }

    const mutableHands: Record<string, GameCard[]> = { ...state.hands };
    mutableHands[senderId] = senderHand.filter((c) => c.id !== cardId);
    mutableHands[receiverId] = [...(mutableHands[receiverId] ?? []), card];

    let active = [...state.activeOrder];
    const eliminated = [...state.eliminatedOrder];
    const newElims: EliminationRecord[] = [];
    let nextTurn: string | null = receiverId;

    const eliminateIfWinner = (playerId: string) => {
      if (active.length <= 1) return;
      const hand = mutableHands[playerId] ?? [];
      const winFruit = FruitGameEngine.findWinningFruit(hand);
      if (!winFruit) return;
      const winCards = hand
        .filter((c) => c.fruitId === winFruit)
        .sort((a, b) => a.number - b.number);
      if (playerId === receiverId) {
        nextTurn = FruitGameEngine.nextActivePlayerId(active, receiverId);
      }
      active = active.filter((id) => id !== playerId);
      eliminated.push(playerId);
      const placement = eliminated.length;
      const points = state.scoreSchedule[placement - 1] ?? 0;
      mutableHands[playerId] = hand.filter((c) => c.fruitId !== winFruit);
      newElims.push({
        participantId: playerId,
        placement,
        points,
        winningFruit: winFruit,
        winningCards: winCards,
      });
    };

    eliminateIfWinner(senderId);
    if (active.length > 1) {
      eliminateIfWinner(receiverId);
    }

    let finished = false;
    if (active.length <= 1) {
      finished = true;
      nextTurn = null;
      if (active.length === 1) {
        const lastPlayer = active[0];
        eliminated.push(lastPlayer);
        newElims.push({
          participantId: lastPlayer,
          placement: eliminated.length,
          points: 0,
          winningFruit: null,
          winningCards: [],
        });
      }
    }

    const nextState: LocalRoundState = {
      ...state,
      activeOrder: active,
      eliminatedOrder: eliminated,
      hands: mutableHands,
      currentTurnParticipantId: nextTurn,
      eliminations: [...state.eliminations, ...newElims],
      isFinished: finished,
    };

    return {
      ok: true,
      nextState,
      passedCard: card,
      receiverId,
      eliminations: newElims,
      roundFinished: finished,
    };
  },

  /**
   * Sorts players descending by total points and assigns shared ranks on ties.
   * Example: [150, 100, 100, 10] -> ranks [1, 2, 2, 4]. No undisclosed tie-break rule.
   */
  computeLeaderboard(players: PlayerInfo[]): LeaderboardEntry[] {
    const sorted = [...players].sort((a, b) => {
      if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
      return a.seatIndex - b.seatIndex;
    });
    const countByScore = new Map<number, number>();
    for (const p of sorted) {
      countByScore.set(p.totalPoints, (countByScore.get(p.totalPoints) ?? 0) + 1);
    }
    const result: LeaderboardEntry[] = [];
    let currentRank = 1;
    sorted.forEach((player, idx) => {
      if (idx > 0 && player.totalPoints < sorted[idx - 1].totalPoints) {
        currentRank = idx + 1;
      }
      result.push({
        rank: currentRank,
        participantId: player.participantId,
        playerType: player.playerType,
        botDifficulty: player.botDifficulty,
        displayName: player.displayName,
        avatarId: player.avatarId,
        totalPoints: player.totalPoints,
        isTied: (countByScore.get(player.totalPoints) ?? 1) > 1,
      });
    });
    return result;
  },
};
