export function carouselIndex(index: number, count: number): number {
  if (!Number.isInteger(count) || count <= 0 || !Number.isFinite(index)) return 0;
  return ((Math.trunc(index) % count) + count) % count;
}

export function canRotateCarousel(state: {
  requested: boolean; hovered: boolean; visible: boolean; inView: boolean; ready: boolean;
}): boolean {
  return state.requested && !state.hovered && state.visible && state.inView && state.ready;
}
