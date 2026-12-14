import { button } from '../../../src/ui/dom';
import { whileSeen } from '../motion';
import { createPlayer, type Clock } from './autoplay';
import type { Demo } from './view';

// Effect 2. The demo shows what it does until the visitor wants it for themselves.
export function stageDemo(
  figure: HTMLElement,
  demo: Demo,
  options: { alive: boolean; clock: Clock },
): void {
  const window = figure.querySelector<HTMLElement>('.compose-window');
  if (!options.alive || window === null) return;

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
    if (acting || player.status() === 'stopped') return;
    player.stop();
    control.remove();
  }
  for (const type of ['pointerdown', 'keydown', 'focusin'])
    window.addEventListener(type, leaveToVisitor);

  whileSeen(window, (now) => {
    visible = now;
    if (visible && wanted) player.play();
    else player.pause();
  });
}
