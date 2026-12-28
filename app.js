(function () {
  "use strict";
  const STORE_KEY = "half-vessel-stats-v1";
  const canvas = document.getElementById("stage");
  const ctx = canvas.getContext("2d");
  const statusEl = document.getElementById("status");
  const resultBox = document.getElementById("result-box");
  const btnLock = document.getElementById("btn-lock");
  const btnNext = document.getElementById("btn-next");
  const btnMode = document.getElementById("btn-mode");
  const modePill = document.getElementById("mode-pill");
  const fillLabelEl = document.getElementById("fill-label");
  const GRADES = [["S", 95], ["A", 85], ["B", 70], ["C", 55], ["D", 40], ["F", 0]];
  const gradeOf = (s) => (GRADES.find((g) => s >= g[1]) || ["F"])[0];
  const DIFFS = { normal: { label: "Normal", sigma: 6.0 }, hard: { label: "Hard", sigma: 4.0 }, extreme: { label: "Extreme", sigma: 2.8 } };
  const FILL_POOL = [0.25, 1 / 3, 0.5, 2 / 3, 0.75];

  const Y_TOP = 50, Y_BOT = 315, CX = 230;
  let mode = "daily", fillMode = "0.5", difficulty = "normal", targetVol = 0.5;
  let roundNum = 1, profile = null, fillFrac = 0.5, trueFrac = 0.5, revealed = false, dragging = false, lastResult = null;

  function seededRand(seed) {
    let s = (seed >>> 0) || 1;
    return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  }
  function loadStats() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY)) || { played: 0, total: 0, best: 0, streak: 0 }; }
    catch (_) { return { played: 0, total: 0, best: 0, streak: 0 }; }
  }
  function saveStats(st) {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(st)); } catch (_) {}
    document.getElementById("st-played").textContent = String(st.played);
    document.getElementById("st-best").textContent = st.played ? String(st.best) : "-";
    document.getElementById("st-avg").textContent = st.played ? String(Math.round(st.total / st.played)) : "-";
    document.getElementById("st-streak").textContent = String(st.streak);
  }

  function makeVessel() {
    const day = Math.floor(Date.now() / 86400000);
    const salt = fillMode.length * 17 + (difficulty === "hard" ? 41 : difficulty === "extreme" ? 89 : 0);
    const rand = seededRand(mode === "daily" ? day * 5903 + 29 + salt : (Date.now() ^ (roundNum * 6131 + salt)));
    targetVol = fillMode === "mix" ? FILL_POOL[Math.floor(rand() * FILL_POOL.length)] : Number(fillMode);
    const pctLbl = `${Math.round(targetVol * 100)}%`;
    fillLabelEl.textContent = pctLbl;

    const baseKinds = [
      { name: "Flared Glass", r: (t) => 38 + t * 105 },
      { name: "Erlenmeyer Flask", r: (t) => 135 - t * 92 },
      { name: "Cocktail Cone", r: (t) => 18 + t * 130 },
    ];
    const hardKinds = [
      { name: "Amphora", r: (t) => 44 + Math.sin(t * Math.PI) * 96 },
      { name: "Pinched Hourglass", r: (t) => 122 - Math.sin(t * Math.PI) * 86 },
      { name: "Bell Decanter", r: (t) => 36 + Math.pow(1 - t, 1.8) * 112 },
    ];
    const pool = difficulty === "normal" ? baseKinds : (difficulty === "hard" ? baseKinds.concat(hardKinds) : hardKinds.concat([{ name: "Double Bulb", r: (t) => 62 + Math.abs(Math.sin(t * Math.PI * 2)) * 78 }]));
    profile = pool[Math.floor(rand() * pool.length)];

    const N = 400, cum = [0];
    for (let i = 1; i <= N; i++) {
      const rr = profile.r(i / N);
      cum.push(cum[i - 1] + rr * rr);
    }
    const goal = cum[N] * targetVol;
    trueFrac = cum.findIndex((v) => v >= goal) / N;
    fillFrac = 0.5; revealed = false;
    resultBox.classList.add("hidden");
    btnLock.classList.remove("hidden"); btnNext.classList.add("hidden");
    statusEl.textContent = `${profile.name} (${DIFFS[difficulty].label}) — Drag for true ${pctLbl} 3D volume!`;
    draw();
  }

  function volAt(f) {
    const N = 300; let total = 0, part = 0;
    for (let i = 1; i <= N; i++) {
      const t = i / N, d = profile.r(t) ** 2;
      total += d; if (t <= f) part += d;
    }
    return (part / total) * 100;
  }
  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#091220"; ctx.fillRect(0, 0, canvas.width, canvas.height);
    const H = Y_BOT - Y_TOP;
    const buildPath = () => {
      ctx.beginPath();
      for (let i = 0; i <= 80; i++) { const t = i / 80; const x = CX - profile.r(t), y = Y_BOT - t * H; if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
      for (let i = 80; i >= 0; i--) { const t = i / 80; ctx.lineTo(CX + profile.r(t), Y_BOT - t * H); }
      ctx.closePath();
    };
    const fillY = Y_BOT - fillFrac * H;
    ctx.save(); buildPath(); ctx.clip();
    ctx.fillStyle = difficulty === "extreme" && !revealed ? "rgba(148,163,184,0.38)" : "rgba(56,189,248,0.68)";
    ctx.fillRect(0, fillY, canvas.width, Y_BOT - fillY);
    ctx.restore();
    buildPath(); ctx.strokeStyle = "#cbd5e1"; ctx.lineWidth = 3; ctx.stroke();
    ctx.strokeStyle = "#fbbf24"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(58, fillY); ctx.lineTo(canvas.width - 58, fillY); ctx.stroke();
    if (revealed) {
      const ty = Y_BOT - trueFrac * H;
      ctx.strokeStyle = "#34d399"; ctx.lineWidth = 3.5; ctx.setLineDash([7, 5]);
      ctx.beginPath(); ctx.moveTo(48, ty); ctx.lineTo(canvas.width - 48, ty); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = "#34d399"; ctx.font = "bold 12px Consolas, monospace";
      ctx.fillText(`TRUE ${Math.round(targetVol * 100)}%`, 54, ty - 8);
    }
  }
  function updateFromEvent(e) {
    const r = canvas.getBoundingClientRect();
    fillFrac = Math.max(0.05, Math.min(0.95, (Y_BOT - ((e.clientY - r.top) / r.height) * canvas.height) / (Y_BOT - Y_TOP)));
    draw();
  }
  canvas.addEventListener("pointerdown", (e) => { if (revealed) return; dragging = true; canvas.setPointerCapture(e.pointerId); updateFromEvent(e); });
  canvas.addEventListener("pointermove", (e) => { if (dragging && !revealed) updateFromEvent(e); });
  canvas.addEventListener("pointerup", () => { dragging = false; });

  btnLock.addEventListener("click", () => {
    if (revealed) return;
    revealed = true; roundNum += 1;
    const volPct = volAt(fillFrac), tPct = targetVol * 100, diff = Math.abs(volPct - tPct);
    const score = Math.round(100 * Math.exp(-0.5 * (diff / DIFFS[difficulty].sigma) ** 2));
    const grade = gradeOf(score);
    lastResult = { score, grade, vol: volPct.toFixed(1), t: Math.round(tPct), diff: DIFFS[difficulty].label };
    draw(); btnLock.classList.add("hidden"); btnNext.classList.remove("hidden");
    resultBox.innerHTML = `Score <strong>${score}/100 (${grade})</strong><br>Your fill: ${volPct.toFixed(1)}% vol (target ${Math.round(tPct)}%) &middot; True height: ${Math.round(trueFrac * 100)}%`;
    resultBox.classList.remove("hidden");
    statusEl.textContent = diff <= 2 ? "Hydrostatic genius!" : "Volume scales with radius squared!";
    const st = loadStats(); st.played += 1; st.total += score; st.best = Math.max(st.best, score); st.streak = score >= 70 ? st.streak + 1 : 0; saveStats(st);
  });
  document.querySelectorAll(".diff-btn").forEach((btn) => btn.addEventListener("click", () => {
    difficulty = btn.dataset.diff;
    document.querySelectorAll(".diff-btn").forEach((b) => { b.classList.toggle("active", b === btn); b.setAttribute("aria-pressed", String(b === btn)); });
    makeVessel();
  }));
  document.querySelectorAll(".ratio-btn").forEach((btn) => btn.addEventListener("click", () => {
    fillMode = btn.dataset.fill;
    document.querySelectorAll(".ratio-btn").forEach((b) => { b.classList.toggle("active", b === btn); b.setAttribute("aria-pressed", String(b === btn)); });
    makeVessel();
  }));
  btnNext.addEventListener("click", makeVessel);
  btnMode.addEventListener("click", () => {
    mode = mode === "daily" ? "unlimited" : "daily";
    modePill.textContent = mode === "daily" ? "Daily" : "Unlimited";
    btnMode.textContent = mode === "daily" ? "Unlimited" : "Daily";
    makeVessel();
  });
  document.getElementById("btn-share").addEventListener("click", () => {
    const txt = lastResult
      ? `Half Vessel (${lastResult.t}% · ${lastResult.diff}) — ${lastResult.score}/100 (${lastResult.grade}) · ${lastResult.vol}% vol\nhttps://rabsum.github.io/half-vessel/`
      : `Half Vessel — Liquid volume proportion game\nhttps://rabsum.github.io/half-vessel/`;
    navigator.clipboard?.writeText(txt).then(() => { statusEl.textContent = "Result copied to clipboard!"; }, () => {});
  });

  saveStats(loadStats());
  makeVessel();
})();
