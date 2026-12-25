import React from 'react';

interface PrivacyPolicyModalProps {
  open: boolean;
  onClose: () => void;
}

export const PrivacyPolicyModal: React.FC<PrivacyPolicyModalProps> = ({ open, onClose }) => {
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
          <h2 className="text-lg font-semibold text-white">Privacy Policy</h2>
          <button
            type="button"
            onClick={onClose}
            className="text-zinc-400 hover:text-white text-xl leading-none"
            aria-label="Chiudi"
          >
            ×
          </button>
        </div>
        <div className="space-y-3 leading-relaxed">
          <p>
            PixelForge elabora le immagini localmente nel browser. I file non vengono caricati su
            server propri, salvo la funzione opzionale di suggerimento nome file con AI, che invia
            l'immagine ai servizi Google Gemini.
          </p>
          <p>
            Cookie: utilizziamo cookie tecnici necessari al funzionamento e, solo con consenso,
            cookie analitici. Il consenso viene richiesto di nuovo ogni 24 ore.
          </p>
          <p>
            I tuoi diritti: puoi richiedere accesso, rettifica o cancellazione dei dati contattando
            il titolare. I dati analitici sono conservati per 24 ore.
          </p>
          <p className="text-xs text-zinc-500">
            Ultimo aggiornamento: 25 dicembre 2026.
          </p>
        </div>
      </div>
    </div>
  );
};
