import React, { useCallback, useState } from 'react';
import { Upload, ArrowUpRight } from 'lucide-react';
import { Language, t } from '../i18n';

interface DropzoneProps {
  onImagesSelected: (files: File[]) => void;
  language?: Language;
}

export const Dropzone: React.FC<DropzoneProps> = ({ onImagesSelected, language = 'it' as Language }) => {
  const [isDragging, setIsDragging] = useState(false);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDragging(false);

      const files = Array.from(e.dataTransfer.files || []) as File[];
      const imageFiles = files.filter((file) => file.type.startsWith('image/'));
      if (imageFiles.length > 0) {
        onImagesSelected(imageFiles);
      }
    },
    [onImagesSelected]
  );

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []) as File[];
    const imageFiles = files.filter((file) => file.type.startsWith('image/'));
    if (imageFiles.length > 0) {
      onImagesSelected(imageFiles);
    }
    e.target.value = '';
  };

  return (
    <div
      className={`group relative w-full min-h-[340px] md:min-h-[380px] rounded-2xl border transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] flex flex-col items-center justify-center cursor-pointer overflow-hidden ${
        isDragging
          ? 'border-blue-500 bg-blue-500/[0.06]'
          : 'border-white/[0.12] hover:border-white/[0.24] bg-[#111316]'
      }`}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* Subtle precision corner registration marks */}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute top-5 left-5 w-4 h-4 border-t border-l transition-colors duration-200 ${
          isDragging ? 'border-blue-400' : 'border-white/25 group-hover:border-white/50'
        }`}
      />
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute top-5 right-5 w-4 h-4 border-t border-r transition-colors duration-200 ${
          isDragging ? 'border-blue-400' : 'border-white/25 group-hover:border-white/50'
        }`}
      />
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute bottom-5 left-5 w-4 h-4 border-b border-l transition-colors duration-200 ${
          isDragging ? 'border-blue-400' : 'border-white/25 group-hover:border-white/50'
        }`}
      />
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute bottom-5 right-5 w-4 h-4 border-b border-r transition-colors duration-200 ${
          isDragging ? 'border-blue-400' : 'border-white/25 group-hover:border-white/50'
        }`}
      />

      <input
        type="file"
        accept="image/png,image/jpeg,image/webp,image/*"
        multiple
        aria-label={t(language, 'chooseFile')}
        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
        onChange={handleInputChange}
      />

      <div className="pointer-events-none z-0 flex flex-col items-center px-6 text-center">
        <div
          className={`w-14 h-14 rounded-xl border flex items-center justify-center mb-6 transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
            isDragging
              ? 'bg-blue-600 border-blue-400 text-white scale-105'
              : 'bg-[#181B20] border-white/10 text-zinc-200 group-hover:border-white/25 group-hover:-translate-y-0.5'
          }`}
        >
          <Upload size={22} strokeWidth={1.75} />
        </div>

        <p className="font-display text-xl md:text-2xl font-semibold tracking-tight text-zinc-100">
          {isDragging ? t(language, 'dropTitleDragging') : t(language, 'dropTitle')}
        </p>

        <p className="mt-2 text-sm text-zinc-400 max-w-md leading-relaxed">
          {t(language, 'dropHint')}
        </p>

        <div className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-blue-400 group-hover:text-blue-300 transition-colors">
          <span>{t(language, 'chooseFile')}</span>
          <ArrowUpRight size={15} className="transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
        </div>

        <p className="mt-8 text-xs font-mono text-zinc-500 tracking-wide">
          {t(language, 'formats')}
        </p>
      </div>
    </div>
  );
};