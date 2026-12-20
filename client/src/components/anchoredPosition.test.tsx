import { afterEach, describe, expect, it } from 'vitest';
import { computeAnchoredPosition } from './anchoredPosition';

function rect(left: number, top: number, width: number, height: number): DOMRect {
  return {
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
    x: left,
    y: top,
    toJSON: () => ({}),
  };
}

function setViewport(width: number, height: number) {
  Object.defineProperty(document.documentElement, 'clientWidth', {
    configurable: true,
    value: width,
  });
  Object.defineProperty(document.documentElement, 'clientHeight', {
    configurable: true,
    value: height,
  });
}

afterEach(() => {
  Reflect.deleteProperty(document.documentElement, 'clientWidth');
  Reflect.deleteProperty(document.documentElement, 'clientHeight');
});

describe('anchored popover positioning', () => {
  it('anchors a 272px profile popover to the right edge of its trigger', () => {
    setViewport(345, 654);
    const position = computeAnchoredPosition(rect(267.9, 4, 61.5, 44), {
      width: 272,
      align: 'end',
      estimatedHeight: 188,
    });

    expect(position.width).toBe(272);
    expect(position.left + position.width).toBe(329);
    expect(position.top - 48).toBe(7);
    expect(position.placement).toBe('below');
  });

  it('clamps the width and keeps side margins on a narrow viewport', () => {
    setViewport(260, 600);
    const position = computeAnchoredPosition(rect(190, 4, 60, 44), {
      width: 272,
      align: 'end',
      estimatedHeight: 188,
    });

    expect(position.width).toBe(244);
    expect(position.left).toBe(8);
    expect(position.left + position.width).toBe(252);
  });

  it('opens above the anchor when there is more room above', () => {
    setViewport(345, 654);
    const position = computeAnchoredPosition(rect(250, 560, 44, 44), {
      width: 176,
      align: 'end',
      estimatedHeight: 100,
    });

    expect(position.placement).toBe('above');
    expect(position.top + 100).toBeLessThanOrEqual(560 - 7);
    expect(position.top).toBeGreaterThanOrEqual(8);
  });

  it('keeps a dropdown inside the viewport after its trigger scrolls above it', () => {
    setViewport(320, 568);
    const position = computeAnchoredPosition(rect(33, -163, 254, 44), {
      width: 180,
      minWidth: 180,
      matchAnchorWidth: true,
      align: 'start',
      gap: 4,
      estimatedHeight: 208,
    });

    expect(position.top).toBeGreaterThanOrEqual(8);
    expect(position.top + Math.min(208, position.maxHeight)).toBeLessThanOrEqual(568 - 8);
    expect(position.left).toBeGreaterThanOrEqual(8);
  });
});
