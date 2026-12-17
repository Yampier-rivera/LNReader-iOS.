import React, { useEffect, useRef, useState } from 'react';
import { PanResponder, StyleProp, View, ViewStyle } from 'react-native';
import { useTheme } from '@hooks/persisted';

export interface SliderProps {
  value: number;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
  showStops?: boolean;
  accessibilityLabel?: string;
  onValueChange?: (value: number) => void;
  onSlidingComplete?: (value: number) => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

const Slider = ({
  value,
  min = 0,
  max = 1,
  step,
  disabled = false,
  accessibilityLabel,
  onValueChange,
  onSlidingComplete,
  style,
  testID = 'slider',
}: SliderProps) => {
  const theme = useTheme();
  const upper = max > min ? max : min + 1;
  const [display, setDisplay] = useState(value);
  const trackWidth = useRef(0);
  const startX = useRef(0);
  const active = useRef(false);
  const last = useRef(value);
  const config = useRef({
    min,
    upper,
    step,
    disabled,
    onValueChange,
    onSlidingComplete,
  });

  useEffect(() => {
    config.current = {
      min,
      upper,
      step,
      disabled,
      onValueChange,
      onSlidingComplete,
    };
  });
  useEffect(() => {
    if (!active.current) {
      last.current = value;
      setDisplay(value);
    }
  }, [value]);

  // PanResponder reads these refs only when a native gesture callback fires.
  // oxlint-disable-next-line react/refs
  const [responder] = useState(() => {
    const update = (x: number) => {
      const {
        min: low,
        upper: high,
        step: increment,
        onValueChange: change,
      } = config.current;
      if (trackWidth.current <= 0) return;
      let next =
        low + Math.max(0, Math.min(1, x / trackWidth.current)) * (high - low);
      if (increment && increment > 0) {
        next = low + Math.round((next - low) / increment) * increment;
      }
      next = Number(Math.max(low, Math.min(high, next)).toFixed(6));
      if (last.current !== next) {
        last.current = next;
        setDisplay(next);
        change?.(next);
      }
    };
    const finish = () => {
      active.current = false;
      config.current.onSlidingComplete?.(last.current);
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => !config.current.disabled,
      onPanResponderGrant: event => {
        active.current = true;
        startX.current = event.nativeEvent.locationX;
        update(startX.current);
      },
      onPanResponderMove: (_event, gesture) =>
        update(startX.current + gesture.dx),
      onPanResponderRelease: finish,
      onPanResponderTerminate: finish,
      onPanResponderTerminationRequest: () => false,
    });
  });
  const ratio = Math.max(0, Math.min(1, (display - min) / (upper - min)));

  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      accessibilityValue={{
        min,
        max: upper,
        now: Math.max(min, Math.min(upper, display)),
      }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={({ nativeEvent }) => {
        if (disabled) return;
        const direction = nativeEvent.actionName === 'increment' ? 1 : -1;
        const next = Math.max(
          min,
          Math.min(
            upper,
            Number(
              (display + direction * (step || (upper - min) / 20)).toFixed(6),
            ),
          ),
        );
        last.current = next;
        setDisplay(next);
        onValueChange?.(next);
        onSlidingComplete?.(next);
      }}
      testID={testID}
      style={[
        { height: 44, justifyContent: 'center', opacity: disabled ? 0.4 : 1 },
        style,
      ]}
      onLayout={event => {
        trackWidth.current = event.nativeEvent.layout.width;
      }}
      {...responder.panHandlers}
    >
      <View
        pointerEvents="none"
        style={{
          height: 4,
          borderRadius: 2,
          backgroundColor: theme.secondaryContainer,
        }}
      >
        <View
          style={{
            height: 4,
            borderRadius: 2,
            width: `${ratio * 100}%`,
            backgroundColor: theme.primary,
          }}
        />
        <View
          style={{
            position: 'absolute',
            left: `${ratio * 100}%`,
            marginLeft: -10,
            top: -8,
            width: 20,
            height: 20,
            borderRadius: 10,
            backgroundColor: theme.primary,
          }}
        />
      </View>
    </View>
  );
};

export default React.memo(Slider);
