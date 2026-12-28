# Monitoring

How to see whether the API is well, and how to be told when it is not. There are
five sources. The first three need no setup.

| Question | Where to look | Setup |
|---|---|---|
| Is it running? | `GET /api/health` and its two shorter forms | none |
| What happened to this one request? | the log | none |
| How fast is it, today? | page **Performance** of the admin website | none |
| How fast was it, over weeks and over all servers? Who wakes me up? | Prometheus and Grafana, `GET /api/metrics` | `METRICS_TOKEN` |
| Which step of a request takes the time? | traces (OpenTelemetry) | `OTEL_EXPORTER_OTLP_ENDPOINT` |

```mermaid
flowchart LR
  API["API server(s)"] -- "JSON lines, stdout" --> LOG["Log of the host"]
  WORKER["Worker<br/>npm run worker"] -- "JSON lines, stdout" --> LOG
  API -- "last 20,000 requests, in memory" --> ADMIN["Admin website<br/>Performance"]
  PROM["Prometheus"] -- "GET /api/metrics every 30 s" --> API
  PROM --> GRAF["Grafana dashboard"]
  PROM --> ALERT["Alertmanager"]
  API -- "OTLP over HTTP" --> TRACE["Trace receiver"]
  WORKER -- "OTLP over HTTP" --> TRACE
  LB["Render, load balancer"] -- "health pages" --> API
```

## Health pages

| Address | Answers 200 when | Who should ask |
|---|---|---|
| `/api/health/live` | the process answers at all | the host, to restart a server that hangs |
| `/api/health/ready` | the database answers within 3 s and the server is not shutting down | a load balancer, to choose where requests go |
| `/api/health` | the database answers | people, and the check after a deployment |

Do not let the host restart servers because of `/api/health/ready`: when the
database is away, a restart of every server only makes it worse.

`/api/health` also says which version runs, whether the rate limiter, the job
queue and the cache are in order, and which outside services are paused.
`"status": "degraded"` means that it works, but not with everything.

## The log

Servers write one JSON object per line (a developer's terminal shows the same as
readable text). Every line has `level`, `time` (UTC), `service`, `version`, `instance`,
and, while a request or a job is being worked on, `requestId` and, with tracing,
`traceId` and `spanId`.

One line per request:

| Field | Meaning |
|---|---|
| `requestId` | also in the answer as `X-Request-Id`; a job carries on the one of its request |
| `userId` | who was signed in |
| `method`, `route`, `url` | `route` is the pattern (`/api/orders/:id`); `url` has no secrets in it |
| `status`, `durationMs` | how it ended and how long it took |
| `outsideMs` | the part that was spent waiting for other companies |

`LOG_LEVEL` (`info` on servers, `debug` for developers) decides how much is written.

**Never in the log:** passwords, tokens, cookies, request and answer bodies,
visitors' addresses, email addresses (replaced by `[address]`) and the values of
database queries. Keep it that way when you add a line: log ids, not objects.

Useful searches: `"status":5` for failures, the `requestId` a customer sent you,
`left alone` for a paused service, `given up` for lost jobs, `slower than its target`.

## Targets

From the product requirements, 13.1. "95%" means that 95 of 100 answers are ready
by then, not counting the time that Razorpay, the mail server or the file storage take.

| Requests | 95% within |
|---|---|
| Search suggestions | 0.4 s |
| Everything that reads (GET) | 0.7 s |
| Everything that changes something | 0.8 s |

They are set in one place, `src/lib/latency.js`, and repeated in
`ops/monitoring/alerts.yml`; change both.

## The page Performance

Shows the last 1, 6 or 24 hours: half / 95% / 99% of the answers, failures, every
address against its target, the other companies, and the state of the server. An
address is judged from 20 requests on.

It shows the memory of the one server that answered (the last 20,000 requests), and
begins again at zero after a restart. With several servers, or for anything older,
use Prometheus.

Every five minutes the server also looks at its last 15 minutes and writes one
warning when an address has become slower than its target, and one line when it is
fast again.

## Prometheus and Grafana

1. Give the API a secret of at least 32 characters and restart it:

   ```bash
   openssl rand -base64 32
   ```

   Set the result as `METRICS_TOKEN` where the API runs. Without it, `/api/metrics`
   does not exist (404), also for administrators.
2. Put the same value into a file next to Prometheus and use
   [`ops/monitoring/prometheus.yml`](../../../ops/monitoring/prometheus.yml).
3. Import [`ops/monitoring/grafana-dashboard.json`](../../../ops/monitoring/grafana-dashboard.json)
   into Grafana and choose the data source.
4. Connect Alertmanager to whatever reaches you. The alerts are in
   [`ops/monitoring/alerts.yml`](../../../ops/monitoring/alerts.yml); each says what to do.

With several servers, Prometheus has to ask each of them directly, not the load
balancer. `prometheus.yml` shows how that works on Render.

### What is measured

| Name | Labels | Meaning |
|---|---|---|
| `eco_request_duration_seconds` | `method`, `route`, `status` | time per request without outside services; `499` = the visitor left |
| `eco_outside_call_duration_seconds` | `service`, `outcome` | calls to other companies: `ok`, `refused` (they are well, but said no), `failed` |
| `eco_outside_service_paused` | `service` | 1 after five failures in a row, until a call works again |
| `eco_jobs_total` | `queue`, `outcome` | background jobs: `done`, `retried`, `given_up` |
| `eco_jobs_waiting` | `queue` | jobs that wait; in a queue named `…-failed` are those given up |
| `eco_payment_webhooks_open` | `status` | messages from Razorpay that are not settled |
| `eco_cache_reads_total` | `result` | `hit` or `miss` |
| `eco_rate_limit_events_total` | `policy`, `event` | refused requests, and when Redis was missing |
| `eco_database_up` | | 1 when the database answers |
| `eco_build_info` | `service`, `version` | which version runs |
| `process_*`, `nodejs_*` | | processor, memory, event loop, garbage collection |

A label may only have values that the code chooses. Never use an id, a search text
or an address a visitor typed: each new value is another row that stays in memory.

### Alerts

| Alert | When | How urgent |
|---|---|---|
| `EcoServerDown` | no answer for 2 minutes | critical |
| `EcoDatabaseDown` | no answer from the database for a minute | critical |
| `EcoManyErrors` | more than 2% of the requests fail for 5 minutes | critical |
| `EcoPaymentMessagesOpen` | a message from Razorpay is not settled for 15 minutes | critical |
| `EcoRateLimiterWithoutRedis` | Redis is away, so signing in and paying are refused | critical |
| `EcoOutsideServicePaused` | another company has not answered for 5 minutes | warning |
| `EcoJobsGivenUp` | a job failed every time | warning |
| `EcoJobsPileUp` | more than 50 jobs wait for 15 minutes | warning |
| `EcoAddressSlow` | an address misses its target for 10 minutes, with at least 20 requests | warning |
| `EcoServerBusy` | requests wait more than 0.2 s because the server is computing | warning |
| `EcoMemoryHigh` | more than 88% of 512 MB used; change the number with the plan | warning |

The worker has no page of its own: its jobs show up in `eco_jobs_waiting` on the
API, in the log and in the traces.

## Traces

A trace shows one request step by step: the database queries, the calls to other
companies, the job it left behind and what the worker did with it.

| Variable | Default | Meaning |
|---|---|---|
| `OTEL_EXPORTER_OTLP_ENDPOINT` | none = off | address of the receiver, such as `https://otlp.example.com`; `/v1/traces` is added |
| `OTEL_EXPORTER_OTLP_HEADERS` | | what the receiver wants to see, usually a key: `name=value`. A secret |
| `OTEL_TRACES_SAMPLER_ARG` | `1` | which share of the requests to record, from 0 to 1 |

Any receiver for OTLP over HTTP (JSON) will do: Grafana Tempo, Jaeger, Honeycomb,
Sentry or an OpenTelemetry Collector. To look at traces on your own computer:

```bash
docker run --rm -p 16686:16686 -p 4318:4318 jaegertracing/jaeger:latest
```

Then start the API with `OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318` and open
http://localhost:16686.

When the receiver is away, traces are dropped, the log says so once a minute, and
requests notice nothing. Set the variables for the API, the gateway and the worker.

Traces contain no visitor's address, browser, headers or bodies; SQL appears without
its values. Calls to Redis are not recorded as steps of their own.
