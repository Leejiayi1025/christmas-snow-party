import type { GameProps } from '../games/types';
import { SnowballGame } from '../games/snowball/SnowballGame';
import { SledGame } from '../games/sled/SledGame';
import { WhackGame } from '../games/whack/WhackGame';
import { ReflexGame } from '../games/reflex/ReflexGame';
import { FlingGame } from '../games/fling/FlingGame';
import { DrawGame } from '../games/draw/DrawGame';
import { QuizGame } from '../games/quiz/QuizGame';
import { TruthGame } from '../games/truth/TruthGame';
import { RiddleGame } from '../games/riddle/RiddleGame';
import { ConnectGame } from '../games/connect/ConnectGame';
import { MemoryGame } from '../games/memory/MemoryGame';
import { MazeGame } from '../games/maze/MazeGame';
import { MindGame } from '../games/mind/MindGame';
import { MathGame } from '../games/math/MathGame';

export function GameScreen(props: GameProps) {
  switch (props.session.game) {
    case 'snowball':
      return <SnowballGame {...props} />;
    case 'sled':
      return <SledGame {...props} />;
    case 'whack':
      return <WhackGame {...props} />;
    case 'reflex':
      return <ReflexGame {...props} />;
    case 'fling':
      return <FlingGame {...props} />;
    case 'draw':
      return <DrawGame {...props} />;
    case 'quiz':
      return <QuizGame {...props} />;
    case 'truth':
      return <TruthGame {...props} />;
    case 'riddle':
      return <RiddleGame {...props} />;
    case 'connect':
      return <ConnectGame {...props} />;
    case 'memory':
      return <MemoryGame {...props} />;
    case 'maze':
      return <MazeGame {...props} />;
    case 'mind':
      return <MindGame {...props} />;
    case 'math':
      return <MathGame {...props} />;
    default:
      return null;
  }
}
