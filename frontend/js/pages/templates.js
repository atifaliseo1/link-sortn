const TEMPLATE_CATEGORIES = ["Outreach", "Follow-up 1", "Follow-up 2", "Final Follow-up", "Negotiation", "Custom"];

async function renderTemplates(container) {
  container.innerHTML = `
    <div class="toolbar">
      <select id="tplCategoryFilter"><option value="">All Categories</option>${TEMPLATE_CATEGORIES.map(c => `<option>${c}</option>`).join("")}</select>
      <div class="spacer"></div>
      <button class="btn btn-primary btn-sm" id="addTplBtn">+ New Template</button>
    </div>
    <div id="tplGrid" class="stat-grid" style="grid-template-columns:repeat(auto-fit,minmax(280px,1fr));"></div>
  `;
  document.getElementById("tplCategoryFilter").addEventListener("change", (e) => loadTemplates(e.target.value));
  document.getElementById("addTplBtn").addEventListener("click", () => openTemplateModal());
  await loadTemplates("");
}

async function loadTemplates(category) {
  const grid = document.getElementById("tplGrid");
  const rows = await api.get("/templates" + qs({ category }));
  if (!rows.length) { grid.innerHTML = `<div class="empty-state"><div class="icon">📄</div>No templates in this category.</div>`; return; }
  grid.innerHTML = rows.map(t => `
    <div class="panel">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;">
        <div>
          <div style="font-family:var(--font-display);font-size:16px;font-weight:600;">${escapeHtml(t.name)}</div>
          <span class="badge badge-contacted" style="margin-top:6px;">${escapeHtml(t.category)}</span>
        </div>
      </div>
      <div class="kpi-mini" style="margin:10px 0 4px;">Subject</div>
      <div style="font-size:12.5px;">${escapeHtml(t.subject)}</div>
      <div class="kpi-mini" style="margin:10px 0 4px;">Body preview</div>
      <div style="font-size:12px;color:var(--text-2);white-space:pre-wrap;max-height:80px;overflow:hidden;">${escapeHtml(t.body.slice(0, 180))}${t.body.length > 180 ? "…" : ""}</div>
      <div style="margin-top:12px;display:flex;gap:8px;">
        <button class="btn btn-sm btn-ghost" data-edit="${t.id}">Edit</button>
        <button class="btn btn-sm btn-danger" data-del="${t.id}">Delete</button>
      </div>
    </div>`).join("");

  grid.querySelectorAll("[data-edit]").forEach(b => b.addEventListener("click", () => openTemplateModal(Number(b.dataset.edit))));
  grid.querySelectorAll("[data-del]").forEach(b => b.addEventListener("click", async () => {
    if (!confirm("Delete this template?")) return;
    await api.del(`/templates/${b.dataset.del}`);
    toast("Template deleted", "success");
    loadTemplates(document.getElementById("tplCategoryFilter").value);
  }));
}

async function openTemplateModal(id) {
  const isEdit = !!id;
  const t = isEdit ? await api.get(`/templates/${id}`) : { name: "", category: "Outreach", subject: "", body: "" };
  openModal({
    title: isEdit ? "Edit Template" : "New Template",
    bodyHtml: `
      <div class="form-grid">
        <div class="form-row"><label>Name</label><input id="t_name" value="${escapeHtml(t.name)}"/></div>
        <div class="form-row"><label>Category</label><select id="t_category">${TEMPLATE_CATEGORIES.map(c => `<option ${t.category === c ? "selected" : ""}>${c}</option>`).join("")}</select></div>
      </div>
      <div class="form-row"><label>Subject</label><input id="t_subject" value="${escapeHtml(t.subject)}"/></div>
      <div class="form-row"><label>Body</label><textarea id="t_body" style="min-height:220px;">${escapeHtml(t.body)}</textarea></div>
      <div class="kpi-mini">Use placeholders like {{website}}, {{first_name}}, {{niche}}, {{signature}} — they get filled in when you compose an email.</div>
    `,
    footerHtml: `<button class="btn" id="modalCancel">Cancel</button><button class="btn btn-primary" id="modalSave">${isEdit ? "Save" : "Create"}</button>`,
    onMount: () => {
      document.getElementById("modalCancel").addEventListener("click", closeModal);
      document.getElementById("modalSave").addEventListener("click", async () => {
        const payload = {
          name: document.getElementById("t_name").value.trim(),
          category: document.getElementById("t_category").value,
          subject: document.getElementById("t_subject").value,
          body: document.getElementById("t_body").value,
        };
        if (!payload.name) { toast("Name is required", "error"); return; }
        if (id) await api.put(`/templates/${id}`, payload); else await api.post("/templates", payload);
        toast("Template saved", "success");
        closeModal();
        loadTemplates("");
      });
    },
  });
}
