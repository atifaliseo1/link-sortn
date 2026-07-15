const LI_STATUSES = ["Requested", "Live", "Removed", "Rejected"];

async function renderLinkInsertions(container) {
  container.innerHTML = `
    <div class="toolbar">
      <select id="liStatusFilter"><option value="">All Statuses</option>${LI_STATUSES.map(s => `<option>${s}</option>`).join("")}</select>
      <div class="spacer"></div>
      <button class="btn btn-primary btn-sm" id="addLiBtn">+ New Link Insertion</button>
    </div>
    <div class="table-wrap"><div id="liTable" class="empty-state">Loading…</div></div>
  `;
  document.getElementById("liStatusFilter").addEventListener("change", (e) => loadLinkInsertions(e.target.value));
  document.getElementById("addLiBtn").addEventListener("click", () => openLinkInsertionModal());
  await loadLinkInsertions("");
}

async function loadLinkInsertions(status) {
  const wrap = document.getElementById("liTable");
  const rows = await api.get("/link-insertions" + qs({ status }));
  if (!rows.length) { wrap.className = ""; wrap.innerHTML = `<div class="empty-state"><div class="icon">🔗</div>No link insertions tracked yet.</div>`; return; }

  const table = document.createElement("table");
  table.innerHTML = `
    <thead><tr><th>Website</th><th>Page URL</th><th>Anchor</th><th>Target URL</th><th>Price</th><th>Inserted</th><th>Status</th><th></th></tr></thead>
    <tbody>${rows.map(l => `
      <tr>
        <td><b>${escapeHtml(l.website) || "—"}</b></td>
        <td>${l.page_url ? `<a class="link-quiet" href="${escapeHtml(l.page_url)}" target="_blank">${escapeHtml(l.page_url).slice(0, 30)}…</a>` : "—"}</td>
        <td>${escapeHtml(l.anchor) || "—"}</td>
        <td>${escapeHtml(l.target_url) || "—"}</td>
        <td>${fmtMoney(l.price)}</td>
        <td>${fmtDate(l.date_inserted)}</td>
        <td><span class="${badgeClass(l.status)}">${escapeHtml(l.status)}</span></td>
        <td><button class="btn btn-sm btn-ghost" data-edit="${l.id}">Edit</button><button class="btn btn-sm btn-danger" data-del="${l.id}">Del</button></td>
      </tr>`).join("")}</tbody>`;
  wrap.className = ""; wrap.innerHTML = ""; wrap.appendChild(table);
  table.querySelectorAll("[data-edit]").forEach(b => b.addEventListener("click", () => openLinkInsertionModal(Number(b.dataset.edit), rows)));
  table.querySelectorAll("[data-del]").forEach(b => b.addEventListener("click", async () => {
    if (!confirm("Delete this link insertion?")) return;
    await api.del(`/link-insertions/${b.dataset.del}`);
    toast("Deleted", "success");
    loadLinkInsertions(document.getElementById("liStatusFilter").value);
  }));
}

async function openLinkInsertionModal(id, cachedRows) {
  const isEdit = !!id;
  const [prospects, existing] = await Promise.all([
    api.get("/prospects"),
    isEdit ? Promise.resolve((cachedRows || []).find(r => r.id === id)) : Promise.resolve(null),
  ]);
  const l = existing || { prospect_id: prospects[0]?.id, page_url: "", anchor: "", target_url: "", price: 0, date_inserted: "", status: "Requested", notes: "" };

  openModal({
    title: isEdit ? "Edit Link Insertion" : "New Link Insertion",
    bodyHtml: `
      <div class="form-row"><label>Prospect Website</label>
        <select id="li_prospect">${prospects.map(p => `<option value="${p.id}" ${l.prospect_id === p.id ? "selected" : ""}>${escapeHtml(p.website)}</option>`).join("")}</select>
      </div>
      <div class="form-row"><label>Existing Page URL</label><input id="li_page" value="${escapeHtml(l.page_url)}"/></div>
      <div class="form-grid">
        <div class="form-row"><label>Anchor Text</label><input id="li_anchor" value="${escapeHtml(l.anchor)}"/></div>
        <div class="form-row"><label>Target URL</label><input id="li_target" value="${escapeHtml(l.target_url)}"/></div>
        <div class="form-row"><label>Price ($)</label><input id="li_price" type="number" step="0.01" value="${l.price}"/></div>
        <div class="form-row"><label>Date Inserted</label><input id="li_date" type="date" value="${l.date_inserted || ""}"/></div>
        <div class="form-row"><label>Status</label><select id="li_status">${LI_STATUSES.map(s => `<option ${l.status === s ? "selected" : ""}>${s}</option>`).join("")}</select></div>
      </div>
      <div class="form-row"><label>Notes</label><textarea id="li_notes">${escapeHtml(l.notes || "")}</textarea></div>
    `,
    footerHtml: `<button class="btn" id="modalCancel">Cancel</button><button class="btn btn-primary" id="modalSave">${isEdit ? "Save" : "Create"}</button>`,
    onMount: () => {
      document.getElementById("modalCancel").addEventListener("click", closeModal);
      document.getElementById("modalSave").addEventListener("click", async () => {
        const payload = {
          prospect_id: Number(document.getElementById("li_prospect").value),
          page_url: document.getElementById("li_page").value,
          anchor: document.getElementById("li_anchor").value,
          target_url: document.getElementById("li_target").value,
          price: Number(document.getElementById("li_price").value) || 0,
          date_inserted: document.getElementById("li_date").value || null,
          status: document.getElementById("li_status").value,
          notes: document.getElementById("li_notes").value,
        };
        if (id) await api.put(`/link-insertions/${id}`, payload); else await api.post("/link-insertions", payload);
        toast("Saved", "success");
        closeModal();
        loadLinkInsertions("");
      });
    },
  });
}
