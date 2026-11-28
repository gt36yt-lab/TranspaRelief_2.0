import { ensureStorageCapacity } from "./localStorage";
import type { StoredEvidenceImage } from "../types";

const MAX_IMAGE_WIDTH = 600;
const MAX_IMAGE_BYTES = 250 * 1024;

export async function compressEvidenceImage(file: File): Promise<StoredEvidenceImage> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Choose an image file.");
  }
  if (file.size > 12 * 1024 * 1024) {
    throw new Error("Choose an image smaller than 12 MB.");
  }

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("This image could not be opened. Try a JPEG, PNG, or WebP image.");
  }

  try {
    const scale = Math.min(1, MAX_IMAGE_WIDTH / bitmap.width);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Image compression is unavailable in this browser.");
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (result) => result ? resolve(result) : reject(new Error("Image compression failed.")),
        "image/jpeg",
        0.7,
      );
    });
    if (blob.size > MAX_IMAGE_BYTES) {
      throw new Error("The compressed image is still too large. Choose a smaller image.");
    }

    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("Image preview could not be read."));
      reader.onerror = () => reject(new Error("Image preview could not be read."));
      reader.readAsDataURL(blob);
    });
    ensureStorageCapacity("transparelief.evidence-preview", dataUrl);
    return { fileName: file.name, dataUrl };
  } finally {
    bitmap.close();
  }
}
