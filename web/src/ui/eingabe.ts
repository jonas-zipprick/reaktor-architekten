/** Hinweise, damit Chrome Textfelder nicht als Name, Adresse oder Login speichert. */
export const OHNE_SPEICHERN = {
  autoComplete: 'off',
  autoCorrect: 'off',
  autoCapitalize: 'off',
  spellCheck: false,
  'data-lpignore': 'true',
  'data-1p-ignore': 'true',
  'data-form-type': 'other',
} as const
