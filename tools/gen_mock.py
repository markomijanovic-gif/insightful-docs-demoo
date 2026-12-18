"""Build mock-api.js routes from the OpenAPI specs in the docs repo."""
import json, re, sys, yaml, datetime
repo = sys.argv[1]
SPECS = ["api-reference/v1/openapi.yaml", "api-reference/v2/openapi.yaml", "api-reference/ecommerce/openapi.json"]
NOW = "2026-12-18T09:30:00Z"

def load(p):
    t = open(f"{repo}/{p}", encoding="utf-8").read()
    return json.loads(t) if p.endswith(".json") else yaml.safe_load(t)

def resolve(spec, node, depth=0):
    if isinstance(node, dict) and "$ref" in node:
        path = node["$ref"].lstrip("#/").split("/")
        cur = spec
        for k in path: cur = cur[k]
        extra = {k: v for k, v in node.items() if k != "$ref"}
        return resolve(spec, {**cur, **extra}, depth)
    return node

def example(spec, s, depth=0):
    s = resolve(spec, s or {})
    if depth > 8: return None
    if "example" in s: return s["example"]
    if s.get("examples"): return s["examples"][0]
    if "allOf" in s:
        out = {}
        for sub in s["allOf"]:
            v = example(spec, sub, depth + 1)
            if isinstance(v, dict): out.update(v)
        return out
    for k in ("oneOf", "anyOf"):
        if k in s: return example(spec, s[k][0], depth + 1)
    if "default" in s: return s["default"]
    if s.get("enum"): return s["enum"][0]
    t = s.get("type")
    if isinstance(t, list): t = next((x for x in t if x != "null"), None)
    if t == "object" or "properties" in s:
        return {k: example(spec, v, depth + 1) for k, v in (s.get("properties") or {}).items()}
    if t == "array": return [example(spec, s.get("items", {}), depth + 1)]
    if t == "integer": return 1
    if t == "number": return 1.5
    if t == "boolean": return True
    f = s.get("format")
    if f == "date-time": return NOW
    if f == "uuid": return "550e8400-e29b-41d4-a716-446655440000"
    if f == "email": return "user@example.com"
    if f == "uri": return "https://example.com"
    return "string"

def body_of(spec, resp):
    resp = resolve(spec, resp)
    c = (resp.get("content") or {}).get("application/json")
    if not c: return None
    if "example" in c: return c["example"]
    return example(spec, c.get("schema", {}))

routes = []
for p in SPECS:
    spec = load(p)
    bases = [re.sub(r"^https?://", "", s["url"]).rstrip("/") for s in spec.get("servers", [])]
    secured = bool(spec.get("security"))
    for path, item in (spec.get("paths") or {}).items():
        for method, op in item.items():
            if method not in ("get", "post", "put", "patch", "delete"): continue
            responses = op.get("responses", {})
            ok = next((c for c in responses if c.startswith("2")), "200")
            req = None; required = []
            rb = resolve(spec, op.get("requestBody") or {})
            if rb:
                sch = resolve(spec, rb.get("content", {}).get("application/json", {}).get("schema", {}))
                required = sch.get("required", [])
            errs = {c: body_of(spec, r) for c, r in responses.items() if c[0] in "45"}
            routes.append({
                "m": method.upper(), "bases": bases,
                "re": "^" + re.sub(r"\\\{[^}]+\\\}", "([^/?#]+)", re.escape(path)) + "/?(?:[?#].*)?$",
                "params": re.findall(r"\{([^}]+)\}", path),
                "op": op.get("operationId"), "status": int(ok),
                "body": body_of(spec, responses.get(ok, {})) if ok in responses else None,
                "required": required, "secured": secured, "errors": errs,
            })
js_tpl = open(sys.argv[2], encoding="utf-8").read()
out = js_tpl.replace("/*__ROUTES__*/[]", json.dumps(routes, ensure_ascii=False))
open(f"{repo}/mock-api.js", "w", encoding="utf-8").write(out)
print(len(routes), "routes")
