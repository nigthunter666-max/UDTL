"""Compress independent JSON blocks without changing the existing gzip wire format."""
import base64
from concurrent.futures import ProcessPoolExecutor
import sys

from zopfli.gzip import compress


def pack(line):
    return base64.b64encode(compress(line.rstrip(b'\n'), numiterations=15)).decode('ascii')


if __name__ == '__main__':
    # Read the complete input before workers inherit the process streams.
    blocks = [sys.stdin.buffer.readline() for _ in range(int(sys.argv[1]))]
    if not all(blocks):
        raise SystemExit('Missing catalogue blocks')
    with ProcessPoolExecutor(max_workers=3) as pool:
        for encoded in pool.map(pack, blocks):
            print(encoded)
