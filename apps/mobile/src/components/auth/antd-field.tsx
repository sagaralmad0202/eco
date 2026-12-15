import { Form, Input } from '@ant-design/react-native';
import type { InputProps } from '@ant-design/react-native/lib/input/PropsType';
import { forwardRef, useMemo, useState, type ComponentRef } from 'react';
import { StyleSheet } from 'react-native';

import { font, shape, spacing, useAppTheme } from '@/theme';

type InputRef = ComponentRef<typeof Input>;

/** Height shared by auth fields and auth buttons, so the form reads as one column. */
export const FIELD_HEIGHT = 52;

/**
 * Input text follows the phone's text size up to this factor (Android "Larger", iOS xxLarge), so
 * the value and placeholder always fit the 52 pt field instead of clipping on big text settings.
 */
const MAX_INPUT_FONT_SCALE = 1.3;

/**
 * Outlined Ant Design `Input` for use as the direct child of a `Form.Item`.
 * The border reflects the field state: rest → focus → error (from the Form.Item's validation).
 */
export const AntdField = forwardRef<InputRef, InputProps>(function AntdField(
  { onFocus, onBlur, style, inputStyle, disabled, maxFontSizeMultiplier = MAX_INPUT_FONT_SCALE, ...props },
  ref,
) {
  const { colors } = useAppTheme();
  const { status } = Form.Item.useStatus();
  const [focused, setFocused] = useState(false);
  const hasError = status === 'error';

  const borderColor = hasError ? colors.status.danger.solid : focused ? colors.border.focus : colors.border.control;

  const parts = useMemo(
    () => ({
      prefix: { marginRight: spacing.md },
      suffix: { marginLeft: spacing.md },
    }),
    [],
  );

  return (
    <Input
      ref={ref}
      {...props}
      maxFontSizeMultiplier={maxFontSizeMultiplier}
      disabled={disabled}
      styles={parts}
      style={[
        styles.container,
        {
          borderColor,
          borderWidth: focused || hasError ? 1.5 : 1,
          backgroundColor: disabled ? colors.surface.disabled : colors.surface.default,
        },
        style,
      ]}
      inputStyle={[styles.input, { color: colors.text.primary }, inputStyle]}
      onFocus={(e) => {
        setFocused(true);
        onFocus?.(e);
      }}
      onBlur={(e) => {
        setFocused(false);
        onBlur?.(e);
      }}
    />
  );
});

const styles = StyleSheet.create({
  container: {
    height: FIELD_HEIGHT,
    borderRadius: shape.input,
    paddingHorizontal: spacing.lg,
  },
  input: {
    ...font('regular'),
    fontSize: 16,
    lineHeight: 20,
    height: '100%',
    paddingVertical: 0,
  },
});
