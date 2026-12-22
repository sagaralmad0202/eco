import { NativeEventEmitter, NativeModules, Platform } from 'react-native';

import { checkoutApi, type CardVerification, type SavedCard } from './checkout-api';
import { digitsOf, type CardForm } from '@/utils/card-input';

/**
 * Saves a card with Razorpay. The card number and CVV go from the form straight to Razorpay's
 * SDK on this phone: they are never written to storage, never logged, and never sent to eco's
 * server, which only gets the payment's ids.
 *
 * Razorpay creates the saved card (a token) as part of a payment, so this is a ₹1 payment the
 * customer approves with their bank, and eco's server refunds it.
 *
 * This talks to the SDK's native module directly. Do NOT swap it for `Razorpay.open()` from
 * react-native-customui: that function console.logs everything it is given, including the full
 * card number and CVV.
 */

const SUCCESS = 'Razorpay::PAYMENT_SUCCESS';
const FAILURE = 'Razorpay::PAYMENT_ERROR';

type PaymentIds = { razorpay_payment_id: string; razorpay_order_id: string; razorpay_signature: string };

function nativeSdk() {
  const sdk = Platform.OS === 'web' ? null : NativeModules.RazorpayCustomui;
  const events = Platform.OS === 'web' ? null : NativeModules.RazorpayEventEmitterCustom;
  if (!sdk?.open || (Platform.OS === 'ios' && !events)) {
    throw new Error('Adding a card needs the installed eco app. It isn’t available in Expo Go or on the web.');
  }
  // Android sends events app-wide, so its emitter needs no module.
  return { sdk, emitter: new NativeEventEmitter(Platform.OS === 'ios' ? events : undefined) };
}

/** Razorpay nests its reason differently per platform; only its own message is ever surfaced. */
function failureMessage(data: any): string {
  const details = data?.details ?? data;
  const text = details?.error?.description ?? details?.description ?? data?.description;
  if (typeof text !== 'string' || !text.trim() || text.trim().startsWith('{')) return 'The card could not be verified. Please try again.';
  if (/back button|cancel/i.test(text)) return 'Card verification was cancelled.';
  return text;
}

function payWithCard(verification: CardVerification, card: CardForm, contact: string): Promise<PaymentIds> {
  const { sdk, emitter } = nativeSdk();
  return new Promise((resolve, reject) => {
    const subscriptions = [
      emitter.addListener(SUCCESS, (data: any) => {
        stop();
        const ids = data?.details ?? data;
        if (ids?.razorpay_payment_id && ids?.razorpay_order_id && ids?.razorpay_signature) resolve(ids);
        else reject(new Error('Razorpay didn’t confirm the card. Please try again.'));
      }),
      emitter.addListener(FAILURE, (data: any) => {
        stop();
        reject(new Error(failureMessage(data)));
      }),
    ];
    const stop = () => subscriptions.forEach((subscription) => subscription.remove());

    try {
      sdk.open({
        key_id: verification.keyId,
        order_id: verification.razorpayOrderId,
        amount: String(verification.amount),
        currency: verification.currency,
        customer_id: verification.customerId,
        save: '1',
        email: verification.email ?? '',
        contact,
        method: 'card',
        'card[name]': card.name.trim(),
        'card[number]': digitsOf(card.number),
        'card[expiry_month]': card.month.padStart(2, '0'),
        'card[expiry_year]': card.year,
        'card[cvv]': card.cvv,
        FRAMEWORK: 'react_native',
      });
    } catch {
      stop();
      // The original error could quote its arguments, which hold the card details.
      reject(new Error('Could not open the bank’s verification page. Please try again.'));
    }
  });
}

/** Resolves with what may be shown of the saved card, or null if Razorpay saved none. */
export async function addCard(card: CardForm, phone: string): Promise<{ card: SavedCard | null; refunded: boolean }> {
  nativeSdk(); // Fail before creating anything if this build can't do it.
  const { data: verification } = await checkoutApi.startCardVerification();
  const contact = digitsOf(phone || verification.contact || '').slice(-10);
  if (contact.length !== 10) throw new Error('Add a delivery address with your mobile number first. Your bank needs it to verify the card.');

  const paid = await payWithCard(verification, card, `+91${contact}`);
  const payload = {
    razorpayOrderId: paid.razorpay_order_id,
    razorpayPaymentId: paid.razorpay_payment_id,
    razorpaySignature: paid.razorpay_signature,
  };
  try {
    return (await checkoutApi.confirmCardVerification(payload)).data;
  } catch {
    // The ₹1 is already paid, and confirming is safe to repeat.
    try {
      return (await checkoutApi.confirmCardVerification(payload)).data;
    } catch {
      throw new Error('Your bank approved the card, but we couldn’t confirm it was saved. Check your saved cards before adding it again. The ₹1 will be refunded.');
    }
  }
}
