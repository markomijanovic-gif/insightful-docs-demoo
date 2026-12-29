# Insightful API docs (Mintlify demo)

Mocked Insightful developer documentation built on Mintlify.

Local preview: `npm i -g mint && mint dev` (http://localhost:3000)

## Generated API reference

The API reference is built from the OpenAPI files. You change the YAML; everything else follows.

| What | Where it comes from |
| --- | --- |
| Endpoint pages (parameters, body, responses, cURL, Try it) | Mintlify, straight from the OpenAPI file |
| Sidebar menu of the API reference tab (`docs.json`) | `scripts/generate-api-docs.py`, one group per OpenAPI tag |
| Object pages, such as "The Team object" | `scripts/generate-api-docs.py`, from the schema named by the tag's `x-object` |
| "Try it" only on endpoints that read data | `scripts/set-write-playground.py`, for every POST, PUT, PATCH and DELETE |
| Search index (`search-index.js`) | `scripts/build-search-index.py` |

On every push that changes an OpenAPI file, `.github/workflows/generate-api-docs.yml` runs these
scripts, checks the site with `mint validate` and commits the result. To run it yourself:

```bash
pip install pyyaml
python3 scripts/set-write-playground.py   # no Try it for writes
python3 scripts/generate-api-docs.py      # menu + object pages (--check only reports)
python3 scripts/build-search-index.py     # search index
npx mint@latest validate
```

### Add an endpoint

Add it to the OpenAPI file with a `tags` entry. It appears in that tag's group, in file order.

### Add a resource with an object page

Add a tag, and name the schema that describes the object:

```yaml
tags:
- name: Forecasts
  description: Predicted workload per team.   # becomes the page description
  x-object: Forecast                          # or {schema: Forecast, title: Workload Forecast}
```

Field descriptions, types, `required` and `example` values on the schema become the page.

### Add a new version (v3)

Put the new endpoints under `/v3/...` (or set `x-mint: {metadata: {tag: v3}}` on them). Their
group gets a "v3" badge and the sidebar filter shows a v3 button by itself. To give v3 its own
name or folder for object pages, add it to `versions` in `api-docs.config.json`:

```json
"versions": { "v3": { "name": "Manager API v3", "objectsDir": "api-reference/manager-v3/objects" } }
```

### Add a new API (another OpenAPI file)

Add one entry to `api-docs.config.json` (`spec`, `product`, `tab`, `name`, `objectsDir`), and
the product and tab to `docs.json` once. From then on the script fills the tab.

### Edit an object page by hand

Generated pages start with a "Generated from ..." note and are overwritten on the next run. To
keep your own version, add `generated: false` to the page's frontmatter.
