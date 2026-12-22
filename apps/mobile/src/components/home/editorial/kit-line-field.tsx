import { useState, type Ref } from 'react';
import { StyleSheet, View, type TextInputProps } from 'react-native';

import { Text, TextInput } from '@/components/ui/text';
import { useAppTheme } from '@/theme';

import { headingFace, useEditorialLayout } from './primitives';

type KitLineFieldProps = Omit<TextInputProps, 'placeholder'> & {
  label: string;
  error?: string;
  /** A note under the line while the field is being filled in. */
  hint?: string;
  ref?: Ref<TextInput>;
};

/**
 * The kit's form field (Input/Text/Light, 50 tall): a 15pt label on a hairline. Once there is
 * text, the label moves up small (12/14) and the text sits under it (16/19), as in "Enter Name State".
 */
export function KitLineField({ label, error, hint, ref, onFocus, onBlur, value, ...props }: KitLineFieldProps) {
  const { colors } = useAppTheme();
  const { s, fs } = useEditorialLayout();
  const [focused, setFocused] = useState(false);
  const { body, placeholder, fieldLine, muted } = colors.editorial;
  const danger = colors.status.danger.text;
  const filled = !!value;
  const note = error ?? (hint && (focused || filled) ? hint : undefined);
  return (
    <View style={styles.field}>
      {filled ? (
        <Text accessible={false} numberOfLines={1} maxFontSizeMultiplier={1.2} style={[headingFace, styles.label, { top: s(2.6), color: placeholder, fontSize: fs(12), lineHeight: fs(12) * (14 / 12) }]}>{label}</Text>
      ) : null}
      <TextInput
        maxFontSizeMultiplier={1.3}
        autoCorrect={false}
        {...props}
        ref={ref}
        value={value}
        placeholder={label}
        placeholderTextColor={placeholder}
        accessibilityLabel={error ? `${label}. ${error}` : label}
        onFocus={(event) => { setFocused(true); onFocus?.(event); }}
        onBlur={(event) => { setFocused(false); onBlur?.(event); }}
        style={[
          headingFace,
          styles.input,
          {
            height: Math.max(48, s(50)),
            paddingTop: filled ? s(15) : 0,
            paddingBottom: filled ? 0 : s(1.9),
            color: body,
            // 16 while typing also stops iOS browsers zooming in.
            fontSize: filled ? Math.max(16, fs(16)) : fs(15),
            borderBottomColor: error ? danger : focused ? muted : fieldLine,
          },
        ]}
      />
      {note ? (
        <Text accessibilityLiveRegion={error ? 'polite' : 'none'} maxFontSizeMultiplier={1.5} style={[headingFace, { marginTop: s(3.7), color: error ? danger : placeholder, fontSize: fs(12), lineHeight: fs(12) * (20 / 12) }]}>{note}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { alignSelf: 'stretch', minWidth: 0 },
  label: { position: 'absolute', left: 0, right: 0 },
  input: { borderBottomWidth: 1, paddingHorizontal: 0, textAlignVertical: 'center' },
});
