# StackRun

[Run the cart](https://fengjia666.github.io/stackrun-dispatch/) · [Captioned technical walkthrough](https://fengjia666.github.io/stackrun-dispatch/walkthrough.mp4)

A dispatch experiment for a library with one cart and five reserved books. If a bridge closes after the cart sets off, which branch should it visit next? All maps, trip histories and deadlines are synthetic.

## Reproduce a decision

Open the live site or extract the source ZIP and open index.html in a current browser. There is no build step or account. The simulator and video can run locally.

1. In case 62 press Step five times. At 09:09 the cart learns that the Quad–Plaza bridge is closed. Science is the intended stop.
2. Step once more to see the new order. A return through Law leads to the southern crossing and Design.
3. Press Finish. Three books arrived on time. Nearest and Fixed each delivered one on time.
4. Scrub back to an earlier event. Inspect tool input & response shows its exact request and result, with model parameters rounded to two decimals. Trace JSON downloads the full shift including the initial samples. The app computes the whole run when you apply settings. The controls replay that trace.
5. Use the counterexample button for case 236. Fixed wins 4–3. Under Edit shift, try a map with one crossing and the blocked bridge. Three branches cannot be reached. Try Tool outage for a bounded stop. Choose individual deadlines from 1 to 99 minutes past 09:00.

## Architecture

The browser loads **agent.js** and **view.js**. The former also runs in Node. The rendering layer handles the illustrated SVG map, the event timeline and shift controls. No network endpoint is involved in dispatch.

- **World.** A seeded generator builds a campus with eight nodes and up to thirteen two-way edges. A = Stacks, B = Arts, C = Law, D = Quad, E = Science, F = Music, G = Design, H = Plaza. The drawing is schematic. Each road has an intercept, a length index, a congestion score and a slope flag. A separate synthetic linear process with seeded noise generates integer minutes for each edge and twelve noisy observations. Edge costs remain fixed within a shift. The policy receives only the public map, deadlines, sample history and tool outputs. The scenario selector is visible to the viewer.
- **Model.** At each decision, solve the four-parameter ridge regression with a Cholesky factorization. The objective is sum of squared time residuals plus squared distance from the prior [0.4, 1.3, 0.45, 0.9]. This regularizes the intercept too. Predict minutes with a dot product, round to a whole minute and floor at one. The live trace stores the fitted vector in feature order. Each usable sensor reading enters the next fit.
- **Planner.** Dijkstra gives predicted shortest paths on the known map. Enumerate up to 120 permutations of reachable holds. Minimize missed deadlines, then minutes late summed over those holds, then finish time. Passing a branch costs no handoff time unless it is selected for service. Handoffs take a minute and must finish by the due time. Equal objectives keep the first enumerated order.
- **Control loop.** Commit to one destination at a time, issue one move or serve action per tool request, observe the response and update memory. A failed bridge crossing costs a minute and removes that edge. This and each confirmed handoff trigger a fresh search. Inaccessible stops are marked explicitly. Reachable stops are still served. A cart without reachable work stops.
- **Limits.** Dispatch uses synchronous local simulated tools. Timeout is an injected response. Three failed attempts halt the shift. The tool refuses duplicate handoffs. The ledger also filters duplicates. A missing sensor sample cannot update the fit, and elapsed time comes from the separate simulator clock. There is an 80-event guard. A real deployment would need authenticated, idempotent remote actions, measured latency, fresh trip data and routing beyond five stops. Exact enumeration grows factorially.

## Test the claim

Run **node test.cjs** with Node 18 or later. No packages required. The script prints results, paired bootstrap intervals and the SHA-256 digest of the case 62 trace. It exits with an assertion failure if an invariant breaks.

For each map, use seeds 1–256 with the footbridge blocked. All policies see the same synthetic world for each run. **Nearest** uses the same learner and chooses the closest remaining branch. **Fixed** uses only the prior and the same order search. **Cold** starts without the twelve initial samples. The evaluator probes a separate copy of the world to learn the true durations and closure, then runs Floyd–Warshall and independently checks all 120 permutations. This gives an informed upper bound on the number of on-time deliveries from dispatch. It cannot be used as a live policy.

The tests check that the normal and blocked runs agree up to the crossing attempt. Each adaptive run is repeated and its trace digest compared. Additional tests cover rejected readings, duplicate receipts, invalid deadlines, unreachable branches and retry exhaustion.

Each cell below lists adaptive wins / ties / losses in on-time counts over 256 matched shifts.

| Map | Nearest | Fixed | Cold | Informed bound |
|---|---|---|---|---|
| Three crossings | 63 / 169 / 24 | 61 / 173 / 22 | 69 / 162 / 25 | 0 / 198 / 58 |
| One crossing | 18 / 223 / 15 | 18 / 218 / 20 | 16 / 217 / 23 | 0 / 208 / 48 |
| Side streets | 59 / 163 / 34 | 79 / 153 / 24 | 83 / 146 / 27 | 0 / 189 / 67 |
| Isolated branch | 62 / 166 / 28 | 68 / 167 / 21 | 65 / 169 / 22 | 0 / 194 / 62 |

On the three-crossing map the mean paired difference versus Nearest was +0.1953 on-time books per shift. A 95% percentile interval from 2,000 seeded paired bootstrap resamples was +0.1055 to +0.2852. The bridge was actually encountered by the adaptive policy in 24 of these shifts. With only one crossing, the difference versus Fixed was −0.0078 with interval −0.0547 to +0.0391. This exercise illustrates sensitivity to the topology and assumed data generator. It does not measure library performance in the field.

## Credits and disclosure

Built during the Zyrelyx Global AI Hackathon. OpenAI Codex created the simulator, original graphics, synthetic data, evaluation, text and walkthrough. Anthropic Claude questioned circular evaluation and suggested an independent cost oracle, cold starts and adverse cases. The deployed model is local ridge regression. The app uses standard browser APIs, JavaScript and system fonts. Tests used Node.js and Playwright with Chromium. The silent video is an actual Chromium screen recording with English captions, encoded using FFmpeg. No external artwork, datasets, model weights or production credentials are included.
