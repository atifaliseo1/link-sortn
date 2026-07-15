async function renderNegotiations(container) {
  container.innerHTML = `
    <div class="toolbar">
      <select id="negStatusFilter">
        <option value="">All Statuses</option>
        <option>Open</option><option>Accepted</option><option>Declined</option><option>Stalled</option>
      </select>
      <div class="spacer"></div>
      <button class="btn btn-primary btn-sm" id="newNegBtn">+ Open Negotiation</button>
    </div>
    <div class="table-wrap"><div id="negTable" class="empty-state">Loading…</div></div>
  `;
  document.getElementById("negStatusFilter").addEventListener("change", (e) => loadNegotiations(e.target.value));
  document.getElementById("newNegBtn").addEventListener("click", openNewNegotiationModal);
  await loadNegotiations("");
}

async function loadNegotiations(status) {
  const wrap = document.getElementById("negTable");
  const rows = await api.get("/negotiations" + qs({ status }));
  if (!rows.length) { wrap.className = ""; wrap.innerHTML = `<div class="empty-state"><div class="icon">🤝</div>No negotiations yet.</div>`; return; }

  const prospects = await api.get("/prospects");
  const byId = Object.fromEntries(prospects.map(p => [p.id, p]));

  const table = document.createElement("table");
  table.innerHTML = `
    <thead><tr><th>Website</th><th>Original</th><th>Current Offer</th><th>Accepted</th><th>Savings</th><th>Rounds</th><th>Status</th><th></th></tr></thead>
    <tbody>${rows.map(n => `
      <tr>
        <td><b>${escapeHtml(byId[n.prospect_id]?.website || "—")}</b></td>
        <td>${fmtMoney(n.original_price)}</td>
        <td>${fmtMoney(n.current_offer)}</td>
        <td>${n.accepted_price != null ? fmtMoney(n.accepted_price) : "—"}</td>
        <td>${n.savings ? fmtMoney(n.savings) : "—"}</td>
        <td>${n.rounds} / ${n.max_rounds}</td>
        <td><span class="${badgeClass(n.status)}">${escapeHtml(n.status)}</span></td>
        <td><button class="btn btn-sm btn-ghost" data-open="${n.id}">Open</button></td>
      </tr>`).join("")}</tbody>`;
  wrap.className = ""; wrap.innerHTML = ""; wrap.appendChild(table);
  table.querySelectorAll("[data-open]").forEach(b => b.addEventListener("click", () => openNegotiationDetail(Number(b.dataset.open), byId)));
}

async function openNewNegotiationModal() {
  const prospects = await api.get("/prospects");
  openModal({
    title: "Open Negotiation",
    bodyHtml: `
      <div class="form-row"><label>Prospect</label>
        <select id="n_prospect">${prospects.map(p => `<option value="${p.id}">${escapeHtml(p.website)}</option>`).join("")}</select>
      </div>
      <div class="form-grid">
        <div class="form-row"><label>Original Quoted Price ($)</label><input id="n_price" type="number" step="0.01" value="0"/></div>
        <div class="form-row"><label>Max Rounds</label><input id="n_rounds" type="number" value="3"/></div>
      </div>
    `,
    footerHtml: `<button class="btn" id="modalCancel">Cancel</button><button class="btn btn-primary" id="modalSave">Open</button>`,
    onMount: () => {
      document.getElementById("modalCancel").addEventListener("click", closeModal);
      document.getElementById("modalSave").addEventListener("click", async () => {
        const price = Number(document.getElementById("n_price").value) || 0;
        await api.post("/negotiations", {
          prospect_id: Number(document.getElementById("n_prospect").value),
          original_price: price, counter_offer: price, current_offer: price,
          max_rounds: Number(document.getElementById("n_rounds").value) || 3,
          status: "Open",
        });
        toast("Negotiation opened", "success");
        closeModal();
        loadNegotiations("");
      });
    },
  });
}

async function openNegotiationDetail(id, byId) {
  const n = await api.get(`/negotiations/${id}`);
  const website = byId[n.prospect_id]?.website || "Prospect";

  const render = () => `
    <div class="kpi-mini" style="margin-bottom:10px;">Original ${fmtMoney(n.original_price)} · Current ${fmtMoney(n.current_offer)} · Round ${n.rounds}/${n.max_rounds} · <span class="${badgeClass(n.status)}">${n.status}</span></div>
    <div id="negConvo" style="max-height:260px;overflow-y:auto;margin-bottom:14px;">
      ${n.conversation.length ? n.conversation.map(m => `
        <div class="thread-msg ${m.sender === "us" ? "outbound" : "inbound"}">
          <div class="meta">${m.sender === "us" ? "You" : "Publisher"}${m.price != null ? " · " + fmtMoney(m.price) : ""}</div>
          <div class="body">${escapeHtml(m.message)}</div>
        </div>`).join("") : `<div class="empty-state">No messages yet — log what they quoted to start.</div>`}
    </div>
    <div class="form-row"><label>Their message (paste what they said)</label><textarea id="neg_their_msg" placeholder="e.g. We can do $200 for a dofollow placement"></textarea></div>
    <button class="btn btn-sm" id="aiSuggestBtn" type="button" ${n.status !== "Open" ? "disabled" : ""}>✨ Suggest counter-offer (Outreach Agent)</button>
    <div class="form-grid" style="margin-top:12px;">
      <div class="form-row"><label>Our counter price ($)</label><input id="neg_counter_price" type="number" step="0.01" value="${n.current_offer || n.original_price}"/></div>
      <div class="form-row"><label>Our message</label><input id="neg_our_msg" placeholder="Our reply to send"/></div>
    </div>
  `;

  openModal({
    title: `Negotiation — ${escapeHtml(website)}`,
    bodyHtml: render(),
    footerHtml: `
      <button class="btn" id="modalCancel">Close</button>
      <button class="btn btn-danger" id="declineBtn" ${n.status !== "Open" ? "disabled" : ""}>Decline</button>
      <button class="btn" id="logTheirBtn">Log Their Message</button>
      <button class="btn" id="logOursBtn">Log Our Counter</button>
      <button class="btn btn-primary" id="acceptBtn" ${n.status !== "Open" ? "disabled" : ""}>Accept at Counter Price</button>
    `,
    onMount: () => {
      document.getElementById("modalCancel").addEventListener("click", closeModal);

      document.getElementById("aiSuggestBtn").addEventListener("click", async () => {
        const btn = document.getElementById("aiSuggestBtn");
        const theirMsg = document.getElementById("neg_their_msg").value.trim();
        if (!theirMsg) { toast("Paste their message first", "error"); return; }
        btn.textContent = "Thinking…"; btn.disabled = true;
        try {
          const suggestion = await api.post("/agent/negotiate", { negotiation_id: id, their_message: theirMsg });
          if (suggestion.counter_price != null) document.getElementById("neg_counter_price").value = suggestion.counter_price;
          document.getElementById("neg_our_msg").value = suggestion.message;
          toast("Counter-offer suggested", "success");
        } catch (e) { toast("Failed: " + e.message, "error"); }
        finally { btn.textContent = "✨ Suggest counter-offer (Outreach Agent)"; btn.disabled = false; }
      });

      document.getElementById("logTheirBtn").addEventListener("click", async () => {
        const msg = document.getElementById("neg_their_msg").value.trim();
        if (!msg) { toast("Enter their message", "error"); return; }
        await api.post(`/negotiations/${id}/message`, { sender: "them", message: msg, price: Number(document.getElementById("neg_counter_price").value) || null });
        toast("Logged", "success");
        closeModal(); loadNegotiations("");
      });
      document.getElementById("logOursBtn").addEventListener("click", async () => {
        const msg = document.getElementById("neg_our_msg").value.trim();
        if (!msg) { toast("Enter our message", "error"); return; }
        await api.post(`/negotiations/${id}/message`, { sender: "us", message: msg, price: Number(document.getElementById("neg_counter_price").value) || null });
        toast("Logged", "success");
        closeModal(); loadNegotiations("");
      });
      document.getElementById("acceptBtn").addEventListener("click", async () => {
        const price = Number(document.getElementById("neg_counter_price").value) || n.current_offer;
        await api.put(`/negotiations/${id}/accept` + qs({ accepted_price: price }));
        toast("Negotiation accepted", "success");
        closeModal(); loadNegotiations("");
      });
      document.getElementById("declineBtn").addEventListener("click", async () => {
        if (!confirm("Decline this negotiation? This closes it as too expensive / not a fit.")) return;
        await api.put(`/negotiations/${id}/decline`, {});
        toast("Negotiation declined", "success");
        closeModal(); loadNegotiations("");
      });
    },
  });
}
