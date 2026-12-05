import random
import unittest
from collections import deque

from algorithm import PathInterval, TreePathFrequencyEngine


def find_path(neighbors, start, end):
    """Independent breadth-first search used as the test oracle."""
    parents = {start: None}
    queue = deque([start])
    while end not in parents:
        node = queue.popleft()
        for neighbor in neighbors[node]:
            if neighbor not in parents:
                parents[neighbor] = node
                queue.append(neighbor)
    path = []
    node = end
    while node is not None:
        path.append(node)
        node = parents[node]
    return path[::-1]


def nodes_in_intervals(engine, start, end):
    path = []
    for interval in engine.path_intervals(start, end):
        nodes = engine.base_order[interval.left : interval.right + 1]
        path.extend(reversed(nodes) if interval.reverse else nodes)
    return path


class TreePathFrequencyTests(unittest.TestCase):
    def test_sample_crosses_two_chains(self):
        engine = TreePathFrequencyEngine(
            ["Blue", "Red", "Red", "Red", "Red", "Blue", "Green"],
            [(1, 2), (1, 3), (2, 4), (2, 5), (3, 6), (3, 7)],
        )
        self.assertEqual(engine.base_order, [1, 2, 4, 5, 3, 6, 7])
        self.assertEqual(engine.path_intervals(4, 6), [PathInterval(0, 2, reverse=True), PathInterval(4, 5)])
        self.assertEqual(engine.count(4, 6, "Red"), 3)
        self.assertEqual(engine.count(4, 6, "Green"), 0)
        self.assertEqual(engine.count(4, 6, "Purple"), 0)
        self.assertEqual(engine.count(4, 6, "red"), 0)
        self.assertEqual(nodes_in_intervals(engine, 6, 4), [6, 3, 1, 2, 4])
        self.assertEqual(engine.count(5, 5, "Red"), 1)

    def test_one_node(self):
        engine = TreePathFrequencyEngine(["Red"], [])
        self.assertEqual(engine.count(1, 1, "Red"), 1)
        self.assertEqual(engine.count(1, 1, "Blue"), 0)
        self.assertEqual(nodes_in_intervals(engine, 1, 1), [1])

    def test_invalid_tree(self):
        cases = [
            ([], []), ([""], []), (["A", "B"], []), (["A", "B"], [(1, 1)]),
            (["A", "B"], [(1, 3)]), (["A"] * 3, [(1, 2), (2, 1)]),
            (["A"] * 4, [(1, 2), (2, 3), (3, 1)]),
        ]
        for labels, edges in cases:
            with self.subTest(labels=labels, edges=edges), self.assertRaises(ValueError):
                TreePathFrequencyEngine(labels, edges)

    def test_invalid_query_nodes(self):
        engine = TreePathFrequencyEngine(["Red"], [])
        for node in [0, 2, True, "1"]:
            with self.subTest(node=node), self.assertRaises(ValueError):
                engine.count(1, node, "Red")

    def test_random_trees_against_breadth_first_search(self):
        rng = random.Random(55)
        for size in range(2, 42):
            labels = [rng.choice("ABC") for _ in range(size)]
            edges = [(rng.randrange(1, node), node) for node in range(2, size + 1)]
            rng.shuffle(edges)
            neighbors = [[] for _ in range(size + 1)]
            for first, second in edges:
                neighbors[first].append(second)
                neighbors[second].append(first)
            engine = TreePathFrequencyEngine(labels, edges)
            for _ in range(25):
                start = rng.randint(1, size)
                end = rng.randint(1, size)
                label = rng.choice("ABCD")
                expected_path = find_path(neighbors, start, end)
                expected_count = sum(labels[node - 1] == label for node in expected_path)
                self.assertEqual(nodes_in_intervals(engine, start, end), expected_path)
                self.assertEqual(engine.count(start, end, label), expected_count)

    def test_large_chain_and_star(self):
        size = 20_000
        chain = TreePathFrequencyEngine(["Red", "Blue"] * (size // 2), ((node - 1, node) for node in range(2, size + 1)))
        self.assertEqual(chain.count(1, size, "Red"), size // 2)
        self.assertEqual(len(chain.path_intervals(1, size)), 1)
        star = TreePathFrequencyEngine(["Center"] + ["Leaf"] * (size - 1), ((1, node) for node in range(2, size + 1)))
        self.assertEqual(star.count(size, size - 1, "Leaf"), 2)
        self.assertEqual(star.count(size, size - 1, "Center"), 1)
        self.assertEqual(nodes_in_intervals(star, size, size - 1), [size, 1, size - 1])
