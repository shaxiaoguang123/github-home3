"""Run from repository root with python -m scripts.backup."""

import argparse
from pathlib import Path
from backend.db import database
from backend.backup import make

parser = argparse.ArgumentParser()
parser.add_argument("destination", type=Path)
target = parser.parse_args().destination
with database() as c, target.open("xb") as out:
    out.write(make(c))
print(target)
