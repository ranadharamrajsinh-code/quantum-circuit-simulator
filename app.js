'use strict';
/* UI logic. All quantum math lives in quantum.js (window.Quantum). */
(function () {
  const { QuantumCircuit, PRESETS, loadPreset } = window.Quantum;
  const $ = (id) => document.getElementById(id);
  let circuit = loadPreset('bell');
  let activePreset = 'bell';

  const fmt = (x, d = 4) => (Math.abs(x) < 1e-12 ? 0 : x).toFixed(d);
  const fmtComplex = ([re, im]) =>
    fmt(re) + (im >= 0 ? ' + ' : ' − ') + fmt(Math.abs(im)) + 'i';
  const pct = (p) => (p * 100).toFixed(p > 0 && p < 0.001 ? 3 : 1).replace(/\.0$/, '') + '%';

  /* Simple-words meaning for every gate (shown as tooltip + helper line). */
  const GATE_INFO = {
    H:    { name: 'Spin coin',        cls: '',
            tip: 'H (Hadamard): start the coin spinning — 0 and 1 become equally likely.',
            plain: 'starts coin {q} spinning: 0 and 1 equally likely' },
    X:    { name: 'Flip coin',        cls: 'flip',
            tip: 'X: flip the coin. 0 becomes 1, 1 becomes 0.',
            plain: 'flips coin {q}: 0 ↔ 1' },
    Y:    { name: 'Flip + phase',     cls: 'flip',
            tip: 'Y: flip the coin and change its hidden phase (advanced).',
            plain: 'flips coin {q} with a phase change' },
    Z:    { name: 'Phase flip',       cls: 'phase',
            tip: 'Z: does not change chances, but flips a hidden sign on 1. Matters when gates combine.',
            plain: 'flips the hidden sign of coin {q} (chances unchanged)' },
    S:    { name: 'Quarter phase',    cls: 'phase',
            tip: 'S: small hidden phase turn (90°). Chances alone do not change.',
            plain: 'gives coin {q} a small hidden phase turn' },
    T:    { name: 'Eighth phase',     cls: 'phase',
            tip: 'T: tiny hidden phase turn (45°). Used in fault-tolerant quantum computing.',
            plain: 'gives coin {q} a tiny hidden phase turn' },
    RX:   { name: 'Turn (X axis)',    cls: 'turn',
            tip: 'RX: turn the coin by your angle. 180° = full flip, 90° = half flip.',
            plain: 'turns coin {q} by {angle}' },
    RY:   { name: 'Turn (Y axis)',    cls: 'turn',
            tip: 'RY: turn the coin by your angle. 180° = full flip, 90° = half flip.',
            plain: 'turns coin {q} by {angle}' },
    RZ:   { name: 'Turn (Z axis)',    cls: 'turn',
            tip: 'RZ: hidden phase turn by your angle. Chances alone do not change.',
            plain: 'phase-turns coin {q} by {angle}' },
    CNOT: { name: 'Link / copy flip', cls: 'two',
            tip: 'CNOT: flip the second coin only if the control coin is 1. This creates linked coins (entanglement).',
            plain: 'flips coin {q} only if control coin {c} is 1 — links the coins' },
    CZ:   { name: 'Linked phase',     cls: 'two',
            tip: 'CZ: hidden sign flip only if both coins are 1. Also creates entanglement.',
            plain: 'sign-flips only if coins {c} and {q} are both 1' },
    SWAP: { name: 'Swap coins',       cls: 'two',
            tip: 'SWAP: the two coins exchange places.',
            plain: 'swaps coins {q} and {s}' },
    CP:   { name: 'Linked turn',      cls: 'two',
            tip: 'CP: hidden phase turn on the second coin, only if the control coin is 1. Used in QFT.',
            plain: 'phase-turns coin {q} by {angle} only if control coin {c} is 1' },
  };

  /* ---------- Gate chips (1-tap choice) ---------- */
  function buildGateChips() {
    const wrap = $('gateChips');
    wrap.innerHTML = '';
    for (const gate of Object.keys(GATE_INFO)) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip gate-chip';
      b.dataset.gate = gate;
      b.dataset.tip = GATE_INFO[gate].tip;
      b.title = GATE_INFO[gate].tip;
      b.textContent = gate;
      b.setAttribute('aria-label', gate + ' — ' + GATE_INFO[gate].name);
      b.onclick = () => { $('gate').value = gate; updateGateControls(); };
      wrap.appendChild(b);
    }
  }

  function fillQubitSelects() {
    for (const id of ['control', 'target', 'second']) {
      const sel = $(id), prev = sel.value;
      sel.innerHTML = '';
      for (let q = 0; q < circuit.numQubits; q++) {
        const o = document.createElement('option');
        o.value = q;
        o.textContent = 'Coin ' + q + ' (q' + q + ')';
        sel.appendChild(o);
      }
      if (prev !== '' && Number(prev) < circuit.numQubits) sel.value = prev;
    }
    if (circuit.numQubits > 1 && $('target').value === $('control').value)
      $('target').value = 1;
    if (circuit.numQubits > 1 && $('second').value === $('target').value)
      $('second').value = (Number($('target').value) + 1) % circuit.numQubits;
  }

  function updateGateControls() {
    const gate = $('gate').value;
    $('controlWrap').hidden = !['CNOT', 'CZ', 'CP'].includes(gate);
    $('secondWrap').hidden = gate !== 'SWAP';
    $('angleWrap').hidden = !['RX', 'RY', 'RZ', 'CP'].includes(gate);
    document.querySelectorAll('.gate-chip').forEach((chip) => {
      const on = chip.dataset.gate === gate;
      chip.classList.toggle('active', on);
      chip.setAttribute('aria-pressed', String(on));
    });
    $('gateMeaning').textContent =
      gate + ' — ' + GATE_INFO[gate].name + '. ' + GATE_INFO[gate].tip.split(': ').slice(1).join(': ');
  }

  function opLabel(op) {
    let s = op.gate;
    if (op.controls.length) s += ' control q' + op.controls[0] + ' →';
    s += ' ' + op.targets.map((q) => 'q' + q).join(', ');
    if (op.angle !== undefined) s += ' (' + fmt(op.angle * 180 / Math.PI, 1) + '°)';
    return s;
  }

  function opPlain(op) {
    const info = GATE_INFO[op.gate];
    if (!info) return '';
    return info.plain
      .replace('{q}', op.targets[0])
      .replace('{s}', op.targets[1] !== undefined ? op.targets[1] : '')
      .replace('{c}', op.controls[0] !== undefined ? op.controls[0] : '')
      .replace('{angle}', op.angle !== undefined
        ? fmt(op.angle * 180 / Math.PI, 1) + '°' : '');
  }

  /* ---------- Visual circuit grid ---------- */
  function drawCircuit() {
    const n = circuit.numQubits;
    const ops = circuit.operations;
    const view = $('circuitView');
    view.innerHTML = '';

    const grid = document.createElement('div');
    grid.className = 'circuit-grid';
    grid.style.gridTemplateColumns =
      'auto repeat(' + Math.max(ops.length, 1) + ', minmax(64px, 1fr))';

    // Header row: step numbers
    grid.appendChild(document.createElement('div'));
    if (!ops.length) {
      const h = document.createElement('div');
      h.className = 'circuit-head';
      h.textContent = 'no steps yet';
      grid.appendChild(h);
    } else {
      ops.forEach((_, i) => {
        const h = document.createElement('div');
        h.className = 'circuit-head';
        h.textContent = 'step ' + (i + 1);
        grid.appendChild(h);
      });
    }

    for (let q = 0; q < n; q++) {
      const label = document.createElement('div');
      label.className = 'qubit-label';
      label.innerHTML = 'Coin ' + q + '<small>q' + q + ' starts 0</small>';
      grid.appendChild(label);

      if (!ops.length) {
        const cell = document.createElement('div');
        cell.className = 'wire-cell empty-note';
        cell.textContent = q === 0
          ? 'Tap an example above, or add a gate — try H on coin 0.' : '';
        grid.appendChild(cell);
        continue;
      }

      ops.forEach((op) => {
        const cell = document.createElement('div');
        cell.className = 'wire-cell';
        const involved = op.targets.concat(op.controls);
        if (involved.length > 1 && q >= Math.min(...involved) && q <= Math.max(...involved)) {
          // Vertical link line between the two coins of a two-qubit gate.
          const line = document.createElement('div');
          line.className = 'connector';
          const top = q === Math.min(...involved);
          const bottom = q === Math.max(...involved);
          line.style.top = top ? '50%' : '0';
          line.style.bottom = bottom ? '50%' : '0';
          cell.appendChild(line);
        }
        if (op.controls.includes(q)) {
          const dot = document.createElement('div');
          dot.className = 'control-dot';
          dot.title = 'Control: gate acts only if this coin is 1';
          cell.appendChild(dot);
        } else if (op.targets.includes(q)) {
          if (op.gate === 'SWAP') {
            const x = document.createElement('div');
            x.className = 'swap-mark';
            x.textContent = '✕';
            x.title = 'SWAP: coins exchange places';
            cell.appendChild(x);
          } else {
            const box = document.createElement('div');
            box.className = 'gate-box ' + (GATE_INFO[op.gate] ? GATE_INFO[op.gate].cls : '');
            box.textContent = op.gate;
            box.title = GATE_INFO[op.gate] ? GATE_INFO[op.gate].tip : op.gate;
            cell.appendChild(box);
          }
        }
        grid.appendChild(cell);
      });
    }
    view.appendChild(grid);

    // Step list with plain-words meaning + remove buttons
    const list = $('stepList');
    list.innerHTML = '';
    ops.forEach((op, i) => {
      const li = document.createElement('li');
      const text = document.createElement('span');
      text.className = 'step-text';
      text.innerHTML = '<strong></strong><small></small>';
      text.querySelector('strong').textContent = opLabel(op);
      text.querySelector('small').textContent = 'In simple words: it ' + opPlain(op) + '.';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = '✕ Remove';
      btn.setAttribute('aria-label', 'Remove step ' + (i + 1) + ': ' + opLabel(op));
      btn.onclick = () => { circuit.operations.splice(i, 1); activePreset = ''; render(); };
      li.appendChild(text);
      li.appendChild(btn);
      list.appendChild(li);
    });
  }

  /* ---------- Big animated bars ---------- */
  function barChart(el, entries, valueText) {
    el.innerHTML = '';
    const max = Math.max(...entries.map(([, f]) => f), 0);
    const fills = [];
    for (const [label, frac] of entries) {
      const row = document.createElement('div');
      row.className = 'bar-row' + (frac === max && max > 0 ? ' is-max' : '')
        + (frac === 0 ? ' is-zero' : '');
      row.innerHTML =
        '<span class="bar-label"></span>' +
        '<div class="bar-track"><div class="bar-fill"></div></div>' +
        '<span class="bar-value"></span>';
      row.querySelector('.bar-label').textContent = label;
      row.querySelector('.bar-value').innerHTML = valueText(label, frac);
      el.appendChild(row);
      fills.push([row.querySelector('.bar-fill'), frac]);
    }
    // Animate from 0 to final width.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      for (const [fill, frac] of fills)
        fill.style.width = (frac * 100).toFixed(2) + '%';
    }));
  }

  function probSummaryText(labels, probs) {
    const ranked = labels.map((l, i) => [l, probs[i]])
      .filter(([, p]) => p > 0.0005)
      .sort((a, b) => b[1] - a[1]);
    if (!ranked.length) return '';
    if (ranked.length === 1)
      return '✅ Sure answer: ' + ranked[0][0] + ' — ' + pct(ranked[0][1]) +
        '. The coins are not really spinning any more.';
    const top = ranked.slice(0, 3)
      .map(([l, p]) => l + ' (' + pct(p) + ')').join(', ');
    const impossible = labels.length - ranked.length;
    return '🎲 Likely answers: ' + top + '.' +
      (impossible > 0
        ? ' ' + impossible + ' answer' + (impossible > 1 ? 's are' : ' is') +
          ' impossible (0%) — that is the quantum effect.'
        : '');
  }

  /* ---------- Per-qubit coin cards ---------- */
  function drawQubitCards() {
    const wrap = $('blochCards');
    wrap.innerHTML = '';
    const fills = [];
    for (const b of circuit.blochVectors()) {
      const card = document.createElement('div');
      card.className = 'qubit-card';
      const spinning = b.p0 > 0.02 && b.p0 < 0.98;
      const linked = b.length < 0.98;
      const word = !spinning
        ? (b.p0 >= 0.98 ? 'Still coin: answer 0' : 'Still coin: answer 1')
        : linked ? 'Linked coin: no answer alone' : 'Spinning coin: 0 and 1 together';
      const note = linked && spinning
        ? 'It is entangled — measure it and its partner is decided too.'
        : spinning
          ? 'Measure it and chance picks 0 or 1.'
          : 'Measuring always gives the same answer.';
      card.innerHTML =
        '<h4>Coin ' + b.qubit + ' <span style="color:var(--faint)">(q' + b.qubit + ')</span></h4>' +
        '<div class="mini-coin-wrap"><div class="mini-coin' + (spinning ? ' spinning' : '') + '"' +
        (spinning ? '' : ' style="transform:rotateY(' + (b.p0 >= 0.5 ? 0 : 180) + 'deg)"') + '>' +
        '<div class="coin-face coin-front">0</div>' +
        '<div class="coin-face coin-back">1</div></div></div>' +
        '<p class="state-word"></p><p class="state-note"></p>' +
        '<div class="mini-bars">' +
        '<div class="mini-bar"><span>0</span><div class="mini-track"><div class="mini-fill p0"></div></div><span>' + pct(b.p0) + '</span></div>' +
        '<div class="mini-bar"><span>1</span><div class="mini-track"><div class="mini-fill p1"></div></div><span>' + pct(b.p1) + '</span></div>' +
        '</div>';
      card.querySelector('.state-word').textContent = word;
      card.querySelector('.state-note').textContent = note;
      wrap.appendChild(card);
      fills.push([card.querySelector('.mini-fill.p0'), b.p0]);
      fills.push([card.querySelector('.mini-fill.p1'), b.p1]);
    }
    requestAnimationFrame(() => requestAnimationFrame(() => {
      for (const [fill, frac] of fills)
        fill.style.width = (frac * 100).toFixed(2) + '%';
    }));
  }

  function render() {
    $('numQubits').value = circuit.numQubits;
    fillQubitSelects();
    updateGateControls();
    drawCircuit();
    document.querySelectorAll('.preset-chip').forEach((chip) => {
      const on = chip.dataset.preset === activePreset;
      chip.classList.toggle('active', on);
      chip.setAttribute('aria-pressed', String(on));
    });

    const labels = circuit.basisLabels(), probs = circuit.probabilities();
    $('probSummary').textContent = probSummaryText(labels, probs);
    barChart($('probChart'), labels.map((l, i) => [l, probs[i]]),
      (l, p) => pct(p));

    const state = circuit.stateVector();
    $('stateTable').innerHTML =
      '<table><tr><th>Answer</th><th>Amplitude</th><th>Probability</th></tr>' +
      labels.map((l, i) =>
        `<tr><td>${l}</td><td>${fmtComplex(state[i])}</td><td>${fmt(probs[i])}</td></tr>`).join('') +
      '</table>';

    drawQubitCards();
    $('blochTable').innerHTML =
      '<table><tr><th>Qubit</th><th>x</th><th>y</th><th>z</th><th>|r|</th><th>P(0)</th><th>P(1)</th></tr>' +
      circuit.blochVectors().map((b) =>
        `<tr><td>q${b.qubit}</td><td>${fmt(b.x)}</td><td>${fmt(b.y)}</td><td>${fmt(b.z)}</td>` +
        `<td>${fmt(b.length)}</td><td>${fmt(b.p0)}</td><td>${fmt(b.p1)}</td></tr>`).join('') +
      '</table>';

    $('jsonBox').value = JSON.stringify(circuit.toJSON(), null, 2);
  }

  /* ---------- Actions ---------- */
  $('gate').onchange = updateGateControls;

  document.querySelectorAll('.preset-chip').forEach((chip) => {
    chip.onclick = () => {
      const name = chip.dataset.preset;
      $('measureChart').innerHTML = '';
      $('measureSummary').textContent = '';
      $('status').textContent = '';
      if (name === 'empty') {
        circuit = new QuantumCircuit(Number($('numQubits').value) || 2);
        activePreset = 'empty';
        $('presetInfo').textContent =
          'Empty circuit: all coins show 0. Add gate H on coin 0 to start it spinning.';
      } else {
        circuit = loadPreset(name);
        activePreset = name;
        $('presetInfo').textContent =
          PRESETS[name].label + ': ' + PRESETS[name].description;
      }
      render();
    };
  });

  $('numQubits').onchange = () => {
    circuit = new QuantumCircuit(Number($('numQubits').value));
    activePreset = 'empty';
    $('presetInfo').textContent =
      'New empty circuit with ' + circuit.numQubits + ' coin' +
      (circuit.numQubits > 1 ? 's' : '') + '. All start at 0.';
    $('measureChart').innerHTML = '';
    $('measureSummary').textContent = '';
    render();
  };

  $('clearCircuit').onclick = () => {
    circuit.operations = [];
    activePreset = 'empty';
    $('presetInfo').textContent = 'All gates removed. Coins are back to 0.';
    $('measureChart').innerHTML = '';
    $('measureSummary').textContent = '';
    render();
  };

  $('addGate').onclick = () => {
    const gate = $('gate').value;
    const angle = Number($('angle').value) * Math.PI / 180;
    try {
      if (gate === 'SWAP') circuit.add(gate, [Number($('target').value), Number($('second').value)]);
      else if (['CNOT', 'CZ'].includes(gate))
        circuit.add(gate, [Number($('target').value)], [Number($('control').value)]);
      else if (gate === 'CP')
        circuit.add(gate, [Number($('target').value)], [Number($('control').value)], angle);
      else if (['RX', 'RY', 'RZ'].includes(gate))
        circuit.add(gate, [Number($('target').value)], [], angle);
      else circuit.add(gate, [Number($('target').value)]);
      activePreset = '';
      $('status').textContent = '';
      render();
    } catch (e) { $('status').textContent = '⚠ ' + e.message; }
  };

  $('measure').onclick = () => {
    const shots = Math.min(100000, Math.max(1, Number($('shots').value) || 1024));
    const counts = circuit.measure(shots);
    const entries = circuit.basisLabels().map((l) => [l, (counts[l] || 0) / shots]);
    barChart($('measureChart'), entries,
      (l, f) => pct(f) + ' <small>(' + (counts[l] || 0) + '×)</small>');
    const winner = entries.slice().sort((a, b) => b[1] - a[1])[0];
    $('measureSummary').textContent =
      'In ' + shots.toLocaleString() + ' tries, ' + winner[0] + ' came most often (' +
      pct(winner[1]) + '). Press Measure again — small changes each time are normal.';
  };

  $('exportJson').onclick = () => {
    const blob = new Blob([JSON.stringify(circuit.toJSON(), null, 2)],
      { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'quantum-circuit.json';
    a.click();
    URL.revokeObjectURL(a.href);
    $('status').textContent = 'Downloaded quantum-circuit.json';
  };
  $('copyJson').onclick = async () => {
    try { await navigator.clipboard.writeText($('jsonBox').value);
      $('status').textContent = 'Copied. Paste it anywhere to save or share.';
    } catch { $('jsonBox').select(); $('status').textContent = 'Select the box text and copy manually.'; }
  };
  $('importJson').onclick = () => {
    try {
      circuit = QuantumCircuit.fromJSON($('jsonBox').value);
      activePreset = '';
      $('presetInfo').textContent = 'Loaded your saved circuit with ' + circuit.numQubits + ' coins.';
      $('status').textContent = '';
      $('measureChart').innerHTML = '';
      $('measureSummary').textContent = '';
      render();
    } catch (e) { $('status').textContent = '⚠ Could not load: ' + e.message; }
  };

  buildGateChips();
  $('presetInfo').textContent = PRESETS.bell.label + ': ' + PRESETS.bell.description;
  render();
})();
