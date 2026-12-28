import React, { useState } from 'react';

const MAKER_LOGO_SRC =
  '/assets/aistudio/Gemini_Generated_Image_vrhpfvvrhpfvvrhp_7f53ccfa.jpeg';

export interface MakerBrandLogoProps {
  /** Compact fits browser top bars; editor matches the tall embossed stage tabs */
  size?: 'browser' | 'editor';
  className?: string;
}

/**
 * Upper-left Maker brand crest using the custom compass-and-storybook logo,
 * color-adapted to match the app's pine-forest (#13261B) & sunlit gold (#F3C454) palette
 * across both light and dark modes.
 */
export const MakerBrandLogo: React.FC<MakerBrandLogoProps> = ({
  size = 'browser',
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  const dims =
    size === 'editor'
      ? 'h-[52px] w-[72px] sm:h-[64px] sm:w-[88px] lg:h-[70px] lg:w-[96px] rounded-2xl'
      : 'h-12 w-[68px] sm:h-14 sm:w-[80px] rounded-2xl';

  return (
    <div
      className={`relative overflow-hidden shrink-0 select-none bg-[#161A17] border-2 border-[#BAC4BB] dark:border-[#2C352F] shadow-[inset_0_1px_0_rgba(222,195,126,0.28),0_3px_0_rgba(0,0,0,0.42)] ${dims} ${className}`}
    >
      {!imgFailed ? (
        <>
          <img
            src={MAKER_LOGO_SRC}
            alt="Maker"
            referrerPolicy="no-referrer"
            draggable={false}
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover object-center scale-[1.32] brightness-[1.06] contrast-[1.04] saturate-[0.88] pointer-events-none"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-[inherit] ring-1 ring-inset ring-[#DEC37E]/25 bg-[radial-gradient(ellipse_at_center,transparent_58%,rgba(14,17,15,0.48)_100%)]"
          />
        </>
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center bg-[#161A17] text-[#DEC37E] font-display font-black tracking-wider text-xs">
          <span>MAKER</span>
        </div>
      )}
    </div>
  );
};
