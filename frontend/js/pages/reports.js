async function renderReports(container) {
  container.innerHTML = `
    <div class="toolbar">
      <select id="reportPeriod"><option value="weekly">Weekly</option><option value="monthly" selected>Monthly</option></select>
      <div class="spacer"></div>
      <div class="form-row" style="flex-direction:row;align-items:center;gap:6px;">
        <label style="white-space:nowrap;">Assumed revenue / link ($)</label>
        <input id="roiRevenue" type="number" value="0" style="width:100px;background:var(--ink-700);border:1px solid var(--line);color:var(--text-1);padding:7px 10px;border-radius:8px;"/>
      </div>
    </div>

    <div class="stat-grid" id="periodStats"></div>

    <div class="two-col">
      <div class="panel">
        <div class="section-header" style="margin-top:0;"><h3>Publisher Performance</h3></div>
        <div class="table-wrap"><div id="publisherPerf" class="empty-state">Loading…</div></div>
      </div>
      <div class="panel">
        <div class="section-header" style="margin-top:0;"><h3>ROI Snapshot</h3></div>
        <div id="roiPanel" class="empty-state">Loading…</div>
        <div class="section-header"><h3>Email Sequence Performance</h3></div>
        <div id="emailPerf" class="empty-state">Loading…</div>
      </div>
    </div>
  `;

  document.getElementById("reportPeriod").addEventListener("change", loadPeriodReport);
  document.getElementById("roiRevenue").addEventListener("change", loadRoi);

  await Promise.all([loadPeriodReport(), loadPublisherPerf(), loadRoi(), loadEmailPerf()]);
}

async function loadPeriodReport() {
  const period = document.getElementById("reportPeriod").value;
  const r = await api.get("/reports/period" + qs({ period }));
  document.getElementById("periodStats").innerHTML = [
    ["Emails Sent", fmtNum(r.emails_sent)],
    ["Replies", fmtNum(r.replies)],
    ["Reply Rate", r.reply_rate + "%"],
    ["New Prospects", fmtNum(r.new_prospects)],
    ["Links Published", fmtNum(r.links_published)],
    ["Total Spend", fmtMoney(r.total_spend)],
    ["Total Savings", fmtMoney(r.total_savings)],
    ["Cost / Link", fmtMoney(r.cost_per_link)],
  ].map(([l, v]) => `<div class="stat-card"><div class="label">${l}</div><div class="value">${v}</div></div>`).join("");
}

async function loadPublisherPerf() {
  const rows = await api.get("/reports/publisher-performance");
  const wrap = document.getElementById("publisherPerf");
  if (!rows.length) { wrap.className = ""; wrap.innerHTML = `<div class="empty-state">No data yet.</div>`; return; }
  const table = document.createElement("table");
  table.innerHTML = `
    <thead><tr><th>Website</th><th>DR</th><th>Emails</th><th>Replies</th><th>Posts</th><th>Spend</th></tr></thead>
    <tbody>${rows.map(r => `
      <tr><td><b>${escapeHtml(r.website)}</b></td><td>${r.dr}</td><td>${r.emails_sent}</td><td>${r.replies}</td><td>${r.guest_posts}</td><td>${fmtMoney(r.total_spend)}</td></tr>
    `).join("")}</tbody>`;
  wrap.className = ""; wrap.innerHTML = ""; wrap.appendChild(table);
}

async function loadRoi() {
  const revenue = Number(document.getElementById("roiRevenue").value) || 0;
  const r = await api.get("/reports/roi" + qs({ revenue_per_link: revenue }));
  document.getElementById("roiPanel").className = "";
  document.getElementById("roiPanel").innerHTML = `
    <div class="timeline-item"><div class="timeline-dot"></div><div class="timeline-text">Total spend: <b>${fmtMoney(r.total_spend)}</b></div></div>
    <div class="timeline-item"><div class="timeline-dot"></div><div class="timeline-text">Links published: <b>${r.links_published}</b></div></div>
    <div class="timeline-item"><div class="timeline-dot"></div><div class="timeline-text">Cost per link: <b>${fmtMoney(r.cost_per_link)}</b></div></div>
    <div class="timeline-item"><div class="timeline-dot"></div><div class="timeline-text">Estimated revenue: <b>${fmtMoney(r.estimated_revenue)}</b></div></div>
    <div class="timeline-item"><div class="timeline-dot"></div><div class="timeline-text">ROI: <b class="${r.roi_percent >= 0 ? 'value teal' : 'value rose'}" style="font-size:13px;">${r.roi_percent}%</b></div></div>
  `;
}

async function loadEmailPerf() {
  const rows = await api.get("/reports/email-performance");
  const wrap = document.getElementById("emailPerf");
  const filtered = rows.filter(r => r.sequence_step);
  if (!filtered.length) { wrap.className = ""; wrap.innerHTML = `<div class="empty-state">No sequence data yet.</div>`; return; }
  wrap.className = "";
  wrap.innerHTML = filtered.map(r => `
    <div style="margin-bottom:10px;">
      <div style="display:flex;justify-content:space-between;font-size:12.5px;margin-bottom:4px;">
        <span>${escapeHtml(r.sequence_step)}</span><span class="kpi-mini">${r.delivered}/${r.sent_count} delivered</span>
      </div>
      <div class="progress-track"><div class="progress-fill" style="width:${r.sent_count ? (r.delivered / r.sent_count * 100) : 0}%"></div></div>
    </div>`).join("");
}
