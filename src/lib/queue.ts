import PQueue from "p-queue";

// Shared in-process queue. Concurrency 2 keeps us under Gemini rate limits
// while still processing images and audio reasonably fast.
export const queue = new PQueue({ concurrency: 2 });
