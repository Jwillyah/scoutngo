/* Written by scripts/tides/validate-eot20.ts (TIDES-1 3) from measurements/2026-12-tides-eot20.md. Do not edit by hand. */
export interface Eot20Check { id: string; name: string; lat: number; lon: number; pass: boolean }
export const EOT20_CHECKS: readonly Eot20Check[] = [
  { id: '8638610', name: 'Sewells Point', lat: 36.94278, lon: -76.32861, pass: false },
  { id: '8638863', name: 'CBBT', lat: 36.9667, lon: -76.1133, pass: false },
  { id: '8651370', name: 'Duck', lat: 36.1833, lon: -75.7467, pass: true },
  { id: '8652587', name: 'Oregon Inlet Marina', lat: 35.795696, lon: -75.548195, pass: false },
  { id: '8654467', name: 'Hatteras', lat: 35.2086, lon: -75.7042, pass: false },
  { id: '8658163', name: 'Wrightsville Beach', lat: 34.213306, lon: -77.7867, pass: true },
  { id: '8722670', name: 'Lake Worth Pier', lat: 26.612778, lon: -80.034164, pass: true },
  { id: '9755371', name: 'San Juan', lat: 18.458944, lon: -66.11642, pass: false },
]
