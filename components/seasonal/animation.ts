type Point = { x: number; y: number };
type Position = Point & { angle: number; scale: number };
type ClipArea = Point & { width: number; height: number };
type Flake = Point & {
  radius: number;
  speed: number;
  opacity: number;
  drift: number;
  flutter: number;
  frequency: number;
  phase: number;
};
type Dust = Point & { direction: number; speed: number; size: number };

export const randomBetween = (min: number, max: number) => min + Math.random() * (max - min);
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function canvasOfSize(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

class EffectCanvas {
  protected context: CanvasRenderingContext2D | null;
  protected width = 0;
  protected height = 0;

  constructor(protected canvas: HTMLCanvasElement) {
    this.context = canvas.getContext('2d');
  }

  resize(width: number, height: number) {
    if (!this.context) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 1.65);
    this.width = width;
    this.height = height;
    this.canvas.width = Math.round(width * ratio);
    this.canvas.height = Math.round(height * ratio);
    this.context.setTransform(ratio, 0, 0, ratio, 0, 0);
  }

  clear() {
    this.context?.clearRect(0, 0, this.width, this.height);
  }
}

function makeSnowDot() {
  const dot = canvasOfSize(24, 24);
  const context = dot.getContext('2d');
  if (context) {
    const light = context.createRadialGradient(12, 12, 0, 12, 12, 12);
    light.addColorStop(0, '#fff');
    light.addColorStop(.52, '#edf8ff');
    light.addColorStop(.76, '#e3f3ffc2');
    light.addColorStop(1, '#d7ecff00');
    context.fillStyle = light;
    context.fillRect(0, 0, 24, 24);
  }
  return dot;
}

let snowDot: HTMLCanvasElement | undefined;

export class Snowfall extends EffectCanvas {
  private flakes: Flake[] = [];
  private time = 0;

  constructor(canvas: HTMLCanvasElement, private density = 1) {
    super(canvas);
    snowDot ??= makeSnowDot();
  }

  sizeToView(width: number, height: number) {
    super.resize(width, height);
    if (!this.context) return;
    const count = Math.round(clamp(width * height / 14500, 25, 115) * this.density);

    // Start across the whole screen. Each flake gets a fresh path when it respawns.
    this.flakes = Array.from({ length: count }, (_, index) =>
      this.createFlake((index + Math.random()) / count * width, Math.random() * height)
    );
  }

  private createFlake(x: number, y: number): Flake {
    const depth = Math.random() ** 1.65;
    return {
      x,
      y,
      radius: 1.05 + depth * 2.7,
      speed: 23 + depth * 42 + randomBetween(0, 12),
      opacity: .31 + depth * .49 + randomBetween(0, .13),
      drift: randomBetween(-12, 12),
      flutter: randomBetween(8, 24),
      frequency: randomBetween(.35, 1.8),
      phase: randomBetween(0, Math.PI * 2)
    };
  }

  draw(seconds: number, clearAreas: ClipArea[] = []) {
    const context = this.context;
    if (!context || !snowDot) return;
    this.time += seconds;
    this.clear();
    const wind = 6 * Math.sin(this.time * .41) + 2.8 * Math.cos(this.time * .94);
    for (const [index, flake] of this.flakes.entries()) {
      flake.y += flake.speed * seconds;
      flake.x += (wind + flake.drift +
        Math.sin(this.time * flake.frequency + flake.phase) * flake.flutter) * seconds;

      if (flake.y > this.height + 8 || flake.x < -24 || flake.x > this.width + 24) {
        this.flakes[index] = this.createFlake(Math.random() * this.width, randomBetween(-40, -8));
        continue;
      }
      context.globalAlpha = flake.opacity;
      const diameter = flake.radius * 2;
      context.drawImage(snowDot, flake.x - flake.radius, flake.y - flake.radius, diameter, diameter);
    }
    context.globalAlpha = 1;

    for (const area of clearAreas) context.clearRect(area.x, area.y, area.width, area.height);
  }
}

function createGlobeArtwork() {
  const art = canvasOfSize(82, 88);
  const drawing = art.getContext('2d');
  if (!drawing) return art;
  const context = drawing;

  const glass = context.createImageData(art.width, art.height);
  const center = { x: 41, y: 37 };
  const radius = { x: 32, y: 33 };
  for (let y = 0; y < 72; y++) {
    for (let x = 0; x < art.width; x++) {
      const rx = (x - center.x) / radius.x;
      const ry = (y - center.y) / radius.y;
      const distance = Math.hypot(rx, ry);
      if (distance > 1) continue;
      const location = (y * art.width + x) * 4;
      const reflection = Math.max(0, (distance - .77) / .23) * (.66 - rx * .19);
      const light = Math.max(0, 1 - Math.hypot(rx + .4, ry + .47));
      const ice = Math.round((reflection + light * .18) * 13) / 13;
      const depth = Math.round((1 + ry) * 5) / 10;
      glass.data[location] = 26 + 19 * depth + ice * 92;
      glass.data[location + 1] = 51 + 31 * depth + ice * 113;
      glass.data[location + 2] = 78 + 38 * depth + ice * 127;
      glass.data[location + 3] = 251;
    }
  }
  context.putImageData(glass, 0, 0);

  function polygon(color: string, points: [number, number][]) {
    context.fillStyle = color;
    context.beginPath();
    context.moveTo(...points[0]);
    for (const point of points.slice(1)) context.lineTo(...point);
    context.closePath();
    context.fill();
  }

  context.save();
  context.beginPath();
  context.ellipse(center.x, center.y, 30, 31, 0, 0, Math.PI * 2);
  context.clip();

  const snowfall = [
    [20, 19, 1], [29, 13, 1], [37, 17, 2], [45, 28, 1], [53, 12, 1], [62, 16, 1],
    [23, 30, 2], [17, 34, 1], [33, 25, 1], [19, 45, 1], [28, 38, 1], [61, 40, 2],
    [64, 34, 1], [15, 42, 1], [46, 22, 1], [54, 35, 1], [35, 34, 1], [66, 47, 1],
    [38, 10, 1], [52, 16, 1], [29, 46, 1], [55, 30, 2]
  ];
  for (const [x, y, size] of snowfall) {
    context.fillStyle = size === 2 ? '#dff4ff' : '#9dcbdf';
    context.fillRect(x, y, size, size);
  }

  context.fillStyle = '#d9ecf4';
  context.fillRect(55, 19, 6, 6);
  context.fillRect(56, 18, 4, 8);
  context.fillRect(54, 20, 8, 4);
  context.fillStyle = '#b1cee3';
  context.fillRect(55, 23, 5, 2);
  context.fillRect(60, 21, 1, 2);

  polygon('#3b668a', [[9, 54], [21, 41], [30, 46], [42, 40], [58, 46], [67, 43], [75, 50], [77, 69], [8, 72]]);
  polygon('#729eb7', [[10, 55], [22, 49], [30, 52], [40, 47], [56, 51], [66, 48], [76, 53], [78, 70], [8, 72]]);
  polygon('#b5d8e7', [[6, 62], [21, 53], [32, 54], [43, 58], [58, 56], [70, 50], [76, 56], [78, 68], [5, 72]]);
  polygon('#e1f3fc', [[7, 62], [22, 57], [35, 57], [52, 61], [63, 58], [80, 57], [77, 71], [6, 74]]);
  polygon('#a5d2ec', [[10, 66], [29, 64], [44, 66], [59, 64], [77, 64], [80, 73], [9, 73]]);

  function pine(x: number, y: number, height: number, twig: string, snow: string) {
    const branchHeight = Math.round(height * .34);
    const overlap = Math.round(height * .18);
    context.fillStyle = twig;
    context.fillRect(x - 1, y + height - 5, 3, 6);
    for (let branch = 3; branch >= 0; branch--) {
      const startY = y + branch * overlap;
      for (let row = 0; row < branchHeight; row++) {
        const width = Math.floor(row * (.59 + branch * .11));
        context.fillStyle = twig;
        context.fillRect(x - width, startY + row, 2 * width + 1, 1);
        if (row % 3 !== 2) {
          context.fillStyle = snow;
          context.fillRect(x - width, startY + row, Math.max(1, Math.ceil(width * 1.08)), 1);
        }
      }
    }
  }

  pine(23, 39, 20, '#234b60', '#a8d1df');
  pine(61, 38, 22, '#285268', '#c4e7f2');
  pine(39, 23, 39, '#163b52', '#d2f0f7');
  context.fillStyle = '#e8b769';
  for (const [x, y] of [[39, 24], [37, 40], [42, 45], [34, 48], [44, 53], [37, 55]]) {
    context.fillRect(x, y, y === 24 ? 2 : 1, 2);
  }
  context.fillStyle = '#e7f8ff';
  for (const [x, y] of [[17, 58], [28, 61], [46, 63], [51, 57], [55, 61], [33, 66], [58, 65], [46, 52]]) {
    context.fillRect(x, y, 2, 1);
  }
  context.restore();

  context.fillStyle = '#98c8e0';
  for (const [x, y, w, h] of [[19, 13, 8, 2], [17, 15, 3, 4], [15, 18, 3, 4], [13, 22, 3, 5], [12, 27, 2, 7], [10, 31, 2, 9], [62, 54, 2, 4], [61, 59, 2, 3], [55, 63, 5, 2]]) {
    context.fillRect(x, y, w, h);
  }
  context.fillStyle = '#ecfbff';
  context.fillRect(20, 14, 7, 1);
  context.fillRect(17, 17, 2, 4);
  context.fillRect(15, 21, 2, 3);
  context.fillRect(14, 24, 1, 5);
  context.fillRect(56, 64, 5, 1);
  context.fillRect(61, 61, 2, 2);

  polygon('#121f32', [[25, 66], [56, 66], [56, 68], [61, 68], [61, 74], [64, 74], [64, 82], [60, 82], [60, 84], [22, 84], [22, 82], [18, 82], [18, 74], [21, 74], [21, 68], [25, 68]]);
  context.fillStyle = '#39576e';
  context.fillRect(22, 69, 38, 4);
  context.fillStyle = '#81aec6';
  context.fillRect(24, 69, 34, 1);
  context.fillStyle = '#263d56';
  context.fillRect(20, 74, 42, 7);
  context.fillStyle = '#53778c';
  context.fillRect(21, 74, 40, 1);
  context.fillRect(22, 81, 38, 1);
  const digits = ['111101111100111', '111101101101111', '111101111100111', '111001001001001'];
  context.fillStyle = '#e6cb99';
  for (const [digitIndex, digit] of digits.entries()) {
    for (let i = 0; i < digit.length; i++) {
      if (digit[i] === '1') context.fillRect(34 + digitIndex * 4 + i % 3, 76 + Math.floor(i / 3), 1, 1);
    }
  }
  return art;
}

function clipToCell(polygon: Point[], seed: Point, neighbor: Point) {
  const nx = neighbor.x - seed.x;
  const ny = neighbor.y - seed.y;
  const midpoint = { x: (seed.x + neighbor.x) / 2, y: (seed.y + neighbor.y) / 2 };
  const distance = (point: Point) => (point.x - midpoint.x) * nx + (point.y - midpoint.y) * ny;
  const result = [];
  for (const [index, point] of polygon.entries()) {
    const next = polygon[(index + 1) % polygon.length];
    const from = distance(point);
    const to = distance(next);
    if (from <= 0) result.push(point);
    if ((from <= 0) !== (to <= 0)) {
      const t = from / (from - to);
      result.push({ x: lerp(point.x, next.x, t), y: lerp(point.y, next.y, t) });
    }
  }
  return result;
}

function splitGlobe(art: HTMLCanvasElement) {
  // The cells cover the artwork. Each texture is a clipped piece of the intact sprite.
  const centers = [
    [19, 12], [33, 9], [46, 11], [58, 13], [14, 29], [28, 25], [42, 26], [57, 25], [69, 30],
    [15, 44], [26, 40], [37, 42], [49, 39], [62, 40], [67, 51], [18, 58], [29, 55],
    [43, 54], [54, 56], [27, 69], [43, 68], [55, 71], [24, 80], [42, 80], [58, 80]
  ].map(([x, y]) => ({ x: x + randomBetween(-3, 3), y: y + randomBetween(-3, 3) }));
  const bounds = [
    { x: 0, y: 0 }, { x: art.width, y: 0 }, { x: art.width, y: art.height }, { x: 0, y: art.height }
  ];
  return centers.map((seed, index) => {
    let cell = bounds;
    for (const neighbor of centers) if (neighbor !== seed) cell = clipToCell(cell, seed, neighbor);

    const left = Math.floor(Math.min(...cell.map(point => point.x)));
    const top = Math.floor(Math.min(...cell.map(point => point.y)));
    const right = Math.ceil(Math.max(...cell.map(point => point.x)));
    const bottom = Math.ceil(Math.max(...cell.map(point => point.y)));
    const sprite = canvasOfSize(right - left, bottom - top);
    const context = sprite.getContext('2d')!;
    context.translate(-left, -top);
    context.beginPath();
    context.moveTo(cell[0].x, cell[0].y);
    for (const point of cell.slice(1)) context.lineTo(point.x, point.y);
    context.closePath();
    context.clip();
    context.drawImage(art, 0, 0);

    const angle = Math.atan2(seed.y - 42, seed.x - 41) + randomBetween(-.22, .22);
    const velocity = randomBetween(125, 265);
    return {
      sprite, left, top, seed,
      cx: seed.x - art.width / 2,
      cy: seed.y - art.height / 2,
      vx: velocity * Math.cos(angle),
      vy: velocity * Math.sin(angle) * .85 - 26,
      spin: randomBetween(.6, 2.6) * (index % 2 ? 1 : -1)
    };
  });
}

export class GlobeEffect extends EffectCanvas {
  private art = createGlobeArtwork();
  private elapsed = 0;
  private impact: Position | undefined;
  private shards: ReturnType<typeof splitGlobe> = [];
  private dust: Dust[] = [];
  finished = false;

  private fallPosition(progress: number): Position {
    const size = clamp(Math.min(this.width, this.height) * .31 / this.art.height, 1.55, 3.3);
    const t = progress ** 2 * (.35 + .65 * progress);
    return {
      x: this.width / 2 - Math.sin(Math.PI * progress) * Math.min(this.width * .04, 25),
      y: lerp(-this.art.height * size * .55 - 8, this.height / 2, t),
      scale: size * lerp(.84, 1, progress),
      angle: lerp(-.18, .045, progress)
    };
  }

  private drawGlobe(position: Position) {
    const context = this.context!;
    context.save();
    context.translate(position.x, position.y);
    context.rotate(position.angle);
    context.scale(position.scale, position.scale);
    context.imageSmoothingEnabled = false;
    context.drawImage(this.art, -this.art.width / 2, -this.art.height / 2);
    context.restore();
  }

  private hit(position: Position) {
    this.impact = position;
    this.elapsed = 0;
    this.shards = splitGlobe(this.art);
    this.dust = Array.from({ length: 19 }, () => ({
      x: randomBetween(-13, 13) * position.scale,
      y: randomBetween(-13, 13) * position.scale,
      direction: randomBetween(0, Math.PI * 2),
      speed: randomBetween(85, 285),
      size: randomBetween(1, 2.6)
    }));
  }

  private drawWave(seconds: number, { x, y }: Position) {
    const context = this.context!;
    const travel = Math.min(1, seconds / .86);
    const strength = (1 - travel) ** 2;
    const reach = 20 + .61 * Math.hypot(this.width, this.height) * (1 - (1 - travel) ** 2);
    const glowRadius = 30 + reach * .64;
    const glow = context.createRadialGradient(x, y, 0, x, y, glowRadius);
    glow.addColorStop(0, 'rgba(170, 223, 255, ' + .21 * strength + ')');
    glow.addColorStop(.55, 'rgba(145, 202, 242, ' + .075 * strength + ')');
    glow.addColorStop(1, 'rgba(143, 191, 226, 0)');
    context.fillStyle = glow;
    context.fillRect(x - glowRadius, y - glowRadius, glowRadius * 2, glowRadius * 2);
    if (seconds < .04) return;
    for (const [radius, opacity] of [[reach, .56], [reach * .77, .23]]) {
      context.beginPath();
      context.strokeStyle = 'rgba(180, 226, 255, ' + opacity * strength + ')';
      context.lineWidth = 1.3;
      context.arc(x, y, radius, 0, Math.PI * 2);
      context.stroke();
    }
  }

  private drawPieces(seconds: number, { x, y, angle, scale }: Position) {
    const context = this.context!;
    const time = Math.max(0, seconds - .023);
    const spread = time * Math.min(1, time * 12);
    const alpha = clamp((.98 - seconds) / .43, 0, 1);
    const gravity = 177 * time ** 2;

    for (const piece of this.shards) {
      context.save();
      context.globalAlpha = alpha;
      context.translate(x + piece.vx * spread, y + piece.vy * spread + gravity);
      context.rotate(angle);
      context.scale(scale, scale);
      context.translate(piece.cx, piece.cy);
      context.rotate(piece.spin * spread);
      context.imageSmoothingEnabled = false;
      context.drawImage(piece.sprite, piece.left - piece.seed.x, piece.top - piece.seed.y);
      context.restore();
    }

    context.fillStyle = '#dff5ff';
    context.globalAlpha = .9 * Math.max(0, 1 - time / .74) * Math.min(1, time * 28);
    for (const spark of this.dust) {
      const dx = Math.cos(spark.direction) * spark.speed * spread;
      const dy = Math.sin(spark.direction) * spark.speed * spread;
      context.fillRect(x + spark.x + dx, y + spark.y + dy + gravity * .6, spark.size, spark.size);
    }
    context.globalAlpha = 1;
  }

  frame(dt: number, onImpact: () => void) {
    if (!this.context) {
      onImpact();
      this.finished = true;
      return;
    }
    this.elapsed += dt;
    this.clear();
    if (!this.impact) {
      const progress = Math.min(1, this.elapsed / 1.06);
      const position = this.fallPosition(progress);
      this.drawGlobe(position);
      if (progress === 1) {
        this.hit(position);
        onImpact();
      }
    } else {
      this.drawWave(this.elapsed, this.impact);
      if (this.elapsed < .024) this.drawGlobe(this.impact);
      else this.drawPieces(this.elapsed, this.impact);
      if (this.elapsed >= .99) this.finished = true;
    }
  }
}
