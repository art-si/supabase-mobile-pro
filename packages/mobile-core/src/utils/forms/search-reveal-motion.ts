// Shared by the painted H5 panel and the native suggestions viewport.
export const searchOpening = { omega: Math.sqrt(586 / 7), zeta: 132 / (2 * Math.sqrt(586 * 7)) }

// A normal entrance settles in about 1.1 s. Both renderers cap their
// simulation steps. After a stall, release the clip on the next paint.
export const searchRevealLimitMs = 1500
