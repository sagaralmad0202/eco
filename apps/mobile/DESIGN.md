# eco design — Ant Design on mobile

How eco-mobile screens are designed and built with **Ant Design React Native**
(`@ant-design/react-native` 5.4), themed entirely by eco tokens.

- **This file:** which antd component to use for what, how to configure it, and how screens are laid out.
- **Token reference:** [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) — colour roles, type scale, spacing, elevation, motion.
- **Reference screen:** [`src/app/login.tsx`](src/app/login.tsx) — the first screen built fully to this spec.
- **Live gallery:** Profile → Design system (dev builds).

If this file and `src/theme` disagree, the code wins — update this file.

---

## 1. How it fits together

```text
palette.ts ──► colors.ts ──► theme.ts ──┬──► eco components      (src/components/ui)
raw ramps      roles,        everything ├──► antd.ts ──► <Provider> ──► antd components
               light/dark    one scheme └──► navigation.ts ──► React Navigation
```

- **eco tokens are the only source of truth.** `createAntdTheme()` in `src/theme/antd.ts` derives every
  antd token from eco roles for the active colour scheme, and `AppThemeProvider` hands it to antd's
  `Provider` once, at the root. Never add another antd `Provider` or hand-pick an antd value.
- **Fonts.** antd has no font token, so Metro resolves antd's own `react-native` import to
  `src/theme/antd-react-native.js`, which swaps in the Poppins-aware `Text` and `TextInput`. In antd
  style overrides set weight with `font('semibold')` or a `typography.*` spread, never a family name.
- **Reading antd values in a screen:** `const ui = useStorefrontTheme();` then `ui.fill_base`, `ui.radius_md`, …
- **Restyling one antd component:** pass `styles={{ … }}` using antd's style keys (for `Button`:
  `largeRaw`, `wrapperStyle`, `primaryRawText`; for `Form.Item`: `formItemLabelText`, `error`) with
  values from eco tokens.
- **Alpha-safe tokens.** antd builds pressed and disabled colours by appending hex alpha
  (`#111111` + `4D`). Tokens in `ALPHA_SUFFIXED_TOKENS` must stay 6-digit hex; `antd.ts` logs an
  error in development if one isn't.

## 2. Principles

Ant Design's four values, applied to a shopping app:

| Value | In eco |
|---|---|
| **Natural** | Use the platform: correct keyboard types and autofill, native action sheets, system back. Nothing new to learn. |
| **Certain** | One way to do each thing: controls in a form share height and radius, the same kind of message always uses the same feedback component, every value comes from a token. |
| **Meaningful** | Every element earns its place: one primary action per screen, errors that say how to fix them, haptics only for moments that matter. |
| **Growing** | New screens start from the templates in §7. A missing value becomes a token before it becomes a magic number. |

## 3. Theme mapping

The antd tokens screens meet most often, and where they come from. The full list is in `src/theme/antd.ts`.

**Colour**

| antd token | eco role | Light | Dark |
|---|---|---|---|
| `brand_primary`, `primary_button_fill` | `action.primary` | `#111111` | `#F5F2EE` |
| `brand_primary_tap`, `primary_button_fill_tap` | `action.primaryPressed` | `#2C2B29` | `#D6D4D0` |
| `color_text_base` | `text.primary` | `#111111` | `#F5F2EE` |
| `color_text_caption`, `color_text_paragraph` | `text.secondary` | `#585653` | `#C1BDB8` |
| `color_text_placeholder` | `text.tertiary` | `#696764` | `#9B9893` |
| `fill_body` | `background.canvas` | `#F8F7F4` | `#0D0C0A` |
| `fill_base` | `surface.default` | `#FFFFFF` | `#1B1917` |
| `fill_tap`, `fill_grey` | `surface.muted` | `#F1EFEA` | `#22201E` |
| `border_color_base` | `border.default` | `#E6E4DF` | `#2F2D2B` |
| `border_color_thin` | `border.subtle` | `#EFEDE8` | `#242320` |
| `brand_success` · `brand_warning` · `brand_error` | `status.*.solid` | `#027B4C` · `#E29A2D` · `#C01323` | same |

**Shape and size**

| antd token | eco source | Value |
|---|---|---|
| `radius_md` (antd buttons, cards, modals) | `shape.tile` | 16 |
| `radius_lg` (toast) | `shape.card` | 20 |
| `button_height` · `button_height_sm` | — | 48 · 44 |
| `list_item_height` | — | 52 |
| `h_spacing_lg` · `v_spacing_lg` · `v_spacing_xl` | `spacing.lg` · `spacing.lg` · `spacing['2xl']` | 16 · 16 · 24 |

## 4. Foundations quick reference

Full tables are in [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md). These are the values antd screens use most.

**Type** (Poppins)

| Use | Style |
|---|---|
| Screen title | `Text variant="display"` — 28/36 SemiBold |
| Subtitle, body copy | `variant="body"` — 14/20, `tone="secondary"` |
| Field label | `typography.label` — 14/20 Medium, `text.primary` |
| Input text | 16 Regular (`font('regular')`), `text.primary`; placeholder `text.tertiary` |
| Helper and error text | `typography.caption` — 12/17; errors in `status.danger.text` |
| Button label | 15 SemiBold, letter-spacing 0.1 |
| Inline link | `variant="label"` SemiBold, `text.link` |

**Shape**

| Element | Radius | Token |
|---|---|---|
| Form fields and form buttons | 14 | `shape.input` |
| Content cards | 20 | `shape.card` |
| Compact tiles, antd defaults | 16 | `shape.tile` / `ui.radius_md` |
| Sheets, hero illustrations | 28 | `shape.sheet` |
| Dialogs | 24 | `shape.dialog` |
| eco `Button`, chips, badges | capsule | `shape.button` · `shape.chip` · `shape.badge` |

**Control heights:** `controlHeight.sm` 34 · `md` 44 · `lg` 52. Form controls use 52, exported from
`antd-field.tsx` as `FIELD_HEIGHT`.

**Elevation:** cards get a 1 pt `border.default` and at most `elevation.xs`; floating surfaces (sheets,
menus) `elevation.lg`; sticky bottom bars `elevation.bar`.

**Icons**

- Inside antd components, use antd's outline set: `Icon` from `@ant-design/react-native` (the
  `antoutline` font is loaded in `src/theme/fonts.ts`). eco components (`Button`, `IconButton`) take
  Ionicons names. One icon family per component.
- Sizes: 16 inline · 18 field prefix and suffix · 20 actions · 22 toolbars.
- Colours: `icon.tertiary` for decorative and prefix icons, `icon.secondary` for secondary actions,
  `icon.primary` for primary actions, `status.success.text` for a success check.

## 5. Layout and spacing

All spacing comes from the 4-pt scale (`spacing`). There are two kinds of page:

| | Browse screens (home, shop, product, bag) | Task screens (auth, forms, checkout steps) |
|---|---|---|
| Side padding | 16 (`layout.gutter`) | 24 (`spacing['2xl']`) |
| Content width | max 720, centred (`layout.maxContentWidth`) | max 420, centred |
| Between sections | 28 (`layout.sectionGap`) | the rhythm below |

**Vertical rhythm on task screens** (as in `login.tsx`):

| Between | Space | Token |
|---|---|---|
| Top bar → first content | 16 | `spacing.lg` |
| Illustration → title | 28 | `spacing['2xl'] + spacing.xs` |
| Title → subtitle | 8 | `spacing.sm` |
| Title block → form | 28 | `spacing['2xl'] + spacing.xs` |
| Label → field | 8 | `spacing.sm` |
| Field → its error or helper text | 4 | `spacing.xs` |
| Field → next field | 20 | `spacing.xl` |
| Last field → inline link | 12 | `spacing.md` |
| Form block → primary button | 28 | `spacing['2xl'] + spacing.xs` |
| Primary button → "or continue with" divider | 28 | `spacing['2xl'] + spacing.xs` |
| Divider → secondary button | 20 | `spacing.xl` |
| Secondary button → footer link | 28 | `spacing['2xl'] + spacing.xs` |
| Last element → bottom safe area | 24 | `spacing['2xl']` |

**Fitting every phone.** A task screen should fit on one screen without scrolling wherever it can.
`login.tsx` measures the space under the top bar (after the status bar, notch or Dynamic Island,
home indicator or Android navigation bar) and the height of its content (which grows with the
user's text size), then picks, in order:

1. the rhythm above, with the illustration sized to the room left (100–184 high);
2. a compact rhythm with the illustration: 20 between groups, 16 between fields, 8 to the inline
   link, 16 divider → secondary button, 8 to the privacy note, 8 / 16 above and below the content;
3. no illustration, in the rhythm above if it fits, otherwise the compact one, otherwise a tight
   one: 12 between groups and fields, 4 to the inline link, 12 divider → secondary button, 8 to the
   privacy note, 4 / 8 above and below the content (the smallest Android phones).

If even that doesn't fit (very small phones, the largest text sizes) the screen scrolls. Don't gate
layout on a fixed window height: on edge-to-edge Android the window height includes the system bars.
Use the usable height (window minus the safe-area insets) instead.

`signup.tsx` fits on one screen the same way. It tries its roomy and compact layouts with the
illustration, then without it, then pulls in the spacing, then a smaller title, then drops the
subtitle, and on the smallest phones uses 44 pt fields and buttons (still the minimum touch target).
Leftover space is split above and below. Only the smallest Android phones and the largest text sizes
still scroll. Being 18 or older is confirmed by signing up (see the note under the Google button),
not by a separate checkbox.

**Rules**

- Space inside a group is smaller than space between groups (8 < 20 < 28), so related things read as
  one unit. Never use one gap for everything.
- Touch targets are at least 44 pt (`layout.minTouchTarget`). Give small text links `hitSlop` 10–12.
- Keyboard: wrap the screen in `KeyboardAvoidingView` with `behavior="padding"` on **both** platforms
  (the app draws edge-to-edge on Android, so the window no longer resizes for the keyboard there),
  and a `ScrollView` with `keyboardShouldPersistTaps="handled"` and `keyboardDismissMode`
  `"interactive"` on iOS, `"on-drag"` on Android. While the keyboard is up, hide decorative content
  and secondary actions so the field and the primary button stay visible.
- Dialogs with a text field (`AuthModalShell`) move to the top of the screen on Android while the
  field has focus; Android dialogs are edge-to-edge too, so a centred dialog would sit under the keyboard.
- Full-screen task screens use `SafeAreaView` from `react-native-safe-area-context` with the top and
  bottom edges.

## 6. Components

**Approved antd components**

| Need | Use | See |
|---|---|---|
| Multi-field form | `Form`, `Form.Item` + `AntdField` | §6.1 |
| Text entry | `AntdField` (wraps antd `Input`) | §6.2 |
| Form actions | antd `Button` | §6.3 |
| Commerce actions (Add to bag, Checkout) | eco `Button` (capsule) | [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) |
| Short status message | `Toast` | §6.4 |
| Choose one of a few options | `ActionSheet` | §6.4 |
| Confirm a decision | `Modal.alert` | §6.4 |
| Content group | `Card` | §6.5 |
| Account and settings rows | `List`, `List.Item` | §6.5 |
| Count or dot on an icon | `Badge` | §6.5 |
| Persistent page notice | `NoticeBar` (uses `status.warning.surface`) | — |
| Page or section loading | `ActivityIndicator` (prefer skeletons for content) | §7.3 |
| Icons inside antd components | `Icon` (outline set) | §4 |

Order and stock states use eco `StatusBadge`, not antd `Tag`. Any antd component not listed here
(Tabs, Steps, Picker, Drawer, …) needs checking in both colour schemes before first use; add it to this
table when it's adopted.

### 6.1 Forms — `Form` and `Form.Item`

antd React Native renders `Form` as a grouped list (iOS Settings style). eco forms are a vertical
column of labelled, outlined fields, so the list chrome is removed with style overrides.

```tsx
const [form] = Form.useForm<Values>();

<Form<Values>
  form={form}
  layout="vertical"
  requiredMark={false}       // required is the default; label optional fields "(optional)"
  validateTrigger={false}    // validate on submit, not while typing
  disabled={busy}
  onValuesChange={(changed) =>
    // editing a field clears the error it was showing
    form.setFields(Object.keys(changed).map((name) => ({ name: name as keyof Values, errors: [] })))
  }
  styles={antd.form}>
  <Form.Item
    name="email"
    label="Email"
    styles={antd.field}
    style={{ marginBottom: spacing.xl }}
    rules={[
      { required: true, whitespace: true, message: 'Enter your email address.' },
      { pattern: EMAIL_PATTERN, message: 'That email address doesn’t look right.' },
    ]}>
    <AntdField placeholder="you@example.com" prefix={<Icon name="mail" size={18} color={colors.icon.tertiary} />} />
  </Form.Item>
</Form>
```

The overrides (currently in `login.tsx`):

```ts
form: {
  List: { backgroundColor: 'transparent' },
  Body: { borderTopWidth: 0, backgroundColor: 'transparent' },
  BodyBottomLine: { height: 0 },
},
field: {
  Item: { paddingLeft: 0, backgroundColor: 'transparent' },
  Line: { paddingRight: 0, paddingVertical: 0, minHeight: 0, borderBottomWidth: 0 },
  formItemLabel: { minWidth: 0, paddingTop: 0, marginBottom: spacing.sm },
  formItemLabelText: { ...typography.label, color: colors.text.primary },
  error: { ...typography.caption, color: colors.status.danger.text, marginTop: spacing.xs },
},
```

**Rules**

- Validate on submit with `form.validateFields()`. On failure call `haptics.error()` and focus the first
  invalid field: `form.getFieldInstance(name)?.focus()`.
- Show server errors on the most relevant field: `form.setFields([{ name: 'password', errors: [message] }])`.
  Use `Toast.fail` only when no field fits.
- Validation messages are one sentence that says how to fix the problem (§10).
- While submitting: the primary button shows `loading`, `Form disabled` locks the fields, and every
  other action is disabled.

### 6.2 Fields — `AntdField`

`AntdField` (`src/components/auth/antd-field.tsx`) is antd's `Input` with eco's outline. Use it as the
direct child of `Form.Item`. It reads the item's validation state with `Form.Item.useStatus()`.

| State | Border | Background |
|---|---|---|
| Rest | 1 pt `border.control` | `surface.default` |
| Focused | 1.5 pt `border.focus` | `surface.default` |
| Error | 1.5 pt `status.danger.solid` | `surface.default` |
| Disabled | 1 pt `border.default` | `surface.disabled` |

Height 52, radius 14 (`shape.input`), horizontal padding 16, 12 between the text and a prefix or
suffix icon, text 16 Regular.

**Keyboard and autofill — required on every field**

| Field | Props |
|---|---|
| Email | `keyboardType="email-address"` `autoCapitalize="none"` `autoCorrect={false}` `autoComplete="email"` `textContentType="emailAddress"` |
| Current password | `type="password"` `autoComplete="current-password"` `textContentType="password"`, plus a show/hide suffix |
| New password | `type="password"` `autoComplete="new-password"` `textContentType="newPassword"` |
| Name | `autoCapitalize="words"` `autoComplete="name"` `textContentType="name"` |
| Phone | `keyboardType="phone-pad"` `autoComplete="tel"` `textContentType="telephoneNumber"` |
| One-time code | `keyboardType="number-pad"` `autoComplete="sms-otp"` `textContentType="oneTimeCode"` |
| PIN code | `keyboardType="number-pad"` `autoComplete="postal-code"` `textContentType="postalCode"` |

- Chain fields with `returnKeyType="next"`, `submitBehavior="submit"` and
  `onSubmitEditing={() => focusField('next')}`. The last field uses `returnKeyType="go"` and submits.
- Suffixes show state or a field action: a `check-circle` in `status.success.text` once a value is
  valid, or a show/hide password toggle (`Pressable`, `hitSlop` 14, `haptics.selection()`, and an
  `accessibilityLabel` of "Show password" / "Hide password").

### 6.3 Buttons

| | antd `Button` — in forms | eco `Button` — commerce |
|---|---|---|
| Shape | radius 14, height 52 | capsule; `sm` 34 · `md` 44 · `lg` 52 |
| Primary | `type="primary"` | `variant="primary"` |
| Secondary | default type | `variant="secondary"` or `"outline"` |
| Destructive | `type="warning"` (filled `status.danger.solid`) | `variant="danger"` |

antd `Button` overrides (from `login.tsx`):

```ts
const buttonText = { ...font('semibold'), fontSize: 15, letterSpacing: 0.1 };
const buttonShape = { borderRadius: shape.input, overflow: 'hidden' as const };

primaryButton: {
  largeRaw: { height: FIELD_HEIGHT },
  wrapperStyle: buttonShape,
  primaryRawText: buttonText,
  primaryHighlightText: buttonText,
  primaryDisabledRawText: buttonText,
},
secondaryButton: {
  largeRaw: { height: FIELD_HEIGHT },
  wrapperStyle: buttonShape,
  defaultRaw: { backgroundColor: colors.surface.default, borderColor: colors.border.default },
},
```

**Rules**

- One primary button per screen, full width on task screens.
- The label starts with a verb: "Sign in". While working: `loading` plus "Signing in…". On success the
  label confirms ("Signed in") for about 550 ms before navigating.
- Call `haptics.light()` on press of a primary action.
- Third-party sign-in: a default antd `Button` with the provider's full-colour mark at 20 pt and 12 pt
  before the label, under an "or continue with" divider. Never recolour a brand mark.
- Don't put a capsule button and a 14 pt button in the same form, place two primaries side by side, or
  use antd's `ghost` type.

### 6.4 Feedback — `Toast`, `ActionSheet`, `Modal`

Use the quietest component that does the job:

| Situation | Use |
|---|---|
| A field is wrong | Inline error under the field (§6.1) |
| A request failed and no field fits | `Toast.fail` |
| Something finished: saved, added, ordered | `Toast.success` |
| Neutral information or a next step ("Sign in to view your bag.") | `Toast.info` |
| A decision with consequences | `Modal.alert` |
| Pick one of a few options | `ActionSheet` |
| Blocking wait longer than 1 s with nothing to show | `Toast.loading` (remove it when done) or `ActivityIndicator` |

**Toast.** The second argument is the duration in seconds: info 1.2–2, success 2–2.5, fail 2.5–3. One
sentence, ends with a period. Never use a toast for form validation, and never stack toasts.

```ts
Toast.success('Order placed.', 2.5);
Toast.fail('Couldn’t load saved addresses. Pull down to try again.', 3);
```

**ActionSheet** (as in `shop.tsx`). The title names the decision, "Cancel" is last, and destructive
options are marked with `destructiveButtonIndex`.

```ts
ActionSheet.showActionSheetWithOptions(
  {
    title: 'Sort products',
    options: [...SORT_OPTIONS, 'Cancel'],
    cancelButtonIndex: SORT_OPTIONS.length,
    tintColor: colors.text.primary,
    userInterfaceStyle: isDark ? 'dark' : 'light',
  },
  (index) => { /* … */ },
);
```

**Modal.alert** for short confirmations, especially destructive ones. Anything longer gets its own
route or sheet.

```ts
Modal.alert('Remove from bag?', 'You can add it again later.', [
  { text: 'Cancel', style: 'cancel' },
  { text: 'Remove', onPress: remove, style: { color: colors.status.danger.text } },
]);
```

### 6.5 Cards, lists and badges

- **Card:** `surface.default` background, 1 pt `border.default`, padding 16. Radius `shape.card` (20)
  for content cards and `ui.radius_md` (16) for compact grid tiles. No shadow, or `elevation.xs` at
  most. Never nest cards. If the whole card is pressable, wrap it in
  `PressableScale scaleTo={pressScale.card}`.
- **List:** account and settings rows, 52 high (`list_item_height`), label `bodyLarge` 16 and value
  `body` 14 in `text.secondary`. Rows that open another screen use `arrow="horizontal"`. Put destructive
  rows (Sign out) last, in `status.danger.text`.
- **List groups:** every group gets a `titleSmall` heading directly above its first row, and groups sit
  28 apart (`layout.sectionGap`). Hairlines go between rows, never under the last one. A group with no
  heading (Sign out) gets a hairline above it instead. Never leave a gap between groups unlabelled.
- **Secondary text in rows and cards** (variant, date, status line) is `bodySmall` 13, not `caption` 12;
  keep `caption` for helper text and timestamps that aren't meant to be read closely.
- **Product cards (grid and rails)** on Home, Shop and the product page's "You may also like": the
  price and its MRP stay on one line (`numberOfLines={1}`, `adjustsFontSizeToFit`, never wrapped).
  `quickAddCompact(cardWidth, padding)` (in `QuickAddButton.tsx`) decides when the footer is narrower
  than 141 pt (2-column cards on iPhone SE / mini and 360 dp Android phones): then `QuickAddButton
  compact` shows a 32 pt round "+" (44 pt touch area) instead of the "+ Add" pill. Conditional
  content uses `!!value &&`, so a value that can be `0` or `''` (an unrated product's rating) never
  lands outside `<Text>`: a `0` there crashes on iOS and Android, and `''` is reported as an error
  in the web preview.
- **Shop:** the results count gives way (one line, shortened) before Filters and Sort; a new
  department, filter, sort or search dims the products already showing until the new ones arrive;
  a failed next page says so under the list with "Try again"; tapping the Shop tab again scrolls to
  the top.
- **Product page:** the heart shows whether the product is already saved (read again whenever the
  page comes back into view). The review form scrolls inside its sheet; iOS lifts it with the
  keyboard, and on Android (where a modal gets no keyboard events) it moves to the top half of the
  screen while a field is focused.
- **Home search:** Shop's search field (52 pt, `shape.input`, search icon, clear button, focus border)
  at the top of the home page, above the hero. The keyboard's Search key opens Shop with the matches
  from every department (`/shop?search=…&category=all&searchAt=…`); `searchAt` makes Shop apply it
  even when the same words were searched before, and the home field clears.
- **Hearts on product cards** (Home, Shop, the product page's "You may also like") and on the
  product page itself save to the real wishlist (`wishlistApi.toggle`) and show what's already saved
  (read again whenever the screen comes back into view; the product page reads the wishlist once
  for its own heart and the rail's). The heart flips at once and
  goes back if the server says no ("Could not update wishlist"); guests are asked to log in, in the
  product page's words.
- **Sections that load products** (home's new arrivals and favourites) show their own error with
  "Try again" (one tap reloads every failed section), an empty department says so with "Show all
  products", and a department that's still loading dims the products already showing.
- **Horizontal rails** (new arrivals, category chips) run to the screen edge: the scroll view takes
  `marginHorizontal: -20` and its content `paddingHorizontal: 20`, so the first item lines up with the
  page margin and the next one peeks in from the edge. Home sections sit 32 apart.
- **Badge:** a count on an icon button (bag), or `dot` for something unseen.

## 7. Screen templates

### 7.1 Auth — sign in, sign up, reset password

```text
┌────────────────────────────────┐
│ (←)              eco           │  top bar 56: IconButton (tonal) · wordmark
│                                │  16
│ ┌────────────────────────────┐ │  illustration: shape.sheet, sized to the room left
│ │        illustration        │ │  (100–184), dropped if less, hidden while typing
│ └────────────────────────────┘ │  28
│ Welcome back                   │  display
│ Sign in to your eco account…   │  body · secondary (8 above)
│                                │  28
│ Email                          │  label (8 below)
│ ┌────────────────────────────┐ │  AntdField 52
│ └────────────────────────────┘ │  20
│ Password                       │
│ ┌────────────────────────────┐ │
│ └────────────────────────────┘ │  12
│               Forgot password? │  label · link
│                                │  28
│ ██████████ Sign in ███████████ │  antd Button, primary, 52
│                                │  28
│ ───────── or continue with ─── │  caption · tertiary
│                                │  20
│ [  G  Google                 ] │  antd Button, default, 52
│                                │  28
│   New to eco? Create an account│
└────────────────────────────────┘
  24 side padding · max width 420
```

- **Entrance:** each block rises in with `FadeInDown` over 420 ms, staggered by `stagger.step × 1.5`,
  with `ReduceMotion.System`. The illustration drifts 6 pt over 2.6 s.
- **States:** idle → submitting (button `loading`, form disabled) → success (`haptics.success()`,
  "Signed in", navigate) or failure (`haptics.error()`, field error).
- **Fingerprint / Face ID login (IRCTC style):** turned on with the "Enable Finger ID" tick box on
  the "Forgot password?" row (shown while it isn't set up on the phone; "Enable Face ID" on iPhone),
  or from Profile → Settings. With it on, eco opens behind the "Welcome back" fingerprint screen
  (`src/components/auth/BiometricLock.tsx`) every time it's opened, and again after 5 minutes in
  the background (a quick trip to a UPI app doesn't count). The system prompt opens by itself; the
  black "Login with Touch ID" button (Face ID / fingerprint, per phone) asks again, under a 104 pt
  fingerprint picture; "Use password instead" and "Continue as guest" sign out.
- **After Sign out** with it on, the session is kept behind the fingerprint or face
  (`src/services/biometric-auth.ts`): the login screen's main button reads "Login with Finger ID"
  (Face ID / Touch ID on iPhone, with its icon) in place of "Sign in", and turns back into "Sign in"
  as soon as a password, or another account's email, is typed. The prompt also opens as the screen
  appears, except straight after signing out. "Use password" and failures fall back to the password
  field.

### 7.2 Other forms — address, profile

- Same field, label and spacing rules as §6.1, §6.2 and §5.
- Group long forms under `titleSmall` headings, 28 between groups.
- Put fields side by side only for short pairs (City and PIN code), 12 apart.
- The primary button goes at the end, or in a sticky bottom bar on long forms: `surface.default`,
  `elevation.bar`, 16 padding plus the bottom safe area.

### 7.3 Loading, empty and error states

- **Loading:** a skeleton shaped like the content, never a bare spinner on an empty page. Wrap the
  placeholder in `Skeleton` (`components/ui/skeleton.tsx`) with a `label` such as "Loading your
  orders", and build it from `Bone` shapes sized to the text and images they stand in for, inside the
  real cards and paddings so nothing jumps when content arrives. Use `ProductCardSkeleton` for product
  grids and carousels. Cards stay solid; only the bones pulse, and Reduce Motion holds them still.
  Show the skeleton on the first load only: when returning to a screen, keep the old content while it
  refreshes. Keep headers and back buttons live while the body loads. `ActivityIndicator` is for
  inline work only (a button's `loading`, a quantity updating). Pull to refresh uses `RefreshControl`
  tinted `text.primary`.
- **Empty:** optional illustration, a `title` heading, one `body` line in `text.secondary`, and one
  primary action ("Start shopping").
- **Error:** what happened and what to do next, with a retry action. Use `Toast.fail` only for a
  passing error on a screen that otherwise works.

## 8. Accessibility

- Contrast comes from the roles: every text role is WCAG AA on the surfaces it's meant for. Never put
  text on imagery without a scrim.
- Every icon-only control has an `accessibilityLabel`. Screen titles use `accessibilityRole="header"`;
  inline error banners use `accessibilityRole="alert"`.
- Touch targets are at least 44 pt.
- Text follows the system text size. `Text` caps scaling per variant (`maxFontScale`), so don't set
  `maxFontSizeMultiplier={1}` except on the wordmark.
- Entrance and looping animations pass `ReduceMotion.System`.
- Check every screen in light and dark before merging.

## 9. Haptics

| Moment | Call |
|---|---|
| Toggle, selection, show/hide password | `haptics.selection()` |
| Primary button press | `haptics.light()` |
| Task done: signed in, added to bag, order placed | `haptics.success()` |
| Validation or request failed | `haptics.error()` |
| About to do something destructive | `haptics.warning()` |

Not on every tap, not while scrolling, and never twice for the same event.

### 9.1 Motion and micro-interactions

Motion confirms what the shopper did and shows where things went. It runs on the UI thread through
Reanimated, so iOS and Android feel the same, and every animation passes `ReduceMotion.System`.

| Moment | Use | Where it lives |
|---|---|---|
| Any tap on a custom surface | `Touchable`, a drop-in for `TouchableOpacity` with a size-aware spring press (about 8 pt of give, whatever the size) | `components/ui/touchable.tsx` |
| Buttons, chips, icon buttons, cards | `Button`, `Chip`, `IconButton`, `PressableScale` with a `pressScale` token | `components/ui` |
| Switching tabs, opening product, bag or order screens | Shared-axis cross-fade with a 20 pt shift (a plain dissolve under Reduce Motion) | `components/app-tabs.tsx` |
| Content arriving | `Reveal`: fades up 8 pt; stagger lists with `staggerDelay(index)` (capped at 160 ms) | `components/ui/motion.tsx` |
| An item removed from a list | `Reveal exitLeft layout`: slides out while the rest glide up | bag, wishlist |
| A number that changes in place (quantity, price, total, count) | `RollingText`: rolls up when it grows and down when it shrinks | bag, product, checkout, wishlist |
| A button whose label changes ("Added to bag", "Signing in…") | Built into `Button`: the new label settles in | `components/ui/button.tsx` |
| Remote images | `FadeImage`: fades in when loaded, never pops in | shop, home, product, bag, profile |
| Saving to the wishlist | `HeartButton`: spring pop and a burst ring | `components/ui/heart-button.tsx` |
| Hero illustrations | `Float`: a 5 pt drift over about 5 s | home hero |
| Live status (order on its way) | The progress rail fills in and the current step pulses | order details |

**Rules**

- Never use React Native's `TouchableOpacity` directly; use `Touchable`. Pass `scaleTo={1}` for
  full-bleed imagery and backdrops, which should only fade.
- Entrances are 240 ms (`duration.normal`); number rolls and label swaps are 160 ms (`duration.fast`).
  Nothing a shopper waits on takes longer than 360 ms (`duration.slow`).
- Loop only decoration (hero drift) and live status (order pulse), never content or controls.
- Animate `transform` and `opacity`, not layout sizes, so motion stays smooth on low-end Android.

## 10. Writing

- Sentence case everywhere: "Create an account", "Forgot password?".
- Buttons start with a verb and stay short: "Sign in", "Add to bag", "Place order". Progress uses the
  ellipsis character: "Signing in…".
- Errors say what's wrong and how to fix it, with no blame and no codes: "That email address doesn’t
  look right."
- Toasts are one sentence ending in a period. No exclamation marks.
- Prices: `₹85.00` with no space. Right-align price columns, because Poppins figures are proportional.
- Say "bag", not "cart".

## 11. Review checklist

- [ ] No second antd `Provider`, no hex colours, no `fontSize` outside `typography` (except the documented exceptions in DESIGN_SYSTEM.md).
- [ ] Forms use `Form layout="vertical"` and `AntdField`, validate on submit, and show server errors on fields.
- [ ] Controls in a form share height 52 and radius 14; there is one primary action.
- [ ] Spacing comes from the 4-pt scale and follows §5.
- [ ] Loading, disabled, error and success states are designed.
- [ ] Checked in light and dark, with Reduce Motion on and with a screen reader; touch targets are 44 pt.
- [ ] Taps use `Touchable` or an eco control, new content uses `Reveal`, and changing numbers use `RollingText` (§9.1).
- [ ] Copy follows §10.

## 12. Known gaps

1. **Two button shapes.** eco `Button` is a capsule; antd form buttons are 14 pt so they match the
   fields. Until one shape is chosen, don't mix them within a screen section. If antd forms become the
   default, consider mapping antd `radius_md` to `shape.input` — that also changes antd cards and
   modals, so check those first.
2. **Sign-up and forgot password aren't on antd yet.** Sign-up uses custom `TextInput` fields and the
   forgot-password modal uses the older `AuthUI` components. Move both to the §7.1 template.
3. **Form overrides live in `login.tsx`.** Extract `antd.form`, `antd.field` and the button styles into
   a shared hook (for example `useAntdFormStyles()`) before building the second antd form.
4. **`AntdField` lives in `src/components/auth/`.** Move it to `src/components/ui/` when a non-auth
   form uses it.
5. **Search uses antd's legacy `InputItem`** on home and shop. Move it to `AntdField` or a themed
   `SearchBar`.
6. **Two icon families.** antd outline icons inside antd components and Ionicons in eco components is
   fine for now; never mix them within one component.
