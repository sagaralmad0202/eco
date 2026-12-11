# eco design system (mobile)

Everything visual in the app comes from tokens in `src/theme`. Components ask for a **role**
("secondary text", "pressed surface"), never a hex value or a raw font size, so light/dark mode,
accessibility and future rebrands stay one-file changes.

Open **Profile → Design system** (dev builds, or preview builds with
`EXPO_PUBLIC_SHOW_DESIGN_SYSTEM=true`) to see every token and component live, in both schemes.

## Foundations

| | |
|---|---|
| Typeface | **Poppins** (shared with the web storefront): Regular, Medium, SemiBold, Bold. Supports ₹ and Devanagari. |
| Palette | Warm stone neutrals, editorial sand, an "eco" sage accent; brand ink `#111111` on canvas `#F8F7F4`. |
| Contrast | Every text role is WCAG AA (≥ 4.5:1) on every background it's used on, in light and dark. |
| Shape | Capsule controls (buttons, chips), 20pt cards, 28pt sheets. |
| Motion | Spring press feedback, Material 3 easing, every animation honours Reduce Motion. |
| Haptics | iOS feedback generators / Android `performHapticFeedback`, used sparingly. |

## Using it

```tsx
import { Text } from '@/components/ui/text';
import { Button } from '@/components/ui/button';
import { useAppTheme, createThemedStyles, haptics } from '@/theme';

<Text variant="title">New arrivals</Text>
<Text variant="caption" tone="tertiary">Free returns within 30 days</Text>
<Text variant="price" tone="sale">₹85.00</Text>

<Button title="Add to bag" icon="bag-handle-outline" loading={adding} onPress={add} fullWidth />

const { colors, spacing, shape, elevation } = useAppTheme();
<View style={[{ backgroundColor: colors.surface.default, borderRadius: shape.card }, elevation.sm]} />
```

Theme-aware styles, created once per colour scheme:

```tsx
const useStyles = createThemedStyles((t) => ({
  card: { backgroundColor: t.colors.surface.default, borderColor: t.colors.border.default },
}));
const styles = useStyles();
```

Typography inside `StyleSheet.create` (theme-independent):

```tsx
title: { ...typography.titleLarge },
label: { ...typography.label, ...font('semibold') },
```

### Components (`src/components/ui`)

| Component | Use for |
|---|---|
| `Text`, `TextInput` | All text. `variant` + `tone`; brand caret, AA placeholder, scheme-matched keyboard. |
| `Button` | CTAs — `primary · secondary · outline · ghost · accent · danger`, sizes `sm · md · lg`, `loading`, `icon`. |
| `Chip` | Filters, sizes, categories. Selection haptic built in. |
| `IconButton` | Icon-only actions, optional dot/count badge. `accessibilityLabel` is required. |
| `HeartButton` | Wishlist toggle — spring pop + toggle haptic. |
| `StatusBadge` | Order / stock states (`success · warning · danger · info · neutral`). |
| `PressableScale` | Any custom pressable that should feel tactile. |
| `ThemeSwitcher` | Appearance control (System / Light / Dark), saved across launches. |

## Tokens

**Type scale** (Poppins, size/line-height):

| Role | Spec | Role | Spec |
|---|---|---|---|
| `displayLarge` | 34/42 SemiBold | `bodyLarge` | 16/24 Regular |
| `display` | 28/36 SemiBold | `body` | 14/20 Regular |
| `headline` | 24/32 SemiBold | `bodySmall` | 13/19 Regular |
| `titleLarge` | 20/28 SemiBold | `labelLarge` | 15/20 SemiBold |
| `title` | 18/25 SemiBold | `label` | 14/20 Medium |
| `titleSmall` | 16/22 SemiBold | `labelSmall` | 12/16 Medium |
| `priceLarge` | 24/30 SemiBold | `caption` | 12/17 Regular |
| `price` | 16/22 SemiBold | `micro` | 11/15 Medium |
| `priceSmall` | 14/20 SemiBold | `overline` | 11/16 SemiBold, caps |
| | | `badge` | 10/14 SemiBold, caps (imagery tags only) |

**Colour roles**: `background.*`, `surface.*`, `text.*`, `icon.*`, `border.*`, `action.*`, `accent.*`,
`status.{success,warning,danger,info}.{text,surface,border,solid,onSolid}`, `commerce.*`
(sale price, rating, wishlist, badges), `overlay.*`, `skeleton.*`. Raw ramps live in `palette.ts` and
are not used by components directly.

**Spacing** 4-pt: `2xs 2 · xs 4 · sm 8 · md 12 · lg 16 · xl 20 · 2xl 24 · 3xl 32 · 4xl 40 · 5xl 48 · 6xl 64`.
**Elevation**: `xs · sm · md · lg · xl · bar` (layered `boxShadow`, darker in dark mode).
**Motion**: `duration`, `easing.{standard,enter,exit}`, `spring.{press,release,snappy,gentle,bouncy}`, `pressScale`.

## Ant Design

How to build screens with antd — which component to use, forms, layout and screen templates — is in
[DESIGN.md](DESIGN.md).

`src/theme/antd.ts` sets **every** antd token from eco tokens; the root `AppThemeProvider` provides it,
so screens don't need their own antd `ThemeProvider`. antd has no font token, so `metro.config.js`
resolves antd's own `react-native` import to `src/theme/antd-react-native.js`, which swaps in the
Poppins-aware `Text`/`TextInput`. antd appends hex alpha to some tokens (`"#111111" + "4D"`), so those
must stay 6-digit hex — `antd.ts` asserts this in development.

## Rules

- No hex colours or raw `fontSize`/`fontWeight` in components — use roles and `typography`.
  (Exceptions: product swatch data, the wordmark, and badge digits.)
- Don't combine a Poppins family with `fontWeight` yourself; use `Text`/`font()`. Each weight is its
  own face — `fontWeight` alone would make Android fall back to Roboto.
- Poppins figures are proportional (no `tnum`): right-align price columns.
- Haptics confirm meaningful changes only (selection, add to bag, errors) — not every tap.
- Long or looping animation must respect Reduce Motion (`ReduceMotion.System` / `useReducedMotion`).

## Native notes

- `expo-haptics` is new: rebuild the dev client (`npm run ios` / `npm run android`) to feel haptics.
  Older builds run fine — haptics silently no-op.
- After pulling, restart Metro with `npx expo start -c` so the antd font alias is picked up.
