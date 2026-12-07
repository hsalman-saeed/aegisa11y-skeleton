/**
 * Screenshot size loop: PNG first, then JPEG at falling quality, then
 * smaller widths down to a 320 px floor. The first step under the image
 * size limit wins; if none fits, the capture is rejected.
 */
import { MAX_IMAGE_BYTES } from "@aegis/a11y-core";

export type CaptureStep = { format: "png"; width: number } | { format: "jpeg"; quality: number; width: number };

export const JPEG_QUALITIES = [0.85, 0.7, 0.55] as const;
export const DOWNSCALE_FACTOR = 0.75;
export const MIN_CAPTURE_WIDTH = 320;

export const captureSteps = (width: number): CaptureStep[] => {
  const start = Math.max(1, Math.round(width));
  const steps: CaptureStep[] = [{ format: "png", width: start }];
  for (const quality of JPEG_QUALITIES) steps.push({ format: "jpeg", quality, width: start });
  const lowest = JPEG_QUALITIES[JPEG_QUALITIES.length - 1] ?? 0.55;
  for (let next = Math.round(start * DOWNSCALE_FACTOR); next >= MIN_CAPTURE_WIDTH; next = Math.round(next * DOWNSCALE_FACTOR)) {
    steps.push({ format: "jpeg", quality: lowest, width: next });
  }
  return steps;
};

/** Decoded size of a base64 data URL, in bytes. */
export const dataUrlBytes = (dataUrl: string): number => {
  const comma = dataUrl.indexOf(",");
  const base64 = comma === -1 ? "" : dataUrl.slice(comma + 1);
  const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
  return Math.max(0, Math.floor((base64.length * 3) / 4) - padding);
};

/** Runs the steps in order and returns the first result within the limit, or null. */
export const fitWithinLimit = async (
  width: number,
  render: (step: CaptureStep) => Promise<string>,
  limit: number = MAX_IMAGE_BYTES,
): Promise<{ dataUrl: string; step: CaptureStep; bytes: number } | null> => {
  for (const step of captureSteps(width)) {
    const dataUrl = await render(step);
    const bytes = dataUrlBytes(dataUrl);
    if (bytes > 0 && bytes <= limit) return { dataUrl, step, bytes };
  }
  return null;
};
