import React, { useCallback } from 'react';
import { Upload } from 'lucide-react';

interface DropzoneProps {
  onImageSelected: (file: File) => void;
}

export const Dropzone: React.FC<DropzoneProps> = ({ onImageSelected }) => {
  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    
    const files = e.dataTransfer.files;
    if (files && files.length > 0) {
      const file = files[0];
      if (file.type.startsWith('image/')) {
        onImageSelected(file);
      }
    }
  }, [onImageSelected]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      onImageSelected(e.target.files[0]);
    }
  };

  return (
    <div 
      className="w-full h-64 border-2 border-dashed border-slate-600 hover:border-indigo-500 rounded-xl flex flex-col items-center justify-center cursor-pointer bg-slate-800/50 hover:bg-slate-800 transition-colors group relative overflow-hidden"
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      <input 
        type="file" 
        accept="image/*" 
        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
        onChange={handleInputChange}
      />
      
      <div className="z-0 flex flex-col items-center text-slate-400 group-hover:text-indigo-400 transition-colors">
        <div className="p-4 bg-slate-800 rounded-full mb-4 shadow-xl group-hover:scale-110 transition-transform duration-200">
          <Upload size={32} />
        </div>
        <p className="text-lg font-medium">Trascina un'immagine qui</p>
        <p className="text-sm mt-2 text-slate-500">oppure clicca per selezionare</p>
        <p className="text-xs mt-4 text-slate-600 bg-slate-900/50 px-3 py-1 rounded-full border border-slate-700">Supporta PNG, JPG, WEBP</p>
      </div>
    </div>
  );
};