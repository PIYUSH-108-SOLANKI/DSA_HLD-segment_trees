# Tree Path Frequency Query Engine

## Run the standalone algorithm

```sh
python3 run_demo.py
python3 -m unittest discover -s tests -p 'test_algorithm.py' -v
```

The terminal demo uses a seven-node road tree. The unique path from Home (`4`) to Destination (`6`) passes two petrol pumps. A third pump at node `5` is on a side branch.

```text
4 -> 6 | Petrol pump: 2
4 -> 6 | Shop: 0
5 -> 5 | Petrol pump: 1
```

For the viva, start at `TreePathFrequencyEngine.__init__` in `algorithm.py`. Then follow `iter_path_pieces` to see how a query splits into ranges and `FrequencySegmentTree.count` to see how those ranges are counted. The engine and terminal demo use only the Python standard library.

## Run the browser demo

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python app.py
```

Open [Route Atlas](http://127.0.0.1:5055). The first screen plays a walk through the A-to-H label query. Pause it or use **Previous**, **Next step**, the slider, and the phase buttons to present at your own pace. The bottom of the segment tree shows one position per leaf. Its parent blocks store merged label counts.

Scroll to **Use cases**. The first slide uses real OpenStreetMap geometry and a westbound sample on Mysuru Road in Bengaluru. The query counts Indian Oil and Reliance among the selected stops. Bharat Petroleum is outside the example path. The bundled street data is © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The second slide is an illustrative electrical feeder. Use the arrows to switch between the two examples.

```sh
python -m unittest discover -s tests -v
```

## Problem model

Each node in an undirected tree has one fixed categorical label. A query gives two node IDs and a label. The answer is the number of nodes with that label on the unique path between the two IDs, including both endpoints. If the IDs are the same, the path contains just that node. Queries can reuse the same tree.

### Engine test fixture

```text
                  1 Blue
                 /      \
             2 Red      3 Red
            /    \      /    \
        4 Red  5 Red  6 Blue  7 Green
```

| Start | End | Label | Expected count | Reason |
| --- | --- | --- | --- | --- |
| 4 | 6 | Red | 3 | The path is `4 → 2 → 1 → 3 → 6`. Nodes `4`, `2`, and `3` match. Node `5` is on a side branch. |
| 4 | 6 | Green | 0 | The only green node is `7`, outside the path. |
| 5 | 5 | Red | 1 | The path contains only node `5`. |
| 6 | 4 | Red | 3 | Reversing the path gives the same count. |

## Algorithm and justification

1. Root the tree at node `1`. Record each node's parent and depth, then compute subtree sizes from the leaves upward.
2. Make the child with the largest subtree the heavy child. Break ties using the smaller node ID. Lay out each heavy chain contiguously in the base array.
3. Build a segment tree over the base array. A leaf contributes one count for its label. Each internal segment stores the sum of its two children's label maps.
4. During a query, process the endpoint whose chain head is deeper, take the range from that chain head to the endpoint, then jump to the chain head's parent. When both endpoints share a chain, take the final range between them. The ranges are disjoint, so each node, including the lowest common ancestor, is counted once.
5. For each range, the segment tree visits the segments that cover that range and reads the chosen label's count. Add those counts.

A light child has less than half as many nodes in its subtree as its parent, since the parent also has a heavy child with an equal or larger subtree. Moving down any path, the subtree size therefore halves at each light edge. This is why a query path splits into only `O(log n)` base-array intervals.

### Complexity and trade-offs

Here `n` is the number of nodes and `p` is the number of nodes on a query path. Hash lookups are assumed to take expected constant time.

| Operation | Time | Extra space |
| --- | --- | --- |
| Build the HLD arrays | `O(n)` | `O(n)` |
| Build and store the segment tree | `O(n log n)` worst case | `O(n log n)` worst case |
| Count a label on a path | `O(log² n)` | `O(1)` working space |
| Return the list of HLD intervals | `O(log n)` | `O(log n)` |
| Explain a query with the full browser diagram | `O(n + log² n + p)` | `O(n + log² n + p)` |

The standalone `count` processes one HLD piece and one segment block at a time. The browser adapter records chain jumps and segment-tree iterations using up to `O(log² n)` space, builds the path in `O(p)` space, and exports the segment tree's stored counts for the diagram in `O(n)` time and space.

One range takes `O(log n)` time because its canonical cover contains at most two segments per level. The segment tree uses up to `O(n log n)` map entries because each level can contain up to `n` distinct label occurrences across its segments. Repeated labels can share a map entry within a segment. Logarithmic bounds apply for `n ≥ 2`; a one-node query is constant time.

A direct path walk costs up to `O(n)` per query and needs little preprocessing. HLD with sorted positions per label would give `O(n)` storage and the same `O(log² n)` query bound using binary search for this fixed-label model. The segment tree makes the frequency merge explicit and works naturally with the range decomposition shown in the demo.

The engine models fixed labels and exact, case-sensitive queries. Its count API returns one label's frequency at a time. The browser demo caps input at 60 nodes and trims label whitespace. The Python engine has no browser cap, and tree preprocessing is iterative so a long chain does not hit Python's recursion limit.

## Test coverage

| Check | Validation |
| --- | --- |
| Sample tree | Cross-chain count, absent label, reverse path, and equal endpoints |
| One node and invalid input | Single-node tree, invalid IDs, wrong edge counts, self-loops, disconnected graphs, and invalid browser requests |
| Generated trees | 1,000 seeded queries checked against a breadth-first search oracle |
| Browser trace | Every inclusive range in a 19-position array checked for block coverage and stored counts |
| Large trees | A 20,000-node chain and a 20,000-node star |
| Flask integration | Page and static assets, sample response, custom tree, and request limits |

## Short viva demonstration

1. Pause the walkthrough on its opening step. Explain that A and H are the endpoints and X is the label to count.
2. Reveal subtree sizes from the leaves up. At B, both children have size 3, so C wins the tie. Show the two chains entering the array, then split the path into `[0, 1]` and `[5, 7]`. Point to C, D, and E to show which positions lie outside the path.
3. Build the segment tree level by level. Read the stored counts for `[0, 1]`, `[5, 5]`, and `[6, 7]`. The total is `1 + 0 + 1 = 2`.
4. Scroll to the mapped petrol-pump example and switch to the electrical feeder using either arrow. Explain that both examples query one unique path in a tree model.

## Code layout

- `algorithm.py` contains the standalone HLD and segment tree implementation.
- `run_demo.py` runs the petrol-pump queries in the terminal.
- `presentation_trace.py` converts the engine's pieces and blocks into walkthrough data.
- `app.py` validates demo inputs, reuses recent preprocessed trees, and serves the UI and JSON endpoints.
- `templates/` and `static/` contain the browser demo.
- `tests/` contains the engine and integration tests.
