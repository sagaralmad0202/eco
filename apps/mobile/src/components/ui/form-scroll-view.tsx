import { useEffect, useImperativeHandle, useRef, type Ref } from 'react';
import { Keyboard, Platform, ScrollView, TextInput, type ScrollViewProps } from 'react-native';

/** Space kept between the field being typed in and the edge of the form. */
const MARGIN = 16;

/**
 * A ScrollView for forms with a bar fixed underneath. Once the keyboard has taken its room, the
 * field being typed in is scrolled back into view; iOS otherwise leaves it behind the bar.
 */
export function FormScrollView({ ref, onScroll, onFocus, ...props }: ScrollViewProps & { ref?: Ref<ScrollView> }) {
  const scroll = useRef<ScrollView>(null);
  const offset = useRef(0);
  // Other screens stay mounted behind this one: only react to this form's own fields.
  const lastField = useRef<ReturnType<typeof TextInput.State.currentlyFocusedInput>>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useImperativeHandle(ref, () => scroll.current as ScrollView, []);

  const revealSoon = () => {
    clearTimeout(timer.current);
    // After the layout that makes room for the keyboard.
    timer.current = setTimeout(() => {
      const field = TextInput.State.currentlyFocusedInput();
      const form = scroll.current?.getNativeScrollRef();
      if (!field || field !== lastField.current || !form) return;
      form.measureInWindow((_formX, formTop, _formWidth, formHeight) => {
        field.measureInWindow((_x, top, _width, height) => {
          const below = top + height + MARGIN - (formTop + formHeight);
          const above = formTop + MARGIN - top;
          if (below > 0) scroll.current?.scrollTo({ y: offset.current + below, animated: true });
          else if (above > 0) scroll.current?.scrollTo({ y: Math.max(0, offset.current - above), animated: true });
        });
      });
    }, 80);
  };

  useEffect(() => {
    if (Platform.OS === 'web') return;
    const shown = Keyboard.addListener('keyboardDidShow', revealSoon);
    return () => {
      shown.remove();
      clearTimeout(timer.current);
    };
  }, []);

  return (
    <ScrollView
      {...props}
      ref={scroll}
      scrollEventThrottle={props.scrollEventThrottle ?? 16}
      onScroll={(event) => {
        offset.current = event.nativeEvent.contentOffset.y;
        onScroll?.(event);
      }}
      onFocus={(event) => {
        if (Platform.OS !== 'web') {
          lastField.current = TextInput.State.currentlyFocusedInput();
          // Moving between fields with the keyboard already open.
          if (Keyboard.isVisible()) revealSoon();
        }
        onFocus?.(event);
      }}
    />
  );
}
