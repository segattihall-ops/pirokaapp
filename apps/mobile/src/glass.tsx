import type { ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';

export const color = {
  ink: '#07110D',
  surface: '#18221E',
  elevated: '#27302C',
  text: '#F2F7F4',
  secondary: '#C9D4CF',
  muted: '#A7B3AE',
  emerald: '#00D68F',
  pressed: '#00B87B',
  silver: '#E8ECEA',
} as const;

type Tone = 'quiet' | 'chrome' | 'hero' | 'opaque';
export function Glass({ children, tone = 'quiet', style, reduceTransparency = false }: {
  children: ReactNode;
  tone?: Tone;
  style?: StyleProp<ViewStyle>;
  reduceTransparency?: boolean;
}) {
  const bright = tone === 'hero' || tone === 'chrome';
  const opaque = tone === 'opaque' || reduceTransparency || Platform.OS !== 'ios';
  return (
    <View style={[styles.shell, bright && styles.bright, style]}>
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.clip]}>
        {!opaque && Platform.OS === 'ios' && <BlurView intensity={30} tint="dark" style={StyleSheet.absoluteFill} />}
        <LinearGradient
          colors={opaque
            ? [color.elevated, color.surface, color.ink]
            : ['rgba(242,247,244,0.20)', 'rgba(24,34,30,0.83)', 'rgba(7,17,13,0.96)']}
          locations={[0, 0.29, 1]}
          start={{ x: 0.1, y: 0 }}
          end={{ x: 0.8, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
        <LinearGradient
          colors={['rgba(0,214,143,0.18)', 'rgba(0,214,143,0)', 'rgba(0,214,143,0.13)']}
          locations={[0, 0.54, 1]}
          style={StyleSheet.absoluteFill}
          start={{ x: 1, y: 0 }}
          end={{ x: 0, y: 1 }}
        />
        <View style={styles.sheen} />
      </View>
      {children}
    </View>
  );
}
export function GlassButton({ label, onPress, primary = false, disabled = false, style }: {
  label: string;
  onPress: () => void;
  primary?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
      style={({ pressed }) => [styles.button, primary ? styles.primary : styles.secondary, pressed && styles.pressed, disabled && styles.disabled, style]}>
      {primary && !disabled && <LinearGradient pointerEvents="none" colors={['#E8ECEA', color.emerald, color.pressed]}
        locations={[0, 0.25, 1]} style={[StyleSheet.absoluteFill, styles.buttonGradient]} />}
      <Text style={[styles.label, primary && !disabled ? styles.darkLabel : undefined]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  shell: {
    backgroundColor: 'rgba(7,17,13,0.58)', borderWidth: 1, borderColor: 'rgba(232,236,234,0.25)', borderRadius: 20,
    padding: 16, shadowColor: color.emerald, shadowOpacity: 0.15, shadowRadius: 18, shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  bright: { borderColor: 'rgba(0,214,143,0.66)', shadowOpacity: 0.35, shadowRadius: 25 },
  clip: { borderRadius: 19, overflow: 'hidden' },
  sheen: { height: 1, position: 'absolute', top: 0, left: 14, right: 14, backgroundColor: 'rgba(232,236,234,0.58)' },
  button: { minHeight: 48, minWidth: 44, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 10 },
  buttonGradient: { borderRadius: 13 },
  primary: { backgroundColor: color.emerald, borderColor: 'rgba(232,236,234,0.72)', shadowColor: color.emerald, shadowOpacity: 0.5, shadowRadius: 15, shadowOffset: { width: 0, height: 3 }, elevation: 4 },
  secondary: { backgroundColor: 'rgba(24,34,30,0.94)', borderColor: 'rgba(232,236,234,0.26)' },
  label: { color: color.text, fontSize: 15, fontWeight: '600', textAlign: 'center' },
  darkLabel: { color: color.ink, fontWeight: '700' },
  pressed: { opacity: 0.82 },
  disabled: { opacity: 0.45, backgroundColor: color.elevated },
});
