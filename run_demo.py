"""Run a small path-frequency example in the terminal."""

from algorithm import TreePathFrequencyEngine


def main():
    labels = ["Junction", "Petrol pump", "Petrol pump", "Home", "Petrol pump", "Destination", "Shop"]
    edges = [(1, 2), (1, 3), (2, 4), (2, 5), (3, 6), (3, 7)]
    engine = TreePathFrequencyEngine(labels, edges)

    for start, end, label in [(4, 6, "Petrol pump"), (4, 6, "Shop"), (5, 5, "Petrol pump")]:
        count = engine.count(start, end, label)
        print(f"{start} -> {end} | {label}: {count}")


if __name__ == "__main__":
    main()
