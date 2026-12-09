// Pump.fun 6H paper bot: hot-launch trailer on bonding curves.
//
// Entry point the grader runs as `node /bot/main.ts` (Node 22 strips the
// types, zero dependencies). The wire is owned by the vendored shim: it reads
// one JSON line at a time from stdin — a hello, then one batch per slot, then
// a done — and writes exactly one reply per batch on stdout. This file only
// wires the strategy into that loop. Nothing here writes per-batch diagnostics:
// the harness caps a run's total stderr at 1 MiB, so only the one-line hello
// and done summaries below may touch stderr; stdout carries replies and
// nothing else may touch it.
//
// The strategy itself lives in strategy.ts: it watches every mint's launch
// tape, buys young curves whose early buyers are piling in without the price
// having already spiked several x (a bundled top, not an entry), and exits on
// a tight stop plus a wide trailing stop with no fixed take-profit, so the few
// runners pay for the many small losers. Every decision comes from the hello
// message, each batch, and the orders already sent — the slot numbers and
// reserves the harness delivers — never from the clock or any randomness, so
// the two executions the grader runs produce byte-identical action logs.

import { LAMPORTS_PER_SOL, runBot } from './vendor/makefun-bot.ts';
import { createStrategy, DEFAULT_PARAMS } from './strategy.ts';

const strategy = createStrategy(DEFAULT_PARAMS);
let batchesAnswered = 0;

await runBot({
  onHello(state) {
    console.error(
      `[bot] hello: seed=${state.hello.seed} capital=${state.hello.capital.lamports} lamports ` +
        `(${Number(BigInt(state.hello.capital.lamports)) / Number(LAMPORTS_PER_SOL)} SOL), ` +
        `max ${state.hello.caps.max_open_positions} open positions, ` +
        `latency ${state.hello.latency_slots} slots`,
    );
  },

  onBatch(state, batch) {
    // No per-batch logging: the harness caps the run's total stderr at 1 MiB
    // and fails the run as a protocol violation past it, so only the hello
    // and done summaries below may write to stderr.
    batchesAnswered++;
    return strategy.onBatch(state, batch);
  },

  onDone(state, done) {
    console.error(
      `[bot] done (${done.reason}) after ${batchesAnswered} batches: final cash ${state.cash} lamports, ` +
        `${state.positions.size} positions left open`,
    );
  },
}).catch((error: unknown) => {
  // A protocol violation or a broken reply must end the run loudly on
  // stderr, never silently, so a bad bot fails on this machine and not
  // somewhere inside grading.
  console.error(`[bot] fatal: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
