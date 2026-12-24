/** Radius of the observation, independent of the planet artist's camera. */
export const ringProfile = { inner: 72000, outer: 142500, bins: 2048 }
export const encodeOpacity = (tau: number) => 1 - Math.exp(-Math.max(0, tau))
