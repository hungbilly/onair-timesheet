import { supabase } from "@/integrations/supabase/client";
import { shrinkImage } from "./shrinkImage";

// Uploads one receipt or bill and returns its path in the "receipts" bucket.
export async function uploadReceipt(original: File): Promise<string> {
  const file = await shrinkImage(original);
  const path = `${crypto.randomUUID()}.${file.name.split(".").pop()}`;
  const { error } = await supabase.storage.from("receipts").upload(path, file);
  if (error) throw error;
  return path;
}
