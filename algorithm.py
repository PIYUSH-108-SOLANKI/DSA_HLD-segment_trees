"""Count a fixed label on a tree path using HLD and a segment tree."""

from collections import Counter
from dataclasses import dataclass


@dataclass(frozen=True)
class PathInterval:
    left: int
    right: int
    reverse: bool = False


class FrequencySegmentTree:
    def __init__(self, labels):
        # Round up to a power of two so all leaves share the same level.
        self.leaf_count = 1
        while self.leaf_count < len(labels):
            self.leaf_count *= 2

        self.frequencies = [Counter() for _ in range(2 * self.leaf_count)]
        for leaf, label in enumerate(labels, start=self.leaf_count):
            self.frequencies[leaf][label] = 1

        for node in range(self.leaf_count - 1, 0, -1):
            self.frequencies[node] = self.frequencies[2 * node] + self.frequencies[2 * node + 1]

    def iter_blocks(self, left, right):
        """Yield the segment tree nodes that cover the inclusive range."""
        left += self.leaf_count
        right += self.leaf_count
        while left <= right:
            if left % 2 == 1:  # Left boundary is a right child.
                yield left
                left += 1
            if right % 2 == 0:  # Right boundary is a left child.
                yield right
                right -= 1
            # The remaining nodes come in sibling pairs. Move to their parents.
            left //= 2
            right //= 2

    def count(self, left, right, label):
        return sum(self.frequencies[node][label] for node in self.iter_blocks(left, right))


class TreePathFrequencyEngine:
    """Prepare a tree with IDs 1 through n, then answer repeated queries."""

    def __init__(self, labels, edges):
        self.labels = tuple(labels)
        self.node_count = len(self.labels)
        if not self.labels or any(not isinstance(label, str) or not label.strip() for label in self.labels):
            raise ValueError("Provide one non-empty label for each node.")

        neighbors = self._build_adjacency_list(edges)
        order = self._root_tree(neighbors)
        heavy_child = self._find_heavy_children(order)
        self._lay_out_chains(neighbors, heavy_child)
        base_labels = [self.labels[node - 1] for node in self.base_order]
        self.segment_tree = FrequencySegmentTree(base_labels)

    def _check_node(self, node):
        if type(node) is not int or not 1 <= node <= self.node_count:
            raise ValueError(f"Node IDs must be integers from 1 to {self.node_count}.")

    def _build_adjacency_list(self, edges):
        edges = list(edges)
        if len(edges) != self.node_count - 1:
            raise ValueError(f"A tree with {self.node_count} nodes needs {self.node_count - 1} edges.")
        neighbors = [[] for _ in range(self.node_count + 1)]
        for first, second in edges:
            self._check_node(first)
            self._check_node(second)
            if first == second:
                raise ValueError("An edge must join two different nodes.")
            neighbors[first].append(second)
            neighbors[second].append(first)
        return neighbors

    def _root_tree(self, neighbors):
        self.parent = [-1] * (self.node_count + 1)
        self.depth = [0] * (self.node_count + 1)
        self.parent[1] = 0
        order = [1]
        # Process each node after its parent, starting at root 1.
        for node in order:
            for neighbor in neighbors[node]:
                if self.parent[neighbor] == -1:
                    self.parent[neighbor] = node
                    self.depth[neighbor] = self.depth[node] + 1
                    order.append(neighbor)
        if len(order) != self.node_count:
            raise ValueError("Edges must form a connected tree.")
        return order

    def _find_heavy_children(self, order):
        subtree_size = [0] + [1] * self.node_count
        heavy_child = [0] * (self.node_count + 1)
        # Reversing the order processes all children before their parent.
        for node in reversed(order[1:]):
            parent = self.parent[node]
            subtree_size[parent] += subtree_size[node]
            current = heavy_child[parent]
            larger_subtree = subtree_size[node] > subtree_size[current]
            wins_tie = subtree_size[node] == subtree_size[current] and node < current
            if larger_subtree or wins_tie:
                heavy_child[parent] = node
        return heavy_child

    def _lay_out_chains(self, neighbors, heavy_child):
        self.head = [0] * (self.node_count + 1)
        self.position = [0] * (self.node_count + 1)
        self.base_order = []
        pending_heads = [1]
        while pending_heads:
            head = pending_heads.pop()
            node = head
            while node:
                self.head[node] = head
                self.position[node] = len(self.base_order)
                self.base_order.append(node)
                for child in neighbors[node]:
                    if self.parent[child] == node and child != heavy_child[node]:
                        pending_heads.append(child)
                node = heavy_child[node]

    def iter_path_pieces(self, start, end):
        """Yield each HLD interval and the endpoint from which it was removed."""
        self._check_node(start)
        self._check_node(end)
        while self.head[start] != self.head[end]:
            start_head = self.head[start]
            end_head = self.head[end]
            if self.depth[start_head] >= self.depth[end_head]:
                yield PathInterval(self.position[start_head], self.position[start], reverse=True), "start"
                start = self.parent[start_head]
            else:
                yield PathInterval(self.position[end_head], self.position[end]), "end"
                end = self.parent[end_head]

        # Both endpoints now lie on one chain where positions increase with depth.
        left = self.position[start]
        right = self.position[end]
        yield PathInterval(min(left, right), max(left, right), reverse=left > right), None

    def path_intervals(self, start, end):
        """Return the disjoint intervals in order from start to end."""
        from_start = []
        from_end = []
        for interval, side in self.iter_path_pieces(start, end):
            if side == "end":
                from_end.append(interval)
            else:
                from_start.append(interval)
        return from_start + from_end[::-1]

    def count(self, start, end, label):
        """Count the label on the path, including both endpoints."""
        return sum(
            self.segment_tree.count(interval.left, interval.right, label)
            for interval, _ in self.iter_path_pieces(start, end)
        )
