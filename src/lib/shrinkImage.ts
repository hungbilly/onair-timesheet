// Makes a receipt photo smaller before it is uploaded, so receipts do not fill the storage quota.
// Anything that cannot be made smaller safely (PDF, GIF, a photo this browser cannot open) is returned as it is:
// saving an expense must never fail because of this step.

const SMALL_ENOUGH = 300 * 1024; // already small: leave it alone
const SHORT_SIDE = 1400; // keeps small print readable, also on a long receipt or screenshot
const MAX_PIXELS = 8_000_000;
const QUALITY = 0.75;

export function targetSize(width: number, height: number) {
  const scale = Math.min(1, SHORT_SIDE / Math.min(width, height), Math.sqrt(MAX_PIXELS / (width * height)));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

// <img> is used because it applies the photo's rotation and, on iPhone and Mac, also opens HEIC.
async function openImage(file: File) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return image;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function shrinkImage(file: File): Promise<File> {
  const isPhoto = /^image\//.test(file.type) || /\.(hei[cf])$/i.test(file.name);
  if (!isPhoto || /gif|svg/.test(file.type) || file.size <= SMALL_ENOUGH) return file;

  const canvas = document.createElement("canvas");
  try {
    const image = await openImage(file);
    const size = targetSize(image.naturalWidth, image.naturalHeight);
    canvas.width = size.width;
    canvas.height = size.height;
    const context = canvas.getContext("2d");
    if (!context) return file;
    // JPEG has no transparency; without this a see-through PNG turns black.
    context.fillStyle = "#fff";
    context.fillRect(0, 0, size.width, size.height);
    context.imageSmoothingQuality = "high";
    context.drawImage(image, 0, 0, size.width, size.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", QUALITY));
    if (!blob || blob.type !== "image/jpeg" || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.[^.]*$/, "") + ".jpg", { type: "image/jpeg" });
  } catch (error) {
    console.warn("Receipt photo uploaded at its original size:", error);
    return file;
  } finally {
    // iPhone keeps canvas memory until the size is set to zero.
    canvas.width = 0;
    canvas.height = 0;
  }
}
