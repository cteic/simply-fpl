import type { Locator } from '@playwright/test';

// Overlap smaller than this is a shared border, not two pieces colliding.
export const BORDER_TOLERANCE_PX = 1.5;

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface TextBox extends Box {
  text: string;
}

function overlapArea(a: Box, b: Box): { width: number; height: number } {
  return {
    width: Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x),
    height: Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y),
  };
}

export function overlaps(a: Box, b: Box): boolean {
  const area = overlapArea(a, b);
  return area.width > BORDER_TOLERANCE_PX && area.height > BORDER_TOLERANCE_PX;
}

// One box per rendered line of every non-empty text node under root. A
// wrapped text node's overall box would also cover inline text that follows
// it on its last line, such as a link, and report a false overlap.
export async function textBoxes(root: Locator): Promise<TextBox[]> {
  return root.evaluate((el) => {
    const out: { text: string; x: number; y: number; width: number; height: number }[] = [];
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.textContent?.trim() ?? '';
      if (!text) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      for (const rect of Array.from(range.getClientRects())) {
        if (rect.width === 0 || rect.height === 0) continue;
        out.push({ text, x: rect.x, y: rect.y, width: rect.width, height: rect.height });
      }
    }
    return out;
  });
}

// One "a overlaps b" line per colliding pair of labelled boxes.
export function collisions(boxes: TextBox[]): string[] {
  const out: string[] = [];
  boxes.forEach((a, i) => {
    boxes.slice(i + 1).forEach((b) => {
      if (overlaps(a, b)) out.push(`"${a.text}" overlaps "${b.text}"`);
    });
  });
  return out;
}
