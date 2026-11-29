import type { Mode, Rubric } from "../shared/rubric";

/**
 * Built-in demo rubrics so the app works with zero upload.
 * Keywords: canonical is lowercase; aliases are lowercase and cover likely ASR
 * mis-hearings plus Hinglish / Kanglish / Tanglish-style spoken forms.
 * ids are stable: k1.., c1.., p1.. (every reference must resolve).
 */
export const DEMO_RUBRICS: Record<Mode, Rubric> = {
  viva: {
    id: "demo-viva",
    mode: "viva",
    title: "SQL Joins & Normalization",
    keywords: [
      { id: "k1", canonical: "primary key", aliases: ["pk", "primary keys", "prime key", "primary ki"], weight: 3 },
      { id: "k2", canonical: "foreign key", aliases: ["fk", "foreign keys", "forein key", "foren key", "foreign ki"], weight: 3 },
      { id: "k3", canonical: "inner join", aliases: ["inner joins", "inner jion", "intersection join", "matching rows join"], weight: 3 },
      { id: "k4", canonical: "left outer join", aliases: ["left join", "left outer", "left jion", "left outer jion"], weight: 2 },
      { id: "k5", canonical: "right outer join", aliases: ["right join", "right outer", "right jion", "right outer jion"], weight: 2 },
      { id: "k6", canonical: "full outer join", aliases: ["full join", "full outer", "full jion", "outer join full"], weight: 2 },
      { id: "k7", canonical: "cross join", aliases: ["cartesian product", "cross product", "cartesian join", "cross jion"], weight: 2 },
      { id: "k8", canonical: "self join", aliases: ["self jion", "join with itself", "same table join", "self joins"], weight: 1 },
      { id: "k9", canonical: "normalization", aliases: ["normalisation", "normalize", "normalise", "normal form", "normlization", "normalising"], weight: 3 },
      { id: "k10", canonical: "functional dependency", aliases: ["functional dependencies", "fd", "func dependency", "functional depend"], weight: 2 },
      { id: "k11", canonical: "transitive dependency", aliases: ["transitive dependencies", "transitive depend", "transitive dependancy", "transitive dependacy"], weight: 2 },
      { id: "k12", canonical: "third normal form", aliases: ["3nf", "third normal", "3 nf", "thrd normal form", "third normal forum"], weight: 3 },
    ],
    checkpoints: [
      { id: "c1", concept: "Keys and referential integrity", keywordIds: ["k1", "k2"] },
      { id: "c2", concept: "Join types and what rows they keep", keywordIds: ["k3", "k4", "k5", "k6"] },
      { id: "c3", concept: "Cross and self joins", keywordIds: ["k7", "k8"] },
      { id: "c4", concept: "Normalization and functional dependencies", keywordIds: ["k9", "k10"] },
      { id: "c5", concept: "Transitive dependency and 3NF", keywordIds: ["k11", "k12"] },
    ],
    probes: [
      { id: "p1", checkpointId: "c1", question: "What is the difference between a primary key and a foreign key?", adversarial: false },
      { id: "p2", checkpointId: "c1", question: "Can a foreign key contain NULL, and can it reference a non-unique column?", adversarial: true },
      { id: "p3", checkpointId: "c2", question: "In a left outer join, what happens to a left-table row with no match?", adversarial: false },
      { id: "p4", checkpointId: "c2", question: "What does an inner join return when no rows match?", adversarial: false },
      { id: "p5", checkpointId: "c2", question: "Why do some databases, like MySQL, not support a full outer join directly?", adversarial: true },
      { id: "p6", checkpointId: "c3", question: "A cross join of two 1000-row tables returns how many rows, and when is that useful?", adversarial: false },
      { id: "p7", checkpointId: "c4", question: "Is normalizing always better? Name one case where you would denormalize.", adversarial: true },
      { id: "p8", checkpointId: "c5", question: "Your table is in 2NF with A determines B and B determines C. Is it in 3NF? Justify in one line.", adversarial: true },
    ],
  },
  placement: {
    id: "demo-placement",
    mode: "placement",
    title: "Real-time Chat App (Node.js, Redis, WebSockets)",
    keywords: [
      { id: "k1", canonical: "websocket", aliases: ["web socket", "websockets", "web sockets", "ws", "websocket connection", "vebsocket"], weight: 3 },
      { id: "k2", canonical: "pub/sub", aliases: ["pubsub", "pub sub", "publish subscribe", "publish-subscribe", "pub-sub"], weight: 3 },
      { id: "k3", canonical: "redis", aliases: ["reddis", "redish", "radis", "redis db", "redies"], weight: 3 },
      { id: "k4", canonical: "event loop", aliases: ["event-loop", "node event loop", "even loop", "libuv"], weight: 2 },
      { id: "k5", canonical: "non-blocking io", aliases: ["non blocking", "nonblocking io", "non-blocking i/o", "async io", "non blocking i o"], weight: 2 },
      { id: "k6", canonical: "horizontal scaling", aliases: ["horizontal scale", "scale out", "horizontally scaling", "horizontal scalling", "horizontal skaling"], weight: 3 },
      { id: "k7", canonical: "sticky sessions", aliases: ["sticky session", "session affinity", "stickey session", "sticky sessoin"], weight: 2 },
      { id: "k8", canonical: "at-least-once delivery", aliases: ["at least once", "at least once delivery", "atleast once delivery", "at-least-once"], weight: 3 },
      { id: "k9", canonical: "message ordering", aliases: ["ordering", "message order", "out of order messages", "message sequence", "order of messages"], weight: 2 },
      { id: "k10", canonical: "backpressure", aliases: ["back pressure", "back-pressure", "flow control", "backpresure"], weight: 2 },
      { id: "k11", canonical: "heartbeat", aliases: ["heart beat", "heartbeats", "keepalive", "keep alive", "ping pong"], weight: 2 },
      { id: "k12", canonical: "reconnection", aliases: ["reconnect", "reconnect logic", "reconnection backoff", "exponential backoff", "auto reconnect"], weight: 2 },
      { id: "k13", canonical: "kafka", aliases: ["apache kafka", "kafka queue", "kafka streams", "kafkha"], weight: 1 },
      { id: "k14", canonical: "message persistence", aliases: ["persistence", "persistance", "durability", "persist messages", "message durability"], weight: 2 },
      { id: "k15", canonical: "broadcast", aliases: ["broadcasting", "brodcast", "bradcast", "send to all", "broad cast"], weight: 2 },
      { id: "k16", canonical: "jwt authentication", aliases: ["jwt", "json web token", "jason web token", "token authentication", "jwt auth"], weight: 2 },
    ],
    checkpoints: [
      { id: "c1", concept: "Connection setup: WebSocket handshake, auth, heartbeat", keywordIds: ["k1", "k11", "k12", "k16"] },
      { id: "c2", concept: "Fan-out of messages via Redis pub/sub", keywordIds: ["k2", "k15"] },
      { id: "c3", concept: "Node.js concurrency and flow control", keywordIds: ["k4", "k5", "k10"] },
      { id: "c4", concept: "Horizontal scaling and sticky sessions", keywordIds: ["k6", "k7"] },
      { id: "c5", concept: "Delivery guarantees and ordering", keywordIds: ["k8", "k9"] },
      { id: "c6", concept: "Broker tradeoffs and durability", keywordIds: ["k3", "k13", "k14"] },
    ],
    probes: [
      { id: "p1", checkpointId: "c1", question: "Why WebSockets over HTTP long polling for this chat app?", adversarial: false },
      { id: "p2", checkpointId: "c1", question: "How do you authenticate a WebSocket connection, and what happens when the JWT expires mid-session?", adversarial: true },
      { id: "p3", checkpointId: "c1", question: "Your heartbeat is every 30 seconds. A client silently drops off a flaky mobile network. How long until the server knows?", adversarial: true },
      { id: "p4", checkpointId: "c2", question: "Why Redis pub/sub over Kafka for this app?", adversarial: true },
      { id: "p5", checkpointId: "c2", question: "What happens when a node dies mid-broadcast? Who gets the message and who doesn't?", adversarial: true },
      { id: "p6", checkpointId: "c2", question: "Redis pub/sub is fire-and-forget. What do you lose, and how did you handle it?", adversarial: true },
      { id: "p7", checkpointId: "c3", question: "Node.js is single-threaded. Why doesn't one CPU-heavy task freeze every chat room?", adversarial: true },
      { id: "p8", checkpointId: "c4", question: "You run three Node instances behind a load balancer. How does a message reach a user connected to another instance?", adversarial: false },
      { id: "p9", checkpointId: "c4", question: "You said horizontal scaling. Did you need sticky sessions? Why or why not?", adversarial: true },
      { id: "p10", checkpointId: "c5", question: "Does your app guarantee message ordering across two senders? Be precise.", adversarial: true },
      { id: "p11", checkpointId: "c5", question: "Explain at-least-once delivery in your app. Where do duplicates come from, and how did you dedupe?", adversarial: true },
      { id: "p12", checkpointId: "c6", question: "If Redis memory fills up, what happens to your in-flight messages?", adversarial: true },
    ],
  },
};
