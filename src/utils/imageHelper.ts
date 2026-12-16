/**
 * Client-side image compression and URL sanitization utilities for branding logos.
 * Keeps uploaded logos compact for Firestore persistence and guards against unsafe URL schemes.
 */

export const sanitizeImageSrc = (src?: string): string | undefined => {
  if (!src) return undefined;
  const trimmed = src.trim();
  if (!trimmed) return undefined;

  // Allow safe raster base64 data URLs only (avoid raw SVG/HTML data URLs)
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return undefined;
  }

  return undefined;
};

export const sanitizeExternalUrl = (url?: string): string | undefined => {
  if (!url) return undefined;
  const trimmed = url.trim();
  if (!trimmed) return undefined;

  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if ((parsed.protocol === 'https:' || parsed.protocol === 'http:') && parsed.hostname.includes('.')) {
      return parsed.toString();
    }
  } catch {
    return undefined;
  }
  return undefined;
};

export const compressImageToDataUrl = async (
  file: File,
  maxDimension = 256
): Promise<string> => {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please select a valid image file (PNG, JPG, WebP, or SVG).');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('Image file is too large. Please choose a file under 10 MB.');
  }

  const objectUrl = URL.createObjectURL(file);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Could not decode the selected image file.'));
      image.src = objectUrl;
    });

    const naturalWidth = img.naturalWidth || maxDimension;
    const naturalHeight = img.naturalHeight || maxDimension;
    const scale = Math.min(1, maxDimension / Math.max(naturalWidth, naturalHeight));
    const targetWidth = Math.max(1, Math.round(naturalWidth * scale));
    const targetHeight = Math.max(1, Math.round(naturalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas image processing is unavailable in this browser.');
    }

    ctx.clearRect(0, 0, targetWidth, targetHeight);
    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

    let dataUrl = canvas.toDataURL('image/png');
    if (dataUrl.length > 160_000) {
      dataUrl = canvas.toDataURL('image/webp', 0.85);
    }
    if (dataUrl.length > 220_000) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.8);
    }
    if (dataUrl.length > 250_000) {
      throw new Error('Compressed logo image is still too large. Please use a simpler or smaller image.');
    }

    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
};
