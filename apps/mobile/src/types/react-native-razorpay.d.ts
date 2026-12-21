declare module 'react-native-razorpay' {
  type RazorpayOptions = {
    key: string;
    amount: string;
    currency: string;
    name: string;
    description?: string;
    order_id: string;
    /** method preselects a block in Razorpay's own checkout (card, upi, netbanking, wallet). */
    prefill?: { name?: string; email?: string; contact?: string; method?: string };
    theme?: { color?: string };
    /** Razorpay customer whose saved (tokenised) cards checkout shows. */
    customer_id?: string;
    /** 1 lets the shopper save a new card to that customer. */
    save?: 0 | 1;
    remember_customer?: boolean;
  };

  type RazorpayResult = {
    razorpay_payment_id: string;
    razorpay_order_id: string;
    razorpay_signature: string;
  };

  const RazorpayCheckout: {
    open(options: RazorpayOptions): Promise<RazorpayResult>;
  };

  export default RazorpayCheckout;
}
