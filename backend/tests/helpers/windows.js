import { windowAtOrAfter } from '../../src/services/pickupWindows.js'

const HOUR = 60 * 60 * 1000
/** The first pickup window (8 AM or 6 PM India time) at least `hoursAhead` from now. */
export const windowAt = (hoursAhead) => windowAtOrAfter(new Date(Date.now() + hoursAhead * HOUR))
