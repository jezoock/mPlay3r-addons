/**
 * The Settings window of mPlay3r, shared by the addons (inlined in their bundles).
 *
 * An addon registers its settings in the `settings` slot: versions of mPlay3r up to 0.2.0 accept this slot and never mount
 * it. As the registry serves every version, an addon has to keep its settings in its panel where `findSettings()` finds none.
 */

interface PlayerWithSettings extends HTMLElement {
  toggleSettings(tab?: 'general' | 'theme' | 'plugins' | 'store'): Promise<void>;
}

/** The player, if it has a Settings window. */
export function findSettings(playerTarget: string): PlayerWithSettings | null {
  const player = typeof document === 'undefined' ? null : document.querySelector<PlayerWithSettings>(playerTarget);
  return typeof player?.toggleSettings === 'function' ? player : null;
}

/** Makes `button` open the Settings window on the plugins. */
export function openSettingsWith(button: HTMLButtonElement, playerTarget: string): HTMLButtonElement {
  button.setAttribute('aria-haspopup', 'dialog');
  button.addEventListener('click', () => void findSettings(playerTarget)?.toggleSettings('plugins'));
  return button;
}

/** Replaces the content of `root`. The focus stays at the same place when it was inside: the window is used with a keyboard too. */
export function rebuild(root: HTMLElement, ...content: HTMLElement[]): void {
  const controls = () => Array.from(root.querySelectorAll<HTMLElement>('input, select, button'));
  const focused = controls().indexOf(document.activeElement as HTMLElement);
  root.replaceChildren(...content);
  if (focused >= 0) {
    const next = controls();
    next[Math.min(focused, next.length - 1)]?.focus();
  }
}
