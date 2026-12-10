// Decides how the glucose line is drawn so it never joins readings across long gaps.

export const DEFAULT_MAX_GAP_MINUTES = 20;
export const DEFAULT_MAX_SEGMENTS = 40;

export interface LinePlan {
  /** 'segments': draw one line per continuous run. 'points': readings are sparse, draw dots only. */
  mode: 'segments' | 'points';
  /** Segment number for each reading (all 0 in points mode). */
  segmentOf: number[];
  segmentCount: number;
}

export function planGlucoseLine(
  times: readonly number[],
  maxGapMinutes = DEFAULT_MAX_GAP_MINUTES,
  maxSegments = DEFAULT_MAX_SEGMENTS
): LinePlan {
  if (times.length === 0) return { mode: 'segments', segmentOf: [], segmentCount: 0 };
  const segmentOf: number[] = [0];
  for (let i = 1; i < times.length; i += 1) {
    const gap = (times[i] - times[i - 1]) / 60000;
    segmentOf.push(gap > maxGapMinutes ? segmentOf[i - 1] + 1 : segmentOf[i - 1]);
  }
  const segmentCount = segmentOf[segmentOf.length - 1] + 1;
  const singletons = new Map<number, number>();
  segmentOf.forEach((segment) => singletons.set(segment, (singletons.get(segment) ?? 0) + 1));
  const mostlyIsolated = [...singletons.values()].filter((count) => count === 1).length > segmentCount / 2;
  if (segmentCount > maxSegments || mostlyIsolated) {
    return { mode: 'points', segmentOf: times.map(() => 0), segmentCount: 1 };
  }
  return { mode: 'segments', segmentOf, segmentCount };
}

export function segmentKey(segment: number): string {
  return `seg${segment}`;
}
