import { Exo2_700Bold } from '@expo-google-fonts/exo-2';
import { Orbitron_700Bold } from '@expo-google-fonts/orbitron';
import { useFonts } from 'expo-font';
import { useEffect, useState } from 'react';
import {
  Linking,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import Animated, {
  runOnUI,
  useAnimatedStyle,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Path, Polygon, Stop } from 'react-native-svg';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

// #region spin
/** Physics of one gust-driven sign. Angles in degrees, time in seconds. */
export const SPIN = {
  /** angular velocity one full-strength gust adds, deg/s (before inertia) */
  kick: 720,
  /** the most a sign can spin, deg/s */
  cap: 1500,
  /** how long the gust pushes, s */
  push: 0.22,
  /** per sign: inertia and the decay time constant of its bearing */
  inertia: [1, 1.24, 1.12],
  tau: [0.82, 1.02, 0.92],
  /** the coast takes over when its stop is this share of the remaining natural drift */
  handoff: 0.72,
  /** a stop nearer than this share of the drift would brake too hard: go round once more */
  minShare: 0.36,
  /** delay of each sign behind the one before it, s */
  stagger: 0.12,
};

export type Spinner = {
  a: number;
  w: number;
  mode: 'rest' | 'free' | 'coast';
  /** 0: no stop chosen yet, 1: stop before the drift end (matched braking), 2: stop past it (glide) */
  plan: number;
  pulses: { t0: number; dw: number }[];
  target: number;
  x0: number;
  v0: number;
  lam: number;
  ct: number;
};

export function makeSpinner(): Spinner {
  return { a: 0, w: 0, mode: 'rest', plan: 0, pulses: [], target: 0, x0: 0, v0: 0, lam: 0, ct: 0 };
}

/** Queue a gust on sign i at time `now` (+ delay). dir is +1 or -1, strength about 0.5-1.5. */
export function gust(s: Spinner, i: number, now: number, strength: number, dir: number, delay: number) {
  'worklet';
  s.pulses.push({ t0: now + delay, dw: (dir * SPIN.kick * strength) / SPIN.inertia[i] });
  if (s.mode === 'rest') s.mode = 'free';
}

/** Where the coast should stop (see the web original for the full derivation). */
export function coastTarget(a: number, w: number, tau: number) {
  'worklet';
  const dir = w >= 0 ? 1 : -1;
  const E = a + w * tau;
  const t = dir > 0 ? Math.floor(E / 360) * 360 : Math.ceil(E / 360) * 360;
  const share = ((t - a) * dir) / Math.max(1e-6, Math.abs(w) * tau);
  return share >= SPIN.minShare ? { target: t, plan: 1 } : { target: t + dir * 360, plan: 2 };
}

/** Rate L of the critically damped coast so the hand-off from drag can't be seen. */
export function coastRate(d: number, w: number, tau: number) {
  'worklet';
  const v = Math.max(Math.abs(w), 1);
  const r = d / (v * tau);
  const k = r <= 1 ? 1 + Math.sqrt(1 - r) : 1;
  return (k * v) / d;
}

/** Advance sign i from time now - dt to now. Frame-rate independent (substeps of at most 1/960 s). */
export function stepSpinner(s: Spinner, i: number, now: number, dt: number) {
  'worklet';
  if (s.mode === 'rest') return;
  const n = Math.max(1, Math.ceil(dt * 960 - 1e-9));
  const h = dt / n;
  const D = SPIN.push;
  for (let k = 0; k < n; k++) {
    const t = now - dt + (k + 1) * h;
    let alpha = 0;
    let busy = false;
    for (const p of s.pulses) {
      const u = t - p.t0;
      if (u < 0) busy = true;
      else if (u <= D) {
        alpha += ((p.dw * Math.PI) / (2 * D)) * Math.sin((Math.PI * u) / D);
        busy = true;
      }
    }
    s.pulses = s.pulses.filter((p) => t - p.t0 <= D);
    if (busy) {
      if (s.mode === 'coast') s.mode = 'free';
      s.plan = 0;
    }
    if (s.mode === 'free') {
      const tau = SPIN.tau[i];
      s.w += alpha * h;
      if (Math.abs(s.w) > SPIN.cap) s.w = Math.sign(s.w) * SPIN.cap;
      if (!busy) s.w *= Math.exp(-h / tau);
      s.a += s.w * h;
      if (!busy) {
        if (s.plan === 0) {
          const c = coastTarget(s.a, s.w, tau);
          s.target = c.target;
          s.plan = c.plan;
        }
        const share = ((s.target - s.a) * Math.sign(s.w)) / Math.max(1e-6, Math.abs(s.w) * tau);
        if (s.plan === 2 || share <= SPIN.handoff) {
          s.x0 = s.a - s.target;
          s.v0 = s.w;
          s.lam = coastRate(Math.abs(s.x0), s.w, tau);
          s.ct = 0;
          s.mode = 'coast';
        }
      }
    } else if (s.mode === 'coast') {
      s.ct += h;
      const L = s.lam;
      const e = Math.exp(-L * s.ct);
      const x = (s.x0 + (s.v0 + L * s.x0) * s.ct) * e;
      const v = (s.v0 - L * (s.v0 + L * s.x0) * s.ct) * e;
      s.a = s.target + x;
      s.w = v;
      if (Math.abs(x) < 0.25 && Math.abs(v) < 2) {
        s.a = 0;
        s.w = 0;
        s.mode = 'rest';
        s.plan = 0;
        return;
      }
    }
  }
}

/** Gust strength from the tap's distance to the pole (a longer lever pushes harder). */
export function strengthFor(dx: number, halfWidth: number) {
  return 0.62 + 0.78 * Math.min(1, Math.abs(dx) / Math.max(1, halfWidth));
}
// #endregion

/**
 * Rest pose of each sign, top to bottom: yaw about the pole, in-plane tilt, distance of its centre
 * from the top of the scene and sideways offset (both in sign widths). The signs are evenly spaced.
 */
const POSE = [
  { yaw: -32, tilt: -6, y: 0.27, x: 0.03 },
  { yaw: 16, tilt: 4, y: 0.62, x: -0.02 },
  { yaw: -22, tilt: -4, y: 0.97, x: 0.02 },
];

/** Scene height in sign widths: the least that holds all three signs, and the longest the post may grow. */
const SCENE = { min: 1.24, max: 1.5 };

// A dark lighting overlay whose opacity tracks each face's angle (not a brand colour).
const SHADE = '#080c28';

export type GustSignpostHeroProps = {
  /** Small line above the wordmark on the top sign. */
  owner?: string;
  /** The wordmark on the top sign (the headline). */
  word?: string;
  /** Big line on the middle (amber) arrow sign. */
  line?: string;
  /** Small line under it. */
  subline?: string;
  /** Big line on the bottom (blue) arrow sign. */
  line2?: string;
  /** Small line under it. */
  subline2?: string;
  /** Address the call to action mails. */
  email?: string;
  /** Label of the call to action (defaults to the address itself). */
  cta?: string;
  /** Topic word in the top-left corner. */
  topic?: string;
  /** Hero height in px. Leave it out to fill the space the parent gives it. */
  height?: number;
  /** Show the corner labels + "Send a gust" button + CTA. Off inside onboarding. */
  showChrome?: boolean;
};

/** One two-sided sign that spins about the pole. */
function Sign({
  which,
  spin,
  appear,
  W,
  H,
  signBg,
  content,
  reduced,
}: {
  which: 0 | 1 | 2;
  spin: SharedValue<Spinner[]>;
  appear: SharedValue<number>;
  W: number;
  H: number;
  signBg: string;
  content: React.ReactNode;
  reduced: boolean;
}) {
  const pose = POSE[which];

  // The outer only positions and tilts (2D) — no rotateY here. RN has no
  // transform-style: preserve-3d, so each FACE must carry its own perspective +
  // rotateY, with backfaceVisibility hidden, for a true two-sided plate.
  const outer = useAnimatedStyle(() => ({
    opacity: appear.value,
    transform: [
      { translateX: W * pose.x },
      { translateY: W * pose.y },
      { rotateZ: `${pose.tilt}deg` },
    ],
  }));

  const frontFace = useAnimatedStyle(() => {
    const yaw = pose.yaw + (reduced ? 0 : spin.value[which].a);
    return { transform: [{ perspective: W * 2.8 }, { rotateY: `${yaw}deg` }] };
  });
  const backFace = useAnimatedStyle(() => {
    const yaw = pose.yaw + (reduced ? 0 : spin.value[which].a) + 180;
    return { transform: [{ perspective: W * 2.8 }, { rotateY: `${yaw}deg` }] };
  });

  // The face darkens as it turns away from the viewer.
  const frontShade = useAnimatedStyle(() => {
    const r = ((pose.yaw + (reduced ? 0 : spin.value[which].a)) * Math.PI) / 180;
    return { opacity: Math.max(0, 0.42 * (1 - Math.cos(r + 0.42)) - 0.06) };
  });
  const backShade = useAnimatedStyle(() => {
    const r = ((pose.yaw + (reduced ? 0 : spin.value[which].a)) * Math.PI) / 180;
    return { opacity: Math.max(0, 0.42 * (1 - Math.cos(r + Math.PI + 0.42)) - 0.06) };
  });

  const faceBase = { borderRadius: W * 0.022, backgroundColor: signBg };

  return (
    <Animated.View style={[styles.sign, { width: W, height: H, marginLeft: -W / 2, marginTop: -H / 2 }, outer]}>
      {/* back face: same content, mirrored (scaleX -1) so it reads right from behind */}
      <Animated.View style={[styles.face, faceBase, backFace]}>
        <View style={[styles.faceFill, styles.mirror]}>{content}</View>
        <Animated.View style={[styles.shade, { borderRadius: W * 0.022, backgroundColor: SHADE }, backShade]} />
      </Animated.View>
      {/* front face */}
      <Animated.View style={[styles.face, faceBase, frontFace]}>
        {content}
        <Animated.View style={[styles.shade, { borderRadius: W * 0.022, backgroundColor: SHADE }, frontShade]} />
      </Animated.View>
    </Animated.View>
  );
}

export default function GustSignpostHero({
  owner = 'Welcome to',
  word = 'STORR',
  line = 'WHAT YOU OWN',
  subline = 'RECEIPTS · WARRANTY · REMINDERS',
  line2 = "WHAT IT'S WORTH",
  subline2 = 'PRICES · DATES · TOTAL VALUE',
  email = 'hello@storr.app',
  cta,
  topic = 'storr',
  height,
  showChrome = true,
}: GustSignpostHeroProps) {
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const reducedMotion = useReducedMotion();
  const [fontsLoaded] = useFonts({ Orbitron_700Bold, Exo2_700Bold });
  const [size, setSize] = useState({ w: width, h: height ?? width });

  const spin = useSharedValue<Spinner[]>([makeSpinner(), makeSpinner(), makeSpinner()]);
  const sim = useSharedValue(0);
  const appear0 = useSharedValue(0);
  const appear1 = useSharedValue(0);
  const appear2 = useSharedValue(0);

  // Scene geometry. The post runs the full height of the scene, so it grows to fill the space.
  const W = Math.min(size.w * 0.86, size.h / SCENE.min);
  const sceneH = Math.min(size.h, W * SCENE.max);
  const H = W * 0.255;
  const P = W * 0.058;
  const poleTop = H * 0.16;
  const poleH = sceneH - poleTop;

  // Colours, themed to the app: a green name plate, then amber and blue arrow plates.
  const sign1Bg = theme.primary;
  const sign2Bg = theme.amber;
  const sign3Bg = theme.blue;
  const onPlate = theme.onPrimary;

  // The simulation runs every frame on the UI thread.
  useFrameCallback((frame) => {
    'worklet';
    if (reducedMotion) return;
    const prev = frame.timeSincePreviousFrame;
    const dt = Math.min(0.05, Math.max(0, (prev == null ? 16 : prev) / 1000));
    sim.value += dt;
    const now = sim.value;
    spin.modify((arr) => {
      'worklet';
      stepSpinner(arr[0], 0, now, dt);
      stepSpinner(arr[1], 1, now, dt);
      stepSpinner(arr[2], 2, now, dt);
      return arr;
    });
  });

  // Fade the signs in (this is also the whole animation under Reduce Motion).
  useEffect(() => {
    appear0.value = withTiming(1, { duration: 700 });
    appear1.value = withDelay(120, withTiming(1, { duration: 700 }));
    appear2.value = withDelay(240, withTiming(1, { duration: 700 }));
    if (reducedMotion) return;
    // The intro is a first gust that spins the signs into place.
    const timer = setTimeout(() => {
      runOnUI(() => {
        'worklet';
        const now = sim.value;
        spin.modify((arr) => {
          'worklet';
          gust(arr[0], 0, now, 0.95, 1, 0);
          gust(arr[1], 1, now, 0.95, 1, SPIN.stagger);
          gust(arr[2], 2, now, 0.95, 1, SPIN.stagger * 2);
          return arr;
        });
      })();
    }, 260);
    return () => clearTimeout(timer);
  }, [appear0, appear1, appear2, reducedMotion, sim, spin]);

  // A tap sends a gust; the sign nearest the tap takes it first, then the next nearest.
  const kick = (localX: number | null, localY: number | null) => {
    if (reducedMotion) return;
    const cx = size.w / 2;
    const x = localX == null ? cx + W * 0.4 : localX;
    const y = localY == null ? size.h * 0.3 : localY;
    const dir = x >= cx ? 1 : -1;
    const str = strengthFor(x - cx, W / 2);
    const sceneTop = (size.h - sceneH) / 2;
    const distance = (i: number) => Math.abs(y - (sceneTop + W * POSE[i].y));
    const order = [0, 1, 2].sort((a, b) => distance(a) - distance(b));
    runOnUI((signs: number[], s: number, d: number) => {
      'worklet';
      const now = sim.value;
      spin.modify((arr) => {
        'worklet';
        signs.forEach((sign, rank) => gust(arr[sign], sign, now, s, d, SPIN.stagger * rank));
        return arr;
      });
    })(order, str, dir);
  };

  const onLayout = (e: LayoutChangeEvent) => {
    const { width: w, height: h } = e.nativeEvent.layout;
    setSize({ w, h });
  };

  const orbitron = fontsLoaded ? 'Orbitron_700Bold' : undefined;
  const exo = fontsLoaded ? 'Exo2_700Bold' : undefined;

  // The name plate: a small eyebrow and the wordmark, left-aligned, with a seal.
  const nameContent = (
    <View style={styles.faceFill} pointerEvents="none">
      <View style={styles.nameBlock}>
        <ThemedText numberOfLines={1} style={[styles.owner, { fontSize: W * 0.032, color: onPlate, fontFamily: exo }]}>
          {owner}
        </ThemedText>
        <ThemedText
          numberOfLines={1}
          adjustsFontSizeToFit
          style={[styles.word, { fontSize: W * 0.12, lineHeight: W * 0.13, color: onPlate, fontFamily: orbitron }]}>
          {word}
        </ThemedText>
      </View>
      <Seal size={W * 0.12} x={W * 0.8} y={H * 0.26} ring={onPlate} fill={theme.primaryStrong} />
    </View>
  );

  return (
    <View
      style={[styles.root, height == null ? styles.fill : { height }, { backgroundColor: theme.background }]}
      onLayout={onLayout}>
      {/* Tap anywhere for a gust. */}
      <Pressable
        style={[StyleSheet.absoluteFill, styles.tapArea]}
        onPress={(e) => kick(e.nativeEvent.locationX, e.nativeEvent.locationY)}
        accessibilityRole="button"
        accessibilityLabel="Send a gust">
        <View style={[styles.stage, { width: W, height: sceneH }]} pointerEvents="none">
          {/* pole */}
          <View style={[styles.pole, { width: P, height: poleH, left: (W - P) / 2, top: poleTop }]}>
            <LinearGradientBar />
          </View>
          {/* pole cap */}
          <View style={[styles.cap, { width: P * 1.62, left: (W - P * 1.62) / 2, top: 0, height: H * 0.2 }]}>
            <Svg viewBox="0 0 60 30" width="100%" height="100%" preserveAspectRatio="none">
              <Defs>
                <LinearGradient id="cg" x1="0" y1="0" x2="1" y2="0">
                  <Stop offset="0" stopColor="#8f98ad" />
                  <Stop offset="0.35" stopColor="#f5f7fb" />
                  <Stop offset="0.6" stopColor="#d6dbe5" />
                  <Stop offset="1" stopColor="#7f889e" />
                </LinearGradient>
              </Defs>
              <Path d="M6 8 L18 2 H42 L54 8 V24 L42 30 H18 L6 24Z" fill="url(#cg)" />
              <Path d="M6 8 L18 2 H42 L54 8 L42 12 H18Z" fill="rgba(255,255,255,0.55)" />
            </Svg>
          </View>

          {/* the three signs, hung from the top of the pole */}
          <View style={styles.signAnchor} pointerEvents="none">
            <Sign which={0} spin={spin} appear={appear0} W={W} H={H} signBg={sign1Bg} reduced={reducedMotion} content={nameContent} />
            <Sign which={1} spin={spin} appear={appear1} W={W} H={H} signBg={sign2Bg} reduced={reducedMotion} content={<ArrowPlate W={W} H={H} line={line} subline={subline} color={onPlate} font={exo} />} />
            <Sign which={2} spin={spin} appear={appear2} W={W} H={H} signBg={sign3Bg} reduced={reducedMotion} content={<ArrowPlate W={W} H={H} line={line2} subline={subline2} color={onPlate} font={exo} />} />
          </View>
        </View>
      </Pressable>

      {showChrome && (
        <View style={styles.chrome} pointerEvents="box-none">
          <ThemedText type="label" style={[styles.topic, { color: theme.primary }]}>
            {topic}
          </ThemedText>
          <Pressable
            onPress={() => kick(null, null)}
            style={[styles.gust, { backgroundColor: theme.primary }]}
            accessibilityRole="button">
            <ThemedText type="caption" style={{ color: theme.onPrimary }}>
              Send a gust
            </ThemedText>
          </Pressable>
          <Pressable
            onPress={() => Linking.openURL(`mailto:${email}`)}
            style={styles.cta}
            accessibilityRole="link">
            <ThemedText type="linkPrimary" style={{ color: theme.primary }}>
              {cta ?? email}
            </ThemedText>
          </Pressable>
        </View>
      )}
    </View>
  );
}

/** An arrow plate: a headline + small line, auto-shrinking to fit, and the arrow on the right. */
function ArrowPlate({
  W,
  H,
  line,
  subline,
  color,
  font,
}: {
  W: number;
  H: number;
  line: string;
  subline: string;
  color: string;
  font: string | undefined;
}) {
  return (
    <View style={styles.faceFill} pointerEvents="none">
      <View style={styles.arrowBlock}>
        <ThemedText
          numberOfLines={1}
          adjustsFontSizeToFit
          style={[styles.big, { fontSize: W * 0.078, lineHeight: W * 0.088, color, fontFamily: font }]}>
          {line}
        </ThemedText>
        <ThemedText
          numberOfLines={1}
          adjustsFontSizeToFit
          style={[styles.small, { fontSize: W * 0.03, color, fontFamily: font }]}>
          {subline}
        </ThemedText>
      </View>
      <View style={[styles.arrowSvg, { height: H * 0.6, top: H * 0.2, right: W * 0.045 }]}>
        <Svg viewBox="0 0 80 100" width={H * 0.6 * 0.8} height={H * 0.6}>
          <Defs>
            <LinearGradient id="ag" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor="#ffffff" />
              <Stop offset="1" stopColor="#f0e6cf" />
            </LinearGradient>
          </Defs>
          <Polygon points="2,30 42,30 42,4 78,50 42,96 42,70 2,70" fill="url(#ag)" />
        </Svg>
      </View>
    </View>
  );
}

/** Steel pole gradient as an SVG bar (fills its parent). */
function LinearGradientBar() {
  return (
    <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
      <Defs>
        <LinearGradient id="pole" x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor="#8d96aa" />
          <Stop offset="0.18" stopColor="#c9cfdb" />
          <Stop offset="0.38" stopColor="#f4f6fa" />
          <Stop offset="0.55" stopColor="#e3e7ef" />
          <Stop offset="0.8" stopColor="#aab2c3" />
          <Stop offset="1" stopColor="#7e879c" />
        </LinearGradient>
      </Defs>
      <Path d="M0 0 H100 V100 H0 Z" fill="url(#pole)" />
    </Svg>
  );
}

/** A small round seal sticker. */
function Seal({ size, x, y, ring, fill }: { size: number; x: number; y: number; ring: string; fill: string }) {
  return (
    <View style={{ position: 'absolute', left: x, top: y, width: size, height: size }} pointerEvents="none">
      <Svg viewBox="0 0 120 120" width="100%" height="100%">
        <Path d="M60 4 A56 56 0 1 0 116 60 L96 60 L84 22 Z" fill={fill} />
        <Path d="M42 40h36l10 10v24l-10 10H42L32 74V50z" fill="none" stroke={ring} strokeWidth={5} strokeLinejoin="miter" />
        <Path d="M50 48h6v10h4l6-10h7l-8 12 8 14h-7l-6-10h-4v10h-6z" fill={ring} />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    width: '100%',
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
  },
  fill: {
    flex: 1,
  },
  tapArea: {
    justifyContent: 'center',
  },
  stage: {
    position: 'relative',
    alignSelf: 'center',
  },
  pole: {
    position: 'absolute',
    overflow: 'hidden',
    borderRadius: 2,
  },
  cap: {
    position: 'absolute',
  },
  signAnchor: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
  },
  sign: {
    position: 'absolute',
    left: '50%',
    top: 0,
  },
  face: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    overflow: 'hidden',
    backfaceVisibility: 'hidden',
  },
  shade: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
  },
  faceFill: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
  },
  mirror: {
    transform: [{ scaleX: -1 }],
  },
  // Left text block on the name plate; leaves room on the right for the seal.
  nameBlock: {
    position: 'absolute',
    left: '8%',
    right: '28%',
    top: 0,
    bottom: 0,
    justifyContent: 'center',
  },
  // Left text block on the arrow plate; leaves room on the right for the arrow.
  arrowBlock: {
    position: 'absolute',
    left: '7%',
    right: '26%',
    top: 0,
    bottom: 0,
    justifyContent: 'center',
  },
  owner: {
    letterSpacing: 0.4,
    marginBottom: 2,
  },
  word: {
    letterSpacing: 0.5,
  },
  big: {
    letterSpacing: 0.3,
  },
  small: {
    letterSpacing: 0.8,
    marginTop: 4,
    opacity: 0.92,
  },
  arrowSvg: {
    position: 'absolute',
  },
  chrome: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    padding: Spacing.xl,
  },
  topic: {
    position: 'absolute',
    top: Spacing.xl,
    left: Spacing.xl,
  },
  gust: {
    position: 'absolute',
    top: Spacing.xl,
    alignSelf: 'center',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: Radius.pill,
  },
  cta: {
    position: 'absolute',
    bottom: Spacing.xl,
    right: Spacing.xl,
  },
});
