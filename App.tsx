import React, { useState, useRef, useMemo, useEffect } from 'react';
import {
  Download,
  Sparkles,
  Trash2,
  Link2,
  Unlink2,
  Upload,
  Check,
  RotateCcw,
  X,
} from 'lucide-react';
import { Dropzone } from './components/Dropzone';
import { Button } from './components/Button';
import { CookieBanner } from './components/CookieBanner';
import { PrivacyPolicyModal } from './components/PrivacyPolicyModal';
import {
  LoadedImage,
  ProcessingOptions,
  ImageFormat,
  PdfPageSize,
  PdfOrientation,
} from './types';
import { generateSmartFilename } from './services/geminiService';
import { Language, t } from './i18n';

const FORMAT_OPTIONS: { value: ImageFormat; label: string; ext: string }[] = [
  { value: 'image/jpeg', label: 'JPEG', ext: 'jpg' },
  { value: 'image/png', label: 'PNG', ext: 'png' },
  { value: 'image/webp', label: 'WebP', ext: 'webp' },
  { value: 'application/pdf', label: 'PDF', ext: 'pdf' },
];

const PDF_PAGE_SIZES: { value: PdfPageSize; label: string }[] = [
  { value: 'a4', label: 'A4' },
  { value: 'letter', label: 'Letter' },
  { value: 'fit', label: 'Adatta' },
];

const PDF_ORIENTATIONS: { value: PdfOrientation; label: string }[] = [
  { value: 'auto', label: 'Auto' },
  { value: 'portrait', label: 'Verticale' },
  { value: 'landscape', label: 'Orizzontale' },
];

const PDF_MARGINS: { value: number; label: string }[] = [
  { value: 0, label: '0 mm' },
  { value: 10, label: '10 mm' },
  { value: 20, label: '20 mm' },
];

const SCALE_PRESETS = [1, 0.75, 0.5, 0.25];

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

function getFormatShortLabel(mime: string): string {
  if (!mime) return 'IMG';
  const sub = mime.split('/')[1] || mime;
  if (sub === 'jpeg') return 'JPG';
  return sub.toUpperCase();
}

function getExtension(format: ImageFormat): string {
  if (format === 'application/pdf') return 'pdf';
  if (format === 'image/jpeg') return 'jpg';
  return format.split('/')[1];
}

const CONSENT_KEY = 'pixelforge_cookie_consent';
const CONSENT_TTL = 24 * 60 * 60 * 1000;

async function loadImageFile(file: File): Promise<LoadedImage> {
  const supported = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/bmp'];
  if (!file.type.startsWith('image/') && !supported.includes(file.type)) {
    throw new Error('errorUnsupported');
  }
  let result: string;
  try {
    result = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => resolve(e.target?.result as string);
      reader.onerror = () => reject(new Error('errorCorrupt'));
      reader.readAsDataURL(file);
    });
  } catch {
    throw new Error('errorCorrupt');
  }

  let width = 0;
  let height = 0;
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' } as any);
    width = bitmap.width;
    height = bitmap.height;
    bitmap.close();
  } catch {
    await new Promise<void>((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        width = img.width;
        height = img.height;
        resolve();
      };
      img.onerror = () => reject(new Error('errorCorrupt'));
      img.src = result;
    });
  }

  return {
    file,
    previewUrl: result,
    originalDimensions: { width, height },
    base64Data: result,
  };
}

async function runWithConcurrency<T>(
  tasks: (() => Promise<T>)[],
  limit: number
): Promise<T[]> {
  const results: T[] = new Array(tasks.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, tasks.length) }, async () => {
    while (true) {
      const idx = next++;
      if (idx >= tasks.length) break;
      results[idx] = await tasks[idx]();
    }
  });
  await Promise.all(workers);
  return results;
}

const App: React.FC = () => {
  const [images, setImages] = useState<LoadedImage[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [language, setLanguage] = useState<Language>(() => {
    const saved = localStorage.getItem('pixelforge-language');
    return saved === 'en' ? 'en' : 'it';
  });
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [options, setOptions] = useState<ProcessingOptions>(() => {
    let saved: Partial<ProcessingOptions> = {};
    try {
      saved = JSON.parse(localStorage.getItem('pixelforge-options') || '{}');
    } catch {
      saved = {};
    }
    return {
      format: saved.format || 'image/jpeg',
      quality: typeof saved.quality === 'number' ? saved.quality : 0.9,
      dimensions: saved.dimensions || { width: 0, height: 0 },
      maintainAspectRatio:
        typeof saved.maintainAspectRatio === 'boolean' ? saved.maintainAspectRatio : true,
      filename: saved.filename || 'immagine-modificata',
      pdfPageSize: saved.pdfPageSize || 'a4',
      pdfOrientation: saved.pdfOrientation || 'auto',
      pdfMargin: typeof saved.pdfMargin === 'number' ? saved.pdfMargin : 10,
      targetSizeKB: typeof saved.targetSizeKB === 'number' ? saved.targetSizeKB : 200,
      enableTargetSize: Boolean(saved.enableTargetSize),
      rotation: typeof saved.rotation === 'number' ? saved.rotation : 0,
      flipH: Boolean(saved.flipH),
      flipV: Boolean(saved.flipV),
      crop: saved.crop || null,
    };
  });

  const [isGeneratingName, setIsGeneratingName] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [downloadSuccess, setDownloadSuccess] = useState(false);
  const [showCookieBanner, setShowCookieBanner] = useState(() => {
    try {
      const raw = localStorage.getItem(CONSENT_KEY);
      if (!raw) return true;
      const parsed = JSON.parse(raw);
      const ts = typeof parsed?.timestamp === 'number' ? parsed.timestamp : 0;
      return Date.now() - ts > CONSENT_TTL;
    } catch {
      return true;
    }
  });
  const [showPrivacy, setShowPrivacy] = useState(false);
  const [isDraggingStage, setIsDraggingStage] = useState(false);
  const [aiConsentOpen, setAiConsentOpen] = useState(false);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    try {
      const raw = localStorage.getItem(CONSENT_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      const ts = typeof parsed?.timestamp === 'number' ? parsed.timestamp : 0;
      const remaining = CONSENT_TTL - (Date.now() - ts);
      if (remaining <= 0) {
        setShowCookieBanner(true);
        return;
      }
      const timer = window.setTimeout(() => setShowCookieBanner(true), remaining);
      return () => window.clearTimeout(timer);
    } catch {
      setShowCookieBanner(true);
    }
  }, []);

  const saveConsent = () => {
    localStorage.setItem(CONSENT_KEY, JSON.stringify({ timestamp: Date.now() }));
    setShowCookieBanner(false);
  };

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);

  const image = images[activeIndex] ?? null;

  useEffect(() => {
    localStorage.setItem('pixelforge-language', language);
  }, [language]);

  useEffect(() => {
    localStorage.setItem('pixelforge-options', JSON.stringify(options));
  }, [options]);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const handleImagesSelect = async (files: File[]) => {
    const imageFiles = files.filter((f) => f.type.startsWith('image/'));
    if (imageFiles.length === 0) {
      setErrorMessage(t(language, 'errorUnsupported'));
      return;
    }
    setErrorMessage(null);
    try {
      const loaded = await Promise.all(imageFiles.map(loadImageFile));
      setImages(loaded);
      setActiveIndex(0);
      setOptions((prev) => ({
        ...prev,
        dimensions: loaded[0].originalDimensions,
        filename:
          loaded[0].file.name.replace(/\.[^/.]+$/, '').trim() || 'immagine',
        rotation: 0,
        flipH: false,
        flipV: false,
        crop: null,
      }));
      setDownloadSuccess(false);
    } catch (error) {
      setErrorMessage(t(language, 'errorCorrupt'));
      console.error(error);
    }
  };

  const handleImageSelect = (file: File) => {
    void handleImagesSelect([file]);
  };

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      const files: File[] = [];
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.kind === 'file') {
          const file = item.getAsFile();
          if (file) files.push(file);
        }
      }
      if (files.length > 0) {
        e.preventDefault();
        void handleImagesSelect(files);
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [language]);

  const handleDimensionChange = (type: 'width' | 'height', value: number) => {
    if (!image) return;
    const safeVal = Math.max(0, value);

    if (options.maintainAspectRatio && image.originalDimensions.width > 0 && image.originalDimensions.height > 0) {
      const ratio = image.originalDimensions.width / image.originalDimensions.height;
      if (type === 'width') {
        setOptions((prev) => ({
          ...prev,
          dimensions: {
            width: safeVal,
            height: Math.round(safeVal / ratio),
          },
        }));
      } else {
        setOptions((prev) => ({
          ...prev,
          dimensions: {
            width: Math.round(safeVal * ratio),
            height: safeVal,
          },
        }));
      }
    } else {
      setOptions((prev) => ({
        ...prev,
        dimensions: {
          ...prev.dimensions,
          [type]: safeVal,
        },
      }));
    }
  };

  const applyScalePreset = (factor: number) => {
    if (!image) return;
    setOptions((prev) => ({
      ...prev,
      dimensions: {
        width: Math.max(1, Math.round(image.originalDimensions.width * factor)),
        height: Math.max(1, Math.round(image.originalDimensions.height * factor)),
      },
    }));
  };

  const openAIConsent = () => {
    if (!image) return;
    setAiConsentOpen(true);
  };

  const applyLocalFilename = () => {
    if (image) {
      const baseName = image.file.name.replace(/\.[^/.]+$/, '').trim() || 'immagine';
      setOptions((prev) => ({ ...prev, filename: baseName }));
    }
    setAiConsentOpen(false);
  };

  const confirmAIName = async () => {
    if (!image || !image.base64Data) return;
    setAiConsentOpen(false);
    setIsGeneratingName(true);
    try {
      const newName = await generateSmartFilename(image.base64Data, image.file.type);
      setOptions((prev) => ({
        ...prev,
        filename: (newName || '').trim() || prev.filename,
      }));
    } catch (error) {
      console.error(error);
      applyLocalFilename();
    } finally {
      setIsGeneratingName(false);
    }
  };

  const getTargetDims = (loadedImage: LoadedImage) => {
    const targetWidth =
      options.dimensions.width > 0
        ? options.dimensions.width
        : loadedImage.originalDimensions.width;
    const targetHeight =
      options.dimensions.height > 0
        ? options.dimensions.height
        : loadedImage.originalDimensions.height;
    return { targetWidth, targetHeight };
  };

  const renderImageToCanvas = async (
    loadedImage: LoadedImage,
    overrides?: { dimensions?: { width: number; height: number } }
  ) => {
    let bitmap: ImageBitmap;
    try {
      bitmap = await createImageBitmap(loadedImage.file, { imageOrientation: 'from-image' } as any);
    } catch {
      throw new Error('errorCorrupt');
    }

    const crop = options.crop;
    const hasCrop =
      !!crop && crop.width > 0 && crop.height > 0;
    const sx = hasCrop ? Math.max(0, Math.min(crop!.x, bitmap.width)) : 0;
    const sy = hasCrop ? Math.max(0, Math.min(crop!.y, bitmap.height)) : 0;
    const sw = hasCrop
      ? Math.max(1, Math.min(crop!.width, bitmap.width - sx))
      : bitmap.width;
    const sh = hasCrop
      ? Math.max(1, Math.min(crop!.height, bitmap.height - sy))
      : bitmap.height;

    const rotation = ((options.rotation % 360) + 360) % 360;
    const rotated = rotation === 90 || rotation === 270;
    const naturalWidth = rotated ? sh : sw;
    const naturalHeight = rotated ? sw : sh;

    const dims = overrides?.dimensions || options.dimensions;
    const { targetWidth, targetHeight } = (() => {
      const tw = dims.width > 0 ? dims.width : naturalWidth;
      const th = dims.height > 0 ? dims.height : naturalHeight;
      return { targetWidth: tw, targetHeight: th };
    })();

    if (targetWidth > 16384 || targetHeight > 16384) {
      bitmap.close();
      throw new Error('errorCanvas');
    }

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      bitmap.close();
      throw new Error('errorCanvas');
    }

    ctx.clearRect(0, 0, targetWidth, targetHeight);

    if (options.format === 'image/jpeg' || options.format === 'application/pdf') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, targetWidth, targetHeight);
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.save();
    ctx.translate(targetWidth / 2, targetHeight / 2);
    ctx.rotate((rotation * Math.PI) / 180);
    ctx.scale(options.flipH ? -1 : 1, options.flipV ? -1 : 1);
    ctx.drawImage(bitmap, sx, sy, sw, sh, -targetWidth / 2, -targetHeight / 2, targetWidth, targetHeight);
    ctx.restore();
    bitmap.close();

    return { loadedImage, targetWidth, targetHeight, canvas };
  };

  const safeFilenameFor = (loadedImage: LoadedImage, index: number, total: number) => {
    const base =
      (options.filename || '').trim() ||
      loadedImage.file.name.replace(/\.[^/.]+$/, '').trim() ||
      'immagine';
    return total > 1 ? `${base}-${index + 1}` : base;
  };

  const exportPdf = async () => {
    const { jsPDF } = await import('jspdf');

    const total = images.length;
    let pdf: any = null;

    for (let i = 0; i < total; i++) {
      const loadedImage = images[i];
      const { targetWidth, targetHeight, canvas } = await renderImageToCanvas(loadedImage);
      const jpegDataUrl = canvas.toDataURL('image/jpeg', options.quality);
      const isLandscapeImg = targetWidth >= targetHeight;

      if (options.pdfPageSize === 'fit') {
        const orientation = isLandscapeImg ? 'landscape' : 'portrait';
        if (i === 0) {
          pdf = new jsPDF({
            orientation,
            unit: 'px',
            format: [targetWidth, targetHeight],
            hotfixes: ['px_scaling'],
          });
        } else {
          pdf.addPage([targetWidth, targetHeight], orientation);
        }
        pdf.addImage(jpegDataUrl, 'JPEG', 0, 0, targetWidth, targetHeight);
      } else {
        const orientation =
          options.pdfOrientation === 'auto'
            ? isLandscapeImg
              ? 'landscape'
              : 'portrait'
            : options.pdfOrientation;

        if (i === 0) {
          pdf = new jsPDF({
            orientation,
            unit: 'mm',
            format: options.pdfPageSize,
          });
        } else {
          pdf.addPage(options.pdfPageSize, orientation);
        }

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
      }
    }

    const baseName =
      (options.filename || '').trim() || images[0]?.file.name.replace(/\.[^/.]+$/, '').trim() || 'immagine';
    const finalName = total > 1 ? `${baseName}-multi` : baseName;
    pdf.save(`${finalName}.pdf`);
  };

  const handleDownload = async () => {
    if (images.length === 0) return;

    setIsProcessing(true);
    setDownloadSuccess(false);

    try {
      if (options.format === 'application/pdf') {
        await exportPdf();
      } else {
        const ext = getExtension(options.format);
        const tasks = images.map((loadedImage, index) => async () => {
          const maxBytes = options.enableTargetSize
            ? Math.max(1, options.targetSizeKB) * 1024
            : Infinity;

          let bestCanvas: HTMLCanvasElement | null = null;
          let bestQuality = options.quality;
          let blob: Blob | null = null;

          const renderAt = async (dims?: { width: number; height: number }, quality?: number) => {
            const { canvas } = await renderImageToCanvas(loadedImage, dims ? { dimensions: dims } : undefined);
            const q = typeof quality === 'number' ? quality : options.quality;
            const b = await new Promise<Blob | null>((resolve) => {
              canvas.toBlob(resolve, options.format, q);
            });
            return { canvas, blob: b, quality: q };
          };

          const initial = await renderAt(undefined, options.quality);
          bestCanvas = initial.canvas;
          blob = initial.blob;
          bestQuality = initial.quality;

          if (options.enableTargetSize && blob && blob.size > maxBytes && (options.format === 'image/jpeg' || options.format === 'image/webp')) {
            // Try lowering quality first.
            for (let q = Math.floor(options.quality * 20) / 20; q >= 0.05; q = Math.round((q - 0.05) * 100) / 100) {
              const attempt = await renderAt(undefined, q);
              if (attempt.blob && attempt.blob.size <= maxBytes) {
                bestCanvas = attempt.canvas;
                blob = attempt.blob;
                bestQuality = attempt.quality;
                break;
              }
              if (attempt.blob && (!blob || attempt.blob.size < blob.size)) {
                bestCanvas = attempt.canvas;
                blob = attempt.blob;
                bestQuality = attempt.quality;
              }
            }

            // If still too large, reduce dimensions.
            if (blob && blob.size > maxBytes) {
              let scale = 0.9;
              while (scale >= 0.25 && blob && blob.size > maxBytes) {
                const dims = {
                  width: Math.max(1, Math.round(initial.canvas.width * scale)),
                  height: Math.max(1, Math.round(initial.canvas.height * scale)),
                };
                const attempt = await renderAt(dims, 0.9);
                if (attempt.blob && attempt.blob.size <= maxBytes) {
                  bestCanvas = attempt.canvas;
                  blob = attempt.blob;
                  bestQuality = attempt.quality;
                  break;
                }
                if (attempt.blob && (!blob || attempt.blob.size < blob.size)) {
                  bestCanvas = attempt.canvas;
                  blob = attempt.blob;
                  bestQuality = attempt.quality;
                }
                scale = Math.round((scale - 0.1) * 10) / 10;
              }
            }
          }

          if (!blob || !bestCanvas) throw new Error('Conversione fallita');

          const url = URL.createObjectURL(blob);
          const safeFilename = safeFilenameFor(loadedImage, index, images.length);
          const link = document.createElement('a');
          link.download = `${safeFilename}.${ext}`;
          link.href = url;
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
          window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        });

        await runWithConcurrency(tasks, 2);
      }

      setDownloadSuccess(true);
      window.setTimeout(() => setDownloadSuccess(false), 2600);
    } catch (error) {
      console.error('Error during conversion:', error);
      const msg =
        error instanceof Error && error.message.startsWith('error')
          ? t(language, error.message as any)
          : t(language, 'errorCanvas');
      setErrorMessage(msg);
    } finally {
      setIsProcessing(false);
    }
  };

  const reset = () => {
    setImages([]);
    setActiveIndex(0);
    setDownloadSuccess(false);
    setOptions({
      format: 'image/jpeg',
      quality: 0.9,
      dimensions: { width: 0, height: 0 },
      maintainAspectRatio: true,
      filename: '',
      pdfPageSize: 'a4',
      pdfOrientation: 'auto',
      pdfMargin: 10,
      targetSizeKB: 200,
      enableTargetSize: false,
      rotation: 0,
      flipH: false,
      flipV: false,
      crop: null,
    });
  };

  const handleStageDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingStage(true);
  };

  const handleStageDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingStage(false);
  };

  const handleStageDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingStage(false);
    const files = Array.from(e.dataTransfer.files || []) as File[];
    if (files.length > 0) {
      void handleImagesSelect(files);
    }
  };

  const currentExt = getExtension(options.format);
  const currentDimensions = image
    ? {
        width:
          options.dimensions.width > 0 ? options.dimensions.width : image.originalDimensions.width,
        height:
          options.dimensions.height > 0
            ? options.dimensions.height
            : image.originalDimensions.height,
      }
    : { width: 0, height: 0 };

  const pdfSheetPreview = useMemo(() => {
    if (!image || options.format !== 'application/pdf') return null;

    if (options.pdfPageSize === 'fit') {
      const ratio = currentDimensions.height > 0 ? currentDimensions.width / currentDimensions.height : 1;
      return {
        aspectRatio: `${currentDimensions.width} / ${currentDimensions.height}`,
        isWiderThanStage: ratio >= 4 / 3,
        paddingPercent: 0,
        label: `Pagina su misura · ${currentDimensions.width} × ${currentDimensions.height} px`,
      };
    }

    const isLandscapeImg = currentDimensions.width >= currentDimensions.height;
    const effectiveOrientation =
      options.pdfOrientation === 'auto'
        ? isLandscapeImg
          ? 'landscape'
          : 'portrait'
        : options.pdfOrientation;

    const baseWidthMm = options.pdfPageSize === 'a4' ? 210 : 215.9;
    const baseHeightMm = options.pdfPageSize === 'a4' ? 297 : 279.4;

    const pageW = effectiveOrientation === 'landscape' ? baseHeightMm : baseWidthMm;
    const pageH = effectiveOrientation === 'landscape' ? baseWidthMm : baseHeightMm;
    const marginPercent = (options.pdfMargin / pageW) * 100;

    return {
      aspectRatio: `${pageW} / ${pageH}`,
      isWiderThanStage: pageW / pageH >= 4 / 3,
      paddingPercent: marginPercent,
      label: `${options.pdfPageSize.toUpperCase()} · ${
        effectiveOrientation === 'landscape' ? 'Orizzontale' : 'Verticale'
      } · Margini ${options.pdfMargin} mm`,
    };
  }, [image, options.format, options.pdfPageSize, options.pdfOrientation, options.pdfMargin, currentDimensions.width, currentDimensions.height]);

  const activeScaleFactor = useMemo(() => {
    if (!image || image.originalDimensions.width === 0) return null;
    const ratio = currentDimensions.width / image.originalDimensions.width;
    const match = SCALE_PRESETS.find((preset) => Math.abs(preset - ratio) < 0.01);
    return match ?? null;
  }, [image, currentDimensions.width]);

  return (
    <div
      className={`min-h-screen flex flex-col text-zinc-100 relative z-10 ${
        showCookieBanner ? 'pb-28 sm:pb-20' : ''
      }`}
    >
      <div
        aria-hidden="true"
        className="fixed inset-0 pointer-events-none overflow-hidden"
        style={{
          zIndex: 0,
          backgroundImage:
            "url(/pixel-bg.webp), linear-gradient(180deg, rgba(11,12,14,0.2) 0%, rgba(11,12,14,0.55) 100%)",
          backgroundSize: 'cover, cover',
          backgroundPosition: 'center, center',
          backgroundRepeat: 'no-repeat, no-repeat',
          imageRendering: 'pixelated',
        }}
      >
        {Array.from({ length: 12 }).map((_, i) => (
          <span
            key={i}
            className="absolute block bg-blue-400/90 animate-pixel-float"
            style={{
              width: 2 + (i % 3),
              height: 2 + (i % 3),
              left: `${(i * 37 + 5) % 100}%`,
              top: `${(i * 53 + 7) % 100}%`,
              animationDelay: `${(i * 0.7) % 6}s`,
              animationDuration: `${6 + (i % 5)}s`,
            }}
          />
        ))}
      </div>
      <header className="relative z-10 w-full border-b border-white/[0.07] bg-[#0B0C0E]/80 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-5 md:px-8 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={reset}
            className="font-display text-xl font-semibold tracking-tight text-white whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-md"
          >
            PixelForge
          </button>

          <button
            type="button"
            onClick={() => setLanguage((prev) => (prev === 'it' ? 'en' : 'it'))}
            className="text-xs font-medium text-zinc-400 hover:text-zinc-100 border border-white/[0.1] rounded-md px-2 py-1"
          >
            {language.toUpperCase()}
          </button>

          {images.length > 0 ? (
            <div className="flex items-center gap-2 shrink-0">
              <input
                ref={replaceInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/*"
                multiple
                className="hidden"
                onChange={(e) => {
                  const files = Array.from(e.target.files || []) as File[];
                  if (files.length > 0) void handleImagesSelect(files);
                  e.target.value = '';
                }}
              />
              <Button
                variant="secondary"
                size="sm"
                onClick={() => replaceInputRef.current?.click()}
                icon={<Upload size={14} />}
              >
                {t(language, 'newImages')}
              </Button>
            </div>
          ) : (
            <span className="text-xs text-zinc-500 whitespace-nowrap shrink-0 hidden sm:inline">
              {t(language, 'tagline')}
            </span>
          )}
        </div>
      </header>

      <main className="relative z-10 flex-1 w-full max-w-6xl mx-auto px-5 md:px-8 py-10 md:py-14 flex flex-col">
        {images.length === 0 ? (
          <div className="flex-1 flex flex-col justify-center animate-studio-in">
            <div className="max-w-2xl mb-10">
              <h1
                className="font-display font-semibold text-white tracking-tight leading-[1.08]"
                style={{
                  fontSize: 'clamp(2.25rem, 4.4vw, 3.5rem)',
                  textWrap: 'balance',
                }}
              >
                {t(language, 'heroTitle')}
              </h1>
              <p className="mt-4 text-base md:text-lg text-zinc-400 leading-relaxed max-w-xl">
                {t(language, 'heroText')}
              </p>
            </div>

            <Dropzone onImagesSelected={handleImagesSelect} language={language} />

            <div className="mt-10 pt-8 border-t border-white/[0.08] grid grid-cols-1 md:grid-cols-3 gap-8">
              <div>
                <h2 className="text-sm font-semibold text-zinc-200">Esportazione multi-formato</h2>
                <p className="mt-1.5 text-sm text-zinc-500 leading-relaxed">
                  Converti e scarica nelle stesse estensioni di caricamento: JPEG, PNG, WebP e PDF, con impaginazione per la stampa in formato A4, Letter o su misura.
                </p>
              </div>
              <div>
                <h2 className="text-sm font-semibold text-zinc-200">Controllo dimensionale</h2>
                <p className="mt-1.5 text-sm text-zinc-500 leading-relaxed">
                  Imposta larghezza e altezza esatte con blocco delle proporzioni e ridimensionamento rapido in percentuale.
                </p>
              </div>
              <div>
                <h2 className="text-sm font-semibold text-zinc-200">Nomi file intelligenti</h2>
                <p className="mt-1.5 text-sm text-zinc-500 leading-relaxed">
                  L’AI analizza il soggetto della foto per suggerire un nome file ordinato e pronto per la pubblicazione.
                </p>
              </div>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start animate-studio-in">
            <div className="lg:col-span-7 flex flex-col gap-4">
              <div
                onDragOver={handleStageDragOver}
                onDragLeave={handleStageDragLeave}
                onDrop={handleStageDrop}
                className={`relative w-full rounded-2xl border overflow-hidden transition-colors duration-200 ${
                  isDraggingStage
                    ? 'border-blue-500 bg-blue-500/[0.06]'
                    : 'border-white/[0.09] darkroom-grid'
                }`}
              >
                <div className="aspect-[4/3] w-full flex items-center justify-center p-6 md:p-10">
                  {options.format === 'application/pdf' && pdfSheetPreview ? (
                    <div className="w-full h-full flex flex-col items-center justify-center gap-3">
                      <div
                        className="bg-white shadow-[0_20px_50px_rgba(0,0,0,0.55)] ring-1 ring-black/10 flex items-center justify-center overflow-hidden transition-all duration-200"
                        style={{
                          aspectRatio: pdfSheetPreview.aspectRatio,
                          width: pdfSheetPreview.isWiderThanStage ? '92%' : 'auto',
                          height: pdfSheetPreview.isWiderThanStage ? 'auto' : '94%',
                          maxHeight: '100%',
                          maxWidth: '100%',
                          padding: `${pdfSheetPreview.paddingPercent}%`,
                        }}
                      >
                        <img
                          src={image?.previewUrl}
                          alt="Anteprima pagina PDF"
                          className="w-full h-full object-contain block"
                        />
                      </div>
                    </div>
                  ) : (
                    <img
                      src={image?.previewUrl}
                      alt="Anteprima immagine"
                      className="max-w-full max-h-full object-contain shadow-[0_12px_40px_rgba(0,0,0,0.45)]"
                    />
                  )}
                </div>

                {isDraggingStage && (
                  <div className="absolute inset-0 bg-[#0B0C0E]/75 backdrop-blur-sm flex items-center justify-center">
                    <p className="font-display text-lg font-medium text-blue-300">
                      {t(language, 'replaceImages')}
                    </p>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 px-1 pt-1">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-zinc-200 truncate max-w-md">
                    {images.length > 1
                      ? `${images.length} ${t(language, 'imagesLoaded')}`
                      : image?.file.name}
                  </p>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-mono text-zinc-500 tabular-nums">
                    <span>{getFormatShortLabel(image?.file.type || '')}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {image?.originalDimensions.width} × {image?.originalDimensions.height} px
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{formatBytes(image?.file.size || 0)}</span>
                  </div>
                  {options.format === 'application/pdf' && pdfSheetPreview && (
                    <p className="mt-1 text-xs text-zinc-400">{pdfSheetPreview.label}</p>
                  )}
                  {images.length > 1 && (
                    <p className="mt-1 text-xs text-zinc-400">
                      {t(language, 'pdfOrder')}
                    </p>
                  )}
                </div>

                <Button
                  variant="danger"
                  size="sm"
                  onClick={reset}
                  icon={<Trash2 size={14} />}
                >
                  {t(language, 'remove')}
                </Button>
              </div>
            </div>

            <aside className="lg:col-span-5 bg-[#121418] border border-white/[0.08] rounded-2xl overflow-hidden">
              <div className="p-6 divide-y divide-white/[0.07]">
                {errorMessage && (
                  <div className="pb-4 text-sm text-red-400">{errorMessage}</div>
                )}
                <section className="pb-6">
                  <h2 className="text-sm font-semibold text-zinc-100 mb-4">
                    {t(language, 'outputFormat')}
                  </h2>

                  <div
                    role="tablist"
                    aria-label="Formato di esportazione"
                    className="grid grid-cols-4 gap-1 p-1 bg-[#0B0C0E] rounded-lg border border-white/[0.07]"
                  >
                    {FORMAT_OPTIONS.map((item) => {
                      const active = options.format === item.value;
                      return (
                        <button
                          key={item.value}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() =>
                            setOptions((prev) => ({ ...prev, format: item.value }))
                          }
                          className={`py-2 px-2 rounded-md text-xs font-medium transition-all duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                            active
                              ? 'bg-[#22262E] text-white shadow-sm'
                              : 'text-zinc-400 hover:text-zinc-200'
                          }`}
                        >
                          {item.label}
                        </button>
                      );
                    })}
                  </div>

                  {options.format !== 'image/png' && (
                    <div className="mt-5">
                      <div className="flex items-center justify-between mb-2.5">
                        <label
                          htmlFor="quality-range"
                          className="text-xs font-medium text-zinc-400"
                        >
                          {options.format === 'application/pdf'
                            ? t(language, 'imageQualityPdf')
                            : t(language, 'compressionQuality')}
                        </label>
                        <span className="text-xs font-mono text-zinc-200 tabular-nums">
                          {Math.round(options.quality * 100)}%
                        </span>
                      </div>
                      <input
                        id="quality-range"
                        type="range"
                        min="0.1"
                        max="1"
                        step="0.05"
                        value={options.quality}
                        onChange={(e) =>
                          setOptions((prev) => ({
                            ...prev,
                            quality: parseFloat(e.target.value),
                          }))
                        }
                        className="w-full studio-range cursor-pointer"
                      />
                    </div>
                  )}

                  {options.format === 'application/pdf' && (
                    <div className="mt-5 pt-5 border-t border-white/[0.06] space-y-4">
                      <div>
                        <p className="text-xs font-medium text-zinc-400 mb-2">{t(language, 'pageSize')}</p>
                        <div className="grid grid-cols-3 gap-1 p-1 bg-[#0B0C0E] rounded-lg border border-white/[0.07]">
                          {PDF_PAGE_SIZES.map((sz) => {
                            const active = options.pdfPageSize === sz.value;
                            return (
                              <button
                                key={sz.value}
                                type="button"
                                onClick={() =>
                                  setOptions((prev) => ({ ...prev, pdfPageSize: sz.value }))
                                }
                                className={`py-1.5 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                                  active
                                    ? 'bg-[#22262E] text-white'
                                    : 'text-zinc-400 hover:text-zinc-200'
                                }`}
                              >
                                {sz.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {options.pdfPageSize !== 'fit' && (
                        <>
                          <div>
                            <p className="text-xs font-medium text-zinc-400 mb-2">{t(language, 'orientation')}</p>
                            <div className="grid grid-cols-3 gap-1 p-1 bg-[#0B0C0E] rounded-lg border border-white/[0.07]">
                              {PDF_ORIENTATIONS.map((ori) => {
                                const active = options.pdfOrientation === ori.value;
                                return (
                                  <button
                                    key={ori.value}
                                    type="button"
                                    onClick={() =>
                                      setOptions((prev) => ({
                                        ...prev,
                                        pdfOrientation: ori.value,
                                      }))
                                    }
                                    className={`py-1.5 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                                      active
                                        ? 'bg-[#22262E] text-white'
                                        : 'text-zinc-400 hover:text-zinc-200'
                                    }`}
                                  >
                                    {ori.label}
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          <div>
                            <p className="text-xs font-medium text-zinc-400 mb-2">{t(language, 'margins')}</p>
                            <div className="grid grid-cols-3 gap-1 p-1 bg-[#0B0C0E] rounded-lg border border-white/[0.07]">
                              {PDF_MARGINS.map((m) => {
                                const active = options.pdfMargin === m.value;
                                return (
                                  <button
                                    key={m.value}
                                    type="button"
                                    onClick={() =>
                                      setOptions((prev) => ({ ...prev, pdfMargin: m.value }))
                                    }
                                    className={`py-1.5 px-2 rounded-md text-xs font-medium font-mono tabular-nums transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                                      active
                                        ? 'bg-[#22262E] text-white'
                                        : 'text-zinc-400 hover:text-zinc-200'
                                    }`}
                                  >
                                    {m.label}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </section>

                <section className="py-6">
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="text-sm font-semibold text-zinc-100">{t(language, 'dimensions')}</h2>
                    {(currentDimensions.width !== image?.originalDimensions.width ||
                      currentDimensions.height !== image?.originalDimensions.height) && (
                      <button
                        type="button"
                        onClick={() => applyScalePreset(1)}
                        className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-zinc-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded"
                      >
                        <RotateCcw size={12} />
                        <span>{t(language, 'reset')}</span>
                      </button>
                    )}
                  </div>

                  <div className="flex items-end gap-2">
                    <div className="flex-1 min-w-0">
                      <label
                        htmlFor="input-width"
                        className="block text-xs font-medium text-zinc-400 mb-1.5"
                      >
                        {t(language, 'width')}
                      </label>
                      <div className="relative">
                        <input
                          id="input-width"
                          type="number"
                          min={1}
                          value={options.dimensions.width || ''}
                          onChange={(e) =>
                            handleDimensionChange('width', parseInt(e.target.value, 10) || 0)
                          }
                          className="w-full bg-[#0B0C0E] border border-white/[0.1] hover:border-white/[0.2] focus:border-blue-500 rounded-lg pl-3 pr-8 py-2 text-sm font-mono tabular-nums text-white outline-none transition-colors"
                        />
                        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-mono text-zinc-500">
                          px
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setOptions((prev) => ({
                          ...prev,
                          maintainAspectRatio: !prev.maintainAspectRatio,
                        }))
                      }
                      aria-label={
                        options.maintainAspectRatio
                          ? 'Proporzioni bloccate'
                          : 'Proporzioni sbloccate'
                      }
                      title={
                        options.maintainAspectRatio
                          ? 'Proporzioni bloccate'
                          : 'Proporzioni sbloccate'
                      }
                      className={`mb-0.5 h-[38px] w-[38px] shrink-0 rounded-lg border flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                        options.maintainAspectRatio
                          ? 'bg-blue-500/15 border-blue-500/40 text-blue-400'
                          : 'bg-[#0B0C0E] border-white/[0.1] text-zinc-500 hover:text-zinc-300'
                      }`}
                    >
                      {options.maintainAspectRatio ? <Link2 size={15} /> : <Unlink2 size={15} />}
                    </button>

                    <div className="flex-1 min-w-0">
                      <label
                        htmlFor="input-height"
                        className="block text-xs font-medium text-zinc-400 mb-1.5"
                      >
                        {t(language, 'height')}
                      </label>
                      <div className="relative">
                        <input
                          id="input-height"
                          type="number"
                          min={1}
                          value={options.dimensions.height || ''}
                          onChange={(e) =>
                            handleDimensionChange('height', parseInt(e.target.value, 10) || 0)
                          }
                          className="w-full bg-[#0B0C0E] border border-white/[0.1] hover:border-white/[0.2] focus:border-blue-500 rounded-lg pl-3 pr-8 py-2 text-sm font-mono tabular-nums text-white outline-none transition-colors"
                        />
                        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-mono text-zinc-500">
                          px
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 grid grid-cols-4 gap-1.5">
                    {SCALE_PRESETS.map((factor) => {
                      const active = activeScaleFactor === factor;
                      return (
                        <button
                          key={factor}
                          type="button"
                          onClick={() => applyScalePreset(factor)}
                          className={`py-1.5 rounded-md text-xs font-mono tabular-nums border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                            active
                              ? 'bg-white/[0.08] border-white/[0.2] text-white'
                              : 'bg-transparent border-white/[0.06] text-zinc-400 hover:text-zinc-200 hover:border-white/[0.14]'
                          }`}
                        >
                          {Math.round(factor * 100)}%
                        </button>
                      );
                    })}
                  </div>
                </section>

                <section className="py-6">
                  <h2 className="text-sm font-semibold text-zinc-100 mb-3">
                    {t(language, 'presets')}
                  </h2>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { label: 'Web 1920×1080', w: 1920, h: 1080 },
                      { label: 'Social 1080×1080', w: 1080, h: 1080 },
                      { label: 'Favicon 32×32', w: 32, h: 32 },
                      { label: 'Print A4 300dpi', w: 2480, h: 3508 },
                    ].map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() =>
                          setOptions((prev) => ({
                            ...prev,
                            dimensions: { width: preset.w, height: preset.h },
                            maintainAspectRatio: false,
                          }))
                        }
                        className="text-xs px-2 py-2 rounded-md border border-white/[0.08] text-zinc-300 hover:text-white hover:border-white/[0.2]"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </section>

                <section className="py-6">
                  <div className="flex items-center justify-between mb-3">
                    <h2 className="text-sm font-semibold text-zinc-100">
                      {t(language, 'targetSize')}
                    </h2>
                    <label className="inline-flex items-center gap-2 text-xs text-zinc-400">
                      <input
                        type="checkbox"
                        checked={options.enableTargetSize}
                        onChange={(e) =>
                          setOptions((prev) => ({ ...prev, enableTargetSize: e.target.checked }))
                        }
                      />
                      {t(language, 'targetSizeHint')}
                    </label>
                  </div>
                  {options.enableTargetSize && (
                    <input
                      type="number"
                      min={1}
                      value={options.targetSizeKB}
                      onChange={(e) =>
                        setOptions((prev) => ({
                          ...prev,
                          targetSizeKB: parseInt(e.target.value, 10) || 0,
                        }))
                      }
                      className="w-full bg-[#0B0C0E] border border-white/[0.1] rounded-lg px-3 py-2 text-sm text-white"
                    />
                  )}
                </section>

                <section className="py-6">
                  <h2 className="text-sm font-semibold text-zinc-100 mb-3">
                    {t(language, 'transforms')}
                  </h2>
                  <div className="flex flex-wrap gap-2 mb-3">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() =>
                        setOptions((prev) => ({
                          ...prev,
                          rotation: (prev.rotation + 270) % 360,
                        }))
                      }
                    >
                      {t(language, 'rotateLeft')}
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() =>
                        setOptions((prev) => ({
                          ...prev,
                          rotation: (prev.rotation + 90) % 360,
                        }))
                      }
                    >
                      {t(language, 'rotateRight')}
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() =>
                        setOptions((prev) => ({ ...prev, flipH: !prev.flipH }))
                      }
                    >
                      {t(language, 'flipH')}
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() =>
                        setOptions((prev) => ({ ...prev, flipV: !prev.flipV }))
                      }
                    >
                      {t(language, 'flipV')}
                    </Button>
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs text-zinc-400 mb-2">
                    <input
                      type="checkbox"
                      checked={!!options.crop}
                      onChange={(e) => {
                        if (e.target.checked) {
                          const dims = image?.originalDimensions || { width: 0, height: 0 };
                          setOptions((prev) => ({
                            ...prev,
                            crop: {
                              x: 0,
                              y: 0,
                              width: dims.width,
                              height: dims.height,
                            },
                          }));
                        } else {
                          setOptions((prev) => ({ ...prev, crop: null }));
                        }
                      }}
                    />
                    {t(language, 'enableCrop')}
                  </label>
                  {options.crop && (
                    <div className="grid grid-cols-2 gap-2">
                      {(['cropX', 'cropY', 'cropW', 'cropH'] as const).map((key, idx) => {
                        const field = ['x', 'y', 'width', 'height'][idx] as 'x' | 'y' | 'width' | 'height';
                        const value = options.crop ? options.crop[field] : 0;
                        return (
                          <div key={key}>
                            <label className="text-xs text-zinc-400">{t(language, key)}</label>
                            <input
                              type="number"
                              min={0}
                              value={value}
                              onChange={(e) => {
                                const v = parseInt(e.target.value, 10) || 0;
                                setOptions((prev) => {
                                  const base = prev.crop || {
                                    x: 0,
                                    y: 0,
                                    width: image?.originalDimensions.width || 0,
                                    height: image?.originalDimensions.height || 0,
                                  };
                                  return { ...prev, crop: { ...base, [field]: v } };
                                });
                              }}
                              className="w-full bg-[#0B0C0E] border border-white/[0.1] rounded-lg px-2 py-1.5 text-xs text-white"
                            />
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

                <section className="py-6">
                  <div className="flex items-center justify-between mb-3">
                    <label
                      htmlFor="input-filename"
                      className="text-sm font-semibold text-zinc-100"
                    >
                      {t(language, 'filename')}
                    </label>
                    <button
                      type="button"
                      onClick={openAIConsent}
                      disabled={isGeneratingName || !isOnline}
                      title={!isOnline ? t(language, 'offlineAI') : undefined}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-400 hover:text-blue-300 disabled:opacity-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded px-1 py-0.5"
                    >
                      <Sparkles
                        size={13}
                        className={isGeneratingName ? 'animate-pulse' : ''}
                      />
                      <span>{isGeneratingName ? t(language, 'analyzing') : t(language, 'suggestAI')}</span>
                    </button>
                  </div>

                  <div className="flex items-stretch rounded-lg border border-white/[0.1] hover:border-white/[0.2] focus-within:border-blue-500 bg-[#0B0C0E] overflow-hidden transition-colors">
                    <input
                      id="input-filename"
                      type="text"
                      value={options.filename}
                      onChange={(e) =>
                        setOptions((prev) => ({ ...prev, filename: e.target.value }))
                      }
                      className="flex-1 min-w-0 bg-transparent px-3 py-2.5 text-sm text-white placeholder-zinc-600 outline-none"
                      placeholder="nome-file"
                    />
                    <span className="flex items-center px-3 bg-white/[0.03] border-l border-white/[0.07] text-xs font-mono text-zinc-400 select-none">
                      .{currentExt}
                    </span>
                  </div>
                </section>

                <div className="pt-6">
                  <Button
                    onClick={handleDownload}
                    size="lg"
                    className="w-full"
                    isLoading={isProcessing}
                    icon={
                      downloadSuccess ? <Check size={18} /> : <Download size={18} />
                    }
                  >
                    {downloadSuccess
                      ? `${currentExt.toUpperCase()} ${t(language, 'downloaded')}`
                      : images.length > 1
                      ? `${t(language, 'export')} ${currentExt.toUpperCase()} (${images.length})`
                      : `${t(language, 'export')} ${currentExt.toUpperCase()}`}
                  </Button>
                </div>
              </div>
            </aside>
          </div>
        )}
      </main>

      {!isOnline && (
        <div className="w-full bg-amber-500/10 border-t border-amber-500/30 py-2 text-center text-xs text-amber-300">
          {t(language, 'offlineAI')}
        </div>
      )}

      <footer className="relative z-10 w-full border-t border-white/[0.06] py-5">
        <div className="max-w-6xl mx-auto px-5 md:px-8 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-zinc-500">
          <span>PixelForge</span>
          <span>{t(language, 'localProcessing')}</span>
          <span className="text-zinc-400">{t(language, 'copyright')}</span>
          <button
            type="button"
            onClick={() => setShowPrivacy(true)}
            className="text-zinc-400 hover:text-white transition-colors hover:underline"
          >
            {t(language, 'privacy')}
          </button>
          <a
            href="https://mtrdesign.me"
            target="_blank"
            rel="noopener noreferrer"
            className="text-zinc-400 hover:text-white transition-colors hover:underline"
          >
            Progettata da mtrdesign.me
          </a>
        </div>
      </footer>

      {aiConsentOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-2xl border border-white/[0.1] bg-[#121418] p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <h2 className="text-lg font-semibold text-white">{t(language, 'aiModalTitle')}</h2>
              <button
                type="button"
                onClick={() => setAiConsentOpen(false)}
                className="text-zinc-400 hover:text-white"
                aria-label="Chiudi"
              >
                <X size={18} />
              </button>
            </div>
            <p className="mt-3 text-sm text-zinc-400 leading-relaxed">
              {t(language, 'aiModalText')}
            </p>
            <p className="mt-2 text-sm text-zinc-400 leading-relaxed">
              {t(language, 'aiModalFallback')}
            </p>
            <div className="mt-5 flex flex-col sm:flex-row gap-2 justify-end">
              <Button variant="secondary" size="sm" onClick={applyLocalFilename}>
                {t(language, 'useLocalName')}
              </Button>
              <Button size="sm" onClick={confirmAIName} icon={<Sparkles size={14} />}>
                {t(language, 'sendToGemini')}
              </Button>
            </div>
          </div>
        </div>
      )}

      <canvas ref={canvasRef} className="hidden" />

      {showCookieBanner && (
        <CookieBanner
          onAccept={saveConsent}
          onReject={saveConsent}
          onOpenPrivacy={() => setShowPrivacy(true)}
        />
      )}
      <PrivacyPolicyModal open={showPrivacy} onClose={() => setShowPrivacy(false)} />
    </div>
  );
};

export default App;
