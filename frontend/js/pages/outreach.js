let outreachFolder = "sent";

async function renderOutreach(container) {
  container.innerHTML = `
    <div class="toolbar">
      <div class="pill-group" id="folderTabs">
        ${["inbox", "sent", "scheduled", "drafts"].map(f => `<button class="btn btn-sm ${outreachFolder === f ? "btn-primary" : ""}" data-folder="${f}">${f[0].toUpperCase() + f.slice(1)}</button>`).join("")}
      </div>
      <div class="spacer"></div>
      <button class="btn btn-sm" id="checkInboxBtn">📥 Check Inbox (IMAP)</button>
      <button class="btn btn-primary btn-sm" id="composeBtn">✎ Compose</button>
    </div>
    <div class="table-wrap"><div id="emailsTable" class="empty-state">Loading…</div></div>
  `;
  document.getElementById("folderTabs").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-folder]");
    if (!b) return;
    outreachFolder = b.dataset.folder;
    renderOutreach(container);
  });
  document.getElementById("composeBtn").addEventListener("click", () => openComposeModal());
  document.getElementById("checkInboxBtn").addEventListener("click", checkInbox);
  await loadEmailsTable();
}

async function checkInbox() {
  const btn = document.getElementById("checkInboxBtn");
  btn.textContent = "Checking…"; btn.disabled = true;
  try {
    const r = await api.post("/emails/check-inbox", {});
    toast(`${r.new_messages} new message(s) pulled in`, "success");
    if (outreachFolder === "inbox") loadEmailsTable();
  } catch (e) {
    toast(e.message, "error");
  } finally {
    btn.textContent = "📥 Check Inbox (IMAP)"; btn.disabled = false;
  }
}

async function loadEmailsTable() {
  const wrap = document.getElementById("emailsTable");
  const rows = await api.get("/emails" + qs({ folder: outreachFolder }));
  if (!rows.length) { wrap.className = ""; wrap.innerHTML = `<div class="empty-state"><div class="icon">✉️</div>Nothing in ${outreachFolder} yet.</div>`; return; }

  const table = document.createElement("table");
  table.innerHTML = `
    <thead><tr><th>Subject</th><th>To / From</th><th>Step</th><th>Status</th><th>Date</th><th></th></tr></thead>
    <tbody>${rows.map(e => `
      <tr>
        <td><b>${escapeHtml(e.subject) || "(no subject)"}</b></td>
        <td>${escapeHtml(e.direction === "inbound" ? e.from_email : e.to_email) || "—"}</td>
        <td>${escapeHtml(e.sequence_step) || "—"}</td>
        <td><span class="${badgeClass(e.status)}">${escapeHtml(e.status)}</span></td>
        <td class="kpi-mini">${fmtDateTime(e.sent_at || e.scheduled_at || e.created_at)}</td>
        <td>
          <button class="btn btn-sm btn-ghost" data-view="${e.id}">View</button>
          ${(e.status === "draft" || e.status === "scheduled" || e.status === "failed") ? `<button class="btn btn-sm btn-primary" data-send="${e.id}">Send Now</button>` : ""}
          <button class="btn btn-sm btn-danger" data-del="${e.id}">Delete</button>
        </td>
      </tr>`).join("")}</tbody>`;
  wrap.className = ""; wrap.innerHTML = ""; wrap.appendChild(table);

  table.querySelectorAll("[data-view]").forEach(b => b.addEventListener("click", () => viewEmail(rows.find(r => r.id === Number(b.dataset.view)))));
  table.querySelectorAll("[data-send]").forEach(b => b.addEventListener("click", () => sendEmailNow(Number(b.dataset.send))));
  table.querySelectorAll("[data-del]").forEach(b => b.addEventListener("click", async () => {
    if (!confirm("Delete this email?")) return;
    await api.del(`/emails/${b.dataset.del}`);
    toast("Email deleted", "success");
    loadEmailsTable();
  }));
}

function viewEmail(e) {
  if (!e) return;
  openModal({
    title: escapeHtml(e.subject) || "(no subject)",
    bodyHtml: `
      <div class="kpi-mini" style="margin-bottom:10px;">
        ${e.direction === "inbound" ? `From: ${escapeHtml(e.from_email)}` : `To: ${escapeHtml(e.to_email)}`} · ${fmtDateTime(e.created_at)}
      </div>
      <div class="thread-msg ${e.direction === "inbound" ? "inbound" : "outbound"}" style="max-width:100%;">
        <div class="body">${escapeHtml(e.body)}</div>
      </div>`,
    footerHtml: `<button class="btn" id="modalCancel">Close</button>`,
    onMount: () => document.getElementById("modalCancel").addEventListener("click", closeModal),
  });
}

async function sendEmailNow(id) {
  try {
    await api.post(`/emails/${id}/send`, {});
    toast("Email sent", "success");
    loadEmailsTable();
  } catch (e) {
    toast("Send failed: " + e.message, "error");
  }
}

async function openComposeModal(prospectIdPreset) {
  const [prospects, templates, settings] = await Promise.all([
    api.get("/prospects"), api.get("/templates"), api.get("/settings"),
  ]);

  openModal({
    title: "Compose Email",
    bodyHtml: `
      <div class="form-row"><label>Prospect</label>
        <select id="m_prospect">${prospects.map(p => `<option value="${p.id}" data-email="${escapeHtml(p.email)}" ${prospectIdPreset === p.id ? "selected" : ""}>${escapeHtml(p.website)}</option>`).join("")}</select>
      </div>
      <div class="form-grid">
        <div class="form-row"><label>Template</label>
          <select id="m_template"><option value="">— Blank —</option>${templates.map(t => `<option value="${t.id}">${escapeHtml(t.name)}</option>`).join("")}</select>
        </div>
        <div class="form-row"><label>Sequence Step</label>
          <select id="m_step"><option>Email 1</option><option>Follow-up 1</option><option>Follow-up 2</option><option>Final Follow-up</option></select>
        </div>
      </div>
      <div class="form-row"><label>To</label><input id="m_to" placeholder="editor@example.com"/></div>
      <div class="form-row"><label>Subject</label><input id="m_subject"/></div>
      <div class="form-row"><label>Body</label><textarea id="m_body" style="min-height:180px;"></textarea></div>
      <div class="form-row"><label>Schedule for (optional)</label><input id="m_schedule" type="date"/></div>
      <button class="btn btn-sm" id="aiDraftBtn" type="button">✨ Draft with Outreach Agent</button>
    `,
    footerHtml: `
      <button class="btn" id="modalCancel">Cancel</button>
      <button class="btn" id="saveDraftBtn">Save as Draft</button>
      <button class="btn btn-primary" id="sendNowBtn">Send Now</button>`,
    onMount: () => {
      const prospectSel = document.getElementById("m_prospect");
      const syncTo = () => {
        const opt = prospectSel.selectedOptions[0];
        document.getElementById("m_to").value = opt?.dataset.email || "";
      };
      prospectSel.addEventListener("change", syncTo);
      syncTo();

      document.getElementById("m_template").addEventListener("change", async (e) => {
        if (!e.target.value) return;
        const t = templates.find(t => t.id === Number(e.target.value));
        const p = prospects.find(p => p.id === Number(prospectSel.value));
        const rendered = await api.post(`/templates/${t.id}/render`, {
          website: p?.website || "", first_name: "there", niche: p?.niche || "",
          recent_article: "your latest post", article_detail: "the approach you took",
          pitch_idea: "a data-backed piece your readers would find useful",
          signature: settings.signature || "Best regards",
        });
        document.getElementById("m_subject").value = rendered.subject;
        document.getElementById("m_body").value = rendered.body;
      });

      document.getElementById("aiDraftBtn").addEventListener("click", async () => {
        const btn = document.getElementById("aiDraftBtn");
        btn.textContent = "Drafting…"; btn.disabled = true;
        try {
          const draft = await api.post("/agent/draft-email", {
            prospect_id: Number(prospectSel.value),
            sequence_step: document.getElementById("m_step").value,
          });
          document.getElementById("m_subject").value = draft.subject;
          document.getElementById("m_body").value = draft.body;
          toast("Draft generated", "success");
        } catch (e) { toast("Draft failed: " + e.message, "error"); }
        finally { btn.textContent = "✨ Draft with Outreach Agent"; btn.disabled = false; }
      });

      document.getElementById("modalCancel").addEventListener("click", closeModal);
      document.getElementById("saveDraftBtn").addEventListener("click", () => submitCompose("draft"));
      document.getElementById("sendNowBtn").addEventListener("click", () => submitCompose("send"));
    },
  });
}

async function submitCompose(mode) {
  const prospectId = Number(document.getElementById("m_prospect").value);
  const scheduled = document.getElementById("m_schedule").value;
  const payload = {
    prospect_id: prospectId,
    direction: "outbound",
    folder: scheduled ? "scheduled" : "drafts",
    subject: document.getElementById("m_subject").value,
    body: document.getElementById("m_body").value,
    to_email: document.getElementById("m_to").value.trim(),
    status: scheduled ? "scheduled" : "draft",
    sequence_step: document.getElementById("m_step").value,
    scheduled_at: scheduled || null,
  };
  if (!payload.to_email) { toast("Recipient email is required", "error"); return; }
  try {
    const created = await api.post("/emails", payload);
    if (mode === "send") {
      await api.post(`/emails/${created.id}/send`, {});
      toast("Email sent", "success");
    } else {
      toast(scheduled ? "Email scheduled" : "Draft saved", "success");
    }
    closeModal();
    if (RENDERERS && CURRENT_PAGE === "outreach") loadEmailsTable();
  } catch (e) {
    toast("Failed: " + e.message, "error");
  }
}
