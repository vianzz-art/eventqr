import QRCode from 'qrcode';

export const REGISTRATION_ID_REGEX = /^[A-Za-z0-9_-]{3,}$/;

export function isValidRegistrationId(id: string): boolean {
  if (!id) return false;
  return REGISTRATION_ID_REGEX.test(id.trim());
}

/**
 * Generates QR Code Data URL containing ONLY the Registration ID.
 * Error correction level 'H' (High) for maximum smartphone camera resilience.
 */
export async function generateQrDataUrl(registrationId: string): Promise<string> {
  const cleanId = registrationId.trim().toUpperCase();
  return QRCode.toDataURL(cleanId, {
    errorCorrectionLevel: 'H',
    margin: 2,
    scale: 10,
    width: 400,
    color: {
      dark: '#0f172a',
      light: '#ffffff',
    },
  });
}

/**
 * Generates an SVG string of the QR Code
 */
export async function generateQrSvg(registrationId: string): Promise<string> {
  const cleanId = registrationId.trim().toUpperCase();
  return QRCode.toString(cleanId, {
    type: 'svg',
    errorCorrectionLevel: 'H',
    margin: 2,
    color: {
      dark: '#0f172a',
      light: '#ffffff',
    },
  });
}

/**
 * Trigger browser file download of the QR code PNG
 */
export function downloadQrPng(dataUrl: string, filename: string) {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename.endsWith('.png') ? filename : `${filename}.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
