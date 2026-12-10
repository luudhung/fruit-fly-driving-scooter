#!/usr/bin/env python3
"""Apply reviewed, staged source surfaces once, with recoverable original files.

No Blender/NumPy load or render export is needed. A journal blocks retries after
an interrupted commit; originals remain in navigation-additions-backup.
"""
import argparse
import collections
import hashlib
import json
import math
import mmap
from pathlib import Path
import re
import shutil


def encoded(value):
    return json.dumps(value, separators=(',', ':'), allow_nan=False).encode()


def safe_path(root, relative):
    target = (root / relative).resolve()
    if not target.is_relative_to(root.resolve()):
        raise ValueError('Navigation path escapes output directory')
    return target


def apply_additions(output):
    root = Path(output).resolve()
    marker = root / 'navigation-additions-applied.json'
    backup = root / 'navigation-additions-backup'
    if marker.exists() or backup.exists():
        raise RuntimeError('Navigation additions already applied or interrupted; refusing duplicates. Inspect backup/journal before recovery.')
    report = json.loads((root / 'navigation-additions/report.json').read_text())
    if report.get('renderAssetsChanged') is not False:
        raise ValueError('Expected navigation-only additions')
    expected = collections.Counter()
    for surface in report['surfaces']:
        if surface['kind'] not in ('walk', 'road') or not isinstance(surface['triangles'], int) or surface['triangles'] < 0:
            raise ValueError('Invalid staged surface summary')
        expected[surface['tile']] += surface['triangles']
    if sum(expected.values()) != report['additionalTriangles'] or len(expected) != report['tiles']:
        raise ValueError('Staged report triangle/tile totals disagree')
    manifest_path = root / 'manifest.json'
    manifest = json.loads(manifest_path.read_text())
    tiles = {tile['id']: tile for tile in manifest['tiles']}
    if len(tiles) != len(manifest['tiles']) or not expected.keys() <= tiles.keys():
        raise ValueError('Invalid or missing manifest tiles')
    additions = {}
    prepared = {}
    total = 0
    for tile_id, count in expected.items():
        addition = json.loads(safe_path(root, f'navigation-additions/{tile_id}.nav.json').read_text())
        triangles = addition['triangles']
        if addition.get('coordinateSystem') != 'y-up' or len(triangles) != count:
            raise ValueError('Staged tile triangle count/coordinates disagree')
        for triangle in triangles:
            if triangle.get('kind') not in ('walk', 'road') or not all(
                isinstance(triangle.get(key), list) and len(triangle[key]) == 3
                and all(isinstance(v, (int, float)) and math.isfinite(v) for v in triangle[key])
                for key in ('a', 'b', 'c')
            ):
                raise ValueError('Invalid staged navigation triangle')
        tile = tiles[tile_id]
        relative = tile['navigation']['url']
        original = safe_path(root, relative)
        saved = json.loads(original.read_text())
        if len(saved['triangles']) != tile['navigation']['triangles']:
            raise ValueError('Original tile triangle count disagrees with manifest')
        saved['triangles'].extend(triangles)
        payload = encoded(saved)
        prepared[relative] = payload
        additions[tile_id] = triangles
        tile['navigation'].update(triangles=len(saved['triangles']), bytes=len(payload))
        total += count
    if len(prepared) != len(expected):
        raise ValueError('Duplicate navigation paths')
    source = root / 'navigation-surfaces.json'
    with source.open('rb') as stream, mmap.mmap(stream.fileno(), 0, access=mmap.ACCESS_READ) as raw:
        boundary = raw.find(b'],"facilities":')
        if boundary < 0 or raw.find(b'],"facilities":', boundary + 1) >= 0:
            raise ValueError('Cannot locate unique raw navigation facilities boundary')
        source_count = sum(1 for _ in re.finditer(rb'"kind":"(?:walk|road)"', raw))
        if source_count != manifest['stats']['navigationTriangles']:
            raise ValueError('Raw navigation triangle count disagrees with manifest')
        source_hash = hashlib.sha256(raw).hexdigest()
        # Exclusive directory creation also prevents concurrent appliers.
        backup.mkdir()
        stage = backup / 'prepared'
        stage.mkdir()
        shutil.copy2(manifest_path, backup / 'manifest.json')
        shutil.copy2(source, backup / 'navigation-surfaces.json')
        for relative, payload in prepared.items():
            saved = safe_path(backup, relative)
            saved.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(safe_path(root, relative), saved)
            target = safe_path(stage, relative)
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(payload)
        with (stage / 'navigation-surfaces.json').open('wb') as target:
            for start in range(0, boundary, 1048576):
                target.write(raw[start:min(start + 1048576, boundary)])
            has_triangles = source_count > 0
            for triangles in additions.values():
                for triangle in triangles:
                    if has_triangles:
                        target.write(b',')
                    target.write(encoded(triangle))
                    has_triangles = True
            for start in range(boundary, len(raw), 1048576):
                target.write(raw[start:start + 1048576])
    manifest['stats']['navigationTriangles'] += total
    manifest['stats']['additionalNavigationTriangles'] = total
    (stage / 'manifest.json').write_bytes(encoded(manifest))
    journal = {'state': 'prepared', 'additionalTriangles': total, 'tiles': len(expected),
               'originalSourceSHA256': source_hash, 'backup': backup.name,
               'renderAssetsChanged': False}
    marker.write_bytes(encoded(journal))
    for relative in [*prepared, 'navigation-surfaces.json', 'manifest.json']:
        safe_path(stage, relative).replace(safe_path(root, relative))
    journal['state'] = 'applied'
    temporary = backup / 'completed.json'
    temporary.write_bytes(encoded(journal))
    temporary.replace(marker)
    return journal


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output')
    print(json.dumps(apply_additions(parser.parse_args().output)))
