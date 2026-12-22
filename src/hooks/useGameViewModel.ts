import { useCallback, useEffect, useRef, useState } from 'react';
import { gameRepository } from '../data/gameRepository';
import { settingsStore } from '../data/settingsStore';
import { SupabaseApiException } from '../data/supabaseClient';
import { FruitCatalog } from '../domain/fruitCatalog';
import { FruitGameEngine } from '../domain/fruitGameEngine';
import {
  AppLanguage,
  BotDifficulty,
  RoomStatus,
  isPlayerDisconnected,
  snapIsBotTurn,
  snapIsHost,
  snapIsMyTurn,
  snapMe,
  snapNextActivePlayerAfterMe,
  snapShouldTriggerBotTurn,
  type GameCard,
  type GameSnapshot,
  type MainUiState,
} from '../domain/models';
import { gameFeedback } from '../utils/gameFeedback';

function makeUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function useGameViewModel() {
  const [uiState, setUiState] = useState<MainUiState>(() => ({
    settings: settingsStore.getSettings(),
    authSession: settingsStore.getSession(),
    isBusy: false,
    isPassing: false,
    isBotThinking: false,
    snapshot: null,
    selectedCardId: null,
    rejectedCardId: null,
    lastError: null,
    snackbarMessage: null,
    connectionTest: null,
    isTestingConnection: false,
    transitAnimation: null,
    dealTriggerVersion: 0,
    winRevealBanner: null,
    isRealtimeConnected: false,
    schemaMissingWarning: false,
    lastRoomId: settingsStore.getLastRoomId(),
    showSetupGuide: false,
  }));

  const stateRef = useRef(uiState);
  stateRef.current = uiState;

  const heartbeatTimerRef = useRef<number | null>(null);
  const countdownTimerRef = useRef<number | null>(null);
  const botTurnTimerRef = useRef<number | null>(null);
  const lastTriggeredBotKeyRef = useRef<string | null>(null);
  const activeSubscribedRoomIdRef = useRef<string | null>(null);
  const lastProcessedEventSeqRef = useRef<number>(0);
  const lastRoundNumberSeenRef = useRef<number>(0);

  const stopRoomLoops = useCallback(() => {
    activeSubscribedRoomIdRef.current = null;
    if (heartbeatTimerRef.current !== null) {
      window.clearInterval(heartbeatTimerRef.current);
      heartbeatTimerRef.current = null;
    }
    if (countdownTimerRef.current !== null) {
      window.clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
    if (botTurnTimerRef.current !== null) {
      window.clearTimeout(botTurnTimerRef.current);
      botTurnTimerRef.current = null;
    }
    lastTriggeredBotKeyRef.current = null;
    gameRepository.unsubscribeRealtime();
  }, []);

  useEffect(() => {
    const handleResume = () => {
      if (document.visibilityState === 'hidden') return;
      const roomId = activeSubscribedRoomIdRef.current;
      if (!roomId) return;
      gameRepository.reconnectRealtimeIfNeeded();
      void gameRepository
        .heartbeat(roomId)
        .then((snap) => applySnapshotRef.current(snap))
        .catch(() => undefined);
    };
    document.addEventListener('visibilitychange', handleResume);
    window.addEventListener('online', handleResume);
    return () => {
      document.removeEventListener('visibilitychange', handleResume);
      window.removeEventListener('online', handleResume);
      stopRoomLoops();
    };
  }, [stopRoomLoops]);

  const handleApiError = useCallback((err: unknown) => {
    const lang = stateRef.current.settings.language;
    const msg = gameRepository.localizedError(err, lang);
    const schemaMissing = err instanceof SupabaseApiException && err.isSchemaMissing;
    setUiState((prev) => ({
      ...prev,
      isBusy: false,
      lastError: msg,
      snackbarMessage: msg,
      schemaMissingWarning: schemaMissing || prev.schemaMissingWarning,
    }));
  }, []);

  const maybeScheduleBotTurn = useCallback((snap: GameSnapshot) => {
    const round = snap.round;
    if (!snapShouldTriggerBotTurn(snap) || !round) {
      if (!snapIsBotTurn(snap)) {
        if (botTurnTimerRef.current !== null) {
          window.clearTimeout(botTurnTimerRef.current);
          botTurnTimerRef.current = null;
        }
        lastTriggeredBotKeyRef.current = null;
      }
      return;
    }

    const botTurnKey = `${round.id}_v${round.stateVersion}`;
    if (lastTriggeredBotKeyRef.current === botTurnKey || botTurnTimerRef.current !== null) {
      return;
    }

    lastTriggeredBotKeyRef.current = botTurnKey;
    const idempotencyKey = `bot_${round.id}_v${round.stateVersion}`;
    setUiState((prev) => ({ ...prev, isBotThinking: true }));

    const thinkMs = stateRef.current.settings.reduceMotion ? 380 : 1250;
    botTurnTimerRef.current = window.setTimeout(async () => {
      botTurnTimerRef.current = null;
      const latest = stateRef.current.snapshot;
      if (
        !latest ||
        latest.room.id !== snap.room.id ||
        latest.room.status !== RoomStatus.PLAYING ||
        latest.round?.stateVersion !== round.stateVersion ||
        !snapIsBotTurn(latest)
      ) {
        return;
      }
      try {
        const updated = await gameRepository.executeBotTurn(
          snap.room.id,
          round.stateVersion,
          idempotencyKey
        );
        applySnapshotRef.current(updated);
      } catch {
        lastTriggeredBotKeyRef.current = null;
        setUiState((prev) => ({ ...prev, isBotThinking: false }));
      }
    }, thinkMs);
  }, []);

  const applySnapshot = useCallback(
    (incoming: GameSnapshot) => {
      const prev = stateRef.current.snapshot;
      if (
        prev &&
        prev.room.id === incoming.room.id &&
        incoming.room.stateVersion < prev.room.stateVersion
      ) {
        return;
      }

      const isNewRound =
        incoming.room.currentRound > 0 &&
        incoming.room.currentRound !== lastRoundNumberSeenRef.current &&
        incoming.room.status === RoomStatus.PLAYING;
      if (isNewRound) {
        lastRoundNumberSeenRef.current = incoming.room.currentRound;
        lastTriggeredBotKeyRef.current = null;
      }

      const lastSeq = lastProcessedEventSeqRef.current;
      const latestWin = incoming.events
        .filter((e) => e.eventType === 'four_of_a_kind' && e.eventSeq > lastSeq)
        .sort((a, b) => b.eventSeq - a.eventSeq)[0];

      const latestPass = incoming.events
        .filter((e) => e.eventType === 'card_passed' && e.eventSeq > lastSeq)
        .sort((a, b) => b.eventSeq - a.eventSeq)[0];

      const maxSeq = incoming.events.reduce((m, e) => Math.max(m, e.eventSeq), lastSeq);
      if (maxSeq > lastProcessedEventSeqRef.current) {
        lastProcessedEventSeqRef.current = maxSeq;
      }

      const lang = stateRef.current.settings.language;
      let winBanner: string | null = null;
      if (latestWin) {
        const winnerName =
          incoming.players.find((p) => p.participantId === latestWin.actorParticipantId)
            ?.displayName ?? '';
        const fruitName = latestWin.fruitId
          ? FruitCatalog.getById(latestWin.fruitId).banglaName
          : '';
        const ord =
          latestWin.placement !== null
            ? FruitCatalog.toOrdinal(latestWin.placement, lang === AppLanguage.BANGLA)
            : '';
        gameFeedback.fourOfAKind(stateRef.current.settings);
        winBanner =
          lang === AppLanguage.BANGLA
            ? `${winnerName} — ${fruitName} (${ord} স্থান!)`
            : `${winnerName} completed ${fruitName} (${ord})!`;
      }

      const isMyTurn = snapIsMyTurn(incoming);

      setUiState((state) => {
        const shouldClearSelection =
          state.selectedCardId !== null &&
          !incoming.myHand.some((c) => c.id === state.selectedCardId);
        return {
          ...state,
          snapshot: incoming,
          selectedCardId: shouldClearSelection || !isMyTurn ? null : state.selectedCardId,
          isBotThinking: snapIsBotTurn(incoming),
          dealTriggerVersion: isNewRound
            ? state.dealTriggerVersion + 1
            : state.dealTriggerVersion,
          winRevealBanner: winBanner ?? state.winRevealBanner,
        };
      });

      if (winBanner) {
        window.setTimeout(() => {
          setUiState((s) => (s.winRevealBanner === winBanner ? { ...s, winRevealBanner: null } : s));
        }, 3200);
      }

      if (
        latestPass &&
        latestPass.targetParticipantId === incoming.myParticipantId &&
        latestPass.actorParticipantId !== null &&
        !stateRef.current.settings.reduceMotion
      ) {
        const animId = `recv_${latestPass.eventSeq}`;
        const newestCard = incoming.myHand[incoming.myHand.length - 1] ?? null;
        setUiState((s) => ({
          ...s,
          transitAnimation: {
            id: animId,
            fromParticipantId: latestPass.actorParticipantId!,
            toParticipantId: incoming.myParticipantId,
            isIncomingToMe: true,
            receivedCard: newestCard,
          },
        }));
        window.setTimeout(() => {
          setUiState((s) =>
            s.transitAnimation?.id === animId ? { ...s, transitAnimation: null } : s
          );
        }, 520);
      }

      maybeScheduleBotTurn(incoming);
    },
    [maybeScheduleBotTurn]
  );

  const applySnapshotRef = useRef(applySnapshot);
  applySnapshotRef.current = applySnapshot;

  const refreshGameView = useCallback(async (roomId: string) => {
    try {
      const snap = await gameRepository.getGameView(roomId);
      applySnapshotRef.current(snap);
    } catch {
      // Heartbeat will retry
    }
  }, []);

  const startRoomLoops = useCallback(
    (roomId: string, accessToken: string | null) => {
      if (activeSubscribedRoomIdRef.current === roomId && heartbeatTimerRef.current !== null) {
        return;
      }
      stopRoomLoops();
      activeSubscribedRoomIdRef.current = roomId;

      if (accessToken) {
        gameRepository.subscribeToRoom(
          roomId,
          () => gameRepository.getSavedSession()?.accessToken ?? accessToken,
          () => {
            void refreshGameView(roomId);
          },
          (connected) => {
            setUiState((prev) => ({ ...prev, isRealtimeConnected: connected }));
          }
        );
      }

      heartbeatTimerRef.current = window.setInterval(async () => {
        try {
          const snap = await gameRepository.heartbeat(roomId);
          applySnapshotRef.current(snap);
        } catch {
          // Ignore transient heartbeat errors
        }
      }, 12_000);

      countdownTimerRef.current = window.setInterval(() => {
        setUiState((state) => {
          const snap = state.snapshot;
          if (!snap) return state;
          const hasCountdown = snap.players.some(
            (p) => isPlayerDisconnected(p) && (p.reconnectSecondsLeft ?? 0) > 0
          );
          if (!hasCountdown) return state;
          const updatedPlayers = snap.players.map((p) =>
            isPlayerDisconnected(p) && (p.reconnectSecondsLeft ?? 0) > 0
              ? { ...p, reconnectSecondsLeft: (p.reconnectSecondsLeft ?? 1) - 1 }
              : p
          );
          return { ...state, snapshot: { ...snap, players: updatedPlayers } };
        });
      }, 1_000);
    },
    [refreshGameView, stopRoomLoops]
  );

  const showNotice = useCallback((message: string) => {
    setUiState((prev) => ({ ...prev, snackbarMessage: message }));
  }, []);

  const clearSnackbar = useCallback(() => {
    setUiState((prev) => ({ ...prev, snackbarMessage: null }));
  }, []);

  const setSetupGuideVisible = useCallback((visible: boolean) => {
    setUiState((prev) => ({ ...prev, showSetupGuide: visible }));
  }, []);

  const saveProfile = useCallback(
    async (displayName: string, avatarId: string, onDone?: () => void) => {
      const trimmed = displayName.trim();
      const bn = stateRef.current.settings.language === AppLanguage.BANGLA;
      if (!trimmed) {
        setUiState((prev) => ({
          ...prev,
          snackbarMessage: bn
            ? 'অনুগ্রহ করে একটি নাম লিখুন।'
            : 'Please enter a display name.',
        }));
        return;
      }
      setUiState((prev) => ({ ...prev, isBusy: true }));
      await gameRepository.saveProfile(trimmed, avatarId);
      setUiState((prev) => ({
        ...prev,
        isBusy: false,
        settings: { ...prev.settings, displayName: trimmed, avatarId },
        snackbarMessage: bn ? 'প্রোফাইল সংরক্ষিত হয়েছে।' : 'Profile saved.',
      }));
      onDone?.();
    },
    []
  );

  const updateSound = useCallback((enabled: boolean) => {
    settingsStore.setSoundEnabled(enabled);
    setUiState((prev) => ({ ...prev, settings: { ...prev.settings, soundEnabled: enabled } }));
  }, []);

  const updateHaptics = useCallback((enabled: boolean) => {
    settingsStore.setHapticsEnabled(enabled);
    setUiState((prev) => ({
      ...prev,
      settings: { ...prev.settings, hapticsEnabled: enabled },
    }));
  }, []);

  const updateReduceMotion = useCallback((enabled: boolean) => {
    settingsStore.setReduceMotion(enabled);
    setUiState((prev) => ({
      ...prev,
      settings: { ...prev.settings, reduceMotion: enabled },
    }));
  }, []);

  const updateLanguage = useCallback((language: AppLanguage) => {
    settingsStore.setLanguage(language);
    setUiState((prev) => ({ ...prev, settings: { ...prev.settings, language } }));
  }, []);

  const runConnectionTest = useCallback(async () => {
    setUiState((prev) => ({ ...prev, isTestingConnection: true }));
    const result = await gameRepository.testConnection();
    setUiState((prev) => ({
      ...prev,
      isTestingConnection: false,
      connectionTest: result,
      schemaMissingWarning: result.serverReachable && !result.schemaReady,
    }));
  }, []);

  const signInWithEmail = useCallback(
    async (email: string, password: string, isSignUp: boolean, onSuccess?: () => void) => {
      const bn = stateRef.current.settings.language === AppLanguage.BANGLA;
      if (!email.trim() || password.length < 6) {
        setUiState((prev) => ({
          ...prev,
          snackbarMessage: bn
            ? 'সঠিক ইমেইল এবং কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড দিন।'
            : 'Enter a valid email and at least 6-character password.',
        }));
        return;
      }
      setUiState((prev) => ({ ...prev, isBusy: true, lastError: null }));
      try {
        const session = isSignUp
          ? await gameRepository.signUpWithEmail(email, password)
          : await gameRepository.signInWithEmail(email, password);
        setUiState((prev) => ({
          ...prev,
          isBusy: false,
          authSession: session,
          snackbarMessage: bn ? 'সাইন ইন সফল হয়েছে।' : 'Signed in successfully.',
        }));
        onSuccess?.();
      } catch (err) {
        const msg = gameRepository.localizedError(err, stateRef.current.settings.language);
        setUiState((prev) => ({
          ...prev,
          isBusy: false,
          lastError: msg,
          snackbarMessage: msg,
        }));
      }
    },
    []
  );

  const signOut = useCallback(() => {
    stopRoomLoops();
    gameRepository.signOut();
    setUiState((prev) => ({
      ...prev,
      authSession: null,
      snapshot: null,
      lastRoomId: null,
      selectedCardId: null,
      isBotThinking: false,
      isRealtimeConnected: false,
      snackbarMessage:
        prev.settings.language === AppLanguage.BANGLA ? 'সাইন আউট হয়েছে।' : 'Signed out.',
    }));
  }, [stopRoomLoops]);

  const createRoom = useCallback(
    async (
      args: {
        maxPlayers: number;
        roundCount: number;
        scoreSchedule: number[];
        selectedFruits: string[];
        botCount: number;
        botDifficulty: BotDifficulty | null;
      },
      onCreated: () => void
    ) => {
      const lang = stateRef.current.settings.language;
      const validation = FruitGameEngine.validateRoomConfig(
        args.maxPlayers,
        args.roundCount,
        args.selectedFruits,
        args.scoreSchedule,
        args.botCount,
        args.botDifficulty
      );
      if (!validation.valid) {
        setUiState((prev) => ({
          ...prev,
          snackbarMessage:
            lang === AppLanguage.BANGLA ? validation.messageBn : validation.messageEn,
        }));
        return;
      }

      const name =
        stateRef.current.settings.displayName.trim() ||
        (lang === AppLanguage.BANGLA ? 'খেলোয়াড়' : 'Player');
      const avatarId = stateRef.current.settings.avatarId;

      setUiState((prev) => ({ ...prev, isBusy: true, lastError: null }));
      try {
        const snap = await gameRepository.createRoom({
          ...args,
          displayName: name,
          avatarId,
        });
        const session = gameRepository.getSavedSession();
        lastProcessedEventSeqRef.current = 0;
        lastRoundNumberSeenRef.current = 0;
        setUiState((prev) => ({
          ...prev,
          isBusy: false,
          authSession: session,
          lastRoomId: snap.room.id,
          schemaMissingWarning: false,
        }));
        applySnapshot(snap);
        startRoomLoops(snap.room.id, session?.accessToken ?? null);
        onCreated();
      } catch (err) {
        handleApiError(err);
      }
    },
    [applySnapshot, handleApiError, startRoomLoops]
  );

  const joinRoom = useCallback(
    async (code: string, onJoined: () => void) => {
      const lang = stateRef.current.settings.language;
      const clean = code.trim().toUpperCase();
      if (!/^[A-Z0-9]{6}$/.test(clean)) {
        setUiState((prev) => ({
          ...prev,
          snackbarMessage:
            lang === AppLanguage.BANGLA
              ? 'সঠিক ৬-অক্ষরের রুম কোড লিখুন।'
              : 'Enter a valid 6-character room code.',
        }));
        return;
      }
      const name =
        stateRef.current.settings.displayName.trim() ||
        (lang === AppLanguage.BANGLA ? 'খেলোয়াড়' : 'Player');
      const avatarId = stateRef.current.settings.avatarId;

      setUiState((prev) => ({ ...prev, isBusy: true, lastError: null }));
      try {
        const snap = await gameRepository.joinRoom(clean, name, avatarId);
        const session = gameRepository.getSavedSession();
        lastProcessedEventSeqRef.current = 0;
        lastRoundNumberSeenRef.current = 0;
        setUiState((prev) => ({
          ...prev,
          isBusy: false,
          authSession: session,
          lastRoomId: snap.room.id,
          schemaMissingWarning: false,
        }));
        applySnapshot(snap);
        startRoomLoops(snap.room.id, session?.accessToken ?? null);
        onJoined();
      } catch (err) {
        handleApiError(err);
      }
    },
    [applySnapshot, handleApiError, startRoomLoops]
  );

  const reconnectLastRoom = useCallback(
    async (onReconnected: (status: RoomStatus) => void) => {
      const roomId = stateRef.current.lastRoomId;
      if (!roomId) return;
      setUiState((prev) => ({ ...prev, isBusy: true, lastError: null }));
      try {
        const snap = await gameRepository.heartbeat(roomId);
        const session = gameRepository.getSavedSession();
        setUiState((prev) => ({
          ...prev,
          isBusy: false,
          authSession: session,
        }));
        applySnapshot(snap);
        startRoomLoops(snap.room.id, session?.accessToken ?? null);
        onReconnected(snap.room.status);
      } catch (err) {
        handleApiError(err);
      }
    },
    [applySnapshot, handleApiError, startRoomLoops]
  );

  const toggleReady = useCallback(async () => {
    const snap = stateRef.current.snapshot;
    if (!snap) return;
    const currentlyReady = snapMe(snap)?.isReady ?? false;
    setUiState((prev) => ({ ...prev, isBusy: true }));
    try {
      const updated = await gameRepository.setReady(snap.room.id, !currentlyReady);
      setUiState((prev) => ({ ...prev, isBusy: false }));
      applySnapshot(updated);
    } catch (err) {
      handleApiError(err);
    }
  }, [applySnapshot, handleApiError]);

  const startTournamentOrRound = useCallback(async () => {
    const snap = stateRef.current.snapshot;
    if (!snap) return;
    setUiState((prev) => ({ ...prev, isBusy: true }));
    try {
      const updated = await gameRepository.startTournamentOrRound(snap.room.id);
      lastTriggeredBotKeyRef.current = null;
      setUiState((prev) => ({
        ...prev,
        isBusy: false,
        selectedCardId: null,
        isBotThinking: false,
      }));
      applySnapshot(updated);
    } catch (err) {
      handleApiError(err);
    }
  }, [applySnapshot, handleApiError]);

  const selectCard = useCallback((card: GameCard) => {
    const snap = stateRef.current.snapshot;
    if (!snap || !snapIsMyTurn(snap) || stateRef.current.isPassing) return;
    gameFeedback.cardSelect(stateRef.current.settings);
    setUiState((prev) => ({
      ...prev,
      selectedCardId: prev.selectedCardId === card.id ? null : card.id,
      rejectedCardId: null,
    }));
  }, []);

  const passSelectedCard = useCallback(async () => {
    const state = stateRef.current;
    const snap = state.snapshot;
    const cardId = state.selectedCardId;
    if (!snap || !cardId || !snapIsMyTurn(snap) || state.isPassing) return;

    const lang = state.settings.language;
    const idempotencyKey = makeUuid();
    const targetParticipantId = snapNextActivePlayerAfterMe(snap)?.participantId;

    setUiState((prev) => ({ ...prev, isPassing: true, rejectedCardId: null }));
    try {
      const updated = await gameRepository.passCard(snap.room.id, cardId, idempotencyKey);
      gameFeedback.cardPass(stateRef.current.settings);
      if (!stateRef.current.settings.reduceMotion && targetParticipantId) {
        setUiState((prev) => ({
          ...prev,
          transitAnimation: {
            id: idempotencyKey,
            fromParticipantId: snap.myParticipantId,
            toParticipantId: targetParticipantId,
            isIncomingToMe: false,
          },
        }));
        await new Promise((r) => window.setTimeout(r, 460));
      }
      setUiState((prev) => ({
        ...prev,
        isPassing: false,
        selectedCardId: null,
        transitAnimation: null,
      }));
      applySnapshot(updated);
    } catch (err) {
      gameFeedback.cardReject(stateRef.current.settings);
      const msg = gameRepository.localizedError(err, lang);
      setUiState((prev) => ({
        ...prev,
        isPassing: false,
        rejectedCardId: cardId,
        snackbarMessage: msg,
      }));
      window.setTimeout(() => {
        setUiState((prev) => ({ ...prev, rejectedCardId: null }));
      }, 520);
    }
  }, [applySnapshot]);

  const resolveTimeout = useCallback(
    async (action: string, onClosed?: () => void) => {
      const roomId = stateRef.current.snapshot?.room.id;
      if (!roomId) return;
      setUiState((prev) => ({ ...prev, isBusy: true }));
      try {
        const updated = await gameRepository.resolveTimeout(roomId, action);
        setUiState((prev) => ({ ...prev, isBusy: false }));
        if (!updated) {
          stopRoomLoops();
          setUiState((prev) => ({
            ...prev,
            snapshot: null,
            lastRoomId: null,
            selectedCardId: null,
            isBotThinking: false,
          }));
          onClosed?.();
        } else {
          applySnapshot(updated);
        }
      } catch (err) {
        handleApiError(err);
      }
    },
    [applySnapshot, handleApiError, stopRoomLoops]
  );

  const leaveOrCloseCurrentRoom = useCallback(
    async (onDone: () => void) => {
      const snap = stateRef.current.snapshot;
      stopRoomLoops();
      if (snap && snapIsHost(snap)) {
        await gameRepository.closeRoom(snap.room.id);
      } else {
        settingsStore.setLastRoomId(null);
      }
      setUiState((prev) => ({
        ...prev,
        snapshot: null,
        lastRoomId: null,
        selectedCardId: null,
        isBotThinking: false,
        transitAnimation: null,
        winRevealBanner: null,
        isRealtimeConnected: false,
      }));
      onDone();
    },
    [stopRoomLoops]
  );

  return {
    uiState,
    showNotice,
    clearSnackbar,
    setSetupGuideVisible,
    saveProfile,
    updateSound,
    updateHaptics,
    updateReduceMotion,
    updateLanguage,
    runConnectionTest,
    signInWithEmail,
    signOut,
    createRoom,
    joinRoom,
    reconnectLastRoom,
    toggleReady,
    startTournamentOrRound,
    selectCard,
    passSelectedCard,
    resolveTimeout,
    leaveOrCloseCurrentRoom,
  };
}
