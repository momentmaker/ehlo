export const UNDO_SECONDS = 5;

const GMAIL = 0;
const ENTRIES = 3;

export type Phase = 'writing' | 'counting' | 'sent';

export interface DemoState {
  // Which From entry is chosen. An index, so that it survives a change of domain.
  selected: number;
  phase: Phase;
  remaining: number;
  sends: number;
}

export type DemoEvent =
  | { type: 'choose'; index: number }
  | { type: 'send' }
  | { type: 'tick' }
  | { type: 'cancel' }
  | { type: 'again' };

export function startState(): DemoState {
  return { selected: 1, phase: 'writing', remaining: 0, sends: 0 };
}

function sent(state: DemoState): DemoState {
  return { ...state, phase: 'sent', remaining: 0, sends: state.sends + 1 };
}

export function step(state: DemoState, event: DemoEvent): DemoState {
  if (state.phase === 'writing') {
    if (event.type === 'choose' && event.index >= 0 && event.index < ENTRIES)
      return { ...state, selected: event.index };
    if (event.type === 'send')
      return state.selected === GMAIL
        ? sent(state)
        : { ...state, phase: 'counting', remaining: UNDO_SECONDS };
    return state;
  }
  if (state.phase === 'counting') {
    if (event.type === 'cancel') return { ...state, phase: 'writing', remaining: 0 };
    if (event.type === 'tick')
      return state.remaining > 1 ? { ...state, remaining: state.remaining - 1 } : sent(state);
    return state;
  }
  const writing: DemoState = { ...state, phase: 'writing' };
  if (event.type === 'again') return writing;
  // A sent message needs no "Send again" first: choosing or sending simply goes on.
  const next = step(writing, event);
  return next === writing ? state : next;
}
