const state = {
  meta: null,
  entities: {},
  articles: [],
  loaded: new Set(),
  filtered: [],
  selected: null,
};

const $ = (id) => document.getElementById(id);

function entityText(id) {
  return state.entities[id]?.text || id;
}

function pubmedUrl(pmid) {
  return `https://pubmed.ncbi.nlm.nih.gov/${pmid}/`;
}

async function fetchJson(path) {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`Failed to load ${path}: ${res.status}`);
  return res.json();
}

async function ensureSplit(split) {
  if (state.loaded.has(split)) return;
  const file = state.meta.files[split];
  const rows = await fetchJson(`data/${file}`);
  state.articles.push(...rows);
  state.loaded.add(split);
}

async function ensureSplitsForFilter() {
  const want = $("split").value;
  if (want === "all") {
    await Promise.all(["test", "dev", "train"].map(ensureSplit));
  } else {
    await ensureSplit(want);
  }
}

function matchesQuery(article, q) {
  if (!q) return true;
  const hay = [
    article.pmid,
    article.title,
    article.abstract,
    article.subset,
    ...article.gold.flatMap((g) => [
      g.h,
      g.t,
      g.r,
      g.e,
      entityText(g.h),
      entityText(g.t),
      ...(g.s || []),
    ]),
  ]
    .join("\n")
    .toLowerCase();
  return q.split(/\s+/).filter(Boolean).every((tok) => hay.includes(tok));
}

function applyFilters() {
  const q = $("q").value.trim().toLowerCase();
  const split = $("split").value;
  const relation = $("relation").value;
  const sense = $("sense").value;
  const goldType = $("goldType").value;

  state.filtered = state.articles.filter((a) => {
    if (split !== "all" && a.split !== split) return false;
    if (goldType !== "all") {
      const gt = (a.gold_type || "").toLowerCase();
      if (goldType === "human_reviewed" && gt !== "human_reviewed") return false;
      if (goldType === "distant" && !gt.includes("distant")) return false;
    }
    if (relation !== "all" && !a.gold.some((g) => g.r === relation)) return false;
    if (sense !== "all") {
      const hit =
        a.subset === sense ||
        a.gold.some((g) => (g.s || []).includes(sense));
      if (!hit) return false;
    }
    return matchesQuery(a, q);
  });

  // Prefer showing human-reviewed first when browsing "all"
  state.filtered.sort((a, b) => {
    const rank = (x) => (x.split === "test" ? 0 : x.split === "dev" ? 1 : 2);
    const d = rank(a) - rank(b);
    if (d) return d;
    return String(a.pmid).localeCompare(String(b.pmid), undefined, { numeric: true });
  });

  renderList();
  if (state.selected) {
    const still = state.filtered.find((a) => a.pmid === state.selected.pmid && a.split === state.selected.split);
    if (!still) {
      state.selected = state.filtered[0] || null;
      renderDetail();
    }
  } else if (state.filtered[0]) {
    state.selected = state.filtered[0];
    renderDetail();
  }
}

function renderStats() {
  const m = state.meta;
  $("stats").innerHTML = `
    <span class="stat"><strong>${m.n_articles.toLocaleString()}</strong> articles</span>
    <span class="stat"><strong>${m.n_triples.toLocaleString()}</strong> triples</span>
    <span class="stat"><strong>${m.n_entities.toLocaleString()}</strong> entity IDs</span>
    <span class="stat">Train ${m.splits.train} · Dev ${m.splits.dev} · Test ${m.splits.test}</span>
  `;
  $("links").innerHTML = `
    <a href="${m.figshare}" target="_blank" rel="noopener">Figshare data DOI</a>
    <a href="${m.software}" target="_blank" rel="noopener">Software DOI</a>
    <a href="${m.github}" target="_blank" rel="noopener">GitHub</a>
    <a href="https://creativecommons.org/publicdomain/zero/1.0/" target="_blank" rel="noopener">CC0 1.0</a>
  `;
}

function renderList() {
  const list = $("list");
  const max = 200;
  const rows = state.filtered.slice(0, max);
  $("count").textContent = `(${state.filtered.length.toLocaleString()} shown${state.filtered.length > max ? `, first ${max}` : ""})`;
  $("status").textContent = state.filtered.length
    ? `Loaded splits: ${[...state.loaded].join(", ")}.`
    : "No articles match these filters.";

  list.innerHTML = rows
    .map((a) => {
      const active =
        state.selected &&
        state.selected.pmid === a.pmid &&
        state.selected.split === a.split
          ? " active"
          : "";
      const rels = [...new Set(a.gold.map((g) => g.r))];
      return `
        <button type="button" class="item${active}" data-pmid="${a.pmid}" data-split="${a.split}">
          <div class="title">${escapeHtml(a.title || "(no title)")}</div>
          <div class="meta">
            <span class="chip">PMID ${escapeHtml(a.pmid)}</span>
            <span class="chip">${escapeHtml(a.split)}</span>
            <span class="chip">${escapeHtml(a.year || "n/a")}</span>
            <span class="chip">${a.n} triple${a.n === 1 ? "" : "s"}</span>
            ${rels.map((r) => `<span class="chip rel-${r}">${r}</span>`).join("")}
          </div>
        </button>`;
    })
    .join("");

  list.querySelectorAll(".item").forEach((btn) => {
    btn.addEventListener("click", () => {
      const pmid = btn.getAttribute("data-pmid");
      const split = btn.getAttribute("data-split");
      state.selected = state.filtered.find((a) => a.pmid === pmid && a.split === split) || null;
      renderList();
      renderDetail();
    });
  });
}

function renderDetail() {
  const a = state.selected;
  const box = $("detail");
  if (!a) {
    box.innerHTML = `<p class="empty">Select an article to inspect title, abstract, and gold triples.</p>`;
    return;
  }
  const triples = a.gold
    .map((g) => {
      const senses = (g.s || []).map((s) => `<span class="chip">${escapeHtml(s)}</span>`).join(" ");
      return `
        <article class="triple">
          <div class="path">
            <span class="chip rel-${g.r}">${escapeHtml(g.r)}</span>
            ${escapeHtml(entityText(g.h))}
            <span class="mono">→</span>
            ${escapeHtml(entityText(g.t))}
          </div>
          <div class="meta mono" style="color:var(--muted);font-size:0.85rem;">
            ${escapeHtml(g.h)} · ${escapeHtml(g.t)} ${senses}
          </div>
          <div class="evidence">${escapeHtml(g.e || "")}</div>
        </article>`;
    })
    .join("");

  box.innerHTML = `
    <h3>${escapeHtml(a.title || "(no title)")}</h3>
    <dl class="kv">
      <dt>PMID</dt><dd><a href="${pubmedUrl(a.pmid)}" target="_blank" rel="noopener">${escapeHtml(a.pmid)}</a></dd>
      <dt>Split</dt><dd>${escapeHtml(a.split)} · ${escapeHtml(a.gold_type || "n/a")}</dd>
      <dt>Year</dt><dd>${escapeHtml(a.year || "n/a")}</dd>
      <dt>Subset</dt><dd>${escapeHtml(a.subset || "n/a")}</dd>
      <dt>Triples</dt><dd>${a.n}</dd>
    </dl>
    <div>
      <strong>Abstract</strong>
      <p class="abstract">${escapeHtml(a.abstract || "")}</p>
    </div>
    <div>
      <strong>Gold triples</strong>
      <div class="triples">${triples || "<p class='empty'>No triples.</p>"}</div>
    </div>
  `;
}

function escapeHtml(s) {
  return String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

async function runSearch() {
  $("status").textContent = "Loading selected splits…";
  await ensureSplitsForFilter();
  applyFilters();
}

async function boot() {
  try {
    state.meta = await fetchJson("data/meta.json");
    state.entities = await fetchJson("data/entities.json");
    renderStats();
    // Fast first paint: test + dev first
    await Promise.all([ensureSplit("test"), ensureSplit("dev")]);
    applyFilters();
    $("status").textContent = "Test and Dev loaded. Choose Train or All splits to load training data.";
  } catch (err) {
    $("status").textContent = String(err);
    console.error(err);
  }
}

$("go").addEventListener("click", () => runSearch());
$("q").addEventListener("keydown", (e) => {
  if (e.key === "Enter") runSearch();
});
["split", "relation", "sense", "goldType"].forEach((id) => {
  $(id).addEventListener("change", () => runSearch());
});

boot();
