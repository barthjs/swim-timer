import type { ShortcutMap } from '@/lib/editor/shortcuts';

/**
 * The keyboard shortcuts of the layout editor beside those every editor offers.
 * Tab steps through the lanes while no control has the focus, see useEditorWorkspace.
 */
export const LAYOUT_EDITOR_SHORTCUTS = {
  nextLane: ['tab'],
  previousLane: ['shift', 'tab'],
  laneTool: ['m'],
  copyProperties: ['meta', 'alt', 'c'],
  pasteProperties: ['meta', 'alt', 'v'],
  documentSetup: ['meta', 'alt', 'p'],
  remove: ['delete'],
  removeAlternative: ['backspace'],
  lock: ['l'],
  align: ['a'],
} as const satisfies ShortcutMap;

export type LayoutEditorShortcut = keyof typeof LAYOUT_EDITOR_SHORTCUTS;
