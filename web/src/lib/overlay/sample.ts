import { HeatStatus, type Lane, type LiveHeat } from '@/api/types/live';
import type { OverlayData } from '@/lib/overlay/data';
import { recordBanners } from '@/lib/record/recordBanner';

/** The competitors of the sample heat, one per lane from lane 1. */
const SAMPLE_COMPETITORS: readonly Pick<Lane, 'firstName' | 'lastName' | 'birthYear' | 'club'>[] = [
  {
    firstName: 'Emma',
    lastName: 'Weber',
    birthYear: '2008',
    club: 'SV Neustadt',
  },
  {
    firstName: 'Lucas',
    lastName: 'Martin',
    birthYear: '2007',
    club: 'SC Lindenau',
  },
  {
    firstName: 'Sofia',
    lastName: 'Rossi',
    birthYear: '2009',
    club: 'TV Bergheim',
  },
  {
    firstName: 'Noah',
    lastName: 'Schmidt',
    birthYear: '2008',
    club: 'SV Neustadt',
  },
  {
    firstName: 'Mia',
    lastName: 'Novak',
    birthYear: '2007',
    club: 'SG Rheinau',
  },
  {
    firstName: 'Elias',
    lastName: 'Berg',
    birthYear: '2009',
    club: 'SC Lindenau',
  },
  {
    firstName: 'Lea',
    lastName: 'Fischer',
    birthYear: '2008',
    club: 'TV Bergheim',
  },
  {
    firstName: 'Jonas',
    lastName: 'Keller',
    birthYear: '2007',
    club: 'SG Rheinau',
  },
  {
    firstName: 'Anna',
    lastName: 'Lindqvist',
    birthYear: '2009',
    club: 'SV Neustadt',
  },
  {
    firstName: 'Ben',
    lastName: 'Hofmann',
    birthYear: '2008',
    club: 'SC Lindenau',
  },
];

/** The time of the winner of the sample heat in milliseconds, the others follow by half a second each. */
const SAMPLE_WINNING_TIME_MS = 61_240;
const SAMPLE_TIME_STEP_MS = 530;

/**
 * Returns an official heat of 10 lanes with a competitor, a time, and a rank in each,
 * where the winner broke a record, so every element of a layout shows what it shows during a meet.
 */
export function sampleHeat(eventName: string, recordTable: string): LiveHeat {
  const lanes: Record<string, Lane> = {};
  SAMPLE_COMPETITORS.forEach((competitor, index) => {
    const number = index + 1;
    // The middle lanes are the fastest, as the seeding of a heat places them
    const rank = [4, 2, 1, 3, 5, 6, 7, 8, 9, 10][index] ?? number;
    lanes[String(number)] = {
      number,
      ...competitor,
      lap: 4,
      meter: 100,
      time: SAMPLE_WINNING_TIME_MS + (rank - 1) * SAMPLE_TIME_STEP_MS,
      rank,
      finished: true,
      records:
        rank === 1
          ? [
              {
                abbreviation: 'R',
                tableName: recordTable,
                ageFrom: 0,
                ageTo: 0,
                equalled: false,
                previousTime: SAMPLE_WINNING_TIME_MS + 820,
                previousName: 'Clara Vogt',
              },
            ]
          : undefined,
    };
  });

  return {
    event: 12,
    phase: 0,
    phaseName: '',
    heat: 2,
    heatCount: 4,
    lapCount: 4,
    name: eventName,
    status: HeatStatus.Official,
    firstLane: 1,
    lanes,
  };
}

/** Returns the data of the sample heat as the editor shows it, with its record announced. */
export function sampleData(eventName: string, recordTable: string): OverlayData {
  const heat = sampleHeat(eventName, recordTable);
  return {
    heat,
    time: SAMPLE_WINNING_TIME_MS,
    record: recordBanners(heat)[0] ?? null,
    lane: null,
  };
}
