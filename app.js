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
  const GRADES = [["S", 95], ["A", 85], ["B", 70], ["C", 55], ["D", 40], ["F", 0]];
  const gradeOf = (s) => (GRADES.find((g) => s >= g[1]) || ["F"])[0];

  const Y_TOP = 50, Y_BOT = 315, CX = 230;
  let mode = "daily", roundNum = 1, profile = null, fillFrac = 0.5, trueFrac = 0.5, revealed = false, dragging = false, lastResult = null;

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

  // Profiles are circularly symmetric solids of revolution (V = integral pi * r(t)^2 dt)
  function makeVessel() {
    const day = Math.floor(Date.now() / 86400000);
    const rand = seededRand(mode === "daily" ? day * 5903 + 29 : (Date.now() ^ (roundNum * 6131)));
    const kinds = [
      { name: "Flared Glass", r: (t) => 38 + t * 105 },
      { name: "Erlenmeyer Flask", r: (t) => 135 - t * 92 },
      { name: "Cocktail Cone", r: (t) => 18 + t * 130 },
      { name: "Amphora", r: (t) => 48 + Math.sin(t * Math.PI) * 90 * (0.7 + rand() * 0.4) },
      { name: "Pinched Vase", r: (t) => 118 - Math.sin(t * Math.PI) * 72 },
    ];
    profile = kinds[Math.floor(rand() * kinds.length)];
    // Numerical integration from bottom (t=0) to top (t=1)
    const N = 400;
    const cum = [0];
    for (let i = 1; i <= N; i++) {
      const rr = profile.r(i / N);
      cum.push(cum[i - 1] + rr * rr);
    }
    const half = cum[N] / 2;
    trueFrac = cum.findIndex((v) => v >= half) / N;
    fillFrac = 0.5; revealed = false;
    resultBox.classList.add("hidden");
    btnLock.classList.remove("hidden"); btnNext.classList.add("hidden");
    statusEl.textContent = `${profile.name} — Drag the water level to true 50% 3D volume (NOT half height!).`;
    draw();
  }

  function volAt(f) {
    const N = 300;
    let total = 0, part = 0;
    for (let i = 1; i <= N; i++) {
      const t = i / N;
      const d = profile.r(t) ** 2;
      total += d;
      if (t <= f) part += d;
    }
    return (part / total) * 100;
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#091220"; ctx.fillRect(0, 0, canvas.width, canvas.height);
    const H = Y_BOT - Y_TOP;

    const buildPath = () => {
      ctx.beginPath();
      for (let i = 0; i <= 80; i++) {
        const t = i / 80;
        const y = Y_BOT - t * H;
        const x = CX - profile.r(t);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      for (let i = 80; i >= 0; i--) {
        const t = i / 80;
        const y = Y_BOT - t * H;
        const x = CX + profile.r(t);
        ctx.lineTo(x, y);
      }
      ctx.closePath();
    };

    // Clip liquid inside glass silhouette
    const fillY = Y_BOT - fillFrac * H;
    ctx.save();
    buildPath();
    ctx.clip();
    ctx.fillStyle = "rgba(56,189,248,0.68)";
    ctx.fillRect(0, fillY, canvas.width, Y_BOT - fillY);
    ctx.fillStyle = "rgba(186,230,253,0.45)";
    ctx.fillRect(0, fillY, canvas.width, 6);
    ctx.restore();

    // Glass outline
    buildPath();
    ctx.strokeStyle = "#cbd5e1"; ctx.lineWidth = 3; ctx.stroke();

    // Player handle line
    ctx.strokeStyle = "#fbbf24"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(58, fillY); ctx.lineTo(canvas.width - 58, fillY); ctx.stroke();

    if (revealed) {
      const ty = Y_BOT - trueFrac * H;
      ctx.strokeStyle = "#34d399"; ctx.lineWidth = 3.5; ctx.setLineDash([7, 5]);
      ctx.beginPath(); ctx.moveTo(48, ty); ctx.lineTo(canvas.width - 48, ty); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = "#34d399"; ctx.font = "bold 12px Consolas, monospace";
      ctx.fillText("TRUE 50%", 54, ty - 8);
    }
  }

  function updateFromEvent(e) {
    const r = canvas.getBoundingClientRect();
    const y = ((e.clientY - r.top) / r.height) * canvas.height;
    fillFrac = Math.max(0.05, Math.min(0.95, (Y_BOT - y) / (Y_BOT - Y_TOP)));
    draw();
  }
  canvas.addEventListener("pointerdown", (e) => { if (revealed) return; dragging = true; canvas.setPointerCapture(e.pointerId); updateFromEvent(e); });
  canvas.addEventListener("pointermove", (e) => { if (dragging && !revealed) updateFromEvent(e); });
  canvas.addEventListener("pointerup", () => { dragging = false; });

  btnLock.addEventListener("click", () => {
    if (revealed) return;
    revealed = true; roundNum += 1;
    const volPct = volAt(fillFrac);
    const diff = Math.abs(volPct - 50);
    const score = Math.round(100 * Math.exp(-0.5 * (diff / 6) ** 2));
    const grade = gradeOf(score);
    lastResult = { score, grade, vol: volPct.toFixed(1) };
    draw();
    btnLock.classList.add("hidden"); btnNext.classList.remove("hidden");
    resultBox.innerHTML = `Score <strong>${score}/100 (${grade})</strong><br>Your fill: ${volPct.toFixed(1)}% volume (${Math.round(fillFrac * 100)}% height) &middot; True 50% at ${Math.round(trueFrac * 100)}% height`;
    resultBox.classList.remove("hidden");
    statusEl.textContent = diff <= 2 ? "Hydrostatic genius!" : "Remember volume scales with radius squared!";
    const st = loadStats();
    st.played += 1; st.total += score; st.best = Math.max(st.best, score); st.streak = score >= 70 ? st.streak + 1 : 0;
    saveStats(st);
  });
  btnNext.addEventListener("click", makeVessel);
  btnMode.addEventListener("click", () => {
    mode = mode === "daily" ? "unlimited" : "daily";
    modePill.textContent = mode === "daily" ? "Daily" : "Unlimited";
    btnMode.textContent = mode === "daily" ? "Unlimited" : "Daily";
    makeVessel();
  });
  document.getElementById("btn-share").addEventListener("click", () => {
    const txt = lastResult
      ? `Half Vessel — ${lastResult.score}/100 (${lastResult.grade}) · ${lastResult.vol}% volume\nhttps://rabsum.github.io/half-vessel/`
      : `Half Vessel — True 50% liquid volume game\nhttps://rabsum.github.io/half-vessel/`;
    navigator.clipboard?.writeText(txt).then(() => { statusEl.textContent = "Result copied to clipboard!"; }, () => {});
  });

  saveStats(loadStats());
  makeVessel();
})();
