// navigation.js
// The Back button and back swipe. While there's something to go back to, one
// extra history entry (the guard) sits on top; Back uses it up instead of
// leaving. On the bare main menu there's no guard, so Back leaves as normal.

const IN_A_TURN = ['playing', 'guessing', 'pin'];
const BETWEEN_TURNS = ['handoff', 'reveal'];

// What Back should do. Pure, so every screen can be tested.
export function backAction({ screen, dialog }) {
  if (dialog === 'pause') return 'resume';
  if (dialog) return 'close-dialog';
  if (IN_A_TURN.includes(screen) || BETWEEN_TURNS.includes(screen)) return 'pause';
  return screen === 'menu' ? 'exit' : 'back';
}

// where() -> { screen, dialog }; act(action) performs it.
export function createNavigation({ where, act, history = window.history, target = window }) {
  let guarded = !!history.state?.guard; // still there after a reload
  let removing = false;

  // Call whenever the screen or dialog changes.
  function refresh() {
    if (removing) return; // popstate will call back
    const wanted = backAction(where()) !== 'exit';
    // Browsers may skip entries added before anyone has touched the page.
    if (wanted && !guarded && navigator.userActivation?.hasBeenActive !== false) {
      history.pushState({ guard: true }, '');
      guarded = true;
    } else if (!wanted && guarded) {
      removing = true;
      history.back();
    }
  }

  target.addEventListener('popstate', () => {
    guarded = false;
    if (removing) removing = false;
    else {
      const action = backAction(where());
      if (action !== 'exit') act(action);
    }
    refresh();
  });

  // A game opened from a link starts without a tap, so the first one adds it.
  target.addEventListener('click', refresh);

  return { refresh };
}
