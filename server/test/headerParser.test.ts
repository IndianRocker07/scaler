import assert from "node:assert/strict";
import { HeaderParser, ClauseChunker, FENCE } from "../headerParser";
import { SseParser } from "../llm";

function run(chunks: string[]) {
  const p = new HeaderParser();
  const evs = chunks.flatMap((c) => p.push(c)).concat(p.end());
  const headers = evs.filter((e) => e.type === "header");
  const speech = evs.map((e) => (e.type === "speech" ? e.text : "")).join("");
  return { headers, speech };
}
const full = '{"hit_keywords":["a }"],"flagged_keywords":[],"english_bridge":"x \\" y"}\nWhat is it? Tell me.';
for (let n = 1; n <= 7; n++) {
  const chunks: string[] = [];
  for (let i = 0; i < full.length; i += n) chunks.push(full.slice(i, i + n));
  const r = run(chunks);
  assert.equal(r.headers.length, 1);
  assert.deepEqual((r.headers[0] as any).header.hit_keywords, ["a }"]);
  assert.equal((r.headers[0] as any).header.english_bridge, 'x " y');
  assert.equal(r.speech, "What is it? Tell me.");
}
let r = run(["  \n" + FENCE + "json\n", '{"hit_keywords":[],"flagged_keywords":["z"],"english_bridge":""}', "\n" + FENCE + "\nOk then."]);
assert.deepEqual((r.headers[0] as any).header.flagged_keywords, ["z"]);
assert.equal(r.speech.trim(), "Ok then.");
r = run(["Hello there, student."]);
assert.equal(r.headers.length, 1);
assert.deepEqual((r.headers[0] as any).header.hit_keywords, []);
assert.equal(r.speech, "Hello there, student.");
r = run(['{"hit_keywords": [oops}', " speak"]);
assert.equal(r.headers.length, 1);
assert.ok(r.speech.includes("speak"));
r = run([]);
assert.equal(r.headers.length, 1);
assert.equal(r.speech, "");

const text = "Good. Explain the time complexity of binary search, please. It is 3.5 times faster than one two three four five six seven eight nine ten";
const c = new ClauseChunker();
const out: string[] = [];
for (const ch of text.match(/.{1,3}/g)!) out.push(...c.push(ch));
const f = c.flush();
if (f) out.push(f);
assert.equal(out[0], "Good.");
assert.ok(out.includes("please."), JSON.stringify(out));
assert.ok(out.some((s) => s.includes("3.5")), JSON.stringify(out));
assert.equal(out.join(" "), text);
assert.ok(out.every((s) => s.split(" ").length <= 9), JSON.stringify(out));

const s = new SseParser();
const got: string[] = [];
const payload =
  ': keepalive\r\ndata: {"choices":[{"delta":{"content":"Hel"}}]}\r\n\r\ndata: {"choices":[{"delta":{"content":"lo"}}]}\r\n\r\n' +
  'event: x\r\ndata: {"choices":[{"message":{"content":"!"}}]}\r\n\r\ndata: [DONE]\r\n\r\n';
for (let i = 0; i < payload.length; i += 5) got.push(...s.feed(payload.slice(i, i + 5)));
got.push(...s.end());
assert.equal(got.join(""), "Hello!");
assert.equal(s.done, true);
console.log("headerParser/chunker/sse tests OK");
