import json
import re
import sys


def main() -> None:
    if len(sys.argv) < 2:
        print("Usage: python check_chunks.py <path-to-response.json>")
        sys.exit(1)

    with open(sys.argv[1], encoding="utf-8") as f:
        chunks = json.load(f)["chunks"]

    texts = [c["text"].strip() for c in chunks]
    print("chunks:", len(texts))
    print("end with Fig.:", sum(bool(re.search(r"\bFig\.$", x)) for x in texts))
    print("end with III./IV.:", sum(bool(re.search(r"(?<!Table )\b[IVX]{2,}\.$", x)) for x in texts))
    print("footer junk:", sum("IEEE Asia" in x or "978-" in x for x in texts))


if __name__ == "__main__":
    main()
