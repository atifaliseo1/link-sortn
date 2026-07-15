async function renderContacts(container) {
  container.innerHTML = `
    <div class="toolbar">
      <div class="search-local">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
        <input id="contactSearchInput" placeholder="Search name, company, email…"/>
      </div>
      <div class="spacer"></div>
      <button class="btn btn-primary btn-sm" id="addContactBtn">+ Add Contact</button>
    </div>
    <div class="table-wrap"><div id="contactsTable" class="empty-state">Loading…</div></div>
  `;
  document.getElementById("contactSearchInput").addEventListener("input", debounce((e) => loadContactsTable(e.target.value), 300));
  document.getElementById("addContactBtn").addEventListener("click", () => openContactModal());
  await loadContactsTable("");
}

async function loadContactsTable(search) {
  const wrap = document.getElementById("contactsTable");
  const rows = await api.get("/contacts" + qs({ search }));
  if (!rows.length) { wrap.className = ""; wrap.innerHTML = `<div class="empty-state"><div class="icon">👤</div>No contacts saved yet.</div>`; return; }

  const table = document.createElement("table");
  table.innerHTML = `
    <thead><tr><th>Name</th><th>Position</th><th>Company</th><th>Email</th><th>Phone</th><th>Relationship</th><th></th></tr></thead>
    <tbody>${rows.map(c => `
      <tr>
        <td><b>${escapeHtml(c.name) || "—"}</b></td>
        <td>${escapeHtml(c.position) || "—"}</td>
        <td>${escapeHtml(c.company) || "—"}</td>
        <td>${escapeHtml(c.email) || "—"}</td>
        <td>${escapeHtml(c.phone) || "—"}</td>
        <td>
          <div class="progress-track" style="width:80px;"><div class="progress-fill" style="width:${c.relationship_score}%"></div></div>
          <span class="kpi-mini">${c.relationship_score}/100</span>
        </td>
        <td>
          <button class="btn btn-sm btn-ghost" data-edit="${c.id}">Edit</button>
          <button class="btn btn-sm btn-danger" data-del="${c.id}">Delete</button>
        </td>
      </tr>`).join("")}</tbody>`;
  wrap.className = ""; wrap.innerHTML = ""; wrap.appendChild(table);
  table.querySelectorAll("[data-edit]").forEach(b => b.addEventListener("click", () => openContactModal(Number(b.dataset.edit))));
  table.querySelectorAll("[data-del]").forEach(b => b.addEventListener("click", async () => {
    if (!confirm("Delete this contact?")) return;
    await api.del(`/contacts/${b.dataset.del}`);
    toast("Contact deleted", "success");
    loadContactsTable(document.getElementById("contactSearchInput").value);
  }));
}

async function openContactModal(id) {
  const isEdit = !!id;
  const [contact, prospects] = await Promise.all([
    isEdit ? api.get(`/contacts/${id}`) : Promise.resolve({
      name: "", position: "", company: "", email: "", phone: "", linkedin: "", twitter: "",
      facebook: "", instagram: "", notes: "", relationship_score: 50, prospect_id: null,
    }),
    api.get("/prospects"),
  ]);

  openModal({
    title: isEdit ? "Edit Contact" : "Add Contact",
    bodyHtml: `
      <div class="form-grid">
        <div class="form-row"><label>Name</label><input id="c_name" value="${escapeHtml(contact.name)}"/></div>
        <div class="form-row"><label>Position</label><input id="c_position" value="${escapeHtml(contact.position)}"/></div>
        <div class="form-row"><label>Company</label><input id="c_company" value="${escapeHtml(contact.company)}"/></div>
        <div class="form-row"><label>Linked Website</label>
          <select id="c_prospect"><option value="">— None —</option>${prospects.map(p => `<option value="${p.id}" ${contact.prospect_id === p.id ? "selected" : ""}>${escapeHtml(p.website)}</option>`).join("")}</select>
        </div>
        <div class="form-row"><label>Email</label><input id="c_email" value="${escapeHtml(contact.email)}"/></div>
        <div class="form-row"><label>Phone</label><input id="c_phone" value="${escapeHtml(contact.phone)}"/></div>
        <div class="form-row"><label>LinkedIn</label><input id="c_linkedin" value="${escapeHtml(contact.linkedin)}"/></div>
        <div class="form-row"><label>Twitter/X</label><input id="c_twitter" value="${escapeHtml(contact.twitter)}"/></div>
        <div class="form-row"><label>Facebook</label><input id="c_facebook" value="${escapeHtml(contact.facebook)}"/></div>
        <div class="form-row"><label>Instagram</label><input id="c_instagram" value="${escapeHtml(contact.instagram)}"/></div>
        <div class="form-row"><label>Relationship Score (0-100)</label><input id="c_score" type="number" min="0" max="100" value="${contact.relationship_score}"/></div>
      </div>
      <div class="form-row"><label>Notes</label><textarea id="c_notes">${escapeHtml(contact.notes)}</textarea></div>
    `,
    footerHtml: `<button class="btn" id="modalCancel">Cancel</button><button class="btn btn-primary" id="modalSave">${isEdit ? "Save Changes" : "Create Contact"}</button>`,
    onMount: () => {
      document.getElementById("modalCancel").addEventListener("click", closeModal);
      document.getElementById("modalSave").addEventListener("click", async () => {
        const payload = {
          prospect_id: document.getElementById("c_prospect").value ? Number(document.getElementById("c_prospect").value) : null,
          name: document.getElementById("c_name").value.trim(),
          position: document.getElementById("c_position").value.trim(),
          company: document.getElementById("c_company").value.trim(),
          email: document.getElementById("c_email").value.trim(),
          phone: document.getElementById("c_phone").value.trim(),
          linkedin: document.getElementById("c_linkedin").value.trim(),
          twitter: document.getElementById("c_twitter").value.trim(),
          facebook: document.getElementById("c_facebook").value.trim(),
          instagram: document.getElementById("c_instagram").value.trim(),
          relationship_score: Number(document.getElementById("c_score").value) || 0,
          notes: document.getElementById("c_notes").value,
        };
        if (!payload.name) { toast("Name is required", "error"); return; }
        try {
          if (id) await api.put(`/contacts/${id}`, payload);
          else await api.post("/contacts", payload);
          toast(id ? "Contact updated" : "Contact created", "success");
          closeModal();
          loadContactsTable("");
        } catch (e) { toast("Save failed: " + e.message, "error"); }
      });
    },
  });
}
