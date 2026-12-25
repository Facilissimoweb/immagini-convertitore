import React from 'react';
import { Language, t } from '../i18n';

interface CookieBannerProps {
  language: Language;
  onAccept: () => void;
  onReject: () => void;
  onOpenPrivacy: () => void;
}

export const CookieBanner: React.FC<CookieBannerProps> = ({
  language,
  onAccept,
  onReject,
  onOpenPrivacy,
}) => {
  return (
    <div
      role="dialog"
      aria-live="polite"
      aria-label={t(language, 'privacy')}
      className="fixed bottom-0 left-0 right-0 z-50 border-t border-white/[0.1] bg-[#0B0C0E]/95 backdrop-blur-md"
    >
      <div className="max-w-6xl mx-auto px-5 md:px-8 py-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <p className="text-xs text-zinc-300 leading-relaxed max-w-2xl">
          {t(language, 'cookieText')}{' '}
          <button
            type="button"
            onClick={onOpenPrivacy}
            className="text-blue-400 hover:text-blue-300 underline underline-offset-2"
          >
            {t(language, 'privacyPolicy')}
          </button>
          .
        </p>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onReject}
            className="px-3 py-1.5 text-xs rounded-lg border border-white/10 text-zinc-300 hover:text-white hover:border-white/20 transition-colors"
          >
            {t(language, 'cookieReject')}
          </button>
          <button
            type="button"
            onClick={onAccept}
            className="px-3 py-1.5 text-xs rounded-lg bg-blue-600 hover:bg-blue-500 text-white transition-colors"
          >
            {t(language, 'cookieAccept')}
          </button>
        </div>
      </div>
    </div>
  );
};
