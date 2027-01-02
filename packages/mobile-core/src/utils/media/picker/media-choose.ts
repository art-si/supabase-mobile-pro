import { mediaSignature } from '../media-signature';
import { runtimeFailure } from '../../errors/runtime-failure';
import { withMediaPickerPage } from './media-picker-session';
// #ifdef APP-HARMONY
import { readLocalMediaSize } from '../native-media-file';
// #endif

export interface ChosenMedia {
  path: string;
  kind: "image" | "video";
  size: number;
  duration?: number;
  poster?: string;
  notice?: string;
  release?: () => void;
}
export type MediaChooseSource = "camera" | "album";

// #ifndef H5
function selectionFailed(resolve: (files: ChosenMedia[]) => void, reject: (error: Error) => void) {
  return (error: { errMsg?: string; errCode?: number }) => {
    const failure = nativeSelectionError(error);
    if (failure) reject(failure);
    else resolve([]);
  };
}

function nativeSelectionError(error: { errMsg?: string; errCode?: number }) {
  const nativeMessage = String(error.errMsg || '');
  const failure = runtimeFailure(error);
  if (failure === 'cancel') return undefined;
  const code = /not declared|not configured|incomplete privacy/i.test(nativeMessage) ? 'MEDIA_PRIVACY_UNDECLARED'
    : /privacy|agreement/i.test(nativeMessage) ? 'MEDIA_PRIVACY_REQUIRED'
    : failure === 'permission'
      ? 'MEDIA_PERMISSION_DENIED' : 'MEDIA_SELECTION_FAILED';
  return Object.assign(new Error(code), { code, nativeMessage, nativeCode: error.errCode });
}
// #endif

export function chooseAvatarImage(): Promise<ChosenMedia[]> {
  // #ifdef APP-HARMONY
  return withMediaPickerPage(() => new Promise<ChosenMedia[]>((resolve, reject) => {
    uni.chooseImage({
      count: 1,
      sourceType: ['album', 'camera'],
      albumMode: 'system',
      // Materialize the system selection as a local image for the canvas.
      sizeType: ['compressed'],
      success(result) {
        const files = result.tempFiles;
        const photo = Array.isArray(files) ? files[0] : files;
        const path = (photo && 'path' in photo && photo.path) || result.tempFilePaths?.[0];
        if (!path) return resolve([]);
        const selected = (size: number) => resolve([{ path, kind: 'image', size }]);
        if (photo?.size && Number.isSafeInteger(photo.size)) selected(photo.size);
        else readLocalMediaSize(uni, path, selected, reject);
      },
      fail: selectionFailed(resolve, reject),
    });
  }));
  // #endif
  // #ifndef APP-HARMONY
  return chooseMediaFiles(1, ['image']);
  // #endif
}

/** Bounded signature inspection for a local selection hint, not format validation. */
export function imageSelectionNotice(bytes: Uint8Array) {
  const tag = mediaSignature(bytes);
  const gif = tag(0, 'GIF87a') || tag(0, 'GIF89a');
  const animatedWebp = bytes.length >= 30 && tag(0, 'RIFF') && tag(8, 'WEBP') && tag(12, 'VP8X') && Boolean(bytes[20]! & 2);
  const animatedAvif = bytes.length >= 16 && tag(4, 'ftyp') && tag(8, 'avis');
  return gif || animatedWebp || animatedAvif ? '动图将按静态首帧保存' : '';
}
export function chooseMediaFiles(
  count: number,
  accept: readonly ("image" | "video")[] = ["image", "video"],
  source?: MediaChooseSource,
): Promise<ChosenMedia[]> {
  if (count < 1 || (source === "camera" && !accept.includes("image")))
    return Promise.resolve([]);
  const maximum = source === "camera" ? 1 : count;
  const kinds: readonly ("image" | "video")[] = source === "camera" ? ["image"] : accept;
  // #ifdef H5
  return new Promise((resolve, reject) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = source === "camera" ? "image/*" : [
      ...(kinds.includes("image") ? ["image/jpeg", "image/png", "image/webp", "image/gif", "image/bmp", "image/avif", "image/heic", "image/heif", ".webp", ".gif", ".bmp", ".avif", ".heic", ".heif"] : []),
      ...(kinds.includes("video") ? ["video/*", "video/mp4", "video/quicktime", ".mp4", ".mov", ".m4v", ".webm", ".mkv", ".ts", ".mts", ".m2ts", ".ogv"] : []),
    ].join(",");
    if (source === "camera") input.setAttribute("capture", "environment");
    input.multiple = maximum > 1;
    input.style.display = "none";
    document.body.appendChild(input);
    let settled = false;
    const finish = () => {
      if (settled) return false;
      window.removeEventListener('pointerdown', onReturn, true);
      window.removeEventListener('keydown', onReturn, true);
      window.removeEventListener('pagehide', onReturn);
      settled = true; input.remove(); return true;
    };
    // Some embedded browsers return to the page without firing cancel.
    // Focus can precede a valid change, so wait for the next interaction.
    function onReturn() {
      if (!input.files?.length && finish()) resolve([]);
    }
    window.addEventListener('pointerdown', onReturn, true);
    window.addEventListener('keydown', onReturn, true);
    window.addEventListener('pagehide', onReturn);
    input.addEventListener('cancel', onReturn, { once: true });
    input.addEventListener(
      "change",
      async () => {
        if (!finish()) return;
        const files = Array.from(input.files || []);
        if (files.length > maximum) {
          reject(
            Object.assign(new Error("MEDIA_LIMIT"), { code: "MEDIA_LIMIT" }),
          );
          return;
        }
        resolve(
          await Promise.all(files.map(async (file) => {
            let notice = '';
            try { notice = imageSelectionNotice(new Uint8Array(await file.slice(0, 64).arrayBuffer())); } catch { /* Preparation reports unreadable files. */ }
            const path = URL.createObjectURL(file);
            return {
              path,
              size: file.size,
              notice,
              kind:
                file.type.startsWith("video/") ||
                /\.(mp4|mov|m4v|webm|mkv|ts|mts|m2ts|ogv)$/i.test(file.name)
                  ? "video" as const
                  : "image" as const,
              release: () => URL.revokeObjectURL(path),
            };
          })),
        );
      },
      { once: true },
    );
    try { input.click(); }
    catch (error) { if (finish()) reject(error); }
  });
  // #endif
  // #ifndef H5
  return withMediaPickerPage(() => new Promise<ChosenMedia[]>((resolve, reject) => {
    if (typeof uni.chooseMedia !== 'function') {
      reject(Object.assign(new Error('MEDIA_SELECTION_UNAVAILABLE'), { code: 'MEDIA_SELECTION_UNAVAILABLE' }));
      return;
    }
    uni.chooseMedia({
      count: maximum,
      mediaType: [...kinds],
      sourceType: source ? [source] : ["album", "camera"],
      sizeType: ["original"],
      success(result) {
        resolve(
          result.tempFiles.map((file) => ({
            path: file.tempFilePath,
            kind: file.fileType === "video" ? "video" : "image",
            size: file.size,
            duration: file.duration,
            poster: file.thumbTempFilePath,
          })),
        );
      },
      fail: selectionFailed(resolve, reject),
    });
  }));
  // #endif
}
