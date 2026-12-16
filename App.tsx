import React, { useState, useEffect, useRef } from 'react';
import { Upload, Download, Sparkles, Image as ImageIcon, Trash2, RefreshCw, ZoomIn } from 'lucide-react';
import { Dropzone } from './components/Dropzone';
import { Button } from './components/Button';
import { LoadedImage, ProcessingOptions, ImageFormat } from './types';
import { generateSmartFilename } from './services/geminiService';

const App: React.FC = () => {
  const [image, setImage] = useState<LoadedImage | null>(null);
  const [options, setOptions] = useState<ProcessingOptions>({
    format: 'image/jpeg',
    quality: 0.9,
    dimensions: { width: 0, height: 0 },
    maintainAspectRatio: true,
    filename: 'immagine-modificata'
  });
  
  const [isGeneratingName, setIsGeneratingName] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  
  // Ref for the hidden canvas used for processing
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const handleImageSelect = (file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const result = e.target?.result as string;
      const img = new Image();
      img.onload = () => {
        const initialDims = { width: img.width, height: img.height };
        setImage({
          file,
          previewUrl: result,
          originalDimensions: initialDims,
          base64Data: result
        });
        setOptions(prev => ({
          ...prev,
          dimensions: initialDims,
          filename: file.name.split('.')[0]
        }));
      };
      img.src = result;
    };
    reader.readAsDataURL(file);
  };

  const handleDimensionChange = (type: 'width' | 'height', value: number) => {
    if (!image) return;

    if (options.maintainAspectRatio) {
      const ratio = image.originalDimensions.width / image.originalDimensions.height;
      if (type === 'width') {
        setOptions(prev => ({
          ...prev,
          dimensions: {
            width: value,
            height: Math.round(value / ratio)
          }
        }));
      } else {
        setOptions(prev => ({
          ...prev,
          dimensions: {
            width: Math.round(value * ratio),
            height: value
          }
        }));
      }
    } else {
      setOptions(prev => ({
        ...prev,
        dimensions: {
          ...prev.dimensions,
          [type]: value
        }
      }));
    }
  };

  const generateAIName = async () => {
    if (!image || !image.base64Data) return;
    
    setIsGeneratingName(true);
    try {
      const newName = await generateSmartFilename(image.base64Data, image.file.type);
      setOptions(prev => ({ ...prev, filename: newName }));
    } catch (error) {
      console.error(error);
    } finally {
      setIsGeneratingName(false);
    }
  };

  const handleDownload = () => {
    if (!canvasRef.current || !image) return;
    
    setIsProcessing(true);
    
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    
    if (!ctx) return;

    // Set canvas size to target dimensions
    canvas.width = options.dimensions.width;
    canvas.height = options.dimensions.height;

    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      // High quality scaling
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      
      // Draw resized image
      ctx.drawImage(img, 0, 0, options.dimensions.width, options.dimensions.height);
      
      // Export
      const extension = options.format.split('/')[1];
      const dataUrl = canvas.toDataURL(options.format, options.quality);
      
      const link = document.createElement('a');
      link.download = `${options.filename}.${extension}`;
      link.href = dataUrl;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      
      setIsProcessing(false);
    };
    img.src = image.previewUrl;
  };

  const reset = () => {
    setImage(null);
    setOptions({
      format: 'image/jpeg',
      quality: 0.9,
      dimensions: { width: 0, height: 0 },
      maintainAspectRatio: true,
      filename: ''
    });
  };

  return (
    <div className="min-h-screen p-4 md:p-8 flex flex-col max-w-7xl mx-auto">
      <header className="mb-10 text-center">
        <div className="inline-flex items-center justify-center p-3 bg-indigo-500/10 rounded-2xl mb-4 border border-indigo-500/20">
          <RefreshCw className="w-8 h-8 text-indigo-400 mr-3" />
          <h1 className="text-3xl md:text-4xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-indigo-400 to-cyan-400">
            PixelForge
          </h1>
        </div>
        <p className="text-slate-400 max-w-lg mx-auto">
          Converti formati, ridimensiona e rinomina le tue immagini intelligentemente con l'aiuto dell'AI.
        </p>
      </header>

      <main className="flex-1 w-full max-w-5xl mx-auto">
        {!image ? (
          <div className="animate-fade-in-up">
            <Dropzone onImageSelected={handleImageSelect} />
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 animate-fade-in">
            {/* Preview Column */}
            <div className="flex flex-col gap-4">
              <div className="relative group bg-slate-900 rounded-xl overflow-hidden shadow-2xl border border-slate-700 aspect-square md:aspect-video flex items-center justify-center">
                <div className="absolute inset-0 bg-[url('https://grainy-gradients.vercel.app/noise.svg')] opacity-20 pointer-events-none"></div>
                <img 
                  src={image.previewUrl} 
                  alt="Preview" 
                  className="max-w-full max-h-full object-contain p-2"
                />
                <div className="absolute top-4 left-4 bg-black/60 backdrop-blur-md px-3 py-1 rounded-full text-xs font-mono text-white border border-white/10">
                  {image.originalDimensions.width} x {image.originalDimensions.height} px
                </div>
              </div>
              
              <div className="flex gap-2">
                 <Button variant="secondary" onClick={reset} className="flex-1" icon={<Trash2 size={18} />}>
                   Rimuovi
                 </Button>
              </div>
            </div>

            {/* Controls Column */}
            <div className="bg-slate-800/50 backdrop-blur-xl border border-slate-700 p-6 rounded-2xl shadow-xl flex flex-col gap-8">
              
              {/* Resize Section */}
              <section>
                <h3 className="text-lg font-semibold text-white mb-4 flex items-center">
                  <ZoomIn size={20} className="mr-2 text-indigo-400" />
                  Ridimensionamento
                </h3>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1">Larghezza (px)</label>
                    <input
                      type="number"
                      value={options.dimensions.width}
                      onChange={(e) => handleDimensionChange('width', parseInt(e.target.value) || 0)}
                      className="w-full bg-slate-900 border border-slate-600 rounded-lg px-3 py-2 text-white focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition-all"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1">Altezza (px)</label>
                    <input
                      type="number"
                      value={options.dimensions.height}
                      onChange={(e) => handleDimensionChange('height', parseInt(e.target.value) || 0)}
                      className="w-full bg-slate-900 border border-slate-600 rounded-lg px-3 py-2 text-white focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition-all"
                    />
                  </div>
                </div>
                <div className="mt-3 flex items-center">
                  <input
                    type="checkbox"
                    id="aspect"
                    checked={options.maintainAspectRatio}
                    onChange={(e) => setOptions(prev => ({ ...prev, maintainAspectRatio: e.target.checked }))}
                    className="rounded border-slate-600 bg-slate-900 text-indigo-500 focus:ring-indigo-500 h-4 w-4"
                  />
                  <label htmlFor="aspect" className="ml-2 text-sm text-slate-300 cursor-pointer">
                    Mantieni proporzioni
                  </label>
                </div>
              </section>

              {/* Format Section */}
              <section>
                <h3 className="text-lg font-semibold text-white mb-4 flex items-center">
                  <ImageIcon size={20} className="mr-2 text-indigo-400" />
                  Formato & Qualità
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1">Formato Output</label>
                    <select
                      value={options.format}
                      onChange={(e) => setOptions(prev => ({ ...prev, format: e.target.value as ImageFormat }))}
                      className="w-full bg-slate-900 border border-slate-600 rounded-lg px-3 py-2 text-white focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none"
                    >
                      <option value="image/jpeg">JPEG (Foto)</option>
                      <option value="image/png">PNG (Trasparenza)</option>
                      <option value="image/webp">WebP (Moderno)</option>
                    </select>
                  </div>
                  
                  {options.format !== 'image/png' && (
                    <div>
                      <label className="block text-xs font-medium text-slate-400 mb-1">
                        Qualità: {Math.round(options.quality * 100)}%
                      </label>
                      <input
                        type="range"
                        min="0.1"
                        max="1"
                        step="0.05"
                        value={options.quality}
                        onChange={(e) => setOptions(prev => ({ ...prev, quality: parseFloat(e.target.value) }))}
                        className="w-full h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-indigo-500"
                      />
                    </div>
                  )}
                </div>
              </section>

              {/* Filename & AI Section */}
              <section>
                <h3 className="text-lg font-semibold text-white mb-4 flex items-center">
                  <Sparkles size={20} className="mr-2 text-indigo-400" />
                  Dettagli File
                </h3>
                <div className="flex flex-col gap-3">
                  <label className="block text-xs font-medium text-slate-400">Nome File (senza estensione)</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={options.filename}
                      onChange={(e) => setOptions(prev => ({ ...prev, filename: e.target.value }))}
                      className="flex-1 bg-slate-900 border border-slate-600 rounded-lg px-3 py-2 text-white focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none"
                      placeholder="nome-file"
                    />
                    <Button 
                      variant="primary" 
                      onClick={generateAIName} 
                      isLoading={isGeneratingName}
                      title="Genera nome intelligente con AI"
                      className="bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 shadow-purple-500/20"
                    >
                      <Sparkles size={18} />
                    </Button>
                  </div>
                  <p className="text-xs text-slate-500">
                    Clicca la bacchetta magica per generare un nome SEO-friendly basato sul contenuto dell'immagine.
                  </p>
                </div>
              </section>

              <div className="mt-auto pt-6 border-t border-slate-700">
                <Button 
                  onClick={handleDownload} 
                  className="w-full py-4 text-lg shadow-xl shadow-indigo-500/20"
                  icon={<Download size={24} />}
                  isLoading={isProcessing}
                >
                  Converti e Scarica
                </Button>
              </div>

            </div>
          </div>
        )}
      </main>
      
      {/* Hidden canvas for processing */}
      <canvas ref={canvasRef} className="hidden" />
    </div>
  );
};

export default App;