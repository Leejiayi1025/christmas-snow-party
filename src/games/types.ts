import type { GameId } from '../data/content';
import type { PlayerInfo, RoomClient } from '../net/room';
import type { Profile } from '../lib/storage';

export interface GameSession {
  game: GameId;
  seed: number;
  round: number;
}

export interface GameProps {
  client: RoomClient;
  session: GameSession;
  me: Profile;
  opp: PlayerInfo | null;
  oppOnline: boolean;
  isHost: boolean;
  rematchPending: boolean;
  onExit: () => void;
  onRematch: () => void;
}
