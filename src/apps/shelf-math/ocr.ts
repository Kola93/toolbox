import type { Worker } from 'tesseract.js';

let workerPromise: Promise<Worker> | null = null;
let progressCb: ((p: number, status: string) => void) | null = null;

// The engine (~3 MB) and English data (~2 MB) download from a CDN on first use and are then cached by the WebView.
// Images are recognised on the device and never uploaded.
function getWorker(): Promise<Worker> {
  if (!workerPromise) {
    workerPromise = import('tesseract.js')
      .then(({ createWorker }) =>
        createWorker('eng', 1, {
          logger: (m) => progressCb?.(m.progress ?? 0, m.status ?? ''),
        }),
      )
      .catch((e) => {
        workerPromise = null;
        throw e;
      });
  }
  return workerPromise;
}

async function loadImage(file: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally {
    // Decoding is done; the element keeps its pixels.
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
}

function draw(img: HTMLImageElement, maxSide: number, grayscale: boolean): HTMLCanvasElement {
  const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * scale);
  c.height = Math.round(img.naturalHeight * scale);
  const ctx = c.getContext('2d')!;
  if (grayscale) ctx.filter = 'grayscale(1) contrast(1.3)';
  ctx.drawImage(img, 0, 0, c.width, c.height);
  return c;
}

export interface OcrResult {
  text: string;
  thumb: string;
}

export async function recognizeLabel(file: Blob, onProgress?: (p: number, status: string) => void): Promise<OcrResult> {
  progressCb = onProgress ?? null;
  const img = await loadImage(file);
  const thumb = draw(img, 160, false).toDataURL('image/jpeg', 0.6);
  // Phone photos are 12+ MP; ~1600 px keeps label text legible while staying fast.
  const canvas = draw(img, 1600, true);
  const worker = await getWorker();
  const { data } = await worker.recognize(canvas);
  progressCb = null;
  return { text: data.text, thumb };
}

export async function thumbnail(file: Blob): Promise<string> {
  return draw(await loadImage(file), 160, false).toDataURL('image/jpeg', 0.6);
}
