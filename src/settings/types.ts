export type {
  AmbienceId,
  FontDef,
  FontId,
  InkId,
  OrnamentId,
  Paper,
  PaperId,
  Settings,
} from './defaults';
export {
  AMBIENCE_IDS,
  DEFAULT_SETTINGS,
  FONT_IDS,
  FONTS,
  INK_IDS,
  INKS,
  LIMITS,
  ORNAMENT_IDS,
  PAPERS,
  PAPER_IDS,
  SIZE_STEPS,
  lineHeightFor,
  sanitizeSettings,
} from './defaults';

import type { Settings } from './defaults';

/** Partial update handed to the settings reducer. */
export type SettingsPatch = Partial<Settings>;
