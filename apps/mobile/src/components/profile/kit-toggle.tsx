import { View } from 'react-native';

import { useEditorialLayout } from '@/components/home/editorial/primitives';
import { Touchable } from '@/components/ui/touchable';
import { useAppTheme } from '@/theme';

/** The kit's switch: 56 × 30, a 24 knob, the accent colour when on. */
export function KitToggle({ label, value, onChange, dim }: { label: string; value: boolean; onChange?: (next: boolean) => void; dim: boolean }) {
  const { colors } = useAppTheme();
  const { s } = useEditorialLayout();
  const { accent, rule } = colors.editorial;
  return (
    <Touchable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value, disabled: !onChange }}
      // react-native-web reads the ARIA prop, not accessibilityState.
      aria-checked={value}
      disabled={!onChange}
      haptic="selection"
      scaleTo={1}
      hitSlop={10}
      onPress={() => onChange?.(!value)}
      style={{ width: s(56), height: s(30), borderRadius: s(21), padding: s(3), alignItems: value ? 'flex-end' : 'flex-start', backgroundColor: value ? accent : rule, opacity: dim ? 0.5 : 1 }}
    >
      <View style={{ width: s(24), height: s(24), borderRadius: s(12), backgroundColor: '#F9F9F9' }} />
    </Touchable>
  );
}
