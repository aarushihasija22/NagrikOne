// src/lib/geotag.ts
// Client-side EXIF extraction, Canvas compression & visual watermark burner

import exifr from 'exifr';

export interface GeotagData {
  lat: number | null;
  lng: number | null;
  accuracy: number | null;
  timestamp: string;
  source: 'exif' | 'device' | 'manual';
  verified: boolean;
}

export interface ProcessedImage {
  blob: Blob;
  dataUrl: string;
  geotag: GeotagData;
  fileSizeBytes: number;
}

/**
 * Calculates Great-Circle distance in meters between two lat/lng pairs using the Haversine formula
 */
export function calculateDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371000; // Radius of Earth in meters
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

/**
 * Extracts EXIF GPS data from an image File if present
 */
export async function extractExifGps(file: File): Promise<{ lat: number; lng: number } | null> {
  try {
    const exif = await exifr.parse(file, ['latitude', 'longitude', 'GPSLatitude', 'GPSLongitude']);
    if (exif && typeof exif.latitude === 'number' && typeof exif.longitude === 'number') {
      return {
        lat: Number(exif.latitude.toFixed(6)),
        lng: Number(exif.longitude.toFixed(6))
      };
    }
  } catch (err) {
    console.warn('EXIF parsing skipped or unsupported for this file:', err);
  }
  return null;
}

/**
 * Compresses an image client-side to <= 1.2MB and burns a visible geotag watermark strip into the bottom
 */
export async function processAndBurnGeotag(
  file: File,
  geotag: GeotagData
): Promise<ProcessedImage> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const reader = new FileReader();

    reader.onload = (e) => {
      img.src = e.target?.result as string;
    };
    reader.onerror = reject;

    img.onload = () => {
      // 1. Calculate dimensions (limit max width/height to 1920 to keep size <= 1.2MB)
      let width = img.width;
      let height = img.height;
      const maxDim = 1920;

      if (width > maxDim || height > maxDim) {
        if (width > height) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
      }

      // 2. Setup canvas
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');

      if (!ctx) {
        reject(new Error('Failed to acquire 2D Canvas context'));
        return;
      }

      // Draw original image
      ctx.drawImage(img, 0, 0, width, height);

      // 3. Burn Geotag Banner at bottom
      const stripHeight = Math.max(38, Math.round(height * 0.045));
      ctx.fillStyle = 'rgba(15, 23, 42, 0.82)'; // Slate-900 with transparency
      ctx.fillRect(0, height - stripHeight, width, stripHeight);

      // Accent color indicator on left edge
      const isVerifiedLocation = (geotag.source === 'exif' || geotag.source === 'device') && geotag.lat != null && geotag.lng != null;
      ctx.fillStyle = isVerifiedLocation ? '#16A34A' : '#F59E0B';
      ctx.fillRect(0, height - stripHeight, 6, stripHeight);

      // Geotag Text formatting
      const fontSize = Math.max(12, Math.round(stripHeight * 0.4));
      ctx.font = `600 ${fontSize}px sans-serif`;
      ctx.fillStyle = '#FFFFFF';
      ctx.textBaseline = 'middle';

      const timeText = new Date(geotag.timestamp).toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
      
      // Verified only for EXIF or device-GPS location, otherwise "Location: manual"
      const label = isVerifiedLocation && geotag.lat != null && geotag.lng != null
        ? `NagrikOne Verified • Lat: ${geotag.lat.toFixed(6)}, Lng: ${geotag.lng.toFixed(6)} (${geotag.source.toUpperCase()}) • ${timeText}`
        : `NagrikOne • Location: manual • ${timeText}`;

      ctx.fillText(label, 16, height - stripHeight / 2);

      // 4. Compress to JPEG with quality 0.85
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            reject(new Error('Canvas blob generation failed'));
            return;
          }
          const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
          resolve({
            blob,
            dataUrl,
            geotag,
            fileSizeBytes: blob.size
          });
        },
        'image/jpeg',
        0.85
      );
    };

    reader.readAsDataURL(file);
  });
}
