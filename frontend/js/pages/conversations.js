async function renderConversations(container) {
  container.innerHTML = `
    <div class="two-col">
      <div class="panel" id="threadPanel"><div class="empty-state">Select a prospect on the right to view the conversation.</div></div>
      <div class="panel">
        <div class="section-header" style="margin-top:0;"><h3>Prospects with Activity</h3></div>
        <div id="convoList" class="empty-state">Loading…</div>
      </div>
    </div>
  `;
  const prospects = await api.get("/prospects");
  const listWrap = document.getElementById("convoList");
  if (!prospects.length) { listWrap.innerHTML = `<div class="empty-state">No prospects yet.</div>`; return; }

  const counts = await Promise.all(prospects.map(p => api.get(`/emails/thread/${p.id}`).then(r => ({ p, count: r.length, last: r[r.length - 1] }))));
  const withEmails = counts.filter(c => c.count > 0).sort((a, b) => new Date(b.last.created_at) - new Date(a.last.created_at));

  if (!withEmails.length) {
    listWrap.innerHTML = `<div class="empty-state">No conversations yet — send an outreach email first.</div>`;
    return;
  }

  listWrap.innerHTML = "";
  listWrap.className = "";
  withEmails.forEach(({ p, count, last }) => {
    const item = document.createElement("div");
    item.className = "timeline-item";
    item.style.cursor = "pointer";
    item.innerHTML = `
      <div class="timeline-dot"></div>
      <div>
        <div class="timeline-text"><b>${escapeHtml(p.website)}</b> <span class="kpi-mini">(${count})</span></div>
        <div class="timeline-meta">${escapeHtml((last.subject || "").slice(0, 40))} · ${timeAgo(last.created_at)}</div>
      </div>`;
    item.addEventListener("click", () => loadThread(p));
    listWrap.appendChild(item);
  });

  loadThread(withEmails[0].p);
}

async function loadThread(prospect) {
  const panel = document.getElementById("threadPanel");
  panel.innerHTML = `<div class="empty-state">Loading thread…</div>`;
  const thread = await api.get(`/emails/thread/${prospect.id}`);
  panel.innerHTML = `
    <div class="section-header" style="margin-top:0;">
      <h3>${escapeHtml(prospect.website)}</h3>
      <button class="btn btn-sm btn-primary" id="replyBtn">Reply</button>
    </div>
    <div id="threadMessages"></div>
  `;
  const msgWrap = document.getElementById("threadMessages");
  if (!thread.length) {
    msgWrap.innerHTML = `<div class="empty-state">No messages yet.</div>`;
  } else {
    msgWrap.innerHTML = thread.map(m => `
      <div class="thread-msg ${m.direction}">
        <div class="meta">${m.direction === "inbound" ? escapeHtml(m.from_email) : "You"} · ${fmtDateTime(m.created_at)} ${m.sequence_step ? "· " + m.sequence_step : ""}</div>
        <div class="subject">${escapeHtml(m.subject) || "(no subject)"}</div>
        <div class="body">${escapeHtml(m.body)}</div>
      </div>`).join("");
  }
  document.getElementById("replyBtn").addEventListener("click", () => openComposeModal(prospect.id));
}
