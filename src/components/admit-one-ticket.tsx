import { useId, useMemo } from 'react';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, {
  Circle,
  ClipPath,
  Defs,
  G,
  Line,
  Path,
  RadialGradient,
  Rect,
  Stop,
  Text as SvgText,
} from 'react-native-svg';

import { Fonts } from '@/constants/theme';

/**
 * The ticket keeps its own fixed proportions (741 × 425 in the original design),
 * so the home screen sizes its height from this instead of an arbitrary ratio.
 */
export const TICKET_ASPECT = 741 / 425;

/**
 * A ticket's five print colours. These are the artwork itself — like the inks
 * baked into a printed ticket — so they live with the component and stay the
 * same in light and dark mode. Each is one hue at five lightnesses:
 *  - `front`/`mid`/`back`: light → dark tones the dithered texture is built from
 *  - `ink`: the near-black printed text (kept very dark so it reads on the tint)
 *  - `watermark`: the faint number on the stub
 */
export type TicketPalette = {
  back: string;
  mid: string;
  front: string;
  ink: string;
  watermark: string;
};

/** The three ticket colours used on the home screen. */
export const TicketPalettes = {
  green: { back: '#1d6b46', mid: '#36965f', front: '#c2e8d2', ink: '#0a2c1c', watermark: '#dcf3e5' },
  teal: { back: '#15726d', mid: '#2fa097', front: '#c3e9e4', ink: '#082b28', watermark: '#dbf2ef' },
  orange: { back: '#ef671c', mid: '#fe9046', front: '#ffd0a6', ink: '#46260f', watermark: '#ffe3cb' },
} as const satisfies Record<string, TicketPalette>;

// Geometry and layout, ported verbatim from the original component as fractions
// of the ticket width (reference width 741), so every size scales together.
const REF = 741;
const GEOMETRY = {
  corner: 25 / REF,
  notch: 21 / REF,
  perforation: 562 / REF,
} as const;
const LAYOUT = {
  padding: 57 / REF,
  labelTop: 58 / REF,
  labelSize: 19.72 / REF,
  labelTracking: 0.016,
  nameTop: 185 / REF,
  nameSize: 64.79 / REF,
  nameLead: 65 / REF,
  nameTracking: -0.01,
  footerTop: 348 / REF,
  footerSize: 19.72 / REF,
  footerTracking: 0.016,
  stubSize: 67.61 / REF,
  stubOpacity: 0.88,
  watermarkSize: 144 / REF,
  watermarkOpacity: 0.6,
} as const;

// 4×4 ordered (Bayer) matrix — the threshold grid that turns a smooth brightness
// field into the ticket's pixel-dithered texture.
const BAYER4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
] as const;

/**
 * Keeps the printed text readable. Measured in ticket heights from the nearest
 * edge: the texture is at full strength up to `start`, then fades towards the
 * pale tone over `ramp`. `strength` (0–1) is how pale the middle gets; below 1
 * a few scattered pixels stay so the centre still reads as textured.
 */
const TEXT_CLEAR = { start: 0.015, ramp: 0.085, strength: 0.9 } as const;

const MAX_TILT = 5; // degrees — kept small so a tilt never fights the carousel swipe
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** The ticket outline, including the two half-circle notches on the perforation. */
function ticketPath(w: number, h: number): string {
  const r = GEOMETRY.corner * w;
  const n = GEOMETRY.notch * w;
  const p = GEOMETRY.perforation * w;
  return [
    `M ${r} 0`,
    `L ${p - n} 0`,
    `A ${n} ${n} 0 0 0 ${p + n} 0`,
    `L ${w - r} 0`,
    `A ${r} ${r} 0 0 0 ${w} ${r}`,
    `L ${w} ${h - r}`,
    `A ${r} ${r} 0 0 0 ${w - r} ${h}`,
    `L ${p + n} ${h}`,
    `A ${n} ${n} 0 0 0 ${p - n} ${h}`,
    `L ${r} ${h}`,
    `A ${r} ${r} 0 0 0 0 ${h - r}`,
    `L 0 ${r}`,
    `A ${r} ${r} 0 0 0 ${r} 0`,
    'Z',
  ].join(' ');
}

/** Break the stat into up to three upper-cased lines, as the original did. */
function splitName(name: string, max = 3): string[] {
  const clean = name.trim().replace(/\s+/g, ' ').toUpperCase();
  if (!clean) return [];
  const lines: string[] = [];
  for (const word of clean.split(' ')) {
    if (lines.length < max) lines.push(word);
    else lines[lines.length - 1] = `${lines[lines.length - 1]} ${word}`;
  }
  return lines;
}

type FitOptions = {
  availableWidth: number;
  availableHeight: number;
  fontSize: number;
  lineHeight: number;
  tracking: number;
};

/** Shrink multi-line text just enough to fit its box (never grows past 1). */
function fitScale(lines: string[], opts: FitOptions): number {
  if (lines.length === 0) return 1;
  const { availableWidth, availableHeight, fontSize, lineHeight, tracking } = opts;
  if (fontSize <= 0 || availableWidth <= 0) return 1;
  const longest = Math.max(...lines.map((line) => line.length));
  const charWidth = (0.6 + tracking) * fontSize;
  const block = lines.length * lineHeight;
  return Math.max(
    0.05,
    Math.min(
      1,
      charWidth > 0 ? availableWidth / (longest * charWidth) : 1,
      block > 0 && availableHeight > 0 ? availableHeight / block : 1,
    ),
  );
}

/**
 * Builds the dithered texture as two SVG path strings — one for the mid tone and
 * one for the light tone, each a run of tiny squares. A smooth brightness field
 * (a radial glow plus a diagonal sweep and swirl, standing in for the original
 * shader) is thresholded through the Bayer matrix, so the result is a genuine
 * ordered dither drawn entirely with react-native-svg and computed once.
 */
function buildDither(w: number, h: number): { mid: string; front: string } {
  const size = Math.max(4, Math.round(w / 60));
  const cols = Math.ceil(w / size);
  const rows = Math.ceil(h / size);
  const centreX = 0.62;
  const centreY = 0.3;
  const radius = 0.58;
  let mid = '';
  let front = '';
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const x = col * size;
      const y = row * size;
      const u = (x + size / 2) / w;
      const v = (y + size / 2) / h;
      const dx = (u - centreX) * w;
      const dy = (v - centreY) * h;
      const radial = Math.max(0, Math.min(1, 1 - Math.sqrt(dx * dx + dy * dy) / (radius * w)));
      const sweep = 0.5 + 0.5 * Math.sin((u - v) * 3.2 + 0.6);
      const swirl = 0.5 + 0.5 * Math.cos(u * 5 + Math.sin(v * 4) * 2);
      // Biased light so the ticket is mostly the pale `front` tone — the darker
      // tones gather at the edges, keeping the printed text over a light field.
      const field = Math.max(
        0,
        Math.min(1, 0.46 + radial * 0.42 + (sweep - 0.5) * 0.22 + (swirl - 0.5) * 0.15),
      );
      // Lift the field towards the pale tone away from the edges, so the dark
      // pixels frame the ticket instead of sitting behind the printed text.
      const edge = Math.min(u * w, (1 - u) * w, v * h, (1 - v) * h) / h;
      const lift = Math.max(0, Math.min(1, (edge - TEXT_CLEAR.start) / TEXT_CLEAR.ramp));
      const brightness = field + (1 - field) * lift * TEXT_CLEAR.strength;
      const threshold = BAYER4[row & 3][col & 3] / 16;
      const dithered = brightness + (threshold - 0.5) * 0.9;
      const cell = `M${x} ${y}h${size}v${size}h${-size}z`;
      if (dithered > 0.5) front += cell;
      else if (dithered > 0.26) mid += cell;
    }
  }
  return { mid, front };
}

type AdmitOneTicketProps = {
  /** Small top label, e.g. "STORR". */
  label: string;
  /** Big headline stat, e.g. "5 ITEMS". */
  stat: string;
  /** Lower line under the stat, e.g. "5 items in your storr". */
  subtitle: string;
  /** Rotated text on the perforated stub, e.g. "Items tracked". */
  stub: string;
  /** Faint number printed behind the stub text. */
  watermark: string;
  /** The ticket's print colours. Defaults to the orange ticket. */
  palette?: TicketPalette;
  width: number;
  height: number;
  onPress?: () => void;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

export function AdmitOneTicket({
  label,
  stat,
  subtitle,
  stub,
  watermark,
  palette = TicketPalettes.orange,
  width: w,
  height: h,
  onPress,
  accessibilityLabel,
  style,
}: AdmitOneTicketProps) {
  // Unique, SVG-safe ids so three tickets on screen don't share clip/gradient ids.
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const clipId = `ticket-${uid}`;
  const glareClipId = `glareClip-${uid}`;
  const glareId = `glare-${uid}`;

  const clip = useMemo(() => ticketPath(w, h), [w, h]);
  const dither = useMemo(() => buildDither(w, h), [w, h]);

  const pad = LAYOUT.padding * w;
  const perfX = GEOMETRY.perforation * w;

  const labelSize = LAYOUT.labelSize * w;
  const labelBaseline = LAYOUT.labelTop * w + labelSize * 0.82;

  const footerSize = LAYOUT.footerSize * w;
  const footerBaseline = LAYOUT.footerTop * w + footerSize * 0.82;

  // Headline: split, then scale down to fit the space left of the perforation.
  const nameLines = useMemo(() => splitName(stat), [stat]);
  const nameScale = fitScale(nameLines, {
    availableWidth: perfX - pad - 0.03 * w,
    availableHeight: LAYOUT.footerTop * w - LAYOUT.nameTop * w - 0.02 * w,
    fontSize: LAYOUT.nameSize * w,
    lineHeight: LAYOUT.nameLead * w,
    tracking: LAYOUT.nameTracking,
  });
  const nameSize = LAYOUT.nameSize * w * nameScale;
  const nameLead = LAYOUT.nameLead * w * nameScale;
  const nameTop = LAYOUT.nameTop * w;

  // Stub + watermark: vertical, centred on the stub and rotated a quarter turn.
  const stubCentreX = (perfX + w) / 2;
  const stubCentreY = h / 2;
  const stubAvailable = h - 2 * pad;
  const stubSize =
    LAYOUT.stubSize * w * Math.min(1, stubAvailable / Math.max(1, stub.length * LAYOUT.stubSize * w * 0.62));
  const watermarkSize = LAYOUT.watermarkSize * w;

  // --- tilt + glare (small, spring-settled, driven by the finger) ---
  const rotateX = useSharedValue(0);
  const rotateY = useSharedValue(0);
  const scale = useSharedValue(1);
  const glareX = useSharedValue(w / 2);
  const glareY = useSharedValue(h / 2);
  const glareOpacity = useSharedValue(0);

  const settle = (): void => {
    'worklet';
    rotateX.set(withSpring(0, { damping: 18, stiffness: 160 }));
    rotateY.set(withSpring(0, { damping: 18, stiffness: 160 }));
    scale.set(withSpring(1, { damping: 18, stiffness: 160 }));
    glareOpacity.set(withTiming(0, { duration: 250 }));
  };

  // manualActivation + never activating means the gesture only *observes* touches:
  // it reads finger position for the tilt but never claims the pan, so the
  // carousel's horizontal swipe and the page's vertical scroll are untouched.
  const pan = Gesture.Pan()
    .manualActivation(true)
    .onTouchesDown((event) => {
      const touch = event.allTouches[0];
      if (!touch) return;
      glareX.set(touch.x);
      glareY.set(touch.y);
      glareOpacity.set(withTiming(0.8, { duration: 160 }));
      scale.set(withSpring(1.02, { damping: 18, stiffness: 160 }));
    })
    .onTouchesMove((event) => {
      const touch = event.allTouches[0];
      if (!touch) return;
      const nx = touch.x / w - 0.5;
      const ny = touch.y / h - 0.5;
      rotateX.set(-ny * 2 * MAX_TILT);
      rotateY.set(nx * 2 * MAX_TILT);
      glareX.set(touch.x);
      glareY.set(touch.y);
    })
    .onTouchesUp(settle)
    .onFinalize(settle);

  const tap = Gesture.Tap()
    .maxDistance(12)
    .onEnd((_event, success) => {
      if (success && onPress) runOnJS(onPress)();
    });

  const gesture = Gesture.Simultaneous(pan, tap);

  const tiltStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 900 },
      { rotateX: `${rotateX.get()}deg` },
      { rotateY: `${rotateY.get()}deg` },
      { scale: scale.get() },
    ],
  }));
  const glareStyle = useAnimatedStyle(() => ({ opacity: glareOpacity.get() }));
  const glareProps = useAnimatedProps(() => ({ cx: glareX.get(), cy: glareY.get() }));

  const sans = Fonts.bodySemiBold;

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        style={[{ width: w, height: h }, tiltStyle, style]}>
        <Svg width={w} height={h}>
          <Defs>
            <ClipPath id={clipId}>
              <Path d={clip} />
            </ClipPath>
          </Defs>
          <G clipPath={`url(#${clipId})`}>
            {/* Base fill + the two dither tones */}
            <Rect x={0} y={0} width={w} height={h} fill={palette.back} />
            <Path d={dither.mid} fill={palette.mid} />
            <Path d={dither.front} fill={palette.front} />

            {/* Perforation */}
            <Line
              x1={perfX}
              y1={0}
              x2={perfX}
              y2={h}
              stroke={palette.ink}
              strokeOpacity={0.33}
              strokeWidth={Math.max(1, 0.0022 * w)}
              strokeDasharray={[0.012 * w, 0.012 * w]}
            />

            {/* Faint watermark number behind the stub text */}
            <SvgText
              x={0}
              y={0}
              dy={watermarkSize * 0.35}
              fontFamily={sans}
              fontSize={watermarkSize}
              fill={palette.watermark}
              fillOpacity={LAYOUT.watermarkOpacity}
              textAnchor="middle"
              transform={`translate(${stubCentreX}, ${stubCentreY}) rotate(-90)`}>
              {watermark}
            </SvgText>

            {/* Printed text */}
            <SvgText
              x={pad}
              y={labelBaseline}
              fontFamily={sans}
              fontSize={labelSize}
              fill={palette.ink}
              letterSpacing={LAYOUT.labelTracking * labelSize}>
              {label.toUpperCase()}
            </SvgText>

            {nameLines.map((line, index) => (
              <SvgText
                key={`${line}-${index}`}
                x={pad}
                y={nameTop + nameSize * 0.82 + index * nameLead}
                fontFamily={sans}
                fontSize={nameSize}
                fill={palette.ink}
                letterSpacing={LAYOUT.nameTracking * nameSize}>
                {line}
              </SvgText>
            ))}

            <SvgText
              x={pad}
              y={footerBaseline}
              fontFamily={sans}
              fontSize={footerSize}
              fill={palette.ink}
              letterSpacing={LAYOUT.footerTracking * footerSize}>
              {subtitle.toUpperCase()}
            </SvgText>

            {/* Rotated stub text */}
            <SvgText
              x={0}
              y={0}
              dy={stubSize * 0.35}
              fontFamily={sans}
              fontSize={stubSize}
              fill={palette.ink}
              fillOpacity={LAYOUT.stubOpacity}
              textAnchor="middle"
              transform={`translate(${stubCentreX}, ${stubCentreY}) rotate(-90)`}>
              {stub.toUpperCase()}
            </SvgText>
          </G>
        </Svg>

        {/* Glare: a soft white blotch that follows the finger, clipped to the
            ticket (notches included) and faded in only while touched. */}
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, glareStyle]}>
          <Svg width={w} height={h}>
            <Defs>
              <RadialGradient id={glareId} cx="50%" cy="50%" r="50%">
                <Stop offset="0" stopColor="#ffffff" stopOpacity={0.35} />
                <Stop offset="0.7" stopColor="#ffffff" stopOpacity={0} />
              </RadialGradient>
              <ClipPath id={glareClipId}>
                <Path d={clip} />
              </ClipPath>
            </Defs>
            <G clipPath={`url(#${glareClipId})`}>
              <AnimatedCircle animatedProps={glareProps} r={w * 0.5} fill={`url(#${glareId})`} />
            </G>
          </Svg>
        </Animated.View>
      </Animated.View>
    </GestureDetector>
  );
}
