// Maps a keyboard event to a phone key understood by createPhone().press(), or null.
// Digits, '*' and '#' are the keypad; arrows / WASD are direction intents; Enter is the Navi key,
// Escape / Backspace is C, Space is the keypad centre key '5' (Tetris hard drop), P pauses.
export function keyFromKeyboardEvent(event) {
  if (event.ctrlKey || event.metaKey || event.altKey) return null;

  switch (event.key) {
    case 'ArrowUp':
    case 'w':
    case 'W':
      return 'up';
    case 'ArrowDown':
    case 's':
    case 'S':
      return 'down';
    case 'ArrowLeft':
    case 'a':
    case 'A':
      return 'left';
    case 'ArrowRight':
    case 'd':
    case 'D':
      return 'right';
    case 'Enter':
      return 'select';
    case 'Escape':
    case 'Backspace':
      return 'back';
    case ' ':
      return '5';
    case 'p':
    case 'P':
      return 'pause';
    default:
      return /^[0-9*#]$/.test(event.key ?? '') ? event.key : null;
  }
}
