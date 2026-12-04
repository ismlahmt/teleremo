import React from 'react';
import { TouchableOpacity, Text, StyleSheet, ViewStyle, StyleProp } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/useTheme';

interface RemoteButtonProps {
  iconName?: keyof typeof Ionicons.glyphMap;
  label?: string;
  onPress?: () => void;
  onPressIn?: () => void;
  onPressOut?: () => void;
  style?: StyleProp<ViewStyle>;
  color?: string;
  size?: 'normal' | 'large';
}

export const RemoteButton: React.FC<RemoteButtonProps> = ({
  iconName,
  label,
  onPress,
  onPressIn,
  onPressOut,
  style,
  color,
  size = 'normal',
}) => {
  const { isDark, colors } = useTheme();
  const isLarge = size === 'large';
  const resolvedColor = color ?? colors.primary;
  const flatStyle = StyleSheet.flatten(style);
  const hasCustomBg = Boolean(flatStyle && flatStyle.backgroundColor);

  return (
    <TouchableOpacity
      style={[
        styles.button,
        {
          backgroundColor: colors.glassButtonBg,
          borderColor: colors.glassButtonBorder,
          elevation: 0,
        },
        !isDark && !hasCustomBg && {
          shadowColor: colors.shadowColor,
          shadowOffset: { width: 0, height: 3 },
          shadowOpacity: 0.06,
          shadowRadius: 8,
        },
        style,
      ]}
      onPress={onPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      activeOpacity={0.5}
    >
      {iconName && <Ionicons name={iconName} size={isLarge ? 48 : 32} color={resolvedColor} />}
      {label && (
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.75}
          style={[styles.label, { color: resolvedColor, marginTop: iconName ? 8 : 0, textAlign: 'center' }]}
        >
          {label}
        </Text>
      )}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  button: {
    padding: 20,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
  },
});
