/** A promise that settles after `ms`, for the fight's screen to pace what it plays. */
export const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
