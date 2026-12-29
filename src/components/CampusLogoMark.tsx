import { useTheme } from '../context/ThemeContext.tsx';

/**
 * Clean geometric Campus AI brand emblem rendered with inline SVG
 * so it adapts automatically to the active visit's dynamic gradient palette.
 */
export function CampusLogoMark({ size = 60 }: { size?: number }) {
  const { theme } = useTheme();
  const gradId = `campus-logo-grad-${theme.id}`;

  return (
    <div
      className="relative inline-flex items-center justify-center rounded-2xl float-slow select-none"
      style={{
        width: size,
        height: size,
        background: `linear-gradient(145deg, ${theme.accentSoft} 0%, transparent 100%)`,
        border: `1px solid ${theme.surfaceBorderStrong}`,
        boxShadow: `inset 0 1px 0 rgba(255,255,255,0.22), 0 16px 36px -14px ${theme.orb1}`,
      }}
      aria-hidden="true"
    >
      <svg
        width={Math.round(size * 0.58)}
        height={Math.round(size * 0.58)}
        viewBox="0 0 40 40"
        fill="none"
      >
        <defs>
          <linearGradient id={gradId} x1="4" y1="4" x2="36" y2="36" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={theme.accent1} />
            <stop offset="52%" stopColor={theme.accent2} />
            <stop offset="100%" stopColor={theme.accent3} />
          </linearGradient>
        </defs>
        <path
          d="M20 4L34 12V28L20 36L6 28V12L20 4Z"
          stroke={`url(#${gradId})`}
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <path
          d="M20 11L28 26H12L20 11Z"
          fill={`url(#${gradId})`}
          fillOpacity="0.22"
          stroke={`url(#${gradId})`}
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <circle cx="20" cy="21" r="2.6" fill={`url(#${gradId})`} />
      </svg>
    </div>
  );
}
