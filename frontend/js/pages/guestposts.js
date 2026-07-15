const GP_STATUSES = ["Pitched", "Writing", "Submitted", "Published", "Rejected"];

async function renderGuestPosts(container) {
  container.innerHTML = `
    <div class="toolbar">
      <select id="gpStatusFilter"><option value="">All Statuses</option>${GP_STATUSES.map(s => `<option>${s}</option>`).join("")}</select>
      <div class="spacer"></div>
      <button class="btn btn-primary btn-sm" id="addGpBtn">+ New Guest Post</button>
    </div>
    <div class="table-wrap"><div id="gpTable" class="empty-state">Loading…</div></div>
  `;
  document.getElementById("gpStatusFilter").addEventListener("change", (e) => loadGuestPosts(e.target.value));
  document.getElementById("addGpBtn").addEventListener("click", () => openGuestPostModal());
  await loadGuestPosts("");
}

async function loadGuestPosts(status) {
  const wrap = document.getElementById("gpTable");
  const rows = await api.get("/guest-posts" + qs({ status }));
  if (!rows.length) { wrap.className = ""; wrap.innerHTML = `<div class="empty-state"><div class="icon">📝</div>No guest posts tracked yet.</div>`; return; }

  const table = document.createElement("table");
  table.innerHTML = `
    <thead><tr><th>Website</th><th>Title</th><th>Anchor</th><th>Target URL</th><th>Price</th><th>Publish Date</th><th>Status</th><th>Invoice</th><th>Payment</th><th></th></tr></thead>
    <tbody>${rows.map(g => `
      <tr>
        <td><b>${escapeHtml(g.website) || "—"}</b></td>
        <td>${escapeHtml(g.title) || "—"}</td>
        <td>${escapeHtml(g.anchor) || "—"}</td>
        <td>${g.target_url ? `<a class="link-quiet" href="${escapeHtml(g.target_url)}" target="_blank">${escapeHtml(g.target_url).slice(0, 30)}…</a>` : "—"}</td>
        <td>${fmtMoney(g.price)}</td>
        <td>${fmtDate(g.publish_date)}</td>
        <td><span class="${badgeClass(g.status)}">${escapeHtml(g.status)}</span></td>
        <td class="kpi-mini">${escapeHtml(g.invoice_status)}</td>
        <td class="kpi-mini">${escapeHtml(g.payment_status)}</td>
        <td><button class="btn btn-sm btn-ghost" data-edit="${g.id}">Edit</button><button class="btn btn-sm btn-danger" data-del="${g.id}">Del</button></td>
      </tr>`).join("")}</tbody>`;
  wrap.className = ""; wrap.innerHTML = ""; wrap.appendChild(table);
  table.querySelectorAll("[data-edit]").forEach(b => b.addEventListener("click", () => openGuestPostModal(Number(b.dataset.edit), rows)));
  table.querySelectorAll("[data-del]").forEach(b => b.addEventListener("click", async () => {
    if (!confirm("Delete this guest post?")) return;
    await api.del(`/guest-posts/${b.dataset.del}`);
    toast("Deleted", "success");
    loadGuestPosts(document.getElementById("gpStatusFilter").value);
  }));
}

async function openGuestPostModal(id, cachedRows) {
  const isEdit = !!id;
  const [prospects, existing] = await Promise.all([
    api.get("/prospects"),
    isEdit ? Promise.resolve((cachedRows || []).find(r => r.id === id)) : Promise.resolve(null),
  ]);
  const g = existing || { prospect_id: prospects[0]?.id, title: "", article_url: "", anchor: "", target_url: "", price: 0, publish_date: "", status: "Pitched", invoice_status: "Not Sent", payment_status: "Unpaid", notes: "" };

  openModal({
    title: isEdit ? "Edit Guest Post" : "New Guest Post",
    bodyHtml: `
      <div class="form-row"><label>Prospect Website</label>
        <select id="g_prospect">${prospects.map(p => `<option value="${p.id}" ${g.prospect_id === p.id ? "selected" : ""}>${escapeHtml(p.website)}</option>`).join("")}</select>
      </div>
      <div class="form-row"><label>Article Title</label><input id="g_title" value="${escapeHtml(g.title)}"/></div>
      <div class="form-grid">
        <div class="form-row"><label>Anchor Text</label><input id="g_anchor" value="${escapeHtml(g.anchor)}"/></div>
        <div class="form-row"><label>Target URL</label><input id="g_target" value="${escapeHtml(g.target_url)}"/></div>
        <div class="form-row"><label>Article URL (once live)</label><input id="g_article_url" value="${escapeHtml(g.article_url)}"/></div>
        <div class="form-row"><label>Price ($)</label><input id="g_price" type="number" step="0.01" value="${g.price}"/></div>
        <div class="form-row"><label>Publish Date</label><input id="g_date" type="date" value="${g.publish_date || ""}"/></div>
        <div class="form-row"><label>Status</label><select id="g_status">${GP_STATUSES.map(s => `<option ${g.status === s ? "selected" : ""}>${s}</option>`).join("")}</select></div>
        <div class="form-row"><label>Invoice Status</label><select id="g_invoice"><option>Not Sent</option><option>Sent</option><option>Paid</option></select></div>
        <div class="form-row"><label>Payment Status</label><select id="g_payment"><option>Unpaid</option><option>Paid</option><option>Refunded</option></select></div>
      </div>
      <div class="form-row"><label>Notes</label><textarea id="g_notes">${escapeHtml(g.notes || "")}</textarea></div>
    `,
    footerHtml: `<button class="btn" id="modalCancel">Cancel</button><button class="btn btn-primary" id="modalSave">${isEdit ? "Save" : "Create"}</button>`,
    onMount: () => {
      document.getElementById("g_invoice").value = g.invoice_status;
      document.getElementById("g_payment").value = g.payment_status;
      document.getElementById("modalCancel").addEventListener("click", closeModal);
      document.getElementById("modalSave").addEventListener("click", async () => {
        const payload = {
          prospect_id: Number(document.getElementById("g_prospect").value),
          title: document.getElementById("g_title").value,
          article_url: document.getElementById("g_article_url").value,
          anchor: document.getElementById("g_anchor").value,
          target_url: document.getElementById("g_target").value,
          price: Number(document.getElementById("g_price").value) || 0,
          publish_date: document.getElementById("g_date").value || null,
          status: document.getElementById("g_status").value,
          invoice_status: document.getElementById("g_invoice").value,
          payment_status: document.getElementById("g_payment").value,
          notes: document.getElementById("g_notes").value,
        };
        if (id) await api.put(`/guest-posts/${id}`, payload); else await api.post("/guest-posts", payload);
        toast("Saved", "success");
        closeModal();
        loadGuestPosts("");
      });
    },
  });
}
