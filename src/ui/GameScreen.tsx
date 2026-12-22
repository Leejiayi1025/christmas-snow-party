import type { GameProps } from '../games/types';
import { SnowballGame } from '../games/snowball/SnowballGame';
import { SledGame } from '../games/sled/SledGame';
import { WhackGame } from '../games/whack/WhackGame';
import { DrawGame } from '../games/draw/DrawGame';
import { QuizGame } from '../games/quiz/QuizGame';
import { KnowMeGame } from '../games/knowme/KnowMeGame';
import { ConnectGame } from '../games/connect/ConnectGame';
import { MemoryGame } from '../games/memory/MemoryGame';

export function GameScreen(props: GameProps) {
  switch (props.session.game) {
    case 'snowball':
      return <SnowballGame {...props} />;
    case 'sled':
      return <SledGame {...props} />;
    case 'whack':
      return <WhackGame {...props} />;
    case 'draw':
      return <DrawGame {...props} />;
    case 'quiz':
      return <QuizGame {...props} />;
    case 'knowme':
      return <KnowMeGame {...props} />;
    case 'connect':
      return <ConnectGame {...props} />;
    case 'memory':
      return <MemoryGame {...props} />;
    default:
      return null;
  }
}
