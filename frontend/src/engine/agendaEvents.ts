// @ts-nocheck
import {
  HOUR_START, LSK, PPH, QH, addY, clone, dayDiff,
  esc, fmtD, fmtDL, fmtDW, fmtDur, fmtH, fromMin, nowMin,
  pad, parse, plural, toMin, todayY, uid, validT, validY, weekStart, ymd
} from './agendaHelpers';
import {
  FileStore, autoBackupCheck, chime, doBackup, inferMimeType, initAudio,
  normSettings, pickDocImport, resetPastorAvatar, setPastorAvatar, toast
} from './agendaStorage';
import {
  S, ST, Store, Undo, cat, ensureSettings, findOcc, isRec, matches,
  suggestAll, travelSegs
} from './agendaCore';
import {
  disableWebPush, enableWebPush, getWebPushStatus, testWebPush
} from '../services/webPush';
import {
  $, $$, TABS, addPerson, applyProposal, applySug, askRevRate, bdayMsgs,
  bdayTemplates, checkReminders, clearRevPlan, delItem, downloadPDF,
  exportToAppleCalendar, goToAgenda, goalOpenKey, goalRestart, goalStats,
  listToPDF, notify, openAnexos, openRevDetail, openRevPanel,
  openStudyDash, parsePeople, patchOcc, patchSub, pinch, pinchBegin,
  pinchEnd, pinchTarget, pinchUpdate, putItem, render, renderChat,
  renderPop, resetZoom, revVisible, saveSettings, schedulePinchEnd,
  scheduleRender, sendChat, setTab, summaryText, toggleGoalCell,
  toggleRevVis, updateHeader, warnConflicts, weekNav
} from './agendaRenderers';
import {
  ask, askDate, askPassword, blankItem, closeModal, copyOcc, copyText,
  deleteSeriesFrom, navMonthJump, openActivityAttachment, openEditor,
  openEscala, openHoliday, openIdeias, openNotifHistory, openPeopleDay,
  openPrayer, openQuickNote, openResched, openRotina, openTravel, seed,
  showModal
} from './agendaModals';

export function navPeriod(k, fromArrow) {
  if (S.view === "day") {
    if (fromArrow) resetZoom();
    S.cursor = addY(S.cursor, k);
  }
  else if (S.view === "week") {
    if (S.tab === "agenda" && weekNav(k, fromArrow)) return;
    S.cursor = addY(S.cursor, 7 * k);
  }
  else if (S.view === "list") {
    S.listRange = "cursor";
    S.cursor = addY(S.cursor, 7 * k);
  }
  else if (S.view === "custom") {
    if (S.customDays && S.customDays.length) {
      S.customDays = S.customDays.map((d) => addY(d, 7 * k));
    }
    S.cursor = addY(S.cursor, 7 * k);
  } else if (S.view === "year") {
    const c = parse(S.cursor);
    S.cursor = ymd(new Date(c.getFullYear() + k, 0, 1));
  } else {
    const c = parse(S.cursor);
    S.cursor = ymd(new Date(c.getFullYear(), c.getMonth() + k, 1));
  }
  render();
}
export let drag = null;
export let sel = null;
export let quick = null;
export function quarterAt(col, y) {
  const r = col.getBoundingClientRect();
  return Math.max(HOUR_START * 60, Math.min(1440 - 15, HOUR_START * 60 + Math.floor((y - r.top) / QH) * 15));
}
export function colAtX(x) {
  return $$(".g-col").find((c) => {
    const r = c.getBoundingClientRect();
    return x >= r.left && x < r.right;
  });
}
export function spanGeom(d1, d2) {
  const days = S._gridDays || [];
  if (!days.length) return null;
  let [a, b] = d1 <= d2 ? [d1, d2] : [d2, d1];
  if (b < days[0] || a > days[days.length - 1]) return null;
  if (a < days[0]) a = days[0];
  if (b > days[days.length - 1]) b = days[days.length - 1];
  const i = days.indexOf(a);
  const k = days.indexOf(b) - i + 1;
  const n = days.length;
  return { left: `calc(${i / n * 100}% + 2px)`, width: `calc(${k / n * 100}% - 4px)` };
}
export function spanBox(d1, d2, lo, hi, label, dashed) {
  const layer = $(".g-span");
  const g = spanGeom(d1, d2);
  if (!layer || !g) return [];
  const x = document.createElement("div");
  x.className = "selbox" + (dashed ? " ghostspan" : "");
  x.style.left = g.left;
  x.style.width = g.width;
  x.style.top = (lo - HOUR_START * 60) / 60 * PPH + "px";
  x.style.height = Math.max(QH, (hi - lo) / 60 * PPH) + "px";
  x.textContent = label;
  layer.appendChild(x);
  return [x];
}
export function startSel(e) {
  const col = e.target.closest(".g-col");
  if (!col) return;
  if (e.pointerType === "touch" && S.touchLocked && !(S.pasteMode && S.clip)) {
    return;
  }
  if (S.readOnly) {
    toast("Esta agenda está disponível só para leitura.");
    return;
  }
  S.dragging = true;
  const m = quarterAt(col, e.clientY);
  sel = {
    col,
    date: col.dataset.date,
    date2: col.dataset.date,
    a: m,
    b: m,
    x0: e.clientX,
    y0: e.clientY,
    touch: e.pointerType === "touch",
    moved: false,
    boxes: []
  };
}
export function drawSel() {
  const lo = Math.min(sel.a, sel.b);
  const hi = Math.max(sel.a, sel.b) + 15;
  sel.boxes.forEach((x) => x.remove());
  const n = Math.abs(dayDiff(sel.date, sel.date2)) + 1;
  sel.boxes = spanBox(
    sel.date,
    sel.date2,
    lo,
    hi,
    `${fmtH(fromMin(lo))}–${fmtH(fromMin(Math.min(hi, 1439)))}${n > 1 ? ` · ${n} dias` : ""}`
  );
}
export function moveSel(e) {
  if (!sel.moved) {
    if (Math.hypot(e.clientX - sel.x0, e.clientY - sel.y0) < 6) return;
    if (sel.touch) {
      cancelSel();
      return;
    }
    sel.moved = true;
  }
  e.preventDefault();
  sel.b = quarterAt(sel.col, e.clientY);
  const c = colAtX(e.clientX);
  if (c) sel.date2 = c.dataset.date;
  drawSel();
}
export function cancelSel() {
  if (sel) sel.boxes.forEach((x) => x.remove());
  sel = null;
  S.dragging = false;
  if (S.pendingRender) render();
}
export function endSel() {
  const s = sel;
  sel = null;
  S.dragging = false;
  s.boxes.forEach((x) => x.remove());
  const lo = Math.min(s.a, s.b);
  const hi = Math.max(s.a, s.b) + 15;
  const [d1, d2] = s.date <= s.date2 ? [s.date, s.date2] : [s.date2, s.date];
  if (S.pendingRender) render();
  if (S.pasteMode && S.clip) {
    S.suppressClick = Date.now();
    pasteAt(s.date, s.a);
    return;
  }
  if (!s.moved) {
    const now = Date.now();
    const lt = S.lastTap;
    S.lastTap = { date: s.date, a: s.a, at: now };
    if (!lt || lt.date !== s.date || lt.a !== s.a || now - lt.at > 450) return;
    S.lastTap = null;
  }
  const col = $(`.g-col[data-date="${d1}"]`);
  if (!col) return;
  S.suppressClick = Date.now();
  showQuick(col, lo, hi, d2);
}
export function showQuick(col, a, b, last) {
  const el = document.createElement("div");
  el.className = "quick";
  el.style.top = (a - HOUR_START * 60) / 60 * PPH + "px";
  el.style.height = Math.max(QH, (b - a) / 60 * PPH) + "px";
  const multi = last && last > col.dataset.date;
  const g = spanGeom(col.dataset.date, last || col.dataset.date);
  const layer = $(".g-span");
  if (g && layer) {
    el.style.left = g.left;
    el.style.width = g.width;
  } else {
    el.style.left = "2px";
    el.style.right = "2px";
  }
  const range = multi ? `${fmtDW(col.dataset.date)} a ${fmtDW(last)}, ` : "";
  el.innerHTML = `<input aria-label="Nova atividade ${range || "em " + fmtDL(col.dataset.date) + ", "}${fmtH(
    fromMin(a)
  )}" placeholder="${range}${fmtH(fromMin(a))}–${fmtH(fromMin(Math.min(b, 1439)))} · escreva e tecle Enter">`;
  (g && layer ? layer : col).appendChild(el);
  const inp = el.querySelector("input");
  const extra = [];
  const q = quick = { el, inp, date: col.dataset.date, last: multi ? last : null, a, b, extra };
  inp.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter") {
      ev.preventDefault();
      commitQuick(q);
    } else if (ev.key === "Escape") {
      ev.stopPropagation();
      q.cancel = true;
      inp.blur();
    }
  });
  inp.addEventListener("blur", () => commitQuick(q));
  inp.focus();
}
export function commitQuick(q) {
  if (q.done) return;
  q.done = true;
  if (quick === q) quick = null;
  const t = q.inp.value.trim();
  q.el.remove();
  q.extra.forEach((x) => x.remove());
  if (q.cancel || !t) {
    scheduleRender();
    return;
  }
  const it = blankItem({ date: q.date, start: fromMin(q.a), end: fromMin(Math.min(q.b, 1439)) });
  it.title = t.slice(0, 120);
  it.history = [{ at: Date.now(), text: q.last ? `Criada de ${fmtDW(q.date)} a ${fmtDW(q.last)}` : "Criada" }];
  if (q.last) {
    it.recur = { freq: "daily", days: [], until: q.last };
    it.span = true;
  }
  putItem(it);
  for (let d = q.date; d <= (q.last || q.date); d = addY(d, 1)) warnConflicts(d, it.start, it.end, it.id);
}
export function pasteAt(date, startMin) {
  const c = S.clip;
  if (!c) return;
  if (S.readOnly) {
    toast("Esta agenda está disponível só para leitura.");
    return;
  }
  const s0 = Math.max(0, Math.min(1439 - 15, startMin));
  const e0 = Math.min(1439, s0 + c.dur);
  const it = blankItem({ date, start: fromMin(s0), end: fromMin(e0) });
  Object.assign(it, {
    title: c.title,
    category: c.category,
    priority: c.priority,
    notes: c.notes,
    goal: c.goal ? clone(c.goal) : { enabled: false, target: 5, done: 0 },
    subtasks: clone(c.subtasks || []),
    links: clone(c.links),
    files: clone(c.files),
    reminder: c.reminder,
    tstyle: c.tstyle ? clone(c.tstyle) : null,
    color: c.color || it.color || "",
    history: [{ at: Date.now(), text: "Criada por copiar e colar" }]
  });
  const last = addY(date, c.days - 1);
  if (c.days > 1) {
    it.recur = { freq: "daily", days: [], until: last };
    it.span = true;
  }
  putItem(it);
  S.pasteMode = false;
  render();
  toast(`“${c.title}” colada em ${fmtDW(date)}${c.days > 1 ? ` a ${fmtDW(last)}` : ""}, ${fmtH(it.start)}–${fmtH(it.end)}.`);
  for (let d = date; d <= last; d = addY(d, 1)) warnConflicts(d, it.start, it.end, it.id);
}
export function shiftSeries(id, delta, ns, ne, hist) {
  const it = clone(S.items.get(id));
  if (!it) return;
  const ov = {};
  for (const [k, v] of Object.entries(it.overrides || {})) {
    const nv = { ...v };
    if (nv.start === it.start && nv.end === it.end) {
      delete nv.start;
      delete nv.end;
    }
    if (nv.date) nv.date = addY(nv.date, delta);
    ov[addY(k, delta)] = nv;
  }
  it.overrides = ov;
  it.date = addY(it.date, delta);
  if (it.recur && it.recur.until) it.recur.until = addY(it.recur.until, delta);
  it.start = ns;
  it.end = ne;
  it.span = true;
  it.history = [...it.history || [], { at: Date.now(), text: hist }].slice(-30);
  putItem(it);
}
export function applySpanMerged(o, nd, _first, last) {
  const it = clone(S.items.get(o.id));
  if (!it) return;
  const until = it.recur.until;
  if (until && last !== until) {
    render();
    toast("Esta atividade continua em outros dias. Para mudar o período, abra os detalhes.", "warn");
    return;
  }
  if (nd < it.date) it.date = nd;
  else it.recur = { ...it.recur, until: nd };
  it.span = true;
  it.history = [...it.history || [], { at: Date.now(), text: `Período alterado para ${fmtDW(it.date)} a ${fmtDW(it.recur.until)}` }].slice(-30);
  putItem(it);
  render();
  toast(`“${it.title}” agora ocupa de ${fmtDW(it.date)} a ${fmtDW(it.recur.until)}.`);
}
export function applySpan(o, nd) {
  const it = clone(S.items.get(o.id));
  if (!it) return;
  if (!isRec(it)) {
    const [a, b] = nd < it.date ? [nd, it.date] : [it.date, nd];
    const orig = it.date;
    const st = it.status;
    Object.assign(it, { date: a, recur: { freq: "daily", days: [], until: b }, overrides: {}, status: "planejada", span: true });
    if (st && st !== "planejada") it.overrides[orig] = { status: st };
    it.history = [...it.history || [], { at: Date.now(), text: `Ampliada para ${fmtDW(a)} a ${fmtDW(b)}` }].slice(-30);
    putItem(it);
    render();
    toast(`“${it.title}” agora ocupa de ${fmtDW(a)} a ${fmtDW(b)}, das ${fmtH(it.start)} às ${fmtH(it.end)}.`);
    for (let d = a; d <= b; d = addY(d, 1)) warnConflicts(d, it.start, it.end, it.id);
    return;
  }
  if (it.recur.freq === "daily") {
    if (nd < it.date) it.date = nd;
    else if (it.recur.until && nd > it.recur.until) it.recur.until = nd;
    else {
      render();
      toast("Esses dias já fazem parte desta atividade.");
      return;
    }
    it.history = [...it.history || [], { at: Date.now(), text: `Ampliada até ${fmtDW(nd)}` }].slice(-30);
    putItem(it);
    render();
    toast(`“${it.title}” ampliada até ${fmtDW(nd)}.`);
    return;
  }
  render();
  toast("Esta atividade já se repete em dias da semana escolhidos.", "warn");
}
export function tripleToggleDone(key) {
  const inp = $(".ev-inp");
  if (inp) {
    const cur = findOcc(key);
    if (cur) inp.value = cur.item.title;
    inp.blur();
  }
  if (sel) cancelSel();
  drag = null;
  S.dragging = false;
  S.suppressClick = Date.now();
  const o = findOcc(key);
  if (!o) return;
  if (o.isSub) {
    patchSub(o, { done: !o.sub.done });
    render();
    return;
  }
  if (o.item.project) {
    // projeto: três cliques marcam o projeto inteiro (todos os dias e todas as fases) como feito
    const it = clone(S.items.get(o.id));
    const wasDone = it.status === "concluida";
    it.status = wasDone ? "planejada" : "concluida";
    for (const k of Object.keys(it.overrides || {})) if (it.overrides[k] && it.overrides[k].status) delete it.overrides[k].status;
    const ph = it.project.phases || [];
    if (!wasDone) {
      it.project.prevDone = ph.map((x) => !!x.done);
      ph.forEach((x) => x.done = true);
    } else {
      const pv = it.project.prevDone || [];
      ph.forEach((x, i) => x.done = !!pv[i]);
      delete it.project.prevDone;
    }
    it._phEdited = true;
    it.history = [...it.history || [], { at: Date.now(), text: wasDone ? "Projeto desmarcado (3 cliques)" : "Projeto concluído (3 cliques)" }].slice(-30);
    putItem(it);
    render();
    toast(wasDone ? `Projeto “${it.title}” voltou para planejado.` : `Projeto “${it.title}” concluído, com todas as fases. Três cliques de novo desfazem.`);
    return;
  }
  const done = o.status === "concluida";
  patchOcc(o, { status: done ? "planejada" : "concluida" }, { hist: done ? "Desmarcada (3 cliques)" : "Concluída (3 cliques)" });
  render();
  toast(done ? `“${o.item.title}” voltou para planejada.` : `“${o.item.title}” concluída. Três cliques de novo desfazem.`);
}
export function startInline(el, o) {
  if (S.readOnly) {
    openEditor(o.key);
    return;
  }
  const t = el.querySelector(".ev-t");
  if (!t) return;
  const inp = document.createElement("input");
  inp.className = "ev-inp";
  inp.value = o.item.title;
  inp.setAttribute("aria-label", "Nome da atividade");
  t.replaceWith(inp);
  inp.focus();
  inp.select();
  let done = false;
  const finish = (save) => {
    if (done) return;
    done = true;
    const v = inp.value.trim();
    const cur = S.items.get(o.id);
    if (save && v && cur && v !== cur.title) {
      const it = clone(cur);
      it.title = v.slice(0, 120);
      putItem(it);
    }
    scheduleRender();
  };
  inp.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter") {
      ev.preventDefault();
      inp.blur();
    } else if (ev.key === "Escape") {
      ev.stopPropagation();
      done = true;
      scheduleRender();
      inp.blur();
    }
  });
  inp.addEventListener("blur", () => finish(true));
}
export function forceEditor(key, preset) {
  if (sel) cancelSel();
  drag = null;
  S.dragging = false;
  S.suppressClick = 0;
  openEditor(key, preset);
}
export function mselClear(soft) {
  S.msel.clear();
  if (soft) {
    $$(".is-msel").forEach((x) => x.classList.remove("is-msel"));
    const c = $(".selchip");
    if (c && !S.selMode) c.remove();
    else if (c) render();
    return;
  }
  render();
}
export function mselToggle(key) {
  if (!key) return;
  const o = findOcc(key);
  if (!o) return;
  if (S.msel.has(key)) S.msel.delete(key);
  else S.msel.add(key);
  render();
}
export async function mselDelete() {
  const occs = [...S.msel].map(findOcc).filter((o) => o && !o.isSub);
  if (!occs.length) {
    mselClear();
    return;
  }
  if (S.readOnly) {
    toast("Esta agenda está disponível só para leitura.");
    return;
  }
  const anyRec = occs.some((o) => o.rec);
  const ok = await ask(
    occs.length === 1 ? "Apagar atividade" : `Apagar ${occs.length} atividades`,
    `${occs.slice(0, 6).map((o) => `“${o.item.title}” (${fmtDW(o.date)})`).join(", ")}${occs.length > 6 ? ` e mais ${occs.length - 6}` : ""}.${anyRec ? " Algumas se repetem: apagar somente os dias selecionados ou todas as repetições desses dias em diante?" : ""} Dá para desfazer com ⌘+Z.`,
    anyRec ? [{ label: "Cancelar", value: null }, { label: "Somente estes dias", value: "one" }, { label: "Todas desses dias em diante", value: "from", kind: "btn-danger" }] : [{ label: "Cancelar", value: null }, { label: "Apagar", value: "y", kind: "btn-danger" }]
  );
  if (!ok) return;
  const done = /* @__PURE__ */ new Set();
  if (ok === "from") {
    const firstBy = /* @__PURE__ */ new Map();
    occs.filter((o) => o.rec).forEach((o) => {
      if (!firstBy.has(o.id) || o.origDate < firstBy.get(o.id)) firstBy.set(o.id, o.origDate);
    });
    for (const [id, from] of firstBy) deleteSeriesFrom(id, from);
  }
  for (const o of occs) {
    if (o.rec && ok === "from") continue;
    if (o.rec) patchOcc(o, { deleted: true });
    else if (!done.has(o.id)) {
      done.add(o.id);
      delItem(o.id);
    }
  }
  S.msel.clear();
  S.selMode = false;
  render();
  toast(`${occs.length} ${plural(occs.length, "atividade apagada", "atividades apagadas")}. ⌘+Z desfaz.`);
}
export function mselMoveBy(keys, dd, dm) {
  let n = 0;
  const seenSpan = /* @__PURE__ */ new Set();
  for (const k of keys) {
    const o = findOcc(k);
    if (!o || o.isSub) continue;
    const dur = toMin(o.end) - toMin(o.start);
    const s0 = Math.max(0, Math.min(1439 - Math.max(15, dur), toMin(o.start) + dm));
    const ns = fromMin(s0);
    const ne = fromMin(Math.min(1439, s0 + dur));
    if (o.item.span && o.rec) {
      if (seenSpan.has(o.id)) continue;
      seenSpan.add(o.id);
      shiftSeries(o.id, dd, ns, ne, `Movida junto com outras (${dd ? (dd > 0 ? "+" : "") + dd + " dia(s)" : "mesmo dia"}, ${fmtH(ns)})`);
      n++;
      continue;
    }
    const nd = addY(o.date, dd);
    if (nd === o.date && ns === o.start) continue;
    const patch = { date: nd, start: ns, end: ne };
    if (!o.rec) patch.kept = false;
    patchOcc(o, patch, { hist: `Movida junto com outras de ${fmtDW(o.date)} ${fmtH(o.start)} para ${fmtDW(nd)} ${fmtH(ns)}` });
    n++;
  }
  const moved = [...keys].map((k) => {
    const o = findOcc(k);
    return o;
  });
  S.msel.clear();
  S.selMode = false;
  render();
  toast(`${n} ${plural(n, "atividade movida", "atividades movidas")}${dd ? ` ${Math.abs(dd)} ${plural(Math.abs(dd), "dia", "dias")} ${dd > 0 ? "para frente" : "para trás"}` : ""}${dm ? `, ${dm > 0 ? "+" : "−"}${fmtDur(Math.abs(dm))}` : ""}. ⌘+Z desfaz.`);
  return moved;
}
export let mq = null;
export function startMarquee(e) {
  const box = document.createElement("div");
  box.className = "marquee";
  document.body.appendChild(box);
  mq = { x0: e.clientX, y0: e.clientY, x1: e.clientX, y1: e.clientY, box };
  S.dragging = true;
  e.preventDefault();
}
export function moveMarquee(e) {
  mq.x1 = e.clientX;
  mq.y1 = e.clientY;
  const l = Math.min(mq.x0, mq.x1), t = Math.min(mq.y0, mq.y1);
  Object.assign(mq.box.style, { left: l + "px", top: t + "px", width: Math.abs(mq.x1 - mq.x0) + "px", height: Math.abs(mq.y1 - mq.y0) + "px" });
  const r = { l, t, r: l + Math.abs(mq.x1 - mq.x0), b: t + Math.abs(mq.y1 - mq.y0) };
  $$(".g-col .ev, .g-span .ev, .m-cell .chip").forEach((el) => {
    const b = el.getBoundingClientRect();
    const hit = b.right > r.l && b.left < r.r && b.bottom > r.t && b.top < r.b;
    el.classList.toggle("mq-hit", hit);
  });
}
export function endMarquee() {
  const m = mq;
  mq = null;
  S.dragging = false;
  m.box.remove();
  $$(".mq-hit").forEach((el) => {
    el.classList.remove("mq-hit");
    const k = el.dataset.key;
    const o = k && findOcc(k);
    if (o && !o.isSub) S.msel.add(k);
  });
  if (Math.hypot(m.x1 - m.x0, m.y1 - m.y0) < 6 && !S.selMode) S.msel.clear();
  render();
}
export function endDrag(cancel) {
  const d = drag;
  drag = null;
  if (!d) return;
  S.dragging = false;
  if (d.ghost) d.ghost.remove();
  if (!d.moved) {
    if (!cancel) {
      if (d.o.item && d.o.item.prayer && !d.o.isSub) openPrayer(d.o.key);
      else if (d.o.item && d.o.item.rotina && !d.o.isSub) openRotina((d.o.origDate || d.o.date).slice(0, 7), false, d.o.key);
      else if (d.kind === "grid" && !d.o.isSub) startInline(d.el, d.o);
      else openEditor(d.o.key);
    }
    return;
  }
  S.suppressClick = Date.now();
  const o = d.o;
  (d.boxes || []).forEach((x) => x.remove());
  if (d.group && d.mode === "move" && d.kind === "grid") {
    if (cancel || !d.nd) {
      render();
      return;
    }
    const base = d.merged ? d.first : o.date;
    const dd = dayDiff(base, d.nd);
    const dm = d.ns - toMin(o.start);
    if (!dd && !dm) {
      render();
      return;
    }
    mselMoveBy([o.key, ...d.group.map((g) => g.k)], dd, dm);
    return;
  }
  if (o.isSub) {
    if (cancel || !d.nd || d.mode === "span") {
      render();
      return;
    }
    const ns2 = fromMin(d.ns);
    const dur = Math.max(5, Math.min(d.ne, 1439) - d.ns);
    if (d.nd === o.date && ns2 === o.start && dur === toMin(o.end) - toMin(o.start)) {
      render();
      return;
    }
    patchSub(o, { date: d.nd, start: ns2, dur }, `Subtarefa ${o.subNo}/${o.n} em ${fmtDW(d.nd)}, ${fmtH(ns2)}–${fmtH(fromMin(d.ns + dur))}.`);
    return;
  }
  if (d.mode === "span") {
    if (cancel || !d.nd) {
      render();
      return;
    }
    if (d.merged) {
      if (d.nd !== d.last) applySpanMerged(o, d.nd, d.first, d.last);
      else render();
    } else if (d.nd !== o.date) applySpan(o, d.nd);
    else render();
    return;
  }
  if (d.merged && !cancel && d.nd) {
    const ns2 = fromMin(d.ns);
    const ne2 = fromMin(Math.min(d.ne, 1439));
    if (d.mode === "resize") {
      shiftSeries(o.id, 0, ns2, ne2, `Horário alterado para ${fmtH(ns2)}–${fmtH(ne2)} em todos os dias`);
      toast(`“${o.item.title}” agora vai das ${fmtH(ns2)} às ${fmtH(ne2)}.`);
    } else {
      const delta = dayDiff(d.first, d.nd);
      if (!delta && ns2 === o.start && ne2 === o.end) {
        render();
        return;
      }
      shiftSeries(
        o.id,
        delta,
        ns2,
        ne2,
        `Movida para ${fmtDW(addY(d.first, delta))} a ${fmtDW(addY(d.last, delta))}, ${fmtH(ns2)}–${fmtH(ne2)}`
      );
      toast(`“${o.item.title}” movida para ${fmtDW(addY(d.first, delta))} a ${fmtDW(addY(d.last, delta))}, ${fmtH(ns2)}.`);
    }
    render();
    return;
  }
  if (cancel || !d.nd || d.nd === o.date && fromMin(d.ns) === o.start && fromMin(d.ne) === o.end) {
    render();
    return;
  }
  const ns = fromMin(d.ns);
  const ne = fromMin(Math.min(d.ne, 1439));
  const hist = d.mode === "resize" ? `Duração alterada para ${fmtH(ns)}–${fmtH(ne)}` : `Movida de ${fmtDW(o.date)} ${fmtH(o.start)} para ${fmtDW(d.nd)} ${fmtH(ns)}`;
  const patch = { date: d.nd, start: ns, end: ne };
  if (!o.rec) patch.kept = false;
  patchOcc(o, patch, { hist });
  render();
  toast(
    d.mode === "resize" ? `“${o.item.title}” agora vai das ${fmtH(ns)} às ${fmtH(ne)}.` : `“${o.item.title}” movida para ${fmtDW(d.nd)}, ${fmtH(ns)}${o.rec ? " (só neste dia)" : ""}.`
  );
  warnConflicts(d.nd, ns, ne, o.key);
}
export function pendSug(key) {
  const s = suggestAll().find((x) => x.o.key === key);
  if (!s) return null;
  const e = S.pendEdits[key] || {};
  const date = e.date || s.date;
  const start = e.start || s.start;
  if (!validY(date) || !validT(start)) return { error: "Escolha a nova data e o horário." };
  const dur = toMin(s.o.end) - toMin(s.o.start);
  return { o: s.o, date, start: validT(start), end: fromMin(Math.min(1439, toMin(start) + dur)) };
}
export let engineInitialized = false;
export async function refreshWebPushStatus() {
  S.webPush = await getWebPushStatus();
  if (S.tab === "ajustes") render();
}
export let _onSetTheme = null;
export function initAgendaEngine(onSetTheme) {
  if (onSetTheme) _onSetTheme = onSetTheme;
  S.onRender = () => render();
  S.onAfterLoad = () => {
    autoBackupCheck();
    checkReminders(showModal);
    void refreshWebPushStatus();
  };
  const h = location.hash.slice(1);
  if (TABS.some((x) => x[0] === h)) S.tab = h;
  render();
  Store.start();
  if (engineInitialized) return;
  engineInitialized = true;
  document.addEventListener("pointerdown", () => initAudio(), { passive: true });
  navigator.serviceWorker?.addEventListener("message", (event) => {
    if (event.data?.type !== "push-subscription-change") return;
    void enableWebPush().then(refreshWebPushStatus).catch(() => {
    });
  });
  let trackpadDeltaX = 0;
  let trackpadTimer = null;
  let trackpadCooldown = false;
  document.addEventListener(
    "wheel",
    (e) => {
      if ($(".overlay") || S.dragging || S.pasteMode || e.ctrlKey) return;
      const target = e.target;
      if (target && target.closest("input, textarea, select, .mini, .pick, .utility-menu, .ai-assistant-modal")) return;
      if (S.view === "week" && target && target.closest(".g-scroll.cont-x")) return;
      const dx = e.shiftKey ? e.deltaY : e.deltaX;
      if (Math.abs(dx) > Math.abs(e.deltaY) * 0.7 && Math.abs(dx) > 12) {
        if (trackpadCooldown) return;
        trackpadDeltaX += dx;
        clearTimeout(trackpadTimer);
        trackpadTimer = setTimeout(() => {
          trackpadDeltaX = 0;
        }, 180);
        if (Math.abs(trackpadDeltaX) >= 50) {
          const dir = trackpadDeltaX > 0 ? 1 : -1;
          trackpadDeltaX = 0;
          trackpadCooldown = true;
          setTimeout(() => {
            trackpadCooldown = false;
          }, 380);
          navPeriod(dir);
        }
      }
    },
    { passive: true }
  );
  let touchStartX = 0;
  let touchStartY = 0;
  document.addEventListener(
    "touchstart",
    (e) => {
      if ($(".overlay") || S.dragging) return;
      if (e.touches.length >= 1) {
        touchStartX = e.touches[0].clientX;
        touchStartY = e.touches[0].clientY;
      }
    },
    { passive: true }
  );
  document.addEventListener(
    "touchend",
    (e) => {
      if ($(".overlay") || S.dragging) return;
      if (Date.now() - (S.multiTouchAt || 0) < 1200) return;
      if (e.changedTouches.length >= 1) {
        const diffX = e.changedTouches[0].clientX - touchStartX;
        const diffY = e.changedTouches[0].clientY - touchStartY;
        if (Math.abs(diffX) > Math.abs(diffY) * 1.2 && Math.abs(diffX) > 60) {
          navPeriod(diffX < 0 ? 1 : -1);
        }
      }
    },
    { passive: true }
  );
  document.addEventListener("click", (e) => {
    if (!(S.pasteMode && S.clip && S.view === "month") || e.target.closest(".overlay")) return;
    const mc = e.target.closest(".m-cell[data-date]");
    if (!mc) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    pasteAt(mc.dataset.date, toMin(S.clip.start || "09:00"));
  }, true);
  document.addEventListener("pointerdown", (e) => {
    if (S.pasteMode && S.clip && S.view === "month" && e.target.closest(".m-cell[data-date]")) {
      e.stopImmediatePropagation();
      return;
    }
  }, true);
  document.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || e.ctrlKey) return;
    const t = e.target;
    const tev = !t.closest(".overlay, [data-gl-cell], [data-copy], [data-qnote], [data-open-att], [data-revtg], .rev-sq") && t.closest(".ev[data-key], .chip[data-key]");
    if (tev && !S.readOnly && !S.pasteMode && !S.selMode && !e.metaKey && !e.shiftKey) {
      const now = Date.now();
      if (S.tc && S.tc.key === tev.dataset.key && now - S.tc.t < 550) {
        S.tc.n++;
        S.tc.t = now;
      } else S.tc = { key: tev.dataset.key, n: 1, t: now };
      clearTimeout(S.dblRevT);
      if (S.tc.n >= 3) {
        S.tc = null;
        e.preventDefault();
        tripleToggleDone(tev.dataset.key);
        return;
      }
      if (S.tc.n === 2) {
        const o2 = findOcc(tev.dataset.key);
        if (o2 && !o2.isSub && o2.item.study && Array.isArray(o2.item.study.revs) && o2.item.study.revs.length) {
          const id2 = o2.id;
          S.dblRevT = setTimeout(() => {
            toggleRevVis(id2);
            if (revVisible(id2)) toast("Revisões deste estudo à mostra. Dois cliques de novo escondem.");
            const inp = $(".ev-inp");
            if (inp) {
              inp.value = o2.item.title;
              inp.blur();
            }
            render();
          }, 380);
        }
      }
    }
    if (t.closest("input, .quick, .trip-l, .rev-bal, [data-revtg], [data-qnote], [data-open-att], [data-pday], [data-gl-cell], [data-copy], [data-pjcolor], [data-pjtick], [data-dfold]")) return;
    const el = t.closest(".ev, .chip");
    if (!S.pasteMode && !S.readOnly && (S.view === "day" || S.view === "week" || S.view === "custom" || S.view === "month")) {
      const multi = e.metaKey || e.shiftKey;
      if (el && (multi || S.selMode) && !(S.selMode && !multi && S.msel.has(el.dataset.key) && S.msel.size > 1 && el.classList.contains("ev") && false)) {
        if (multi || S.selMode) {
          e.preventDefault();
          mselToggle(el.dataset.key);
          S.suppressClick = Date.now();
          return;
        }
      }
      if (!el && (S.selMode || e.shiftKey) && t.closest(".g-col, .m-cell")) {
        startMarquee(e);
        return;
      }
      if (S.msel.size && el && !S.msel.has(el.dataset.key)) mselClear(true);
      if (S.msel.size && !el && t.closest(".g-col, .m-cell")) mselClear(true);
    }
    if (!el || S.pasteMode && S.clip && t.closest(".g-col")) {
      startSel(e);
      return;
    }
    if (e.pointerType === "touch" && S.touchLocked) {
      return;
    }
    const o = findOcc(el.dataset.key);
    if (!o) return;
    drag = {
      el,
      o,
      x0: e.clientX,
      y0: e.clientY,
      moved: false,
      pid: e.pointerId,
      kind: el.classList.contains("ev") ? "grid" : "month",
      mode: t.closest(".rz") ? "resize" : t.closest(".rzx") ? "span" : "move"
    };
    if (drag.mode === "move" && S.msel.has(o.key) && S.msel.size > 1) {
      drag.group = [...S.msel].filter((k) => k !== o.key).map((k) => ({ k, els: $$(".ev, .chip").filter((x) => x.dataset.key === k) })).filter((x) => x.els.length);
    }
    if (drag.kind === "grid") {
      const r = el.getBoundingClientRect();
      drag.grabDy = e.clientY - r.top;
      drag.col0 = el.parentElement;
      if (el.dataset.span) {
        drag.merged = true;
        drag.first = el.dataset.first;
        drag.last = el.dataset.last;
        const c = colAtX(e.clientX);
        drag.grabOff = c ? dayDiff(drag.first, c.dataset.date) : 0;
      }
    }
  });
  document.addEventListener(
    "pointermove",
    (e) => {
      if (mq) {
        moveMarquee(e);
        return;
      }
      if (sel) {
        moveSel(e);
        return;
      }
      if (!drag) return;
      if (!drag.moved) {
        if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 6) return;
        if (S.readOnly) {
          drag = null;
          return;
        }
        drag.moved = true;
        S.dragging = true;
        drag.el.classList.add("dragging");
        try {
          drag.el.setPointerCapture(drag.pid);
        } catch {
        }
        if (drag.kind === "month") {
          const g = drag.el.cloneNode(true);
          const r = drag.el.getBoundingClientRect();
          g.classList.add("ghost");
          g.style.width = r.width + "px";
          document.body.appendChild(g);
          drag.ghost = g;
        }
      }
      e.preventDefault();
      const o = drag.o;
      const dur = toMin(o.end) - toMin(o.start);
      if (drag.kind === "grid") {
        const cols = $$(".g-col");
        const col = cols.find((c) => {
          const r = c.getBoundingClientRect();
          return e.clientX >= r.left && e.clientX < r.right;
        }) || drag.el.parentElement;
        if (drag.mode === "span") {
          drag.nd = col.dataset.date;
          drag.ns = toMin(o.start);
          drag.ne = toMin(o.end);
          (drag.boxes || []).forEach((x) => x.remove());
          const from = drag.merged ? drag.first : o.date;
          drag.boxes = spanBox(
            from,
            drag.nd,
            toMin(o.start),
            toMin(o.end),
            `${o.item.title} · ${Math.abs(dayDiff(from, drag.nd)) + 1} dias`,
            true
          );
          return;
        }
        if (drag.mode === "move" && drag.merged) {
          const r = col.getBoundingClientRect();
          let m = HOUR_START * 60 + (e.clientY - r.top - drag.grabDy) / PPH * 60;
          m = Math.round(m / 15) * 15;
          m = Math.max(0, Math.min(1440 - dur, m));
          drag.nd = addY(col.dataset.date, -drag.grabOff);
          drag.ns = m;
          drag.ne = m + dur;
          const k = dayDiff(drag.first, drag.last);
          const g = spanGeom(drag.nd, addY(drag.nd, k));
          if (g) {
            drag.el.style.left = g.left;
            drag.el.style.width = g.width;
          }
          drag.el.style.top = (Math.max(m, HOUR_START * 60) - HOUR_START * 60) / 60 * PPH + "px";
        } else if (drag.mode === "move") {
          const r = col.getBoundingClientRect();
          let m = HOUR_START * 60 + (e.clientY - r.top - drag.grabDy) / PPH * 60;
          m = Math.round(m / 15) * 15;
          m = Math.max(0, Math.min(1440 - dur, m));
          drag.nd = col.dataset.date;
          drag.ns = m;
          drag.ne = m + dur;
          if (drag.el.parentElement !== col) col.appendChild(drag.el);
          drag.el.style.top = (Math.max(m, HOUR_START * 60) - HOUR_START * 60) / 60 * PPH + "px";
          drag.el.style.left = "2px";
          drag.el.style.width = "calc(100% - 4px)";
        } else {
          const r = drag.col0.getBoundingClientRect();
          const s = toMin(o.start);
          let m = HOUR_START * 60 + (e.clientY - r.top) / PPH * 60;
          m = Math.round(m / 15) * 15;
          m = Math.max(s + 15, Math.min(1439, m));
          drag.nd = o.date;
          drag.ns = s;
          drag.ne = m;
          drag.el.style.height = Math.max(QH - 2, (m - Math.max(s, HOUR_START * 60)) / 60 * PPH - 2) + "px";
        }
        let mm = drag.el.querySelector(".ev-m");
        if (!mm) {
          mm = document.createElement("div");
          mm.className = "ev-m";
          drag.el.querySelector(".ev-top").after(mm);
        }
        mm.textContent = `${fmtH(fromMin(drag.ns))}–${fmtH(fromMin(drag.ne))}`;
        if (drag.group && drag.nd) {
          const base = drag.merged ? drag.first : o.date;
          const dd = dayDiff(base, drag.nd);
          const dm = drag.ns - toMin(o.start);
          const cw = col.getBoundingClientRect().width;
          drag.group.forEach((g) => g.els.forEach((x) => {
            x.style.transform = `translate(${dd * cw}px, ${dm / 60 * PPH}px)`;
            x.classList.add("dragging");
          }));
        }
      } else {
        drag.ghost.style.left = e.clientX + 8 + "px";
        drag.ghost.style.top = e.clientY + 8 + "px";
        const cell = $$(".m-cell").find((c) => {
          const r = c.getBoundingClientRect();
          return e.clientX >= r.left && e.clientX < r.right && e.clientY >= r.top && e.clientY < r.bottom;
        });
        $$(".m-cell.drop").forEach((c) => c !== cell && c.classList.remove("drop"));
        if (cell) {
          cell.classList.add("drop");
          drag.nd = cell.dataset.date;
          drag.ns = toMin(o.start);
          drag.ne = toMin(o.end);
        }
      }
    },
    { passive: false }
  );
  document.addEventListener("pointerup", () => {
    if (mq) endMarquee();
    else if (sel) endSel();
    else endDrag(false);
  });
  document.addEventListener("pointercancel", () => {
    if (sel) cancelSel();
    else endDrag(true);
  });
  document.addEventListener("contextmenu", (e) => {
    const t = e.target;
    if (t.closest(".overlay")) return;
    const qEl = t.closest(".quick");
    if (qEl && quick) {
      e.preventDefault();
      const q = quick;
      q.done = true;
      quick = null;
      q.el.remove();
      q.extra.forEach((x) => x.remove());
      forceEditor(null, {
        date: q.date,
        start: fromMin(q.a),
        end: fromMin(Math.min(q.b, 1439)),
        title: q.inp.value.trim(),
        recur: q.last ? { freq: "daily", days: [], until: q.last } : null
      });
      return;
    }
    const el = t.closest(".ev, .chip");
    if (el) {
      e.preventDefault();
      const a = document.activeElement;
      if (a && a.classList.contains("ev-inp")) a.blur();
      forceEditor(el.dataset.key);
      return;
    }
    const col = t.closest(".g-col");
    if (col) {
      e.preventDefault();
      const m = quarterAt(col, e.clientY);
      const sh = e.altKey ? travelSegs(col.dataset.date).find((x) => m >= x.s && m < x.e) : null;
      if (sh) {
        if (sh.tr.holiday) openHoliday(sh.tr.id, { day: col.dataset.date });
        else openTravel(sh.tr.id, { day: col.dataset.date });
        return;
      }
      forceEditor(null, { date: col.dataset.date, start: fromMin(m), end: fromMin(Math.min(1439, m + 60)) });
    }
  });
  let tp = null;
  const tdist = (a, b) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
  document.addEventListener(
    "touchstart",
    (e) => {
      if (e.touches.length !== 2) return;
      S.multiTouchAt = Date.now();
      const [a, b] = e.touches;
      const mx = (a.clientX + b.clientX) / 2;
      const my = (a.clientY + b.clientY) / 2;
      const hit = document.elementFromPoint(a.clientX, a.clientY);
      const el = hit && hit.closest(".ev, .chip");
      const sc = pinchTarget(mx, my);
      if (!el && !sc) return;
      e.preventDefault();
      tp = { d0: tdist(a, b), t0: Date.now(), el, sc, mx, my, moved: false };
    },
    { passive: false }
  );
  document.addEventListener(
    "touchmove",
    (e) => {
      if (!tp || e.touches.length !== 2) return;
      e.preventDefault();
      const d = tdist(e.touches[0], e.touches[1]);
      if (!tp.moved && tp.sc && Math.abs(d - tp.d0) > 12) {
        tp.moved = true;
        pinchBegin(tp.sc, tp.mx, tp.my);
      }
      if (tp.moved && pinch) pinchUpdate(pinch.z0 * d / tp.d0);
    },
    { passive: false }
  );
  document.addEventListener("touchend", (e) => {
    if (!tp || e.touches.length >= 2) return;
    const t = tp;
    tp = null;
    S.multiTouchAt = Date.now();
    if (t.moved) {
      pinchEnd();
      return;
    }
    if (t.el && Date.now() - t.t0 < 500) forceEditor(t.el.dataset.key);
  });
  document.addEventListener(
    "wheel",
    (e) => {
      if (!e.ctrlKey) return;
      const sc = pinch ? pinch.sc : pinchTarget(e.clientX, e.clientY);
      if (!sc) return;
      e.preventDefault();
      if (!pinch) pinchBegin(sc, e.clientX, e.clientY);
      if (!pinch) return;
      pinchUpdate(pinch.z * Math.exp(-e.deltaY * 0.01));
      schedulePinchEnd(220);
    },
    { passive: false, capture: true }
  );
  document.addEventListener("gesturestart", (e) => {
    if (tp) return;
    const sc = pinchTarget(e.clientX, e.clientY);
    if (!sc) return;
    e.preventDefault();
    pinchBegin(sc, e.clientX, e.clientY);
  });
  document.addEventListener("gesturechange", (e) => {
    if (!pinch || tp) return;
    e.preventDefault();
    pinchUpdate(pinch.z0 * e.scale);
  });
  document.addEventListener("gestureend", (e) => {
    if (!pinch || tp) return;
    e.preventDefault();
    pinchEnd();
  });
  document.addEventListener("click", async (e) => {
    const t = e.target;
    const glc = t.closest("[data-gl-cell]");
    if (glc && !t.closest(".overlay")) {
      e.preventDefault();
      if (S.readOnly) {
        toast("Esta agenda está disponível só para leitura.");
        return;
      }
      if (toggleGoalCell(glc.dataset.glCell, glc.dataset.glDate, +glc.dataset.glI)) render();
      return;
    }
    const glr = t.closest("[data-gl-restart]");
    if (glr) {
      const id = glr.dataset.glRestart;
      const it = S.items.get(id);
      const st = it && goalStats(it);
      if (!st) return;
      (async () => {
        const d0 = await askDate("Reiniciar meta", `“${st.name}”: ${st.done} de ${st.target} já feitas continuam marcadas. As ${st.target - st.done} que faltam serão remanejadas a partir do dia:`, todayY(), "Reiniciar");
        if (!d0) return;
        const r = goalRestart(id, d0);
        if (!r) return;
        render();
        toast(`Meta reiniciada: ${r.kept} ${plural(r.kept, "feita mantida", "feitas mantidas")}, ${r.moved} ${plural(r.moved, "vez remanejada", "vezes remanejadas")}${r.first ? ` de ${fmtD(r.first)}` : ""}${r.last ? ` até ${fmtD(r.last)}` : ""}.`);
      })();
      return;
    }
    const glo = t.closest("[data-gl-open]");
    if (glo) {
      const it = S.items.get(glo.dataset.glOpen);
      if (it) openEditor(goalOpenKey(it));
      return;
    }
    if (t.closest("[data-close]")) {
      const c = t.closest("[data-close]");
      closeModal(t.closest(".overlay"));
      if (c.dataset.tab) setTab(c.dataset.tab);
      return;
    }
    const attBtn = t.closest("[data-open-att]");
    if (attBtn) {
      e.preventDefault();
      e.stopPropagation();
      openActivityAttachment(attBtn.dataset.openAtt, attBtn.dataset.attKind || "all");
      return;
    }
    const qn = t.closest("[data-qnote]");
    if (qn) {
      e.preventDefault();
      e.stopPropagation();
      openQuickNote(qn.dataset.qnote);
      return;
    }
    if (t.closest("#notif-sub-readall")) {
      S.notifs = S.notifs.map((n) => ({ ...n, read: true }));
      Store.write("notifs");
      updateHeader();
      toast("Notificações marcadas como lidas.");
      return;
    }
    if (t.closest('[data-act="open-notif-history"]')) {
      const details = document.querySelector(".utility-menu");
      if (details) details.open = false;
      openNotifHistory();
      return;
    }
    const notifItem = t.closest(".notif-sub-item");
    if (notifItem) {
      const details = document.querySelector(".utility-menu");
      if (details) details.open = false;
      if (notifItem.dataset.tab) {
        setTab(notifItem.dataset.tab);
        return;
      }
      if (notifItem.dataset.notifId) {
        const notif = S.notifs.find((n) => n.id === notifItem.dataset.notifId);
        if (notif) {
          notif.read = true;
          Store.write("notifs");
          updateHeader();
        }
      }
      return;
    }
    if (t.closest("#bell")) {
      openNotifHistory();
      return;
    }
    if (t.closest(".overlay")) return;
    const tab = t.closest("[data-tab]");
    if (tab) {
      setTab(tab.dataset.tab);
      return;
    }
    const gm = t.closest("[data-gomonth]");
    if (gm) {
      S.cursor = gm.dataset.gomonth;
      S.view = "month";
      render();
      return;
    }
    const cpb = t.closest("[data-copy]");
    if (cpb) {
      e.preventDefault();
      e.stopPropagation();
      const o = findOcc(cpb.dataset.copy);
      if (o) copyOcc(o, cpb.closest(".ev"));
      return;
    }
    const pd = t.closest("[data-pday]");
    if (pd) {
      openPeopleDay(pd.dataset.pday, pd.dataset.ptype);
      return;
    }
    if (t.closest(".rev-bal") && Date.now() - (S.suppressRevClick || 0) < 400) {
      e.preventDefault();
      return;
    }
    const lv = t.closest("[data-lwdview]");
    if (lv) {
      S.listView = lv.dataset.lwdview;
      render();
      return;
    }
    const rvd = t.closest("[data-revdone]");
    if (rvd) {
      e.preventDefault();
      const [rid, rs0, rri] = rvd.dataset.revdone.split("|");
      askRevRate(rvd, rid, rs0, +rri, () => render());
      return;
    }
    const rtg = t.closest("[data-revtg]");
    if (rtg) {
      e.preventDefault();
      toggleRevVis(rtg.dataset.revtg);
      render();
      return;
    }
    const rbal = t.closest(".rev-bal[data-revmv]");
    if (rbal) {
      clearTimeout(S.revClickT);
      if (e.detail >= 2) {
        const [bid, bs0, bri] = rbal.dataset.revmv.split("|");
        openRevDetail(bid, bs0, +bri);
        return;
      }
      const jd = rbal.dataset.jdate, js = rbal.dataset.jstart, jk = rbal.dataset.jump;
      S.revClickT = setTimeout(() => goToAgenda(jd, js, { key: jk }), 320);
      return;
    }
    const rvdt = t.closest("[data-rv-detail]");
    if (rvdt) {
      const [bid, bs0, bri] = rvdt.dataset.rvDetail.split("|");
      openRevDetail(bid, bs0, +bri);
      return;
    }
    const jp = !t.closest("[data-open], [data-travel]") && t.closest("[data-jump], [data-jump-tr], [data-jump-p]");
    if (jp) {
      goToAgenda(jp.dataset.jdate, jp.dataset.jstart, jp.dataset.jump ? { key: jp.dataset.jump } : jp.dataset.jumpTr ? { tr: jp.dataset.jumpTr } : { bday: true });
      return;
    }
    const trb = t.closest("[data-travel]");
    if (trb) {
      const trx = S.travels.get(trb.dataset.travel);
      const dEl = trb.closest("[data-goto], [data-date], [data-jdate]");
      const day = dEl ? dEl.dataset.goto || dEl.dataset.date || dEl.dataset.jdate : trb.closest(".g-col") ? trb.closest(".g-col").dataset.date : "";
      if (trx && trx.holiday) openHoliday(trx.id, { day });
      else openTravel(trb.dataset.travel, { day });
      return;
    }
    const go = t.closest("[data-goto]");
    if (go) {
      const targetDate = go.dataset.goto;
      const fromMini = !!go.closest(".mini");
      const isMulti = fromMini && (e.ctrlKey || e.metaKey || e.shiftKey || S.multiSelectMode);
      if (isMulti) {
        if (!Array.isArray(S.customDays)) S.customDays = [];
        if (e.shiftKey && S.cursor) {
          const [d1, d2] = S.cursor <= targetDate ? [S.cursor, targetDate] : [targetDate, S.cursor];
          const diff = Math.min(dayDiff(d1, d2), 14);
          const range = [];
          for (let i = 0; i <= diff; i++) {
            range.push(addY(d1, i));
          }
          S.customDays = Array.from(/* @__PURE__ */ new Set([...S.customDays, ...range])).sort();
        } else {
          if (S.customDays.includes(targetDate)) {
            S.customDays = S.customDays.filter((d) => d !== targetDate);
          } else {
            S.customDays = [...S.customDays, targetDate].sort();
          }
        }
        if (S.customDays.length === 0) {
          S.customDays = [targetDate];
        }
        S.cursor = targetDate;
        S.view = S.customDays.length > 1 ? "custom" : "week";
        S.tab = "agenda";
        render();
        return;
      }
      S.customDays = [];
      S.cursor = targetDate;
      if (fromMini || go.closest(".g-day") || S.view === "week") {
        S.view = "week";
      } else {
        S.view = "day";
      }
      S.tab = "agenda";
      render();
      return;
    }
    const vw = t.closest("[data-view]");
    if (vw) {
      S.customDays = [];
      S.view = vw.dataset.view;
      render();
      return;
    }
    const op = t.closest("[data-open]");
    if (op) {
      openEditor(op.dataset.open);
      return;
    }
    const ak = t.closest("[data-ask]");
    if (ak) {
      sendChat(ak.dataset.ask);
      return;
    }
    if (t.closest("#btn-avatar-reset")) {
      resetPastorAvatar();
      const img = document.getElementById("avatar-preview-img");
      if (img) img.src = "/pastor.jpg";
      toast("Foto restaurada para a imagem padrão.");
      return;
    }
    const a = t.closest("[data-act]");
    if (a) {
      const act = a.dataset.act;
      if (act === "toggle-touch-lock") {
        const ddl = a.closest("details");
        if (ddl) ddl.open = false;
        S.touchLocked = !S.touchLocked;
        try {
          localStorage.setItem(LSK + ":touchLock", S.touchLocked ? "1" : "0");
        } catch {
        }
        render();
        toast(
          S.touchLocked ? "🔒 Tela bloqueada: movimente com os dedos livremente sem editar ou mover atividades." : "🔓 Tela desbloqueada: toque em uma atividade ou horário para digitar e editar."
        );
        return;
      }
      if (act === "toggle-multi") {
        S.multiSelectMode = !S.multiSelectMode;
        if (!S.multiSelectMode) {
          S.customDays = [];
          S.view = "week";
        } else if (!S.customDays || S.customDays.length === 0) {
          S.customDays = [S.cursor];
          S.view = "custom";
        }
        render();
        return;
      }
      if (act === "set-theme" && _onSetTheme) {
        _onSetTheme(a.dataset.val || "dark");
        setTimeout(() => render(), 20);
        return;
      }
      if (act === "new") {
        openEditor(null, { date: S.tab === "agenda" ? S.cursor : todayY() });
        return;
      }
      if (act === "today") {
        if (S.view === "list") S.listRange = "cursor";
        S.cursor = todayY();
        S.weekSyncedCursor = null;
        render();
        return;
      }
      if (act === "prev" || act === "next") {
        const k = act === "prev" ? -1 : 1;
        const now = Date.now();
        if (S.view === "list" && S.listRange !== "cursor") {
          S.listRange = "cursor";
          if (S.listKind && S.listKind !== "atividades" && S.listKind !== "tudo") S.listKind = "atividades";
        }
        const L = S.navLast;
        if (S.view === "month" || S.view === "year") {
          navPeriod(k, true);
          return;
        }
        if (S.navMonthAt && now - S.navMonthAt < 900) return;
        if (L && L.act === act && now - L.t < 650) {
          navMonthJump(act, L.base);
          return;
        }
        S.navLast = { act, t: now, base: S.view === "week" && S.visStart ? addY(S.visStart, 3) : S.cursor };
        clearTimeout(S.navT);
        S.navT = setTimeout(() => {
          S.navT = null;
          navPeriod(k, true);
        }, 330);
        return;
      }
      if (act === "mprev" || act === "mnext") {
        const c = parse(S.cursor);
        S.cursor = ymd(new Date(c.getFullYear(), c.getMonth() + (act === "mprev" ? -1 : 1), 1));
        render();
        return;
      }
      if (act === "selmode") {
        const ddm = a.closest("details");
        if (ddm) ddm.open = false;
        if (S.tab !== "agenda") S.tab = "agenda";
        if (!["day", "week", "custom", "month"].includes(S.view)) S.view = "week";
        S.selMode = !S.selMode;
        if (!S.selMode) S.msel.clear();
        render();
        if (S.selMode) toast("Clique nas atividades para selecionar, ou arraste uma área vazia para pegar várias. Depois arraste uma delas para mover todas, ou clique em Apagar.");
        return;
      }
      if (act === "msel-clear") {
        S.selMode = false;
        mselClear();
        return;
      }
      if (act === "msel-del") {
        mselDelete();
        return;
      }
      if (act === "list-pdf") {
        listToPDF();
        return;
      }
      if (act === "apple-cal") {
        const dd = a.closest("details");
        if (dd) dd.open = false;
        exportToAppleCalendar();
        return;
      }
      if (act === "escala") {
        openEscala();
        return;
      }
      if (act === "ax-comp") {
        openAnexos({ per: "ano", view: "grade", src: ["comp"] });
        return;
      }
      if (act === "ax-pastas") {
        openAnexos({ per: "mes", view: "grade", src: ["nf", "ger", "porta"] });
        return;
      }
      if (act === "rotina") {
        const dd = a.closest("details");
        if (dd) dd.open = false;
        openRotina(todayY().slice(0, 7), false);
        return;
      }
      if (act === "ideias") {
        const dd = a.closest("details");
        if (dd) dd.open = false;
        openIdeias();
        return;
      }
      if (act === "rev-panel" || act === "study-dash") {
        const dd = a.closest("details");
        if (dd) dd.open = false;
        if (act === "rev-panel") openRevPanel();
        else openStudyDash();
        return;
      }
      if (act === "rev-vis" || act === "set-showrevs") {
        const dd = a.closest("details");
        if (dd) dd.open = false;
        const on = act === "rev-vis" ? ST().showRevs === false : a.dataset.val === "on";
        ensureSettings().showRevs = on;
        S.revHide.clear();
        S.revShow.clear();
        saveSettings();
        toast(on ? "Revisões à mostra na agenda." : "Revisões ocultas da agenda. Elas continuam em “Revisar”.");
        return;
      }
      if (act === "bm-add" || act === "bm-reset") {
        const st = ensureSettings();
        st.bdayMsgs = act === "bm-reset" ? null : [...bdayTemplates().map((x) => ({ ...x })), { t: "Nova", m: "Feliz aniversário, {nome}!" }];
        saveSettings();
        return;
      }
      if (act === "set-revlim") {
        ensureSettings().revPerDay = +a.dataset.val || 0;
        clearRevPlan();
        saveSettings();
        return;
      }
      if (act === "doc-import") {
        const dd = a.closest("details");
        if (dd) dd.open = false;
        pickDocImport(!!a.closest("#pe-form"));
        return;
      }
      if (act === "seed") {
        seed();
        return;
      }
      if (act === "pe-tab") {
        S.peopleTab = a.dataset.val;
        render();
        return;
      }
      if (act === "pe-del") {
        const pe = S.people.get(a.dataset.id);
        if (!pe) return;
        const v = await ask("Remover da lista", `Remover “${pe.name}”?`, [
          { label: "Cancelar", value: null },
          { label: "Remover", value: "y", kind: "btn-danger" }
        ]);
        if (!v) return;
        S.people.delete(pe.id);
        Store.write(pe.id);
        render();
        return;
      }
      if (act === "pe-bulk") {
        const { out, bad } = parsePeople($("#pe-bulk").value, S.peopleTab);
        for (const v of out) addPerson(S.peopleTab, v);
        render();
        toast(
          `${out.length} ${plural(out.length, "pessoa salva", "pessoas salvas")} na agenda.${bad.length ? ` ${bad.length} ${plural(
            bad.length,
            "linha não foi entendida",
            "linhas não foram entendidas"
          )}: confira se têm o dia/mês.` : ""}`,
          bad.length ? "warn" : ""
        );
        return;
      }
      if (act === "side") {
        S.sideHidden = !S.sideHidden;
        try {
          localStorage.setItem(LSK + ":side", S.sideHidden ? "1" : "0");
        } catch {
        }
        render();
        return;
      }
      if (act === "pastemode") {
        S.pasteMode = !S.pasteMode;
        render();
        if (S.pasteMode) toast("Clique no dia e horário onde quer colar. Esc cancela.");
        return;
      }
      if (act === "clipclear") {
        S.clip = null;
        S.pasteMode = false;
        render();
        return;
      }
      if (act === "clearq") {
        S.q = "";
        const qIn = $("#q");
        if (qIn) qIn.value = "";
        render();
        return;
      }
      if (act === "pend-ok") {
        openResched(a.dataset.key);
        return;
      }
      if (act === "pend-all") {
        const okN = suggestAll().filter((x) => !x.conflict).length;
        const v = await ask("Remarcar todas", `Remarcar ${okN} ${plural(okN, "pendência", "pendências")} para os horários sugeridos?`, [
          { label: "Cancelar", value: null },
          { label: "Remarcar todas", value: "y", kind: "btn-primary" }
        ]);
        if (!v) return;
        const sug = suggestAll();
        let n = 0;
        for (const x of sug) {
          const s = pendSug(x.o.key);
          if (s && !s.error) {
            applySug(s);
            n++;
          }
        }
        S.pendEdits = {};
        render();
        toast(`${n} ${plural(n, "atividade remarcada", "atividades remarcadas")} para a próxima semana.`);
        return;
      }
      if (act === "pend-done") {
        const o = findOcc(a.dataset.key);
        if (o) {
          patchOcc(o, { status: "concluida" }, { hist: `${o.rec ? fmtD(o.origDate) + ": " : ""}marcada como concluída` });
          render();
          toast("Marcada como concluída.");
        }
        return;
      }
      if (act === "pend-keep") {
        const o = findOcc(a.dataset.key);
        if (o) {
          patchOcc(o, { kept: true }, {});
          render();
          toast("Mantida no dia original. Ela continua como pendente.");
        }
        return;
      }
      if (act === "wprev") {
        S.sumWeek = addY(S.sumWeek, -7);
        render();
        return;
      }
      if (act === "wnext") {
        S.sumWeek = addY(S.sumWeek, 7);
        render();
        return;
      }
      if (act === "wthis") {
        S.sumWeek = weekStart(todayY());
        render();
        return;
      }
      if (act === "pdf") {
        downloadPDF();
        return;
      }
      if (act === "copysum") {
        copyText(summaryText(S.sumWeek));
        return;
      }
      if (act === "prop-ok") {
        applyProposal(a.dataset.pid);
        return;
      }
      if (act === "prop-no") {
        const p = S.chat.proposals.get(a.dataset.pid);
        if (p) {
          p.state = "discarded";
          renderChat();
        }
        return;
      }
      if (act === "readall") {
        S.notifs = S.notifs.map((n) => ({ ...n, read: true }));
        Store.write("notifs");
        updateHeader();
        renderPop();
        return;
      }
      if (act === "notiftest") {
        const body = "Teste: assim você será avisado das suas atividades no MacBook, iPhone e iPad.";
        notify("Lembrete", body, "reminder");
        chime();
        showModal(
          `<div class="m-h"><svg class="i" viewBox="0 0 24 24" style="width:22px;height:22px"><path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0"/></svg><h2>Lembrete</h2></div><div class="m-b"><p style="margin:0;font-size:17px">${esc(
            body
          )}</p></div><div class="m-f"><span class="sp"></span><button class="btn btn-primary" data-close>Ok</button></div>`,
          null,
          { cls: "sm" }
        );
        return;
      }
      if (act === "notifperm") {
        try {
          await Notification.requestPermission();
        } catch {
        }
        render();
        return;
      }
      if (act === "webpush-enable") {
        try {
          S.webPush = await enableWebPush();
          toast("Notificações Push ativadas neste aparelho.");
        } catch (error) {
          toast(error?.message || "Não foi possível ativar as notificações Push.", "warn");
        }
        render();
        return;
      }
      if (act === "webpush-disable") {
        try {
          S.webPush = await disableWebPush();
          toast("Notificações Push desativadas neste aparelho.");
        } catch (error) {
          toast(error?.message || "Não foi possível desativar as notificações Push.", "warn");
        }
        render();
        return;
      }
      if (act === "webpush-test") {
        try {
          const sent = await testWebPush();
          toast(sent ? "Teste enviado para este aparelho." : "Nenhum aparelho inscrito recebeu o teste.", sent ? void 0 : "warn");
        } catch (error) {
          toast(error?.response?.data?.error || "Não foi possível enviar o teste Push.", "warn");
        }
        return;
      }
      if (act === "catadd") {
        const s = ensureSettings();
        const palette = ["#0EA5A4", "#C2410C", "#4D7C0F", "#7C3AED", "#BE185D", "#0369A1"];
        s.categories = [
          ...s.categories,
          { id: "c_" + uid(), name: "Nova categoria", color: palette[s.categories.length % palette.length] }
        ];
        saveSettings();
        return;
      }
      if (act === "catdel") {
        const s = ensureSettings();
        const i = +a.dataset.i;
        const c = s.categories[i];
        const used = [...S.items.values()].filter((it) => it.category === c.id).length;
        const v = await ask(
          "Remover categoria",
          used ? `“${c.name}” é usada por ${used} ${plural(used, "atividade", "atividades")}. Elas ficam sem categoria.` : `Remover “${c.name}”?`,
          [
            { label: "Cancelar", value: null },
            { label: "Remover", value: "y", kind: "btn-danger" }
          ]
        );
        if (!v) return;
        s.categories = s.categories.filter((_, j) => j !== i);
        saveSettings();
        return;
      }
      if (act === "export") {
        doBackup(false);
        return;
      }
      if (act === "set-autobk") {
        ensureSettings().autoBackup = a.dataset.val === "on";
        saveSettings();
        if (a.dataset.val === "on") autoBackupCheck();
        return;
      }
      if (act === "set-agfont") {
        ensureSettings().agFont = +a.dataset.val || 1;
        saveSettings();
        return;
      }
      if (act === "wipe") {
        const pwdOk = await askPassword(
          "Confirmação de segurança",
          "Para evitar exclusão acidental, digite a senha do sistema antes de prosseguir:"
        );
        if (!pwdOk) return;
        const v = await ask(
          "Apagar todas as atividades",
          `Isso apaga as ${S.items.size} atividades e seus anexos. Não dá para desfazer. Exporte uma cópia antes, se quiser guardar.`,
          [
            { label: "Cancelar", value: null },
            { label: "Apagar tudo", value: "y", kind: "btn-danger" }
          ]
        );
        if (!v) return;
        for (const id of [...S.items.keys()]) delItem(id);
        render();
        toast("Todas as atividades foram apagadas.");
        return;
      }
      return;
    }
    if (Date.now() - S.suppressClick < 350) return;
    const cell = t.closest(".m-cell");
    if (cell && !t.closest(".chip")) {
      const isTouchDevice = window.innerWidth <= 900 || window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
      if (isTouchDevice && S.touchLocked) return;
      openEditor(null, { date: cell.dataset.date, start: "09:00", end: "10:00" });
    }
  });
  document.addEventListener("mouseover", (e) => {
    const t = e.target;
    S.hoverEl = t.closest ? t.closest(".ev, .chip") : null;
  });
  document.addEventListener(
    "mousemove",
    (e) => {
      const t = e.target;
      const col = t.closest ? t.closest(".g-col") : null;
      S.hoverSlot = col && !t.closest(".ev") ? { date: col.dataset.date, m: quarterAt(col, e.clientY) } : null;
    },
    { passive: true }
  );
  document.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && !e.altKey && ((e.key || "").toLowerCase() === "z" || (e.key || "").toLowerCase() === "y")) {
      const a = document.activeElement;
      if (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName)) return;
      if ($(".overlay") || S.dragging || S.readOnly) return;
      e.preventDefault();
      if ((e.key || "").toLowerCase() === "y" || e.shiftKey) Undo.doRedo();
      else Undo.doUndo();
      return;
    }
    const mod = (e.ctrlKey || e.metaKey) && !e.altKey;
    const k = (e.key || "").toLowerCase();
    const typing = () => {
      const a = document.activeElement;
      return a && /INPUT|TEXTAREA|SELECT/.test(a.tagName);
    };
    if (mod && k === "c" && !typing() && !$(".overlay")) {
      const a = document.activeElement;
      const el = a && a.matches && a.matches(".ev, .chip") ? a : S.hoverEl && S.hoverEl.isConnected ? S.hoverEl : null;
      const o = el && findOcc(el.dataset.key);
      if (o) {
        e.preventDefault();
        copyOcc(o, el);
      }
      return;
    }
    if (mod && k === "v" && S.clip && !$(".overlay")) {
      if (quick && e.target === quick.inp && !quick.inp.value) {
        e.preventDefault();
        const q = quick;
        q.done = true;
        quick = null;
        q.el.remove();
        pasteAt(q.date, q.a);
        return;
      }
      if (!typing() && S.hoverSlot) {
        e.preventDefault();
        pasteAt(S.hoverSlot.date, S.hoverSlot.m);
      }
      return;
    }
    if ((e.key === "Delete" || e.key === "Backspace") && S.msel.size && !typing() && !$(".overlay")) {
      e.preventDefault();
      mselDelete();
      return;
    }
    if (e.key === "Escape" && (S.msel.size || S.selMode) && !$(".overlay") && !S.pasteMode) {
      S.selMode = false;
      mselClear();
      return;
    }
    if (e.key === "Escape" && S.pasteMode && !$(".overlay")) {
      S.pasteMode = false;
      render();
      return;
    }
    if (e.key === "Escape") {
      if (S.popOpen) {
        S.popOpen = false;
        renderPop();
      } else closeModal();
      return;
    }
    const t = e.target;
    if ((e.key === "Enter" || e.key === " ") && t.matches && t.matches(".ev, .chip")) {
      e.preventDefault();
      openEditor(t.dataset.key);
    }
    if (e.key === "Enter" && !e.shiftKey && t.id === "chat-in") {
      e.preventDefault();
      const inp = t;
      const v = inp.value;
      inp.value = "";
      sendChat(v);
    }
  });
  document.addEventListener("submit", (e) => {
    const t = e.target;
    if (t.id === "pe-form") {
      e.preventDefault();
      const name = $("#pe-name").value.trim();
      if (!name) {
        $("#pe-name").focus();
        return;
      }
      const pe = addPerson(S.peopleTab, {
        name: name.slice(0, 80),
        day: $("#pe-day").value,
        month: $("#pe-month").value,
        role: $("#pe-role") ? $("#pe-role").value.trim() : ""
      });
      if (pe && S.peDocFile) {
        const df = S.peDocFile;
        S.peDocFile = null;
        FileStore.put(df, df.name).then((r) => {
          pe.files = [{ ...r, name: df.name, type: inferMimeType(df.name, df.type), size: df.size }];
          S.people.set(pe.id, pe);
          Store.write(pe.id);
        }).catch(() => toast(`Não foi possível guardar “${df.name}” junto do aniversariante.`, "warn"));
      }
      if (pe) {
        render();
        toast(`${pe.name} salvo para ${pad(pe.day)}/${pad(pe.month)}.`);
        setTimeout(() => {
          const n = $("#pe-name");
          if (n) n.focus();
        }, 0);
      }
      return;
    }
    if (t.id === "chat-form") {
      e.preventDefault();
      const i = $("#chat-in");
      const v = i.value;
      i.value = "";
      sendChat(v);
    }
  });
  document.addEventListener("change", async (e) => {
    const t = e.target;
    if (t.closest(".overlay")) return;
    if (t.dataset.cat !== void 0) {
      t.checked ? S.hidden.delete(t.dataset.cat) : S.hidden.add(t.dataset.cat);
      render();
      return;
    }
    if (t.id === "lwdshow") {
      S.listWdShow = t.value;
      render();
      return;
    }
    if (t.id === "lwdign") {
      S.listWdIgnore = t.checked;
      render();
      return;
    }
    if (t.id === "lwd") {
      S.listWd = +t.value;
      render();
      return;
    }
    if (t.id === "lwdper") {
      S.listWdPer = t.value;
      render();
      return;
    }
    if (t.matches && t.matches("[data-bm-t], [data-bm-m]")) {
      const st = ensureSettings();
      const arr = bdayTemplates().map((x) => ({ ...x }));
      const i = +(t.dataset.bmT ?? t.dataset.bmM);
      if (!arr[i]) return;
      if (t.dataset.bmT !== void 0) arr[i].t = t.value.trim() || arr[i].t;
      else arr[i].m = t.value.trim();
      st.bdayMsgs = arr.filter((x) => x.m);
      saveSettings();
      toast("Mensagem salva.");
      return;
    }
    if (t.id === "lvst" || t.id === "lvper" || t.id === "lrvst" || t.id === "lrvper") {
      S[{ lvst: "listVSt", lvper: "listVPer", lrvst: "listRvSt", lrvper: "listRvPer" }[t.id]] = t.value;
      render();
      return;
    }
    if (t.id === "lkind") {
      S.listKind = t.value;
      render();
      return;
    }
    if (t.id === "lrange") {
      S.listRange = t.value;
      render();
      return;
    }
    if (t.id === "lstatus") {
      S.listStatus = t.value;
      render();
      return;
    }
    if (t.dataset.peF) {
      const pe = S.people.get(t.dataset.id);
      if (!pe) return;
      let v = t.value.trim();
      if (t.dataset.peF === "whatsapp") v = v.replace(/\D/g, "");
      if (t.dataset.peF === "name" && !v) {
        t.value = pe.name;
        return;
      }
      pe[t.dataset.peF] = v;
      Store.write(pe.id);
      t.blur();
      render();
      return;
    }
    if (t.dataset.pe) {
      const k = t.dataset.key;
      S.pendEdits[k] = { ...S.pendEdits[k] || {}, [t.dataset.pe]: t.value };
      return;
    }
    if (t.id === "s-ws" || t.id === "s-we") {
      const s = ensureSettings();
      const v = validT(t.value);
      if (!v) return;
      if (t.id === "s-ws") s.workStart = v;
      else s.workEnd = v;
      if (toMin(s.workEnd) <= toMin(s.workStart)) {
        toast("O fim do horário útil precisa ser depois do início.", "warn");
        return;
      }
      saveSettings();
      return;
    }
    if (t.dataset.sday !== void 0) {
      const s = ensureSettings();
      const g = +t.dataset.sday;
      const set = new Set(s.workDays);
      t.checked ? set.add(g) : set.delete(g);
      s.workDays = [...set].sort();
      saveSettings();
      return;
    }
    if (t.dataset.catcolor !== void 0) {
      const s = ensureSettings();
      s.categories = s.categories.map((c, i) => i === +t.dataset.catcolor ? { ...c, color: t.value } : c);
      saveSettings();
      return;
    }
    if (t.dataset.catname !== void 0) {
      const s = ensureSettings();
      const v = t.value.trim().slice(0, 40);
      if (!v) return;
      s.categories = s.categories.map((c, i) => i === +t.dataset.catname ? { ...c, name: v } : c);
      t.blur();
      saveSettings();
      return;
    }
    if (t.id === "inp-avatar-upload" && t.files && t.files[0]) {
      const file = t.files[0];
      const reader = new FileReader();
      reader.onload = (ev) => {
        const dataUrl = ev.target?.result;
        if (dataUrl) {
          setPastorAvatar(dataUrl);
          const img = document.getElementById("avatar-preview-img");
          if (img) img.src = dataUrl;
          toast("Foto do Pastor atualizada com sucesso!");
        }
      };
      reader.readAsDataURL(file);
      t.value = "";
      return;
    }
    if (t.id === "imp" && t.files && t.files[0]) {
      try {
        const o = JSON.parse(await t.files[0].text());
        const items = Array.isArray(o.items) ? o.items.filter((x) => x && x.id && x.title && validY(x.date)) : [];
        if (!items.length) throw new Error("empty");
        const v = await ask(
          "Importar cópia",
          `Importar ${items.length} ${plural(
            items.length,
            "atividade",
            "atividades"
          )}? Atividades com o mesmo código serão substituídas.`,
          [
            { label: "Cancelar", value: null },
            { label: "Importar", value: "y", kind: "btn-primary" }
          ]
        );
        if (v) {
          if (o.settings) {
            S.settings = normSettings(o.settings);
            Store.write("settings");
          }
          for (const it of items) putItem({ ...it, kind: "activity" });
          for (const pe of Array.isArray(o.people) ? o.people : []) {
            if (pe && pe.id && pe.name) {
              S.people.set(pe.id, { ...pe, kind: "person" });
              Store.write(pe.id);
            }
          }
          for (const tr of Array.isArray(o.travels) ? o.travels : []) {
            if (tr && tr.id && validY(tr.date) && validY(tr.endDate)) {
              S.travels.set(tr.id, { ...tr, kind: "travel" });
              Store.write(tr.id);
            }
          }
          render();
          toast("Cópia importada.");
        }
      } catch {
        toast("Esse arquivo não é uma cópia de segurança da agenda.", "warn");
      }
      t.value = "";
    }
  });
  document.addEventListener(
    "focusout",
    () => setTimeout(() => {
      if (!S.pendingRender || S.dragging) return;
      const a = document.activeElement;
      const m = $("#main");
      if (a && m && m.contains(a) && /INPUT|TEXTAREA|SELECT/.test(a.tagName)) return;
      render();
    }, 0)
  );
  window.addEventListener("hashchange", () => {
    const h2 = location.hash.slice(1);
    if (h2 && h2 !== S.tab && TABS.some((x) => x[0] === h2)) setTab(h2);
  });
  setInterval(() => {
    if (todayY() !== S.lastDay) {
      S.lastDay = todayY();
      scheduleRender();
    } else if (S.tab === "agenda" && !S.dragging) {
      const nl = $(".nowline");
      if (nl) nl.style.top = (nowMin() - HOUR_START * 60) / 60 * PPH + "px";
    }
    checkReminders(showModal);
  }, 3e4);
}
