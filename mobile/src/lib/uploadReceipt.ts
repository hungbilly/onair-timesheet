import { randomUUID } from "expo-crypto";
import { File } from "expo-file-system";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { Platform } from "react-native";
import { supabase } from "@/integrations/supabase/client";

/** A photo or PDF chosen on the phone. */
export type Picked = { uri: string; name: string; type: string; size?: number };

const SMALL_ENOUGH = 300 * 1024; // already small: leave it alone
const SHORT_SIDE = 1400; // keeps small print readable, also on a long receipt or screenshot
const MAX_PIXELS = 8_000_000;
const QUALITY = 0.75;

// The same sizes as the website.
export function targetSize(width: number, height: number) {
  const scale = Math.min(1, SHORT_SIDE / Math.min(width, height), Math.sqrt(MAX_PIXELS / (width * height)));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

// iPhone photos can be HEIC, which many computers cannot open, so every photo that is not a small JPEG or PNG becomes a JPEG.
async function shrink(file: Picked): Promise<Picked> {
  if (!file.type.startsWith("image/")) return file;
  if (/jpe?g|png/.test(file.type) && file.size != null && file.size <= SMALL_ENOUGH) return file;
  try {
    const whole = await ImageManipulator.manipulate(file.uri).renderAsync(); // turned the right way up
    const small = await ImageManipulator.manipulate(whole).resize(targetSize(whole.width, whole.height)).renderAsync();
    const saved = await small.saveAsync({ compress: QUALITY, format: SaveFormat.JPEG });
    return { uri: saved.uri, name: "receipt.jpg", type: "image/jpeg" };
  } catch (error) {
    // Saving an expense must never fail because of this step.
    console.warn("Receipt photo uploaded at its original size:", error);
    return file;
  }
}

const extension = (file: Picked) =>
  file.type === "image/jpeg" ? "jpg" : file.type === "application/pdf" ? "pdf" : file.type === "image/png" ? "png" : file.name.match(/\.(\w+)$/)?.[1].toLowerCase() || "jpg";

// Uploads one receipt or bill and returns its path in the "receipts" bucket.
export async function uploadReceipt(original: Picked): Promise<string> {
  const file = await shrink(original);
  const bytes = Platform.OS === "web" ? await (await fetch(file.uri)).arrayBuffer() : await new File(file.uri).arrayBuffer();
  const path = `${randomUUID()}.${extension(file)}`;
  const { error } = await supabase.storage.from("receipts").upload(path, bytes, { contentType: file.type });
  if (error) throw error;
  return path;
}

export const receiptUrl = (path: string) => supabase.storage.from("receipts").getPublicUrl(path).data.publicUrl;
