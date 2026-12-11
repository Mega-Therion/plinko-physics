const counters = new Map();
const startedAt = Date.now();

export function inc(name, value = 1) {
  counters.set(name, (counters.get(name) || 0) + value);
}

export function renderMetrics() {
  const lines = [
    '# HELP spectral_process_uptime_seconds Seconds since the process started.',
    '# TYPE spectral_process_uptime_seconds gauge',
    `spectral_process_uptime_seconds ${Math.floor((Date.now() - startedAt) / 1000)}`,
  ];
  for (const [name, value] of counters) {
    const metric = `spectral_${name.replace(/[^a-z0-9_]/gi, '_').toLowerCase()}_total`;
    lines.push(`# TYPE ${metric} counter`, `${metric} ${value}`);
  }
  return `${lines.join('\n')}\n`;
}

export function resetMetrics() {
  counters.clear();
}
