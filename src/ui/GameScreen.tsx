import type { GameProps } from '../games/types';
import { SnowballGame } from '../games/snowball/SnowballGame';
import { SledGame } from '../games/sled/SledGame';
import { QuizGame } from '../games/quiz/QuizGame';

export function GameScreen(props: GameProps) {
  switch (props.session.game) {
    case 'snowball':
      return <SnowballGame {...props} />;
    case 'sled':
      return <SledGame {...props} />;
    case 'quiz':
      return <QuizGame {...props} />;
    default:
      return null;
  }
}
