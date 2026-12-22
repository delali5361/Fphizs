import React from 'react';

interface BrandWatermarkProps {
  className?: string;
  intensity?: 'subtle' | 'soft';
}

export const BrandWatermark: React.FC<BrandWatermarkProps> = ({
  className = '',
  intensity = 'subtle',
}) => {
  const opacityBlurClass =
    intensity === 'soft'
      ? 'opacity-[0.16] sm:opacity-[0.18] blur-[1.5px]'
      : 'opacity-[0.12] sm:opacity-[0.14] blur-[2px]';

  return (
    <div
      aria-hidden="true"
      className={`fixed inset-0 pointer-events-none select-none overflow-hidden z-0 ${className}`}
    >
      <div
        className={`w-full h-full bg-[url('/assets/aistudio/Fphiz_s_Drip_Luxury_Monogram_6de0f7e6.png')] bg-repeat bg-top [background-size:150px_150px] sm:[background-size:190px_190px] lg:[background-size:220px_220px] mix-blend-multiply ${opacityBlurClass}`}
      />
    </div>
  );
};
