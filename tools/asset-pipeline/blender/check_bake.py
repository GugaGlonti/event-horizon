"""Small functional bake check using different high- and low-poly surfaces."""
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

from materials import bake_geometry, finishes
from model import box, reset, uv_project

output = Path(sys.argv[-1]).resolve()
output.mkdir(parents=True, exist_ok=True)
reset()
finishes(output, 943)
low = box('Low pressure tile', (0, 0, 0), (1, 1, .2), 'Steel', None, .013)
high = box('High pressure tile', (0, 0, 0), (1.03, 1.03, .22), 'Steel', None, .039)
uv_project(low)
for channel in ('NORMAL', 'AO'):
    path = output / f'bake-{channel.lower()}.png'
    bake_geometry(low, [high], channel, path, 128)
    assert path.stat().st_size > 256
print(f'Wrote nonempty tangent normal and AO bakes to {output}')
