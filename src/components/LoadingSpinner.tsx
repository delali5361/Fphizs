import React from 'react';

interface LoadingSpinnerProps {
  size?: 'sm' | 'md' | 'lg';
  tone?: 'primary' | 'light';
  label?: string;
  fullPanel?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'w-4 h-4 border-2',
  md: 'w-7 h-7 border-2',
  lg: 'w-10 h-10 border-[3px]',
};

const TONE_CLASSES: Record<'primary' | 'light', string> = {
  primary: 'border-primary/25 border-t-primary',
  light: 'border-white/30 border-t-white',
};

export const LoadingSpinner: React.FC<LoadingSpinnerProps> = ({
  size = 'md',
  tone = 'primary',
  label,
  fullPanel = false,
  className = '',
}) => {
  const ring = (
    <span
      role="status"
      aria-label={label || 'Loading'}
      className={`inline-block rounded-full animate-spin shrink-0 ${SIZE_CLASSES[size]} ${TONE_CLASSES[tone]} ${className}`}
    />
  );

  if (fullPanel) {
    return (
      <div className="bg-surface border border-outline-variant p-gutter-xl sm:p-section-md flex flex-col items-center justify-center gap-gutter-sm text-center">
        {ring}
        {label && (
          <p className="font-label text-label-md uppercase tracking-widest text-on-surface-variant">
            {label}
          </p>
        )}
      </div>
    );
  }

  if (label) {
    return (
      <span className="inline-flex items-center justify-center gap-gutter-xs">
        {ring}
        <span>{label}</span>
      </span>
    );
  }

  return ring;
};
