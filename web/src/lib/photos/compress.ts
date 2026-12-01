const MAX_EDGE = 1600;
const TARGET_BYTES = 300 * 1024;
const QUALITIES = [0.8, 0.7, 0.6] as const;

export type CompressedImage = {
  blob: Blob;
  size: number;
  overTarget: boolean;
};

function draw(file: File): Promise<HTMLCanvasElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, MAX_EDGE / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        URL.revokeObjectURL(url);
        reject(new Error("canvas 不可用"));
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("图片读取失败"));
    };
    img.src = url;
  });
}

function toWebp(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("WebP 编码失败"))),
      "image/webp",
      quality,
    );
  });
}

// canvas 重编码天然剥离 EXIF；返回首个 ≤300KB 的结果，否则最低质量放行并标记
export async function compressImage(file: File): Promise<CompressedImage> {
  const canvas = await draw(file);
  let last: Blob | null = null;
  for (const q of QUALITIES) {
    const blob = await toWebp(canvas, q);
    last = blob;
    if (blob.size <= TARGET_BYTES) {
      return { blob, size: blob.size, overTarget: false };
    }
  }
  return { blob: last!, size: last!.size, overTarget: last!.size > TARGET_BYTES };
}
