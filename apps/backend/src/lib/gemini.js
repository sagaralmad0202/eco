// The one place that talks to Google Gemini. Plain HTTPS: one endpoint needs no SDK.
const env = require("../config/env");
const logger = require("./logger");
const ApiError = require("../utils/ApiError");
const { callUpstream } = require("../utils/upstream");

const BASE = "https://generativelanguage.googleapis.com/v1beta/models";
const BUSY = [500, 502, 503, 504];
const RETRY_AFTER_MS = [500, 1200];
const ANSWER_MS = 40_000;

const wait = (ms, signal) =>
  new Promise((resolve, reject) => {
    const stop = () => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", stop);
      resolve();
    }, ms);
    signal?.addEventListener("abort", stop, { once: true });
  });

const send = (model, body, signal) =>
  callUpstream(
    "Gemini",
    (deadline) =>
      fetch(`${BASE}/${model}:generateContent`, {
        method: "POST",
        headers: { "x-goog-api-key": env.GEMINI_API_KEY, "content-type": "application/json" },
        body: JSON.stringify(body),
        signal: deadline,
      }),
    // One model can be overloaded while the other one answers.
    { signal, timeoutMs: ANSWER_MS, circuit: `Gemini ${model}` },
  );

async function toError(res, model) {
  // Google's own words go to the log only. They never contain the key or the question.
  const message = (await res.json().catch(() => null))?.error?.message;
  logger.error({ model, status: res.status, message }, "Gemini refused a request");
  if (res.status === 429) return ApiError.tooManyRequests("The Gemini limit for now is used up. Try again in a minute.");
  if ([400, 401, 403].includes(res.status)) {
    return ApiError.badGateway("Gemini did not accept the request. Check GEMINI_API_KEY on the server.");
  }
  return ApiError.serviceUnavailable("Gemini is very busy right now. Try again in a moment.");
}

/** How long Google asks to wait, when that is short enough for someone who is waiting. */
async function shortWait(res) {
  const details = (await res.clone().json().catch(() => null))?.error?.details ?? [];
  const seconds = parseFloat(details.find((d) => d.retryDelay)?.retryDelay);
  return seconds <= 12 ? seconds * 1000 + 250 : null;
}

/** Asks one model, and again after a pause while it is busy. */
async function ask(model, body, { signal, waitForLimit }) {
  for (let attempt = 0; ; attempt++) {
    const res = await send(model, body, signal);
    const limited = res.status === 429;
    if ((!limited && !BUSY.includes(res.status)) || attempt === RETRY_AFTER_MS.length) return res;
    const pause = limited ? waitForLimit && (await shortWait(res)) : RETRY_AFTER_MS[attempt];
    if (!pause) return res;
    await wait(pause, signal);
  }
}

/**
 * Asks the model once and returns { model, content }. `content` has to be sent
 * back unchanged in the next request: it also carries the model's own signatures,
 * so a conversation stays with the model that began it. Only the first request
 * (no `model` given) may move to the second model, when the first is overloaded
 * or its limit is used up (each model has its own).
 */
async function generate(body, { model, signal } = {}) {
  const models = model ? [model] : [env.GEMINI_MODEL, env.GEMINI_FALLBACK_MODEL];
  let res;
  let used;
  for (used of models) {
    const last = used === models.at(-1);
    try {
      res = await ask(used, body, { signal, waitForLimit: last });
    } catch (err) {
      // No answer, or left alone after several failures. The other model may do better.
      if (last || signal?.aborted) throw err;
      continue;
    }
    if (res.status !== 429 && !BUSY.includes(res.status)) break;
  }
  if (!res.ok) throw await toError(res, used);
  const answer = await res.json();
  const candidate = answer.candidates?.[0];
  return {
    model: used,
    content: candidate?.content ?? null,
    finishReason: candidate?.finishReason ?? answer.promptFeedback?.blockReason,
    tokens: answer.usageMetadata?.totalTokenCount ?? 0,
  };
}

module.exports = { generate };
