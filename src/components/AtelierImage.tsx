import React, { useState } from 'react';
import { BrandLogo } from './BrandLogo';

interface AtelierImageProps {
  src: string;
  alt: string;
  className?: string;
}

export const AtelierImage: React.FC<AtelierImageProps> = ({ src, alt, className = '' }) => {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-surface-container-low via-primary-container/40 to-surface-container text-on-surface-variant p-6 text-center ${className}`}
      >
        <BrandLogo size="lg" surface="light" className="mb-2 opacity-80" alt="" />
        <span className="font-headline text-body-md text-on-surface">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};
