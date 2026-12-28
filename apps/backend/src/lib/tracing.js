// The steps of a trace that no library records by itself, and what is needed to
// carry a trace from one process to the next. While tracing is off
// (src/telemetry.js) all of this does nothing.
const { context, propagation, ROOT_CONTEXT, SpanStatusCode, trace } = require("@opentelemetry/api");

const tracer = trace.getTracer("eco");

/**
 * Does `work` as one step of the current trace. A trace says that a step
 * failed, not why: the reason can hold private data and belongs in the log.
 */
function step(name, options, work) {
  return tracer.startActiveSpan(name, options, async (span) => {
    try {
      return await work(span);
    } catch (err) {
      span.setStatus({ code: SpanStatusCode.ERROR });
      span.setAttribute("error.type", String(err?.code ?? err?.name));
      throw err;
    } finally {
      span.end();
    }
  });
}

/** What a job or a request has to take along: { traceparent }, or nothing. */
function carry() {
  const carrier = {};
  propagation.inject(context.active(), carrier);
  return carrier;
}

/** Does `work` as part of the trace that was carried here. */
const continueTrace = (carrier, work) => context.with(propagation.extract(ROOT_CONTEXT, carrier ?? {}), work);

/** For the log: { traceId, spanId }, or nothing. */
function traceIds() {
  const span = trace.getActiveSpan()?.spanContext();
  return span && { traceId: span.traceId, spanId: span.spanId };
}

module.exports = { step, carry, continueTrace, traceIds };
