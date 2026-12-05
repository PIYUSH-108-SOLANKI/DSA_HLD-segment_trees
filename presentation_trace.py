"""Format the engine's chain pieces and segment blocks for the browser."""


def describe_query(engine, start, end, label):
    path = []
    ranges = []
    range_steps = []
    for interval in engine.path_intervals(start, end):
        nodes = engine.base_order[interval.left : interval.right + 1]
        if interval.reverse:
            nodes.reverse()
        path.extend(nodes)
        steps = describe_range(engine.segment_tree, interval.left, interval.right, label)
        range_steps.append(steps)
        ranges.append({
            "left": interval.left,
            "right": interval.right,
            "nodes": nodes,
            "count": steps[-1]["subtotal"],
        })

    return {
        "count": sum(item["count"] for item in ranges),
        "path": path,
        "matches": [node for node in path if engine.labels[node - 1] == label],
        "ranges": ranges,
        "trace": {
            "chains": describe_chain_jumps(engine, start, end),
            "ranges": range_steps,
            "segment_levels": describe_segment_tree(engine.segment_tree, label),
        },
    }


def describe_chain_jumps(engine, start, end):
    steps = []
    for interval, side in engine.iter_path_pieces(start, end):
        start_head = engine.head[start]
        end_head = engine.head[end]
        jump = None
        if side == "start":
            jump = engine.parent[start_head]
        elif side == "end":
            jump = engine.parent[end_head]
        steps.append({
            "endpoints": [start, end],
            "heads": [start_head, end_head],
            "depths": [engine.depth[start_head], engine.depth[end_head]],
            "left": interval.left,
            "right": interval.right,
            "side": side,
            "jump": jump,
        })
        if side == "start":
            start = jump
        elif side == "end":
            end = jump
    return steps


def describe_range(segment_tree, left, right, label):
    blocks_by_span = {}
    for node in segment_tree.iter_blocks(left, right):
        depth = node.bit_length() - 1
        span = segment_tree.leaf_count >> depth
        block = describe_block(segment_tree, node, span, label)
        blocks_by_span.setdefault(span, []).append(block)

    steps = []
    subtotal = 0
    span = 1
    while True:
        # Smaller blocks already handled both ends. Keep only whole blocks at this level.
        first = ((left + span - 1) // span) * span
        last = ((right + 1) // span) * span - 1
        if first > last:
            return steps
        blocks = blocks_by_span.get(span, [])
        subtotal += sum(block["count"] for block in blocks)
        steps.append({"span": span, "window": [first, last], "blocks": blocks, "subtotal": subtotal})
        span *= 2


def describe_segment_tree(segment_tree, label):
    levels = []
    first = 1
    while first <= segment_tree.leaf_count:
        span = segment_tree.leaf_count // first
        levels.append([
            describe_block(segment_tree, node, span, label)
            for node in range(first, 2 * first)
        ])
        first *= 2
    return levels


def describe_block(segment_tree, node, span, label):
    left = node * span - segment_tree.leaf_count
    return {"left": left, "right": left + span - 1, "count": segment_tree.frequencies[node][label]}
