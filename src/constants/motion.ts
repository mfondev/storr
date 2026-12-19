/**
 * Motion tokens — the single source of spring feel, momentum and boundary
 * resistance, translated from Apple's "Designing Fluid Interfaces" (WWDC 2018)
 * to react-native-reanimated.
 *
 * Apple describes a spring with two designer values: a damping ratio (overshoot)
 * and a response (how fast it reaches the target, in seconds). Reanimated takes
 * exactly those as `dampingRatio` + `duration`, so the mapping is direct:
 *   damping 1.0  -> dampingRatio 1    (critically damped, no bounce)
 *   damping 0.8  -> dampingRatio 0.8  (a little overshoot, for momentum)
 *   response Xs  -> duration X*1000 ms
 *
 * Every preset sets `reduceMotion: ReduceMotion.System`, so when the user has
 * "Reduce Motion" on, the spring resolves instantly instead of travelling.
 */

import { ReduceMotion, type WithSpringConfig } from 'react-native-reanimated';

export const Spring = {
  /** Critically damped default — graceful, no overshoot. (Apple: damping 1.0, response ~0.35) */
  default: { dampingRatio: 1, duration: 350, reduceMotion: ReduceMotion.System },
  /** Snappy press feedback on buttons and tiles. */
  press: { dampingRatio: 1, duration: 180, reduceMotion: ReduceMotion.System },
  /** Drawer / bottom sheet. (Apple: damping ~0.8, response 0.3) */
  sheet: { dampingRatio: 0.82, duration: 340, reduceMotion: ReduceMotion.System },
  /** Momentum interactions — a flick or drag release that earned a little bounce. */
  momentum: { dampingRatio: 0.8, duration: 420, reduceMotion: ReduceMotion.System },
} satisfies Record<string, WithSpringConfig>;

/**
 * Apple's momentum projection (exponential decay), from the Designing Fluid
 * Interfaces sample code — NOT the textbook v²/(2·a). Given a release velocity
 * (px/s) it returns the distance the content would coast before stopping, so a
 * flick can be snapped to where the gesture was *going*, not where it let go.
 * `decelerationRate` ≈ 0.998 for a normal scroll feel, 0.99 for snappier.
 */
export function project(velocity: number, decelerationRate = 0.998): number {
  'worklet';
  return ((velocity / 1000) * decelerationRate) / (1 - decelerationRate);
}

/**
 * Progressive resistance past a boundary — the iOS rubber-band. The further
 * `overshoot` goes beyond the edge, the less the surface follows, so an edge
 * reads as "responsive, but there's nothing more here" instead of a hard stop.
 * `dimension` is the travel the resistance is scaled against (e.g. page width).
 */
export function rubberband(overshoot: number, dimension: number, constant = 0.55): number {
  'worklet';
  const over = Math.abs(overshoot);
  const resisted = (over * dimension * constant) / (dimension + constant * over);
  return overshoot < 0 ? -resisted : resisted;
}
