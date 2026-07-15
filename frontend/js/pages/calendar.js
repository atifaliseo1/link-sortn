let calState = { year: new Date().getFullYear(), month: new Date().getMonth() };

async function renderCalendar(container) {
  container.innerHTML = `
    <div class="toolbar">
      <button class="btn btn-sm" id="calPrev">← Prev</button>
      <div class="page-sub" id="calLabel" style="font-size:13px;"></div>
      <button class="btn btn-sm" id="calNext">Next →</button>
      <div class="spacer"></div>
      <button class="btn btn-primary btn-sm" id="scheduleBtn">+ Schedule Follow-up</button>
    </div>
    <div class="two-col">
      <div class="panel"><div id="calGrid"></div></div>
      <div class="panel">
        <div class="section-header" style="margin-top:0;"><h3>Pending Follow-ups</h3></div>
        <div id="pendingList" class="empty-state">Loading…</div>
      </div>
    </div>
  `;
  document.getElementById("calPrev").addEventListener("click", () => { shiftMonth(-1); renderCalendarBody(); });
  document.getElementById("calNext").addEventListener("click", () => { shiftMonth(1); renderCalendarBody(); });
  document.getElementById("scheduleBtn").addEventListener("click", openScheduleModal);
  await renderCalendarBody();
}

function shiftMonth(delta) {
  let m = calState.month + delta, y = calState.year;
  if (m < 0) { m = 11; y--; } if (m > 11) { m = 0; y++; }
  calState.month = m; calState.year = y;
}

async function renderCalendarBody() {
  const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  document.getElementById("calLabel").textContent = `${monthNames[calState.month]} ${calState.year}`;

  const followups = await api.get("/followups");
  const byDate = {};
  followups.forEach(f => { (byDate[f.due_date] = byDate[f.due_date] || []).push(f); });

  const first = new Date(calState.year, calState.month, 1);
  const startDow = first.getDay();
  const daysInMonth = new Date(calState.year, calState.month + 1, 0).getDate();
  const todayStr = new Date().toISOString().slice(0, 10);

  let cells = "";
  ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].forEach(d => cells += `<div class="cal-day-label">${d}</div>`);
  for (let i = 0; i < startDow; i++) cells += `<div></div>`;
  for (let d = 1; d <= daysInMonth; d++) {
    const dateStr = `${calState.year}-${String(calState.month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    const events = byDate[dateStr] || [];
    cells += `<div class="cal-cell ${dateStr === todayStr ? "today" : ""}">
      <div class="date-num">${d}</div>
      ${events.slice(0, 3).map(e => `<div class="cal-event" title="${escapeHtml(e.type)}">${escapeHtml(e.type)}</div>`).join("")}
      ${events.length > 3 ? `<div class="kpi-mini">+${events.length - 3} more</div>` : ""}
    </div>`;
  }
  document.getElementById("calGrid").innerHTML = `<div class="calendar-grid">${cells}</div>`;

  const pending = followups.filter(f => f.status === "Pending").sort((a, b) => a.due_date.localeCompare(b.due_date));
  const listEl = document.getElementById("pendingList");
  if (!pending.length) { listEl.innerHTML = `<div class="empty-state">Nothing pending — you're caught up.</div>`; return; }
  listEl.className = "";
  listEl.innerHTML = pending.map(f => `
    <div class="timeline-item">
      <div class="timeline-dot"></div>
      <div style="flex:1;">
        <div class="timeline-text"><b>${escapeHtml(f.website || "Prospect")}</b> — ${escapeHtml(f.type)}</div>
        <div class="timeline-meta">Due ${fmtDate(f.due_date)}</div>
      </div>
      <div style="display:flex;gap:4px;">
        <button class="btn btn-sm btn-ghost" data-done="${f.id}">Mark Sent</button>
        <button class="btn btn-sm btn-danger" data-skip="${f.id}">Skip</button>
      </div>
    </div>`).join("");
  listEl.querySelectorAll("[data-done]").forEach(b => b.addEventListener("click", async () => {
    await api.put(`/followups/${b.dataset.done}`, { ...pending.find(p => p.id === Number(b.dataset.done)), status: "Sent" });
    toast("Marked as sent", "success");
    renderCalendarBody();
  }));
  listEl.querySelectorAll("[data-skip]").forEach(b => b.addEventListener("click", async () => {
    await api.put(`/followups/${b.dataset.skip}`, { ...pending.find(p => p.id === Number(b.dataset.skip)), status: "Skipped" });
    toast("Skipped", "success");
    renderCalendarBody();
  }));
}

async function openScheduleModal() {
  const prospects = await api.get("/prospects");
  openModal({
    title: "Schedule Follow-up",
    bodyHtml: `
      <div class="form-row"><label>Prospect</label>
        <select id="fu_prospect">${prospects.map(p => `<option value="${p.id}">${escapeHtml(p.website)}</option>`).join("")}</select>
      </div>
      <div class="form-row"><label>Type</label>
        <select id="fu_type"><option>Day 3</option><option>Day 7</option><option>Day 14</option><option>Custom</option></select>
      </div>
      <div class="form-row" id="fu_custom_date_row" style="display:none;"><label>Custom Due Date</label><input id="fu_custom_date" type="date"/></div>
      <div class="kpi-mini">Day 3/7/14 auto-compute from today. Choose Custom to set an exact date.</div>
    `,
    footerHtml: `<button class="btn" id="modalCancel">Cancel</button><button class="btn btn-primary" id="modalSave">Schedule</button>`,
    onMount: () => {
      document.getElementById("fu_type").addEventListener("change", (e) => {
        document.getElementById("fu_custom_date_row").style.display = e.target.value === "Custom" ? "flex" : "none";
      });
      document.getElementById("modalCancel").addEventListener("click", closeModal);
      document.getElementById("modalSave").addEventListener("click", async () => {
        const type = document.getElementById("fu_type").value;
        const payload = { prospect_id: Number(document.getElementById("fu_prospect").value), type };
        if (type === "Custom") payload.due_date = document.getElementById("fu_custom_date").value;
        await api.post("/followups", payload);
        toast("Follow-up scheduled", "success");
        closeModal();
        renderCalendarBody();
      });
    },
  });
}
