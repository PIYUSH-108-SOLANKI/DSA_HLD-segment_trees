const get = (id) => document.getElementById(id);
const teachingQuery = {
  labels: ['Y', 'X', 'Y', 'X', 'Y', 'Y', 'X', 'Y'],
  edges: [[1, 2], [2, 3], [3, 4], [4, 5], [2, 6], [6, 7], [7, 8]],
  start: 1,
  end: 8,
  label: 'X',
};

function queryPayload(model) {
  return {
    labels: (model.labels ?? model.nodes.map(({ label }) => label)).join('\n'),
    edges: model.edges.map((edge) => edge.join(' ')).join('\n'),
    start: model.start,
    end: model.end,
    label: model.label,
  };
}

async function sendQuery(path, model) {
  const response = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(queryPayload(model)),
  });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error);
  return body;
}

function getChainConstruction(tree) {
  const children = Array.from({ length: tree.parents.length + 1 }, () => []);
  for (const [index, parent] of tree.parents.entries()) {
    if (parent) children[parent].push(index + 1);
  }

  const sizes = [];
  const layers = [];
  function measure(node) {
    const childLayers = children[node].map(measure);
    const layer = Math.max(-1, ...childLayers) + 1;
    sizes[node] = 1 + children[node].reduce((sum, child) => sum + sizes[child], 0);
    (layers[layer] ??= []).push(node);
    return layer;
  }
  measure(1);

  const chains = [];
  for (const node of tree.base_order) {
    if (tree.heads[node - 1] === node) chains.push([]);
    chains.at(-1).push(node);
  }
  return { children, sizes, layers, chains };
}

function makeWalkthrough(tree, result) {
  const pathRanges = result.ranges;
  const levels = result.trace.segment_levels;
  const inRange = ({ left, right }) => tree.base_order.slice(left, right + 1);
  const phaseCaption = {
    tree: 'Choose endpoints', hld: 'Heavy-light decomposition', segment: 'Segment tree',
  };
  const steps = [];
  function add(phase, detail) {
    steps.push({
      phase, phaseCaption: phaseCaption[phase], showChains: phase === 'segment',
      filledPositions: phase === 'segment' ? tree.base_order.length : 0,
      rangeCaption: 'Path ranges', rangeValues: [], treeAlt: 'Rooted tree with eight labeled nodes',
      ...detail,
    });
  }

  add('tree', {
    title: 'Count X on the path from A to H',
    detail: 'A and H are the endpoints. Both are included when the engine counts the requested label.',
    pointers: [teachingQuery.start, teachingQuery.end],
    treeAlt: 'A is the start, and H is the end. They are highlighted in the tree.',
    rangeCaption: 'Selected endpoints',
    rangeValues: [{ text: 'A → H', state: 'active' }],
    rangeDetail: 'We’ll build the HLD array before assigning these nodes their positions.',
  });

  const { children, sizes, layers, chains } = getChainConstruction(tree);
  const visibleSizes = [];
  for (const [layer, nodes] of layers.entries()) {
    const leafLayer = layer === 0;
    const node = nodes[0];
    const names = nodes.map(nodeName).join(' and ');
    const terms = ['1', ...children[node].map((child) => `size(${nodeName(child)})`)];
    const values = [1, ...children[node].map((child) => sizes[child])];
    visibleSizes.push(...nodes);
    const sizeBadges = Object.fromEntries(visibleSizes.map((id) => [id, sizes[id]]));
    add('hld', {
      title: leafLayer ? 'Give every leaf a subtree size of 1' : `Compute the subtree size of ${names}`,
      detail: leafLayer ? `${names} each contain just one node.` : 'Count the node itself, then add the subtree sizes of its children.',
      rangeCaption: 'Subtree sizes',
      rangeValues: nodes.map((id) => ({ text: `${nodeName(id)} = ${sizes[id]}`, state: 'active' })),
      rangeDetail: 'The number beside each node counts all the nodes in its subtree, including itself.',
      equation: leafLayer ? `size(${nodeName(node)}) = 1` : `size(${nodeName(node)}) = ${terms.join(' + ')} = ${values.join(' + ')} = ${sizes[node]}`,
      sizeBadges,
      sizingNodes: nodes,
      treeAlt: `Computed subtree sizes. ${visibleSizes.map((id) => `${nodeName(id)}: ${sizes[id]}`).join(', ')}.`,
    });
  }

  const branch = children.findIndex((nodes) => nodes.length > 1);
  const heavy = children[branch].find((node) => tree.heads[node - 1] === tree.heads[branch - 1]);
  const light = children[branch].find((node) => node !== heavy);
  const allBadges = Object.fromEntries(visibleSizes.map((id) => [id, sizes[id]]));
  add('hld', {
    title: 'Choose the heavy child at each branch',
    detail: `Pick the child with the largest subtree. At ${nodeName(branch)}, ${nodeName(heavy)} and ${nodeName(light)} tie, so the lower ID ${nodeName(heavy)} wins.`,
    showChains: true,
    sizeBadges: allBadges,
    heavyEdges: true,
    rangeCaption: 'Heavy-child choice',
    rangeValues: [{ text: `${nodeName(branch)} → ${nodeName(heavy)} · heavy`, state: 'active' }, { text: `${nodeName(branch)} → ${nodeName(light)} · light`, state: 'saved' }],
    rangeDetail: 'Heavy edges stay within a chain. A light edge begins a new chain.',
    treeAlt: `Purple edges show the heavy children. ${nodeName(heavy)} and ${nodeName(light)} each have subtree size ${sizes[heavy]}.`,
  });

  let filledPositions = 0;
  const assignedRanges = [];
  for (const chain of chains) {
    const left = filledPositions;
    filledPositions += chain.length;
    const range = rangeLabel({ left, right: filledPositions - 1 });
    add('hld', {
      title: left === 0 ? 'Write the first chain into the array' : 'Start the next chain after it',
      detail: `Write ${chain.map(nodeName).join(' → ')} in order, starting at position ${left}.`,
      showChains: true,
      filledPositions,
      treeActive: chain,
      treeSaved: tree.base_order.slice(0, left),
      treeAlt: `Nodes ${chain.map(nodeName).join(', ')} are written to array positions ${left} to ${filledPositions - 1}.`,
      rangeCaption: 'Assigned chain ranges',
      rangeValues: [...assignedRanges, { text: range, state: 'active' }],
      rangeDetail: 'Following the heavy child keeps every node of a chain in consecutive positions.',
    });
    assignedRanges.push({ text: range, state: 'saved' });
  }

  const savedPieces = [];
  for (const chain of result.trace.chains) {
    const current = inRange(chain);
    const [start, end] = chain.endpoints;
    const fromStart = chain.side === 'start';
    const pointer = fromStart ? 'Start' : 'End';
    const head = chain.heads[fromStart ? 0 : 1];
    const endpoint = fromStart ? start : end;
    const pastRanges = savedPieces.map((range) => ({ text: rangeLabel(range), state: 'saved' }));
    add('hld', {
      title: `Save range ${rangeLabel(chain)}`,
      detail: chain.side
        ? `${nodeName(head)}’s chain head is ${chain.depths[0] === chain.depths[1] ? 'tied in depth' : 'deeper'}. Save the piece from ${nodeName(endpoint)} up to ${nodeName(head)}.`
        : `Both pointers are on one chain. Save the piece between ${nodeName(start)} and ${nodeName(end)}.`,
      pointers: chain.endpoints,
      showChains: true,
      filledPositions,
      treeActive: current,
      treeSaved: savedPieces.flatMap(inRange),
      treeAlt: `Selected tree nodes ${current.map(nodeName).join(', ')}`,
      rangeValues: [...pastRanges, { text: rangeLabel(chain), state: 'active' }],
      rangeDetail: `This range contains ${current.map(nodeName).join(', ')}.`,
    });
    savedPieces.push(chain);
    if (chain.side) {
      add('hld', {
        title: `Move the ${pointer.toLowerCase()} pointer to ${nodeName(chain.jump)}`,
        detail: `Cross the light edge from the chain head ${nodeName(head)} to its parent ${nodeName(chain.jump)}.`,
        pointers: fromStart ? [chain.jump, end] : [start, chain.jump],
        showChains: true,
        filledPositions,
        jump: [head, chain.jump],
        treeSaved: savedPieces.flatMap(inRange),
        treeAlt: `The highlighted light edge connects ${nodeName(head)} to its parent ${nodeName(chain.jump)}.`,
        rangeValues: savedPieces.map((range) => ({ text: rangeLabel(range), state: 'saved' })),
        rangeDetail: 'The saved range stays in the answer while the pointer moves up.',
      });
    }
  }

  const savedRanges = pathRanges.map((range) => ({ text: rangeLabel(range), state: 'saved' }));
  for (let level = 1; level <= levels.length; level++) {
    const blocks = levels.at(-level);
    const first = blocks[0];
    const root = level === levels.length;
    add('segment', {
      title: level === 1 ? 'Build one leaf per array position'
        : root ? 'Merge the two halves at the root' : `Merge blocks of ${first.right - first.left + 1} positions`,
      detail: level === 1
        ? 'Each leaf stores 1 for its own label. For X, a leaf with label Y shows 0.'
        : `${rangeLabel(first)} stores ${first.count} for X, the sum of its two child counts.`,
      visibleLevels: level, buildLevel: true,
      treeSaved: result.path,
      rangeValues: savedRanges,
      rangeDetail: 'These are the only array ranges the path query will count.',
    });
  }

  const countedBlocks = [];
  let total = 0;
  for (const [rangeIndex, iterations] of result.trace.ranges.entries()) {
    const requested = pathRanges[rangeIndex];
    for (const { blocks } of iterations) {
      if (!blocks.length) continue;
      const added = blocks.reduce((sum, block) => sum + block.count, 0);
      total += added;
      add('segment', {
        title: `Read ${blocks.map(rangeLabel).join(' and ')}`,
        detail: `Use the stored count for each highlighted block inside ${rangeLabel(requested)}. This adds ${added} to the running total.`,
        visibleLevels: levels.length,
        activeBlocks: blocks,
        savedBlocks: [...countedBlocks],
        treeActive: blocks.flatMap(inRange),
        treeSaved: result.path,
        treeAlt: `Highlighted segment blocks cover nodes ${blocks.flatMap(inRange).map(nodeName).join(', ')}`,
        rangeValues: pathRanges.map((range) => ({ text: rangeLabel(range), state: range === requested ? 'active' : 'saved' })),
        rangeDetail: `Running count · ${total}`,
      });
      countedBlocks.push(...blocks);
    }
  }
  add('segment', {
    title: `${result.count} matches for X`,
    detail: `The two path ranges contribute ${pathRanges.map(({ count }) => count).join(' + ')}. The matches are ${result.matches.map(nodeName).join(' and ')}.`,
    visibleLevels: levels.length,
    savedBlocks: countedBlocks,
    treeSaved: result.path,
    matches: result.matches,
    treeAlt: `The finished tree path. The matching nodes are ${result.matches.map(nodeName).join(' and ')}.`,
    rangeValues: savedRanges,
    rangeDetail: `Final count · ${result.count}`,
  });
  return steps;
}

function createArrayCells(tree) {
  const cells = tree.base_order.map((node, index) => {
    const item = document.createElement('li');
    const position = document.createElement('small');
    position.className = 'array-index';
    position.textContent = index;
    const cell = document.createElement('div');
    cell.className = 'array-cell';
    const letter = document.createElement('span');
    letter.className = 'array-id';
    const label = document.createElement('span');
    label.className = 'array-label';
    cell.append(letter, label);
    item.append(position, cell);
    return { node, item, cell, letter, label, shown: false, animation: null };
  });
  get('array-track').replaceChildren(...cells.map(({ item }) => item));
  return cells;
}

function renderArray(cells, tree, step, animate) {
  const active = new Set(step.treeActive ?? []);
  const saved = new Set(step.treeSaved ?? []);
  let revealed = 0;
  for (const [index, slot] of cells.entries()) {
    const { node, item, cell, letter, label } = slot;
    const pointer = step.pointers?.includes(node);
    const shown = index < step.filledPositions;
    letter.textContent = shown ? nodeName(node) : '–';
    label.textContent = shown ? tree.labels[node - 1] : '·';
    item.classList.toggle('unrevealed', !shown);
    item.classList.toggle('first-chain', shown && tree.heads[node - 1] === 1);
    item.classList.toggle('second-chain', shown && tree.heads[node - 1] !== 1);
    item.classList.toggle('active', shown && (active.has(node) || pointer));
    item.classList.toggle('saved', shown && saved.has(node) && !active.has(node) && !pointer);
    if (animate && shown && !slot.shown) {
      slot.animation = cell.animate(
        [{ opacity: .2, transform: 'translateY(-5px)' }, { opacity: 1, transform: 'translateY(0)' }],
        { duration: 300, delay: revealed++ * 54, easing: 'ease-out', fill: 'backwards' },
      );
    } else if (!shown) {
      slot.animation?.cancel();
    }
    slot.shown = shown;
  }
}

async function startWalkthrough() {
  let tree, result;
  try {
    [tree, result] = await Promise.all([
      sendQuery('/api/tree', teachingQuery),
      sendQuery('/api/query', teachingQuery),
    ]);
  } catch (error) {
    const message = get('walkthrough-error');
    message.textContent = `Could not load the walkthrough. ${error.message}`;
    message.hidden = false;
    return;
  }
  const steps = makeWalkthrough(tree, result);
  const arrayCells = createArrayCells(tree);
  const phaseButtons = [...document.querySelectorAll('[data-phase]')];
  const slider = get('step-slider');
  const previous = get('previous-step');
  const next = get('next-step');
  const playPause = get('play-toggle');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let stepIndex = 0;
  let playing = !reducedMotion.matches;
  let visible = true;
  let timer;
  let previousIndex = null;
  let captionAnimation;

  function schedule() {
    clearTimeout(timer);
    if (playing && visible && !document.hidden) {
      timer = setTimeout(() => {
        stepIndex = (stepIndex + 1) % steps.length;
        render();
      }, stepIndex === 0 || stepIndex === steps.length - 1 ? 5400 : 3800);
    }
  }

  function render() {
    const step = steps[stepIndex];
    const animate = !reducedMotion.matches && previousIndex !== null && stepIndex !== previousIndex;
    const status = `Step ${stepIndex + 1} of ${steps.length}`;
    get('step-caption').setAttribute('aria-live', playing ? 'off' : 'polite');
    get('step-number').textContent = status;
    get('step-phase').textContent = step.phaseCaption;
    get('step-title').textContent = step.title;
    get('step-detail').textContent = step.detail;
    get('range-caption').textContent = step.rangeCaption;
    get('range-detail').textContent = step.rangeDetail;
    get('build-rule').hidden = !step.equation;
    get('build-equation').textContent = step.equation ?? '';
    const tokens = step.rangeValues.map(({ text, state }) => {
      const token = document.createElement('span');
      token.className = `range-token ${state}`;
      token.textContent = text;
      return token;
    });
    get('range-list').replaceChildren(...tokens);
    drawTeachingTree(get('tree-graphic'), tree, step);
    renderArray(arrayCells, tree, step, animate);
    get('segment-view').hidden = !step.visibleLevels;
    if (step.visibleLevels) drawTeachingSegments(get('segment-graphic'), result.trace.segment_levels, step);

    for (const button of phaseButtons) button.setAttribute('aria-pressed', String(button.dataset.phase === step.phase));
    previous.disabled = stepIndex === 0;
    next.disabled = stepIndex === steps.length - 1;
    slider.value = stepIndex;
    slider.setAttribute('aria-valuetext', `${status} · ${step.title}`);
    playPause.textContent = playing ? 'Pause' : 'Play';
    if (animate) {
      captionAnimation?.cancel();
      captionAnimation = get('step-caption').animate(
        [{ opacity: .65, transform: 'translateY(2px)' }, { opacity: 1, transform: 'translateY(0)' }],
        { duration: 230, easing: 'ease-out' },
      );
    }
    previousIndex = stepIndex;
    schedule();
  }

  function jump(index) {
    playing = false;
    stepIndex = Math.max(0, Math.min(steps.length - 1, index));
    render();
  }

  for (const button of phaseButtons) {
    button.disabled = false;
    button.addEventListener('click', () => jump(steps.findIndex(({ phase }) => phase === button.dataset.phase)));
  }
  slider.disabled = false;
  slider.max = steps.length - 1;
  slider.addEventListener('input', () => jump(Number(slider.value)));
  previous.addEventListener('click', () => jump(stepIndex - 1));
  next.addEventListener('click', () => jump(stepIndex + 1));
  playPause.disabled = false;
  playPause.addEventListener('click', () => {
    playing = !playing;
    if (playing && stepIndex === steps.length - 1) stepIndex = 0;
    render();
  });
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    schedule();
  }, { threshold: .25 }).observe(get('walkthrough'));
  document.addEventListener('visibilitychange', schedule);
  render();
}

const feeder = {
  title: 'Switches on a feeder path',
  location: 'Electrical distribution · illustrative feeder',
  query: 'How many switches are on the path from the substation to Load A?',
  countLabel: 'switches on the path',
  note: 'This radial feeder models one connection path between equipment. The switch on the second branch is outside the selected path.',
  label: 'Switch',
  start: 1,
  end: 5,
  nodes: [
    { name: 'Substation', label: 'Substation', point: [.07, .29] },
    { name: 'Feeder switch S1', short: 'Switch S1', label: 'Switch', point: [.28, .29] },
    { name: 'Feeder junction', short: 'Junction', label: 'Junction', point: [.51, .29] },
    { name: 'Section switch S2', short: 'Switch S2', label: 'Switch', point: [.70, .29] },
    { name: 'Load A', label: 'Load', point: [.94, .29] },
    { name: 'Branch switch S3', short: 'Switch S3', label: 'Switch', point: [.51, .72] },
    { name: 'Load B', label: 'Load', point: [.82, .72] },
  ],
  edges: [[1, 2], [2, 3], [3, 4], [4, 5], [3, 6], [6, 7]],
};

function startCaseCarousel() {
  const canvas = get('case-map');
  const markers = get('map-markers');
  const credit = get('case-credit');
  const view = { zoom: 1 };
  const results = new Map();
  let caseIndex = 0;
  let selectedNode = null;
  let mapData = null;
  const street = {
    title: 'Petrol pumps along a route',
    location: 'Mysuru Road · Bengaluru',
    query: 'How many petrol pumps are on the selected westbound segment?',
    countLabel: 'petrol pumps on the path',
    note: 'Street geometry and pump locations are mapped. The count uses the selected stops in this example tree.',
    label: 'Petrol pump',
    nodes: [],
  };
  const scenes = [street, feeder];

  function refreshSelection() {
    for (const button of get('case-nodes').querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(Number(button.dataset.node) === selectedNode));
    }
    for (const button of markers.querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(Number(button.dataset.node) === selectedNode));
    }
  }

  function drawCase() {
    const scene = scenes[caseIndex];
    const result = results.get(caseIndex);
    const project = caseIndex === 0
      ? mapData && drawStreetMap(canvas, mapData, scene, result, view)
      : drawFeeder(canvas, scene, result);
    canvas.setAttribute('aria-label', caseIndex === 0
      ? 'Street map of Mysuru Road in Bengaluru with the westbound route and mapped petrol pumps.'
      : 'Radial electrical feeder diagram showing the path from the substation to Load A.');
    if (!project) {
      markers.replaceChildren();
      return;
    }
    const path = new Set(result?.path ?? []);
    const matches = new Set(result?.matches ?? []);
    const markerNodes = scene.nodes.map((node, index) => {
      const id = index + 1;
      const isTarget = node.label === scene.label;
      const isEndpoint = id === scene.start || id === scene.end;
      if (!isTarget && !isEndpoint && caseIndex === 0) return null;
      const [x, y] = project(node.point);
      if (x < 14 || x > canvas.clientWidth - 14 || y < 14 || y > canvas.clientHeight - 14) return null;
      const marker = document.createElement(isTarget ? 'button' : 'span');
      marker.className = `map-marker ${isTarget ? 'station' : ''} ${matches.has(id) ? 'match' : !path.has(id) ? 'off-route' : ''}`;
      marker.style.left = `${x}px`;
      marker.style.top = `${y}px`;
      marker.textContent = isEndpoint ? (id === scene.start ? 'A' : 'B') : id;
      if (isTarget) {
        marker.type = 'button';
        marker.dataset.node = id;
        marker.setAttribute('aria-label', `${node.name}, ${matches.has(id) ? 'on the path' : 'outside the path'}`);
        marker.title = node.name;
        marker.addEventListener('click', () => {
          selectedNode = selectedNode === id ? null : id;
          refreshSelection();
        });
      } else {
        marker.setAttribute('aria-hidden', 'true');
      }
      return marker;
    }).filter(Boolean);
    markers.replaceChildren(...markerNodes);
    refreshSelection();
  }

  function renderCase() {
    const scene = scenes[caseIndex];
    const result = results.get(caseIndex);
    const matches = new Set(result?.matches ?? []);
    get('case-location').textContent = scene.location;
    get('use-case-title').textContent = scene.title;
    get('case-query').textContent = scene.query;
    get('case-count').textContent = result?.count ?? '–';
    get('case-count-label').textContent = scene.countLabel;
    get('case-note').textContent = scene.note;
    get('case-position').textContent = `${caseIndex + 1} / ${scenes.length}`;
    get('map-controls').hidden = caseIndex !== 0;
    get('case-error').hidden = !scene.error;
    get('case-error').textContent = scene.error ?? '';
    const listed = scene.nodes.flatMap((node, index) => {
      if (node.label !== scene.label) return [];
      const id = index + 1;
      const item = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.node = id;
      const label = document.createElement('span');
      label.textContent = id;
      const state = document.createElement('span');
      state.className = 'station-state';
      state.textContent = result ? matches.has(id) ? 'On path' : 'Outside path' : 'Checking';
      button.append(label, document.createTextNode(node.name), state);
      button.addEventListener('click', () => {
        selectedNode = selectedNode === id ? null : id;
        refreshSelection();
      });
      item.append(button);
      return item;
    });
    get('case-nodes').replaceChildren(...listed);
    const source = document.createElement('a');
    source.href = caseIndex === 0 ? 'https://www.openstreetmap.org/copyright'
      : 'https://www.nrel.gov/docs/fy24osti/87916.pdf#page=14';
    source.textContent = caseIndex === 0 ? '© OpenStreetMap contributors · ODbL' : 'Radial feeder reference · NREL';
    credit.replaceChildren(source);
    drawCase();
  }

  function switchCase(offset) {
    caseIndex = (caseIndex + offset + scenes.length) % scenes.length;
    selectedNode = null;
    renderCase();
  }

  get('previous-case').addEventListener('click', () => switchCase(-1));
  get('next-case').addEventListener('click', () => switchCase(1));
  get('zoom-in').addEventListener('click', () => { view.zoom = Math.min(2.5, view.zoom * 1.25); drawCase(); });
  get('zoom-out').addEventListener('click', () => { view.zoom = Math.max(.7, view.zoom / 1.25); drawCase(); });
  get('zoom-reset').addEventListener('click', () => { view.zoom = 1; drawCase(); });
  new ResizeObserver(drawCase).observe(canvas);
  renderCase();

  async function loadScene(index) {
    const scene = scenes[index];
    try {
      if (index === 0) {
        const response = await fetch('/static/kengeri-map.json');
        if (!response.ok) throw new Error('Street map data could not be loaded.');
        mapData = await response.json();
        Object.assign(scene, mapData.scene);
      }
      results.set(index, await sendQuery('/api/query', scene));
    } catch (error) {
      scene.error = error.message;
    }
    if (index === caseIndex) renderCase();
  }

  loadScene(0);
  loadScene(1);
}

startWalkthrough();
startCaseCarousel();
