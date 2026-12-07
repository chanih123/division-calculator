// Browser only: shrinks a receipt photo before upload (a phone photo of several MB
// becomes a JPEG of a few hundred KB).
import { fitWithin } from "./validation";

export const RECEIPT_MAX_SIDE = 1600;
export const RECEIPT_JPEG_QUALITY = 0.8;

export async function compressImage(file: Blob): Promise<Blob> {
  // "from-image" applies the photo's rotation, so portrait photos stay upright.
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    const { width, height } = fitWithin(bitmap.width, bitmap.height, RECEIPT_MAX_SIDE);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("no 2d canvas");
    // JPEG has no transparency: a white background instead of black.
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(bitmap, 0, 0, width, height);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("toBlob failed"))), "image/jpeg", RECEIPT_JPEG_QUALITY),
    );
  } finally {
    bitmap.close();
  }
}
