// Сжатие в браузере перед загрузкой (Студия и импорт).
// Фото: длинная сторона до 2560 px, WebP 85%. Видео: длинная сторона до 1920 px, H.264 + AAC в MP4
// через WebCodecs (библиотека mediabunny грузится только когда есть видео).
// Если сжатие не вышло или файл стал больше, уходит оригинал.

const PHOTO_SIDE = 2560;
const PHOTO_MIN = 1.5 * 1024 * 1024; // меньше и так нормально
const VIDEO_SIDE = 1920;
const VIDEO_MIN = 15 * 1024 * 1024;
export const VIDEO_LIMIT = 90 * 1024 * 1024; // столько принимает сервер

const rename = (name: string, ext: string) => `${name.replace(/\.[^.]+$/, '') || 'file'}.${ext}`;

export async function compressImage(file: File): Promise<File> {
  if (!/^image\/(jpeg|png|webp|heic|heif|avif)$/.test(file.type) && !/\.(jpe?g|png|webp|heic|heif|avif)$/i.test(file.name)) return file;
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    return file; // браузер не умеет этот формат - пусть разбирается сервер
  }
  const scale = Math.min(1, PHOTO_SIDE / Math.max(bmp.width, bmp.height));
  if (scale === 1 && file.size <= PHOTO_MIN && /jpe?g|png|webp/.test(file.type)) {
    bmp.close();
    return file;
  }
  const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/webp', 0.85));
  if (!blob || blob.type !== 'image/webp' || blob.size >= file.size) return file;
  return new File([blob], rename(file.name, 'webp'), { type: 'image/webp' });
}

export async function compressVideo(file: File, progress?: (p: number) => void): Promise<File> {
  if (!/^video\//.test(file.type) && !/\.(mp4|mov|m4v|webm|mkv)$/i.test(file.name)) return file;
  if (typeof VideoEncoder === 'undefined') return file; // нет WebCodecs
  const mb = await import('mediabunny');
  const input = new mb.Input({ source: new mb.BlobSource(file), formats: mb.ALL_FORMATS });
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track) return file;
    const long = Math.max(track.displayWidth, track.displayHeight);
    if (long <= VIDEO_SIDE && file.size <= VIDEO_MIN) return file;
    const scale = Math.min(1, VIDEO_SIDE / long);
    // чётные размеры, иначе H.264 капризничает
    const even = (n: number) => Math.max(2, Math.round((n * scale) / 2) * 2);
    const target = new mb.BufferTarget();
    const output = new mb.Output({ format: new mb.Mp4OutputFormat({ fastStart: 'in-memory' }), target });
    const conv = await mb.Conversion.init({
      input,
      output,
      video: { width: even(track.displayWidth), height: even(track.displayHeight), fit: 'contain', codec: 'avc', bitrate: mb.QUALITY_HIGH, frameRate: 30, forceTranscode: true },
      audio: { codec: 'aac', bitrate: 128_000 },
      showWarnings: false,
    });
    if (!conv.isValid) return file;
    if (progress) conv.onProgress = (p) => progress(p);
    await conv.execute();
    const buf = target.buffer;
    if (!buf || buf.byteLength >= file.size) return file;
    return new File([buf], rename(file.name, 'mp4'), { type: 'video/mp4' });
  } catch (e) {
    console.warn('видео не сжалось', e);
    return file;
  } finally {
    input.dispose?.();
  }
}

/** Сжать любой файл; progress получает 0..1 для видео */
export const compress = (f: File, progress?: (p: number) => void) =>
  /^video\//.test(f.type) || /\.(mp4|mov|m4v|webm|mkv)$/i.test(f.name) ? compressVideo(f, progress) : compressImage(f);

const mbs = (n: number) => `${(n / 1024 / 1024).toFixed(n < 10 * 1024 * 1024 ? 1 : 0)} МБ`;
export const sizeLine = (a: number, b: number) => (b < a ? `${mbs(a)} → ${mbs(b)}` : mbs(a));
