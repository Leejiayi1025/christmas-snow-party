/** Global render-quality knobs, tuned once at startup for phones vs. desktops. */
export const quality = {
  coarse: false,
  dpr: [1, 1.75] as [number, number],
  shadowMap: 1024,
  shadows: true,
};

export function initQuality(): void {
  if (typeof window === 'undefined') return;
  const coarse = window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 720;
  quality.coarse = coarse;
  quality.dpr = coarse ? [1, 1.5] : [1, 1.9];
  quality.shadowMap = coarse ? 512 : 1024;
}
