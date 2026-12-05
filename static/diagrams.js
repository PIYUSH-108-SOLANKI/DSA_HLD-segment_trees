const svgNamespace = 'http://www.w3.org/2000/svg';

function svgElement(tag, attributes = {}, content) {
  const element = document.createElementNS(svgNamespace, tag);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
  if (content !== undefined) element.textContent = content;
  return element;
}

function nodeName(node) {
  return String.fromCharCode(64 + node);
}

const teachingTrees = new WeakMap();

function makeTeachingTree(container, tree) {
  const positions = [null, [166, 34], [166, 92], [108, 151], [108, 209], [108, 268], [252, 151], [252, 209], [252, 268]];
  const svg = svgElement('svg', { viewBox: '0 0 360 300', role: 'img' });
  const edges = tree.parents.flatMap((parent, index) => {
    if (!parent) return [];
    const node = index + 1;
    const [x1, y1] = positions[parent];
    const [x2, y2] = positions[node];
    const light = tree.heads[parent - 1] !== tree.heads[index];
    const element = svgElement('line', { x1, y1, x2, y2, class: 'graph-edge' });
    svg.append(element);
    return [{ element, node, parent, light }];
  });
  const nodes = tree.labels.map((label, index) => {
    const node = index + 1;
    const [x, y] = positions[node];
    const group = svgElement('g', { transform: `translate(${x} ${y})`, class: 'graph-node' });
    const badge = svgElement('g', { transform: 'translate(28 -16)', class: 'size-badge' });
    const sizeText = svgElement('text', { y: 4 });
    badge.append(svgElement('circle', { r: 10 }), sizeText);
    const tag = svgElement('text', { x: x < 180 ? -55 : 55, y: 4, class: 'graph-tag' });
    group.append(
      svgElement('circle', { cy: 3, r: 23, class: 'node-shadow' }),
      svgElement('circle', { r: 23, class: 'node-body' }),
      svgElement('text', { y: 2, class: 'node-id' }, nodeName(node)),
      svgElement('text', { y: 16, class: 'node-label' }, label),
      badge, tag,
    );
    svg.append(group);
    return { node, group, badge, sizeText, tag };
  });
  container.replaceChildren(svg);
  return { svg, edges, nodes };
}

function drawTeachingTree(container, tree, step) {
  if (!teachingTrees.has(container)) teachingTrees.set(container, makeTeachingTree(container, tree));
  const { svg, edges, nodes } = teachingTrees.get(container);
  svg.setAttribute('aria-label', step.treeAlt);
  const active = new Set(step.treeActive ?? []);
  const saved = new Set(step.treeSaved ?? []);
  const sizing = new Set(step.sizingNodes ?? []);
  const pointers = step.pointers ?? [];
  for (const { element, node, parent, light } of edges) {
    const jumping = step.jump?.[0] === node && step.jump[1] === parent;
    const isActive = jumping || (active.has(node) && active.has(parent))
      || (sizing.has(parent) && step.sizeBadges?.[node] !== undefined);
    element.classList.toggle('light', step.showChains && light);
    element.classList.toggle('active', isActive || (step.heavyEdges && !light));
    element.classList.toggle('saved', !isActive && saved.has(node) && saved.has(parent));
  }
  for (const { node, group, badge, sizeText, tag } of nodes) {
    const isPointer = pointers.includes(node);
    const isActive = active.has(node) || isPointer || sizing.has(node);
    group.classList.toggle('match', Boolean(step.matches?.includes(node)));
    group.classList.toggle('selected', isActive);
    group.classList.toggle('saved', !isActive && saved.has(node));
    group.classList.toggle('second', step.showChains && tree.heads[node - 1] !== 1 && !isActive && !saved.has(node));
    const size = step.sizeBadges?.[node];
    if (size !== undefined) sizeText.textContent = size;
    badge.classList.toggle('visible', size !== undefined);
    badge.classList.toggle('active', sizing.has(node));
    tag.textContent = isPointer ? pointers[0] === node ? 'Start' : 'End' : '';
  }
}

const blockKey = ({ left, right }) => `${left}:${right}`;
const rangeLabel = ({ left, right }) => `[${left}, ${right}]`;

const teachingSegments = new WeakMap();

function makeTeachingSegments(container, levels) {
  const svg = svgElement('svg', { viewBox: '0 0 546 214', role: 'img' });
  const spacing = 51;
  const center = (block, level) => [(block.left + block.right + 1) * 546 / (levels.at(-1).length * 2), 26 + level * spacing];
  const links = levels.flatMap((level, depth) => {
    if (!depth) return [];
    return level.map((block, index) => {
      const [x1, y1] = center(levels[depth - 1][Math.floor(index / 2)], depth - 1);
      const [x2, y2] = center(block, depth);
      const element = svgElement('line', { x1, y1, x2, y2, class: 'graph-edge segment-mark' });
      svg.append(element);
      return { depth, element };
    });
  });
  const blocks = levels.flatMap((level, depth) => level.map((block) => {
    const [x, y] = center(block, depth);
    const group = svgElement('g', { transform: `translate(${x} ${y})`, class: 'segment-block segment-mark' });
    const bounds = block.left === block.right ? `[${block.left}]` : rangeLabel(block);
    group.append(
      svgElement('rect', { x: -27, y: -20, width: 54, height: 40, rx: 5 }),
      svgElement('text', { y: -4, class: 'block-range' }, bounds),
      svgElement('text', { y: 14, class: 'block-value' }, block.count),
    );
    svg.append(group);
    return { block, group, depth };
  }));
  container.replaceChildren(svg);
  return { svg, links, blocks };
}

function drawTeachingSegments(container, levels, step) {
  if (!teachingSegments.has(container)) teachingSegments.set(container, makeTeachingSegments(container, levels));
  const { svg, links, blocks } = teachingSegments.get(container);
  const firstLevel = levels.length - step.visibleLevels;
  const active = new Set((step.activeBlocks ?? []).map(blockKey));
  const saved = new Set((step.savedBlocks ?? []).map(blockKey));
  const descriptions = [];
  for (const { depth, element } of links) element.classList.toggle('visible', depth > firstLevel);
  for (const { block, group, depth } of blocks) {
    const visible = depth >= firstLevel;
    const key = blockKey(block);
    group.classList.toggle('visible', visible);
    group.classList.toggle('active', active.has(key) || (step.buildLevel && depth === firstLevel));
    group.classList.toggle('saved', saved.has(key) && !active.has(key));
    if (visible) descriptions.push(`${rangeLabel(block)} stores ${block.count} for X`);
  }
  svg.setAttribute('aria-label', descriptions.join('. '));
}

function canvasSetup(canvas) {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (!width || !height) return null;
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  const context = canvas.getContext('2d');
  context.scale(ratio, ratio);
  context.lineCap = 'round';
  context.lineJoin = 'round';
  return { context, width, height };
}

function lineThrough(context, points, project) {
  context.beginPath();
  points.forEach((point, index) => {
    const [x, y] = project(point);
    if (index === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  });
}

function drawStreetMap(canvas, data, scene, result, view) {
  const surface = canvasSetup(canvas);
  if (!surface) return null;
  const { context, width, height } = surface;
  const mobile = width < 761;
  const limitX = mobile ? width * .83 : width * .57;
  const limitY = mobile ? height * .36 : height * .68;
  const bounds = data.fit;
  const centerX = (bounds[0] + bounds[2]) / 2;
  const centerY = (bounds[1] + bounds[3]) / 2;
  const fitScale = Math.min(limitX / (bounds[2] - bounds[0]), limitY / (bounds[3] - bounds[1]));
  const scale = fitScale * view.zoom;
  const project = ([x, y]) => [
    (x - centerX) * scale + width * (mobile ? .50 : .67),
    (y - centerY) * scale + height * (mobile ? .295 : .50),
  ];
  context.fillStyle = '#e9eddf';
  context.fillRect(0, 0, width, height);
  for (const points of data.water) {
    lineThrough(context, points, project);
    context.closePath();
    context.fillStyle = '#c0d9dc';
    context.fill();
  }
  for (const priority of [0, 1, 2, 3]) {
    for (const [kind, points] of data.roads) {
      if (kind !== priority) continue;
      lineThrough(context, points, project);
      context.strokeStyle = ['#f6f5ea', '#faf9ef', '#d3cdb3', '#d2bb98'][kind];
      context.lineWidth = [.9, 2, 5.1, 8.2][kind];
      context.stroke();
      if (kind >= 2) {
        context.lineWidth = kind === 3 ? 5.8 : 3.2;
        context.strokeStyle = kind === 3 ? '#f1d8ab' : '#fff9df';
        context.stroke();
      }
    }
  }
  context.font = '650 12px system-ui';
  context.textAlign = 'center';
  for (const [name, point] of data.labels) {
    const [x, y] = project(point);
    const labelY = name === 'Pattanagere Metro' ? y + 19 : y;
    context.lineWidth = 4;
    context.strokeStyle = '#eef0e5';
    context.strokeText(name, x, labelY);
    context.fillStyle = '#576452';
    context.fillText(name, x, labelY);
  }

  const nodesOnPath = new Set(result?.path ?? []);
  for (const edge of scene.roads ?? []) {
    const onRoute = nodesOnPath.has(edge.from) && nodesOnPath.has(edge.to);
    lineThrough(context, edge.points, project);
    context.setLineDash(onRoute ? [] : [6, 5]);
    if (onRoute) {
      context.lineWidth = 8.5;
      context.strokeStyle = '#fffaf0';
      context.stroke();
    }
    context.lineWidth = onRoute ? 4.8 : 2.5;
    context.strokeStyle = onRoute ? '#55439e' : '#7d8293';
    context.stroke();
    context.setLineDash([]);
  }

  for (const match of result?.matches ?? []) {
    const entry = scene.roads.find((edge) => edge.to === match);
    if (!entry) continue;
    const attachment = entry.points.at(-1);
    lineThrough(context, [attachment, scene.nodes[match - 1].point], project);
    context.lineWidth = 1.5;
    context.strokeStyle = '#935f20';
    context.setLineDash([3, 4]);
    context.stroke();
    context.setLineDash([]);
  }
  return project;
}

function drawFeeder(canvas, scene, result) {
  const surface = canvasSetup(canvas);
  if (!surface) return null;
  const { context, width, height } = surface;
  const mobile = width < 761;
  const project = ([x, y]) => [
    width * (mobile ? .08 + .84 * x : .39 + .53 * x),
    height * (mobile ? .11 + .34 * y : .19 + .58 * y),
  ];
  context.fillStyle = '#e8edeb';
  context.fillRect(0, 0, width, height);
  context.strokeStyle = '#d7e0dc';
  context.lineWidth = 1;
  for (let x = 20; x < width; x += 24) {
    lineThrough(context, [[x, 0], [x, height]], (point) => point);
    context.stroke();
  }
  for (let y = 20; y < height; y += 24) {
    lineThrough(context, [[0, y], [width, y]], (point) => point);
    context.stroke();
  }
  const route = new Set(result?.path ?? []);
  for (const [first, last] of scene.edges) {
    const a = scene.nodes[first - 1].point;
    const b = scene.nodes[last - 1].point;
    const onRoute = route.has(first) && route.has(last);
    lineThrough(context, [a, [a[0], b[1]], b], project);
    context.strokeStyle = onRoute ? '#fffefa' : '#83938a';
    context.lineWidth = onRoute ? 9 : 2.5;
    context.stroke();
    if (onRoute) {
      context.strokeStyle = '#2d6e68';
      context.lineWidth = 4.8;
      context.stroke();
    }
  }
  context.textAlign = 'center';
  context.font = '650 12px system-ui';
  for (const node of scene.nodes) {
    const [x, y] = project(node.point);
    const name = mobile ? node.short || node.name : node.name;
    context.lineWidth = 4;
    context.strokeStyle = '#e8edeb';
    context.strokeText(name, x, y + 31);
    context.fillStyle = '#354b43';
    context.fillText(name, x, y + 31);
  }
  return project;
}
