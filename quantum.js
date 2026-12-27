'use strict';
/*
 * Quantum Circuit Simulator core — exact state-vector simulation.
 * Qubit 0 is the most-significant (leftmost) qubit: basis state |q0 q1 ...>.
 * No dependencies. Works in the browser (window.Quantum) and Node (require).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Quantum = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const SQRT1_2 = Math.SQRT1_2;

  // Complex numbers as [re, im]
  const cAdd = (a, b) => [a[0] + b[0], a[1] + b[1]];
  const cMul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
  const cAbs2 = (a) => a[0] * a[0] + a[1] * a[1];

  function singleGateMatrix(gate, angle) {
    const t = angle === undefined ? Math.PI / 2 : angle;
    switch (gate) {
      case 'H': return [[[SQRT1_2, 0], [SQRT1_2, 0]], [[SQRT1_2, 0], [-SQRT1_2, 0]]];
      case 'X': return [[[0, 0], [1, 0]], [[1, 0], [0, 0]]];
      case 'Y': return [[[0, 0], [0, -1]], [[0, 1], [0, 0]]];
      case 'Z': return [[[1, 0], [0, 0]], [[0, 0], [-1, 0]]];
      case 'S': return [[[1, 0], [0, 0]], [[0, 0], [0, 1]]];
      case 'T': { const c = Math.cos(Math.PI / 4), s = Math.sin(Math.PI / 4);
        return [[[1, 0], [0, 0]], [[0, 0], [c, s]]]; }
      case 'RX': { const c = Math.cos(t / 2), s = Math.sin(t / 2);
        return [[[c, 0], [0, -s]], [[0, -s], [c, 0]]]; }
      case 'RY': { const c = Math.cos(t / 2), s = Math.sin(t / 2);
        return [[[c, 0], [-s, 0]], [[s, 0], [c, 0]]]; }
      case 'RZ': { const c = Math.cos(t / 2), s = Math.sin(t / 2);
        return [[[c, -s], [0, 0]], [[0, 0], [c, s]]]; }
      default: throw new Error('Unknown single-qubit gate: ' + gate);
    }
  }

  const SINGLE_GATES = ['H', 'X', 'Y', 'Z', 'S', 'T', 'RX', 'RY', 'RZ'];
  const TWO_QUBIT_GATES = ['CNOT', 'CZ', 'SWAP', 'CP']; // CP = controlled-phase (used by QFT)
  const ALL_GATES = SINGLE_GATES.concat(TWO_QUBIT_GATES);
  const MAX_QUBITS = 5;

  class QuantumCircuit {
    constructor(numQubits) {
      if (!Number.isInteger(numQubits) || numQubits < 1 || numQubits > MAX_QUBITS)
        throw new Error('Qubits must be an integer between 1 and ' + MAX_QUBITS);
      this.numQubits = numQubits;
      this.operations = []; // {gate, targets:[..], controls:[..], angle?}
    }
    add(gate, targets, controls, angle) {
      gate = String(gate).toUpperCase();
      if (!ALL_GATES.includes(gate)) throw new Error('Unknown gate: ' + gate);
      targets = Array.isArray(targets) ? targets : [targets];
      controls = controls === undefined ? [] : (Array.isArray(controls) ? controls : [controls]);
      const all = targets.concat(controls);
      for (const q of all)
        if (!Number.isInteger(q) || q < 0 || q >= this.numQubits)
          throw new Error('Qubit index out of range: ' + q);
      if (new Set(all).size !== all.length) throw new Error('Qubits in one gate must be distinct');
      if (TWO_QUBIT_GATES.includes(gate) && all.length !== 2)
        throw new Error(gate + ' needs exactly 2 qubits (control + target, or two targets for SWAP)');
      if (SINGLE_GATES.includes(gate) && targets.length !== 1)
        throw new Error(gate + ' needs exactly 1 target qubit');
      const op = { gate, targets, controls };
      if (angle !== undefined) op.angle = angle;
      this.operations.push(op);
      return this;
    }
    // Convenience builders
    h(q){return this.add('H',q);} x(q){return this.add('X',q);}
    y(q){return this.add('Y',q);} z(q){return this.add('Z',q);}
    s(q){return this.add('S',q);} t(q){return this.add('T',q);}
    rx(q,a){return this.add('RX',q,[],a);} ry(q,a){return this.add('RY',q,[],a);}
    rz(q,a){return this.add('RZ',q,[],a);}
    cnot(c,t){return this.add('CNOT',[t],[c]);}
    cz(c,t){return this.add('CZ',[t],[c]);}
    swap(a,b){return this.add('SWAP',[a,b]);}
    cp(c,t,a){return this.add('CP',[t],[c],a);}

    /** Exact state vector: array of [re, im], length 2^n, starting from |0...0>. */
    stateVector() {
      const n = this.numQubits, size = 1 << n;
      let state = Array.from({ length: size }, () => [0, 0]);
      state[0] = [1, 0];
      const bit = (q) => 1 << (n - 1 - q);
      for (const op of this.operations) {
        const next = state.map((a) => a.slice());
        if (SINGLE_GATES.includes(op.gate)) {
          const m = singleGateMatrix(op.gate, op.angle), b = bit(op.targets[0]);
          for (let i = 0; i < size; i++) {
            if (i & b) continue;
            const j = i | b, a0 = state[i], a1 = state[j];
            next[i] = cAdd(cMul(m[0][0], a0), cMul(m[0][1], a1));
            next[j] = cAdd(cMul(m[1][0], a0), cMul(m[1][1], a1));
          }
        } else if (op.gate === 'SWAP') {
          const b1 = bit(op.targets[0]), b2 = bit(op.targets[1]);
          for (let i = 0; i < size; i++) {
            const v1 = (i & b1) ? 1 : 0, v2 = (i & b2) ? 1 : 0;
            let j = i;
            j = v2 ? (j | b1) : (j & ~b1);
            j = v1 ? (j | b2) : (j & ~b2);
            next[j] = state[i].slice();
          }
        } else { // CNOT, CZ, CP: control + target
          const bc = bit(op.controls[0]), bt = bit(op.targets[0]);
          const angle = op.angle === undefined ? Math.PI / 2 : op.angle;
          for (let i = 0; i < size; i++) {
            if (!(i & bc)) { next[i] = state[i].slice(); continue; }
            if (op.gate === 'CNOT') next[i ^ bt] = state[i].slice();
            else if (op.gate === 'CZ') next[i] = (i & bt) ? [-state[i][0], -state[i][1]] : state[i].slice();
            else if (op.gate === 'CP') next[i] = (i & bt)
              ? cMul(state[i], [Math.cos(angle), Math.sin(angle)]) : state[i].slice();
          }
        }
        state = next;
      }
      return state;
    }

    probabilities() { return this.stateVector().map(cAbs2); }

    basisLabels() {
      const n = this.numQubits;
      return Array.from({ length: 1 << n }, (_, i) => '|' + i.toString(2).padStart(n, '0') + '>');
    }

    /** Simulate `shots` measurements. rng injectable for reproducible tests. */
    measure(shots, rng) {
      if (!Number.isInteger(shots) || shots < 1) throw new Error('Shots must be a positive integer');
      const rand = rng || Math.random;
      const probs = this.probabilities(), labels = this.basisLabels();
      const counts = {};
      for (let s = 0; s < shots; s++) {
        let r = rand(), idx = probs.length - 1;
        for (let i = 0; i < probs.length; i++) { r -= probs[i]; if (r <= 0) { idx = i; break; } }
        counts[labels[idx]] = (counts[labels[idx]] || 0) + 1;
      }
      return counts;
    }

    /**
     * Bloch vector (x, y, z) per qubit from its reduced density matrix.
     * |r| = 1 for a pure single-qubit state, < 1 when entangled with others.
     */
    blochVectors() {
      const n = this.numQubits, state = this.stateVector(), size = state.length;
      const result = [];
      for (let q = 0; q < n; q++) {
        const b = 1 << (n - 1 - q);
        let rho00 = 0, rho11 = 0, rho01 = [0, 0];
        for (let i = 0; i < size; i++) {
          if (i & b) continue;
          const a0 = state[i], a1 = state[i | b];
          rho00 += cAbs2(a0); rho11 += cAbs2(a1);
          // rho01 += a0 * conj(a1)
          rho01 = cAdd(rho01, [a0[0] * a1[0] + a0[1] * a1[1], a0[1] * a1[0] - a0[0] * a1[1]]);
        }
        const x = 2 * rho01[0], y = -2 * rho01[1], z = rho00 - rho11;
        result.push({ qubit: q, x, y, z, length: Math.hypot(x, y, z),
          p0: rho00, p1: rho11 });
      }
      return result;
    }

    toJSON() {
      return { name: 'quantum-circuit', version: 1, numQubits: this.numQubits,
        operations: this.operations.map((o) => ({ ...o })) };
    }
    static fromJSON(data) {
      const obj = typeof data === 'string' ? JSON.parse(data) : data;
      const circuit = new QuantumCircuit(obj.numQubits);
      for (const op of obj.operations) circuit.add(op.gate, op.targets, op.controls, op.angle);
      return circuit;
    }
  }

  const PRESETS = {
    bell: { label: 'Bell state (2 qubits)', numQubits: 2,
      description: 'H on q0 then CNOT q0->q1 entangles the pair: (|00> + |11>)/sqrt(2). Measuring gives 00 or 11, never 01/10.',
      build(c) { c.h(0).cnot(0, 1); } },
    ghz: { label: 'GHZ state (3 qubits)', numQubits: 3,
      description: 'Three-qubit entanglement: (|000> + |111>)/sqrt(2).',
      build(c) { c.h(0).cnot(0, 1).cnot(1, 2); } },
    qft: { label: 'Quantum Fourier Transform (3 qubits)', numQubits: 3,
      description: 'QFT on |000> spreads amplitude evenly over all 8 basis states (each probability 1/8). Uses H, controlled-phase (CP) and a final SWAP.',
      build(c) {
        c.h(0).cp(1, 0, Math.PI / 2).cp(2, 0, Math.PI / 4)
         .h(1).cp(2, 1, Math.PI / 2)
         .h(2).swap(0, 2);
      } },
    teleportation: { label: 'Quantum teleportation (3 qubits, unitary form)', numQubits: 3,
      description: 'q0 starts in RY(60 deg)|0>. A Bell pair on q1-q2 plus the deferred-measurement corrections (CNOT + CZ instead of measure-and-feed-forward) move that state onto q2. Compare the Bloch vector of q2 with RY(60 deg): x=sin60, z=cos60.',
      build(c) {
        c.ry(0, Math.PI / 3)      // state to teleport
         .h(1).cnot(1, 2)          // Bell pair
         .cnot(0, 1).h(0)          // Bell-basis rotation
         .cnot(1, 2).cz(0, 2);     // corrections (deferred measurement)
      } },
  };

  function loadPreset(name) {
    const p = PRESETS[name];
    if (!p) throw new Error('Unknown preset: ' + name);
    const circuit = new QuantumCircuit(p.numQubits);
    p.build(circuit);
    return circuit;
  }

  return { QuantumCircuit, PRESETS, loadPreset, SINGLE_GATES, TWO_QUBIT_GATES, ALL_GATES, MAX_QUBITS };
});
