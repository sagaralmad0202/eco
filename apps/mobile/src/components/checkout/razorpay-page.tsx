import { DomWebView } from '@expo/dom-webview';
import { Ionicons } from '@expo/vector-icons';
import { useImperativeHandle, useState, type Ref } from 'react';
import { NativeModules, StyleSheet, View } from 'react-native';
import type RazorpayCheckout from 'react-native-razorpay';
import { SafeAreaView } from 'react-native-safe-area-context';

import { headingFace, useEditorialLayout } from '@/components/home/editorial/primitives';
import { Text } from '@/components/ui/text';
import { Touchable } from '@/components/ui/touchable';
import { useAppTheme } from '@/theme';

/**
 * Payment on Razorpay's own web page, for Expo Go: it has no Razorpay module, and importing
 * react-native-razorpay there crashes the app. An installed build of eco has the module and never
 * shows this page. `open` takes the same options and gives the same result as that package.
 * https://razorpay.com/docs/payments/payment-gateway/web-integration/hosted/integration-steps
 */

type Options = Parameters<typeof RazorpayCheckout.open>[0];
type Result = Awaited<ReturnType<typeof RazorpayCheckout.open>>;
type Payment = { options: Options; resolve: (result: Result) => void; reject: (error: { code: string; description: string }) => void };

export type RazorpayPageHandle = {
  open: (options: Options) => Promise<Result>;
  /** Stops the payment that is open. False when there is none. */
  close: () => boolean;
};

export const hasRazorpayModule = () => Boolean(NativeModules.RNRazorpayCheckout);

const CHECKOUT_URL = 'https://api.razorpay.com/v1/checkout/embedded';

/**
 * Where Razorpay sends the result; PAGE_SCRIPT takes it on the way. This address is reserved for
 * examples and never answers, so nothing leaves the phone, and the page that sends the result stays
 * open long enough for Android, which runs the script a little late.
 */
const RESULT_URL = 'https://192.0.2.1/razorpay';

/** Runs in every page of the payment, Razorpay's and the bank's. */
const PAGE_SCRIPT = `(function () {
  function tell(result) { window.ReactNativeWebView.postMessage('${RESULT_URL}' + JSON.stringify(result)); }
  function isResult(form) {
    if (form.getAttribute('action') !== '${RESULT_URL}') return false;
    tell(Object.fromEntries(new FormData(form)));
    return true;
  }
  var submit = HTMLFormElement.prototype.submit;
  HTMLFormElement.prototype.submit = function () { if (!isResult(this)) submit.call(this); };
  addEventListener('submit', function (event) { if (isResult(event.target)) event.preventDefault(); }, true);
  // On Android the page may have sent its form already.
  Array.from(document.forms).some(isResult);
  // Razorpay refuses a payment it can't start with an alert on an empty page, and this web view shows no alerts.
  if (location.href === '${CHECKOUT_URL}') window.alert = function (text) { tell({ 'error[description]': text }); };
})();`;

/** Razorpay's page is opened by a form, so the first page is one that sends itself. */
function firstPage({ key, prefill, theme, ...order }: Options) {
  const fields = {
    key_id: key,
    amount: order.amount,
    currency: order.currency,
    name: order.name,
    description: order.description,
    order_id: order.order_id,
    'prefill[name]': prefill?.name,
    'prefill[email]': prefill?.email,
    'prefill[contact]': prefill?.contact,
    'prefill[method]': prefill?.method,
    'theme[color]': theme?.color,
    callback_url: RESULT_URL,
  };
  const inputs = Object.entries(fields)
    .filter(([, value]) => value)
    .map(([name, value]) => `<input type="hidden" name="${name}" value="${String(value).replace(/&/g, '&amp;').replace(/"/g, '&quot;')}">`);
  const html = `<meta name="viewport" content="width=device-width">
    <p style="margin-top:40vh;text-align:center;font:16px sans-serif;color:#666">Opening Razorpay…</p>
    <form method="post" action="${CHECKOUT_URL}">${inputs.join('')}</form>
    <script>document.forms[0].submit()</script>`;
  return `data:text/html;charset=utf-8,${encodeURIComponent(html)}`;
}

export function RazorpayPage({ ref }: { ref: Ref<RazorpayPageHandle> }) {
  const { colors } = useAppTheme();
  const { s, fs, gutter } = useEditorialLayout();
  const [payment, setPayment] = useState<Payment | null>(null);

  const close = () => {
    if (!payment) return false;
    setPayment(null);
    payment.reject({ code: 'PAYMENT_CANCELLED', description: 'Payment cancelled. You can try again.' });
    return true;
  };
  useImperativeHandle(ref, () => ({
    open: (options) => new Promise((resolve, reject) => setPayment({ options, resolve, reject })),
    close,
  }));

  if (!payment) return null;
  return (
    <SafeAreaView edges={['top', 'bottom']} accessibilityViewIsModal style={[StyleSheet.absoluteFill, styles.overHeader, { backgroundColor: colors.editorial.page }]}>
      <View style={[styles.header, { paddingHorizontal: gutter }]}>
        <Touchable accessibilityRole="button" accessibilityLabel="Close payment" onPress={close} hitSlop={8} style={styles.close}>
          <Ionicons name="close" size={24} color={colors.editorial.ink} />
        </Touchable>
        <Text accessibilityRole="header" maxFontSizeMultiplier={1.4} style={[headingFace, { color: colors.editorial.ink, fontSize: fs(18), letterSpacing: fs(18) * 0.25, marginLeft: s(8) }]}>
          PAYMENT
        </Text>
      </View>
      <DomWebView
        source={{ uri: firstPage(payment.options) }}
        injectedJavaScriptBeforeContentLoaded={PAGE_SCRIPT}
        onMessage={({ nativeEvent: { data } }) => {
          if (!data.startsWith(RESULT_URL)) return;
          const result = JSON.parse(data.slice(RESULT_URL.length));
          setPayment(null);
          if (result.razorpay_payment_id) payment.resolve(result);
          else payment.reject({ code: result['error[code]'], description: result['error[description]'] || 'The payment did not go through. Please try again.' });
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  /** The shop's header has zIndex 2. */
  overHeader: { zIndex: 3 },
  header: { flexDirection: 'row', alignItems: 'center' },
  close: { width: 44, height: 44, marginLeft: -10, alignItems: 'center', justifyContent: 'center' },
});
