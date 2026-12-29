#!/usr/bin/env python3
"""Turn off "Try it" for every operation that changes data.

Run from the repository root, before scripts/generate-api-docs.py:

    python3 scripts/set-write-playground.py          # write the OpenAPI files
    python3 scripts/set-write-playground.py --check  # only report what would change (exit 1 if anything)

Sets `x-mint.metadata.playground: simple` on every POST, PUT, PATCH and DELETE under `paths` of the files in
api-docs.config.json. Mintlify then shows the endpoint and its examples without sending requests. An operation that
already has a `playground` keeps it. YAML files are edited line by line, so their comments and layout stay.
"""
import json
import os
import re
import sys

import yaml

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WRITE_METHODS = ('post', 'put', 'patch', 'delete')
MODE = 'simple'


def needs_mode(operation):
    metadata = (operation.get('x-mint') or {}).get('metadata') or {}
    return 'playground' not in metadata


def write_operations(spec):
    for url, item in (spec.get('paths') or {}).items():
        for method in WRITE_METHODS:
            if method in item and needs_mode(item[method]):
                yield url, method, item[method]


def update_json(text):
    spec = json.loads(text)
    for _, _, operation in write_operations(spec):
        operation.setdefault('x-mint', {}).setdefault('metadata', {})['playground'] = MODE
    return json.dumps(spec, indent=2, ensure_ascii=False) + '\n'


def update_yaml(text):
    pending = {(url, method): operation for url, method, operation in write_operations(yaml.safe_load(text))}
    lines, output, section, url, operation = text.splitlines(), [], None, None, None
    for line in lines:
        output.append(line)
        if re.match(r'^\S', line):
            section, url, operation = line.split(':')[0], None, None
        elif section == 'paths' and re.match(r'^  \S', line):
            url, operation = line.strip().rstrip(':').strip('\'"'), None
        elif section == 'paths' and (match := re.match(r'^    (\w+):\s*$', line)):
            operation = pending.get((url, match.group(1)))
            if operation is not None and 'x-mint' not in operation:
                output += ['      x-mint:', '        metadata:', f'          playground: {MODE}']
        elif operation is not None and 'x-mint' in operation and line == '        metadata:':
            output.append(f'          playground: {MODE}')
    updated = '\n'.join(output) + '\n'
    left = [f'{method.upper()} {url}' for url, method, _ in write_operations(yaml.safe_load(updated))]
    if left:
        sys.exit(f'Could not set the playground of: {", ".join(left)}')
    return updated


def main():
    check = '--check' in sys.argv
    with open(os.path.join(ROOT, 'api-docs.config.json'), encoding='utf-8') as file:
        specs = [api['spec'] for api in json.load(file)['apis']]
    changed = []
    for spec in specs:
        path = os.path.join(ROOT, spec)
        with open(path, encoding='utf-8') as file:
            text = file.read()
        is_json = spec.endswith('.json')
        if not any(write_operations(json.loads(text) if is_json else yaml.safe_load(text))):
            continue
        changed.append(spec)
        if not check:
            with open(path, 'w', encoding='utf-8') as file:
                file.write(update_json(text) if is_json else update_yaml(text))
    print('\n'.join(f'{"would change" if check else "changed"}: {spec}' for spec in changed) or 'Nothing to change.')
    if check and changed:
        sys.exit(1)


if __name__ == '__main__':
    main()
