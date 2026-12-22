#!/usr/bin/env python3
"""Build search-index.js for the custom search window (search.js).

Run from the repository root after changing pages, docs.json or an OpenAPI file:

    python3 scripts/build-search-index.py

The index lists endpoints, models (object pages), fields, guides and errors, each with a URL,
a breadcrumb and the product it belongs to ("scope").
"""
import json
import os
import re

import yaml

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
METHOD = re.compile(r'^(GET|POST|PUT|PATCH|DELETE|WEBHOOK) (\S+)$')


def slug(text):
    return re.sub(r'[^\w]+', '-', text.strip().lower(), flags=re.UNICODE).strip('-')


def kebab(name):
    return slug(re.sub(r'([a-z0-9])([A-Z])', r'\1-\2', name))


def read(path):
    with open(os.path.join(ROOT, path), encoding='utf-8') as f:
        return f.read()


def frontmatter(path):
    text = read(path + '.mdx')
    m = re.match(r'^---\n(.*?)\n---\n(.*)$', text, re.S)
    meta = yaml.safe_load(m.group(1)) if m else {}
    return meta or {}, (m.group(2) if m else text)


def load_spec(path):
    text = read(path)
    return json.loads(text) if path.endswith('.json') else yaml.safe_load(text)


def scope_of(product, tab):
    if tab == 'RLHF References':
        return 'rlhf'
    return 'employee' if product == 'Employee API' else 'manager'


def walk(node, trail, ctx, out):
    """Collect (page, breadcrumb, scope, openapi) for every page in the navigation."""
    if isinstance(node, str):
        out.append((node, list(trail), ctx['scope'], ctx.get('openapi')))
        return
    ctx = dict(ctx)
    if node.get('openapi'):
        ctx['openapi'] = node['openapi']
    label = node.get('tab') or node.get('group')
    if 'tab' in node:
        ctx['scope'] = scope_of(ctx['product'], node['tab'])
    new_trail = trail + [label] if label else trail
    for key in ('tabs', 'groups', 'pages'):
        for child in node.get(key, []):
            walk(child, new_trail, ctx, out)


def text_of(body):
    body = re.sub(r'```.*?```', ' ', body, flags=re.S)
    body = re.sub(r'<[^>]+>', ' ', body)
    body = re.sub(r'[#*_`|>\[\]()]', ' ', body)
    return re.sub(r'\s+', ' ', body).strip()


def main():
    docs = json.loads(read('docs.json'))
    pages = []
    for product in docs['navigation']['products']:
        walk(product, [], {'product': product['product'], 'scope': scope_of(product['product'], '')}, pages)

    specs = {}
    items = []
    seen = set()

    def add(item):
        key = (item['type'], item['url'], item['title'])
        if key not in seen:
            seen.add(key)
            items.append(item)

    for page, trail, scope, openapi in pages:
        m = METHOD.match(page)
        if m:
            method, path = m.groups()
            if method == 'WEBHOOK' or not openapi:
                continue
            spec = specs.setdefault(openapi, load_spec(openapi))
            op = spec['paths'].get(path, {}).get(method.lower())
            if not op:
                continue
            tag = (op.get('tags') or ['default'])[0]
            words = [path, op.get('operationId', ''), op.get('description', '')]
            words += [p.get('name', '') for p in op.get('parameters', []) if isinstance(p, dict)]
            words += list(op.get('responses', {}).keys())
            add({
                'type': 'endpoint', 'method': method, 'title': op.get('summary', path), 'path': path,
                'url': '/api-reference/%s/%s' % (slug(tag), slug(op.get('summary', path))),
                'crumb': trail, 'scope': scope, 'text': ' '.join(str(w) for w in words),
            })
            continue

        meta, body = frontmatter(page)
        title = meta.get('sidebarTitle') or meta.get('title') or page
        url = re.sub(r'/index$', '', '/' + page) or '/'
        is_model = '/objects/' in page
        add({
            'type': 'model' if is_model else 'guide', 'title': meta.get('title') or title, 'url': url,
            'crumb': trail, 'scope': scope,
            'text': ' '.join([meta.get('description') or '', text_of(body)[:600]]),
        })
        if is_model:
            for name, typ in re.findall(r'<ResponseField name="([^"]+)" type="([^"]*)"', body):
                add({
                    'type': 'field', 'title': name, 'detail': typ,
                    'url': url + '#param-' + kebab(name), 'crumb': trail + [meta.get('title') or title],
                    'scope': scope, 'text': '',
                })
        if page.endswith('concepts/errors'):
            crumb = trail + [meta.get('title') or title]
            for status, name, what in re.findall(r'<tr><td><b>([^<]+)</b></td><td>([^<]+)</td><td>([^<]+)</td></tr>', body):
                add({'type': 'error', 'title': '%s %s' % (status, name), 'url': url,
                     'crumb': crumb, 'scope': scope, 'text': what})
            for etype, what in re.findall(r'<tr><td><code>([^<]+)</code></td><td>([^<]+)</td></tr>', body):
                add({'type': 'error', 'title': etype, 'url': url, 'crumb': crumb, 'scope': scope, 'text': what})
        if page.endswith('concepts/rate-limits'):
            add({
                'type': 'error', 'title': '429 rate_limit', 'url': url,
                'crumb': trail + [meta.get('title') or title], 'scope': scope,
                'text': 'Too many requests Retry-After rate limit',
            })

    out = os.path.join(ROOT, 'search-index.js')
    with open(out, 'w', encoding='utf-8') as f:
        f.write('/* Generated by scripts/build-search-index.py. Do not edit by hand. */\n')
        f.write('window.__INS_SEARCH_INDEX = ')
        json.dump(items, f, ensure_ascii=False, separators=(',', ':'))
        f.write(';\n')
    counts = {}
    for i in items:
        counts[i['type']] = counts.get(i['type'], 0) + 1
    print('Wrote %d items to search-index.js: %s' % (len(items), counts))


if __name__ == '__main__':
    main()
