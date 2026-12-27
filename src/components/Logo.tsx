/** Le repère du coureur sur la carte : un point au centre de son radar. */
export const Logo = ({ size = 30 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 32 32" fill="none" stroke="currentColor" aria-hidden="true">
    <circle cx="16" cy="16" r="4.4" fill="currentColor" stroke="none" />
    <circle cx="16" cy="16" r="9.2" strokeWidth="2.4" strokeDasharray="19.3 9.6" strokeLinecap="round" transform="rotate(-62 16 16)" />
    <circle cx="16" cy="16" r="14.2" strokeWidth="1.5" strokeDasharray="1.6 2.86" opacity="0.7" />
  </svg>
);
