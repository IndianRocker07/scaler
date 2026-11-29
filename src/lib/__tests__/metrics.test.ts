import assert from "node:assert/strict";
import type { Rubric } from "../../../shared/rubric";
import { countFillers, computeScorecard } from "../metrics";

const f = countFillers("Um, basically you know matlab it is like um fast");
assert.equal(f.count, 6);
assert.equal(f.fillers["um"], 2);
assert.equal(f.fillers["you know"], 1);

const rubric: Rubric = {
  id: "t", mode: "viva", title: "t", probes: [],
  keywords: [
    { id: "k1", canonical: "a", aliases: [], weight: 3 },
    { id: "k2", canonical: "b", aliases: [], weight: 1 },
    { id: "k3", canonical: "c", aliases: [], weight: 2 },
    { id: "k4", canonical: "d", aliases: [], weight: 2 },
  ],
  checkpoints: [{ id: "c1", concept: "x", keywordIds: ["k1", "k2"] }, { id: "c2", concept: "y", keywordIds: ["k3", "k4"] }],
};
const metrics = { fillerCount: 0, fillers: {}, hesitationPauses: 0, userTalkMs: 0, turns: 0, bridgesShown: 0, lastTtftMs: null, lastFirstAudioMs: null };
const sc = computeScorecard({ rubric, metrics, startedAt: 1000, keywordStates: { k1: "verified", k2: "hit", k3: "flagged" } }, 6000);
assert.equal(sc.hitRate, 4 / 8);
assert.deepEqual(sc.keywordsMissed, ["k4"]);
assert.deepEqual(sc.keywordsFlagged, ["k3"]);
assert.equal(sc.checkpointsCovered, 1);
assert.equal(sc.durationMs, 5000);
console.log("metrics ok");
