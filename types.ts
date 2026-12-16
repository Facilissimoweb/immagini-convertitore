export type ImageFormat = 'image/jpeg' | 'image/png' | 'image/webp';

export interface ImageDimensions {
  width: number;
  height: number;
}

export interface ProcessingOptions {
  format: ImageFormat;
  quality: number; // 0 to 1
  dimensions: ImageDimensions;
  maintainAspectRatio: boolean;
  filename: string;
}

export interface LoadedImage {
  file: File;
  previewUrl: string;
  originalDimensions: ImageDimensions;
  base64Data?: string; // For Gemini analysis
}
