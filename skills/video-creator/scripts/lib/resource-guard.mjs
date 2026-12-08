// Cooperative guard: samples OS free memory and target-volume free bytes, not process RSS.
import { freemem } from 'node:os';
import { statfs } from 'node:fs/promises';

export async function resourceSample(dir) {
  const fs = await statfs(dir);
  return {availableMemoryBytes: freemem(), freeDiskBytes: fs.bavail * fs.bsize};
}

export function createResourceGuard({dir, minMemoryBytes, minDiskBytes, sample = resourceSample}) {
  const summary = {samples: 0, minObservedMemoryBytes: null, minObservedDiskBytes: null,
    minMemoryBytes, minDiskBytes, last: null, pause: null, peakRendererRssBytes:0, measurementFailures:0, scope:'system free memory and disk; sampled Node renderer RSS only, excludes child processes'};
  async function check(phase) {
    let value;
    summary.peakRendererRssBytes=Math.max(summary.peakRendererRssBytes,process.memoryUsage.rss());
    try {
      value = await sample(dir);
      if (![value.availableMemoryBytes, value.freeDiskBytes].every(v => Number.isSafeInteger(v) && v >= 0))
        throw new Error('invalid resource counters');
    } catch (error) {
      summary.measurementFailures++;
      summary.pause = {phase, reason: 'measurement-unavailable', detail: String(error.message)};
      return false;
    }
    summary.samples++;
    summary.last = {...value, phase};
    for (const [key, field] of [['availableMemoryBytes','minObservedMemoryBytes'],['freeDiskBytes','minObservedDiskBytes']])
      summary[field] = summary[field] === null ? value[key] : Math.min(summary[field], value[key]);
    const reasons = [];
    if (value.availableMemoryBytes < minMemoryBytes) reasons.push('memory');
    if (value.freeDiskBytes < minDiskBytes) reasons.push('disk');
    summary.pause = reasons.length ? {phase, reason: reasons.join('+')} : null;
    return reasons.length === 0;
  }
  return {summary, check};
}
