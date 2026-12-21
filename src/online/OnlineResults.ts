import { formatRaceTime } from '../race/LapSystem';
import type { OnlineResultEntry } from '../shared/onlineProtocol';

export function formatOnlineResultRow(entry: OnlineResultEntry) {
  return {
    ...entry,
    formattedTime: formatRaceTime(entry.totalTimeMs),
    formattedBestLap: entry.bestLapMs !== null ? formatRaceTime(entry.bestLapMs) : '--:--.---',
  };
}
