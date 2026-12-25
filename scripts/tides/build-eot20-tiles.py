#!/usr/bin/env python3
"""
TIDES-1 1: the EOT20 tide tiles (offline, run once by hand).

EOT20 (DGFI-TUM; Hart-Davis, Piccioni, Dettmering 2021, CC BY 4.0) is an
empirical ocean tide atlas from satellite altimetry: 17 constituents on a
1/8 degree grid, amplitude (cm) and Greenwich phase lag (degrees) per node.
Get it from SEANOE (doi 10.17882/79489), unzip ocean_tides.zip, and point this
script at the folder of *_ocean_eot20.nc files:

    python3 -m venv .venv && .venv/bin/pip install numpy netCDF4
    .venv/bin/python scripts/tides/build-eot20-tiles.py <ocean_tides dir> [pilot|global]

What it keeps: ocean nodes (EOT20 masks land with 0) within COAST_KM of a
land node, the only water the app asks a tide for. It writes one 5 x 5 degree
tile per box that holds any, to public/tides/eot20/<name>.bin, and the list of
tiles to src/data/eot20Tiles.ts, so the phone never asks for a tile that is
not there.

THE TILE (little endian), read by src/core/eot20Tile.ts:
    0   4 bytes  "EOT1"
    4   int16    south edge, degrees
    6   int16    west edge, degrees
    8   uint8    TILE_DEG
    9   uint8    nodes per degree (8)
    10  uint8    constituent count n
    11  n * 4    constituent names, ASCII, space padded
    ..  mask     one bit per node, row by row from the south-west, south to
                 north, west to east (bit 7 of the first byte first)
    ..  per kept node, n * (uint16 amplitude mm, uint16 phase 0.01 degree)
"""
import math
import os
import sys

import netCDF4
import numpy as np

CONSTITUENTS = ['2N2', 'J1', 'K1', 'K2', 'M2', 'M4', 'MF', 'MM', 'N2', 'O1', 'P1', 'Q1', 'S1', 'S2', 'SA', 'SSA', 'T2']
TILE_DEG = 5
PER_DEG = 8
COAST_KM = 50
EARTH_KM = 6371.0
PILOT = [(25, 45, -85, -65), (5, 25, -90, -60)]
OUT_DIR = 'public/tides/eot20'
INDEX = 'src/data/eot20Tiles.ts'
# EOT20's SA phase is lagged against pyTMD's SA argument, h - p' (the solar
# perigee); src/core/tidePredict.ts uses Schureman's and NOAA's, h alone. So
# the tile carries G + p'. Proof: measurements/2026-12-tides-eot20.md, where
# this conversion gives the smallest mean height error at all 8 stations.
SOLAR_PERIGEE_DEG = 282.94


def tile_name(south, west):
    return f"{'n' if south >= 0 else 's'}{abs(south):02d}{'e' if west >= 0 else 'w'}{abs(west):03d}"


def load(folder):
    amp, pha = {}, {}
    lat = lon = None
    for c in CONSTITUENTS:
        d = netCDF4.Dataset(os.path.join(folder, f'{c}_ocean_eot20.nc'))
        d.set_auto_mask(False)
        if lat is None:
            lat = np.array(d['lat'][:])
            lon = np.array(d['lon'][:])
        amp[c] = np.array(d['amplitude'][:])
        pha[c] = np.array(d['phase'][:])
        d.close()
    # 360 repeats 0: drop it, then roll so the grid runs -180 .. 179.875.
    lon = lon[:-1]
    for c in CONSTITUENTS:
        amp[c] = amp[c][:, :-1]
        pha[c] = pha[c][:, :-1]
    half = len(lon) // 2
    lon = np.concatenate([lon[half:] - 360, lon[:half]])
    for c in CONSTITUENTS:
        amp[c] = np.concatenate([amp[c][:, half:], amp[c][:, :half]], axis=1)
        pha[c] = np.concatenate([pha[c][:, half:], pha[c][:, :half]], axis=1)
    return lat, lon, amp, pha


def coastal(lat, sea):
    """Sea nodes within COAST_KM of a land node (great circle between node centres)."""
    land = ~sea
    near = np.zeros_like(sea)
    reach = int(math.ceil(COAST_KM / (EARTH_KM * math.pi / 180 / PER_DEG))) + 1
    for di in range(-reach, reach + 1):
        for dj in range(-reach * 6, reach * 6 + 1):
            shifted = np.roll(np.roll(land, di, axis=0), dj, axis=1)
            dlat = math.radians(di / PER_DEG)
            dlon = math.radians(dj / PER_DEG)
            # Distance from a node at each latitude to the node di, dj away.
            phi = np.radians(lat)[:, None]
            a = np.sin(dlat / 2) ** 2 + np.cos(phi) * np.cos(phi - dlat) * np.sin(dlon / 2) ** 2
            km = 2 * EARTH_KM * np.arcsin(np.sqrt(np.clip(a, 0, 1)))
            if km.min() > COAST_KM:
                continue
            near |= shifted & (km <= COAST_KM)
    return sea & near


def boxes(area):
    if area == 'global':
        return [(s, w) for s in range(-90, 90, TILE_DEG) for w in range(-180, 180, TILE_DEG)]
    out = []
    for south, north, west, east in PILOT:
        out += [(s, w) for s in range(south, north, TILE_DEG) for w in range(west, east, TILE_DEG)]
    return sorted(set(out))


def main():
    folder = sys.argv[1]
    area = sys.argv[2] if len(sys.argv) > 2 else 'pilot'
    lat, lon, amp, pha = load(folder)
    sea = amp['M2'] > 0
    keep = coastal(lat, sea)
    os.makedirs(OUT_DIR, exist_ok=True)
    n = PER_DEG * TILE_DEG
    names = b''.join(c.ljust(4).encode('ascii') for c in CONSTITUENTS)
    written = []
    total = 0
    biggest = 0
    for south, west in boxes(area):
        i0 = int(round((south + 90) * PER_DEG))
        j0 = int(round((west + 180) * PER_DEG))
        rows = keep[i0:i0 + n, j0:j0 + n]
        if rows.shape != (n, n) or not rows.any():
            continue
        head = b'EOT1' + np.array([south, west], '<i2').tobytes() + bytes([TILE_DEG, PER_DEG, len(CONSTITUENTS)]) + names
        mask = np.packbits(rows.reshape(-1)).tobytes()
        body = []
        for i in range(n):
            for j in range(n):
                if not rows[i, j]:
                    continue
                for c in CONSTITUENTS:
                    a_mm = min(65535, int(round(amp[c][i0 + i, j0 + j] * 10)))
                    g = pha[c][i0 + i, j0 + j] + (SOLAR_PERIGEE_DEG if c == 'SA' else 0)
                    p = int(round((g % 360) * 100)) % 36000
                    body.append(np.array([a_mm, p], '<u2').tobytes())
        blob = head + mask + b''.join(body)
        name = tile_name(south, west)
        with open(os.path.join(OUT_DIR, f'{name}.bin'), 'wb') as f:
            f.write(blob)
        written.append(name)
        total += len(blob)
        biggest = max(biggest, len(blob))
        print(f'{name} {int(rows.sum())} nodes {len(blob)} bytes')
    with open(INDEX, 'w') as f:
        f.write('/* Written by scripts/tides/build-eot20-tiles.py: the EOT20 tide tiles in public/tides/eot20/ (TIDES-1 1). Do not edit by hand. */\n')
        f.write(f'export const EOT20_TILE_DEG = {TILE_DEG}\n')
        f.write(f"export const EOT20_AREA = '{area}'\n")
        f.write('export const EOT20_TILES: ReadonlySet<string> = new Set([\n')
        for name in written:
            f.write(f"  '{name}',\n")
        f.write('])\n')
    print(f'{len(written)} tiles, {total} bytes, largest {biggest} bytes, area {area}')


if __name__ == '__main__':
    main()
