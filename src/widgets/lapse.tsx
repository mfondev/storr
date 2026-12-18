import { type ComponentProps } from 'react';
import { HStack, Image, Text, VStack } from '@expo/ui/swift-ui';
import {
  containerBackground,
  font,
  foregroundStyle,
  padding,
} from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

// The SF Symbol name type, taken straight from the Image component so the set
// of allowed icon names stays in step with @expo/ui.
type IconName = NonNullable<ComponentProps<typeof Image>['systemName']>;

/**
 * storr "Next to lapse" iOS home-screen widget.
 *
 * IMPORTANT: this file runs in a separate SwiftUI widget runtime, NOT the app.
 * That runtime allows no hooks, no state, no async, and no module-scope
 * constants referenced from inside the function — every value must be a prop
 * or a local declared inside the function. The app pushes live data in via
 * `updateSnapshot` (see src/utils/widget.ts). All colours arrive as light/dark
 * hex pairs sourced from theme.ts on the app side; the widget only picks one by
 * colour scheme. The literal defaults in `createWidget` below are the one-time
 * placeholder shown before the app has ever run — they mirror theme.ts
 * (card / text / textSecondary / primary).
 */

export type LapseWidgetProps = {
  /** True when the user has nothing with a warranty or expiry date. */
  empty: boolean;
  /** The item's name. */
  name: string;
  /** "Warranty" or "Expiry". */
  status: string;
  /** Human sentence, e.g. "Lapses in 12 days". */
  detail: string;
  /** SF Symbol name for the header icon. */
  icon: IconName;
  bgLight: string;
  bgDark: string;
  textLight: string;
  textDark: string;
  subLight: string;
  subDark: string;
  accentLight: string;
  accentDark: string;
};

function StorrLapse(props: LapseWidgetProps, environment: WidgetEnvironment) {
  'widget';

  const dark = environment.colorScheme === 'dark';
  const bg = dark ? props.bgDark : props.bgLight;
  const textColor = dark ? props.textDark : props.textLight;
  const subColor = dark ? props.subDark : props.subLight;
  const accent = dark ? props.accentDark : props.accentLight;
  const medium = environment.widgetFamily === 'systemMedium';

  return (
    <VStack
      alignment="leading"
      spacing={6}
      modifiers={[containerBackground(bg, 'widget'), padding({ all: 14 })]}>
      <HStack spacing={6}>
        <Image systemName={props.icon} color={accent} />
        <Text
          modifiers={[
            font({ textStyle: 'caption', weight: 'semibold' }),
            foregroundStyle(accent),
          ]}>
          {props.empty ? 'storr' : props.status}
        </Text>
      </HStack>

      {props.empty ? (
        <Text
          modifiers={[
            font({ textStyle: 'headline', weight: 'bold' }),
            foregroundStyle(textColor),
          ]}>
          Nothing to track yet
        </Text>
      ) : (
        <VStack alignment="leading" spacing={2}>
          <Text
            modifiers={[
              font({ textStyle: medium ? 'title2' : 'headline', weight: 'bold' }),
              foregroundStyle(textColor),
            ]}>
            {props.name}
          </Text>
          <Text
            modifiers={[
              font({ textStyle: 'subheadline', weight: 'medium' }),
              foregroundStyle(subColor),
            ]}>
            {props.detail}
          </Text>
        </VStack>
      )}
    </VStack>
  );
}

export default createWidget<LapseWidgetProps>('StorrLapse', StorrLapse, {
  empty: true,
  name: '',
  status: '',
  detail: '',
  icon: 'shippingbox',
  bgLight: '#FFFFFF',
  bgDark: '#161C19',
  textLight: '#141A17',
  textDark: '#EEF0EC',
  subLight: '#5F6A64',
  subDark: '#A2ABA5',
  accentLight: '#1E5A44',
  accentDark: '#6FB893',
});
