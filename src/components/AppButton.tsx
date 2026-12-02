import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { theme } from '../theme';

type ButtonVariant = 'primary' | 'lime' | 'emerald' | 'outline' | 'danger';
type ButtonSize = 'lg' | 'md' | 'sm';

interface AppButtonProps {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: React.ComponentProps<typeof Ionicons>['name'];
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}

const HEIGHTS: Record<ButtonSize, number> = {
  lg: 52,
  md: 48,
  sm: 38,
};

const FONT_SIZES: Record<ButtonSize, number> = {
  lg: 15.5,
  md: 14.5,
  sm: 13,
};

const PADDING_H: Record<ButtonSize, number> = {
  lg: 22,
  md: 18,
  sm: 14,
};

export function AppButton({
  label,
  onPress,
  variant = 'primary',
  size = 'lg',
  icon,
  disabled = false,
  style,
}: AppButtonProps) {
  const height = HEIGHTS[size];
  const fontSize = FONT_SIZES[size];
  const paddingHorizontal = PADDING_H[size];

  const textColor =
    variant === 'primary'
      ? theme.colors.lime
      : variant === 'lime'
      ? theme.colors.forest
      : variant === 'emerald'
      ? '#FFFFFF'
      : variant === 'danger'
      ? theme.colors.danger
      : theme.colors.text;

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.base,
        { height, paddingHorizontal },
        variant === 'primary'
          ? styles.primary
          : variant === 'lime'
          ? styles.lime
          : variant === 'emerald'
          ? styles.emerald
          : variant === 'danger'
          ? styles.danger
          : styles.outline,
        disabled ? styles.disabled : null,
        pressed && !disabled ? styles.pressed : null,
        style,
      ]}
    >
      {icon ? (
        <Ionicons
          name={icon}
          size={size === 'sm' ? 15 : 19}
          color={textColor}
        />
      ) : null}
      <Text style={[styles.label, { fontSize, color: textColor }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: theme.radius.full,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primary: {
    backgroundColor: theme.colors.forest,
  },
  lime: {
    backgroundColor: theme.colors.lime,
  },
  emerald: {
    backgroundColor: theme.colors.emerald,
  },
  outline: {
    backgroundColor: theme.colors.surface,
    borderWidth: 1.5,
    borderColor: theme.colors.border,
  },
  danger: {
    backgroundColor: theme.colors.dangerLight,
  },
  label: {
    fontWeight: '800',
    letterSpacing: -0.1,
  },
  pressed: {
    opacity: 0.85,
  },
  disabled: {
    opacity: 0.65,
  },
});
