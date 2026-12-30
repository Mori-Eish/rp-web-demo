import { squareLuminances } from './perpetual-square.js';
import { advanceAutomatic } from './automatic-motion.js';
import { t } from '../i18n.js';

// 判定は四角形の中心。風の方向はユーザー確認済みの4SAMの方向に対応させる。
export const windZones = Object.freeze([
  Object.freeze({ id: 'down', direction: 'down', left: .28, right: .46, top: .25, bottom: .76 }),
  Object.freeze({ id: 'up', direction: 'up', left: .59, right: .77, top: .25, bottom: .76 }),
]);

export function windZoneAt(x, y, width, height) {
  if (width <= 0 || height <= 0) return null;
  return windZones.find((zone) => x >= zone.left * width && x <= zone.right * width && y >= zone.top * height && y <= zone.bottom * height) || null;
}

export const fanWind = {
  id: 'fan-wind',
  title: '風圧',
  description: 'ファンの前を横切るカーソルが、風に押されるように見えるか観察してください。',
  note: 'ファンの前では風に沿う向きに4SAMを提示し、それ以外ではカーソル全体が一様に点滅します（Flicker）。自動モードではカーソルは水平に進みます。手動モードではマウス、タッチ、矢印キーで操作できます。',
  kind: 'WIND EXPLORATION',
  badge: '体験デモ',
  stageLabel: 'WIND FIELD',
  stageClass: 'wind-stage',
  hint: '自動往復、またはマウス・タッチ・矢印キーで操作',
  canvasLabel: '風圧のデモ。四角いカーソルを自動で往復させるか、マウス、タッチ、矢印キーで操作します。',
  thumbnail: 'wind',
  settings: [
    { key: 'autoMove', label: '自動で往復する', type: 'checkbox', default: true },
    { key: 'autoSpeed', label: '自動移動の速度', type: 'range', min: 20, max: 300, step: 10, default: 50, unit: ' px/s' },
    { key: 'frequency', label: '系列の繰り返し率', type: 'range', min: .1, max: 4, step: .1, default: 2, unit: ' Hz' },
    { key: 'cursorSize', label: 'カーソルサイズ', type: 'range', min: 24, max: 80, step: 2, default: 60, unit: ' px' },
    { key: 'edgePercent', label: 'エッジ幅', type: 'range', min: .5, max: 20, step: .5, default: 2.5, unit: ' %' },
  ],
  create({ canvas, setStageLabel, setHint = () => {} }) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D is unavailable');
    let width = 1, height = 1, x = .1, y = .5, touchId = null;
    let settings = Object.fromEntries(fanWind.settings.map((item) => [item.key, item.default]));
    let cycles = 0, lastElapsed = 0, zone = null, movement = 'right';
    const cursorSize = () => Math.min(settings.cursorSize, Math.max(16, Math.min(width, height) - 32));
    const updateHint = () => setHint(t(settings.autoMove ? 'motion.autoHint' : 'fan.manualHint'));
    function refreshZone() {
      // エリアの内外で共通の点滅位相を保ち、境界ではエッジの有無だけを切り替える。
      zone = windZoneAt(x * width, y * height, width, height);
      setStageLabel?.(`WIND FIELD / ${settings.frequency.toFixed(1)} Hz`);
    }
    function constrain() {
      const margin = cursorSize() / 2 + 8;
      x = Math.max(margin / width, Math.min(1 - margin / width, x));
      y = Math.max(margin / height, Math.min(1 - margin / height, y));
      refreshZone();
    }
    function move(px, py) {
      const previousX = x * width;
      x = px / width; y = py / height; constrain();
      if (x * width - previousX > .01) movement = 'right';
      else if (x * width - previousX < -.01) movement = 'left';
    }
    function fan(cx, cy, radius, angle, direction) {
      ctx.save(); ctx.translate(cx, cy);
      ctx.strokeStyle = '#ced7c4'; ctx.fillStyle = '#535f53'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, radius + 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.rotate(angle);
      ctx.fillStyle = '#aab7a0';
      for (let blade = 0; blade < 3; blade++) {
        ctx.rotate(Math.PI * 2 / 3); ctx.beginPath(); ctx.ellipse(0, -radius * .43, radius * .29, radius * .52, .35, 0, Math.PI * 2); ctx.fill();
      }
      ctx.beginPath(); ctx.arc(0, 0, radius * .2, 0, Math.PI * 2); ctx.fillStyle = '#edf2e7'; ctx.fill(); ctx.restore();
      ctx.strokeStyle = '#cad2c3'; ctx.lineWidth = 2; ctx.beginPath();
      const base = cy + (direction === 'down' ? -1 : 1) * (radius + 7);
      const end = base + (direction === 'down' ? -12 : 12);
      ctx.moveTo(cx, base); ctx.lineTo(cx, end); ctx.moveTo(cx - 11, end); ctx.lineTo(cx + 11, end); ctx.stroke();
    }
    function staticWind(cx, cy, radius, direction) {
      const sign = direction === 'down' ? 1 : -1;
      const length = Math.min(75, height * .135);
      ctx.save(); ctx.translate(cx, cy + sign * (radius + 14)); ctx.scale(1, sign);
      ctx.strokeStyle = '#dbe5d1b3'; ctx.lineWidth = 1.7; ctx.lineCap = 'round';
      // 時間・カーソル位置を参照しない静止イラスト。ファンの先に3本の風の曲線。
      for (const [offset, ratio] of [[-radius * .72, .78], [0, 1], [radius * .72, .84]]) {
        const end = length * ratio;
        ctx.beginPath(); ctx.moveTo(offset, 0);
        ctx.bezierCurveTo(offset - 6, end * .24, offset + 8, end * .53, offset, end * .76);
        ctx.bezierCurveTo(offset - 9, end * .98, offset + 14, end * 1.08, offset + 12, end * .9);
        ctx.stroke();
      }
      ctx.restore();
    }
    function drawField(elapsed) {
      ctx.fillStyle = '#808080'; ctx.fillRect(0, 0, width, height);
      const compact = width < 450, radius = compact ? 16 : 23;
      for (const field of windZones) {
        const center = (field.left + field.right) * width / 2;
        const sign = field.direction === 'down' ? 1 : -1;
        const fy = field.direction === 'down' ? height * .14 : height * .87;
        staticWind(center, fy, radius, field.direction);
        fan(center, fy, radius, elapsed * 5 * sign, field.direction);
      }
    }
    return {
      localize() { updateHint(); },
      resize(view) { width = view.width; height = view.height; constrain(); },
      setSettings(values) {
        const previousMode = settings.autoMove;
        for (const item of fanWind.settings) {
          if (item.type === 'checkbox') { if (typeof values[item.key] === 'boolean') settings[item.key] = values[item.key]; }
          else { const value = Number(values[item.key]); if (Number.isFinite(value)) settings[item.key] = Math.max(item.min, Math.min(item.max, value)); }
        }
        if (previousMode !== settings.autoMove) {
          touchId = null;
          if (settings.autoMove) y = .5;
        }
        constrain(); updateHint();
      },
      pointer(event) {
        if (settings.autoMove) return;
        if (event.pointerType === 'mouse') {
          if (event.type === 'move' || event.type === 'down') move(event.x, event.y);
        } else {
          if (event.type === 'down' && touchId === null) { touchId = event.pointerId; move(event.x, event.y); }
          else if (event.type === 'move' && event.pointerId === touchId) move(event.x, event.y);
          else if ((event.type === 'up' || event.type === 'cancel') && event.pointerId === touchId) touchId = null;
        }
      },
      key({ key, shiftKey }) {
        if (settings.autoMove) return;
        const step = shiftKey ? 24 : 8;
        move(x * width + (key === 'ArrowRight' ? step : key === 'ArrowLeft' ? -step : 0), y * height + (key === 'ArrowDown' ? step : key === 'ArrowUp' ? -step : 0));
      },
      suspend() { touchId = null; },
      reset() { x = .1; y = .5; touchId = null; cycles = 0; lastElapsed = 0; movement = 'right'; constrain(); },
      render({ elapsed }) {
        const delta = Math.max(0, elapsed - lastElapsed);
        cycles = (cycles + delta * settings.frequency) % 1;
        lastElapsed = elapsed;
        if (settings.autoMove) {
          const min = cursorSize() / 2 + 8, span = Math.max(0, width - 2 * min);
          const next = advanceAutomatic((x * width - min) / Math.max(1, span), movement, settings.autoSpeed * delta, span);
          x = (min + next.position * span) / width; y = .5; movement = next.movement;
          refreshZone();
        }
        drawField(elapsed);
        const size = cursorSize(), left = x * width - size / 2, top = y * height - size / 2;
        const values = squareLuminances(cycles, zone?.direction || 'up', 1);
        const color = (value) => { const byte = Math.round(value * 255); return `rgb(${byte},${byte},${byte})`; };
        ctx.fillStyle = color(values.center); ctx.fillRect(left, top, size, size);
        if (zone) {
          const edge = size * settings.edgePercent / 100;
          ctx.fillStyle = color(values.top); ctx.fillRect(left, top, size, edge);
          ctx.fillStyle = color(values.bottom); ctx.fillRect(left, top + size - edge, size, edge);
        }
        refreshZone();
      },
      dispose() { touchId = null; },
    };
  },
};
