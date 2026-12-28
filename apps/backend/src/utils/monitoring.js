// Health checks and Prometheus ask every few seconds. That is not worth a line
// in the log, a trace or a measurement.
const MONITORING = /^\/(api|gateway)\/(health|metrics)(\/|\?|$)/;

const isMonitoring = (url) => MONITORING.test(url);

module.exports = { isMonitoring };
