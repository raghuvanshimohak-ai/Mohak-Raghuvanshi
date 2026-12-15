import React from 'react';

interface RoomieLogoProps {
  variant?: 'header' | 'hero' | 'auth' | 'footer' | 'mark';
  showTagline?: boolean;
  className?: string;
}

/**
 * Custom vector brand mark and wordmark for roomie!
 * Features the dual-roommate coral (#F95738) and teal (#009E8E) house-R emblem,
 * amber map pin (#F7B500), and midnight-navy (#0D1B2A) interlocked-oo wordmark.
 */
export const RoomieMark: React.FC<{ className?: string }> = ({ className = 'w-9 h-9' }) => (
  <svg
    viewBox="0 0 120 120"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    {/* Left roommate head (coral-orange) */}
    <circle cx="31" cy="24" r="10.5" fill="#F95738" />
    {/* Right roommate head (teal) */}
    <circle cx="88" cy="24" r="10.5" fill="#009E8E" />

    {/* Backpack on left roommate's back */}
    <path
      d="M20 42C14.5 42 11 46 11 52V67C11 72.5 14.5 76 20 76H24V42H20Z"
      fill="#F95738"
    />

    {/* Left roommate body + arm reaching up-right to form roof */}
    <path
      d="M24 55C24 44.5 30 39 39 32.5L56 20.5C60.5 17.5 65.5 18 68.5 22C71.5 25.5 70.5 30.5 66 33.5L43 49.5C40.5 51.3 39 54 39 57.5V104H24V55Z"
      fill="#F95738"
    />

    {/* Small open house door silhouette on left interior wall */}
    <path
      d="M45 55L55 59.5V82L45 86.5V55Z"
      fill="#F95738"
    />
    <circle cx="51.8" cy="70.8" r="1.4" fill="#FFFFFF" />

    {/* Right roommate body forming the curved R roof, bowl, and right leg (teal) */}
    <path
      d="M52 24.5C55.5 21 61 21 65 24L89 40.5C98 46.8 102 54.5 102 63.5C102 74.5 95.5 82.8 85 86L105 104H84L65 86H57.5V72.5H75C82.2 72.5 86.5 68.8 86.5 63.2C86.5 58.6 83.8 54.8 78.5 51.2L53.5 34C49.8 31.4 49 27.5 52 24.5Z"
      fill="#009E8E"
    />

    {/* Warm amber location pin nestled inside the lower arch */}
    <path
      d="M59 77C51.8 77 46 82.6 46 89.6C46 97.8 56.3 107.6 58.1 109.2C58.6 109.7 59.4 109.7 59.9 109.2C61.7 107.6 72 97.8 72 89.6C72 82.6 66.2 77 59 77Z"
      fill="#F7B500"
    />
    <circle cx="59" cy="89.5" r="4.6" fill="#FFFFFF" />
  </svg>
);

export const RoomieWordmark: React.FC<{ className?: string }> = ({ className = 'h-7' }) => (
  <svg
    viewBox="0 0 264 76"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    role="img"
    aria-label="roomie!"
  >
    {/* r */}
    <path
      d="M8 23H19.5V30.5C22.2 25.2 26.8 22.2 33 22.2H35.5V34H32C24.2 34 20 38.2 20 46.5V66H8V23Z"
      fill="#0D1B2A"
    />

    {/* Interlocked infinity-style oo */}
    <path
      d="M61.5 22C71.5 22 79 27.6 82.5 36.2L84.8 41.8C87.2 47.7 91.8 51.2 98 51.2C105.6 51.2 111.2 45.8 111.2 38.2C111.2 30.6 105.6 25.2 98 25.2C93.2 25.2 89.2 27.4 86.7 31.2L79.6 22.5C84.2 17.5 90.6 14.5 98.4 14.5C112.2 14.5 123 24.4 123 38.2C123 52 112.2 61.9 98.4 61.9C88.2 61.9 80.5 56.2 76.8 47.4L74.5 41.8C72.1 35.9 67.6 32.5 61.5 32.5C53.9 32.5 48.3 37.9 48.3 45.5C48.3 53.1 53.9 58.5 61.5 58.5C66.3 58.5 70.3 56.3 72.8 52.5L79.9 61.2C75.3 66.2 68.9 69.2 61.1 69.2C47.3 69.2 36.5 59.3 36.5 45.5C36.5 31.7 47.3 22 61.5 22Z"
      fill="#0D1B2A"
      transform="translate(0, 3.5) scale(0.95)"
    />

    {/* m */}
    <path
      d="M126 23H137.5V29C140.4 24.4 145.5 22 151.8 22C158.1 22 162.8 24.5 165.4 29.4C168.9 24.4 174.4 22 181 22C191.5 22 198.2 28.8 198.2 40.5V66H186.2V42.4C186.2 35.8 182.8 32.2 177.2 32.2C171.7 32.2 168 35.9 168 42.4V66H156V42.4C156 35.8 152.6 32.2 147 32.2C141.5 32.2 138 35.9 138 42.4V66H126V23Z"
      fill="#0D1B2A"
    />

    {/* i */}
    <circle cx="212.5" cy="11.5" r="6.2" fill="#0D1B2A" />
    <rect x="206.5" y="23" width="12" height="43" rx="1.5" fill="#0D1B2A" />

    {/* e */}
    <path
      d="M244.5 22C256.8 22 264 30.8 264 43.2V47.2H235.5C236.6 53.3 241.3 56.8 247.8 56.8C252.5 56.8 256.1 54.9 258.6 51.9L264.8 58.8C260.4 64 254.2 67 246.8 67C233 67 223.8 57.6 223.8 44.5C223.8 31.3 232.8 22 244.5 22ZM235.6 39.2H252.6C251.9 34 248.6 31.1 244.3 31.1C239.7 31.1 236.6 34 235.6 39.2Z"
      fill="#0D1B2A"
      transform="translate(-4, 0) scale(0.95, 1)"
    />
  </svg>
);

export const RoomieLogo: React.FC<RoomieLogoProps> = ({
  variant = 'header',
  showTagline = false,
  className = '',
}) => {
  if (variant === 'mark') {
    return <RoomieMark className={className || 'w-10 h-10'} />;
  }

  if (variant === 'header') {
    return (
      <span className={`inline-flex items-center gap-2 shrink-0 select-none ${className}`}>
        <RoomieMark className="w-8 h-8 shrink-0" />
        <span className="inline-flex items-baseline font-display font-extrabold tracking-tight text-[#0D1B2A] text-[22px] leading-none">
          <span>r</span>
          <span className="-mx-[0.5px] tracking-[-0.08em]">oo</span>
          <span>mie</span>
          <span className="inline-flex flex-col items-center ml-[1px] translate-y-[1px]">
            <span className="w-[4.5px] h-[12px] bg-[#0D1B2A] rounded-[1px]" />
            <svg className="w-[7px] h-[9px] mt-[1.5px]" viewBox="0 0 14 18" fill="none" aria-hidden="true">
              <path
                d="M7 0C3.13 0 0 3.13 0 7C0 11.7 5.7 16.6 6.55 17.3C6.81 17.52 7.19 17.52 7.45 17.3C8.3 16.6 14 11.7 14 7C14 3.13 10.87 0 7 0Z"
                fill="#0D1B2A"
              />
              <circle cx="7" cy="6.6" r="2.4" fill="#FFFFFF" />
            </svg>
          </span>
        </span>
      </span>
    );
  }

  if (variant === 'footer') {
    return (
      <span className={`inline-flex items-center gap-2 shrink-0 select-none ${className}`}>
        <RoomieMark className="w-6 h-6 shrink-0" />
        <span className="font-display font-extrabold tracking-tight text-[#0D1B2A] text-base leading-none">
          roomie!
        </span>
      </span>
    );
  }

  // Hero or Auth prominent centerpiece lockup
  const isHero = variant === 'hero';
  return (
    <div className={`inline-flex items-center ${isHero ? 'gap-4 sm:gap-5' : 'gap-3.5'} select-none ${className}`}>
      <RoomieMark className={isHero ? 'w-14 h-14 sm:w-16 sm:h-16 shrink-0' : 'w-12 h-12 shrink-0'} />
      <div className="flex flex-col">
        <div
          className={`inline-flex items-baseline font-display font-extrabold tracking-tight text-[#0D1B2A] leading-none ${
            isHero ? 'text-4xl sm:text-5xl' : 'text-3xl'
          }`}
        >
          <span>r</span>
          <span className="tracking-[-0.09em] -mx-[1px]">oo</span>
          <span>mie</span>
          <span className="inline-flex flex-col items-center ml-[2px] translate-y-[2px]">
            <span
              className={`${
                isHero ? 'w-[7px] h-[22px] sm:h-[26px]' : 'w-[5.5px] h-[17px]'
              } bg-[#0D1B2A] rounded-[1.5px]`}
            />
            <svg
              className={isHero ? 'w-[11px] h-[14px] mt-[2px]' : 'w-[9px] h-[11px] mt-[1.5px]'}
              viewBox="0 0 14 18"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M7 0C3.13 0 0 3.13 0 7C0 11.7 5.7 16.6 6.55 17.3C6.81 17.52 7.19 17.52 7.45 17.3C8.3 16.6 14 11.7 14 7C14 3.13 10.87 0 7 0Z"
                fill="#0D1B2A"
              />
              <circle cx="7" cy="6.6" r="2.4" fill="#FFFFFF" />
            </svg>
          </span>
        </div>
        {showTagline && (
          <span
            className={`${
              isHero ? 'text-[11px] sm:text-xs mt-1.5' : 'text-[10px] mt-1'
            } font-medium tracking-[0.12em] text-slate-600`}
          >
            SMART ROOMMATE MATCHING · FOR STUDENTS &amp; INTERNS
          </span>
        )}
      </div>
    </div>
  );
};
