export type ImageFormat = 'image/jpeg' | 'image/png' | 'image/webp' | 'application/pdf';

export type PdfPageSize = 'fit' | 'a4' | 'letter';
export type PdfOrientation = 'auto' | 'portrait' | 'landscape';

export interface ImageDimensions {
  width: number;
  height: number;
}

export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ProcessingOptions {
  format: ImageFormat;
  quality: number; // 0 to 1
  dimensions: ImageDimensions;
  maintainAspectRatio: boolean;
  filename: string;
  pdfPageSize: PdfPageSize;
  pdfOrientation: PdfOrientation;
  pdfMargin: number; // in mm for fixed page sizes
  targetSizeKB: number;
  enableTargetSize: boolean;
  rotation: number;
  flipH: boolean;
  flipV: boolean;
  crop: CropRect | null;
}

export interface LoadedImage {
  file: File;
  previewUrl: string;
  originalDimensions: ImageDimensions;
  base64Data?: string; // For Gemini analysis
}
