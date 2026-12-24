// A01. The yard oak is the datum. Bearings turn clockwise from north.
export const LAKESIDE_TREEHOUSE = Object.freeze({
  roomIds: Object.freeze(Array.from({length: 31}, (_, i) => String(i + 1).padStart(2, '0'))),
  flightIds: Object.freeze([...'ABCDEFGH']),
  exterior: Object.freeze({bearing: 331, doorRadius: 2.2, width: 1.2, landing: 1.2, rises: 20, rise: .18, going: .26, rail: 1.05})
});
