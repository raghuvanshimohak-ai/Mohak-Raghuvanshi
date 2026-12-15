import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { storage } from '../firebase';
import { getActiveAuthToken, isPhoneSessionActive } from '../services/authSession';

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

/**
 * Compresses an image client-side via HTML5 Canvas before uploading.
 */
export async function compressImageFile(file: File, maxDimension = 1280, quality = 0.8): Promise<Blob> {
  if (!ALLOWED_TYPES.has(file.type)) {
    throw new Error('Only JPG, PNG, and WebP photos are supported.');
  }
  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new Error('Each photo must be under 5 MB before compression.');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Could not decode the selected image.'));
    image.src = dataUrl;
  });

  let { width, height } = img;
  if (width > maxDimension || height > maxDimension) {
    const ratio = Math.min(maxDimension / width, maxDimension / height);
    width = Math.round(width * ratio);
    height = Math.round(height * ratio);
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Image compression is not supported in this browser.');
  ctx.drawImage(img, 0, 0, width, height);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Failed to compress image.'));
          return;
        }
        resolve(blob);
      },
      'image/jpeg',
      quality,
    );
  });
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to encode compressed photo.'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Uploads compressed listing photo to Cloud Storage (Firebase Auth) or backend upload route (Phone OTP session).
 */
export async function uploadListingPhoto(listingId: string, file: File): Promise<string> {
  const compressed = await compressImageFile(file);

  if (isPhoneSessionActive()) {
    const token = await getActiveAuthToken();
    const base64 = await blobToBase64(compressed);
    const resp = await fetch('/api/session-store/upload-photo', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ base64 }),
    });
    const data = await resp.json();
    if (!resp.ok || !data.url) {
      throw new Error(data.error || 'Could not upload photo.');
    }
    return data.url as string;
  }

  const safeId = listingId.replace(/[^a-zA-Z0-9_-]/g, '_');
  const fileName = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}.jpg`;
  const storageRef = ref(storage, `listings/${safeId}/${fileName}`);

  await uploadBytes(storageRef, compressed, {
    contentType: 'image/jpeg',
    cacheControl: 'public, max-age=31536000',
  });

  return getDownloadURL(storageRef);
}
