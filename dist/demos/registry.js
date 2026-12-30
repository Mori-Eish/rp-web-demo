import { inputSandbox } from './input-sandbox.js';
import { perpetualSquare } from './perpetual-square.js';
import { fanWind } from './fan-wind.js';
import { bendingBar } from './bending-bar.js';
import { alternatingDirections } from './alternating-directions.js';
import { liftingWeight } from './lifting-weight.js';
import { tileRipple } from './tile-ripple.js';
import { donutCompliance } from './donut-compliance.js';
import { donutTiles } from './donut-tiles.js';
import { pullingSquare } from './pulling-square.js';

const hostname = globalThis.location?.hostname;
const localDemo = hostname === '127.0.0.1' || hostname === 'localhost';

// 基本デモ2件に続けて、論文の応用例を図のA〜F順に並べる。
export const demos = [
  perpetualSquare, alternatingDirections,
  fanWind, liftingWeight, pullingSquare, donutCompliance, bendingBar, donutTiles,
];

if (localDemo) {
  demos.push(tileRipple, inputSandbox);
}

export const plannedSlots = 0;
