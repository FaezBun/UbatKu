// UbatKu — shared client-side image handling: compress to ≤1600px JPEG base64
// before upload (protects the ~5MB limit, design.md §6), while keeping the
// ORIGINAL file in memory for FE-03 side-by-side review — the compressed
// preview cannot recover small print the user needs to verify.
export type ImageData = {
  imageBase64: string;
  mimeType: "image/jpeg" | "image/png" | "image/webp";
  preview: string;
  /** Original file as a data URL — full detail, memory-only, never persisted. */
  original: string;
};

const readFile = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

export async function fileToCompressedBase64(file: File): Promise<ImageData> {
  // Keep the original regardless of the compression path below.
  const original = await readFile(file);
  try {
    const bitmap = await createImageBitmap(file);
    const max = 1600;
    const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
    const w = Math.max(1, Math.round(bitmap.width * scale));
    const h = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("no canvas");
    ctx.drawImage(bitmap, 0, 0, w, h);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
    return {
      imageBase64: dataUrl.split(",")[1] ?? "",
      mimeType: "image/jpeg",
      preview: dataUrl,
      original,
    };
  } catch {
    // Fallback: no compression.
    return {
      imageBase64: original.split(",")[1] ?? "",
      mimeType: (file.type === "image/png" || file.type === "image/webp"
        ? file.type
        : "image/jpeg") as ImageData["mimeType"],
      preview: original,
      original,
    };
  }
}
