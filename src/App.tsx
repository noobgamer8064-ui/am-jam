import { useEffect, useState } from 'react';
import { SnackbarToast, SupabaseSetupSheet } from './components/CommonComponents';
import { RoomStatus, type AppRoute } from './domain/models';
import { useGameViewModel } from './hooks/useGameViewModel';
import { CreateJoinScreen } from './screens/CreateJoinScreen';
import { GameTableScreen } from './screens/GameTableScreen';
import { HomeScreen } from './screens/HomeScreen';
import { HowToPlayScreen } from './screens/HowToPlayScreen';
import { LobbyScreen } from './screens/LobbyScreen';
import { ProfileScreen } from './screens/ProfileScreen';
import { RoundResultsScreen } from './screens/RoundResultsScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { TournamentResultsScreen } from './screens/TournamentResultsScreen';

const IN_GAME_ROUTES = new Set<AppRoute>([
  'lobby',
  'table',
  'round_results',
  'tournament_results',
]);

function routeForStatus(status: RoomStatus): AppRoute {
  switch (status) {
    case RoomStatus.LOBBY:
      return 'lobby';
    case RoomStatus.PLAYING:
    case RoomStatus.PAUSED:
      return 'table';
    case RoomStatus.ROUND_RESULTS:
      return 'round_results';
    case RoomStatus.TOURNAMENT_RESULTS:
      return 'tournament_results';
    case RoomStatus.CLOSED:
      return 'home';
  }
}

export function App() {
  const vm = useGameViewModel();
  const { uiState } = vm;
  const [route, setRoute] = useState<AppRoute>('home');

  // Auto-dismiss snackbar after 4.2s
  useEffect(() => {
    if (!uiState.snackbarMessage) return;
    const t = window.setTimeout(() => vm.clearSnackbar(), 4200);
    return () => window.clearTimeout(t);
  }, [uiState.snackbarMessage, vm.clearSnackbar]);

  // Keep active room screen strictly synced to authoritative server room status
  const roomStatus = uiState.snapshot?.room.status;
  useEffect(() => {
    if (!roomStatus) return;
    const target = routeForStatus(roomStatus);
    if (IN_GAME_ROUTES.has(route) && route !== target) {
      setRoute(target);
    }
  }, [roomStatus, route]);

  return (
    <div className="felt-backdrop min-h-screen w-full text-[#FAF3E0]">
      {route === 'home' && (
        <HomeScreen
          uiState={uiState}
          onPlayOnline={() => setRoute('create')}
          onCreateRoom={() => setRoute('create')}
          onJoinRoom={() => setRoute('join')}
          onReconnect={() => {
            void vm.reconnectLastRoom((status) => setRoute(routeForStatus(status)));
          }}
          onOpenProfile={() => setRoute('profile')}
          onOpenHowToPlay={() => setRoute('how_to_play')}
          onOpenSettings={() => setRoute('settings')}
          onOpenSetupGuide={() => vm.setSetupGuideVisible(true)}
        />
      )}

      {route === 'profile' && (
        <ProfileScreen
          uiState={uiState}
          onBack={() => setRoute('home')}
          onSaveProfile={(name, avatar) => {
            void vm.saveProfile(name, avatar, () => setRoute('home'));
          }}
          onEmailAuth={(email, password, isSignUp) => {
            void vm.signInWithEmail(email, password, isSignUp);
          }}
          onSignOut={() => vm.signOut()}
        />
      )}

      {(route === 'create' || route === 'join') && (
        <CreateJoinScreen
          key={route}
          uiState={uiState}
          initialJoinTab={route === 'join'}
          onBack={() => setRoute('home')}
          onCreateRoom={(args) => {
            void vm.createRoom(args, () => setRoute('lobby'));
          }}
          onJoinRoom={(code) => {
            void vm.joinRoom(code, () => setRoute('lobby'));
          }}
        />
      )}

      {route === 'lobby' && (
        <LobbyScreen
          uiState={uiState}
          onBackLeave={() => {
            void vm.leaveOrCloseCurrentRoom(() => setRoute('home'));
          }}
          onToggleReady={() => {
            void vm.toggleReady();
          }}
          onStartGame={() => {
            void vm.startTournamentOrRound();
          }}
          onCopiedNotice={(msg) => vm.showNotice(msg)}
        />
      )}

      {route === 'table' && (
        <GameTableScreen
          uiState={uiState}
          onSelectCard={(card) => vm.selectCard(card)}
          onPassCard={() => {
            void vm.passSelectedCard();
          }}
          onLeaveTable={() => setRoute('home')}
          onExtendTimeout={() => {
            void vm.resolveTimeout('extend_60s');
          }}
          onCloseTimedOutRoom={() => {
            void vm.resolveTimeout('close_room', () => setRoute('home'));
          }}
        />
      )}

      {route === 'round_results' && (
        <RoundResultsScreen
          uiState={uiState}
          onStartNextRound={() => {
            void vm.startTournamentOrRound();
          }}
          onBackToHome={() => setRoute('home')}
        />
      )}

      {route === 'tournament_results' && (
        <TournamentResultsScreen
          uiState={uiState}
          onPlayAgain={() => {
            void vm.leaveOrCloseCurrentRoom(() => setRoute('create'));
          }}
          onBackHome={() => {
            void vm.leaveOrCloseCurrentRoom(() => setRoute('home'));
          }}
        />
      )}

      {route === 'how_to_play' && (
        <HowToPlayScreen
          language={uiState.settings.language}
          onBack={() => setRoute('home')}
        />
      )}

      {route === 'settings' && (
        <SettingsScreen
          uiState={uiState}
          onBack={() => setRoute('home')}
          onSoundChange={vm.updateSound}
          onHapticsChange={vm.updateHaptics}
          onReduceMotionChange={vm.updateReduceMotion}
          onLanguageChange={vm.updateLanguage}
          onTestConnection={() => {
            void vm.runConnectionTest();
          }}
          onOpenSetupGuide={() => vm.setSetupGuideVisible(true)}
        />
      )}

      {uiState.showSetupGuide && (
        <SupabaseSetupSheet
          language={uiState.settings.language}
          onDismiss={() => vm.setSetupGuideVisible(false)}
          onCopied={(msg) => vm.showNotice(msg)}
        />
      )}

      <SnackbarToast
        message={uiState.snackbarMessage}
        onDismiss={vm.clearSnackbar}
      />
    </div>
  );
}

export default App;
