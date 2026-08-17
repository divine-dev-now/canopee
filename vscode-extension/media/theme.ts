export type ThemeName = 'dark' | 'light';

export interface ThemeColors {
  bgApp: string;
  bgPanel: string;
  bgTitlebar: string;
  bgActivitybar: string;
  bgRaised: string;
  bgInput: string;
  border: string;
  borderInput: string;
  bgHover: string;
  textPrimary: string;
  textMuted: string;
  textSecondary: string;
  textTertiary: string;
  iconActive: string;
  accentText: string;
}

// Palette carried over verbatim from the Claude Design prototype
// (project/VSCode Extension.dc.html) so the extension matches it exactly.
export const THEMES: Record<ThemeName, ThemeColors> = {
  dark: {
    bgApp: '#1e1e1e', bgPanel: '#252526', bgTitlebar: '#323233', bgActivitybar: '#333333',
    bgRaised: '#2d2d2d', bgInput: '#3c3c3c', border: '#333333', borderInput: '#4a4a4a',
    bgHover: '#37373d', textPrimary: '#e6e6e6', textMuted: '#c5c5c5', textSecondary: '#8a8a8a',
    textTertiary: '#6a6a6a', iconActive: '#ffffff', accentText: '#A8D5BA'
  },
  light: {
    bgApp: '#ffffff', bgPanel: '#f3f3f3', bgTitlebar: '#dddddd', bgActivitybar: '#ececec',
    bgRaised: '#e8e8e8', bgInput: '#ffffff', border: '#e0e0e0', borderInput: '#cecece',
    bgHover: '#e2e2e2', textPrimary: '#3b3b3b', textMuted: '#4a4a4a', textSecondary: '#6f6f6f',
    textTertiary: '#9a9a9a', iconActive: '#1a1a1a', accentText: '#1F513A'
  }
};

export const ACCENT = '#1F513A';
export const ACCENT_SOFT = '#A8D5BA';

export const PRIO_COLORS: Record<string, { bg: string; color: string }> = {
  Haute: { bg: '#4b2626', color: '#e39a9a' },
  Moyenne: { bg: '#4b3f1f', color: '#e0c27a' },
  Basse: { bg: '#1f3d2c', color: '#8fd3a8' }
};

// RG17 : statut du ticket de retour développeur (ressource fusionnée avec le web-app).
export const STATUT_COLORS: Record<string, { bg: string; color: string }> = {
  'Signalé': { bg: '#33383d', color: '#c5c5c5' },
  'En analyse': { bg: '#1f3550', color: '#9ab8e0' },
  'En correction': { bg: '#1f3d2c', color: '#8fd3a8' },
  'À tester': { bg: '#3a2f4d', color: '#c7a8e0' },
  'Validé': { bg: '#1f513a', color: '#A8D5BA' }
};

export function themeCssVars(theme: ThemeName): string {
  const t = THEMES[theme];
  return `--vsc-bg-app:${t.bgApp};--vsc-bg-panel:${t.bgPanel};--vsc-bg-titlebar:${t.bgTitlebar};` +
    `--vsc-bg-activitybar:${t.bgActivitybar};--vsc-bg-raised:${t.bgRaised};--vsc-bg-input:${t.bgInput};` +
    `--vsc-border:${t.border};--vsc-border-input:${t.borderInput};--vsc-bg-hover:${t.bgHover};` +
    `--vsc-text-primary:${t.textPrimary};--vsc-text-muted:${t.textMuted};--vsc-text-secondary:${t.textSecondary};` +
    `--vsc-text-tertiary:${t.textTertiary};--vsc-accent-text:${t.accentText};`;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
