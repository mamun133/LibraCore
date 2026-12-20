/**
 * Audio Sample Fixtures & Duration Test Cases
 */

export interface AudioSampleFixture {
  name: string;
  seconds: number | null | undefined;
  expectedFormat: string;
  isExtreme?: boolean;
  isInvalid?: boolean;
}

export const STANDARD_AUDIO_SAMPLES: AudioSampleFixture[] = [
  { name: 'Short snippet (45s)', seconds: 45, expectedFormat: '0:45' },
  { name: 'Standard track (65s)', seconds: 65, expectedFormat: '1:05' },
  { name: 'Ten minutes (600s)', seconds: 600, expectedFormat: '10:00' },
  { name: 'Exact one hour (3600s)', seconds: 3600, expectedFormat: '1:00:00' },
  { name: 'One hour, one minute, one second (3661s)', seconds: 3661, expectedFormat: '1:01:01' },
  { name: 'Two hours, forty-five minutes (9900s)', seconds: 9900, expectedFormat: '2:45:00' },
];

export const EXTREME_AUDIO_SAMPLES: AudioSampleFixture[] = [
  { name: 'Sub-second audio (0.001s)', seconds: 0.001, expectedFormat: '0:00', isExtreme: true },
  { name: 'Half-second audio (0.5s)', seconds: 0.5, expectedFormat: '0:00', isExtreme: true },
  { name: 'One hundred hours audiobook (360,000s)', seconds: 360000, expectedFormat: '100:00:00', isExtreme: true },
  { name: 'Nine hundred ninety-nine hours (3,596,400s)', seconds: 3596400, expectedFormat: '999:00:00', isExtreme: true },
];

export const CORRUPTED_AUDIO_SAMPLES: AudioSampleFixture[] = [
  { name: 'Zero seconds (0)', seconds: 0, expectedFormat: '0:00', isInvalid: false },
  { name: 'Null seconds', seconds: null, expectedFormat: '0:00', isInvalid: true },
  { name: 'Undefined seconds', seconds: undefined, expectedFormat: '0:00', isInvalid: true },
  { name: 'Negative seconds (-120)', seconds: -120, expectedFormat: '0:00', isInvalid: true },
  { name: 'NaN value', seconds: NaN, expectedFormat: '0:00', isInvalid: true },
  { name: 'Positive Infinity', seconds: Infinity, expectedFormat: '0:00', isInvalid: true },
  { name: 'Negative Infinity', seconds: -Infinity, expectedFormat: '0:00', isInvalid: true },
];
