import assert from "node:assert/strict";
import { extractJsonObject, normalizeRubric, rubricIdFor } from "../rubric";
import { analyzeHedging } from "../session";

assert.equal(extractJsonObject('noise {"a":"}{","b":{"c":1}} tail'), '{"a":"}{","b":{"c":1}}');
const raw = {
  title: " T ",
  keywords: [
    { id: "k1", canonical: " Hash Table ", aliases: ["HASHMAP", "hashmap", "hash table"], weight: 9 },
    { id: "k2", canonical: "hash table", aliases: ["dict"], weight: 1 },
    { id: "k3", canonical: "Big O", aliases: [], weight: "x" },
  ],
  checkpoints: [
    { id: "c9", concept: "c", keywordIds: ["k1", "k2", "k3", "k77", "Big O"] },
    { id: "c2", concept: "", keywordIds: ["k1"] },
  ],
  probes: [
    { id: "p1", checkpointId: "c9", question: "Q1?", adversarial: true },
    { id: "p2", checkpointId: "nope", question: "Q2?", adversarial: false },
  ],
};
const r = normalizeRubric(raw, "viva", "abc");
assert.deepEqual(r.keywords.map((k) => k.canonical), ["big o", "hash table"]);
assert.deepEqual(r.keywords[1].aliases, ["dict", "hashmap"]);
assert.equal(r.keywords[1].weight, 3);
assert.equal(r.keywords[0].weight, 2);
assert.deepEqual(r.checkpoints, [{ id: "c1", concept: "c", keywordIds: ["k2", "k1"] }]);
assert.equal(r.probes.length, 1);
assert.equal(r.probes[0].checkpointId, "c1");
assert.equal(rubricIdFor("viva", "x").length, 12);
assert.deepEqual(analyzeHedging("um so basically I think"), { fillers: 3, content: 2 });
assert.equal(analyzeHedging("you know I mean it is a tree").fillers, 2);
console.log("rubric/hedging tests OK");
