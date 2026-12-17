import React from 'react';
import {
  Pressable,
  StyleProp,
  StyleSheet,
  Switch as NativeSwitch,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import { ThemeColors } from '@theme/types';
import { ListSlot } from '../List/ListSlot';

interface SwitchItemProps {
  value: boolean;
  label: string;
  description?: string;
  /** Material Design Icons name shown in the leading slot. */
  icon?: string;
  descriptionNumberOfLines?: number;
  onPress: () => void;
  onLongPress?: () => void;
  theme: ThemeColors;
  style?: StyleProp<ViewStyle>;
}

const SwitchItem: React.FC<SwitchItemProps> = ({
  label,
  description,
  icon,
  descriptionNumberOfLines,
  onPress,
  onLongPress,
  theme,
  value,
  style,
}) => (
  <Pressable
    accessibilityLabel={label}
    accessibilityHint={description}
    accessibilityRole="switch"
    accessibilityState={{ checked: value }}
    android_ripple={{ color: theme.rippleColor }}
    style={style}
    onPress={onPress}
    onLongPress={onLongPress}
  >
    {/* Display-only: the Pressable owns touch, long press, ripple and
        accessibility. Compose's ListItem is a Surface that consumes every
        down, and Host then cancels the JS touch, so native touches must not
        reach it; this also stops the switch toggling on its own. */}
    <View
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={description ? styles.twoLineItem : styles.oneLineItem}
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: 16,
          paddingVertical: 10,
          gap: 16,
        }}
      >
        {icon ? <ListSlot content={icon} color={theme.primary} /> : null}
        <View style={{ flex: 1 }}>
          <Text style={{ color: theme.onSurface, fontSize: 16 }}>{label}</Text>
          {description ? (
            <Text
              numberOfLines={descriptionNumberOfLines}
              style={{
                color: theme.onSurfaceVariant,
                fontSize: 14,
                marginTop: 3,
              }}
            >
              {description}
            </Text>
          ) : null}
        </View>
        <NativeSwitch
          value={value}
          accessible={false}
          trackColor={{ false: theme.surfaceVariant, true: theme.primary }}
          thumbColor={value ? theme.onPrimary : theme.outline}
          ios_backgroundColor={theme.surfaceVariant}
        />
      </View>
    </View>
  </Pressable>
);

export default SwitchItem;

const styles = StyleSheet.create({
  // Reserve the MD3 one/two-line heights so rows don't jump before Compose
  // measures; longer descriptions still grow the row.
  oneLineItem: {
    minHeight: 56,
  },
  twoLineItem: {
    minHeight: 72,
  },
});
