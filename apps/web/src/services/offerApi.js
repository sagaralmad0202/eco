import api from "./api";

export const offerApi = {
  /**
   * The automatic offer checkout gives an order of this amount, or null.
   * Public, so the product page can show it before sign-in.
   *
   * @param {string|number} amount - goods amount in rupees, e.g. "799.00"
   * @returns {Promise<{code: string, discount: string} | null>}
   */
  async best(amount) {
    const response = await api.get("/offers/best", { params: { amount: String(amount) } });
    return response.data?.data ?? null;
  },
};

export default offerApi;
