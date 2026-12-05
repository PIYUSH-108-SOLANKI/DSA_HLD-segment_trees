import unittest

from algorithm import FrequencySegmentTree
from app import EXAMPLE, MAX_DEMO_NODES, app
from presentation_trace import describe_range


class BrowserApiTests(unittest.TestCase):
    def setUp(self):
        self.client = app.test_client()

    def test_page_and_static_files(self):
        response = self.client.get("/")
        self.assertEqual(response.status_code, 200)
        self.assertIn(b"Tree Path Frequency", response.data)
        self.assertIn(b"Route Atlas", response.data)
        for asset in ["script.js", "style.css", "diagrams.js"]:
            with self.client.get(f"/static/{asset}") as response:
                self.assertEqual(response.status_code, 200)

    def test_example_tree_and_result(self):
        built = self.client.post("/api/tree", json=EXAMPLE)
        self.assertEqual(built.status_code, 200)
        self.assertEqual(built.json["base_order"], [1, 2, 4, 5, 3, 6, 7])
        answer = self.client.post("/api/query", json=EXAMPLE)
        self.assertEqual(answer.status_code, 200)
        self.assertEqual(answer.json["count"], 2)
        self.assertEqual(answer.json["path"], [4, 2, 1, 3, 6])
        self.assertEqual(answer.json["matches"], [2, 3])
        self.assertEqual([item["count"] for item in answer.json["ranges"]], [1, 1])
        trace = answer.json["trace"]
        self.assertEqual(trace["chains"], [
            {"endpoints": [4, 6], "heads": [1, 3], "depths": [0, 1], "left": 4, "right": 5, "side": "end", "jump": 1},
            {"endpoints": [4, 1], "heads": [1, 1], "depths": [0, 0], "left": 0, "right": 2, "side": None, "jump": None},
        ])
        self.assertEqual(trace["ranges"], [
            [{"span": 1, "window": [0, 2], "blocks": [{"left": 2, "right": 2, "count": 0}], "subtotal": 0},
             {"span": 2, "window": [0, 1], "blocks": [{"left": 0, "right": 1, "count": 1}], "subtotal": 1}],
            [{"span": 1, "window": [4, 5], "blocks": [], "subtotal": 0},
             {"span": 2, "window": [4, 5], "blocks": [{"left": 4, "right": 5, "count": 1}], "subtotal": 1}],
        ])
        self.assertEqual(trace["segment_levels"][0], [{"left": 0, "right": 7, "count": 3}])
        self.assertEqual([block["count"] for block in trace["segment_levels"][-1]], [0, 1, 0, 1, 1, 0, 0, 0])

    def test_single_node_custom_tree_and_unknown_label(self):
        response = self.client.post("/api/query", json={
            "labels": "Help Desk", "edges": "", "start": 1, "end": 1, "label": "Unknown",
        })
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json["count"], 0)
        self.assertEqual(response.json["path"], [1])

    def test_trace_blocks_cover_every_inclusive_range(self):
        labels = "ABCBCAAACBCCAAABACA"
        segment_tree = FrequencySegmentTree(labels)
        for start in range(len(labels)):
            for end in range(start, len(labels)):
                remaining = set(range(start, end + 1))
                subtotal = 0
                for step in describe_range(segment_tree, start, end, "A"):
                    left, right = step["window"]
                    self.assertEqual(remaining, set(range(left, right + 1)))
                    for block in step["blocks"]:
                        positions = set(range(block["left"], block["right"] + 1))
                        self.assertTrue(positions <= remaining)
                        remaining.difference_update(positions)
                        count = sum(labels[index] == "A" for index in positions)
                        self.assertEqual(block["count"], count)
                        subtotal += count
                    self.assertEqual(step["subtotal"], subtotal)
                self.assertFalse(remaining)
                self.assertEqual(subtotal, labels[start : end + 1].count("A"))

    def test_invalid_input(self):
        cases = [
            ("/api/tree", ["invalid"], "JSON object"),
            ("/api/tree", {**EXAMPLE, "edges": "one two"}, "Edge line 1"),
            ("/api/tree", {**EXAMPLE, "labels": "A\n" * (MAX_DEMO_NODES + 1)}, "up to"),
            ("/api/query", {**EXAMPLE, "start": 0}, "Node IDs"),
            ("/api/query", {**EXAMPLE, "label": " "}, "Enter a label"),
        ]
        for route, data, expected in cases:
            with self.subTest(route=route, data=data):
                response = self.client.post(route, json=data)
                self.assertEqual(response.status_code, 400)
                self.assertIn(expected, response.json["error"])

    def test_request_size_limit(self):
        response = self.client.post("/api/tree", json={"labels": "X" * 17_000, "edges": ""})
        self.assertEqual(response.status_code, 413)
