import React from 'react';

export interface CapsuleActionCardProps {
  title: string;
  description: string;
  icon: string;
  surfaceToneClass: string;
  metadataBadge?: string | null;
  badgeToneClass?: string;
  onClick: () => void;
  testId?: string;
}

/**
 * Isolated cylindrical pill action card used strictly for the two Home Dashboard
 * primary actions: Scan Crop Leaf and 12-Month Farm Plan.
 */
export const CapsuleActionCard: React.FC<CapsuleActionCardProps> = ({
  title,
  description,
  icon,
  surfaceToneClass,
  metadataBadge,
  badgeToneClass = 'bg-white text-ink',
  onClick,
  testId
}) => {
  return (
    <button
      type="button"
      onClick={onClick}
      data-testid={testId}
      className={`w-full min-h-[96px] rounded-full border-[1.5px] border-ink shadow-sticker-sm px-4 py-3.5 sm:px-5 sm:py-4 flex items-center gap-3.5 text-left transition-all duration-150 hover:translate-y-[-1px] active:translate-y-0.5 active:scale-[0.99] focus:outline-none focus-visible:ring-2 focus-visible:ring-ink ${surfaceToneClass}`}
    >
      <div className="w-14 h-14 rounded-full bg-white border-[1.5px] border-ink flex items-center justify-center text-ink shrink-0">
        <span className="material-symbols-outlined text-[26px]">{icon}</span>
      </div>

      <div className="flex-1 min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-headline font-extrabold text-[15px] text-ink leading-snug">
            {title}
          </span>
          {metadataBadge && (
            <span
              className={`inline-flex items-center px-2.5 py-0.5 rounded-full border border-ink font-mono text-[10px] font-bold leading-tight shrink-0 ${badgeToneClass}`}
            >
              {metadataBadge}
            </span>
          )}
        </div>
        <p className="font-body text-[12px] text-ink/90 leading-snug">{description}</p>
      </div>

      <div
        className="w-9 h-9 rounded-full bg-white/95 border border-ink flex items-center justify-center text-ink shrink-0"
        aria-hidden="true"
      >
        <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
      </div>
    </button>
  );
};
