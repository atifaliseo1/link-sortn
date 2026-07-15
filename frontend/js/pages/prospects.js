const PROSPECT_STATUSES = ["New", "Contacted", "Replied", "Negotiating", "Accepted", "Published", "Rejected", "Dead"];
let prospectState = { search: "", country: "", niche: "", status: "", sort_by: "created_at", sort_dir: "desc" };

async function renderProspects(container) {
  container.innerHTML = `
    <div class="toolbar">
      <div class="search-local">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
        <input id="prospectSearchInput" placeholder="Search website, owner, editor, notes…" value="${escapeHtml(prospectState.search)}"/>
      </div>
      <select id="filterCountry"><option value="">All Countries</option></select>
      <select id="filterNiche"><option value="">All Niches</option></select>
      <select id="filterStatus"><option value="">All Statuses</option>${PROSPECT_STATUSES.map(s => `<option value="${s}">${s}</option>`).join("")}</select>
      <div class="spacer"></div>
      <a class="btn btn-sm" href="/api/prospects/export.csv" target="_blank">⬇ Export CSV</a>
      <button class="btn btn-primary btn-sm" id="addProspectBtn">+ Add Prospect</button>
    </div>
    <div class="table-wrap"><div id="prospectsTable" class="empty-state">Loading…</div></div>
  `;

  const filters = await api.get("/prospects/meta/filters");
  fillSelect("filterCountry", filters.countries, prospectState.country);
  fillSelect("filterNiche", filters.niches, prospectState.niche);
  document.getElementById("filterStatus").value = prospectState.status;

  document.getElementById("prospectSearchInput").addEventListener("input", debounce((e) => {
    prospectState.search = e.target.value; loadProspectsTable();
  }, 300));
  document.getElementById("filterCountry").addEventListener("change", (e) => { prospectState.country = e.target.value; loadProspectsTable(); });
  document.getElementById("filterNiche").addEventListener("change", (e) => { prospectState.niche = e.target.value; loadProspectsTable(); });
  document.getElementById("filterStatus").addEventListener("change", (e) => { prospectState.status = e.target.value; loadProspectsTable(); });
  document.getElementById("addProspectBtn").addEventListener("click", () => openProspectModal());

  await loadProspectsTable();
}

function fillSelect(id, options, selected) {
  const el = document.getElementById(id);
  options.forEach(o => {
    const opt = document.createElement("option");
    opt.value = o; opt.textContent = o;
    if (o === selected) opt.selected = true;
    el.appendChild(opt);
  });
}

function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }

async function loadProspectsTable() {
  const wrap = document.getElementById("prospectsTable");
  wrap.className = ""; wrap.innerHTML = "";
  const rows = await api.get("/prospects" + qs(prospectState));

  if (!rows.length) {
    wrap.innerHTML = `<div class="empty-state"><div class="icon">📰</div>No prospects match these filters yet.</div>`;
    return;
  }

  const cols = [
    ["website", "Website"], ["dr", "DR"], ["traffic", "Traffic"], ["authority", "Authority"],
    ["country", "Country"], ["niche", "Niche"], ["owner", "Owner"], ["editor", "Editor"],
    ["email", "Email"], ["status", "Status"],
  ];

  const table = document.createElement("table");
  table.innerHTML = `
    <thead><tr>${cols.map(([k, l]) => `<th data-sort="${k}">${l} ${prospectState.sort_by === k ? (prospectState.sort_dir === "asc" ? "▲" : "▼") : ""}</th>`).join("")}<th>Flags</th><th></th></tr></thead>
    <tbody>
      ${rows.map(r => `
        <tr>
          <td><b>${escapeHtml(r.website)}</b>${r.notes ? `<div class="kpi-mini">${escapeHtml(r.notes.slice(0, 40))}${r.notes.length > 40 ? "…" : ""}</div>` : ""}</td>
          <td>${r.dr}</td>
          <td>${fmtNum(r.traffic)}</td>
          <td>${r.authority}</td>
          <td>${escapeHtml(r.country) || "—"}</td>
          <td>${escapeHtml(r.niche) || "—"}</td>
          <td>${escapeHtml(r.owner) || "—"}</td>
          <td>${escapeHtml(r.editor) || "—"}</td>
          <td>${escapeHtml(r.email) || "—"}</td>
          <td><span class="${badgeClass(r.status)}">${escapeHtml(r.status)}</span></td>
          <td class="tag-row">
            ${r.write_for_us ? `<span class="tag">Write For Us</span>` : ""}
            ${r.sponsored ? `<span class="tag">Sponsored</span>` : ""}
            ${r.guest_post ? `<span class="tag">Guest Post</span>` : ""}
          </td>
          <td>
            <button class="btn btn-sm btn-ghost" data-edit="${r.id}">Edit</button>
            <button class="btn btn-sm btn-ghost" data-view="${r.id}">Timeline</button>
            <button class="btn btn-sm btn-danger" data-del="${r.id}">Delete</button>
          </td>
        </tr>`).join("")}
    </tbody>
  `;
  wrap.appendChild(table);

  table.querySelectorAll("thead th[data-sort]").forEach(th => {
    th.addEventListener("click", () => {
      const key = th.dataset.sort;
      if (prospectState.sort_by === key) prospectState.sort_dir = prospectState.sort_dir === "asc" ? "desc" : "asc";
      else { prospectState.sort_by = key; prospectState.sort_dir = "asc"; }
      loadProspectsTable();
    });
  });
  table.querySelectorAll("[data-edit]").forEach(b => b.addEventListener("click", () => openProspectModal(Number(b.dataset.edit))));
  table.querySelectorAll("[data-del]").forEach(b => b.addEventListener("click", () => deleteProspect(Number(b.dataset.del))));
  table.querySelectorAll("[data-view]").forEach(b => b.addEventListener("click", () => viewProspectTimeline(Number(b.dataset.view))));
}

async function deleteProspect(id) {
  if (!confirm("Delete this prospect? This also removes related emails, negotiations, and follow-ups.")) return;
  await api.del(`/prospects/${id}`);
  toast("Prospect deleted", "success");
  loadProspectsTable();
}

async function viewProspectTimeline(id) {
  const [prospect, timeline] = await Promise.all([api.get(`/prospects/${id}`), api.get(`/prospects/${id}/timeline`)]);
  openModal({
    title: `Timeline — ${escapeHtml(prospect.website)}`,
    bodyHtml: timeline.length ? timeline.map(t => `
      <div class="timeline-item">
        <div class="timeline-dot"></div>
        <div><div class="timeline-text">${escapeHtml(t.description)}</div><div class="timeline-meta">${fmtDateTime(t.created_at)} · ${t.type}</div></div>
      </div>`).join("") : `<div class="empty-state">No activity logged yet.</div>`,
    footerHtml: `<button class="btn" id="modalCancel">Close</button>`,
    onMount: () => document.getElementById("modalCancel").addEventListener("click", closeModal),
  });
}

function openProspectModal(id) {
  const isEdit = !!id;
  const load = isEdit ? api.get(`/prospects/${id}`) : Promise.resolve({
    website: "", dr: 0, traffic: 0, authority: 0, country: "", language: "English", niche: "",
    owner: "", editor: "", email: "", socials: {}, write_for_us: false, sponsored: false,
    guest_post: false, status: "New", notes: "", spam_score: 0,
  });

  load.then(p => {
    openModal({
      title: isEdit ? `Edit Prospect` : `Add Prospect`,
      bodyHtml: `
        <div class="form-row"><label>Website *</label><input id="f_website" value="${escapeHtml(p.website)}" placeholder="example.com"/></div>
        <div class="form-grid">
          <div class="form-row"><label>Domain Rating (DR)</label><input id="f_dr" type="number" value="${p.dr}"/></div>
          <div class="form-row"><label>Organic Traffic</label><input id="f_traffic" type="number" value="${p.traffic}"/></div>
          <div class="form-row"><label>Authority Score</label><input id="f_authority" type="number" value="${p.authority}"/></div>
          <div class="form-row"><label>Spam Score</label><input id="f_spam" type="number" value="${p.spam_score}"/></div>
          <div class="form-row"><label>Country</label><input id="f_country" value="${escapeHtml(p.country)}" placeholder="US"/></div>
          <div class="form-row"><label>Language</label><input id="f_language" value="${escapeHtml(p.language)}"/></div>
          <div class="form-row"><label>Niche</label><input id="f_niche" value="${escapeHtml(p.niche)}"/></div>
          <div class="form-row"><label>Status</label>
            <select id="f_status">${PROSPECT_STATUSES.map(s => `<option ${p.status === s ? "selected" : ""}>${s}</option>`).join("")}</select>
          </div>
          <div class="form-row"><label>Owner</label><input id="f_owner" value="${escapeHtml(p.owner)}"/></div>
          <div class="form-row"><label>Editor</label><input id="f_editor" value="${escapeHtml(p.editor)}"/></div>
        </div>
        <div class="form-row"><label>Email</label><input id="f_email" value="${escapeHtml(p.email)}"/></div>
        <div class="form-grid">
          <div class="form-row"><label>LinkedIn</label><input id="f_linkedin" value="${escapeHtml(p.socials?.linkedin || "")}"/></div>
          <div class="form-row"><label>Twitter / X</label><input id="f_twitter" value="${escapeHtml(p.socials?.twitter || "")}"/></div>
          <div class="form-row"><label>Facebook</label><input id="f_facebook" value="${escapeHtml(p.socials?.facebook || "")}"/></div>
          <div class="form-row"><label>Instagram</label><input id="f_instagram" value="${escapeHtml(p.socials?.instagram || "")}"/></div>
        </div>
        <div class="pill-group">
          <label class="checkbox-row"><input type="checkbox" id="f_wfu" ${p.write_for_us ? "checked" : ""}/> Write For Us page</label>
          <label class="checkbox-row"><input type="checkbox" id="f_sponsored" ${p.sponsored ? "checked" : ""}/> Accepts Sponsored</label>
          <label class="checkbox-row"><input type="checkbox" id="f_guestpost" ${p.guest_post ? "checked" : ""}/> Accepts Guest Posts</label>
        </div>
        <div class="form-row"><label>Notes</label><textarea id="f_notes">${escapeHtml(p.notes)}</textarea></div>
        ${isEdit ? "" : `<div class="form-row"><button class="btn btn-sm" id="researchBtn" type="button">🔎 Auto-research this URL (Outreach Agent)</button></div>`}
      `,
      footerHtml: `<button class="btn" id="modalCancel">Cancel</button><button class="btn btn-primary" id="modalSave">${isEdit ? "Save Changes" : "Create Prospect"}</button>`,
      onMount: () => {
        document.getElementById("modalCancel").addEventListener("click", closeModal);
        document.getElementById("modalSave").addEventListener("click", () => saveProspect(id));
        const rb = document.getElementById("researchBtn");
        if (rb) rb.addEventListener("click", runAgentResearch);
      },
    });
  });
}

async function runAgentResearch() {
  const website = document.getElementById("f_website").value.trim();
  if (!website) { toast("Enter a website first", "error"); return; }
  const btn = document.getElementById("researchBtn");
  btn.textContent = "Researching…"; btn.disabled = true;
  try {
    const r = await api.post("/agent/research", { url: website });
    if (r.emails_found?.length) document.getElementById("f_email").value = r.emails_found[0];
    if (r.socials_found?.linkedin?.length) document.getElementById("f_linkedin").value = r.socials_found.linkedin[0];
    if (r.socials_found?.twitter?.length) document.getElementById("f_twitter").value = r.socials_found.twitter[0];
    if (r.socials_found?.facebook?.length) document.getElementById("f_facebook").value = r.socials_found.facebook[0];
    if (r.socials_found?.instagram?.length) document.getElementById("f_instagram").value = r.socials_found.instagram[0];
    const notesEl = document.getElementById("f_notes");
    notesEl.value = `Opportunity types found: ${r.opportunity_types.join(", ")}\nPages checked: ${r.pages_checked}\n` + notesEl.value;
    if (r.opportunity_types.includes("Guest Posts")) document.getElementById("f_guestpost").checked = true;
    if (r.opportunity_types.includes("Sponsored Posts")) document.getElementById("f_sponsored").checked = true;
    if (r.opportunity_types.some(t => t.startsWith("Unclassified"))) toast("Site crawled, but no clear opportunity signals found — worth a manual look.", "info");
    else toast("Research complete — fields pre-filled where possible.", "success");
  } catch (e) {
    toast("Research failed: " + e.message, "error");
  } finally {
    btn.textContent = "🔎 Auto-research this URL (Outreach Agent)"; btn.disabled = false;
  }
}

async function saveProspect(id) {
  const payload = {
    website: document.getElementById("f_website").value.trim(),
    dr: Number(document.getElementById("f_dr").value) || 0,
    traffic: Number(document.getElementById("f_traffic").value) || 0,
    authority: Number(document.getElementById("f_authority").value) || 0,
    spam_score: Number(document.getElementById("f_spam").value) || 0,
    country: document.getElementById("f_country").value.trim(),
    language: document.getElementById("f_language").value.trim() || "English",
    niche: document.getElementById("f_niche").value.trim(),
    status: document.getElementById("f_status").value,
    owner: document.getElementById("f_owner").value.trim(),
    editor: document.getElementById("f_editor").value.trim(),
    email: document.getElementById("f_email").value.trim(),
    socials: {
      linkedin: document.getElementById("f_linkedin").value.trim(),
      twitter: document.getElementById("f_twitter").value.trim(),
      facebook: document.getElementById("f_facebook").value.trim(),
      instagram: document.getElementById("f_instagram").value.trim(),
    },
    write_for_us: document.getElementById("f_wfu").checked,
    sponsored: document.getElementById("f_sponsored").checked,
    guest_post: document.getElementById("f_guestpost").checked,
    notes: document.getElementById("f_notes").value,
  };
  if (!payload.website) { toast("Website is required", "error"); return; }
  try {
    if (id) await api.put(`/prospects/${id}`, payload);
    else await api.post("/prospects", payload);
    toast(id ? "Prospect updated" : "Prospect created", "success");
    closeModal();
    loadProspectsTable();
  } catch (e) {
    toast("Save failed: " + e.message, "error");
  }
}
