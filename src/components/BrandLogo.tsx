import React from 'react';

export const BRAND_LOGO_SRC = '/assets/aistudio/Fphiz_s_Drip_Luxury_Monogram_6de0f7e6.png';

interface BrandLogoProps {
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  surface?: 'light' | 'dark';
  className?: string;
  alt?: string;
}

const SIZE_CLASSES: Record<NonNullable<BrandLogoProps['size']>, string> = {
  xs: 'w-7 h-7',
  sm: 'w-9 h-9 sm:w-10 sm:h-10',
  md: 'w-11 h-11 sm:w-12 sm:h-12',
  lg: 'w-16 h-16',
  xl: 'w-24 h-24',
};

export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 'sm',
  surface = 'light',
  className = '',
  alt = "Fphiz's Drip logo",
}) => {
  if (surface === 'dark') {
    return (
      <span
        className={`inline-flex items-center justify-center rounded-md bg-white/95 p-0.5 border border-accent/30 shadow-sm shrink-0 overflow-hidden ${SIZE_CLASSES[size]} ${className}`}
      >
        <img
          src={BRAND_LOGO_SRC}
          alt={alt}
          className="w-full h-full object-contain"
        />
      </span>
    );
  }

  return (
    <img
      src={BRAND_LOGO_SRC}
      alt={alt}
      className={`object-contain mix-blend-multiply shrink-0 ${SIZE_CLASSES[size]} ${className}`}
    />
  );
};
