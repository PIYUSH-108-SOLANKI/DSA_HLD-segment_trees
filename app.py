"""Local browser demo for the tree path frequency engine."""

from functools import lru_cache

from flask import Flask, jsonify, render_template, request

from algorithm import TreePathFrequencyEngine
from presentation_trace import describe_query

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 16_384
MAX_DEMO_NODES = 60
EXAMPLE = {
    "labels": "Junction\nPetrol pump\nPetrol pump\nHome\nPetrol pump\nDestination\nShop",
    "edges": "1 2\n1 3\n2 4\n2 5\n3 6\n3 7",
    "start": 4,
    "end": 6,
    "label": "Petrol pump",
    "names": ["Central Junction", "West Fuel", "East Fuel", "Home", "Bypass Fuel", "Destination", "Market Shop"],
}


@lru_cache(maxsize=8)
def build_engine(label_text, edge_text):
    labels = [line.strip() for line in label_text.splitlines()]
    if len(labels) > MAX_DEMO_NODES:
        raise ValueError(f"The browser demo supports up to {MAX_DEMO_NODES} nodes.")
    if any(len(label) > 40 for label in labels):
        raise ValueError("Use labels of 40 characters or fewer.")

    edges = []
    for line_number, line in enumerate(edge_text.splitlines(), start=1):
        if not line.strip():
            continue
        try:
            first, second = map(int, line.split())
        except ValueError:
            raise ValueError(f"Edge line {line_number} needs two node IDs, such as 1 2.") from None
        edges.append((first, second))
    return TreePathFrequencyEngine(labels, edges)


def read_tree():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise ValueError("Send a JSON object with labels and edges.")
    labels = data.get("labels")
    edges = data.get("edges")
    if not isinstance(labels, str) or not isinstance(edges, str):
        raise ValueError("Provide labels and edges as text.")
    return data, build_engine(labels, edges)


@app.get("/")
def index():
    return render_template("index.html", example=EXAMPLE, max_nodes=MAX_DEMO_NODES)


@app.post("/api/tree")
def tree():
    _, engine = read_tree()
    return jsonify(
        labels=engine.labels,
        parents=engine.parent[1:],
        heads=engine.head[1:],
        base_order=engine.base_order,
    )


@app.post("/api/query")
def query():
    data, engine = read_tree()
    label = data.get("label")
    if not isinstance(label, str) or not label.strip() or len(label.strip()) > 40:
        raise ValueError("Enter a label between 1 and 40 characters.")
    return jsonify(describe_query(engine, data.get("start"), data.get("end"), label.strip()))


@app.errorhandler(ValueError)
def invalid_input(error):
    return jsonify(error=str(error)), 400


@app.errorhandler(413)
def input_too_large(_error):
    return jsonify(error="The submitted tree text is too large for the browser demo."), 413


if __name__ == "__main__":
    app.run(port=5055)
