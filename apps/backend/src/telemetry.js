// Tracing (OpenTelemetry): what one request did, step by step, and how long each
// step took. From the request over its database queries and the outside services
// it asked to the job it left for the worker.
//
// Off unless OTEL_EXPORTER_OTLP_ENDPOINT says where to send it. Every process
// loads this file in its first line, because Node's http module has to be
// wrapped before anything else uses it.
//
// Like the log, a trace holds nothing personal: no address, browser, header or
// body, and SQL without its values.

const { setTimeout: wait } = require("node:timers/promises");

const env = require("./config/env");
const logger = require("./lib/logger");
const { isMonitoring } = require("./utils/monitoring");
const { safeUrl } = require("./utils/safeUrl");

/** Says in the log that traces do not arrive, but not every five seconds. */
let quietUntil = 0;
function report(problem) {
  if (Date.now() < quietUntil) return;
  quietUntil = Date.now() + 60_000;
  logger.warn({ problem }, "Traces do not arrive");
}

function start() {
  const { context, diag, DiagLogLevel, propagation, trace } = require("@opentelemetry/api");
  const { AsyncLocalStorageContextManager } = require("@opentelemetry/context-async-hooks");
  const { W3CTraceContextPropagator } = require("@opentelemetry/core");
  const { OTLPTraceExporter } = require("@opentelemetry/exporter-trace-otlp-http");
  const { registerInstrumentations } = require("@opentelemetry/instrumentation");
  const { HttpInstrumentation } = require("@opentelemetry/instrumentation-http");
  const { defaultResource, resourceFromAttributes } = require("@opentelemetry/resources");
  const { BatchSpanProcessor, TraceIdRatioBasedSampler, TracerProvider } = require("@opentelemetry/sdk-trace");
  const { PrismaInstrumentation } = require("@prisma/instrumentation");

  const provider = new TracerProvider({
    resource: defaultResource().merge(
      resourceFromAttributes({
        "service.name": env.SERVICE_NAME,
        "service.version": env.APP_VERSION,
        "service.instance.id": env.INSTANCE_ID,
        "deployment.environment.name": env.NODE_ENV,
      }),
    ),
    // Goes by the id of the trace: all servers decide alike, and a visitor
    // cannot ask for more by sending a trace of their own.
    sampler: new TraceIdRatioBasedSampler(env.OTEL_TRACES_SAMPLER_ARG),
    // In the background, every five seconds. When the receiver is away, traces
    // are dropped and requests do not notice.
    spanProcessors: [new BatchSpanProcessor({ exporter: new OTLPTraceExporter() })],
  });

  context.setGlobalContextManager(new AsyncLocalStorageContextManager());
  // No baggage: whatever a visitor sends along must not travel through the system.
  propagation.setGlobalPropagator(new W3CTraceContextPropagator());
  trace.setGlobalTracerProvider(provider);

  registerInstrumentations({
    instrumentations: [
      new HttpInstrumentation({
        ignoreIncomingRequestHook: (req) => isMonitoring(req.url),
        // Recorded by utils/upstream.js: with the name of the service, but
        // without its address, which can contain a key.
        disableOutgoingRequestInstrumentation: true,
        // These replace what the library would write down.
        startIncomingSpanHook: (req) => ({
          "client.address": undefined,
          "network.peer.address": undefined,
          "network.peer.port": undefined,
          "user_agent.original": undefined,
          "url.query": safeUrl(req.url).split("?")[1],
        }),
        applyCustomAttributesOnSpan(span, req) {
          if (!req.routePattern) return;
          span.updateName(`${req.method} ${req.routePattern}`);
          span.setAttribute("http.route", req.routePattern);
        },
      }),
      // Without the steps that never take any time.
      new PrismaInstrumentation({ ignoreSpanTypes: [/serializ/] }),
    ],
  });

  diag.setLogger({ error: report, warn: report, info() {}, debug() {}, verbose() {} }, DiagLogLevel.WARN);
  // Not for as long as it takes: the receiver may be away.
  return () => Promise.race([provider.shutdown(), wait(3000)]).catch((err) => report(err.message));
}

module.exports = {
  /** Sends what is left. Call it last, when nothing is being done any more. */
  stopTracing: env.OTEL_EXPORTER_OTLP_ENDPOINT ? start() : async () => {},
};
