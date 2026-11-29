import assert from "node:assert/strict";
import type { Rubric } from "../../../shared/rubric";
import { matchKeywords, highlightSpans, normalize } from "../keywords";

const rubric: Rubric = {
  id: "t", mode: "viva", title: "t", probes: [], checkpoints: [],
  keywords: [
    { id: "k1", canonical: "time complexity", aliases: ["big o"], weight: 3 },
    { id: "k2", canonical: "hash table", aliases: ["hashmap"], weight: 2 },
    { id: "k3", canonical: "multithreading", aliases: [], weight: 1 },
    { id: "k4", canonical: "stack", aliases: [], weight: 1 },
  ],
};

assert.equal(normalize("Time-Complexity, is O(n)!"), "time complexity is o n");
assert.deepEqual(matchKeywords("the time-complexity is linear", rubric), ["k1"]);
assert.deepEqual(matchKeywords("time complexities differ", rubric), ["k1"]); // plural
assert.deepEqual(matchKeywords("we use hash tables and stacks", rubric), ["k2", "k4"]); // plurals
assert.deepEqual(matchKeywords("the hashmap is fast", rubric), ["k2"]); // alias
assert.deepEqual(matchKeywords("multi threading helps", rubric), ["k3"]); // split variant
assert.deepEqual(matchKeywords("multithreding helps", rubric), ["k3"]); // lev1
assert.deepEqual(matchKeywords("a stoke exchange", rubric), []); // lev 2: no match
assert.deepEqual(matchKeywords("nothing relevant", rubric), []);
const text = "Big O of hash table";
const spans = highlightSpans(text, rubric);
assert.equal(spans.length, 2);
assert.equal(text.slice(spans[0].start, spans[0].end), "Big O");
assert.equal(text.slice(spans[1].start, spans[1].end), "hash table");
console.log("keywords ok");
