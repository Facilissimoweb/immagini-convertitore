import React, { useState, useRef } from 'react';
import { Download, Sparkles, Image as ImageIcon, Trash2, RefreshCw, ZoomIn, FileText } from 'lucide-react';
import { jsPDF } from 'jspdf';
import { Dropzone } from './components/Dropzone';
import { Button } from './components/Button';
import { LoadedImage, ProcessingOptions, ImageFormat, PdfPageSize, PdfOrientation } from './types';
import { generateSmartFilename } from './services/geminiService';

const App: React.FC = () => {
  const [image, setImage] = useState<LoadedImage | null>(null);
  const [options, setOptions] = useState<ProcessingOptions>({
    format: 'image/jpeg',
    quality: 0.9,
    dimensions: { width: 0, height: 0 },
    maintainAspectRatio: true,
    filename: 'immagine-modificata',
    pdfPageSize: 'a4',
    pdfOrientation: 'auto',
    pdfMargin: 10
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

    // Set canvas size to target dimensions (fallback to original if invalid)
    const targetWidth = options.dimensions.width > 0 ? options.dimensions.width : image.originalDimensions.width;
    const targetHeight = options.dimensions.height > 0 ? options.dimensions.height : image.originalDimensions.height;
    canvas.width = targetWidth;
    canvas.height = targetHeight;

    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onerror = () => {
      setIsProcessing(false);
    };
    img.onload = () => {
      try {
        ctx.clearRect(0, 0, targetWidth, targetHeight);

        // Fill white background for formats that don't support transparency (JPEG / PDF)
        if (options.format === 'image/jpeg' || options.format === 'application/pdf') {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, targetWidth, targetHeight);
        }

        // High quality scaling
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';

        // Draw resized image
        ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

        const safeFilename = (options.filename || 'immagine-convertita').trim() || 'immagine-convertita';

        if (options.format === 'application/pdf') {
          const jpegDataUrl = canvas.toDataURL('image/jpeg', options.quality);
          const isLandscapeImg = targetWidth >= targetHeight;

          if (options.pdfPageSize === 'fit') {
            const orientation = isLandscapeImg ? 'l' : 'p';
            const pdf = new jsPDF({
              orientation,
              unit: 'px',
              format: [targetWidth, targetHeight],
              hotfixes: ['px_scaling'],
            });
            pdf.addImage(jpegDataUrl, 'JPEG', 0, 0, targetWidth, targetHeight);
            pdf.save(`${safeFilename}.pdf`);
          } else {
            const orientation =
              options.pdfOrientation === 'auto'
                ? isLandscapeImg ? 'landscape' : 'portrait'
                : options.pdfOrientation;

            const pdf = new jsPDF({
              orientation,
              unit: 'mm',
              format: options.pdfPageSize,
            });

            const pageWidth = pdf.internal.pageSize.getWidth();
            const pageHeight = pdf.internal.pageSize.getHeight();
            const margin = Math.max(0, options.pdfMargin);
            const maxWidth = Math.max(10, pageWidth - margin * 2);
            const maxHeight = Math.max(10, pageHeight - margin * 2);

            const scale = Math.min(maxWidth / targetWidth, maxHeight / targetHeight);
            const renderWidth = targetWidth * scale;
            const renderHeight = targetHeight * scale;
            const offsetX = (pageWidth - renderWidth) / 2;
            const offsetY = (pageHeight - renderHeight) / 2;

            pdf.addImage(jpegDataUrl, 'JPEG', offsetX, offsetY, renderWidth, renderHeight);
            pdf.save(`${safeFilename}.pdf`);
          }
        } else {
          // Export raster image
          const extension = options.format === 'image/jpeg' ? 'jpg' : options.format.split('/')[1];
          const dataUrl = canvas.toDataURL(options.format, options.quality);

          const link = document.createElement('a');
          link.download = `${safeFilename}.${extension}`;
          link.href = dataUrl;
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
        }
      } catch (error) {
        console.error('Error during conversion:', error);
      } finally {
        setIsProcessing(false);
      }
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
      filename: '',
      pdfPageSize: 'a4',
      pdfOrientation: 'auto',
      pdfMargin: 10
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
                      <option value="application/pdf">PDF (Documento)</option>
                    </select>
                  </div>
                  
                  {options.format !== 'image/png' && (
                    <div>
                      <label className="block text-xs font-medium text-slate-400 mb-1">
                        {options.format === 'application/pdf' ? 'Qualità immagine PDF' : 'Qualità'}: {Math.round(options.quality * 100)}%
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

                {options.format === 'application/pdf' && (
                  <div className="mt-4 p-4 bg-slate-900/60 border border-slate-700 rounded-xl space-y-3">
                    <div className="flex items-center text-sm font-medium text-indigo-300">
                      <FileText size={16} className="mr-2" />
                      Opzioni Pagina PDF
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-400 mb-1">Formato Pagina</label>
                        <select
                          value={options.pdfPageSize}
                          onChange={(e) => setOptions(prev => ({ ...prev, pdfPageSize: e.target.value as PdfPageSize }))}
                          className="w-full bg-slate-900 border border-slate-600 rounded-lg px-2.5 py-1.5 text-sm text-white focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none"
                        >
                          <option value="a4">A4</option>
                          <option value="letter">Letter</option>
                          <option value="fit">Adatta all'immagine</option>
                        </select>
                      </div>

                      {options.pdfPageSize !== 'fit' && (
                        <>
                          <div>
                            <label className="block text-xs font-medium text-slate-400 mb-1">Orientamento</label>
                            <select
                              value={options.pdfOrientation}
                              onChange={(e) => setOptions(prev => ({ ...prev, pdfOrientation: e.target.value as PdfOrientation }))}
                              className="w-full bg-slate-900 border border-slate-600 rounded-lg px-2.5 py-1.5 text-sm text-white focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none"
                            >
                              <option value="auto">Automatico</option>
                              <option value="portrait">Verticale</option>
                              <option value="landscape">Orizzontale</option>
                            </select>
                          </div>

                          <div>
                            <label className="block text-xs font-medium text-slate-400 mb-1">Margini</label>
                            <select
                              value={options.pdfMargin}
                              onChange={(e) => setOptions(prev => ({ ...prev, pdfMargin: parseInt(e.target.value, 10) }))}
                              className="w-full bg-slate-900 border border-slate-600 rounded-lg px-2.5 py-1.5 text-sm text-white focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none"
                            >
                              <option value={0}>Nessuno (0 mm)</option>
                              <option value={10}>Standard (10 mm)</option>
                              <option value={20}>Ampio (20 mm)</option>
                            </select>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                )}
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