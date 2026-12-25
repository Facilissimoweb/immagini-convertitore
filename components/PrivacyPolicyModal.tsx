import React from 'react';
import { Language, t } from '../i18n';

interface PrivacyPolicyModalProps {
  language: Language;
  open: boolean;
  onClose: () => void;
}

export const PrivacyPolicyModal: React.FC<PrivacyPolicyModalProps> = ({ language, open, onClose }) => {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[80vh] overflow-y-auto rounded-2xl border border-white/[0.1] bg-[#121418] p-6 text-sm text-zinc-300"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-white">{t(language, 'privacyTitle')}</h2>
          <button
            type="button"
            onClick={onClose}
            className="text-zinc-400 hover:text-white text-xl leading-none"
            aria-label={t(language, 'close')}
          >
            ×
          </button>
        </div>
        <div className="space-y-3 leading-relaxed">
          <p>{t(language, 'privacyBody1')}</p>
          <p>{t(language, 'privacyBody2')}</p>
          <p>{t(language, 'privacyBody3')}</p>
          <p className="text-xs text-zinc-500">{t(language, 'privacyUpdated')}</p>
        </div>
      </div>
    </div>
  );
};
