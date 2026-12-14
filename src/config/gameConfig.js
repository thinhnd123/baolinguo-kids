export const GAME_CONFIG_STORAGE_KEY = 'baolinguo_kids_game_config_v1';

export const DEFAULT_GAME_CONFIG = {
  questionLimits: {
    listen: 10,
    typing: 10,
    matching: 6,
    sentence: 8,
    tone: 10,
    whack: 10,
    conveyor: 10,
    word_guess: 10,
    line_connect: 8,
    fill_blank: 8,
    spot_error: 8,
    olympia: 10,
    magic_wheel: 8,
    picture_guess: 8,
    radical_radar: 8,
    pinyin_cipher: 8,
    tone_tug: 10,
    category_blitz: 8,
    homophone_trap: 8,
  },
  presetOptions: [5, 10, 15, 20, 30, 50, 100],
  allowRepeatIfShort: true,
};

export function loadGameConfig() {
  if (typeof window === 'undefined') return DEFAULT_GAME_CONFIG;
  try {
    const raw = window.localStorage.getItem(GAME_CONFIG_STORAGE_KEY);
    if (!raw) return DEFAULT_GAME_CONFIG;
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_GAME_CONFIG,
      ...parsed,
      questionLimits: {
        ...DEFAULT_GAME_CONFIG.questionLimits,
        ...(parsed?.questionLimits || {}),
      },
    };
  } catch {
    return DEFAULT_GAME_CONFIG;
  }
}