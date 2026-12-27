# ⚛️ Online Quantum Circuit Simulator

A browser-based quantum circuit simulator built with plain HTML, CSS and
JavaScript — no frameworks, no build step, no server. It performs **exact
state-vector simulation** of ideal (noise-free) quantum gates for circuits of
**1–5 qubits**.

> Learning project. It simulates the mathematics of quantum circuits on a
> classical computer; it is not connected to real quantum hardware and does
> not model noise, decoherence or error correction.

## Features

- **Beginner-friendly UI** — a qubit is explained as a spinning coin, with a
  3-step guide (pick an example → see the chances → measure), one-tap preset
  and gate chips, plain-words explanations and tooltips for every gate, and a
  per-qubit spinning/still coin visual. Advanced tables are tucked into
  expandable sections.
- **Circuit builder** — pick 1–5 qubits, add gates step by step, remove any
  step, see a visual circuit grid (wires, coloured gate boxes, control dots
  with link lines) update live.
- **Gates** — `H, X, Y, Z, S, T, RX, RY, RZ` (single-qubit, rotations take an
  angle in degrees), `CNOT, CZ, SWAP` (two-qubit), plus `CP`
  (controlled-phase, needed for the QFT preset).
- **Exact simulation** — full complex state vector (2ⁿ amplitudes), shown in a
  table with amplitudes and probabilities.
- **Probability distribution** — bar chart of P(basis state) for every outcome.
- **Measurement simulation** — run 1–100,000 "shots" and see sampled counts,
  the way real hardware returns results.
- **Bloch sphere values** — per-qubit Bloch vector (x, y, z) from the reduced
  density matrix. |r| = 1 for a pure state, |r| < 1 shows entanglement.
- **Presets** — Bell state, GHZ state, 3-qubit Quantum Fourier Transform, and
  quantum teleportation (unitary / deferred-measurement form).
- **Export / import** — download or copy the circuit as JSON, and import a
  circuit back from JSON.

## Run it

Open `index.html` in any modern browser. That's it — everything runs locally.

## Run the tests

Requires Node.js (only for tests; the app itself needs no Node):

```bash
node tests/test_quantum.js
```

13 tests cover gate math, including:

- `H|0⟩` gives 50/50 probabilities; `X` flips `|0⟩` to `|1⟩`
- CNOT after H creates a Bell state (only `|00⟩`/`|11⟩`)
- GHZ, QFT (uniform 1/8), and teleportation (q2 Bloch vector = RY(60°) state)
- Bloch vectors, measurement-shot counts, JSON round-trip, input validation

## Theory in brief

A qubit state is `|ψ⟩ = α|0⟩ + β|1⟩` with complex amplitudes α, β and
`|α|² + |β|² = 1`. An n-qubit register has 2ⁿ basis states, so the simulator
stores a vector of 2ⁿ complex numbers — easy for 5 qubits (32 amplitudes),
which is exactly why large quantum systems cannot be simulated this way
classically (50 qubits would need 2⁵⁰ amplitudes).

Each gate is a unitary matrix. Single-qubit gates used here:

| Gate | Effect |
|---|---|
| H | Hadamard: `|0⟩ → (|0⟩+|1⟩)/√2` — creates superposition |
| X, Y, Z | Pauli flips (X = NOT; Z flips the phase of `|1⟩`) |
| S, T | Phase gates: multiply `|1⟩` by `i` (S) or `e^{iπ/4}` (T) |
| RX/RY/RZ(θ) | Rotate the Bloch vector by θ around the x/y/z axis |

Two-qubit gates: **CNOT** flips the target when the control is `|1⟩` (this is
what creates entanglement from superposition), **CZ** adds a −1 phase to
`|11⟩`, **SWAP** exchanges two qubits, **CP(θ)** adds phase `e^{iθ}` to `|11⟩`.

Measurement is probabilistic: outcome `|b⟩` occurs with probability
`|amplitude of |b⟩|²` (Born rule). The "shots" feature samples from that
distribution, so counts approach the exact probabilities as shots increase.

The Bloch vector of one qubit is `(⟨X⟩, ⟨Y⟩, ⟨Z⟩)` computed from its reduced
density matrix (tracing out the other qubits). For the Bell state each qubit
alone is maximally mixed — Bloch length 0 — even though the pair is in a pure
entangled state. Try it: load the Bell preset and look at section 3.

**Qubit ordering:** qubit 0 is the most-significant (leftmost) qubit, so
basis labels read `|q0 q1 …⟩`.

### Presets explained

- **Bell state** — `H` on q0, `CNOT q0→q1` gives `(|00⟩+|11⟩)/√2`.
- **GHZ state** — the 3-qubit version: `(|000⟩+|111⟩)/√2`.
- **QFT** — Hadamards + controlled-phase rotations + final SWAP. On `|000⟩`
  every outcome has probability 1/8.
- **Teleportation** — q0 is prepared in `RY(60°)|0⟩`; a Bell pair on q1–q2 and
  the correction gates (CNOT + CZ, the deferred-measurement form of
  measure-and-feed-forward) move that state onto q2. Check: q2's Bloch vector
  is `(sin60°, 0, cos60°)`, length 1.

## Architecture

```
quantum-circuit-simulator/
├── index.html          # page structure (builder, charts, export)
├── style.css           # dark theme, responsive layout
├── quantum.js          # simulation core — pure JS, no DOM, no dependencies
├── app.js              # UI logic: rendering, charts, events
└── tests/
    └── test_quantum.js # Node tests for the core math
```

`quantum.js` is deliberately separate from the UI: it exports a
`QuantumCircuit` class (`add`, `stateVector`, `probabilities`, `measure`,
`blochVectors`, `toJSON`/`fromJSON`) and works both in the browser
(`window.Quantum`) and in Node (`require`), which is what makes the math
unit-testable. Gates are applied directly to the state vector by iterating
over amplitude pairs (single-qubit) or index bit patterns (two-qubit), so no
large 2ⁿ×2ⁿ matrices are ever built.

Circuit JSON format:

```json
{
  "name": "quantum-circuit",
  "version": 1,
  "numQubits": 2,
  "operations": [
    { "gate": "H", "targets": [0], "controls": [] },
    { "gate": "CNOT", "targets": [1], "controls": [0] }
  ]
}
```

## What the interface looks like

*(Screenshot description — add a real screenshot here after opening the page.)*

A premium dark glass page: gradient hero with a 3D spinning coin (0 on one
face, 1 on the other), a 3-step guide strip, then glass cards: **(1) Build
your circuit** — one-tap preset chips (Bell / GHZ / QFT / Teleportation /
Start empty), gate chips with tooltips, a visual circuit grid with coloured
gate boxes and control-dot link lines, and a step list explained in simple
words; **(2) Chances of each answer** — big animated probability bars with a
plain-words summary, state vector table in an expandable section; **Each
coin on its own** — spinning/still coin cards with P(0)/P(1) mini-bars, Bloch
x/y/z table expandable; **(3) Measure** — shots input and sampled-count bars;
**Save or share** — JSON download/copy/import. Fully responsive with large
tap targets on mobile, and respects `prefers-reduced-motion`. The Bell state
preset is loaded by default, so the first view already shows two 50% bars
(|00⟩ and |11⟩) and both coins shown as linked.

## Possible extensions

- Drag-and-drop gate placement on a grid
- Noise models (depolarizing / amplitude damping channels)
- More presets (Grover search, Deutsch–Jozsa, Bernstein–Vazirani)
- OpenQASM export

## License

MIT — free to use for learning.
