import type { Poster } from "./share-data";

const width = 1080;
const height = 1920;
const margin = 96;
const inner = width - margin * 2;
const labelsPerPage = 7;

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number) {
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    let line = "";
    for (const word of paragraph.trim().split(/\s+/u)) {
      const next = line ? line + " " + word : word;
      if (ctx.measureText(next).width <= maxWidth) {
        line = next;
        continue;
      }
      if (line) lines.push(line);
      line = "";
      for (const letter of word) {
        if (line && ctx.measureText(line + letter).width > maxWidth) {
          lines.push(line);
          line = "";
        }
        line += letter;
      }
    }
    lines.push(line);
  }
  return lines;
}

export function paintPosters(poster: Poster) {
  const tokens = getComputedStyle(document.documentElement);
  const get = (name: string) => tokens.getPropertyValue(name).trim();
  const colors = {
    page: get("--bg"), surface: get("--surface"), line: get("--line"),
    ink: get("--ink"), secondary: get("--ink-2"), accent: get("--accent-ink"),
    tint: get("--accent-soft"),
  };
  const font = [get("--font-manrope"), get("--font")].filter(Boolean).join(", ");

  function drawPage() {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas недоступен");
    ctx.textBaseline = "top";
    const text = (value: string, x: number, y: number, size: number, weight: number, color: string) => {
      ctx.font = `${weight} ${size}px ${font}`;
      ctx.fillStyle = color;
      ctx.fillText(value, x, y);
    };
    ctx.fillStyle = colors.page;
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = colors.accent;
    ctx.fillRect(margin, 147, 72, 8);
    poster.title.split("\n").forEach((line, index) => text(line, margin, 211 + index * 102, 86, 750, colors.ink));
    if (poster.subtitle) text(poster.subtitle, margin, 452, 46, 650, colors.accent);

    let cursor = poster.subtitle ? 584 : 452;
    let rows = 0;
    return {
      canvas,
      add({ label, detail }: Poster["rows"][number]) {
        ctx.font = `700 45px ${font}`;
        const lines = wrap(ctx, label, inner - 80);
        const blockSize = 100 + lines.length * 53;
        if (cursor + blockSize > 1632 || rows >= labelsPerPage) return false;

        ctx.beginPath();
        ctx.roundRect(margin, cursor, inner, blockSize, 24);
        ctx.fillStyle = poster.kind === "windows" ? colors.tint : colors.surface;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = colors.line;
        ctx.stroke();
        lines.forEach((line, index) => text(line, margin + 40, cursor + 27 + index * 53, 45, 700, colors.ink));
        text(detail, margin + 40, cursor + 34 + lines.length * 53, 40, 600, colors.secondary);
        cursor += blockSize + 14;
        rows++;
        return true;
      },
      finish(index: number, total: number) {
        if (total > 1) {
          ctx.textAlign = "right";
          text(`${index + 1} / ${total}`, width - margin, 1750, 34, 650, colors.secondary);
          ctx.textAlign = "left";
        }
        text("Glow Data", margin, 1748, 39, 750, colors.accent);
      },
    };
  }

  const pages = [drawPage()];
  for (const row of poster.rows) {
    if (pages.at(-1)!.add(row)) continue;
    const page = drawPage();
    if (!page.add(row)) throw new Error("Строка не помещается на плакате");
    pages.push(page);
  }
  pages.forEach((page, index) => page.finish(index, pages.length));
  return pages.map(page => page.canvas);
}
