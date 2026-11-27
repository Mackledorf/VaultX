import type { VideoEditRecipe } from '../types';

export const PLAYBACK_RATE_MIN = 0.2;
export const PLAYBACK_RATE_MAX = 1.7;
const ROTATIONS = [0, 90, 180, 270] as const;
const ADJUSTMENT_NAMES = [
  'exposure',
  'brilliance',
  'highlights',
  'shadows',
  'contrast',
  'brightness',
  'saturation',
  'vibrance',
  'sharpness',
  'definition',
  'clarity',
  'denoise',
] as const;
const INCREASE_ONLY_ADJUSTMENTS = new Set(['sharpness', 'definition', 'clarity', 'denoise']);
const LIGHTING_ADJUSTMENTS = new Set(['exposure', 'brilliance', 'highlights', 'shadows', 'contrast', 'brightness']);

export function isIncreaseOnlyAdjustment(name: string) {
  return INCREASE_ONLY_ADJUSTMENTS.has(name);
}

export function getAdjustmentRange(name: string) {
  if (LIGHTING_ADJUSTMENTS.has(name)) return { min: -50, max: 50, step: 5 };
  return { min: isIncreaseOnlyAdjustment(name) ? 0 : -100, max: 100, step: 10 };
}

export function normalizeEditRecipe(value: unknown, sourceDuration: number): VideoEditRecipe {
  if (!Number.isFinite(sourceDuration) || sourceDuration <= 0) {
    throw new Error('Could not read the source video duration.');
  }
  const recipe = asRecord(value, 'Editing settings are required.');
  const rawSegments = Array.isArray(recipe.segments)
    ? recipe.segments
    : [{ startTime: recipe.startTime, endTime: recipe.endTime }];
  if (!rawSegments.length) {
    throw new Error('Keep at least one video section.');
  }

  const segments: VideoEditRecipe['segments'] = [];
  let previousEnd = 0;
  for (const rawSegment of rawSegments) {
    const segment = asRecord(rawSegment, 'Video section settings are invalid.');
    const startTime = finiteNumber(segment.startTime, 'Section start');
    const endTime = finiteNumber(segment.endTime, 'Section end');
    if (startTime < previousEnd || endTime <= startTime || endTime > sourceDuration) {
      throw new Error('Choose non-overlapping video sections within the source video.');
    }
    const playbackRate = finiteNumber(segment.playbackRate ?? 1, 'Playback speed');
    if (
      playbackRate < PLAYBACK_RATE_MIN
      || playbackRate > PLAYBACK_RATE_MAX
      || Math.abs(playbackRate * 10 - Math.round(playbackRate * 10)) > 1e-8
    ) {
      throw new Error('Playback speed must be between 0.2x and 1.7x in 0.1x increments.');
    }
    const crop = segment.crop === undefined ? undefined : normalizeCrop(segment.crop);
    segments.push({ startTime, endTime, playbackRate, ...(crop ? { crop } : {}) });
    previousEnd = endTime;
  }
  const rotation = finiteNumber(recipe.rotation ?? 0, 'Rotation');
  if (!isRotation(rotation)) {
    throw new Error('Rotation must be 0, 90, 180, or 270 degrees.');
  }

  const crop = normalizeCrop(recipe.crop);

  const rawAdjustments = recipe.adjustments === undefined
    ? {}
    : asRecord(recipe.adjustments, 'Adjustment settings are invalid.');
  const adjustments: Record<string, number> = {};
  for (const name of ADJUSTMENT_NAMES) {
    const amount = finiteNumber(rawAdjustments[name] ?? 0, name);
    const minimum = isIncreaseOnlyAdjustment(name) ? 0 : -100;
    if (amount < minimum || amount > 100) {
      throw new Error(`${name} must be between ${minimum} and 100.`);
    }
    adjustments[name] = amount;
  }

  return {
    segments,
    rotation,
    crop,
    adjustments,
  };
}

export function preflightExport(
  value: unknown,
  sourceDuration: number,
  sourceWidth: number,
  sourceHeight: number,
) {
  const recipe = normalizeEditRecipe(value, sourceDuration);
  validateSourceDimensions(sourceWidth, sourceHeight);

  const rotatedWidth = recipe.rotation === 90 || recipe.rotation === 270 ? sourceHeight : sourceWidth;
  const rotatedHeight = recipe.rotation === 90 || recipe.rotation === 270 ? sourceWidth : sourceHeight;
  for (const segment of recipe.segments) {
    const crop = segment.crop ?? recipe.crop;
    const cropWidth = Math.floor(rotatedWidth * crop.width);
    const cropHeight = Math.floor(rotatedHeight * crop.height);
    if (cropWidth < 2 || cropHeight < 2) {
      throw new Error('A section crop is too small for the source video. Choose a larger crop before exporting.');
    }
  }
  validateSectionCropRatios(recipe);
  return recipe;
}

function validateSectionCropRatios(recipe: VideoEditRecipe) {
  const firstCrop = recipe.segments[0]?.crop ?? recipe.crop;
  const ratio = firstCrop.width / firstCrop.height;
  for (const segment of recipe.segments) {
    const crop = segment.crop ?? recipe.crop;
    if (Math.abs(crop.width / crop.height - ratio) > 1e-8 * Math.max(1, ratio)) {
      throw new Error('All section crops must have the same aspect ratio.');
    }
  }
}

function normalizeCrop(value: unknown): VideoEditRecipe['crop'] {
  const rawCrop = asRecord(value, 'A crop selection is required.');
  const crop = {
    x: finiteNumber(rawCrop.x, 'Crop left'),
    y: finiteNumber(rawCrop.y, 'Crop top'),
    width: finiteNumber(rawCrop.width, 'Crop width'),
    height: finiteNumber(rawCrop.height, 'Crop height'),
  };
  if (
    crop.x < 0 || crop.y < 0 || crop.width < 0.05 || crop.height < 0.05 ||
    crop.x + crop.width > 1.0001 || crop.y + crop.height > 1.0001
  ) {
    throw new Error('Crop settings must stay within the video frame.');
  }
  return crop;
}

export function getExportDimensions(recipe: VideoEditRecipe, sourceWidth: number, sourceHeight: number) {
  const width = recipe.rotation % 180 ? sourceHeight : sourceWidth;
  const height = recipe.rotation % 180 ? sourceWidth : sourceHeight;
  const crop = recipe.segments[0]?.crop ?? recipe.crop;
  return {
    width: Math.floor(width * crop.width / 2) * 2,
    height: Math.floor(height * crop.height / 2) * 2,
  };
}

export function validateSourceDimensions(width: number, height: number) {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    throw new Error('Could not read the source video dimensions.');
  }
}

export function isTimeInSegments(time: number, segments: VideoEditRecipe['segments']) {
  return segments.some((segment) => time >= segment.startTime && time < segment.endTime);
}

export function getEditedDuration(segments: VideoEditRecipe['segments']) {
  return segments.reduce(
    (total, segment) => total + (segment.endTime - segment.startTime) / segment.playbackRate,
    0,
  );
}

function segmentSeekTime(startTime: number) {
  // Whole-second preroll keeps the resampler aligned to the original sample grid.
  return Math.max(0, Math.floor(startTime) - 1);
}

export function buildMp4InputArgs(recipe: VideoEditRecipe, inputPath: string, seek = true) {
  return [
    '-copyts', '-start_at_zero',
    ...recipe.segments.flatMap((segment) => {
      const start = seek ? segmentSeekTime(segment.startTime) : 0;
      return [...(start > 0 ? ['-ss', String(start)] : []), '-i', inputPath];
    }),
  ];
}

function audioTempoFilters(playbackRate: number) {
  if (!Number.isFinite(playbackRate) || playbackRate <= 0) {
    throw new Error('Playback speed must be positive and finite.');
  }
  const filters: string[] = [];
  let tempo = playbackRate;
  while (tempo < 0.5) {
    filters.push('atempo=0.5');
    tempo *= 2;
  }
  filters.push(`atempo=${Number(tempo.toFixed(2))}`);
  return filters.join(',');
}

export function buildMp4Filter(recipe: VideoEditRecipe, hasAudio = false, separateInputs = false, seek = true, sourceSize?: { width: number; height: number }) {
  const filters = buildVideoSegmentFilters(recipe, separateInputs, sourceSize);
  filters.push('[joined]scale=trunc(iw/2)*2:trunc(ih/2)*2,setsar=1[out]');
  if (hasAudio) {
    recipe.segments.forEach((segment, index) => {
      const duration = (segment.endTime - segment.startTime) / segment.playbackRate;
      const seekTime = separateInputs && seek ? segmentSeekTime(segment.startTime) : 0;
      const audioInput = separateInputs ? index : 0;
      // Avoid padding from time zero while preserving the original trim timestamps.
      const beforeResample = seekTime ? `asetpts=PTS-${seekTime}/TB,` : '';
      const afterResample = seekTime ? `asetpts=PTS+${seekTime}/TB,` : '';
      filters.push(
        `[${audioInput}:a:0]${beforeResample}aresample=48000:async=1:first_pts=0,${afterResample}atrim=start=${segment.startTime}:end=${segment.endTime},asetpts=PTS-STARTPTS,${audioTempoFilters(segment.playbackRate)},apad,atrim=duration=${duration}[audio${index}]`,
      );
    });
    const inputs = recipe.segments.map((_segment, index) => `[audio${index}]`).join('');
    filters.push(`${inputs}concat=n=${recipe.segments.length}:v=0:a=1[aout]`);
  }
  return filters.join(';');
}

function buildVideoSegmentFilters(recipe: VideoEditRecipe, separateInputs: boolean, sourceSize?: { width: number; height: number }) {
  validateSectionCropRatios(recipe);
  const { adjustments, rotation } = recipe;
  const transform = getColorTransform(adjustments);
  const unsharpAmount = (adjustments.sharpness + adjustments.definition * 0.7) / 100;
  const clarityAmount = adjustments.clarity / 100;
  const denoiseAmount = adjustments.denoise;
  const rotationFilters = rotation === 90
    ? ['transpose=clock']
    : rotation === 180
      ? ['hflip', 'vflip']
      : rotation === 270
        ? ['transpose=cclock']
        : [];
  const frameFilters = [
    `lutrgb=r='${buildColorTransformExpression(transform)}':g='${buildColorTransformExpression(transform)}':b='${buildColorTransformExpression(transform)}'`,
    `eq=saturation=${transform.saturation}`,
  ];
  const temporalFilters: string[] = [];
  if (unsharpAmount > 0) {
    frameFilters.push(`unsharp=5:5:${Math.min(2, unsharpAmount).toFixed(3)}:5:5:0`);
  }
  if (clarityAmount > 0) {
    frameFilters.push(`unsharp=7:7:${clarityAmount.toFixed(3)}:7:7:0`);
  }
  if (denoiseAmount > 0) {
    const spatialLuma = (denoiseAmount * 0.06).toFixed(2);
    const spatialChroma = (denoiseAmount * 0.03).toFixed(2);
    const temporalLuma = (denoiseAmount * 0.1).toFixed(2);
    const temporalChroma = (denoiseAmount * 0.05).toFixed(2);
    temporalFilters.push(`hqdn3d=${spatialLuma}:${spatialChroma}:${temporalLuma}:${temporalChroma}`);
  }
  const firstCrop = recipe.segments[0]?.crop ?? recipe.crop;
  const hasDifferentCrops = recipe.segments.some((segment) => {
    const crop = segment.crop ?? recipe.crop;
    return crop.width !== firstCrop.width || crop.height !== firstCrop.height;
  });
  if (hasDifferentCrops && !sourceSize) throw new Error('Source dimensions are required for per-section crops.');
  const output = sourceSize ? getExportDimensions(recipe, sourceSize.width, sourceSize.height) : null;
  const segmentFilters = recipe.segments.map((segment, index) => {
    const crop = segment.crop ?? recipe.crop;
    return `[${separateInputs ? index : 0}:v]${[
      `trim=start=${segment.startTime}:end=${segment.endTime}`,
      `setpts=(PTS-STARTPTS)/${segment.playbackRate}`,
      ...rotationFilters,
      `crop=iw*${crop.width}:ih*${crop.height}:iw*${crop.x}:ih*${crop.y}`,
      ...temporalFilters,
      'fps=30',
      ...frameFilters,
      ...(hasDifferentCrops && output ? [
        `scale=${output.width}:${output.height}`,
        'setsar=1',
      ] : []),
    ].join(',')}[segment${index}]`;
  });
  const segmentInputs = recipe.segments.map((_segment, index) => `[segment${index}]`).join('');
  segmentFilters.push(`${segmentInputs}concat=n=${recipe.segments.length}:v=1:a=0[joined]`);
  return segmentFilters;
}

type ColorTransform = ReturnType<typeof getColorTransform>;

export function getColorTransform(adjustments: Record<string, number>) {
  const brightness = clamp((adjustments.brightness + adjustments.exposure * 0.35) / 100, -1, 1);
  const contrast = Math.max(0.1, 1 + adjustments.contrast / 100);
  const gamma = 2 ** (adjustments.exposure / 100);
  const shadowOutput = clamp(0.25 + adjustments.shadows * 0.0015, 0.05, 0.45);
  const midOutput = clamp(0.5 + adjustments.brilliance * 0.0015, shadowOutput + 0.05, 0.75);
  const highlightOutput = clamp(0.75 + adjustments.highlights * 0.0015, midOutput + 0.05, 0.95);

  return {
    brightness,
    contrast,
    gamma,
    saturation: Math.max(0, 1 + (adjustments.saturation + adjustments.vibrance * 0.6) / 100),
    curvePoints: [
      [0, 0],
      [0.25, shadowOutput],
      [0.5, midOutput],
      [0.75, highlightOutput],
      [1, 1],
    ] as const,
  };
}

export function buildPreviewTransferTable(adjustments: Record<string, number>) {
  const transform = getColorTransform(adjustments);
  return Array.from({ length: 256 }, (_, value) => {
    const adjusted = clamp((value / 255 - 0.5) * transform.contrast + 0.5 + transform.brightness, 0, 1);
    const gammaAdjusted = adjusted ** (1 / transform.gamma);
    const points = transform.curvePoints;
    for (let index = 0; index < points.length - 1; index += 1) {
      const [startX, startY] = points[index];
      const [endX, endY] = points[index + 1];
      if (gammaAdjusted <= endX) {
        return startY + ((gammaAdjusted - startX) / (endX - startX)) * (endY - startY);
      }
    }
    return 1;
  });
}

function buildColorTransformExpression(transform: ColorTransform) {
  const input = `clip((val/255-0.5)*${formatFilterNumber(transform.contrast)}+0.5+${formatFilterNumber(transform.brightness)},0,1)`;
  const gammaAdjusted = `pow(${input},${formatFilterNumber(1 / transform.gamma)})`;
  let curveExpression = '1';

  for (let index = transform.curvePoints.length - 2; index >= 0; index -= 1) {
    const [startX, startY] = transform.curvePoints[index];
    const [endX] = transform.curvePoints[index + 1];
    const slope = (transform.curvePoints[index + 1][1] - startY) / (endX - startX);
    const segmentExpression = `${formatFilterNumber(startY)}+(${gammaAdjusted}-${formatFilterNumber(startX)})*${formatFilterNumber(slope)}`;
    curveExpression = index === 0
      ? segmentExpression
      : `if(lt(${gammaAdjusted},${formatFilterNumber(endX)}),${segmentExpression},${curveExpression})`;
  }

  return `clip(${curveExpression},0,1)*255`;
}

function formatFilterNumber(value: number) {
  return value.toFixed(6);
}

function asRecord(value: unknown, error: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(error);
  }
  return value as Record<string, unknown>;
}

function finiteNumber(value: unknown, label: string) {
  const number = Number(value);
  if (!Number.isFinite(number)) {
    throw new Error(`${label} must be a number.`);
  }
  return number;
}

function isRotation(value: number): value is VideoEditRecipe['rotation'] {
  return ROTATIONS.some((rotation) => rotation === value);
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}
