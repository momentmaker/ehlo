import { button } from '../../../src/ui/dom';
import { whileSeen } from '../motion';
import { createPlayer, type Clock } from './autoplay';
import type { Demo } from './view';

// Effect 2. The demo shows what it does until the visitor wants it for themselves. Returns
// what to call when a visitor has used the demo, wherever on the page they did it.
export function stageDemo(
  figure: HTMLElement,
  demo: Demo,
  options: { alive: boolean; clock: Clock },
): () => void {
  const window = figure.querySelector<HTMLElement>('.compose-window');
  if (!options.alive || window === null) return () => undefined;

  // The real overlay takes focus when the demo sends by itself. That focus is the demo's own
  // doing, not the visitor's, and must not end the playing.
  let acting = false;
  const player = createPlayer((event) => {
    acting = true;
    demo.dispatch(event, 'play');
    acting = false;
  }, options.clock);

  let wanted = true;
  let visible = false;
  const control = button(
    'Pause the demo',
    () => {
      wanted = !wanted;
      control.textContent = wanted ? 'Pause the demo' : 'Play the demo';
      if (wanted && visible) player.play();
      else player.pause();
    },
    'quiet',
  );
  control.classList.add('demo-pause');
  figure.append(control);

  function leaveToVisitor(): void {
    if (player.status() === 'stopped') return;
    player.stop();
    control.remove();
  }

  // A countdown the demo started itself keeps keys from the message, as it does in Gmail. The
  // visitor's first touch ends it, so that not even one Tab is held back. Listening in the
  // capture phase puts this ahead of the overlay's own listener.
  function firstTouch(): void {
    if (acting || player.status() === 'stopped') return;
    leaveToVisitor();
    demo.dispatch({ type: 'cancel' }, 'play');
  }
  for (const type of ['pointerdown', 'keydown', 'focusin'])
    window.addEventListener(type, firstTouch, true);

  whileSeen(window, (now) => {
    visible = now;
    if (visible && wanted) player.play();
    else player.pause();
  });

  // For a visitor who uses the demo from outside its window: the notice's own buttons.
  return leaveToVisitor;
}
