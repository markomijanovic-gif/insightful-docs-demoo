#!/usr/bin/env python3
"""Generate the API reference from the OpenAPI files.

Run from the repository root:

    python3 scripts/generate-api-docs.py          # write docs.json and the object pages
    python3 scripts/generate-api-docs.py --check  # only report what would change (exit 1 if anything)

What it does, for every entry in api-docs.config.json:

1. Menu. Rebuilds the "API reference" tab of that product in docs.json. One group per OpenAPI tag,
   in the order of the `tags` list. Each group holds the tag's object page and then every endpoint
   and webhook with that tag, in the order they appear in the file. A group whose endpoints live
   under a newer version (`/v2/...`, `/v3/...`, or `x-mint.metadata.tag`) gets that version as its
   badge, which also feeds the v1 / v2 / v3 filter in the sidebar.
2. Object pages. For a tag with `x-object: SchemaName` (or `x-object: {schema: ..., title: ...}`)
   it writes "The <Title> object" page: fields with types and descriptions from the schema,
   nested fields as child attributes, a table of the tag's endpoints and a JSON example built from
   the schema's `example` values.

Mintlify itself builds every endpoint page (parameters, body, responses, cURL, Try it) from the
OpenAPI file, so no MDX is needed for endpoints.

A generated object page can be taken over by hand: put `generated: false` in its frontmatter and
this script leaves it alone.

After this script, scripts/build-search-index.py refreshes the search index (the GitHub Action
runs both).
"""
import argparse
import json
import os
import re
import sys

import yaml

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CONFIG = 'api-docs.config.json'
METHODS = ['get', 'post', 'put', 'patch', 'delete']
GENERATED_NOTE = '{/* Generated from %s by scripts/generate-api-docs.py. Edit the OpenAPI file, not this page. */}'


def path(rel):
    return os.path.join(ROOT, rel)


def load_json(rel):
    with open(path(rel), encoding='utf-8') as f:
        return json.load(f)


def load_spec(rel):
    with open(path(rel), encoding='utf-8') as f:
        if rel.endswith('.json'):
            return json.load(f)
        return yaml.safe_load(f)


# ---------- schema helpers ----------

def resolve(spec, schema, depth=0):
    """Follow $ref and merge allOf, so callers always see a plain schema."""
    while isinstance(schema, dict) and '$ref' in schema:
        node = spec
        for key in schema['$ref'][2:].split('/'):
            node = node[key]
        schema = node
    if isinstance(schema, dict) and 'allOf' in schema and depth < 8:
        merged = {'type': 'object', 'properties': {}, 'required': []}
        for part in schema['allOf']:
            r = resolve(spec, part, depth + 1)
            merged['properties'].update(r.get('properties', {}))
            merged['required'] += r.get('required', [])
        for key in ('description', 'example'):
            if key in schema:
                merged[key] = schema[key]
        return merged
    return schema or {}


def example(spec, schema, depth=0):
    s = resolve(spec, schema)
    if depth > 6:
        return None
    if 'example' in s:
        return s['example']
    if 'properties' in s:
        return {k: example(spec, v, depth + 1) for k, v in s['properties'].items()}
    if s.get('type') == 'array':
        return [example(spec, s.get('items', {}), depth + 1)]
    if 'enum' in s:
        return s['enum'][0]
    if 'default' in s:
        return s['default']
    fmt, typ = s.get('format'), s.get('type')
    if fmt == 'date-time':
        return '2026-12-07T09:00:00Z'
    if fmt == 'date':
        return '2026-12-07'
    if isinstance(typ, list):
        typ = [t for t in typ if t != 'null'][0]
    return {'integer': 0, 'number': 0, 'boolean': True}.get(typ, 'string')


def type_label(spec, schema):
    s = resolve(spec, schema)
    typ = s.get('type', 'object')
    if isinstance(typ, list):
        typ = ' | '.join(typ)
    if s.get('enum'):
        return 'enum'
    if typ == 'array':
        item = resolve(spec, s.get('items', {}))
        return 'array of %ss' % item.get('type', 'object')
    return typ + (' (%s)' % s['format'] if s.get('format') else '')


def attr(text):
    return str(text).replace('"', '&quot;')


def fields(spec, schema, indent=''):
    s = resolve(spec, schema)
    out = []
    required = set(s.get('required', []))
    for name, raw in s.get('properties', {}).items():
        f = resolve(spec, raw)
        desc = raw.get('description') or f.get('description') or ''
        extra = 'One of ' + ', '.join('`%s`' % v for v in f['enum']) + '.' if f.get('enum') else ''
        body = (desc + (' ' if desc and extra else '') + extra).strip()
        line = '%s<ResponseField name="%s" type="%s"%s>' % (
            indent, name, attr(type_label(spec, raw)), ' required' if name in required else '')
        out.append(line)
        if body:
            out.append(indent + '  ' + body)
        child = f if f.get('properties') else (resolve(spec, f.get('items', {})) if f.get('type') == 'array' else {})
        if child.get('properties'):
            out.append(indent + '  <Expandable title="child attributes">')
            out += fields(spec, child, indent + '    ')
            out.append(indent + '  </Expandable>')
        out.append(indent + '</ResponseField>')
    return out


def words(name):
    return re.sub(r'([a-z])([A-Z])', r'\1 \2', name)


# ---------- operations ----------

def version_of(path_str, op):
    tag = ((op or {}).get('x-mint') or {}).get('metadata', {}).get('tag')
    if tag and re.match(r'^v\d+$', str(tag)):
        return str(tag)
    m = re.match(r'^/(v\d+)(/|$)', path_str)
    return m.group(1) if m else 'v1'


def operations_by_tag(spec):
    """{tag: [(page ref, method, path or event, summary, version)]} in file order."""
    by = {}
    for p, item in (spec.get('paths') or {}).items():
        for m in METHODS:
            op = item.get(m)
            if not isinstance(op, dict) or op.get('x-hidden') or op.get('x-excluded'):
                continue
            tag = (op.get('tags') or ['Other'])[0]
            by.setdefault(tag, []).append(('%s %s' % (m.upper(), p), m.upper(), p, op.get('summary', ''), version_of(p, op)))
    for name, item in (spec.get('webhooks') or {}).items():
        op = item.get('post') or next(iter(item.values()))
        tag = (op.get('tags') or ['Other'])[0]
        by.setdefault(tag, []).append(('WEBHOOK %s' % name, 'EVENT', name, op.get('summary', ''), 'v1'))
    return by


def ordered_tags(spec, by):
    names = [t['name'] for t in spec.get('tags', [])]
    return names + [t for t in by if t not in names]


# ---------- object pages ----------

def object_page(api, spec, tag, tag_info, ops, version):
    obj = tag_info.get('x-object')
    if not obj:
        return None, None
    if isinstance(obj, str):
        obj = {'schema': obj}
    schema_name = obj['schema']
    schemas = (spec.get('components') or {}).get('schemas') or {}
    if schema_name not in schemas:
        print('warning: tag "%s" names schema "%s", which is not in %s' % (tag, schema_name, api['spec']), file=sys.stderr)
        return None, None
    vconf = (api.get('versions') or {}).get(version, {})
    folder = vconf.get('objectsDir') or api['objectsDir']
    api_name = vconf.get('name') or api['name']
    rel = '%s/%s' % (folder, re.sub(r'[^a-z0-9]+', '-', schema_name.lower()).strip('-'))

    schema = resolve(spec, schemas[schema_name])
    title = 'The %s object' % (obj.get('title') or words(schema_name))
    tag_desc = (tag_info.get('description') or '').strip()
    schema_desc = (schema.get('description') or '').strip()
    front = ['---', 'title: "%s"' % title, 'sidebarTitle: "%s"' % title,
             'description: "%s"' % attr(tag_desc or schema_desc)]
    if version != 'v1':
        front.append('tag: "%s"' % version)
    front.append('---')

    lines = front + ['', GENERATED_NOTE % api['spec'], '']
    if schema_desc and schema_desc != tag_desc:
        lines += [schema_desc, '']
    lines += ['Every %s endpoint in the %s returns or accepts this object. Click a field in the example to jump to its description.' % (tag.lower(), api_name), '',
              '## Attributes', '']
    lines += fields(spec, schema)
    lines += ['', '## Endpoints', '', '| Method | Endpoint | Description |', '| --- | --- | --- |']
    for _, method, target, summary, _v in ops:
        lines.append('| `%s` | `%s` | %s |' % (method, target, summary))
    lines += ['', '<ResponseExample>', '', '```json %s' % title,
              json.dumps(example(spec, schema), indent=2, ensure_ascii=False), '```', '', '</ResponseExample>', '']
    return rel, '\n'.join(lines)


def hand_edited(rel):
    full = path(rel + '.mdx')
    if not os.path.exists(full):
        return False
    with open(full, encoding='utf-8') as f:
        head = f.read(2000)
    return bool(re.search(r'^generated:\s*false\s*$', head, re.M))


# ---------- navigation ----------

def find_tab(docs, product, tab):
    for p in docs['navigation'].get('products', []):
        if p.get('product') == product:
            for t in p.get('tabs', []):
                if t.get('tab') == tab:
                    return t
    raise SystemExit('docs.json has no tab "%s" in product "%s" (see %s)' % (tab, product, CONFIG))


def build(api, files):
    spec = load_spec(api['spec'])
    by = operations_by_tag(spec)
    info = {t['name']: t for t in spec.get('tags', [])}
    groups = []
    for tag in ordered_tags(spec, by):
        ops = by.get(tag) or []
        if not ops:
            continue
        versions = sorted({o[4] for o in ops}, key=lambda v: int(v[1:]))
        version = versions[-1]
        pages = []
        rel, text = object_page(api, spec, tag, info.get(tag, {}), ops, version)
        if rel:
            pages.append(rel)
            if not hand_edited(rel):
                files[rel + '.mdx'] = text
        pages += [o[0] for o in ops]
        group = {'group': tag}
        if version != 'v1':
            group['tag'] = version
        group['pages'] = pages
        groups.append(group)
    tab_groups = []
    if api.get('overview'):
        tab_groups.append({'group': 'Overview', 'pages': api['overview']})
    if api.get('resourcesGroup'):
        tab_groups.append({'group': api['resourcesGroup'], 'pages': groups})
    else:
        tab_groups += groups
    return tab_groups


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('--check', action='store_true', help='report changes without writing; exit 1 if any')
    args = ap.parse_args()

    config = load_json(CONFIG)
    docs = load_json('docs.json')
    files = {}
    for api in config['apis']:
        tab = find_tab(docs, api['product'], api['tab'])
        tab['openapi'] = api['spec']
        tab['groups'] = build(api, files)
    files['docs.json'] = json.dumps(docs, indent=2, ensure_ascii=False) + '\n'

    changed = []
    for rel, text in files.items():
        full = path(rel)
        old = open(full, encoding='utf-8').read() if os.path.exists(full) else None
        if old != text:
            changed.append(rel)
            if not args.check:
                os.makedirs(os.path.dirname(full) or '.', exist_ok=True)
                with open(full, 'w', encoding='utf-8') as f:
                    f.write(text)
    for rel in changed:
        print(('would update ' if args.check else 'updated ') + rel)
    if not changed:
        print('API reference is up to date.')
    if args.check and changed:
        sys.exit(1)


if __name__ == '__main__':
    main()
