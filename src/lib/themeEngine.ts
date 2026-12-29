export type ThemeMode = 'dark' | 'light';
export type ThemePattern = 'grid' | 'dots' | 'diagonal' | 'aurora' | 'rings' | 'mesh';

export interface CampusTheme {
  id: string;
  name: string;
  mode: ThemeMode;
  pattern: ThemePattern;
  bg: string;
  bgElevated: string;
  surface: string;
  surfaceHover: string;
  surfaceBorder: string;
  surfaceBorderStrong: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  accent1: string;
  accent2: string;
  accent3: string;
  accentText: string;
  accentSoft: string;
  headerBg: string;
  sidebarBg: string;
  inputBg: string;
  inputBorder: string;
  orb1: string;
  orb2: string;
  orb3: string;
  particle1: string;
  particle2: string;
  lineColor: string;
  patternColor1: string;
  patternColor2: string;
  titleGradient: string;
  primaryGradient: string;
  primaryGradientHover: string;
  glowShadow: string;
  scrollbarTrack: string;
  scrollbarThumb: string;
  orbLayout: 0 | 1 | 2 | 3;
}

const SESSION_KEY = 'campus_ai_active_theme';
const LAST_KEY = 'campus_ai_last_theme';

interface PaletteSeed {
  id: string;
  name: string;
  mode: ThemeMode;
  pattern: ThemePattern;
  bg: string;
  bgElevated: string;
  a1: string;
  a2: string;
  a3: string;
  accentText: string;
  orbLayout: 0 | 1 | 2 | 3;
  particle1: string;
  particle2: string;
  lineColor: string;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = parseInt(full, 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function buildTheme(seed: PaletteSeed): CampusTheme {
  const isDark = seed.mode === 'dark';

  return {
    id: seed.id,
    name: seed.name,
    mode: seed.mode,
    pattern: seed.pattern,
    bg: seed.bg,
    bgElevated: seed.bgElevated,
    surface: isDark
      ? `linear-gradient(155deg, ${hexToRgba(seed.bgElevated, 0.80)} 0%, ${hexToRgba(seed.bg, 0.72)} 100%)`
      : `linear-gradient(155deg, rgba(255, 255, 255, 0.86) 0%, ${hexToRgba(seed.bgElevated, 0.76)} 100%)`,
    surfaceHover: isDark
      ? `linear-gradient(155deg, ${hexToRgba(seed.bgElevated, 0.90)} 0%, ${hexToRgba(seed.bg, 0.82)} 100%)`
      : `linear-gradient(155deg, rgba(255, 255, 255, 0.95) 0%, ${hexToRgba(seed.bgElevated, 0.88)} 100%)`,
    surfaceBorder: isDark ? hexToRgba(seed.a1, 0.20) : hexToRgba(seed.a1, 0.22),
    surfaceBorderStrong: isDark ? hexToRgba(seed.a1, 0.48) : hexToRgba(seed.a1, 0.45),
    textPrimary: isDark ? '#F6F9FC' : '#0F172A',
    textSecondary: isDark ? '#CBD5E1' : '#334155',
    textMuted: isDark ? '#94A3B8' : '#64748B',
    accent1: seed.a1,
    accent2: seed.a2,
    accent3: seed.a3,
    accentText: seed.accentText,
    accentSoft: isDark ? hexToRgba(seed.a1, 0.16) : hexToRgba(seed.a1, 0.11),
    headerBg: isDark ? hexToRgba(seed.bg, 0.78) : 'rgba(255, 255, 255, 0.80)',
    sidebarBg: isDark ? hexToRgba(seed.bgElevated, 0.86) : 'rgba(255, 255, 255, 0.86)',
    inputBg: isDark ? hexToRgba(seed.bg, 0.82) : 'rgba(255, 255, 255, 0.92)',
    inputBorder: isDark ? hexToRgba(seed.a1, 0.28) : hexToRgba(seed.a1, 0.28),
    orb1: hexToRgba(seed.a1, isDark ? 0.24 : 0.22),
    orb2: hexToRgba(seed.a2, isDark ? 0.20 : 0.19),
    orb3: hexToRgba(seed.a3, isDark ? 0.17 : 0.16),
    particle1: seed.particle1,
    particle2: seed.particle2,
    lineColor: seed.lineColor,
    patternColor1: hexToRgba(seed.a1, isDark ? 0.065 : 0.085),
    patternColor2: hexToRgba(seed.a2, isDark ? 0.045 : 0.065),
    titleGradient: isDark
      ? `linear-gradient(135deg, #FFFFFF 8%, ${seed.accentText} 48%, ${seed.a2} 76%, ${seed.a3} 100%)`
      : `linear-gradient(135deg, #0F172A 6%, ${seed.accentText} 48%, ${seed.a2} 84%, ${seed.a3} 100%)`,
    primaryGradient: `linear-gradient(135deg, ${seed.a1} 0%, ${seed.a2} 54%, ${seed.a3} 100%)`,
    primaryGradientHover: `linear-gradient(135deg, ${seed.a2} 0%, ${seed.a1} 52%, ${seed.a3} 100%)`,
    glowShadow: isDark
      ? `inset 0 1px 0 rgba(255,255,255,0.28), 0 12px 34px -8px ${hexToRgba(seed.a1, 0.48)}, 0 0 28px -10px ${hexToRgba(seed.a2, 0.40)}`
      : `inset 0 1px 0 rgba(255,255,255,0.34), 0 10px 26px -8px ${hexToRgba(seed.a1, 0.42)}, 0 0 22px -10px ${hexToRgba(seed.a2, 0.30)}`,
    scrollbarTrack: isDark ? seed.bg : seed.bgElevated,
    scrollbarThumb: hexToRgba(seed.a1, isDark ? 0.34 : 0.38),
    orbLayout: seed.orbLayout,
  };
}

/**
 * 32 carefully curated Campus AI visual identity themes (24 dark, 8 light).
 * Every palette preserves high legibility, balanced 60-30-10 surfaces, and brand recognition.
 */
export const CAMPUS_THEMES: CampusTheme[] = [
  // 1. Emerald & Deep Blue
  buildTheme({
    id: 'emerald-sapphire',
    name: 'Zumrad va Moviy',
    mode: 'dark',
    pattern: 'grid',
    bg: '#040B12',
    bgElevated: '#081822',
    a1: '#059669',
    a2: '#0284C7',
    a3: '#14B8A6',
    accentText: '#6EE7B7',
    orbLayout: 0,
    particle1: 'rgba(110, 231, 183, ',
    particle2: 'rgba(56, 189, 248, ',
    lineColor: 'rgba(16, 185, 129, ',
  }),
  // 2. Purple Galaxy & Electric Violet
  buildTheme({
    id: 'purple-galaxy',
    name: 'Binafsha Galaktika',
    mode: 'dark',
    pattern: 'rings',
    bg: '#090617',
    bgElevated: '#130D2E',
    a1: '#7C3AED',
    a2: '#A855F7',
    a3: '#EC4899',
    accentText: '#C4B5FD',
    orbLayout: 1,
    particle1: 'rgba(196, 181, 253, ',
    particle2: 'rgba(244, 114, 182, ',
    lineColor: 'rgba(168, 85, 247, ',
  }),
  // 3. Soft White & Sky Blue (Light)
  buildTheme({
    id: 'sky-crystal',
    name: 'Osmon Kristali',
    mode: 'light',
    pattern: 'dots',
    bg: '#F4F8FC',
    bgElevated: '#EBF3FA',
    a1: '#0284C7',
    a2: '#2563EB',
    a3: '#0EA5E9',
    accentText: '#0369A1',
    orbLayout: 2,
    particle1: 'rgba(2, 132, 199, ',
    particle2: 'rgba(37, 99, 235, ',
    lineColor: 'rgba(14, 165, 233, ',
  }),
  // 4. Midnight Navy & Cyan
  buildTheme({
    id: 'midnight-cyan',
    name: 'Tungi Moviy va Siyan',
    mode: 'dark',
    pattern: 'diagonal',
    bg: '#050A18',
    bgElevated: '#0B1630',
    a1: '#0891B2',
    a2: '#2563EB',
    a3: '#22D3EE',
    accentText: '#67E8F9',
    orbLayout: 3,
    particle1: 'rgba(103, 232, 249, ',
    particle2: 'rgba(96, 165, 250, ',
    lineColor: 'rgba(34, 211, 238, ',
  }),
  // 5. Aurora Green & Turquoise
  buildTheme({
    id: 'aurora-turquoise',
    name: 'Aurora Yashil',
    mode: 'dark',
    pattern: 'aurora',
    bg: '#040F10',
    bgElevated: '#082022',
    a1: '#10B981',
    a2: '#06B6D4',
    a3: '#34D399',
    accentText: '#5EEAD4',
    orbLayout: 0,
    particle1: 'rgba(94, 234, 212, ',
    particle2: 'rgba(52, 211, 153, ',
    lineColor: 'rgba(20, 184, 166, ',
  }),
  // 6. Sunset Orange & Pink
  buildTheme({
    id: 'sunset-rose',
    name: 'Quyosh Botishi',
    mode: 'dark',
    pattern: 'mesh',
    bg: '#14080C',
    bgElevated: '#241018',
    a1: '#EA580C',
    a2: '#E11D48',
    a3: '#F59E0B',
    accentText: '#FDBA74',
    orbLayout: 1,
    particle1: 'rgba(253, 186, 116, ',
    particle2: 'rgba(251, 113, 133, ',
    lineColor: 'rgba(249, 115, 22, ',
  }),
  // 7. Lavender & Silver (Light)
  buildTheme({
    id: 'lavender-silver',
    name: 'Lavanda va Kumush',
    mode: 'light',
    pattern: 'rings',
    bg: '#F7F6FC',
    bgElevated: '#ECEAF8',
    a1: '#6D28D9',
    a2: '#4F46E5',
    a3: '#8B5CF6',
    accentText: '#5B21B6',
    orbLayout: 2,
    particle1: 'rgba(109, 40, 217, ',
    particle2: 'rgba(79, 70, 229, ',
    lineColor: 'rgba(139, 92, 246, ',
  }),
  // 8. Dark Graphite & Electric Blue
  buildTheme({
    id: 'graphite-cobalt',
    name: 'Grafit va Kobalt',
    mode: 'dark',
    pattern: 'grid',
    bg: '#090B10',
    bgElevated: '#121722',
    a1: '#2563EB',
    a2: '#3B82F6',
    a3: '#06B6D4',
    accentText: '#93C5FD',
    orbLayout: 3,
    particle1: 'rgba(147, 197, 253, ',
    particle2: 'rgba(56, 189, 248, ',
    lineColor: 'rgba(59, 130, 246, ',
  }),
  // 9. Crystal White & Emerald (Light)
  buildTheme({
    id: 'pearl-emerald',
    name: 'Marvarid Zumrad',
    mode: 'light',
    pattern: 'grid',
    bg: '#F2FAF7',
    bgElevated: '#E5F4EE',
    a1: '#059669',
    a2: '#0D9488',
    a3: '#10B981',
    accentText: '#047857',
    orbLayout: 0,
    particle1: 'rgba(5, 150, 105, ',
    particle2: 'rgba(13, 148, 136, ',
    lineColor: 'rgba(16, 185, 129, ',
  }),
  // 10. Futuristic Indigo & Purple
  buildTheme({
    id: 'indigo-violet',
    name: 'Futuristik Indigo',
    mode: 'dark',
    pattern: 'diagonal',
    bg: '#07081C',
    bgElevated: '#101233',
    a1: '#4F46E5',
    a2: '#7C3AED',
    a3: '#38BDF8',
    accentText: '#A5B4FC',
    orbLayout: 1,
    particle1: 'rgba(165, 180, 252, ',
    particle2: 'rgba(196, 181, 253, ',
    lineColor: 'rgba(99, 102, 241, ',
  }),
  // 11. Arctic Ice & Cerulean (Light)
  buildTheme({
    id: 'arctic-ice',
    name: 'Arktika Muzi',
    mode: 'light',
    pattern: 'aurora',
    bg: '#F1F8FB',
    bgElevated: '#E4F1F7',
    a1: '#0891B2',
    a2: '#0284C7',
    a3: '#06B6D4',
    accentText: '#0E7490',
    orbLayout: 2,
    particle1: 'rgba(8, 145, 178, ',
    particle2: 'rgba(2, 132, 199, ',
    lineColor: 'rgba(6, 182, 212, ',
  }),
  // 12. Obsidian Jade & Gold
  buildTheme({
    id: 'obsidian-jade',
    name: 'Obsidian va Oltin',
    mode: 'dark',
    pattern: 'grid',
    bg: '#040908',
    bgElevated: '#081512',
    a1: '#059669',
    a2: '#0D9488',
    a3: '#D97706',
    accentText: '#6EE7B7',
    orbLayout: 0,
    particle1: 'rgba(110, 231, 183, ',
    particle2: 'rgba(252, 211, 77, ',
    lineColor: 'rgba(16, 185, 129, ',
  }),
  // 13. Deep Teal & Coral
  buildTheme({
    id: 'teal-coral',
    name: 'Chuqur Firuza va Marjon',
    mode: 'dark',
    pattern: 'rings',
    bg: '#051014',
    bgElevated: '#0A2026',
    a1: '#0D9488',
    a2: '#14B8A6',
    a3: '#F43F5E',
    accentText: '#5EEAD4',
    orbLayout: 3,
    particle1: 'rgba(94, 234, 212, ',
    particle2: 'rgba(251, 113, 133, ',
    lineColor: 'rgba(20, 184, 166, ',
  }),
  // 14. Cosmic Rose & Plum
  buildTheme({
    id: 'cosmic-plum',
    name: 'Kosmik Atirgul',
    mode: 'dark',
    pattern: 'aurora',
    bg: '#120714',
    bgElevated: '#210E25',
    a1: '#DB2777',
    a2: '#9333EA',
    a3: '#F472B6',
    accentText: '#F9A8D4',
    orbLayout: 1,
    particle1: 'rgba(249, 168, 212, ',
    particle2: 'rgba(192, 132, 252, ',
    lineColor: 'rgba(219, 39, 119, ',
  }),
  // 15. Nordic Slate & Glacial Blue (Light)
  buildTheme({
    id: 'nordic-slate',
    name: 'Skandinaviya Moviyi',
    mode: 'light',
    pattern: 'diagonal',
    bg: '#F4F6FA',
    bgElevated: '#E8EDF5',
    a1: '#334155',
    a2: '#0284C7',
    a3: '#2563EB',
    accentText: '#0F4C81',
    orbLayout: 2,
    particle1: 'rgba(51, 65, 85, ',
    particle2: 'rgba(2, 132, 199, ',
    lineColor: 'rgba(71, 85, 105, ',
  }),
  // 16. Forest Pine & Champagne
  buildTheme({
    id: 'forest-champagne',
    name: 'O‘rmon va Shampan',
    mode: 'dark',
    pattern: 'mesh',
    bg: '#060E09',
    bgElevated: '#0D1F14',
    a1: '#15803D',
    a2: '#10B981',
    a3: '#CA8A04',
    accentText: '#86EFAC',
    orbLayout: 0,
    particle1: 'rgba(134, 239, 172, ',
    particle2: 'rgba(250, 204, 21, ',
    lineColor: 'rgba(22, 163, 74, ',
  }),
  // 17. Ocean Abyss & Aqua
  buildTheme({
    id: 'ocean-abyss',
    name: 'Okean Tubi',
    mode: 'dark',
    pattern: 'aurora',
    bg: '#030C16',
    bgElevated: '#071B30',
    a1: '#0369A1',
    a2: '#06B6D4',
    a3: '#2DD4BF',
    accentText: '#7DD3FC',
    orbLayout: 2,
    particle1: 'rgba(125, 211, 252, ',
    particle2: 'rgba(45, 212, 191, ',
    lineColor: 'rgba(14, 165, 233, ',
  }),
  // 18. Royal Sapphire & Ice
  buildTheme({
    id: 'royal-sapphire',
    name: 'Qirollik Yoquti',
    mode: 'dark',
    pattern: 'dots',
    bg: '#060B1E',
    bgElevated: '#0D183B',
    a1: '#1D4ED8',
    a2: '#4F46E5',
    a3: '#38BDF8',
    accentText: '#93C5FD',
    orbLayout: 1,
    particle1: 'rgba(147, 197, 253, ',
    particle2: 'rgba(165, 180, 252, ',
    lineColor: 'rgba(59, 130, 246, ',
  }),
  // 19. Solar Copper & Dusk
  buildTheme({
    id: 'solar-dusk',
    name: 'Quyosh Mis',
    mode: 'dark',
    pattern: 'diagonal',
    bg: '#130A07',
    bgElevated: '#22120D',
    a1: '#C2410C',
    a2: '#D97706',
    a3: '#F59E0B',
    accentText: '#FCD34D',
    orbLayout: 3,
    particle1: 'rgba(252, 211, 77, ',
    particle2: 'rgba(251, 146, 60, ',
    lineColor: 'rgba(217, 119, 6, ',
  }),
  // 20. Porcelain Mint & Sage (Light)
  buildTheme({
    id: 'porcelain-mint',
    name: 'Chinni Yalpiz',
    mode: 'light',
    pattern: 'mesh',
    bg: '#F3FBF8',
    bgElevated: '#E5F5EF',
    a1: '#0D9488',
    a2: '#059669',
    a3: '#0284C7',
    accentText: '#0F766E',
    orbLayout: 1,
    particle1: 'rgba(13, 148, 136, ',
    particle2: 'rgba(5, 150, 105, ',
    lineColor: 'rgba(20, 184, 166, ',
  }),
  // 21. Volcanic Ash & Ember
  buildTheme({
    id: 'volcanic-ember',
    name: 'Vulkan Cho‘g‘i',
    mode: 'dark',
    pattern: 'dots',
    bg: '#0E0909',
    bgElevated: '#1C1212',
    a1: '#DC2626',
    a2: '#EA580C',
    a3: '#F59E0B',
    accentText: '#FCA5A5',
    orbLayout: 0,
    particle1: 'rgba(252, 165, 165, ',
    particle2: 'rgba(253, 186, 116, ',
    lineColor: 'rgba(220, 38, 38, ',
  }),
  // 22. Nebula Teal & Indigo
  buildTheme({
    id: 'nebula-indigo',
    name: 'Tumanlik Firuza',
    mode: 'dark',
    pattern: 'rings',
    bg: '#060A17',
    bgElevated: '#0C162E',
    a1: '#0D9488',
    a2: '#4F46E5',
    a3: '#22D3EE',
    accentText: '#67E8F9',
    orbLayout: 2,
    particle1: 'rgba(103, 232, 249, ',
    particle2: 'rgba(165, 180, 252, ',
    lineColor: 'rgba(20, 184, 166, ',
  }),
  // 23. Twilight Orchid & Amethyst
  buildTheme({
    id: 'twilight-orchid',
    name: 'Shafaq Orxideyasi',
    mode: 'dark',
    pattern: 'mesh',
    bg: '#0C0716',
    bgElevated: '#19102D',
    a1: '#9333EA',
    a2: '#C026D3',
    a3: '#6366F1',
    accentText: '#E879F9',
    orbLayout: 3,
    particle1: 'rgba(232, 121, 249, ',
    particle2: 'rgba(165, 180, 252, ',
    lineColor: 'rgba(192, 38, 211, ',
  }),
  // 24. Cloud Blue & Cobalt (Light)
  buildTheme({
    id: 'cloud-cobalt',
    name: 'Bulut Kobalt',
    mode: 'light',
    pattern: 'grid',
    bg: '#F3F6FD',
    bgElevated: '#E6ECFA',
    a1: '#1D4ED8',
    a2: '#4F46E5',
    a3: '#0284C7',
    accentText: '#1E40AF',
    orbLayout: 3,
    particle1: 'rgba(29, 78, 216, ',
    particle2: 'rgba(79, 70, 229, ',
    lineColor: 'rgba(37, 99, 235, ',
  }),
  // 25. Deep Bronze & Emerald
  buildTheme({
    id: 'bronze-emerald',
    name: 'Bronza va Zumrad',
    mode: 'dark',
    pattern: 'diagonal',
    bg: '#080C0A',
    bgElevated: '#121B16',
    a1: '#047857',
    a2: '#B45309',
    a3: '#10B981',
    accentText: '#FCD34D',
    orbLayout: 1,
    particle1: 'rgba(252, 211, 77, ',
    particle2: 'rgba(110, 231, 183, ',
    lineColor: 'rgba(180, 83, 9, ',
  }),
  // 26. Deep Space & Prism Blue
  buildTheme({
    id: 'deep-prism',
    name: 'Chuqur Kosmos',
    mode: 'dark',
    pattern: 'dots',
    bg: '#040610',
    bgElevated: '#0B1026',
    a1: '#3B82F6',
    a2: '#6366F1',
    a3: '#06B6D4',
    accentText: '#7DD3FC',
    orbLayout: 0,
    particle1: 'rgba(125, 211, 252, ',
    particle2: 'rgba(129, 140, 248, ',
    lineColor: 'rgba(99, 102, 241, ',
  }),
  // 27. Jade Palace & Cyan
  buildTheme({
    id: 'jade-cyan',
    name: 'Nefrit va Siyan',
    mode: 'dark',
    pattern: 'grid',
    bg: '#041010',
    bgElevated: '#082120',
    a1: '#059669',
    a2: '#0891B2',
    a3: '#2DD4BF',
    accentText: '#5EEAD4',
    orbLayout: 2,
    particle1: 'rgba(94, 234, 212, ',
    particle2: 'rgba(56, 189, 248, ',
    lineColor: 'rgba(16, 185, 129, ',
  }),
  // 28. Starlight Violet & Rose
  buildTheme({
    id: 'starlight-rose',
    name: 'Yulduzli Binafsha',
    mode: 'dark',
    pattern: 'rings',
    bg: '#0C0612',
    bgElevated: '#1A0E24',
    a1: '#7C3AED',
    a2: '#DB2777',
    a3: '#A78BFA',
    accentText: '#DDD6FE',
    orbLayout: 3,
    particle1: 'rgba(221, 214, 254, ',
    particle2: 'rgba(249, 168, 212, ',
    lineColor: 'rgba(167, 139, 250, ',
  }),
  // 29. Alabaster Indigo & Mist (Light)
  buildTheme({
    id: 'alabaster-indigo',
    name: 'Oqish Indigo',
    mode: 'light',
    pattern: 'dots',
    bg: '#F6F7FB',
    bgElevated: '#EAEDF7',
    a1: '#4338CA',
    a2: '#2563EB',
    a3: '#7C3AED',
    accentText: '#3730A3',
    orbLayout: 0,
    particle1: 'rgba(67, 56, 202, ',
    particle2: 'rgba(37, 99, 235, ',
    lineColor: 'rgba(79, 70, 229, ',
  }),
  // 30. Abyssal Marine & Mint
  buildTheme({
    id: 'abyssal-mint',
    name: 'Dengiz Yalpizi',
    mode: 'dark',
    pattern: 'aurora',
    bg: '#030E13',
    bgElevated: '#071E28',
    a1: '#0284C7',
    a2: '#10B981',
    a3: '#34D399',
    accentText: '#6EE7B7',
    orbLayout: 1,
    particle1: 'rgba(110, 231, 183, ',
    particle2: 'rgba(125, 211, 252, ',
    lineColor: 'rgba(2, 132, 199, ',
  }),
  // 31. Velvet Berry & Gold
  buildTheme({
    id: 'velvet-berry',
    name: 'Baxmal Rezavor va Oltin',
    mode: 'dark',
    pattern: 'mesh',
    bg: '#11060E',
    bgElevated: '#210D1B',
    a1: '#BE185D',
    a2: '#9333EA',
    a3: '#D97706',
    accentText: '#FBCFE8',
    orbLayout: 2,
    particle1: 'rgba(251, 207, 232, ',
    particle2: 'rgba(252, 211, 77, ',
    lineColor: 'rgba(190, 24, 93, ',
  }),
  // 32. Horizon Blue & Amber
  buildTheme({
    id: 'horizon-amber',
    name: 'Ufq Moviy va Qahrabo',
    mode: 'dark',
    pattern: 'diagonal',
    bg: '#050B14',
    bgElevated: '#0C182B',
    a1: '#0284C7',
    a2: '#4F46E5',
    a3: '#F59E0B',
    accentText: '#7DD3FC',
    orbLayout: 3,
    particle1: 'rgba(125, 211, 252, ',
    particle2: 'rgba(252, 211, 77, ',
    lineColor: 'rgba(56, 189, 248, ',
  }),
];

function pickRandomTheme(excludeId?: string | null): CampusTheme {
  const pool =
    excludeId && CAMPUS_THEMES.length > 1
      ? CAMPUS_THEMES.filter((theme) => theme.id !== excludeId)
      : CAMPUS_THEMES;
  const idx = Math.floor(Math.random() * pool.length);
  return pool[idx] || CAMPUS_THEMES[0];
}

function isReloadNavigation(): boolean {
  try {
    const entries = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
    if (entries.length > 0 && entries[0].type === 'reload') {
      return true;
    }
  } catch {
    // Fallback ignored
  }
  return false;
}

/**
 * Selects the theme for the current visit:
 * - On fresh tab/visit or page reload, picks a new random theme different from the previous one.
 * - Keeps the selected theme locked in sessionStorage across all pages and dashboard views.
 */
export function resolveSessionTheme(): CampusTheme {
  if (typeof window === 'undefined') return CAMPUS_THEMES[0];

  try {
    const existingId = window.sessionStorage.getItem(SESSION_KEY);
    const lastId = window.localStorage.getItem(LAST_KEY);
    const reloaded = isReloadNavigation();

    if (existingId && !reloaded) {
      const found = CAMPUS_THEMES.find((t) => t.id === existingId);
      if (found) return found;
    }

    const next = pickRandomTheme(existingId || lastId);
    window.sessionStorage.setItem(SESSION_KEY, next.id);
    window.localStorage.setItem(LAST_KEY, next.id);
    return next;
  } catch {
    return pickRandomTheme();
  }
}

export function applyThemeToDocument(theme: CampusTheme): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;

  root.dataset.themeId = theme.id;
  root.dataset.themeMode = theme.mode;
  root.dataset.themePattern = theme.pattern;

  if (theme.mode === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }

  const vars: Record<string, string> = {
    '--t-bg': theme.bg,
    '--t-bg-elevated': theme.bgElevated,
    '--t-surface': theme.surface,
    '--t-surface-hover': theme.surfaceHover,
    '--t-surface-border': theme.surfaceBorder,
    '--t-surface-border-strong': theme.surfaceBorderStrong,
    '--t-text': theme.textPrimary,
    '--t-text-secondary': theme.textSecondary,
    '--t-text-muted': theme.textMuted,
    '--t-accent-1': theme.accent1,
    '--t-accent-2': theme.accent2,
    '--t-accent-3': theme.accent3,
    '--t-accent-text': theme.accentText,
    '--t-accent-soft': theme.accentSoft,
    '--t-header-bg': theme.headerBg,
    '--t-sidebar-bg': theme.sidebarBg,
    '--t-input-bg': theme.inputBg,
    '--t-input-border': theme.inputBorder,
    '--t-orb-1': theme.orb1,
    '--t-orb-2': theme.orb2,
    '--t-orb-3': theme.orb3,
    '--t-pattern-1': theme.patternColor1,
    '--t-pattern-2': theme.patternColor2,
    '--t-title-gradient': theme.titleGradient,
    '--t-primary-gradient': theme.primaryGradient,
    '--t-primary-gradient-hover': theme.primaryGradientHover,
    '--t-glow-shadow': theme.glowShadow,
    '--t-scrollbar-track': theme.scrollbarTrack,
    '--t-scrollbar-thumb': theme.scrollbarThumb,
  };

  for (const [key, value] of Object.entries(vars)) {
    root.style.setProperty(key, value);
  }
}

export function initDynamicTheme(): CampusTheme {
  const theme = resolveSessionTheme();
  applyThemeToDocument(theme);
  return theme;
}
