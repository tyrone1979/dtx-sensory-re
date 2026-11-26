# DTx-Sensory-RE corpus browser (GitHub Pages)

Static, **no-login** browser for the DTx-Sensory-RE release. Suitable as a *Database* journal `Database URL`.

## Local preview

```bash
python corpus-site/scripts/build_data.py
cd corpus-site
python -m http.server 8080
```

Open http://localhost:8080

## Deploy to GitHub Pages

Recommended: publish from the companion repo `tyrone1979/dtx-sensory-re` as the `gh-pages` branch or `/docs` folder.

```bash
# from repo root after build_data.py
# Option A: docs folder on main
mkdir -p /tmp/dtx-pages && cp -r corpus-site/* /tmp/dtx-pages/
# push /tmp/dtx-pages contents to gh-pages or docs/

# Option B: GitHub UI → Settings → Pages → Deploy from branch
```

Expected public URL (example):

`https://tyrone1979.github.io/dtx-sensory-re/`

Paper line:

`Database URL: https://tyrone1979.github.io/dtx-sensory-re/`

## Rebuild data

Whenever `dataset/benchmark/*.jsonl` changes:

```bash
python corpus-site/scripts/build_data.py
```

## Contents

| Path | Role |
|------|------|
| `index.html` | Landing + search UI |
| `css/app.css` | Styles |
| `js/app.js` | Client-side search |
| `data/meta.json` | Counts + links |
| `data/entities.json` | Entity id → surface form |
| `data/split_{test,dev,train}.json` | Compact article records |

License of browsable data: CC0 1.0 (same as figshare snapshot).
