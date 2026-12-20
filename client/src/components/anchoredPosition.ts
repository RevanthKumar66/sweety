export interface AnchoredPosition {
  left: number;
  top: number;
  width: number;
  maxHeight: number;
  placement: 'below' | 'above';
}

export interface AnchorOptions {
  /** Preferred width. Clamped to the viewport minus the side margins. */
  width: number;
  /** Minimum width, used when matching the anchor width. */
  minWidth?: number;
  /** Align the popover with the anchor's right edge or left edge. */
  align?: 'start' | 'end';
  /** Match the anchor width when it is wider than the preferred width. */
  matchAnchorWidth?: boolean;
  gap?: number;
  margin?: number;
  /** Height used to decide whether the popover fits below the anchor. */
  estimatedHeight: number;
}

const DEFAULT_GAP = 7;
const DEFAULT_MARGIN = 8;

export function viewportSize(): { width: number; height: number } {
  const root = document.documentElement;
  return {
    width: root.clientWidth || window.innerWidth,
    height: root.clientHeight || window.innerHeight,
  };
}

/** Places a popover next to its anchor and keeps it inside the viewport. */
export function computeAnchoredPosition(anchor: DOMRect, options: AnchorOptions): AnchoredPosition {
  const gap = options.gap ?? DEFAULT_GAP;
  const margin = options.margin ?? DEFAULT_MARGIN;
  const viewport = viewportSize();
  const availableWidth = Math.max(0, viewport.width - margin * 2);
  const preferred = options.matchAnchorWidth
    ? Math.max(anchor.width, options.minWidth ?? 0)
    : options.width;
  const width = Math.min(preferred, availableWidth);

  let left = options.align === 'start' ? anchor.left : anchor.right - width;
  if (left + width > viewport.width - margin) left = viewport.width - margin - width;
  if (left < margin) left = margin;

  const height = options.estimatedHeight;
  const spaceBelow = viewport.height - anchor.bottom - gap - margin;
  const spaceAbove = anchor.top - gap - margin;
  const placement = spaceBelow < height && spaceAbove > spaceBelow ? 'above' : 'below';
  const availableHeight = Math.max(80, placement === 'below' ? spaceBelow : spaceAbove);
  const visibleHeight = Math.min(height, availableHeight);
  let top = placement === 'below' ? anchor.bottom + gap : anchor.top - gap - visibleHeight;
  const lowestTop = Math.max(margin, viewport.height - margin - visibleHeight);
  if (top > lowestTop) top = lowestTop;
  if (top < margin) top = margin;

  return {
    left: Math.round(left),
    top: Math.round(top),
    width: Math.round(width),
    maxHeight: Math.floor(availableHeight),
    placement,
  };
}
