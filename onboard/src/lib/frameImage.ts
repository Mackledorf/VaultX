import type { VideoEditRecipe } from '../types';

export function createCroppedFrame(
  source: HTMLVideoElement | HTMLCanvasElement,
  crop: VideoEditRecipe['crop'],
  rotation: VideoEditRecipe['rotation'],
  filter?: string,
  maxWidth = Infinity,
  maxHeight = Infinity,
) {
  const width = source instanceof HTMLVideoElement ? source.videoWidth : source.width;
  const height = source instanceof HTMLVideoElement ? source.videoHeight : source.height;
  const oriented = document.createElement('canvas');
  oriented.width = rotation % 180 ? height : width;
  oriented.height = rotation % 180 ? width : height;
  const context = oriented.getContext('2d');
  if (!context) throw new Error('The browser could not create an image preview.');
  if (filter && typeof context.filter !== 'string') throw new Error('This browser cannot apply preview adjustments to an image.');
  context.filter = filter ?? 'none';
  if (filter && context.filter === 'none') throw new Error('This browser cannot apply preview adjustments to an image.');
  context.translate(oriented.width / 2, oriented.height / 2);
  context.rotate((rotation * Math.PI) / 180);
  context.drawImage(source, -width / 2, -height / 2);
  const cropWidth = Math.max(1, Math.round(crop.width * oriented.width));
  const cropHeight = Math.max(1, Math.round(crop.height * oriented.height));
  const scale = Math.min(1, maxWidth / cropWidth, maxHeight / cropHeight);
  const result = document.createElement('canvas');
  result.width = Math.max(1, Math.round(cropWidth * scale));
  result.height = Math.max(1, Math.round(cropHeight * scale));
  const resultContext = result.getContext('2d');
  if (!resultContext) throw new Error('The browser could not create an image preview.');
  resultContext.imageSmoothingQuality = 'high';
  resultContext.drawImage(oriented, crop.x * oriented.width, crop.y * oriented.height, cropWidth, cropHeight, 0, 0, result.width, result.height);
  return result;
}
