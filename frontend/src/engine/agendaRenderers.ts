// @ts-nocheck
import { api } from '../services/api';
import tippy from 'tippy.js';
import 'tippy.js/dist/tippy.css';
import {
  HOUR_END, HOUR_START, LSK, MONTHS, MONTHS_EN, PPH, PPH0, PRIO, QH,
  REMINDERS, STATUS, WD, WD_EN, ZOOM, ZOOM_MAX, ZOOM_MIN, addY,
  classifyFile, clone, dayDiff, dow, esc, fmtD, fmtDL,
  fmtDW, fmtDur, fmtFull, fmtH, fromMin, ic, isYouTubeUrl, jsPDF,
  noteToHtml, noteToPlain, nowMin, pad, parse, plural,
  safeColor, setZoom, toMin, todayY, triggerBrowserDownload, uid,
  validT, validY, weekNo, weekStart, ymd
} from './agendaHelpers';
import {
  FileStore, autoBackupCheck, browserNotify, chime, getPastorAvatar,
  inferMimeType, lastBackup, loadScript, toast
} from './agendaStorage';
import {
  ACT_PALETTE, S, ST, Store, activeOn, cat, colorOf, effStatus,
  ensureSettings, expand, findOcc, holSegs, isRec, matches,
  maybeDeleteAsset, occTitle, overlaps, pendingOccs, suggestAll,
  travelSegs, tripSegs, visible, withSubs
} from './agendaCore';
import {
  APP_VERSION, MEMBER_GROUPS, ask, blankItem, churchOf, closeModal,
  diffDaysY, escData, escEnd, escSummary, escUnlinkRows, fdIcon, fdList,
  fdTreeHTML, formatFileSize, ideiasBody, occNotes, openEditor,
  openEscalaForm, openHoliday, openStudy, openTravel, openViewer,
  rsvGlued, rsvPartial, rtOf, seed, showModal, trTagDay
} from './agendaModals';
import { colAtX, quarterAt } from './agendaEvents';

export function clearRevPlan() {
  REV_PLAN = null;
}

export function schedulePinchEnd(ms = 220) {
  clearTimeout(pinchTimer);
  pinchTimer = setTimeout(pinchEnd, ms);
}

export let $ = (s, r = document) => r.querySelector(s);
export let $$ = (s, r = document) => [...r.querySelectorAll(s)];
export let tooltipOccurrences = /* @__PURE__ */ new Map();
export let activityTooltips = [];
export function tooltipAttr(o) {
  tooltipOccurrences.set(o.key, o);
  return `data-tooltip-key="${esc(o.key)}"`;
}
export function detailTooltip(titleText, details, notes = "") {
  const box = document.createElement("div");
  box.className = "activity-tooltip";
  const title = document.createElement("strong");
  title.className = "activity-tooltip-title";
  title.textContent = titleText;
  box.appendChild(title);
  for (const [label, value] of details) {
    const row = document.createElement("div");
    row.className = "activity-tooltip-row";
    const key = document.createElement("span");
    key.textContent = label;
    const detail = document.createElement("span");
    detail.textContent = value;
    row.append(key, detail);
    box.appendChild(row);
  }
  if (notes) {
    const note = document.createElement("div");
    note.className = "activity-tooltip-note";
    note.innerHTML = noteToHtml(notes);
    box.appendChild(note);
  }
  return box;
}
export function tooltipContent(o) {
  if (!o) return detailTooltip("Atividade", []);
  if (!o.isSub && o.item.project) return projTooltip(o.item);
  const details = [
    ["Data", o.displayRange ? `${fmtDL(o.displayRange[0])} a ${fmtDL(o.displayRange[1])}` : fmtDL(o.date)],
    ["Horário", `${fmtH(o.start)}–${fmtH(o.end)}`],
    ["Categoria", cat(o.item.category).name],
    ["Estado", STATUS[effStatus(o)] || "Planejada"]
  ];
  if (o.rec) details.push(["Recorrência", "Atividade recorrente"]);
  if (o.isSub) details.push(["Atividade", o.item.title]);
  const gst = !o.isSub ? goalStats(o.item) : null;
  if (gst) {
    details.push(["Meta", `${o.item.goal.name ? o.item.goal.name + " · " : ""}${gst.done}/${gst.target} feitas · faltam ${gst.target - gst.done}`]);
  }
  const box = detailTooltip(o.isSub ? o.sub.text : occTitle(o), details, noteToPlain(o.item.notes) ? String(o.item.notes || "").trim() : "");
  const subs = !o.isSub ? (o.item.subtasks || []).filter((x) => String(x.text || "").trim()) : [];
  if (subs.length) {
    const nd = subs.filter((x) => x.done).length;
    const sb = document.createElement("div");
    sb.className = "tip-subs";
    sb.innerHTML = `<div class="tip-subs-h">Subtarefas · ${nd}/${subs.length} feitas</div>${subs.map((x, i) => `<div class="tip-sub${x.done ? " done" : ""}"><span>${x.done ? "✓" : i + 1 + "."}</span>${esc(x.text)}</div>`).join("")}`;
    box.appendChild(sb);
  }
  return box;
}
export function tooltipForReference(reference) {
  const element = reference;
  if (element.dataset.tooltipKey) return tooltipContent(tooltipOccurrences.get(element.dataset.tooltipKey));
  if (element.dataset.tooltipTravel) {
    const tr = S.travels.get(element.dataset.tooltipTravel);
    if (tr && tr.holiday) return detailTooltip(tr.title || "Feriado", [
      ["Tipo", tr.holidayType || "Feriado"],
      ...tr.hday && tr.hday !== tr.date ? [["Dia do feriado", fmtDL(tr.hday)]] : [],
      ["Início", `${fmtDL(tr.date)}, ${fmtH(tr.start)}`],
      ["Fim", `${fmtDL(tr.endDate)}, ${fmtH(tr.end)}`]
    ]);
    if (tr && Array.isArray(tr.slots) && tr.slots.length) return detailTooltip(tr.title || rtOf(tr).label, [
      ["Tipo", rtOf(tr).label],
      ...tr.slots.slice(0, 6).map((x) => [fmtDW(x.date), `${fmtH(x.start)}–${fmtH(x.end)}`]),
      ...tr.slots.length > 6 ? [["…", `e mais ${tr.slots.length - 6} dias`]] : []
    ]);
    return tr ? detailTooltip(tr.title || rtOf(tr).label, [
      ["Tipo", rtOf(tr).label],
      [rtOf(tr).s, `${fmtDL(tr.date)}, ${fmtH(tr.start)}`],
      [rtOf(tr).e, `${fmtDL(tr.endDate)}, ${fmtH(tr.end)}`]
    ]) : detailTooltip("Viagem", []);
  }
  const [date, type] = (element.dataset.tooltipPeople || "").split("|");
  const people = date && type ? peopleOn(date)[type] || [] : [];
  return detailTooltip(PTYPES[type]?.label || "Data especial", [
    ["Data", date ? fmtDL(date) : ""],
    ["Pessoas", people.map((person) => person.name).join(", ")]
  ]);
}
export function attachActivityTooltips(root) {
  const targets = [...root.querySelectorAll("[data-tooltip-key], [data-tooltip-travel], [data-tooltip-people]")];
  activityTooltips = tippy(targets, {
    content: tooltipForReference,
    theme: "agenda",
    placement: "top",
    delay: [180, 60],
    maxWidth: 300,
    appendTo: () => document.body,
    trigger: "mouseenter focus",
    touch: false,
    onShow: () => {
      if (S.dragging) return false;
    }
  });
}
export let TABS = [
  ["agenda", "Agenda", "agenda"],
  ["pendencias", "Pendências", "pend"],
  ["resumo", "Resumo", "chart"],
  ["metas", "Metas", "target"],
  ["assistente", "Assistente", "ai"],
  ["datas", "Aniversários", "cake"],
  ["ajustes", "Ajustes", "gear"]
];
export let PTYPES = {
  aniversario: { label: "Aniversariantes", one: "aniversariante", cat: "aniversariantes" },
  profissional: { label: "Dias profissionais", one: "dia profissional", cat: "diasprof" }
};
export function putItem(it) {
  // projeto arrastado para outra data: as fases andam junto com a faixa
  const old = S.items.get(it.id);
  if (it.project && old && old.project && !it._phEdited && old.date !== it.date && validY(old.date) && validY(it.date)) {
    const dl = diffDaysY(old.date, it.date);
    const ou = old.recur && old.recur.until || old.date, nu = it.recur && it.recur.until || it.date;
    if (diffDaysY(ou, nu) === dl && JSON.stringify(old.project.phases || []) === JSON.stringify(it.project.phases || [])) {
      it.project = { ...it.project, phases: (it.project.phases || []).map((ph) => ({ ...ph, start: ph.start ? addY(ph.start, dl) : ph.start, end: ph.end ? addY(ph.end, dl) : ph.end })) };
    }
  }
  delete it._phEdited;
  it.updatedAt = Date.now();
  S.items.set(it.id, it);
  Store.write(it.id);
  scheduleRender();
}
export function delItem(id) {
  const it = S.items.get(id);
  if (it && it.escala) try {
    escUnlinkRows(id);
  } catch {
  }
  S.items.delete(id);
  Store.write(id);
  (it && it.files || []).forEach((f) => maybeDeleteAsset(f.id));
  scheduleRender();
}
export function saveSettings() {
  ensureSettings();
  Store.write("settings");
  render();
}
export function patchOcc(o, patch, opts = {}) {
  const it = clone(S.items.get(o.id));
  if (!it) return;
  const prevStatus = o.status || "planejada";
  if (isRec(it) && !opts.series) {
    it.overrides = it.overrides || {};
    it.overrides[o.origDate] = { ...it.overrides[o.origDate] || {}, ...patch };
  } else {
    Object.assign(it, patch);
  }
  if (patch.status && patch.status !== prevStatus && it.goal && it.goal.enabled && +it.goal.target > 0) {
    const gt = Math.max(1, +it.goal.target || 1);
    let gd = Math.max(0, +it.goal.done || 0);
    if (patch.status === "concluida" && prevStatus !== "concluida") {
      gd = Math.min(gt, gd + 1);
    } else if (prevStatus === "concluida" && patch.status !== "concluida") {
      gd = Math.max(0, gd - 1);
    }
    it.goal = { ...it.goal, target: gt, done: gd };
    if (Array.isArray(it.goal.dates) && it.goal.dates.length) it.goal.done = goalStats(it).done;
  }
  if (opts.hist) {
    it.history = [...it.history || [], { at: Date.now(), text: opts.hist }].slice(-30);
  }
  putItem(it);
}
export function patchSub(o, patch, msg) {
  const it = clone(S.items.get(o.id));
  if (!it) return;
  const x = (it.subtasks || []).find((y) => y.id === o.sub.id);
  if (!x) return;
  Object.assign(x, patch);
  putItem(it);
  render();
  if (msg) toast(msg);
}
export function warnConflicts(date, start, end, key) {
  const id = String(key || "").split("@")[0];
  const c = overlaps(
    { key, start, end },
    activeOn(date).filter((x) => x.id !== id)
  );
  if (c.length) {
    toast(`Conflito de horário com “${c[0].item.title}” (${fmtH(c[0].start)}–${fmtH(c[0].end)}).`, "warn");
  }
}
export function applySug(s) {
  const o = s.o;
  const txt = `Remarcada de ${fmtDW(o.date)} ${fmtH(o.start)} para ${fmtDW(s.date)} ${fmtH(s.start)} (não concluída)`;
  if (o.rec) {
    const it = clone(S.items.get(o.id));
    if (!it) return;
    const nid = "a_" + uid();
    it.overrides = it.overrides || {};
    it.overrides[o.origDate] = { ...it.overrides[o.origDate] || {}, status: "reagendada", movedTo: nid };
    putItem(it);
    const copy = {
      ...clone(it),
      id: nid,
      date: s.date,
      start: s.start,
      end: s.end,
      status: "planejada",
      recur: { freq: "none" },
      overrides: {},
      origin: { seriesId: it.id, date: o.origDate },
      history: [{ at: Date.now(), text: txt }],
      rescheduledCount: 1,
      autoResched: true,
      kept: false,
      createdAt: Date.now()
    };
    putItem(copy);
    return nid;
  } else {
    const it = clone(S.items.get(o.id));
    if (!it) return;
    Object.assign(it, { date: s.date, start: s.start, end: s.end, status: "planejada", kept: false });
    it.rescheduledCount = (it.rescheduledCount || 0) + 1;
    it.history = [...it.history || [], { at: Date.now(), text: txt }].slice(-30);
    putItem(it);
    return it.id;
  }
}
export let isLeap = (y) => y % 4 === 0 && y % 100 !== 0 || y % 400 === 0;
export function peopleOn(d) {
  const dt = parse(d);
  const dd = dt.getDate();
  const mm = dt.getMonth() + 1;
  const y = dt.getFullYear();
  const out = { aniversario: [], profissional: [] };
  for (const pe of S.people.values()) {
    let pd = +pe.day;
    const pm = +pe.month;
    if (pd === 29 && pm === 2 && !isLeap(y)) pd = 28;
    if (pd === dd && pm === mm && out[pe.type]) out[pe.type].push(pe);
  }
  out.aniversario.sort((a, b) => a.name.localeCompare(b.name));
  out.profissional.sort((a, b) => a.name.localeCompare(b.name));
  return out;
}
// ===== Exportar para o Calendário da Apple (.ics) =====
export function icsEsc(t) {
  return String(t || "").replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/([,;])/g, "\\$1");
}
export function icsFold(line) {
  const out = [];
  let cur = "";
  let bytes = 0;
  for (const ch of line) {
    const b = new TextEncoder().encode(ch).length;
    if (bytes + b > 73) {
      out.push(cur);
      cur = " " + ch;
      bytes = 1 + b;
    } else {
      cur += ch;
      bytes += b;
    }
  }
  out.push(cur);
  return out.join("\r\n");
}
export let ICS_TZ = "America/Sao_Paulo";
export let ICS_DAY = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];
export const icsD = (d) => d.replace(/-/g, "");
export const icsDT = (d, t) => `${icsD(d)}T${(t || "00:00").replace(":", "")}00`;
export function icsStamp() {
  return new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
}
export function icsEndDate(d, start, end) {
  return toMin(end) <= toMin(start) ? addY(d, 1) : d;
}
export function buildICS() {
  const L = [];
  const stamp = icsStamp();
  const push = (x) => L.push(icsFold(x));
  push("BEGIN:VCALENDAR");
  push("VERSION:2.0");
  push("PRODID:-//Agenda Inteligente//PT-BR");
  push("CALSCALE:GREGORIAN");
  push("METHOD:PUBLISH");
  push("X-WR-CALNAME:Agenda Inteligente");
  push(`X-WR-TIMEZONE:${ICS_TZ}`);
  push("BEGIN:VTIMEZONE");
  push(`TZID:${ICS_TZ}`);
  push("BEGIN:STANDARD");
  push("DTSTART:19700101T000000");
  push("TZOFFSETFROM:-0300");
  push("TZOFFSETTO:-0300");
  push("TZNAME:-03");
  push("END:STANDARD");
  push("END:VTIMEZONE");
  let n = 0;
  const alarm = (min, title) => {
    if (!(+min > 0)) return;
    push("BEGIN:VALARM");
    push("ACTION:DISPLAY");
    push(`DESCRIPTION:${icsEsc(title)}`);
    push(`TRIGGER:-PT${+min}M`);
    push("END:VALARM");
  };
  const descOf = (it) => {
    const parts = [];
    const g = it.goal;
    if (g && g.enabled) {
      const st = goalStats(it);
      parts.push(`Meta: ${g.name || it.title}${st ? ` (${st.done}/${st.target})` : ""}`);
    }
    const subs = (it.subtasks || []).filter((x) => String(x.text || "").trim());
    if (subs.length) parts.push("Subtarefas:\n" + subs.map((x) => `${x.done ? "✓" : "•"} ${x.text}`).join("\n"));
    const nt = noteToPlain(it.notes);
    if (nt) parts.push(nt);
    return parts.join("\n\n");
  };
  const evHead = (uid, title, it) => {
    push("BEGIN:VEVENT");
    push(`UID:${uid}`);
    push(`DTSTAMP:${stamp}`);
    push(`SUMMARY:${icsEsc(title)}`);
    if (it) {
      const c = cat(it.category);
      if (c && c.name) push(`CATEGORIES:${icsEsc(c.name)}`);
      const ds = descOf(it);
      if (ds) push(`DESCRIPTION:${icsEsc(ds)}`);
    }
  };
  for (const it of S.items.values()) {
    if (!it || !validY(it.date) || !validT(it.start) || !validT(it.end)) continue;
    const uid = `${it.id}@agenda-inteligente`;
    const r = it.recur || { freq: "none" };
    const rec = isRec(it);
    if (!rec && it.status === "cancelada") continue;
    evHead(uid, it.title || "Atividade", it);
    push(`DTSTART;TZID=${ICS_TZ}:${icsDT(it.date, it.start)}`);
    push(`DTEND;TZID=${ICS_TZ}:${icsDT(icsEndDate(it.date, it.start, it.end), it.end)}`);
    if (rec) {
      const until = r.until ? `;UNTIL=${icsD(r.until)}T235959` : "";
      if (r.freq === "daily") push(`RRULE:FREQ=DAILY${until}`);
      else if (r.freq === "weekdays") push(`RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR${until}`);
      else if (r.freq === "weekly") push(`RRULE:FREQ=WEEKLY;BYDAY=${(r.days && r.days.length ? r.days : [dow(it.date)]).map((x) => ICS_DAY[x]).join(",")}${until}`);
      else if (r.freq === "monthly") push(`RRULE:FREQ=MONTHLY;BYMONTHDAY=${+it.date.slice(8)}${until}`);
      else if (r.freq === "custom") {
        const extra = (r.dates || []).filter((x) => x !== it.date);
        for (let i = 0; i < extra.length; i += 20) push(`RDATE;TZID=${ICS_TZ}:${extra.slice(i, i + 20).map((x) => icsDT(x, it.start)).join(",")}`);
      }
      const ex = Object.entries(it.overrides || {}).filter(([, ov]) => ov && (ov.deleted || ov.status === "cancelada" || ov.date || ov.start || ov.end)).map(([d0]) => d0);
      for (let i = 0; i < ex.length; i += 20) push(`EXDATE;TZID=${ICS_TZ}:${ex.slice(i, i + 20).map((x) => icsDT(x, it.start)).join(",")}`);
    }
    alarm(it.reminder, it.title);
    push("END:VEVENT");
    n++;
    if (rec) {
      for (const [d0, ov] of Object.entries(it.overrides || {})) {
        if (!ov || ov.deleted || ov.status === "cancelada" || !(ov.date || ov.start || ov.end)) continue;
        const nd = ov.date || d0;
        const ns = ov.start || it.start;
        const ne = ov.end || it.end;
        evHead(`${it.id}-${icsD(d0)}@agenda-inteligente`, it.title || "Atividade", it);
        push(`DTSTART;TZID=${ICS_TZ}:${icsDT(nd, ns)}`);
        push(`DTEND;TZID=${ICS_TZ}:${icsDT(icsEndDate(nd, ns, ne), ne)}`);
        alarm(it.reminder, it.title);
        push("END:VEVENT");
        n++;
      }
    }
    for (const sb of it.subtasks || []) {
      if (!sb || !validY(sb.date) || !validT(sb.start) || !String(sb.text || "").trim()) continue;
      const dur = Math.max(5, +sb.dur || 30);
      const endM = Math.min(1439, toMin(sb.start) + dur);
      evHead(`${it.id}-sub-${sb.id}@agenda-inteligente`, `${sb.text} · ${it.title}`, null);
      push(`DTSTART;TZID=${ICS_TZ}:${icsDT(sb.date, sb.start)}`);
      push(`DTEND;TZID=${ICS_TZ}:${icsDT(sb.date, fromMin(endM))}`);
      push("END:VEVENT");
      n++;
    }
  }
  for (const tr of S.travels.values()) {
    if (!tr || !validY(tr.date) || !validY(tr.endDate)) continue;
    const title = tr.holiday ? `FERIADO · ${tr.title || ""}`.trim() : `${rtOf(tr).label.toUpperCase()} · ${tr.title || ""}`.trim();
    if (Array.isArray(tr.slots) && tr.slots.length) {
      tr.slots.forEach((sl, si) => {
        evHead(`${tr.id}-${si}@agenda-inteligente`, title, null);
        push(`DTSTART;TZID=${ICS_TZ}:${icsDT(sl.date, sl.start)}`);
        push(`DTEND;TZID=${ICS_TZ}:${icsDT(sl.date, sl.end)}`);
        push("END:VEVENT");
        n++;
      });
      continue;
    }
    evHead(`${tr.id}@agenda-inteligente`, title, null);
    const allDay = !tr.start || !tr.end || tr.start === "00:00" && (tr.end === "23:59" || tr.end === "24:00" || tr.end === "00:00");
    if (allDay) {
      push(`DTSTART;VALUE=DATE:${icsD(tr.date)}`);
      push(`DTEND;VALUE=DATE:${icsD(addY(tr.endDate, 1))}`);
    } else {
      push(`DTSTART;TZID=${ICS_TZ}:${icsDT(tr.date, tr.start)}`);
      push(`DTEND;TZID=${ICS_TZ}:${icsDT(tr.endDate, tr.end)}`);
    }
    const nt = noteToPlain(tr.notes);
    if (nt) push(`DESCRIPTION:${icsEsc(nt)}`);
    push("TRANSP:TRANSPARENT");
    push("END:VEVENT");
    n++;
  }
  const y0 = +todayY().slice(0, 4);
  for (const pe of S.people.values()) {
    if (!pe || !(+pe.day >= 1) || !(+pe.month >= 1)) continue;
    let d = `${y0}-${pad(+pe.month)}-${pad(+pe.day)}`;
    if (+pe.month === 2 && +pe.day === 29) d = `${y0 - y0 % 4}-02-29`;
    const isB = pe.type === "aniversario";
    const title = isB ? `ANIVERSARIANTE ${shortName(pe.name).toLocaleUpperCase("pt-BR")}` : `${pe.role || (PTYPES[pe.type] ? PTYPES[pe.type].label : "Data")} · ${pe.name}`;
    evHead(`${pe.id}@agenda-inteligente`, title, null);
    push(`DTSTART;VALUE=DATE:${icsD(d)}`);
    push(`DTEND;VALUE=DATE:${icsD(addY(d, 1))}`);
    push("RRULE:FREQ=YEARLY");
    push("TRANSP:TRANSPARENT");
    if (isB) {
      push("BEGIN:VALARM");
      push("ACTION:DISPLAY");
      push(`DESCRIPTION:${icsEsc(title)}`);
      push("TRIGGER;RELATED=START:PT8H");
      push("END:VALARM");
    }
    push("END:VEVENT");
    n++;
  }
  push("END:VCALENDAR");
  return { text: L.join("\r\n") + "\r\n", count: n };
}
export async function exportToAppleCalendar() {
  const { text, count } = buildICS();
  if (!count) {
    toast("Não há compromissos para enviar.");
    return;
  }
  const name = "agenda-inteligente.ics";
  const blob = new Blob([text], { type: "text/calendar;charset=utf-8" });
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
  try {
    if (ios && navigator.canShare && navigator.canShare({ files: [new File([blob], name, { type: "text/calendar" })] })) {
      await navigator.share({ files: [new File([blob], name, { type: "text/calendar" })], title: "Agenda Inteligente" });
      return;
    }
  } catch (e) {
    if (e && e.name === "AbortError") return;
  }
  if (ios) {
    const url = URL.createObjectURL(blob);
    location.href = url;
    setTimeout(() => URL.revokeObjectURL(url), 6e4);
  } else {
    triggerBrowserDownload(name, blob);
  }
  toast(`${count} ${plural(count, "compromisso", "compromissos")} no arquivo ${name}. Abra o arquivo para adicioná-los ao Calendário.`);
}
export let TFONTS = [
  ["", "Padrão"],
  ["Helvetica", "-apple-system, 'Helvetica Neue', Helvetica, Arial, sans-serif"],
  ["Avenir", "'Avenir Next', Avenir, 'Segoe UI', sans-serif"],
  ["Futura", "Futura, 'Trebuchet MS', sans-serif"],
  ["Gill Sans", "'Gill Sans', 'Gill Sans MT', Calibri, sans-serif"],
  ["Georgia", "Georgia, serif"],
  ["Times", "'Times New Roman', Times, serif"],
  ["Baskerville", "Baskerville, 'Baskerville Old Face', serif"],
  ["Didot", "Didot, 'Bodoni 72', 'Bodoni MT', serif"],
  ["American Typewriter", "'American Typewriter', 'Courier New', serif"],
  ["Courier", "'Courier New', Courier, monospace"],
  ["Chalkduster", "Chalkduster, 'Chalkboard SE', 'Comic Sans MS', fantasy"],
  ["Marker Felt", "'Marker Felt', 'Comic Sans MS', cursive"],
  ["Snell Roundhand", "'Snell Roundhand', 'Brush Script MT', cursive"]
];
export let TSIZES = [9, 10, 11, 12, 13, 14, 15, 16, 18, 20, 22, 24, 28];
export let TALIGNS = [["tl", "Superior esquerda"], ["tc", "Superior centro"], ["tr", "Superior direita"], ["ml", "Centro esquerda"], ["mc", "Centro"], ["mr", "Centro direita"], ["bl", "Inferior esquerda"], ["bc", "Inferior centro"], ["br", "Inferior direita"]];
export function tFamily(name) {
  const f = TFONTS.find((x) => x[0] === name);
  return f && f[0] ? f[1] : "";
}
export function cleanTStyle(ts) {
  ts = ts || {};
  const out = {};
  if (ts.upper) out.upper = true;
  if (ts.bold) out.bold = true;
  if (TALIGNS.some((a) => a[0] === ts.align) && ts.align !== "tl") out.align = ts.align;
  if (tFamily(ts.font)) out.font = ts.font;
  if (TSIZES.includes(+ts.size)) out.size = +ts.size;
  return Object.keys(out).length ? out : null;
}
export function tStyleAttr(ts) {
  if (!ts) return "";
  const css = [];
  const fam = tFamily(ts.font);
  if (fam) css.push(`font-family:${fam}`);
  if (ts.size) css.push(`font-size:${+ts.size}px`);
  if (ts.upper) css.push("text-transform:uppercase");
  if (ts.bold) css.push("font-weight:700 !important");
  return css.length ? ` style="${esc(css.join(";"))}"` : "";
}
export function tfmtPopHTML(ts) {
  ts = ts || {};
  const al = ts.align || "tl";
  return `<div class="tfmt-row">
      <button type="button" class="tfmt-tg" data-tf="upper" aria-pressed="${!!ts.upper}" title="Todas maiúsculas">AA</button>
      <button type="button" class="tfmt-tg" data-tf="bold" aria-pressed="${!!ts.bold}" title="Negrito"><b>N</b></button>
    </div>
    <div class="tfmt-lab">Alinhamento</div>
    <div class="tfmt-grid">${TALIGNS.map((a) => `<button type="button" data-tf-al="${a[0]}" aria-pressed="${al === a[0]}" title="${a[1]}" aria-label="${a[1]}"><i class="al-${a[0]}"></i></button>`).join("")}</div>
    <label class="tfmt-lab">Fonte<select class="inp" data-tf-font>${TFONTS.map((f) => `<option value="${esc(f[0])}" ${(ts.font || "") === f[0] ? "selected" : ""} style="${f[0] ? `font-family:${esc(f[1])}` : ""}">${f[1] && f[0] ? f[0] : "Padrão"}</option>`).join("")}</select></label>
    <label class="tfmt-lab">Tamanho<select class="inp" data-tf-size><option value="">Padrão</option>${TSIZES.map((n) => `<option value="${n}" ${+ts.size === n ? "selected" : ""}>${n}</option>`).join("")}</select></label>
    <button type="button" class="tfmt-reset" data-tf="reset">Restaurar padrão</button>`;
}
export let GOAL_WD = ["D", "S", "T", "Q", "Q", "S", "S"];
export let GOAL_WDN = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
export function goalDefaultDays(start, n) {
  n = Math.max(0, Math.min(7, +n || 0));
  const s0 = validY(start) ? dow(start) : 1;
  const set = [];
  for (let k = 0; k < n; k++) {
    let v = (s0 + Math.round(k * 7 / n)) % 7;
    while (set.includes(v)) v = (v + 1) % 7;
    set.push(v);
  }
  return set.sort((a, b) => a - b);
}
export function goalPlan(start, days, target, until) {
  const dates = [];
  target = Math.max(0, +target || 0);
  if (!validY(start) || !(days || []).length || !target) return { dates, fits: false };
  const lim = validY(until) ? until : addY(start, 3650);
  for (let x = start; x <= lim && dates.length < target; x = addY(x, 1)) {
    if (days.includes(dow(x))) dates.push(x);
  }
  return { dates, fits: dates.length >= target };
}
export function goalStats(it) {
  const g = it && it.goal;
  if (!g || !g.enabled) return null;
  if (Array.isArray(g.dates) && g.dates.length) {
    const ov = it.overrides || {};
    const cells = g.dates.map((dt, i) => ({ i, date: dt, done: !!(ov[dt] && ov[dt].status === "concluida") }));
    const done = cells.filter((c) => c.done).length;
    return { name: g.name || it.title, target: cells.length, done, cells, planned: true };
  }
  const t = Math.max(1, +g.target || 1);
  const dn = Math.max(0, Math.min(t, +g.done || 0));
  return { name: g.name || it.title, target: t, done: dn, cells: Array.from({ length: t }, (_, i) => ({ i, date: "", done: i < dn })), planned: false };
}
export function goalCellsHTML(cells, key) {
  return `<div class="gboard">${cells.map(
    (c) => `<button type="button" class="gcell${c.done ? " is-done" : ""}"${key ? ` data-gl-cell="${esc(key)}" data-gl-date="${c.date}" data-gl-i="${c.i}"` : ""} aria-pressed="${c.done}" title="${c.i + 1}ª vez${c.date ? ` · ${fmtDW(c.date)}` : ""} · ${c.done ? "feita" : "não feita"} (clique para marcar)"><b>${c.i + 1}</b>${c.date ? `<small>${c.date.slice(8)}/${c.date.slice(5, 7)}</small>` : ""}${c.done ? `<i>${ic("check", 11)}</i>` : ""}</button>`
  ).join("")}</div>`;
}
export function goalDaysHTML(days) {
  return GOAL_WD.map((l, i) => `<button type="button" class="gl-day" data-gl-day="${i}" aria-pressed="${days.includes(i)}" title="${GOAL_WDN[i]}">${l}</button>`).join("");
}
export function toggleGoalCell(id, date, i) {
  const it0 = S.items.get(id);
  if (!it0 || S.readOnly || !it0.goal) return false;
  const it = clone(it0);
  const g = it.goal;
  if (Array.isArray(g.dates) && g.dates.length && date) {
    it.overrides = it.overrides || {};
    const ov = { ...it.overrides[date] || {} };
    if (ov.status === "concluida") delete ov.status;
    else ov.status = "concluida";
    if (Object.keys(ov).length) it.overrides[date] = ov;
    else delete it.overrides[date];
  } else {
    const t = Math.max(1, +g.target || 1);
    const dn = +g.done || 0;
    g.done = Math.max(0, Math.min(t, i < dn ? i : i + 1));
  }
  it.goal = { ...it.goal, done: goalStats(it).done };
  putItem(it);
  return true;
}
export function goalRestart(id, start) {
  // reinicia a meta a partir de outro dia: o que já foi feito fica; só as vezes que faltam são remanejadas
  const it0 = S.items.get(id);
  if (!it0 || !it0.goal || !validY(start)) return null;
  const it = clone(it0);
  const g = it.goal;
  const st = goalStats(it);
  if (Array.isArray(g.dates) && g.dates.length) {
    const doneDates = st.cells.filter((c) => c.done).map((c) => c.date);
    const left = st.target - doneDates.length;
    const days = (g.days || []).length ? g.days : goalDefaultDays(start, Math.max(1, g.perWeek || 1));
    const used = new Set(doneDates);
    const add = [];
    for (let x = start, n = 0; add.length < left && n < 3650; x = addY(x, 1), n++) if (days.includes(dow(x)) && !used.has(x)) add.push(x);
    const ds = [...doneDates, ...add].sort();
    const ov0 = it.overrides || {}, keep = {};
    ds.forEach((x) => {
      if (ov0[x] && (doneDates.includes(x) || !add.includes(x) || ov0[x].notes)) keep[x] = ov0[x];
    });
    Object.assign(it, { date: ds[0], status: "planejada", recur: { freq: "custom", days: [], until: "", dates: ds }, overrides: keep, span: false });
    const last = add.length ? add[add.length - 1] : ds[ds.length - 1];
    it.goal = { ...g, dates: ds, target: ds.length, until: !g.until || last > g.until ? last : g.until, restartedAt: start };
    it.goal.done = goalStats(it).done;
    it.history = [...it.history || [], { at: Date.now(), text: `Meta reiniciada a partir de ${fmtD(start)}: ${doneDates.length} feitas mantidas, ${add.length} remanejadas` }].slice(-30);
    putItem(it);
    return { kept: doneDates.length, moved: add.length, first: add[0] || "", last };
  }
  if (!isRec(it)) it.date = start;
  it.goal = { ...g, restartedAt: start };
  it.history = [...it.history || [], { at: Date.now(), text: `Meta reiniciada a partir de ${fmtD(start)}` }].slice(-30);
  putItem(it);
  return { kept: st.done, moved: st.target - st.done, first: start, last: "" };
}
export function goalOpenKey(it) {
  if (!isRec(it)) return it.id;
  const st = goalStats(it);
  const next = st && st.cells.find((c) => !c.done && c.date >= todayY()) || st && st.cells.find((c) => c.date) || null;
  return `${it.id}@${next ? next.date : it.date}`;
}
export function metasHTML() {
  const list = [...S.items.values()].filter((it) => it.goal && it.goal.enabled).map((it) => ({ it, st: goalStats(it) })).filter((x) => x.st);
  list.sort((a, b) => (a.st.done >= a.st.target) - (b.st.done >= b.st.target) || String(a.it.goal.until || "9").localeCompare(String(b.it.goal.until || "9")));
  const tDone = list.reduce((n, x) => n + x.st.done, 0);
  const tAll = list.reduce((n, x) => n + x.st.target, 0);
  const complete = list.filter((x) => x.st.done >= x.st.target).length;
  const tile = (n, l, c) => `<div class="tile" style="--tc:${c}"><b>${n}</b><span>${l}</span></div>`;
  const card = ({ it, st }) => {
    const g = it.goal;
    const pct = Math.round(st.done / Math.max(1, st.target) * 100);
    const days = (g.days || []).map((x) => GOAL_WDN[x]).join(", ");
    const info = [esc(it.title), g.days && g.days.length ? `${g.days.length}x por semana (${days})` : "", g.until ? `limite ${fmtD(g.until)}` : "", `${pct}%`].filter(Boolean).join(" · ");
    return `<div class="card gl-card"><h2><span>${esc(st.name)}</span><span class="muted num">${st.done}/${st.target}</span></h2>
      <div class="gl-info">${info}</div>
      <div class="goal-progress-track"><div class="goal-progress-fill${st.done >= st.target ? " is-complete" : ""}" style="width:${pct}%"></div></div>
      ${goalCellsHTML(st.cells, it.id)}
      <div class="gl-foot"><span class="gl-leg"><i class="gl-sq is-done"></i>Feitas ${st.done}</span><span class="gl-leg"><i class="gl-sq"></i>Não feitas ${st.target - st.done}</span><span class="sp"></span>${S.readOnly || st.done >= st.target ? "" : `<button type="button" class="btn btn-sm" data-gl-restart="${esc(it.id)}" title="Mantém o que já foi feito e remaneja as vezes que faltam a partir do novo dia de início">↻ Reiniciar a partir de…</button>`}<button type="button" class="btn btn-sm" data-gl-open="${esc(it.id)}">Abrir atividade</button></div>
    </div>`;
  };
  return `<section class="page pform">
    <div class="page-h"><h1>Metas</h1></div>
    <div class="tiles">${tile(list.length, "Metas", "#1E3A8A")}${tile(tDone, "Feitas", "#0B1A3F")}${tile(Math.max(0, tAll - tDone), "Faltam", "#EF4444")}${tile(complete, "Concluídas", "#16A34A")}</div>
    ${list.length ? list.map(card).join("") : `<div class="card"><p class="muted" style="margin:0">Nenhuma meta ainda. Abra uma atividade e, em METAS, clique em “Criar meta”.</p></div>`}
  </section>`;
}
export let BDAY_START = 5 * 60 + 15;
export let BDAY_END = 5 * 60 + 30;
export function hexLum(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || "").trim());
  if (!m) return 0.5;
  const v = parseInt(m[1], 16);
  const ch = [v >> 16 & 255, v >> 8 & 255, v & 255].map((x) => {
    x /= 255;
    return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}
export function shortName(n) {
  const parts = String(n || "").trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return parts[0] || "";
  const small = /^(d[aeo]s?|e|del|van|von)$/i;
  let last = parts[parts.length - 1];
  return parts[0] === last || small.test(last) ? parts[0] : `${parts[0]} ${last}`;
}
export function bdayLabel(list) {
  const names = list.map((pe) => shortName(pe.name).toLocaleUpperCase("pt-BR"));
  return esc(`${list.length > 1 ? "ANIVERSARIANTES" : "ANIVERSARIANTE"} ${names.join(" · ")}`);
}
export function peopleChips(d, cls, skipBday) {
  const on = peopleOn(d);
  return Object.keys(PTYPES).filter((k) => on[k].length && !S.hidden.has(PTYPES[k].cat) && !(skipBday && k === "aniversario")).map(
    (k) => `<button class="${cls}" data-pday="${d}" data-ptype="${k}" data-tooltip-people="${d}|${k}" style="--c:${safeColor(
      cat(PTYPES[k].cat).color
    )}">${ic(
      k === "aniversario" ? "cake" : "note"
    )}${k === "aniversario" ? `<span>${bdayLabel(on[k])}</span>` : `<span>${PTYPES[k].label}</span><b>${on[k].length}</b>`}</button>`
  ).join("");
}
export let greet = (pe) => pe.type === "aniversario" ? `Feliz aniversário, ${pe.name.split(" ")[0]}! Desejo muita saúde, paz e alegrias. Um grande abraço!` : `Parabéns pelo seu dia${pe.role ? ` (${pe.role})` : ""}, ${pe.name.split(" ")[0]}! Obrigado por tudo o que você faz. Um grande abraço!`;
export function firstNm(pe) {
  const w = String(pe.name || "").trim().split(/\s+/)[0] || "";
  return w ? w.charAt(0).toLocaleUpperCase("pt-BR") + w.slice(1).toLocaleLowerCase("pt-BR") : "";
}
export let BDAY_MSG_DEFAULT = [
  { t: "Simples", m: "Feliz aniversário, {nome}! Desejo muita saúde, paz e alegrias. Um grande abraço!" },
  { t: "Com bênção", m: "Parabéns, {nome}! Que Deus abençoe sua vida com saúde, paz e muitas alegrias neste novo ano. Feliz aniversário!" },
  { t: "Com versículo", m: "Feliz aniversário, {nome}! “O Senhor te abençoe e te guarde; o Senhor faça resplandecer o seu rosto sobre ti.” (Números 6:24-25). Um abraço com carinho!" },
  { t: "Gratidão", m: "{nome}, hoje é dia de agradecer a Deus pela sua vida! Que este novo ano seja cheio de bênçãos e conquistas. Parabéns!" },
  { t: "Da igreja", m: "{nome}, toda a família da {igreja} se alegra com você hoje! Feliz aniversário, e que Deus continue abençoando cada passo seu." }
];
export function bdayTemplates() {
  const t = ST().bdayMsgs;
  return Array.isArray(t) && t.length ? t : BDAY_MSG_DEFAULT;
}
export function bdayMsgs(pe) {
  const n = firstNm(pe);
  const ch = typeof churchOf === "function" ? churchOf(pe).split(" · ")[0] : "";
  const grp = ch && typeof MEMBER_GROUPS !== "undefined" ? MEMBER_GROUPS.find((g) => g.label === ch) : null;
  const igr = grp ? grp.toastName : "igreja";
  return bdayTemplates().map((x) => ({ t: x.t, m: String(x.m || "").replace(/\{nome\}/gi, n).replace(/\{igreja\}/gi, igr) }));
}
export function openWaPicker(btn, pe) {
  closeWaPicker();
  const msgs = bdayMsgs(pe);
  const pop = document.createElement("div");
  pop.className = "wa-pick";
  pop.setAttribute("role", "menu");
  const listHTML = () => `<div class="wa-pick-h">${ic("wa", 15)} Mensagem para ${esc(firstNm(pe))}</div>` + msgs.map(
    (x, i) => `<div class="wa-row"><a class="wa-opt" role="menuitem" target="_blank" rel="noopener" href="${esc("https://wa.me/?text=" + encodeURIComponent(x.m))}"><b>${esc(x.t)}</b><span>${esc(x.m)}</span></a><button type="button" class="wa-ed" data-wa-ed="${i}" title="Editar esta mensagem antes de enviar">Editar</button></div>`
  ).join("") + `<div class="wa-foot muted small">Para mudar as mensagens de vez: Ajustes → Mensagens de aniversário</div>`;
  pop.innerHTML = listHTML();
  document.body.appendChild(pop);
  const r = btn.getBoundingClientRect();
  const w = pop.offsetWidth, h = pop.offsetHeight;
  let left = Math.min(window.innerWidth - w - 8, Math.max(8, r.right - w));
  let top = r.bottom + 6;
  if (top + h > window.innerHeight - 8) top = Math.max(8, r.top - h - 6);
  pop.style.left = left + "px";
  pop.style.top = top + "px";
  pop.addEventListener("click", (e) => {
    e.stopPropagation();
    const ed = e.target.closest("[data-wa-ed]");
    if (ed) {
      const x = msgs[+ed.dataset.waEd];
      pop.innerHTML = `<div class="wa-pick-h">${ic("wa", 15)} ${esc(x.t)} · para ${esc(firstNm(pe))}</div><textarea class="inp wa-ta" rows="6">${esc(x.m)}</textarea><div class="wa-ed-f"><button type="button" class="btn btn-sm" data-wa-back>Voltar</button><span class="sp"></span><a class="btn btn-sm btn-primary" data-wa-send target="_blank" rel="noopener" href="#">${ic("wa", 14)} Enviar no WhatsApp</a></div>`;
      const ta = pop.querySelector(".wa-ta");
      const a = pop.querySelector("[data-wa-send]");
      const upd = () => a.href = "https://wa.me/?text=" + encodeURIComponent(ta.value);
      ta.addEventListener("input", upd);
      upd();
      ta.focus();
      ta.setSelectionRange(ta.value.length, ta.value.length);
      return;
    }
    if (e.target.closest("[data-wa-back]")) {
      pop.innerHTML = listHTML();
      return;
    }
    if (e.target.closest(".wa-opt, [data-wa-send]")) setTimeout(closeWaPicker, 50);
  });
  setTimeout(() => {
    document.addEventListener("pointerdown", waOutside, true);
    document.addEventListener("keydown", waEsc, true);
  }, 0);
}
export function waOutside(e) {
  if (!e.target.closest(".wa-pick")) closeWaPicker();
}
export function waEsc(e) {
  if (e.key === "Escape") {
    e.stopPropagation();
    e.preventDefault();
    closeWaPicker();
  }
}
export function closeWaPicker() {
  document.querySelectorAll(".wa-pick").forEach((x) => x.remove());
  document.removeEventListener("pointerdown", waOutside, true);
  document.removeEventListener("keydown", waEsc, true);
}
document.addEventListener("click", (e) => {
  const b = e.target.closest && e.target.closest("[data-wa-pick]");
  if (!b) return;
  const pe = S.people.get(b.dataset.waPick);
  if (!pe) return;
  e.preventDefault();
  e.stopPropagation();
  if (document.querySelector(".wa-pick")) {
    closeWaPicker();
    return;
  }
  openWaPicker(b, pe);
}, true);
export function waBtn(pe, extra) {
  if (pe.type !== "aniversario") return `<a class="btn btn-sm" target="_blank" rel="noopener" href="${esc(waLink(pe))}" title="Abre o WhatsApp com a mensagem pronta; escolha o contato na sua lista"${extra || ""}>${ic("wa", 16)} Enviar WhatsApp</a>`;
  return `<button type="button" class="btn btn-sm" data-wa-pick="${esc(pe.id)}" title="Escolha a mensagem de aniversário e abra no WhatsApp"${extra || ""}>${ic("wa", 16)} Enviar WhatsApp</button>`;
}
export function waLink(pe) {
  return `https://wa.me/?text=${encodeURIComponent(greet(pe))}`;
}
export function parsePeople(text, type) {
  const out = [];
  const bad = [];
  for (const raw of String(text || "").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const m = line.match(/(\d{1,2})\s*[\/.]\s*(\d{1,2})(?:[\/.]\d{2,4})?/) || line.match(/\b(\d{1,2})-(\d{1,2})(?:-\d{4})?\b/);
    if (!m || m.index === void 0) {
      bad.push(line);
      continue;
    }
    const day = +m[1];
    const month = +m[2];
    if (day < 1 || day > 31 || month < 1 || month > 12) {
      bad.push(line);
      continue;
    }
    const rest = line.slice(0, m.index) + " ; " + line.slice(m.index + m[0].length);
    const phoneM = rest.match(/\+?\d[\d\s().\-]{7,}\d/);
    const whatsapp = phoneM ? phoneM[0].replace(/\D/g, "") : "";
    const parts = (phoneM ? rest.replace(phoneM[0], " ; ") : rest).split(/[;,\t|]| - /).map((x) => x.trim()).filter(Boolean);
    const name = parts[0] || "";
    const role = type === "profissional" ? parts[1] || "" : "";
    if (!name) {
      bad.push(line);
      continue;
    }
    out.push({ name: name.slice(0, 80), day, month, whatsapp, role: role.slice(0, 60) });
  }
  return { out, bad };
}
export function addPerson(type, v) {
  if (S.readOnly) {
    toast("Esta agenda está disponível só para leitura.");
    return null;
  }
  const pe = {
    id: "p_" + uid(),
    kind: "person",
    type,
    name: v.name,
    day: +v.day,
    month: +v.month,
    whatsapp: v.whatsapp || "",
    role: v.role || "",
    createdAt: Date.now()
  };
  S.people.set(pe.id, pe);
  Store.write(pe.id);
  return pe;
}
export function peopleHTML() {
  const type = S.peopleTab;
  const P = PTYPES[type];
  const prof = type === "profissional";
  const ro = S.readOnly ? "disabled" : "";
  const list = [...S.people.values()].filter((x) => x.type === type).sort((a, b) => a.month - b.month || a.day - b.day || a.name.localeCompare(b.name));
  const t = parse(todayY());
  const tm = t.getMonth() + 1;
  const td = t.getDate();
  const nextKey = (x) => {
    const k = x.month * 100 + x.day;
    const now = tm * 100 + td;
    return k >= now ? k : k + 1300;
  };
  const upcoming = list.slice().sort((a, b) => nextKey(a) - nextKey(b)).slice(0, 5);
  const days = Array.from({ length: 31 }, (_, i) => `<option value="${i + 1}" ${i + 1 === td ? "selected" : ""}>${i + 1}</option>`).join("");
  const months = MONTHS.map((m, i) => `<option value="${i + 1}" ${i + 1 === tm ? "selected" : ""}>${m}</option>`).join("");
  const rows = list.map(
    (x) => `<div class="prow2"><input class="inp" data-pe-f="name" data-id="${x.id}" value="${esc(
      x.name
    )}" aria-label="Nome" ${ro}>${prof ? `<input class="inp" data-pe-f="role" data-id="${x.id}" value="${esc(
      x.role || ""
    )}" placeholder="Profissão ou data" aria-label="Profissão" ${ro}>` : ""}<span class="pdate num">${pad(x.day)}/${pad(
      x.month
    )}${x.year ? "/" + x.year : ""}</span>${waBtn(x, ` aria-label="Enviar WhatsApp para ${esc(x.name)}"`)}${S.readOnly ? "" : `<button class="sh" data-act="pe-del" data-id="${x.id}" aria-label="Remover ${esc(x.name)}">✕</button>`}</div>`
  ).join("");
  return `<section class="page pform">
  <div class="page-h"><div><h1>Aniversários e dias profissionais</h1></div>
    <div class="seg" role="group">${Object.entries(PTYPES).map(([k, v]) => `<button data-act="pe-tab" data-val="${k}" aria-pressed="${k === type}">${v.label}</button>`).join("")}</div></div>
  <div class="card"><h2 style="margin-bottom:10px">Adicionar ${prof ? "dia profissional" : "aniversariante"}</h2>
    <form id="pe-form" class="pe-add"><input class="inp" id="pe-name" placeholder="Nome" aria-label="Nome" ${ro} required>${prof ? `<input class="inp" id="pe-role" placeholder="Profissão (ex.: Dia do Médico)" aria-label="Profissão" ${ro}>` : ""}<select class="inp" id="pe-day" aria-label="Dia" ${ro}>${days}</select><select class="inp" id="pe-month" aria-label="Mês" ${ro}>${months}</select><button class="btn btn-primary btn-sm" type="submit" ${ro}>Adicionar</button>${prof ? "" : `<button type="button" class="btn btn-sm di-pagebtn" data-act="doc-import" ${ro}>${ic("doc", 15)} Anexar doc</button><span class="pe-doc-tag" id="pe-doc-tag" ${S.peDocFile ? "" : "hidden"}>${S.peDocFile ? esc(S.peDocFile.name) : ""}</span>`}</form>
    <details style="margin-top:12px"><summary class="small" style="cursor:pointer">Colar uma lista inteira de uma vez</summary>
      <p class="note">Uma pessoa por linha: <span class="num">${prof ? "Nome; dia/mês; Profissão" : "Nome; dia/mês"}</span>. Exemplo: <span class="num">${prof ? "Ana Souza; 18/10; Dia do Médico" : "Ana Souza; 14/03"}</span></p>
      <textarea class="inp" id="pe-bulk" rows="6" style="width:100%" placeholder="Cole aqui a lista" ${ro}></textarea>
      <div class="actions" style="margin-top:8px"><button class="btn btn-sm btn-primary" data-act="pe-bulk" ${ro}>Salvar lista</button></div></details></div>
  ${upcoming.length ? `<div class="card"><h2 style="margin-bottom:10px">Próximos</h2><ul class="simple">${upcoming.map(
    (x) => `<li><span class="dot" style="--c:${safeColor(cat(P.cat).color)}"></span>${esc(x.name)}${x.role ? ` <span class="muted small">· ${esc(x.role)}</span>` : ""}<span class="muted num">${pad(x.day)}/${pad(x.month)}</span></li>`
  ).join("")}</ul></div>` : ""}
  <div class="card"><h2 style="margin-bottom:10px">${P.label} <span class="muted small num">${list.length}</span></h2>${rows || `<p class="muted" style="margin:0">Nenhum ${P.one} ainda.</p>`}</div>
</section>`;
}
export let titleFlash = null;
export function flashTitle(msg) {
  const base = document.title;
  clearInterval(titleFlash);
  let on = false;
  let n = 0;
  titleFlash = setInterval(() => {
    document.title = (on = !on) ? "🔔 " + msg : base;
    if (++n > 40 || document.hasFocus()) {
      clearInterval(titleFlash);
      document.title = base;
    }
  }, 1e3);
}
export function notify(title, body, type) {
  S.notifs = [{ id: uid(), at: Date.now(), title, body, type, read: false }, ...S.notifs].slice(0, 50);
  Store.write("notifs");
  toast(`${title}: ${body}`);
  browserNotify(title, body);
  updateHeader();
  if (S.popOpen) renderPop();
}
export function loadFired() {
  try {
    return new Set(JSON.parse(localStorage.getItem(LSK + ":fired") || "[]"));
  } catch {
    return /* @__PURE__ */ new Set();
  }
}
export function saveFired(set) {
  const arr = [...set].slice(-300);
  try {
    localStorage.setItem(LSK + ":fired", JSON.stringify(arr));
  } catch {
  }
}
export function checkReminders(showModalFn) {
  if (!S.loaded) return;
  const t = todayY();
  const now = Date.now();
  const fired = loadFired();
  let changed = false;
  // lembrete no início de cada fase dos projetos
  for (const it of S.items.values()) {
    const p = it.project, r = +it.reminder || 0;
    if (!p || !p.remindPhases || !r) continue;
    for (const ph of p.phases || []) {
      if (!ph.start || ph.start < t || ph.start > addY(t, 1)) continue;
      const startTs = parse(ph.start).getTime() + toMin(it.start) * 6e4;
      const fire = startTs - r * 6e4;
      if (now < fire || now > startTs) continue;
      const k = `rem:ph:${it.id}:${ph.id}:${ph.start}`;
      if (fired.has(k)) continue;
      fired.add(k);
      changed = true;
      const body = `Projeto “${it.title}”: começa a fase “${ph.name}” ${ph.start === t ? "hoje" : "amanhã"} (até ${fmtD(ph.end)})`;
      notify("Lembrete de projeto", body, "reminder");
      chime();
      toast(body);
    }
  }
  for (const o of withSubs(expand(t, addY(t, 1)), t, addY(t, 1))) {
    const r = +o.item.reminder || 0;
    if (!r || effStatus(o) !== "planejada") continue;
    if (o.item.project && o.origDate !== o.item.date) continue;
    const startTs = parse(o.date).getTime() + toMin(o.start) * 6e4;
    const fire = startTs - r * 6e4;
    if (now < fire || now > startTs) continue;
    const k = `rem:${o.key}:${o.date}:${o.start}`;
    if (fired.has(k)) continue;
    fired.add(k);
    changed = true;
    const body = `${o.isSub ? `Subtarefa ${o.subNo}/${o.n}: ${o.sub.text} (${o.item.title})` : o.item.title}, ${o.date === t ? "hoje" : "amanhã"} das ${fmtH(o.start)} às ${fmtH(o.end)}`;
    notify("Lembrete", body, "reminder");
    chime();
    try {
      navigator.vibrate && navigator.vibrate([200, 100, 200]);
    } catch {
    }
    flashTitle(body.slice(0, 40));
    if (showModalFn && !$(".overlay.remind")) {
      const w = showModalFn(
        `<div class="m-h"><svg class="i" viewBox="0 0 24 24" style="width:22px;height:22px"><path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0"/></svg><h2>Lembrete</h2></div><div class="m-b"><p style="margin:0;font-size:17px">${esc(
          body
        )}</p></div><div class="m-f"><span class="sp"></span><button class="btn btn-primary" data-close>Ok</button></div>`,
        null,
        { cls: "sm" }
      );
      w.classList.add("remind");
    }
  }
  try {
    for (const x of revQueue(t).today) {
      const st = x.it.study;
      const due = revDue(x.it, x.s0, x.ri);
      const tm = validT(due.start) ? due.start : validT(st.revTime) ? st.revTime : "";
      if (!tm) continue;
      const ts = parse(t).getTime() + toMin(tm) * 6e4;
      if (now < ts || now > ts + 36e5) continue;
      const k = `rev:${x.it.id}:${x.s0}:${x.ri}:${t}`;
      if (fired.has(k)) continue;
      fired.add(k);
      changed = true;
      const tema = x.topic || x.it.title.replace(/^estudo:\s*/i, "");
      const body = `${x.r.label || "Revisão"} de “${tema}” às ${fmtH(tm)}`;
      notify("Hora de revisar", body, "reminder");
      chime();
      if (showModalFn && !$(".overlay.remind")) {
        const w = showModalFn(
          `<div class="m-h">${ic("refresh", 22)}<h2>Hora de revisar</h2></div><div class="m-b"><p>${esc(body)}</p></div><div class="m-f"><span class="sp"></span><button class="btn" data-close>Depois</button><button class="btn btn-primary" data-rv-now>Revisar agora</button></div>`,
          (ww) => ww.addEventListener("click", (e) => {
            if (e.target.closest("[data-rv-now]")) {
              closeModal(ww);
              openRevPanel();
            }
          }),
          { cls: "sm" }
        );
        w.classList.add("remind");
      }
    }
  } catch {
  }
  if (changed) saveFired(fired);
}
export function updateHeader() {
  const tabsEl = $("#tabs");
  const bnavEl = $("#bnav");
  if (!tabsEl || !bnavEl) return;
  const pc = S.loaded ? pendingOccs().length : 0;
  const html = TABS.map(
    ([id, label, icn]) => `<button class="tab" data-tab="${id}" ${S.tab === id ? 'aria-current="page"' : ""}>${ic(icn)}<span>${label}</span>${id === "pendencias" && pc ? `<span class="reddot" title="${pc} ${plural(pc, "pendência", "pendências")}" aria-label="${pc} ${plural(
      pc,
      "pendência",
      "pendências"
    )}"></span>` : ""}</button>`
  ).join("");
  tabsEl.innerHTML = html;
  bnavEl.innerHTML = html;
  const unread = S.notifs.filter((n) => !n.read).length;
  const bc = $("#bellcount");
  if (bc) bc.textContent = unread ? String(unread) : "";
  const utilityCount = $("#utility-count");
  if (utilityCount) utilityCount.textContent = unread ? String(unread) : "";
  renderNotifSubmenu();
}
export function renderNotifSubmenu() {
  const box = $("#notif-sub-list");
  if (!box) return;
  const unreadList = S.notifs.filter((n) => !n.read);
  const pc = pendingOccs();
  const subCount = $("#notif-sub-count");
  if (subCount) {
    const totalPending = unreadList.length + pc.length;
    subCount.textContent = totalPending ? String(totalPending) : "0";
  }
  const readAllBtn = $("#notif-sub-readall");
  if (readAllBtn) {
    readAllBtn.style.display = unreadList.length ? "inline-block" : "none";
  }
  let html = "";
  if (pc.length) {
    html += `<div class="notif-sub-item pend-item" data-tab="pendencias" style="cursor:pointer;background:rgba(236,72,153,0.08);border-left:3px solid #EC4899;padding:9px 12px;margin-bottom:6px;border-radius:6px;transition:background 0.15s;">
    <div style="display:flex;align-items:center;justify-content:space-between;gap:6px">
      <span style="font-weight:700;font-size:12.5px;color:#EC4899">⚠️ ${pc.length} ${plural(pc.length, "pendência para remarcar", "pendências para remarcar")}</span>
      <span style="font-size:11px;font-weight:600;color:#EC4899;text-decoration:underline">Ver</span>
    </div>
    <p style="margin:2px 0 0;font-size:11.5px;color:var(--muted)">Atividades que não foram concluídas e precisam de novo horário.</p>
  </div>`;
  }
  if (unreadList.length) {
    html += unreadList.slice(0, 6).map((n) => {
      const d = new Date(n.at);
      const timeStr = d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
      const dateStr = d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
      return `<div class="notif-sub-item unread" data-notif-id="${n.id}" style="padding:9px 11px;border-bottom:1px solid var(--line);border-radius:6px;margin-bottom:4px;background:rgba(79,70,229,0.06);position:relative;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
          <b style="font-size:12.5px;color:var(--ink);">${esc(n.title)}</b>
          <span class="muted small" style="font-size:10.5px">${dateStr} ${timeStr}</span>
        </div>
        <div style="font-size:12px;color:var(--ink);margin-top:2px;line-height:1.35;opacity:0.9">${esc(n.body)}</div>
      </div>`;
    }).join("");
    if (unreadList.length > 6) {
      html += `<div style="text-align:center;padding:6px;font-size:11.5px;color:var(--muted)">+ ${unreadList.length - 6} outras notificações pendentes</div>`;
    }
  }
  if (!unreadList.length && !pc.length) {
    html = `<div style="text-align:center;padding:24px 12px;color:var(--muted)">
    <svg class="i" viewBox="0 0 24 24" style="width:26px;height:26px;margin:0 auto 6px;opacity:0.4;display:block">
      <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" />
    </svg>
    <p style="margin:0;font-size:12.5px;font-weight:600">Nenhuma notificação pendente</p>
    <p style="margin:2px 0 0;font-size:11.5px">Lembretes e avisos aparecerão aqui.</p>
  </div>`;
  }
  box.innerHTML = html;
}
export function renderBanner() {
  const b = $("#banner");
  if (!b) return;
  let msg = "";
  let warn = false;
  if (S.readOnly) {
    msg = "Você pode ver esta agenda, mas não alterá-la.";
    warn = true;
  } else if (S.loadErr) {
    msg = "Não foi possível carregar seus dados. Recarregue a página para tentar de novo.";
    warn = true;
  }
  b.textContent = msg;
  b.className = "banner" + (msg ? " show" : "") + (warn ? " warn" : "");
}
export let renderQueued = false;
export function scheduleRender() {
  if (S.dragging) {
    S.pendingRender = true;
    return;
  }
  const a = document.activeElement;
  const m = $("#main");
  if (a && m && m.contains(a) && /INPUT|TEXTAREA|SELECT/.test(a.tagName)) {
    S.pendingRender = true;
    updateHeader();
    return;
  }
  if (renderQueued) return;
  renderQueued = true;
  requestAnimationFrame(() => {
    renderQueued = false;
    render();
  });
}
setInterval(() => {
  try {
    if (S.loaded) autoBackupCheck();
  } catch {
  }
}, 36e5);
export function render() {
  REV_PLAN = null;
  VISIT_WK = {};
  try {
    document.documentElement.style.setProperty("--agz", String(+ST().agFont || 1));
  } catch {
  }
  const m = $("#main");
  if (!m) {
    requestAnimationFrame(() => {
      if ($("#main")) render();
    });
    return;
  }
  S.pendingRender = false;
  activityTooltips.forEach((tip) => tip.destroy());
  activityTooltips = [];
  tooltipOccurrences.clear();
  updateHeader();
  renderBanner();
  document.body.classList.toggle("pasting", !!(S.pasteMode && S.clip));
  document.body.classList.toggle("selmode", !!S.selMode);
  document.body.classList.toggle("touch-locked", !!S.touchLocked);
  {
    const ll = document.getElementById("menu-lock-lbl");
    if (ll) ll.textContent = S.touchLocked ? "Desbloquear" : "Bloquear";
    const sh = document.getElementById("menu-lock-shackle");
    if (sh) sh.setAttribute("d", S.touchLocked ? "M8 10.5V7a4 4 0 0 1 8 0v3.5" : "M8 10.5V7a4 4 0 0 1 7.5-2");
    const mb = document.getElementById("menu-lock");
    if (mb) mb.setAttribute("aria-pressed", String(!!S.touchLocked));
    const rvl = document.getElementById("menu-revvis-lbl");
    if (rvl) rvl.textContent = ST().showRevs !== false ? "Ocultar revisões" : "Mostrar revisões";
    const rvn = document.getElementById("menu-rev-n");
    if (rvn) {
      let nn = 0;
      try {
        nn = hasStudies() ? revPendingCount() : 0;
      } catch {
      }
      rvn.hidden = !nn;
      rvn.textContent = nn;
    }
  }
  const sc = m.querySelector(".g-scroll");
  if (sc) S.scroll = sc.scrollTop;
  if (S.view !== S._lastView) {
    S._lastView = S.view;
    S.weekSyncedCursor = null;
  }
  if (sc && sc.classList.contains("cont-x") && S.tab === "agenda" && S.view === "week" && S.weekSyncedCursor && S.weekSyncedCursor === S.cursor) {
    const v = weekVisible(sc);
    if (v.date) S.weekAnchor = { date: v.date, frac: (sc.scrollLeft - v.idx * (S.weekColW || 160)) / (S.weekColW || 160) };
  } else if (S.view === "week") {
    S.weekBase = null;
    S.weekAnchor = null;
  }
  m.innerHTML = S.tab === "agenda" ? agendaHTML() : S.tab === "pendencias" ? pendHTML() : S.tab === "resumo" ? resumoHTML() : S.tab === "metas" ? metasHTML() : S.tab === "datas" ? peopleHTML() : S.tab === "assistente" ? chatHTML() : settingsHTML();
  const sc2 = m.querySelector(".g-scroll");
  if (sc2) sc2.scrollTop = S.scroll ?? defaultGridScroll();
  if (S.tab === "agenda" && S.view === "week") initWeekScroll();
  else S.visStart = null;
  attachActivityTooltips(m);
  if (S.tab === "assistente") renderChat();
  if (S.popOpen) renderPop();
}
export function setTab(t) {
  if (!TABS.some((x) => x[0] === t)) t = "agenda";
  S.tab = t;
  try {
    if (location.hash !== "#" + t) history.replaceState(null, "", "#" + t);
  } catch {
  }
  render();
  const m = $("#main");
  if (m) m.scrollTop = 0;
}
export function agendaHTML() {
  const isCustom = S.view === "custom" && Array.isArray(S.customDays) && S.customDays.length > 0;
  const body = S.view === "month" ? monthHTML() : S.view === "year" ? yearHTML() : S.view === "list" ? listHTML() : S.view === "week" ? gridHTML(weekRangeDays(), true) : gridHTML(
    isCustom ? S.customDays : S.view === "day" ? [S.cursor] : Array.from({ length: 7 }, (_, i) => addY(weekStart(S.cursor), i))
  );
  return `<div class="agenda${S.sideHidden ? " side-hidden" : ""}"><aside class="side">${sideHTML()}</aside><section class="cal">${toolbarHTML()}${welcomeHTML()}${body}</section></div>`;
}
export function defaultGridScroll() {
  // abre mostrando 4h–14h; a partir do meio-dia, abre mostrando a partir das 13h
  const n = new Date();
  return n.getHours() >= 12 ? Math.max(0, (13 - HOUR_START) * PPH - 12) : 0;
}
export const WEEK_SPAN = 10; // semanas carregadas antes e depois; ao chegar perto da ponta, carrega mais
export function weekRangeDays() {
  const base = weekStart(S.weekBase || S.cursor);
  const from = addY(base, -7 * WEEK_SPAN);
  return Array.from({ length: 7 * (2 * WEEK_SPAN + 1) }, (_, i) => addY(from, i));
}
export function weekColW(sc, z = ZOOM) {
  return Math.max(52, Math.floor((sc.clientWidth - 56) / 7 * z));
}
// ---------- Zoom com pinça: juntar os dedos diminui a grade, afastar aumenta ----------
export let pinch = null;
export let pinchTimer = 0;
export function pinchTarget(x, y) {
  if (S.tab !== "agenda" || !["day", "week", "custom"].includes(S.view) || $(".overlay")) return null;
  const sc = $(".g-scroll");
  if (!sc) return null;
  const r = sc.getBoundingClientRect();
  return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom ? sc : null;
}
export function pinchBegin(sc, x, y) {
  const inner = sc.querySelector(".g-inner");
  if (!inner) return;
  const r = sc.getBoundingClientRect();
  const top = sc.querySelector(".g-top");
  const px = x - r.left;
  const py = y - r.top;
  pinch = {
    sc,
    inner,
    z0: ZOOM,
    z: ZOOM,
    px,
    py,
    headH: top ? top.offsetHeight : 0,
    sl: sc.scrollLeft,
    st: sc.scrollTop,
    cont: !!sc.querySelector(".g-inner.cont"),
    days: (S._gridDays || []).slice(),
    colw0: weekColW(sc, ZOOM)
  };
  inner.style.transformOrigin = `${sc.scrollLeft + px}px ${sc.scrollTop + py}px`;
  inner.style.willChange = "transform";
}
export function pinchUpdate(z) {
  if (!pinch) return;
  z = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, z));
  pinch.z = z;
  const ky = Math.round(PPH0 * z) / Math.round(PPH0 * pinch.z0);
  const kx = pinch.cont ? weekColW(pinch.sc, z) / weekColW(pinch.sc, pinch.z0) : 1;
  pinch.inner.style.transform = `scale(${kx}, ${ky})`;
}
export function pinchEnd() {
  const p = pinch;
  pinch = null;
  clearTimeout(pinchTimer);
  if (!p) return;
  p.inner.style.transform = "";
  p.inner.style.willChange = "";
  if (Math.abs(p.z - p.z0) < 0.01) return;
  const oldPPH = PPH;
  const oldColw = p.cont ? weekColW(p.sc, p.z0) : 1;
  setZoom(p.z);
  try {
    localStorage.setItem("agenda-grade-zoom", String(ZOOM));
  } catch {
  }
  render();
  const sc = $(".g-scroll");
  if (!sc) return;
  const ky = PPH / oldPPH;
  const bodyY = p.st + p.py - p.headH;
  sc.scrollTop = Math.max(0, bodyY * ky + p.headH - p.py);
  if (p.cont) {
    // mantém sob os dedos o mesmo dia que estava lá antes do zoom
    const colX = Math.max(0, p.sl + p.px - 56);
    const di = Math.floor(colX / p.colw0);
    const frac = colX / p.colw0 - di;
    const ni = (S._gridDays || []).indexOf(p.days[di]);
    const colw = S.weekColW || oldColw;
    if (ni >= 0) sc.scrollLeft = Math.max(0, (ni + frac) * colw + 56 - p.px);
  }
  toast(`Grade em ${Math.round(ZOOM * 100)}%`);
}
export function weekVisible(sc) {
  const days = S._gridDays || [];
  const colw = S.weekColW || 160;
  const idx = Math.max(0, Math.min(days.length - 7, Math.round(sc.scrollLeft / colw)));
  return { idx, date: days[idx] };
}
export function syncWeekLabel(date) {
  const scv = $(".g-scroll.cont-x");
  const n = scv ? Math.max(1, Math.round((scv.clientWidth - 56) / (S.weekColW || 160))) : 7;
  if (!date || date === S.visStart && n === S.visCount) return;
  S.visStart = date;
  S.visCount = n;
  S.cursor = addY(date, Math.floor(n / 2));
  S.weekSyncedCursor = S.cursor;
  const h2 = $(".toolbar h2");
  if (h2) h2.innerHTML = rangeLabel();
  const side = $(".side");
  if (side && !S.sideHidden) side.innerHTML = sideHTML();
}
export function initWeekScroll() {
  const sc = $(".g-scroll.cont-x");
  const inner = sc && sc.querySelector(".g-inner.cont");
  if (!sc || !inner) return;
  const colw = weekColW(sc);
  S.weekColW = colw;
  inner.style.setProperty("--colw", colw + "px");
  $$(".g-day[data-goto] .g-dl", inner).forEach((el) => {
    const d = el.parentElement.dataset.goto;
    el.textContent = `${colw < 120 ? WD_EN[dow(d)].slice(0, 3) : WD_EN[dow(d)]} - ${fmtD(d)}`;
  });
  const days = S._gridDays || [];
  let left = null;
  const a = S.weekAnchor;
  S.weekAnchor = null;
  if (a) {
    const i = days.indexOf(a.date);
    if (i >= 0) left = (i + (a.frac || 0)) * colw;
  }
  if (left === null) {
    const i = days.indexOf(weekStart(S.cursor));
    left = Math.max(0, i) * colw;
    S.visStart = null;
  }
  sc.scrollLeft = left;
  syncWeekLabel(weekVisible(sc).date);
  let raf = 0;
  sc.addEventListener("scroll", () => {
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      if (!sc.isConnected) return;
      const v = weekVisible(sc);
      syncWeekLabel(v.date);
      if (S.weekNavTo) {
        if (Math.abs(sc.scrollLeft - S.weekNavTo.left) > 2) return;
        S.weekNavTo = null;
      }
      // perto das pontas: carrega mais semanas sem tirar você do lugar (sem travar a rolagem)
      const recenter = () => {
        if (!sc.isConnected || S.tab !== "agenda" || S.view !== "week" || S.dragging || $(".quick") || $(".overlay")) return;
        const cw = S.weekColW || colw;
        const pos = sc.scrollLeft / cw;
        const i0 = Math.max(0, Math.min(days.length - 1, Math.floor(pos)));
        S.weekAnchor = { date: days[i0], frac: pos - i0 };
        S.weekBase = days[i0];
        render();
      };
      clearTimeout(S.weekRecenterT);
      const hard = v.idx < 3 || v.idx > days.length - 10;
      const near = v.idx < 21 || v.idx > days.length - 28;
      if (hard && !S.weekRecentering) {
        S.weekRecentering = true;
        requestAnimationFrame(() => {
          S.weekRecentering = false;
          recenter();
        });
      } else if (near) {
        S.weekRecenterT = setTimeout(recenter, 140);
      }
    });
  }, { passive: true });
}
export let weekResizeT = 0;
window.addEventListener("resize", () => {
  clearTimeout(weekResizeT);
  weekResizeT = setTimeout(() => {
    if (S.tab === "agenda" && S.view === "week" && $(".g-scroll.cont-x") && !S.dragging && !$(".quick")) render();
  }, 200);
});
export function resetZoom() {
  if (ZOOM === 1) return false;
  setZoom(1);
  try {
    localStorage.setItem("agenda-grade-zoom", "1");
  } catch {
  }
  return true;
}
export function weekNav(k, fromArrow) {
  // setas: sempre pula para um bloco de semana inteiro, começando no domingo
  const sc = $(".g-scroll.cont-x");
  if (!sc) return false;
  const days = S._gridDays || [];
  const colw = S.weekColW || 160;
  const pend = S.weekNavTo && S.weekNavTo.date;
  const left = pend || S.visStart || weekVisible(sc).date;
  if (!left) return false;
  const sun = weekStart(left);
  const target = k > 0 ? addY(sun, 7) : left === sun ? addY(sun, -7) : sun;
  if (fromArrow && resetZoom()) {
    // grade volta a 100% e mostra a semana inteira, começando no domingo
    S.weekNavTo = null;
    S.cursor = target;
    S.weekSyncedCursor = null;
    render();
    return true;
  }
  const idx = days.indexOf(target);
  if (idx < 0 || idx > days.length - 7) {
    S.weekNavTo = null;
    S.cursor = target;
    S.weekSyncedCursor = null;
    render();
    return true;
  }
  let reduce = false;
  try {
    reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
  }
  S.weekNavTo = { date: target, left: idx * colw };
  clearTimeout(S.weekNavTimer);
  S.weekNavTimer = setTimeout(() => {
    S.weekNavTo = null;
  }, 1500);
  sc.scrollTo({ left: idx * colw, behavior: reduce ? "auto" : "smooth" });
  return true;
}
export function rangeLabel() {
  if (S.view === "custom" && Array.isArray(S.customDays) && S.customDays.length > 0) {
    const sorted = [...S.customDays].sort();
    const first = sorted[0];
    const last = sorted[sorted.length - 1];
    return `PLANNER - ${sorted.length} DIAS SELECIONADOS - ${fmtD(first)} A ${fmtD(last)}`;
  }
  const c = parse(S.cursor);
  const Y = c.getFullYear();
  if (S.view === "day")
    return `PLANNER - WEEK ${weekNo(S.cursor)} - ${WD_EN[c.getDay()]} - ${fmtFull(S.cursor)} - ${MONTHS_EN[c.getMonth()]}`;
  if (S.view === "month") {
    const a2 = ymd(new Date(Y, c.getMonth(), 1));
    const b2 = ymd(new Date(Y, c.getMonth() + 1, 0));
    return `PLANNER - WEEKS ${weekNo(a2)}–${weekNo(b2)} - ${fmtFull(a2)} – ${fmtFull(b2)} – ${MONTHS_EN[c.getMonth()]}`;
  }
  if (S.view === "year") {
    const last = `${Y}-12-31`;
    const wl = weekNo(last) === 1 ? weekNo(addY(last, -7)) + 1 : weekNo(last);
    return `PLANNER - ${Y} - ${fmtFull(`${Y}-01-01`)} – ${fmtFull(last)} - WEEKS 1–${wl}`;
  }
  if (S.view === "list") return S.q ? `PLANNER - SEARCH: “${esc(S.q)}”` : S.listRange === "cursor" ? `PLANNER - LIST · ${fmtD(S.cursor)} a ${fmtD(addY(S.cursor, 6))}` : "PLANNER - LIST";
  if (S.view === "week" && S.visStart) {
    const va = S.visStart;
    const vb = addY(va, Math.max(1, S.visCount || 7) - 1);
    const wa = weekNo(va);
    const wb = weekNo(vb);
    const m1 = parse(va).getMonth();
    const m2 = parse(vb).getMonth();
    return `PLANNER - ${wa === wb ? "WEEK " + wa : "WEEKS " + wa + "–" + wb} - ${fmtFull(va)} – ${fmtFull(vb)} – ${m1 === m2 ? MONTHS_EN[m1] : MONTHS_EN[m1] + " / " + MONTHS_EN[m2]}${curWkTag(va, vb)}`;
  }
  const a = weekStart(S.cursor);
  const b = addY(a, 6);
  const ma = parse(a).getMonth();
  const mb = parse(b).getMonth();
  return `PLANNER - WEEK ${weekNo(a)} - ${fmtFull(a)} – ${fmtFull(b)} – ${ma === mb ? MONTHS_EN[ma] : MONTHS_EN[ma] + " / " + MONTHS_EN[mb]}${S.view === "week" || S.view === "custom" ? curWkTag(a, b) : ""}`;
}
export function curWkTag(a, b) {
  const t = todayY();
  const ws = weekStart(t), we = addY(ws, 6);
  // só na semana vigente (domingo a sábado de hoje)
  return a <= t && t <= b && a >= addY(ws, -3) && b <= addY(we, 3) ? ' <span class="cur-wk">SEMANA CORRENTE</span>' : "";
}
export function toolbarHTML() {
  const v = (id, l) => `<button data-view="${id}" aria-pressed="${S.view === id}">${l}</button>`;
  const nav = S.view === "list" && S.q ? "" : `<button class="btn btn-sm" data-act="today">Hoje</button><button class="iconbtn" data-act="prev" aria-label="Anterior">${ic(
    "left"
  )}</button><button class="iconbtn" data-act="next" aria-label="Próximo">${ic("right")}</button>`;
  const grid = S.view === "day" || S.view === "week" || S.view === "custom" || S.view === "month";
  const hint = S.clip && grid ? `<span class="clipchip" role="status">Copiado: <b>${esc(S.clip.title)}</b><span class="muted num">${S.clip.days > 1 ? S.clip.days + " dias · " : ""}${fmtDur(S.clip.dur)}</span><button class="btn btn-sm ${S.pasteMode ? "btn-primary" : ""}" data-act="pastemode">${S.pasteMode ? "Cancelar colar" : "Colar de novo"}</button><button class="x" data-act="clipclear" aria-label="Esquecer a cópia">✕</button></span>` : "";
  const selchip = grid && (S.msel.size || S.selMode) ? `<span class="selchip" role="status"><span class="num">${S.msel.size}</span> ${S.msel.size === 1 ? "selecionada" : "selecionadas"}${S.msel.size ? `<button class="btn btn-sm btn-danger" data-act="msel-del">${ic("trash", 14)} Apagar</button>` : `<span class="muted small">clique nas atividades ou arraste uma área</span>`}<button class="x" data-act="msel-clear" aria-label="Terminar seleção">✕</button></span>` : "";
  const lockBtn = `<button type="button" class="btn btn-sm touch-lock-btn ${S.touchLocked ? "is-locked" : "is-unlocked"}" data-act="toggle-touch-lock" aria-pressed="${!!S.touchLocked}" title="${S.touchLocked ? "Tela bloqueada para rolar com os dedos sem mover ou editar atividades. Toque para desbloquear e digitar/editar." : "Tela desbloqueada para digitar, mover e editar atividades. Toque para bloquear a rolagem."}">${ic(S.touchLocked ? "lock" : "unlock", 15)}<span class="lock-lbl">${S.touchLocked ? "Tela bloqueada" : "Desbloqueada"}</span></button>`;
  return `<div class="toolbar"><button class="side-tg" data-act="side" aria-pressed="${!S.sideHidden}" aria-label="${S.sideHidden ? "Mostrar calendário" : "Ocultar calendário"}" title="${S.sideHidden ? "Mostrar calendário" : "Ocultar calendário"}"><svg class="i" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="1"/><path d="M9 4v16"/></svg></button>${nav}<h2>${rangeLabel()}</h2><div class="tb-r">${hint}${selchip}<div class="seg" role="group" aria-label="Visualização">${S.view === "custom" ? `<button class="active" data-view="week" title="Voltar para a semana">${S.customDays?.length || 0} dias ✕</button>` : ""}${v(
    "day",
    "Dia"
  )}${v("week", "Semana")}${v("month", "Mês")}${v("year", "Ano")}${v("list", "Lista")}</div></div></div>`;
}
export function welcomeHTML() {
  if (!S.loaded || S.items.size) return "";
  return `<div class="welcome"><p><b>Sua agenda está vazia.</b> Dê dois cliques em qualquer linha do horário e escreva para criar uma atividade, ou carregue a semana de exemplo do plano para ver tudo funcionando.</p><button class="btn btn-primary btn-sm" data-act="seed" ${S.readOnly ? "disabled" : ""}>Carregar semana de exemplo</button></div>`;
}
export function sideHTML() {
  const c = parse(S.cursor);
  const first = ymd(new Date(c.getFullYear(), c.getMonth(), 1));
  const start = weekStart(first);
  const days = Array.from({ length: 42 }, (_, i) => addY(start, i));
  const t = todayY();
  const has = new Set(
    visible(expand(days[0], days[41])).filter((o) => o.status !== "reagendada").map((o) => o.date)
  );
  const customSet = new Set(S.view === "custom" && Array.isArray(S.customDays) ? S.customDays : []);
  const mini = days.map(
    (d) => `<button data-goto="${d}" class="${parse(d).getMonth() !== c.getMonth() ? "out " : ""}${d === t ? "today " : ""}${(customSet.size > 0 ? customSet.has(d) : d === S.cursor) ? "sel " : ""}${has.has(d) ? "has" : ""}" aria-label="${fmtDL(d)}">${parse(d).getDate()}</button>`
  ).join("");
  const cats = ST().categories.map(
    (k) => `<label><input type="checkbox" data-cat="${esc(k.id)}" ${S.hidden.has(k.id) ? "" : "checked"}><span class="dot" style="--c:${safeColor(k.color)}"></span>${esc(k.name)}</label>`
  ).join("");
  const today = withSubs(expand(t, t), t, t).filter((o) => o.status !== "reagendada");
  const tl = today.length ? today.slice(0, 6).map(
    (o) => `<button class="trow" data-open="${esc(o.key)}" ${tooltipAttr(o)}><span class="dot" style="--c:${safeColor(
      colorOf(o.item)
    )}"></span><span><b>${esc(occTitle(o))}</b></span></button>`
  ).join("") : '<p class="muted small" style="margin:0">Nada marcado para hoje.</p>';
  const pc = S.loaded ? pendingOccs().length : 0;
  const store = S.storage === "postgresql" ? "Salvo no banco de dados" : S.storage === "cloud" ? "Sincronizado na sua conta" : S.storage === "local" ? "Salvo neste dispositivo (PWA)" : "Carregando…";
  return `<div><div class="mini-h"><button data-act="mprev" aria-label="Mês anterior">${ic("left", 16)}</button><span>${MONTHS[c.getMonth()]} ${c.getFullYear()}</span><button class="mini-multi-btn ${S.multiSelectMode ? "active" : ""}" data-act="toggle-multi" title="Multiseleção de dias (ou segure Ctrl/Cmd ao clicar)">${S.multiSelectMode ? "✓ Multi" : "Multi"}</button><button data-act="mnext" aria-label="Próximo mês">${ic("right", 16)}</button></div>
  <div class="mini">${WD.map((w) => `<span>${w[0]}</span>`).join("")}${mini}</div></div>
  <div><h3>Hoje</h3><div class="todaylist">${lateRevsHTML(t)}${peopleChips(t, "ad-chip")}${tl}</div></div>
  <div class="pendcard"><b class="num">${pc}</b> <span class="muted">${plural(
    pc,
    "pendência",
    "pendências"
  )} para remarcar</span><div style="margin-top:8px"><button class="btn btn-sm" data-tab="pendencias">Revisar pendências</button></div></div>
  <div><h3>Categorias</h3><div class="cats">${cats}</div><button class="btn btn-sm" data-tab="ajustes" style="margin-top:8px">Adicionar categoria</button></div>
  <div class="store-chip">${ic("agenda", 14)} ${store}</div>`;
}
export function layoutDay(list) {
  const res = [];
  let cluster = [];
  let end = -1;
  const flush = () => {
    const lanes = [];
    for (const o of cluster) {
      let i = lanes.findIndex((e) => e <= toMin(o.start));
      if (i < 0) {
        i = lanes.length;
        lanes.push(0);
      }
      lanes[i] = toMin(o.end);
      o._lane = i;
    }
    cluster.forEach((o) => o._lanes = lanes.length);
    res.push(...cluster);
    cluster = [];
  };
  for (const o of list) {
    if (cluster.length && toMin(o.start) >= end) {
      flush();
      end = -1;
    }
    cluster.push(o);
    end = Math.max(end, toMin(o.end));
  }
  flush();
  return res;
}
export function mediaBadgesHTML(key, it, compact = false) {
  const files = it.files || [];
  const links = it.links || [];
  if (!files.length && !links.length) return "";
  const pdfs = files.filter((f) => classifyFile(f).category === "pdf");
  const audios = files.filter((f) => classifyFile(f).category === "audio");
  const videos = files.filter((f) => classifyFile(f).category === "video");
  const images = files.filter((f) => classifyFile(f).category === "image");
  const docs = files.filter((f) => {
    const c = classifyFile(f).category;
    return c === "word" || c === "excel" || c === "ppt" || c === "text" || c === "file";
  });
  const yts = links.filter((l) => isYouTubeUrl(l.url));
  const webLinks = links.filter((l) => !isYouTubeUrl(l.url));
  const badges = [];
  const mk = (kind, iconName, label, count, title, color) => {
    const cnt = count > 1 ? ` ${count}` : "";
    return `<button type="button" class="ev-att-badge${compact ? " is-compact" : ""}" data-open-att="${esc(
      key
    )}" data-att-kind="${kind}" title="${esc(title)}" aria-label="${esc(
      title
    )}" style="--att-c:${color}">${ic(iconName, 11)}${compact ? count > 1 ? `<span>${count}</span>` : "" : `<span>${esc(label)}${cnt}</span>`}</button>`;
  };
  if (audios.length) {
    badges.push(mk("audio", "audio", "Áudio", audios.length, "Clique para dar play e ouvir o áudio", "#8B5CF6"));
  }
  if (videos.length) {
    badges.push(mk("video", "video", "Vídeo", videos.length, "Clique para dar play e assistir o vídeo", "#2563EB"));
  }
  if (yts.length) {
    badges.push(mk("yt", "yt", "YouTube", yts.length, "Clique para assistir o vídeo do YouTube dentro do sistema", "#E11D48"));
  }
  if (pdfs.length) {
    badges.push(mk("pdf", "pdf", "PDF", pdfs.length, "Clique para abrir o PDF", "#E11D48"));
  }
  if (images.length) {
    badges.push(mk("image", "img", "Foto", images.length, "Clique para abrir a foto", "#059669"));
  }
  if (docs.length) {
    const firstDoc = classifyFile(docs[0]);
    badges.push(
      mk("doc", firstDoc.icon, firstDoc.badge, docs.length, `Clique para abrir ${firstDoc.label} (${docs[0].name})`, firstDoc.color)
    );
  }
  if (webLinks.length) {
    badges.push(mk("link", "clip", "Link", webLinks.length, "Clique para abrir o link", "#6366F1"));
  }
  return badges.join("");
}
export function markIcons(it, key) {
  const subs = it.subtasks || [];
  const done = subs.filter((x) => x.done).length;
  const k = key || it.id || "";
  const attBadges = mediaBadgesHTML(k, it, true);
  const gs0 = goalStats(it);
  const hasGoal = !!gs0;
  const gt = hasGoal ? gs0.target : 0;
  const gd = hasGoal ? gs0.done : 0;
  const gr = hasGoal ? Math.max(0, gt - gd) : 0;
  return attBadges + (hasGoal ? `<span class="ev-ic ev-goal-ic${gd >= gt ? " is-done" : ""}" title="Meta: ${gd} de ${gt} concluídas (faltam ${gr})" aria-label="Meta: ${gd} de ${gt} concluídas">${ic("target")}${gd}/${gt}</span>` : "") + (subs.length ? `<span class="ev-ic" title="Subtarefas: ${done} de ${subs.length} feitas" aria-label="Subtarefas: ${done} de ${subs.length} feitas">${ic("check")}${done}/${subs.length}</span>` : "");
}
export let VISIT_WK = {};
export function isVisit(it) {
  return !!it && /visita pastoral/.test(normTxt(it.title));
}
export function weekStartY(d) {
  return addY(d, -dow(d));
}
export function visitNum(o) {
  if (!o || o.isSub || !isVisit(o.item) || o.status === "cancelada" || o.status === "reagendada") return 0;
  const ws = weekStartY(o.date);
  let m = VISIT_WK[ws];
  if (!m) {
    m = VISIT_WK[ws] = /* @__PURE__ */ new Map();
    expand(ws, addY(ws, 6)).filter((x) => !x.isSub && isVisit(x.item) && x.status !== "cancelada" && x.status !== "reagendada").sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start) || a.key.localeCompare(b.key)).forEach((x, i) => m.set(x.key, i + 1));
  }
  return m.get(o.key) || 0;
}
export function serieNum(o) {
  const it = o && !o.isSub && o.item;
  if (!it || !it.serie || !isRec(it)) return 0;
  let k = 0;
  for (let d = it.date, n = 0; d <= o.origDate && n < 1500; d = addY(d, 1), n++) {
    if (!matches(it, d)) continue;
    const ov = it.overrides && it.overrides[d];
    if (ov && (ov.deleted || ov.status === "cancelada")) continue;
    k++;
  }
  return k;
}
export function vnumHTML(o) {
  const sn = serieNum(o);
  if (sn) return `<span class="vnum snum num" title="Série: ${sn}º de ${o.item.serie.n || "?"}">${sn}</span>`;
  const n = visitNum(o);
  return n ? `<span class="vnum num" title="${n}ª visita pastoral da semana (domingo a sábado)">${n}</span>` : "";
}
export function evHTML(o, conflict, run) {
  if (o.isSub) {
    const s0 = Math.max(toMin(o.start), HOUR_START * 60);
    const top2 = (s0 - HOUR_START * 60) / 60 * PPH;
    const h2 = Math.max(QH - 2, (toMin(o.end) - s0) / 60 * PPH - 2);
    const w2 = 100 / o._lanes;
    const left2 = o._lane * w2;
    const es2 = effStatus(o);
    const c2 = safeColor(colorOf(o.item));
    const short2 = toMin(o.end) - toMin(o.start) <= 30;
    return `<div class="ev subev st-${es2}${short2 ? " short" : ""}" ${tooltipAttr(o)} data-key="${esc(
      o.key
    )}" tabindex="0" role="button" aria-label="Subtarefa ${o.subNo} de ${o.n}: ${esc(o.sub.text)}, de ${esc(
      o.item.title
    )}, ${fmtH(o.start)} a ${fmtH(o.end)}" style="--c:${c2};top:${top2}px;height:${h2}px;left:calc(${left2}% + 2px);width:calc(${w2}% - 4px)">
    <div class="ev-top"><div class="ev-t">${conflict ? '<span class="warnmark" title="Conflito de horário">!</span>' : ""}<span class="subn">${o.subNo}/${o.n}</span>${esc(o.sub.text)}</div></div>
    <div class="ev-m">${esc(o.item.title)}</div><span class="rz" aria-hidden="true"></span></div>`;
  }
  const s = Math.max(toMin(o.start), HOUR_START * 60);
  const top = (s - HOUR_START * 60) / 60 * PPH;
  let h = Math.max(QH - 2, (toMin(o.end) - s) / 60 * PPH - 2);
  if (o.item.project) h = Math.max(h, PPH / 2 * (1 + Math.max(1, projLayout(o, run).rows)) - 2);
  const short = toMin(o.end) - toMin(o.start) <= 30 && !o.item.project;
  let w = run ? run.k / run.n * 100 : 100 / o._lanes;
  let left = run ? run.i / run.n * 100 : o._lane * w;
  if (!run && o._ovSpan) {
    w = w / 2;
    left = 50 + left / 2;
  }
  const es = run ? run.es : effStatus(o);
  const c = safeColor(colorOf(o.item));
  const lumC = hexLum(c);
  const glPlanned = !o.isSub && !run && o.item.goal && o.item.goal.enabled && Array.isArray(o.item.goal.dates) && o.item.goal.dates.includes(o.origDate);
  const glDone = glPlanned && o.status === "concluida";
  const doneStamp = !glPlanned && !o.isSub && o.status === "concluida" && !o.item.project ? '<span class="ev-dstamp" aria-hidden="true">FEITO</span>' : "";
  const stdy = !o.isSub && o.item.study && Array.isArray(o.item.study.revs) && o.item.study.revs.length ? o.item.study : null;
  const revTg = stdy ? `<span class="ev-revtg${revVisible(o.id) ? " is-on" : ""}" data-revtg="${esc(o.id)}" title="${revVisible(o.id) ? "Esconder" : "Mostrar"} as revisões deste estudo" aria-label="Revisões">${ic("refresh", 10)}</span>` : "";
  const revSq = stdy && !run ? (() => {
    const tt = todayY();
    return `<span class="rev-sq" title="${esc("Revisões: " + revSummaryTxt(o.item, o.origDate) + " · verde = feita, azul = hoje, vermelho = atrasada, cinza = futura")}">${stdy.revs.map((r, ri) => {
      const stt = revState(o.item, o.origDate, ri, tt);
      return `<i class="${stt}" title="${esc(r.label)}: ${fmtDW(revDue(o.item, o.origDate, ri).date)} · ${stt === "on" ? "feita" : stt === "late" ? "atrasada" : stt === "today" ? "hoje" : "a fazer"}"></i>`;
    }).join("")}</span>`;
  })() : "";
  const glBits = revSq + doneStamp + (glPlanned ? `${glDone ? '<span class="ev-stamp" aria-hidden="true">PAGO</span>' : ""}<button type="button" class="ev-done-btn${glDone ? " is-on" : ""}" data-gl-cell="${esc(o.id)}" data-gl-date="${o.origDate}" data-gl-i="0" aria-pressed="${glDone}" title="${glDone ? "Desmarcar" : "Marcar como feita"}" aria-label="${glDone ? "Desmarcar" : "Marcar como feita"}"></button>` : "");
  const tone = lumC < 0.2 ? " ev-dk" : lumC > 0.5 ? " ev-lt" : "";
  const days = run ? `${fmtDW(run.first)} a ${fmtDW(run.last)} · ` : "";
  const plainNote = noteToPlain(o.isSub ? "" : occNotes(o.item, o.origDate, o.rec));
  const hasNotes = !!plainNote;
  const noteSnippet = hasNotes ? plainNote.split(/\r?\n/)[0].slice(0, 60) : "";
  const hasAtts = (o.item.files && o.item.files.length || o.item.links && o.item.links.length) > 0;
  const gs1 = goalStats(o.item);
  const hasGoal = !!gs1;
  const gt = hasGoal ? gs1.target : 0;
  const gd = hasGoal ? gs1.done : 0;
  const gr = hasGoal ? Math.max(0, gt - gd) : 0;
  const goalBadgeCompact = hasGoal ? `<span class="ev-goal-badge is-compact${gd >= gt ? " is-done" : ""}" title="Meta: ${gd}/${gt} feitas · faltam ${gr}">${ic("target", 11)}<span>${gd}/${gt}</span></span>` : "";
  const goalBadgeFull = hasGoal ? `<span class="ev-goal-badge${gd >= gt ? " is-done" : ""}" title="Meta: ${gd} de ${gt} feitas · faltam ${gr}">${ic("target", 11)}<span>Meta ${gd}/${gt}</span></span>` : "";
  const projEv = !!o.item.project && !o.isSub;
  const topCompactBadges = (hasAtts || hasGoal) && (short || h < 42 || projEv) ? `${hasAtts ? mediaBadgesHTML(o.key, o.item, !projEv) : ""}${goalBadgeCompact}` : "";
  const bodyFullBadges = (hasAtts || hasGoal) && !short && h >= 42 && !projEv ? `<div class="ev-att-row">${hasAtts ? mediaBadgesHTML(o.key, o.item, false) : ""}${goalBadgeFull}</div>` : "";
  const notePreviewHtml = "";
  const copyIc = !o.isSub && !S.readOnly ? `<span class="ev-copy" data-copy="${esc(o.key)}" title="Copiar" aria-label="Copiar">${ic("copy", 11)}</span>` : "";
  const noteIc = hasNotes ? `<span class="ev-note-ic" data-qnote="${esc(o.key)}" title="Anotações: ${esc(noteSnippet)}" aria-label="Tem anotações">${ic("note", 10)}</span>` : "";
  return `<div${o.item.tstyle && o.item.tstyle.align ? ` data-al="${o.item.tstyle.align}"` : ""} class="ev${tone}${glDone ? " ev-paid" : ""}${S.msel.has(o.key) ? " is-msel" : ""} st-${es}${short ? " short" : ""}${!run && o._ovSpan ? " ov-span" : ""}" ${tooltipAttr(run ? { ...o, displayRange: [run.first, run.last] } : o)} data-key="${esc(o.key)}"${run ? ` data-span="1" data-first="${run.first}" data-last="${run.last}"` : ""} tabindex="0" role="button" aria-label="${esc(o.item.title)}, ${days}${fmtH(o.start)} a ${fmtH(o.end)}, ${STATUS[es]}" style="--c:${c};top:${top}px;height:${h}px;left:calc(${left}% + 2px);width:calc(${w}% - 4px)">
  <div class="ev-top"><div class="ev-t${o.item.project ? " pj-title" : ""}"${tStyleAttr(o.item.tstyle)}>${conflict ? '<span class="warnmark" title="Conflito de horário">!</span>' : ""}${o.item.project ? `<span class="pj-tag">PROJETO</span>` : ""}${vnumHTML(o)}${esc(o.item.title)}${o.item.prayer ? "" : o.item.rotina ? (() => {
    const rr = (ST().rotina || {})[(o.origDate || o.date).slice(0, 7)];
    return rr && !rr.skip ? ' <span class="pr-cnt" title="Dados deste mês já anotados">✓</span>' : "";
  })() : ""}</div>${projEv && (topCompactBadges || o.status === "concluida") ? `<div class="pj-lb">${topCompactBadges}${o.status === "concluida" ? '<span class="ev-dstamp pj-st" aria-hidden="true">FEITO</span>' : ""}</div>` : ""}<div class="ev-top-actions">${projEv ? "" : topCompactBadges}${noteIc}${revTg}${projEv ? `${S.readOnly ? "" : `<button type="button" class="pj-cb pj-cbi" data-pjcolor="${esc(o.item.id)}|" title="Mudar a cor da faixa do projeto"></button>`}` : ""}${copyIc}</div></div>${bodyFullBadges}${notePreviewHtml}
  ${glBits}${o.item.project ? projPhaseLines(o, run) + projWeekTags(o, run) : ""}<span class="rz" aria-hidden="true"></span><span class="rzx" aria-hidden="true" title="Arraste para os lados para ocupar outros dias"></span></div>`;
}
// ===== Projetos: faixa de 1 hora da data inicial à final, com fases (traços dentro da faixa) =====
export let PH_COLORS = ["#F59E0B", "#10B981", "#EF4444", "#8B5CF6", "#06B6D4", "#EC4899", "#84CC16", "#F97316"];
document.addEventListener("click", (e) => {
  const b = e.target.closest && e.target.closest('.kind-seg [data-act="to-projeto"]');
  if (!b) return;
  const w = b.closest(".overlay");
  e.preventDefault();
  e.stopImmediatePropagation();
  const dEl = w && w.querySelector("#ed-date, #st-date, #tr-d1, #hol-day, #hol-date, #escf-date");
  const tEl = w && w.querySelector("#ed-title, #st-title, #tr-title, #hol-title");
  const date = dEl && validY(dEl.value) || todayY();
  if (w) closeModal(w);
  openProjectForm({ date, title: tEl && tEl.value || "" });
}, true);
export function projLayout(o, run) {
  const p = o.item.project;
  const a = run ? run.first : o.date, b = run ? run.last : o.date;
  const k = diffDaysY(a, b) + 1;
  const rows = [], out = [];
  (p && p.phases || []).map((ph, i) => ({ ph, i })).sort((x, y) => x.ph.start.localeCompare(y.ph.start)).forEach(({ ph, i }) => {
    if (!ph.start || !ph.end || ph.end < a || ph.start > b) return;
    const s0 = ph.start < a ? a : ph.start, e0 = ph.end > b ? b : ph.end;
    let r = 0;
    while (rows[r] && rows[r] >= s0) r++;
    rows[r] = e0;
    out.push({ ph, i, r, left: diffDaysY(a, s0) / k * 100, width: (diffDaysY(s0, e0) + 1) / k * 100, cutL: ph.start < a, cutR: ph.end > b });
  });
  return { rows: rows.length, out };
}
export function projPhaseLines(o, run) {
  const L = projLayout(o, run);
  if (!L.out.length) return "";
  const rh = PPH / 2;
  const order = (o.item.project.phases || []).slice().sort((x, y) => String(x.start).localeCompare(String(y.start))).map((x) => x.id);
  return L.out.map(({ ph, i, r, left, width, cutL, cutR }) => {
    const num = order.indexOf(ph.id) + 1;
    const c = safeColor(ph.color || PH_COLORS[i % PH_COLORS.length]);
    const bh = Math.max(14, Math.round(rh - 11)), tk = Math.min(16, bh - 6), m = (bh - tk) / 2;
    const g = Math.max(3, rh - bh), lp = left < 0.01 ? g : 3, rp = left + width > 99.99 ? g : 3;
    return `<div class="pj-ph${ph.done ? " done" : ""}" style="--pc:${c};--tk:${tk}px;padding-left:${m}px;padding-right:${m}px;gap:${m}px;left:calc(${left}% + ${lp}px);width:calc(${width}% - ${lp + rp}px);top:${rh * (1 + r) - 2}px;height:${bh}px" title="${esc(ph.name || "Fase")}: ${fmtD(ph.start)} a ${fmtD(ph.end)}${ph.done ? " · concluída" : ""}"><button type="button" class="pj-tk" data-pjtick="${esc(o.item.id)}|${esc(ph.id)}" title="${ph.done ? "Desmarcar fase" : "Marcar fase como concluída"}" aria-pressed="${!!ph.done}">${ph.done ? "✓" : ""}</button><span>${cutL ? "← " : ""}<b class="pj-fn">FASE ${num}</b>${ph.name ? " - " + esc(ph.name) : ""} <small>${fmtD(ph.start)}–${fmtD(ph.end)}</small>${cutR ? " →" : ""}</span>${S.readOnly ? "" : `<button type="button" class="pj-cb" data-pjcolor="${esc(o.item.id)}|${esc(ph.id)}" title="Mudar a cor desta fase" style="--tk:${tk}px"></button>`}</div>`;
  }).join("");
}
export function projWeekTags(o, run) {
  if (!run) return "";
  const k = diffDaysY(run.first, run.last) + 1;
  let h = "";
  for (let i = 1; i < k; i++) {
    const d = addY(run.first, i);
    if (weekStart(d) !== d) continue;
    h += `<span class="pj-wk" style="left:calc(${i / k * 100}% + 4px)"><span class="pj-tag">PROJETO</span>${esc(o.item.title)}</span>`;
  }
  return h;
}
export function colorPop(anchor, cur, title, cb) {
  document.querySelectorAll(".cpop").forEach((x) => x.remove());
  const pop = document.createElement("div");
  pop.className = "cpop";
  pop.innerHTML = `<div class="cpop-h">${esc(title)}</div><div class="cpop-g">${[...ACT_PALETTE, ...PH_COLORS.filter((c) => !ACT_PALETTE.includes(c))].map((c) => `<button type="button" data-cp="${c}" style="--c:${c}" aria-pressed="${String(cur).toLowerCase() === c.toLowerCase()}" aria-label="Cor ${c}"></button>`).join("")}</div><label class="cpop-o">Outra cor <input type="color" value="${safeColor(cur)}"></label>`;
  document.body.appendChild(pop);
  const r = anchor.getBoundingClientRect();
  const pw = pop.offsetWidth, ph0 = pop.offsetHeight;
  pop.style.left = Math.max(8, Math.min(innerWidth - pw - 8, r.right - pw)) + "px";
  pop.style.top = (r.bottom + ph0 + 8 < innerHeight ? r.bottom + 6 : Math.max(8, r.top - ph0 - 6)) + "px";
  const close = () => {
    pop.remove();
    document.removeEventListener("pointerdown", out, true);
    document.removeEventListener("keydown", key, true);
  };
  const out = (e) => {
    if (!pop.contains(e.target)) close();
  };
  const key = (e) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      close();
    }
  };
  setTimeout(() => {
    document.addEventListener("pointerdown", out, true);
    document.addEventListener("keydown", key, true);
  }, 0);
  pop.addEventListener("click", (e) => {
    const b = e.target.closest("[data-cp]");
    if (b) {
      cb(b.dataset.cp);
      close();
    }
  });
  pop.querySelector("input").addEventListener("change", (e) => {
    cb(e.target.value);
    close();
  });
}
for (const evn of ["pointerdown", "mousedown", "touchstart", "dblclick"]) document.addEventListener(evn, (e) => {
  if (e.target.closest && e.target.closest("[data-pjcolor], [data-pjtick]")) e.stopPropagation();
}, true);
document.addEventListener("click", (e) => {
  const b = e.target.closest && e.target.closest("[data-pjcolor]");
  if (!b) return;
  e.preventDefault();
  e.stopPropagation();
  const [id, pid] = b.dataset.pjcolor.split("|");
  const it0 = S.items.get(id);
  if (!it0 || !it0.project) return;
  const ph0 = pid ? (it0.project.phases || []).find((x) => x.id === pid) : null;
  const cur = pid ? ph0 && ph0.color || PH_COLORS[0] : it0.color || safeColor(colorOf(it0));
  colorPop(b, cur, pid ? `Cor da fase “${ph0 ? ph0.name : ""}”` : `Cor da faixa “${it0.title}”`, (c) => {
    const it = clone(S.items.get(id));
    if (pid) {
      const ph = (it.project.phases || []).find((x) => x.id === pid);
      if (ph) ph.color = c;
      it._phEdited = true;
    } else it.color = c;
    putItem(it);
    render();
  });
}, true);
document.addEventListener("click", (e) => {
  const b = e.target.closest && e.target.closest("[data-pjopen-l]");
  if (!b) return;
  e.preventDefault();
  e.stopPropagation();
  openProjectForm({ id: b.dataset.pjopenL });
}, true);
export function projTooltip(it) {
  const p = it.project || {};
  const t0 = todayY();
  const box = document.createElement("div");
  box.className = "activity-tooltip pj-tip";
  const until = it.recur && it.recur.until || it.date;
  const ph = (p.phases || []).slice().sort((x, y) => x.start.localeCompare(y.start));
  const done = ph.filter((x) => x.done).length;
  box.innerHTML = `<strong class="activity-tooltip-title">PROJETO: ${esc(it.title)}</strong><div class="pj-tip-d">${fmtDW(it.date)} a ${fmtDW(until)} · ${diffDaysY(it.date, until) + 1} dias${ph.length ? ` · ${done}/${ph.length} ${plural(ph.length, "fase concluída", "fases concluídas")}` : ""}</div>${ph.map((x, i) => `<div class="pj-tip-r${x.done ? " done" : x.end < t0 ? " late" : x.start <= t0 ? " now" : ""}"><i style="background:${safeColor(x.color || PH_COLORS[i % PH_COLORS.length])}"></i><span>${x.done ? "✓ " : ""}<b>FASE ${i + 1}</b>${x.name ? " - " + esc(x.name) : ""}</span><b>${fmtD(x.start)} a ${fmtD(x.end)}</b></div>`).join("") || '<div class="muted">Sem fases.</div>'}`;
  return box;
}
document.addEventListener("pointerdown", (e) => {
  if (e.target.closest && e.target.closest("[data-pjtick]")) e.stopPropagation();
}, true);
document.addEventListener("click", (e) => {
  const b = e.target.closest && e.target.closest("[data-pjtick]");
  if (!b) return;
  e.preventDefault();
  e.stopPropagation();
  if (S.readOnly) return;
  const [id, pid] = b.dataset.pjtick.split("|");
  const it0 = S.items.get(id);
  if (!it0 || !it0.project) return;
  const it = clone(it0);
  const ph = (it.project.phases || []).find((x) => x.id === pid);
  if (!ph) return;
  ph.done = !ph.done;
  putItem(it);
  render();
  toast(`Fase “${ph.name}” ${ph.done ? "marcada como concluída" : "desmarcada"}.`);
}, true);
export function openProjectForm(o = {}) {
  if (S.readOnly) return toast("Esta agenda está disponível só para leitura.");
  const it = o.id ? S.items.get(o.id) : null;
  const p0 = it && it.project || {};
  const v = {
    title: it ? it.title : o.title || "",
    start: it ? it.date : o.date || todayY(),
    end: it ? it.recur && it.recur.until || it.date : addY(o.date || todayY(), 30),
    hour: it ? it.start : "07:00",
    color: it ? it.color || safeColor(colorOf(it)) : "#0EA5E9",
    reminder: it ? +it.reminder || 0 : 1440,
    remPh: it ? !!p0.remindPhases : true,
    notes: it ? noteToPlain(it.notes || "") : "",
    phases: clone(p0.phases || []),
    files: clone(it && it.files || []),
    links: clone(it && it.links || []),
    cat: it ? it.category : ((ST().categories || []).find((c) => c.id === "trabalho") || (ST().categories || [])[0] || {}).id
  };
  const kinds = [["to-activity", "Atividade"], ["to-study", "Estudos"], ["viagem", "Viagem"], ["ferias", "Férias"], ["reservado", "Reservado"], ["to-holiday", "Feriado"]];
  const phRow = (ph, i) => `<div class="pj-row${ph.done ? " done" : ""}" data-phi="${i}"><input type="checkbox" class="df-chk" data-ph="done" ${ph.done ? "checked" : ""} title="Fase concluída"><i class="pj-dot" style="background:${safeColor(ph.color || PH_COLORS[i % PH_COLORS.length])}"></i><input class="inp" data-ph="name" value="${esc(ph.name || "")}" placeholder="Nome da fase ${i + 1} (ex.: Planejamento)" title="Fase ${i + 1}"><label>de <input type="date" class="inp" data-ph="start" value="${esc(ph.start || "")}"></label><label>até <input type="date" class="inp" data-ph="end" value="${esc(ph.end || "")}"></label><input type="color" class="pj-pc" data-ph="color" value="${safeColor(ph.color || PH_COLORS[i % PH_COLORS.length])}" title="Cor da fase"><button type="button" class="iconbtn" data-phdel="${i}" title="Tirar fase">${ic("trash", 14)}</button><span class="pj-err"></span></div>`;
  showModal(
    `<form class="pform pjf" novalidate style="--pj:${safeColor(v.color)}">
    <div class="m-h"><span class="dot" style="--c:#fff;width:14px;height:14px"></span><h2>${it ? "Projeto" : "Novo projeto"}</h2></div>
    <div class="m-b">
      ${it ? "" : `<div class="seg kind-seg" role="group">${kinds.map(([k, l]) => `<button type="button" data-qk="${k}" aria-pressed="false">${l}</button>`).join("")}<button type="button" aria-pressed="true">Projeto</button><button type="button" data-qk="to-escala" aria-pressed="false">Escala de pregação</button></div>`}
      <div class="escf-band pj-band">PROJETO</div>
      <label class="field">Nome do projeto<input id="pj-title" value="${esc(v.title)}" placeholder="Ex.: Reforma do templo" ${it ? "" : "autofocus"}></label>
      <div class="row3"><label class="field">Data inicial<input type="date" id="pj-start" value="${v.start}"></label><label class="field">Data final<input type="date" id="pj-end" value="${v.end}"></label><label class="field">Horário da faixa (1 hora)<input type="time" id="pj-hour" value="${v.hour}" step="900"></label></div>
      <p class="pj-info muted" id="pj-info"></p>
      <div class="escf-band pj-band">FASES <small>(cada fase dentro do período do projeto)</small></div>
      <div class="pj-list" id="pj-list">${v.phases.map(phRow).join("")}</div>
      <button type="button" class="btn btn-sm" data-phadd>+ Adicionar fase</button>
      <div class="escf-band pj-band">COR · ANEXOS · LEMBRETE</div>
      <div class="field"><span>Cor</span><div class="palette">${ACT_PALETTE.map((c) => `<button type="button" class="sw" data-pjc="${c}" aria-pressed="${v.color === c}" style="--c:${c}" aria-label="Cor ${c}"></button>`).join("")}<label class="sw custom${ACT_PALETTE.includes(v.color) ? "" : " on"}" title="Outra cor"><input type="color" id="pj-color" value="${safeColor(v.color)}"></label></div></div>
      <label class="field">Classificação<select id="pj-cat">${(ST().categories || []).map((c) => `<option value="${esc(c.id)}" ${c.id === v.cat ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select></label>
      <div class="field"><span>Anexos</span><div class="pj-files" id="pj-files"></div>
        <div class="actions att-btn-row">
          <label class="btn btn-sm">${ic("pdf", 15)} PDF<input type="file" class="pj-fin" multiple hidden accept="application/pdf,.pdf"></label>
          <label class="btn btn-sm">${ic("audio", 15)} Áudio<input type="file" class="pj-fin" multiple hidden accept="audio/*,.mp3,.m4a,.wav,.ogg,.aac,.opus,.flac"></label>
          <label class="btn btn-sm">${ic("img", 15)} Fotos<input type="file" class="pj-fin" multiple hidden accept="image/*"></label>
          <label class="btn btn-sm">${ic("video", 15)} Vídeo<input type="file" class="pj-fin" multiple hidden accept="video/*,.mp4,.mov,.webm,.m4v"></label>
          <label class="btn btn-sm">${ic("doc", 15)} Outros arquivos<input type="file" class="pj-fin" multiple hidden accept="*/*"></label>
        </div>
        <div class="addlink"><input class="inp" id="pj-lurl" placeholder="Link do YouTube, site, reunião…" aria-label="Endereço do link"><input class="inp" id="pj-llab" placeholder="Nome (opcional)" aria-label="Nome do link"><button type="button" class="btn btn-sm" data-pjlink>Adicionar</button></div>
      </div>
      <div class="row2"><label class="field">Lembrete<select id="pj-rem">${REMINDERS.map(([x, l]) => `<option value="${x}" ${x === v.reminder ? "selected" : ""}>${l}</option>`).join("")}</select></label><label class="escf-itin"><input type="checkbox" id="pj-remph" ${v.remPh ? "checked" : ""}> Lembrar também no início de cada fase</label></div>
      <label class="field">Observação<textarea id="pj-notes" rows="2">${esc(v.notes)}</textarea></label>
      <p class="err" id="pj-err" role="alert"></p>
    </div>
    <div class="m-f">${it ? `<button type="button" class="btn btn-danger" data-pjdel>${ic("trash", 14)} Excluir</button>` : ""}<span class="sp" style="flex:1"></span><button type="button" class="btn" data-close>Cancelar</button><button type="submit" class="btn btn-primary">Salvar</button></div>
    </form>`,
    (w) => {
      const P = () => ({ start: validY($("#pj-start", w).value), end: validY($("#pj-end", w).value) });
      const readPh = () => [...w.querySelectorAll(".pj-row")].map((r, i) => ({ id: v.phases[i] && v.phases[i].id || "ph_" + uid(), name: r.querySelector('[data-ph="name"]').value.trim(), start: validY(r.querySelector('[data-ph="start"]').value) || "", end: validY(r.querySelector('[data-ph="end"]').value) || "", color: r.querySelector('[data-ph="color"]').value, done: r.querySelector('[data-ph="done"]').checked }));
      const check = () => {
        const { start, end } = P();
        const info = $("#pj-info", w);
        let bad = 0;
        if (start && end && end >= start) info.textContent = `${diffDaysY(start, end) + 1} dias · de ${fmtDW(start)} a ${fmtDW(end)}`;
        else info.textContent = "";
        v.phases = readPh();
        w.querySelectorAll(".pj-row").forEach((r, i) => {
          const ph = v.phases[i];
          let m = "";
          if (!ph.start || !ph.end) m = "Coloque as duas datas.";
          else if (ph.end < ph.start) m = "A data final é antes da inicial.";
          else if (start && ph.start < start) m = `Começa antes do projeto (${fmtD(start)}).`;
          else if (end && ph.end > end) m = `Passa do fim do projeto (${fmtD(end)}).`;
          r.querySelector(".pj-err").textContent = m;
          r.classList.toggle("bad", !!m);
          r.querySelector(".pj-dot").style.background = ph.color;
          r.classList.toggle("done", !!ph.done);
          if (m) bad++;
        });
        return bad;
      };
      const drawFiles = () => {
        $("#pj-files", w).innerHTML = v.files.map((f, i) => {
          const cl = classifyFile(f);
          return `<span class="pj-f"><span style="color:${cl.color}">${ic(cl.icon, 14)}</span><button type="button" class="df-name" data-pjopen="${i}">${esc(f.name)}</button><button type="button" class="iconbtn" data-pjfdel="${i}" title="Tirar anexo">×</button></span>`;
        }).join("") + v.links.map((l, i) => `<span class="pj-f"><span>🔗</span><a class="df-name" href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label || l.url)}</a><button type="button" class="iconbtn" data-pjldel="${i}" title="Tirar link">×</button></span>`).join("") || '<span class="muted small">Nenhum anexo.</span>';
      };
      drawFiles();
      check();
      const setColor = (c) => {
        v.color = c;
        w.querySelector(".pjf").style.setProperty("--pj", c);
        w.querySelectorAll("[data-pjc]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.pjc === c));
        const cu = w.querySelector(".palette .sw.custom");
        if (cu) cu.classList.toggle("on", !ACT_PALETTE.includes(c));
      };
      w.addEventListener("input", (e) => {
        if (e.target.id === "pj-color") setColor(e.target.value);
        check();
      });
      w.addEventListener("change", async (e) => {
        if (e.target.classList.contains("pj-fin")) {
          for (const f of [...e.target.files]) {
            try {
              const r = await FileStore.put(f, f.name);
              v.files.push({ ...r, name: f.name, type: inferMimeType(f.name, f.type), size: f.size, at: Date.now() });
            } catch {
              toast(`Não foi possível anexar “${f.name}”.`, "warn");
            }
          }
          e.target.value = "";
          drawFiles();
        }
      });
      w.addEventListener("click", async (e) => {
        const t = e.target;
        const q = t.closest("[data-qk]");
        if (q) {
          const k = q.dataset.qk, date = validY($("#pj-start", w).value) || v.start;
          closeModal(w);
          if (k === "to-activity") openEditor(null, { date });
          else if (k === "to-study") openStudy(null, { date });
          else if (k === "to-holiday") openHoliday(null, { date });
          else if (k === "to-escala") openEscalaForm({ date });
          else openTravel(null, { date, rtype: k });
          return;
        }
        const c = t.closest("[data-pjc]");
        if (c) return setColor(c.dataset.pjc);
        if (t.closest("[data-phadd]")) {
          v.phases = readPh();
          const { start, end } = P();
          const last = v.phases.length ? v.phases[v.phases.length - 1].end : "";
          const s0 = last && end && last < end ? addY(last, 1) : start || todayY();
          const e0 = end && end >= s0 ? end : s0;
          v.phases.push({ id: "ph_" + uid(), name: "", start: s0, end: e0, color: PH_COLORS[v.phases.length % PH_COLORS.length] });
          $("#pj-list", w).innerHTML = v.phases.map(phRow).join("");
          check();
          w.querySelector(".pj-row:last-child [data-ph=name]").focus();
          return;
        }
        const pd = t.closest("[data-phdel]");
        if (pd) {
          v.phases = readPh();
          v.phases.splice(+pd.dataset.phdel, 1);
          $("#pj-list", w).innerHTML = v.phases.map(phRow).join("");
          check();
          return;
        }
        const fo = t.closest("[data-pjopen]");
        if (fo) return openViewer(v.files[+fo.dataset.pjopen]);
        if (t.closest("[data-pjlink]")) {
          let url = $("#pj-lurl", w).value.trim();
          const label = $("#pj-llab", w).value.trim();
          if (!url) return;
          if (!/^https?:\/\//i.test(url)) url = "https://" + url;
          try {
            new URL(url);
          } catch {
            return toast("Esse link não parece válido.");
          }
          v.links.push({ url, label });
          $("#pj-lurl", w).value = "";
          $("#pj-llab", w).value = "";
          drawFiles();
          return;
        }
        const ld = t.closest("[data-pjldel]");
        if (ld) {
          v.links.splice(+ld.dataset.pjldel, 1);
          drawFiles();
          return;
        }
        const fd = t.closest("[data-pjfdel]");
        if (fd) {
          v.files.splice(+fd.dataset.pjfdel, 1);
          drawFiles();
          return;
        }
        if (t.closest("[data-pjdel]")) {
          const ok = await ask("Excluir projeto", `Excluir o projeto “${it.title}” com todas as fases?`, [{ label: "Cancelar", value: false }, { label: "Excluir", value: true, kind: "btn-danger" }]);
          if (!ok) return;
          delItem(it.id);
          closeModal(w);
          render();
          toast("Projeto excluído.");
        }
      });
      $("form", w).addEventListener("submit", (e) => {
        e.preventDefault();
        const err = $("#pj-err", w);
        const title = $("#pj-title", w).value.trim();
        const { start, end } = P();
        const hour = validT($("#pj-hour", w).value) || "07:00";
        if (!title) return err.textContent = "Dê um nome ao projeto.";
        if (!start || !end) return err.textContent = "Escolha a data inicial e a final.";
        if (end < start) return err.textContent = "A data final é antes da inicial.";
        if (check()) return err.textContent = "Arrume as fases marcadas em vermelho: cada fase precisa ficar dentro do período do projeto.";
        const phases = v.phases.map((ph, i) => ({ ...ph, name: ph.name || `Fase ${i + 1}` }));
        const hEnd = fromMin(Math.min(1439, toMin(hour) + 60));
        const x = it ? clone(it) : blankItem({ date: start, start: hour, end: hEnd });
        const cats = ST().categories || [];
        Object.assign(x, {
          title,
          date: start,
          start: hour,
          end: hEnd,
          color: v.color,
          reminder: +$("#pj-rem", w).value || 0,
          notes: $("#pj-notes", w).value.trim(),
          files: v.files,
          links: v.links,
          category: $("#pj-cat", w).value || x.category,
          recur: end > start ? { freq: "daily", days: [], until: end } : { freq: "none", days: [], until: "" },
          span: end > start,
          overrides: it && it.date === start && (it.recur || {}).until === end ? it.overrides || {} : {},
          project: { phases, remindPhases: $("#pj-remph", w).checked },
          _phEdited: true
        });
        if (!it) {
          x.history = [{ at: Date.now(), text: "Projeto criado" }];
        } else x.history = [...x.history || [], { at: Date.now(), text: "Projeto editado" }].slice(-30);
        putItem(x);
        closeModal(w);
        render();
        toast(`Projeto “${title}” salvo · ${diffDaysY(start, end) + 1} dias${phases.length ? ` · ${phases.length} ${plural(phases.length, "fase", "fases")}` : ""}.`);
      });
    },
    { cls: "pj-modal" }
  );
}
export let mergeable = (o) => o.rec && o.item.span && o.item.recur.freq === "daily" && o.date === o.origDate && o.start === o.item.start && o.end === o.item.end;
// ===== Pastas do dia (23h): verde = notas/cupons fiscais, azul = arquivos em geral; no último dia do mês, pastas do mês =====
export let NF_CATS = ["ALIMENTAÇÃO/MERCADO", "ALIMENTAÇÃO/RESTAURANTE", "ALIMENTAÇÃO/LANCHE", "FRUTAS/FEIRA", "COMBUSTÍVEL", "FARMÁCIA", "TRANSPORTE/PEDÁGIO", "ESTACIONAMENTO", "HOSPEDAGEM", "MATERIAL/PAPELARIA", "MANUTENÇÃO/VEÍCULO", "OUTROS"];
export let DF_GREEN = "#16A34A", DF_BLUE = "#2563EB";
export function dfAll() {
  const x = ST().dayFiles;
  return x && typeof x === "object" ? x : {};
}
export function dfDay(d) {
  const x = dfAll()[d] || {};
  return { nf: Array.isArray(x.nf) ? x.nf : [], ger: Array.isArray(x.ger) ? x.ger : [] };
}
export function dfMut(fn) {
  const all = JSON.parse(JSON.stringify(dfAll()));
  fn(all);
  for (const k of Object.keys(all)) if (!(all[k].nf || []).length && !(all[k].ger || []).length) delete all[k];
  ensureSettings().dayFiles = all;
  Store.write("settings");
}
export function dfMonth(m, kind) {
  const all = dfAll();
  return Object.keys(all).filter((d) => d.slice(0, 7) === m).sort().flatMap((d) => (all[d][kind] || []).map((f) => ({ ...f, day: d })));
}
export function brl(v) {
  return "R$ " + (+v || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
export function parseBRL(s) {
  s = String(s || "").replace(/[^\d,.]/g, "");
  if (!s) return 0;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if ((s.match(/\./g) || []).length > 1) s = s.replace(/\.(?=.*\.)/g, "");
  const n = parseFloat(s);
  return isFinite(n) ? Math.round(n * 100) / 100 : 0;
}
export function nfName(date, catTxt, val) {
  return `${date.slice(8)}/${date.slice(5, 7)}/${date.slice(0, 4)} - ${(catTxt || "OUTROS").toLocaleUpperCase("pt-BR")} - ${brl(val)}`;
}
export function dfExt(name, type) {
  const m = String(name || "").match(/\.([a-z0-9]{2,5})$/i);
  if (m) return "." + m[1].toLowerCase();
  if (/pdf/.test(type)) return ".pdf";
  if (/png/.test(type)) return ".png";
  if (/jpe?g/.test(type)) return ".jpg";
  if (/heic/.test(type)) return ".heic";
  return "";
}
export function dayFoldHTML(d) {
  if (!ST().showDayFolders && ST().showDayFolders !== void 0) return "";
  if (HOUR_END < 24 || HOUR_START > 22) return "";
  const x = dfDay(d);
  const btn = (kind, c, label, n, extra = "", tip = "") => `<button type="button" class="dfold-b${n ? " has" : ""}" data-dfold="${d}|${kind}" style="--fc:${c}" title="${label}${n ? " · " + n + " " + plural(n, "arquivo", "arquivos") + tip : " · clique para anexar"}">${fdIcon(c, 15)}<span>${label}</span>${n ? `<b>${n}</b>` : ""}${extra}</button>`;
  let h = `${btn("nf", DF_GREEN, "NOTAS FISCAIS", x.nf.length, "", x.nf.length ? " · total " + brl(x.nf.reduce((a, f) => a + (+f.val || 0), 0)) : "")}${btn("ger", DF_BLUE, "ARQUIVOS", x.ger.length)}`;
  const last = ymd(new Date(+d.slice(0, 4), +d.slice(5, 7), 0));
  let nb = 2;
  if (d === last) {
    const m = d.slice(0, 7);
    const nf = dfMonth(m, "nf"), ger = dfMonth(m, "ger");
    const mb = (kind, c, label, n, tip = "") => `<button type="button" class="dfold-b mon${n ? " has" : ""}" data-dfold="${m}|${kind}|mes" style="--fc:${c}" title="${label}${n ? " · " + n + " " + plural(n, "arquivo", "arquivos") + tip : ""}">${fdIcon(c, 15)}<span>${label}</span>${n ? `<b>${n}</b>` : ""}</button>`;
    h += mb("nf", "#166534", "NOTAS DO MÊS", nf.length, nf.length ? " · total " + brl(nf.reduce((a, f) => a + (+f.val || 0), 0)) : "") + mb("ger", "#1E3A8A", "ARQUIVOS DO MÊS", ger.length);
    nb = 4;
  }
  // todas as pastas dentro da faixa das 23h às 24h (abaixo da linha das 23h)
  const band = PPH - 4;
  // mesma espessura em todos os dias; no último dia do mês as pastas do mês ficam logo abaixo (passam das 24h)
  const bh = Math.max(14, Math.min(30, Math.floor((band - 2) / 2)));
  h = `<div class="dfold${nb === 4 ? " four" : ""}" style="top:${(23 - HOUR_START) * PPH + 2}px;--bh:${bh}px;--bf:${Math.max(8.5, Math.min(10.5, bh * 0.6)).toFixed(1)}px;--mfh:${2 * bh + 10}px">${h}</div>`;
  return h;
}
export async function nfAutoRead(file, setStatus) {
  // tenta ler o cupom: PDF com texto (pdf.js) ou foto (OCR Tesseract, precisa de internet)
  let txt = "";
  try {
    if (/pdf/i.test(file.type) || /\.pdf$/i.test(file.name)) {
      setStatus("Lendo o PDF…");
      if (!window.pdfjsLib) {
        await loadScript("https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js");
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
      }
      const pdf = await window.pdfjsLib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
      for (let n = 1; n <= Math.min(pdf.numPages, 4); n++) {
        const pg = await pdf.getPage(n);
        const tc = await pg.getTextContent();
        let lastY = null;
        for (const it of tc.items) {
          const y = it.transform ? Math.round(it.transform[5]) : 0;
          txt += (lastY !== null && Math.abs(y - lastY) > 2 ? "\n" : " ") + it.str;
          lastY = y;
        }
        txt += "\n";
      }
    } else if (/^image\//.test(file.type) && !/heic/i.test(file.type)) {
      setStatus("Lendo o cupom pela foto… (pode levar alguns segundos)");
      if (!window.Tesseract) await loadScript("https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js");
      const r = await Promise.race([window.Tesseract.recognize(file, "por"), new Promise((_, rej) => setTimeout(() => rej(new Error("tempo")), 45e3))]);
      txt = r && r.data && r.data.text || "";
    }
  } catch {
    return null;
  }
  if (!txt.trim()) return null;
  const T = txt.replace(/\r/g, "");
  const N = normTxt(T).toUpperCase();
  const money = (s) => [...s.matchAll(/(\d{1,3}(?:\.\d{3})*,\d{2})/g)].map((m) => parseBRL(m[1]));
  let val = 0;
  const lines = T.split("\n");
  const key = /(VALOR\s*(TOTAL|A\s*PAGAR|PAGO)|TOTAL\s*(R\$|A\s*PAGAR|GERAL)?|VL\.?\s*TOTAL)/i;
  for (let i = 0; i < lines.length && !val; i++) {
    if (key.test(normTxt(lines[i]).toUpperCase()) && !/TRIBUT|IMPOSTO|DESCONTO|ITENS|QTD/i.test(normTxt(lines[i]))) {
      const v = money(lines[i]).concat(money(lines[i + 1] || ""));
      if (v.length) val = v[v.length - 1];
    }
  }
  if (!val) {
    const all = money(T);
    if (all.length) val = Math.max(...all);
  }
  let date = "";
  const dm = T.match(/(\d{2})[\/.\-](\d{2})[\/.\-](\d{4}|\d{2})/);
  if (dm) {
    const y = dm[3].length === 2 ? "20" + dm[3] : dm[3];
    const cand = `${y}-${dm[2]}-${dm[1]}`;
    if (validY(cand)) date = cand;
  }
  const rules = [[/POSTO|COMBUST|GASOLINA|ETANOL|DIESEL|AUTO\s*POSTO/, "COMBUSTÍVEL"], [/HORTI|FRUTA|FEIRA|SACOLAO|VERDUR/, "FRUTAS/FEIRA"], [/FARMA|DROGA|DROGARIA/, "FARMÁCIA"], [/RESTAURANTE|CHURRASC|PIZZ|SELF.?SERVICE|REFEIC/, "ALIMENTAÇÃO/RESTAURANTE"], [/LANCHO|LANCHE|PADARIA|PANIFIC|CAFE|SALGAD|SORVET/, "ALIMENTAÇÃO/LANCHE"], [/SUPERMERC|MERCADO|ATACAD|HIPERMERC|MERCEARIA|ASSAI|CARREFOUR|ATACADAO/, "ALIMENTAÇÃO/MERCADO"], [/PEDAGIO|UBER|99 ?POP|TAXI|ONIBUS|PASSAGEM/, "TRANSPORTE/PEDÁGIO"], [/ESTACIONA/, "ESTACIONAMENTO"], [/HOTEL|POUSADA|HOSPED/, "HOSPEDAGEM"], [/PAPELAR|LIVRAR|MATERIAL/, "MATERIAL/PAPELARIA"], [/OFICINA|PNEU|AUTO ?PECAS|LAVA.?RAPIDO|MECANIC/, "MANUTENÇÃO/VEÍCULO"]];
  const hit = rules.find(([re]) => re.test(N));
  return { val, date, cat: hit ? hit[1] : "" };
}
export function nfForm(file, date0, meta) {
  // janela para nomear a nota/cupom: data, do que se trata e valor
  return new Promise((res) => {
    let done = false, objUrl = null;
    const cats = [...new Set([...NF_CATS, ...ST().nfCats || []])];
    const isImg = file && /^image\//.test(file.type);
    showModal(
      `<form class="pform nff" novalidate><div class="m-h"><span class="dot" style="--c:${DF_GREEN};width:14px;height:14px"></span><h2>${meta ? "Editar nota/cupom" : "Nota / cupom fiscal"}</h2></div>
      <div class="m-b">
        ${file ? `<div class="nff-prev">${isImg ? '<img alt="">' : `<span class="nff-doc">${ic("pdf", 22)} ${esc(file.name)}</span>`}</div>` : ""}
        <p class="nff-st muted" id="nff-st"></p>
        <div class="row2"><label class="field">Data<input type="date" id="nff-d" value="${esc(meta ? meta.date : date0)}"></label><label class="field">Valor (R$)<input id="nff-v" inputmode="decimal" placeholder="0,00" value="${meta && meta.val ? (+meta.val).toLocaleString("pt-BR", { minimumFractionDigits: 2 }) : ""}"></label></div>
        <label class="field">Do que se trata<input id="nff-c" list="nff-cats" placeholder="Ex.: ALIMENTAÇÃO/MERCADO" value="${esc(meta ? meta.cat || "" : "")}"></label>
        <datalist id="nff-cats">${cats.map((c) => `<option value="${esc(c)}">`).join("")}</datalist>
        <div class="nff-chips">${cats.slice(0, 12).map((c) => `<button type="button" class="escf-chip" data-nfc="${esc(c)}"><b>${esc(c)}</b></button>`).join("")}</div>
        <div class="nff-name"><span class="muted">Nome do arquivo:</span> <b id="nff-n"></b></div>
      </div>
      <div class="m-f"><span class="sp" style="flex:1"></span><button type="button" class="btn" data-nff-cancel>${file && !meta ? "Pular" : "Cancelar"}</button><button type="submit" class="btn btn-primary">Salvar</button></div></form>`,
      (w) => {
        const $d = $("#nff-d", w), $v = $("#nff-v", w), $c = $("#nff-c", w), $n = $("#nff-n", w);
        const upd = () => {
          $n.textContent = nfName(validY($d.value) || date0, $c.value.trim() || "OUTROS", parseBRL($v.value));
          w.querySelectorAll("[data-nfc]").forEach((b) => b.classList.toggle("on", b.dataset.nfc === $c.value.trim().toLocaleUpperCase("pt-BR")));
        };
        upd();
        w.addEventListener("input", upd);
        w.addEventListener("click", (e) => {
          const c = e.target.closest("[data-nfc]");
          if (c) {
            $c.value = c.dataset.nfc;
            upd();
            $v.focus();
          }
          if (e.target.closest("[data-nff-cancel]")) closeModal(w);
        });
        if (file && isImg) {
          objUrl = URL.createObjectURL(file);
          $(".nff-prev img", w).src = objUrl;
        }
        if (file && !meta) {
          const st = $("#nff-st", w);
          nfAutoRead(file, (t) => st.textContent = t).then((r) => {
            if (!w.isConnected) return;
            if (!r) {
              st.textContent = "Não consegui ler o cupom sozinho. Escolha do que se trata e digite o valor.";
              return;
            }
            if (r.val && !$v.value) $v.value = r.val.toLocaleString("pt-BR", { minimumFractionDigits: 2 });
            if (r.cat && !$c.value) $c.value = r.cat;
            if (r.date && r.date !== $d.value && Math.abs(diffDaysY(r.date, $d.value)) <= 62) $d.value = r.date;
            st.textContent = `Lido do cupom: ${[r.val ? brl(r.val) : "", r.cat, r.date ? fmtD(r.date) + "/" + r.date.slice(0, 4) : ""].filter(Boolean).join(" · ") || "nada"}. Confira antes de salvar.`;
            upd();
          });
        }
        $("form", w).addEventListener("submit", (e) => {
          e.preventDefault();
          const date = validY($d.value) || date0;
          const cat = ($c.value.trim() || "OUTROS").toLocaleUpperCase("pt-BR");
          const val = parseBRL($v.value);
          if (!NF_CATS.includes(cat) && !(ST().nfCats || []).includes(cat)) {
            ensureSettings().nfCats = [...ST().nfCats || [], cat].slice(-30);
          }
          done = true;
          closeModal(w);
          res({ date, cat, val, name: nfName(date, cat, val) });
        });
        setTimeout(() => (meta ? $v : $c).focus(), 60);
      },
      { onClose: () => {
        if (objUrl) URL.revokeObjectURL(objUrl);
        if (!done) res(null);
      } }
    );
  });
}
export async function dfAdd(date, kind, fileList) {
  const files = [...fileList || []];
  if (!files.length || S.readOnly) return 0;
  let n = 0;
  for (const file of files) {
    if (file.size > FileStore.limit()) {
      toast(`“${file.name}” passa de 50 MB e não foi anexado.`, "warn");
      continue;
    }
    let info = null, name = file.name, day = date;
    if (kind === "nf") {
      info = await nfForm(file, date, null);
      if (!info) continue;
      name = info.name + dfExt(file.name, file.type);
      day = info.date;
    }
    try {
      const r = await FileStore.put(file, name);
      const meta = { ...r, name, type: inferMimeType(file.name, file.type), size: file.size, at: Date.now(), orig: file.name, ...info ? { cat: info.cat, val: info.val, date: info.date } : {} };
      delete meta.name0;
      dfMut((all) => {
        all[day] = all[day] || { nf: [], ger: [] };
        all[day][kind] = [...all[day][kind] || [], meta];
      });
      n++;
    } catch {
      toast(`Não foi possível guardar “${file.name}”.`, "warn");
    }
  }
  if (n) toast(`${n} ${plural(n, "arquivo anexado", "arquivos anexados")}.`);
  return n;
}
// ---- baixar vários arquivos de uma vez: escolhendo a pasta (Chrome/Edge) ou num único .zip
export let CRC_T = null;
export function crc32(u8) {
  if (!CRC_T) {
    CRC_T = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 3988292384 ^ c >>> 1 : c >>> 1;
      CRC_T[n] = c >>> 0;
    }
  }
  let c = 4294967295;
  for (let i = 0; i < u8.length; i++) c = CRC_T[(c ^ u8[i]) & 255] ^ c >>> 8;
  return (c ^ 4294967295) >>> 0;
}
export function makeZip(entries) {
  // entries: [{name, data: Uint8Array}] — formato ZIP sem compressão (abre em qualquer computador)
  const enc = new TextEncoder();
  const parts = [], cen = [];
  let off = 0;
  const now = new Date();
  const dt = (now.getFullYear() - 1980 << 9 | now.getMonth() + 1 << 5 | now.getDate()) & 65535, tm = (now.getHours() << 11 | now.getMinutes() << 5 | now.getSeconds() >> 1) & 65535;
  for (const e of entries) {
    const nm = enc.encode(e.name), crc = crc32(e.data), sz = e.data.length;
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 67324752, true);
    h.setUint16(4, 20, true);
    h.setUint16(6, 2048, true);
    h.setUint16(8, 0, true);
    h.setUint16(10, tm, true);
    h.setUint16(12, dt, true);
    h.setUint32(14, crc, true);
    h.setUint32(18, sz, true);
    h.setUint32(22, sz, true);
    h.setUint16(26, nm.length, true);
    h.setUint16(28, 0, true);
    parts.push(new Uint8Array(h.buffer), nm, e.data);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 33639248, true);
    c.setUint16(4, 20, true);
    c.setUint16(6, 20, true);
    c.setUint16(8, 2048, true);
    c.setUint16(10, 0, true);
    c.setUint16(12, tm, true);
    c.setUint16(14, dt, true);
    c.setUint32(16, crc, true);
    c.setUint32(20, sz, true);
    c.setUint32(24, sz, true);
    c.setUint16(28, nm.length, true);
    c.setUint32(42, off, true);
    cen.push(new Uint8Array(c.buffer), nm);
    off += 30 + nm.length + sz;
  }
  const cs = cen.reduce((a, x) => a + x.length, 0);
  const e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 101010256, true);
  e.setUint16(8, entries.length, true);
  e.setUint16(10, entries.length, true);
  e.setUint32(12, cs, true);
  e.setUint32(16, off, true);
  return new Blob([...parts, ...cen, new Uint8Array(e.buffer)], { type: "application/zip" });
}
export function safeFileName(n) {
  return String(n || "arquivo").replace(/[\/]/g, "-").replace(/[:*?"<>|]/g, "").replace(/\s+/g, " ").trim() || "arquivo";
}
export async function dfDownloadAll(files, label) {
  if (!files.length) return;
  const canDir = typeof window.showDirectoryPicker === "function";
  const opts = [{ label: "Cancelar", value: null }, { label: "Num arquivo .zip", value: "zip" }];
  if (canDir) opts.push({ label: "Escolher a pasta", value: "dir", kind: "btn-primary" });
  const how = await ask("Baixar todos", `${files.length} ${plural(files.length, "arquivo", "arquivos")}. ${canDir ? "Escolha a pasta do computador onde quer salvar, ou baixe tudo junto num arquivo .zip." : "Este navegador não deixa escolher a pasta: os arquivos vão juntos num único .zip (no Safari ele vai para Downloads; dá para mudar em Safari › Ajustes › Geral › Local dos downloads: “Perguntar em cada download”)."}`, opts);
  if (!how) return;
  const used = /* @__PURE__ */ new Set();
  const uniq = (n) => {
    let x = safeFileName(n), k = 2;
    const m = x.match(/^(.*?)(\.[a-z0-9]{2,5})?$/i);
    while (used.has(x.toLowerCase())) x = `${m[1]} (${k++})${m[2] || ""}`;
    used.add(x.toLowerCase());
    return x;
  };
  if (how === "dir") {
    let dir;
    try {
      dir = await window.showDirectoryPicker({ mode: "readwrite", id: "agenda-notas" });
    } catch {
      return;
    }
    let ok = 0;
    for (const f of files) {
      try {
        const b = await FileStore.blob(f);
        const fh = await dir.getFileHandle(uniq(f.name), { create: true });
        const wr = await fh.createWritable();
        await wr.write(b);
        await wr.close();
        ok++;
      } catch {
      }
    }
    toast(`${ok} de ${files.length} ${plural(files.length, "arquivo salvo", "arquivos salvos")} na pasta “${dir.name}”.`);
    return;
  }
  const entries = [];
  for (const f of files) {
    try {
      const b = await FileStore.blob(f);
      entries.push({ name: uniq(f.name), data: new Uint8Array(await b.arrayBuffer()) });
    } catch {
    }
  }
  if (!entries.length) return toast("Não foi possível juntar os arquivos.", "warn");
  const zip = makeZip(entries);
  const zname = safeFileName(label) + ".zip";
  if (typeof window.showSaveFilePicker === "function") {
    try {
      const fh = await window.showSaveFilePicker({ suggestedName: zname, types: [{ description: "Arquivo ZIP", accept: { "application/zip": [".zip"] } }] });
      const wr = await fh.createWritable();
      await wr.write(zip);
      await wr.close();
      toast(`${entries.length} ${plural(entries.length, "arquivo salvo", "arquivos salvos")} em “${fh.name}”.`);
      return;
    } catch (e) {
      if (e && e.name === "AbortError") return;
    }
  }
  triggerBrowserDownload(zname, zip);
}
// ===== Central de anexos: anexos dos compromissos + notas/documentos das pastas, por semana/mês/ano, em grade ou lista =====
export let AX_SRC = { comp: ["Compromissos", "#7C3AED"], nf: ["Notas fiscais", "#16A34A"], ger: ["Arquivos do dia", "#2563EB"], porta: ["Porta-arquivos", "#B45309"] };
export function axCollect() {
  const out = [];
  for (const it of S.items.values()) for (const f of it.files || []) out.push({ f, date: it.date, src: "comp", label: it.title || "(sem nome)", jump: it.id });
  for (const tr of S.travels.values()) for (const f of tr.files || []) out.push({ f, date: tr.date, src: "comp", label: tr.title || rtOf(tr).label, jump: "" });
  const all = dfAll();
  for (const d of Object.keys(all)) {
    for (const f of all[d].nf || []) out.push({ f, date: d, src: "nf", label: f.cat ? `${f.cat} · ${brl(f.val)}` : "Nota fiscal", val: +f.val || 0 });
    for (const f of all[d].ger || []) out.push({ f, date: d, src: "ger", label: "Arquivos do dia" });
  }
  try {
    for (const fd of fdList()) for (const f of fd.files || []) out.push({ f, date: f.at ? ymd(new Date(f.at)) : todayY(), src: "porta", label: fd.name });
  } catch {
  }
  return out.filter((x) => validY(x.date)).sort((a, b) => a.date.localeCompare(b.date) || String(a.f.name).localeCompare(String(b.f.name)));
}
export function openAnexos(opts = {}) {
  const A = S.ax = { per: opts.per || (S.ax && S.ax.per) || "ano", view: opts.view || (S.ax && S.ax.view) || "grade", cur: opts.cur || todayY(), src: new Set(opts.src || (S.ax && S.ax.src && [...S.ax.src]) || ["comp", "nf", "ger", "porta"]) };
  const range = () => {
    if (A.per === "semana") {
      const a = weekStart(A.cur);
      return [a, addY(a, 6)];
    }
    if (A.per === "mes") {
      const c = parse(A.cur);
      return [ymd(new Date(c.getFullYear(), c.getMonth(), 1)), ymd(new Date(c.getFullYear(), c.getMonth() + 1, 0))];
    }
    const y = A.cur.slice(0, 4);
    return [`${y}-01-01`, `${y}-12-31`];
  };
  const label = () => {
    const [a, b] = range();
    if (A.per === "semana") return `Semana ${weekNo(a)} · ${fmtD(a)} a ${fmtD(b)}/${b.slice(0, 4)}`;
    if (A.per === "mes") return `${MONTHS[+a.slice(5, 7) - 1]} ${a.slice(0, 4)}`;
    return `Ano ${a.slice(0, 4)}`;
  };
  const items = () => {
    const [a, b] = range();
    return axCollect().filter((x) => A.src.has(x.src) && x.date >= a && x.date <= b);
  };
  const chip = (x, i) => {
    const cls = classifyFile(x.f);
    return `<button type="button" class="ax-chip" data-axi="${i}" style="--sc:${AX_SRC[x.src][1]}" title="${esc(x.f.name)} · ${esc(AX_SRC[x.src][0])}: ${esc(x.label)} · ${fmtDW(x.date)}"><span style="color:${cls.color}">${ic(cls.icon, 13)}</span><span class="ax-cn">${esc(x.f.name)}</span></button>`;
  };
  let L = [];
  const body = () => {
    L = items();
    const [a, b] = range();
    const tot = L.filter((x) => x.src === "nf").reduce((n, x) => n + (x.val || 0), 0);
    const head = `<div class="ax-sum"><b>${L.length}</b> ${plural(L.length, "arquivo", "arquivos")}${A.src.has("nf") && tot ? ` · notas fiscais: <b>${brl(tot)}</b>` : ""}</div>`;
    if (!L.length) return head + '<p class="muted">Nenhum arquivo neste período.</p>';
    if (A.view === "lista") {
      let last = "";
      return head + `<div class="ax-list">${L.map((x, i) => {
        const sep = x.date !== last ? `<div class="df-sep">${fmtDW(x.date)}/${x.date.slice(0, 4)}</div>` : "";
        last = x.date;
        const cls = classifyFile(x.f);
        return `${sep}<div class="df-row ax-row"><span class="df-ic" style="color:${cls.color}">${ic(cls.icon, 18)}</span><div class="df-main"><button type="button" class="df-name" data-axi="${i}">${esc(x.f.name)}</button><span class="muted small"><i class="ax-dot" style="background:${AX_SRC[x.src][1]}"></i>${esc(AX_SRC[x.src][0])} · ${esc(x.label)}${x.f.obs ? " · " + esc(x.f.obs) : ""}</span></div><span class="muted small">${formatFileSize(x.f.size || 0)}</span><button type="button" class="iconbtn" data-axdl="${i}" title="Baixar">${ic("dl", 15)}</button></div>`;
      }).join("")}</div>`;
    }
    const byD = /* @__PURE__ */ new Map();
    L.forEach((x, i) => {
      if (!byD.has(x.date)) byD.set(x.date, []);
      byD.get(x.date).push(i);
    });
    const t0 = todayY();
    const WDs = ["DOM", "SEG", "TER", "QUA", "QUI", "SEX", "SÁB"];
    if (A.per === "semana") {
      let cols = "";
      for (let k = 0; k < 7; k++) {
        const d = addY(a, k), ids = byD.get(d) || [];
        cols += `<div class="ax-wc${d === t0 ? " today" : ""}"><div class="ax-wh">${WDs[k]} ${fmtD(d)}</div>${ids.map((i) => chip(L[i], i)).join("") || '<span class="muted small">—</span>'}</div>`;
      }
      return head + `<div class="ax-week">${cols}</div>`;
    }
    const monthCard = (m, compact) => {
      const [y, mo] = m.split("-").map(Number);
      const first = m + "-01", nd = new Date(y, mo, 0).getDate();
      let cells = "";
      for (let i = 0; i < dow(first); i++) cells += "<span></span>";
      let n = 0;
      for (let dd = 1; dd <= nd; dd++) {
        const d = m + "-" + pad(dd), ids = byD.get(d) || [];
        n += ids.length;
        cells += compact ? `<button type="button" class="ax-d${ids.length ? " on" : ""}${d === t0 ? " today" : ""}" ${ids.length ? `data-axday="${d}"` : "disabled"} title="${fmtDW(d)}${ids.length ? " · " + ids.length + " " + plural(ids.length, "arquivo", "arquivos") : ""}">${dd}${ids.length ? `<i>${ids.length}</i>` : ""}</button>` : `<div class="ax-mc${d === t0 ? " today" : ""}${ids.length ? " on" : ""}"><span class="ax-mn">${dd}</span>${ids.slice(0, 4).map((i) => chip(L[i], i)).join("")}${ids.length > 4 ? `<button type="button" class="ax-more" data-axday="${d}">+${ids.length - 4}</button>` : ""}</div>`;
      }
      const files = compact ? L.filter((x) => x.date.slice(0, 7) === m) : [];
      return `<div class="ax-m${compact ? "" : " big"}"><h4><button type="button" class="ax-mt" data-axmon="${m}">${MONTHS[mo - 1]}${compact ? "" : " " + y}</button>${n ? `<small>${n}</small>` : ""}</h4><div class="ax-wd">${WDs.map((w0) => `<span>${w0[0]}</span>`).join("")}</div><div class="${compact ? "ax-cal" : "ax-calb"}">${cells}</div>${compact && files.length ? `<div class="ax-mfiles">${files.slice(0, 5).map((x) => chip(x, L.indexOf(x))).join("")}${files.length > 5 ? `<button type="button" class="ax-more" data-axmon="${m}">+${files.length - 5} no mês</button>` : ""}</div>` : ""}</div>`;
    };
    if (A.per === "mes") return head + monthCard(a.slice(0, 7), false);
    const y = a.slice(0, 4);
    return head + `<div class="ax-year">${Array.from({ length: 12 }, (_, k) => monthCard(`${y}-${pad(k + 1)}`, true)).join("")}</div>`;
  };
  const years = () => {
    const ys = new Set(axCollect().map((x) => +x.date.slice(0, 4)));
    const cy = +todayY().slice(0, 4);
    for (let y = cy - 2; y <= cy + 1; y++) ys.add(y);
    return [...ys].sort((p, q) => p - q);
  };
  const bar = () => `<div class="ax-bar">
      <div class="seg" role="group" aria-label="Período">${[["semana", "Semana"], ["mes", "Mês"], ["ano", "Ano"]].map(([k, l]) => `<button type="button" data-axper="${k}" aria-pressed="${A.per === k}">${l}</button>`).join("")}</div>
      <div class="seg" role="group" aria-label="Visualização">${[["grade", "Grade"], ["lista", "Lista"]].map(([k, l]) => `<button type="button" data-axview="${k}" aria-pressed="${A.view === k}">${l}</button>`).join("")}</div>
      <button type="button" class="btn btn-sm" data-axnav="-1" aria-label="Anterior">${ic("left", 15)}</button><b class="ax-lbl">${esc(label())}</b><button type="button" class="btn btn-sm" data-axnav="1" aria-label="Próximo">${ic("right", 15)}</button>
      <select class="inp ax-year-sel" data-axyear aria-label="Ano">${years().map((y) => `<option value="${y}" ${+A.cur.slice(0, 4) === y ? "selected" : ""}>${y}</option>`).join("")}</select>
      <button type="button" class="btn btn-sm" data-axtoday>Hoje</button>
    </div>
    <div class="ax-src">${Object.entries(AX_SRC).map(([k, [l, c]]) => `<label class="ax-sl" style="--sc:${c}"><input type="checkbox" data-axsrc="${k}" ${A.src.has(k) ? "checked" : ""}><i class="ax-dot" style="background:${c}"></i>${l}</label>`).join("")}</div>`;
  showModal(
    `<div class="m-h"><span class="dot" style="--c:#1E3A8A;width:14px;height:14px"></span><h2>Anexos e notas · todos os arquivos</h2></div>
    <div class="m-b"><div class="ax-top">${bar()}</div><div class="ax-body">${body()}</div></div>
    <div class="m-f"><button type="button" class="btn btn-primary" data-axall>${ic("dl", 15)} Baixar todos do período</button><span class="sp" style="flex:1"></span><button type="button" class="btn" data-close>Fechar</button></div>`,
    (w) => {
      const redraw = () => {
        $(".ax-top", w).innerHTML = bar();
        $(".ax-body", w).innerHTML = body();
      };
      w.addEventListener("change", (e) => {
        const t = e.target;
        if (t.matches("[data-axyear]")) {
          A.cur = t.value + A.cur.slice(4);
          if (!validY(A.cur)) A.cur = t.value + "-01-01";
          redraw();
        } else if (t.matches("[data-axsrc]")) {
          t.checked ? A.src.add(t.dataset.axsrc) : A.src.delete(t.dataset.axsrc);
          redraw();
        }
      });
      w.addEventListener("click", async (e) => {
        const t = e.target;
        const g = (sel) => t.closest(sel);
        if (g("[data-axper]")) {
          A.per = g("[data-axper]").dataset.axper;
          return redraw();
        }
        if (g("[data-axview]")) {
          A.view = g("[data-axview]").dataset.axview;
          return redraw();
        }
        if (g("[data-axnav]")) {
          const k = +g("[data-axnav]").dataset.axnav;
          const c = parse(A.cur);
          A.cur = A.per === "semana" ? addY(A.cur, 7 * k) : A.per === "mes" ? ymd(new Date(c.getFullYear(), c.getMonth() + k, 1)) : `${c.getFullYear() + k}-01-01`;
          return redraw();
        }
        if (g("[data-axtoday]")) {
          A.cur = todayY();
          return redraw();
        }
        if (g("[data-axmon]")) {
          A.per = "mes";
          A.cur = g("[data-axmon]").dataset.axmon + "-01";
          return redraw();
        }
        if (g("[data-axday]")) {
          A.per = "semana";
          A.cur = g("[data-axday]").dataset.axday;
          return redraw();
        }
        if (g("[data-axdl]")) {
          const x = L[+g("[data-axdl]").dataset.axdl];
          try {
            triggerBrowserDownload(x.f.name, await FileStore.blob(x.f));
          } catch {
            toast("Não foi possível baixar o arquivo.", "warn");
          }
          return;
        }
        if (g("[data-axi]")) {
          const x = L[+g("[data-axi]").dataset.axi];
          if (x) openViewer(x.f);
          return;
        }
        if (g("[data-axall]")) return dfDownloadAll(items().map((x) => x.f), "Anexos - " + label());
      });
    },
    { cls: "ax-modal" }
  );
}
export function openDayFolder(key) {
  const [k0, kind, mes] = key.split("|");
  const isMon = mes === "mes";
  const green = kind === "nf";
  const c = isMon ? green ? "#166534" : "#1E3A8A" : green ? DF_GREEN : DF_BLUE;
  const title = () => isMon ? `${green ? "NOTAS FISCAIS" : "ARQUIVOS"} DE ${MONTHS[+k0.slice(5) - 1].toLocaleUpperCase("pt-BR")} ${k0.slice(0, 4)}` : `${green ? "NOTAS / CUPONS FISCAIS" : "ARQUIVOS"} · ${fmtDW(k0)}`;
  const list = () => isMon ? dfMonth(k0, kind) : dfDay(k0)[kind].map((f) => ({ ...f, day: k0 }));
  const body = () => {
    const L = list();
    const tot = green ? L.reduce((a, f) => a + (+f.val || 0), 0) : 0;
    let lastDay = "";
    const rows = L.map((f) => {
      const sep = isMon && f.day !== lastDay ? `<div class="df-sep">${fmtDW(f.day)}</div>` : "";
      lastDay = f.day;
      const cls = classifyFile(f);
      return `${sep}<div class="df-row${f.done ? " is-done" : ""}" data-dff="${esc(f.id)}" data-dfday="${f.day}"><input type="checkbox" class="df-chk" data-dfchk ${f.done ? "checked" : ""} title="Marcar (sem abrir)" aria-label="Marcar ${esc(f.name)}" ${S.readOnly ? "disabled" : ""}><span class="df-ic" style="color:${cls.color}">${ic(cls.icon, 18)}</span><div class="df-main"><button type="button" class="df-name" data-dfopen title="Abrir">${esc(f.name)}</button><input class="df-obs" data-dfobs value="${esc(f.obs || "")}" placeholder="Observação…" aria-label="Observação" ${S.readOnly ? "disabled" : ""}></div><span class="muted small">${formatFileSize(f.size || 0)}</span>${green ? `<button type="button" class="iconbtn" data-dfedit title="Mudar data, do que se trata ou valor">${ic("edit", 15)}</button>` : ""}<button type="button" class="iconbtn" data-dfdl title="Baixar">${ic("dl", 15)}</button>${S.readOnly ? "" : `<button type="button" class="iconbtn" data-dfdel title="Apagar">${ic("trash", 15)}</button>`}</div>`;
    }).join("");
    return `${isMon || S.readOnly ? "" : `<label class="df-drop" data-dfdrop>${fdIcon(c, 28)}<span><b>${green ? "Anexar nota/cupom fiscal" : "Anexar arquivos"}</b><br><span class="muted small">Clique para escolher ou arraste os arquivos aqui${green ? " · o nome é feito sozinho: data - do que se trata - valor" : ""}</span></span><input type="file" multiple ${green ? 'accept="image/*,application/pdf"' : ""} hidden data-dfinput></label>`}
    ${green && L.length ? `<div class="df-tot">Total${isMon ? " do mês" : " do dia"}: <b>${brl(tot)}</b> · ${L.length} ${plural(L.length, "nota", "notas")}</div>` : ""}
    <div class="df-list">${rows || `<p class="muted">${isMon ? "Nenhum arquivo anexado neste mês." : "Pasta vazia."}</p>`}</div>`;
  };
  showModal(
    `<div class="m-h">${fdIcon(c, 22)}<h2>${esc(title())}</h2></div><div class="m-b df-body">${body()}</div>
    <div class="m-f"><button type="button" class="btn btn-primary" data-dfall ${list().length ? "" : "hidden"}>${ic("dl", 15)} Baixar todos</button><span class="sp" style="flex:1"></span><button type="button" class="btn" data-close>Fechar</button></div>`,
    (w) => {
      const redraw = () => {
        $(".df-body", w).innerHTML = body();
        const ba = w.querySelector("[data-dfall]");
        if (ba) ba.hidden = !list().length;
        render();
      };
      const metaOf = (row) => {
        const d = row.dataset.dfday, id = row.dataset.dff;
        return { d, f: dfDay(d)[kind].find((x) => x.id === id) };
      };
      const setMeta = (row, patch) => {
        const d = row.dataset.dfday, id = row.dataset.dff;
        dfMut((all) => {
          const arr = all[d] && all[d][kind];
          const f = arr && arr.find((x) => x.id === id);
          if (f) Object.assign(f, patch);
        });
        render();
      };
      w.addEventListener("change", async (e) => {
        const row0 = e.target.closest && e.target.closest("[data-dff]");
        if (row0 && e.target.matches("[data-dfchk]")) {
          setMeta(row0, { done: e.target.checked });
          row0.classList.toggle("is-done", e.target.checked);
          return;
        }
        if (row0 && e.target.matches("[data-dfobs]")) {
          setMeta(row0, { obs: e.target.value.trim() });
          return;
        }
        if (!e.target.matches("[data-dfinput]")) return;
        const n = await dfAdd(k0, kind, e.target.files);
        e.target.value = "";
        if (n) redraw();
      });
      w.addEventListener("dragover", (e) => {
        if (isMon) return;
        e.preventDefault();
        const dz = w.querySelector("[data-dfdrop]");
        if (dz) dz.classList.add("over");
      });
      w.addEventListener("dragleave", () => {
        const dz = w.querySelector("[data-dfdrop]");
        if (dz) dz.classList.remove("over");
      });
      w.addEventListener("drop", async (e) => {
        if (isMon) return;
        e.preventDefault();
        const n = await dfAdd(k0, kind, e.dataTransfer && e.dataTransfer.files);
        if (n) redraw();
      });
      w.addEventListener("click", async (e) => {
        const row = e.target.closest("[data-dff]");
        if (e.target.closest("[data-dfall]")) {
          await dfDownloadAll(list(), title());
          return;
        }
        if (!row) return;
        const { d, f } = metaOf(row);
        if (!f) return;
        if (e.target.closest("[data-dfopen]")) {
          openViewer(f);
          setTimeout(() => {
            const vw = $("#modal-root") && $("#modal-root").lastElementChild;
            const hd = vw && vw.querySelector(".viewer-h");
            if (!hd || S.readOnly) return;
            const bar = document.createElement("div");
            bar.className = "df-vobs";
            bar.innerHTML = `<label><input type="checkbox" class="df-chk" ${f.done ? "checked" : ""}> Ticado</label><input class="inp" placeholder="Observação sobre este documento…" value="${esc(f.obs || "")}">`;
            hd.after(bar);
            const [chk, inp] = bar.querySelectorAll("input");
            chk.addEventListener("change", () => {
              f.done = chk.checked;
              setMeta(row, { done: chk.checked });
              $(".df-body", w).innerHTML = body();
            });
            inp.addEventListener("change", () => {
              f.obs = inp.value.trim();
              setMeta(row, { obs: f.obs });
              $(".df-body", w).innerHTML = body();
            });
          }, 30);
        }
        else if (e.target.closest("[data-dfdl]")) {
          try {
            triggerBrowserDownload(f.name, await FileStore.blob(f));
          } catch {
            toast("Não foi possível baixar o arquivo.", "warn");
          }
        } else if (e.target.closest("[data-dfedit]")) {
          const info = await nfForm(null, d, { date: f.date || d, cat: f.cat || "", val: f.val || 0 });
          if (!info) return;
          dfMut((all) => {
            const arr = all[d][kind];
            const i = arr.findIndex((x) => x.id === f.id);
            if (i < 0) return;
            const nf = { ...arr[i], cat: info.cat, val: info.val, date: info.date, name: info.name + dfExt(arr[i].orig || arr[i].name, arr[i].type) };
            arr.splice(i, 1);
            all[info.date] = all[info.date] || { nf: [], ger: [] };
            all[info.date][kind] = [...all[info.date][kind] || [], nf];
          });
          redraw();
        } else if (e.target.closest("[data-dfdel]")) {
          const ok = await ask("Apagar arquivo", `Apagar “${f.name}”? Não dá para desfazer.`, [{ label: "Cancelar", value: false }, { label: "Apagar", value: true, kind: "btn-danger" }]);
          if (!ok) return;
          await FileStore.del(f.id);
          dfMut((all) => {
            all[d][kind] = (all[d][kind] || []).filter((x) => x.id !== f.id);
          });
          redraw();
        }
      });
    },
    { cls: "df-modal" }
  );
}
document.addEventListener("pointerdown", (e) => {
  if (e.target.closest && e.target.closest("[data-dfold]")) e.stopPropagation();
}, true);
document.addEventListener("mousedown", (e) => {
  if (e.target.closest && e.target.closest("[data-dfold]")) e.stopPropagation();
}, true);
document.addEventListener("click", (e) => {
  const b = e.target.closest && e.target.closest("[data-dfold]");
  if (!b) return;
  e.preventDefault();
  e.stopPropagation();
  openDayFolder(b.dataset.dfold);
}, true);
document.addEventListener("dblclick", (e) => {
  if (e.target.closest && e.target.closest("[data-dfold]")) e.stopPropagation();
}, true);
export function gridHTML(days, cont) {
  const t = todayY();
  const nm = nowMin();
  const H = (HOUR_END - HOUR_START) * PPH;
  const st = ST();
  const n = days.length;
  S._gridDays = days;
  const ws = toMin(st.workStart);
  const we = toMin(st.workEnd);
  const head = `<div class="g-head"><div class="g-gut">SCHED</div>${days.map(
    (d) => `<button class="g-day ${d === t ? "is-today" : ""}${d === S.cursor && !cont ? " is-selected" : ""}${cont && dow(d) === 0 ? " wkstart" : ""}${dow(d) === 6 ? " is-sab" : ""}${holSegs(d).length ? " hol" : ""}${tripSegs(d).length ? " tripd" : ""}" style="--tc:${tripSegs(d).length ? rtOf(tripSegs(d)[0].tr).c : "#9CA3AF"}" data-goto="${d}" aria-label="${fmtDL(d)}"><span class="g-dl">${cont && (S.weekColW || 160) < 120 ? WD_EN[dow(d)].slice(0, 3) : WD_EN[dow(d)]} - ${fmtD(d)}</span>${holSegs(d).filter((x) => (x.tr.hday || x.tr.date) === d).slice(0, 1).map((x) => `<em class="hol-tag" data-travel="${esc(x.tr.id)}" data-tooltip-travel="${esc(x.tr.id)}">FERIADO: ${esc(x.tr.title || "")}</em>`).join("")}${tripSegs(d).filter((x) => !rsvPartial(x) && (Array.isArray(x.tr.slots) && x.tr.slots.length ? !rsvGlued(x, d) : trTagDay(x.tr, d))).slice(0, 1).map((x) => `<em class="hol-tag trip-tag" style="background:${rtOf(x.tr).l}" data-travel="${esc(x.tr.id)}" data-tooltip-travel="${esc(x.tr.id)}">${rtOf(x.tr).label.toUpperCase()}: ${esc(x.tr.title || "")}</em>`).join("")}</button>`
  ).join("")}</div>`;
  let hours = "";
  for (let h = HOUR_START; h < HOUR_END; h++) {
    hours += `<span style="top:${(h - HOUR_START) * PPH}px${h === HOUR_START ? ";transform:translate(-50%,3px)" : ""}">${pad(h)}:00</span>`;
  }
  const dayData = days.map((d) => {
    const list = visible(withSubs(expand(d, d), d, d)).filter((o) => o.status !== "reagendada");
    const isSpan = (o) => !o.isSub && o.rec && o.item.span && o.item.recur && o.item.recur.freq === "daily" && o.date === o.origDate && o.start === o.item.start && o.end === o.item.end;
    const spanOccs = list.filter(isSpan);
    const rest = list.filter((o) => !isSpan(o));
    const laidRest = layoutDay(rest.slice());
    spanOccs.forEach((sp) => {
      sp._lane = 0;
      sp._lanes = 1;
      if (sp.status === "cancelada") return;
      laidRest.forEach((o) => {
        if (toMin(o.start) < toMin(sp.end) && toMin(o.end) > toMin(sp.start)) o._ovSpan = true;
      });
    });
    const bdays = S.hidden.has(PTYPES.aniversario.cat) ? [] : peopleOn(d).aniversario;
    if (bdays.length) {
      laidRest.forEach((o) => {
        if (toMin(o.start) < BDAY_END && toMin(o.end) > BDAY_START) o._ovSpan = true;
      });
    }
    return { list, active: list.filter((o) => o.status !== "cancelada"), laid: laidRest.concat(spanOccs), bdays };
  });
  const runs = [];
  const open = {};
  dayData.forEach((dd, i) => {
    for (const o of dd.laid) {
      if (!mergeable(o)) continue;
      const k = o.id + "|" + o.status;
      const r = open[k];
      if (r && r.end === i - 1) {
        r.end = i;
        r.occs.push(o);
      } else {
        open[k] = { start: i, end: i, occs: [o] };
        runs.push(open[k]);
      }
    }
  });
  const merged = /* @__PURE__ */ new Set();
  const big = runs.filter((r) => r.occs.length > 1);
  big.forEach((r) => r.occs.forEach((o) => merged.add(o.key)));
  // semana com último dia do mês: colunas um pouco mais altas para caber as pastas do mês (sombreados acompanham)
  const isLastD = (d) => d === ymd(new Date(+d.slice(0, 4), +d.slice(5, 7), 0));
  const EXTRA = HOUR_END >= 24 && days.some(isLastD) ? 2 * Math.max(14, Math.min(30, Math.floor((PPH - 6) / 2))) + 12 : 0;
  const cols = days.map((d, i) => {
    const { active, laid, bdays } = dayData[i];
    const revs = S.hidden.has("estudos") || ST().showRevs === false && !S.revShow.size ? [] : studyRevsOn(d);
    const stackAt = {};
    const revHTML = revs.map((x) => {
      const host = x.mvStart ? null : laid.find((o) => o.id === x.it.id && !o.isSub);
      const baseMin = x.mvStart ? toMin(x.mvStart) : host ? toMin(host.end) : toMin(x.it.study.revTime || x.it.start);
      const k = host ? "h" + x.it.id : "t" + baseMin;
      const nth = stackAt[k] = (stackAt[k] || 0) + 1;
      const bh = Math.max(20, Math.min(+x.it.study.revDur || 20, 30) / 60 * PPH - 2);
      const top = (baseMin - HOUR_START * 60) / 60 * PPH + (host ? 3 : 0) + (nth - 1) * (bh + 3);
      const xLate = !x.done && d < todayY();
      const tema = x.it.title.replace(/^estudo:\s*/i, "");
      const topic = x.it.study.topics && x.it.study.topics[x.s0] || "";
      return `<div class="rev-bal${x.done ? " is-done" : ""}${xLate ? " is-late" : ""}" data-revmv="${esc(x.it.id)}|${x.s0}|${x.ri}" data-jump="${esc(x.it.id)}${isRec(x.it) ? "@" + x.s0 : ""}" data-jdate="${x.s0}" data-jstart="${x.it.start}" style="--c:${safeColor(colorOf(x.it))};top:${top}px;height:${bh}px" title="${esc(`${x.r.label} de “${tema}”${topic ? ` — ${topic}` : ""} — estudo de ${fmtDW(x.s0)} (+${x.r.days} ${plural(x.r.days, "dia", "dias")}). Dois cliques ampliam a revisão; um clique vai ao estudo.`)}"><span class="rv-chk" data-revdone="${esc(x.it.id)}|${x.s0}|${x.ri}" role="checkbox" aria-checked="${x.done}" title="${x.done ? "Desmarcar revisão" : "Marcar revisão como feita"}">${x.done ? ic("check", 10) : ""}</span><span class="rv-txt"><b>${esc(String(x.r.label || "Revisão").replace(/revis[aã]o/i, "Rev."))}</b> · ${topic ? `<span class="rv-t">${esc(topic)}</span>` : esc(tema.replace(/^estudo( de| do| da)?\s+/i, ""))}</span></div>`;
    }).join("");
    const bblk = bdays.length && BDAY_START >= HOUR_START * 60 ? `<button type="button" class="bday-blk" data-pday="${d}" data-ptype="aniversario" style="--c:${safeColor(cat(PTYPES.aniversario.cat).color)};top:${(BDAY_START - HOUR_START * 60) / 60 * PPH}px;height:${(BDAY_END - BDAY_START) / 60 * PPH}px" title="${esc(bdays.map((pe) => pe.name).join(", "))}"><span class="bk-w">${bdays.length > 1 ? "ANIVERSARIANTES" : "ANIVERSARIANTE"}</span><span class="bk-n">${esc(bdays.map((pe) => shortName(pe.name).toLocaleUpperCase("pt-BR")).join(" · "))}</span></button>` : "";
    const work = st.workDays.includes(dow(d));
    const off = work ? `<div class="offh" style="top:0;height:${Math.max(0, (ws - HOUR_START * 60) / 60 * PPH)}px"></div><div class="offh" style="top:${(we - HOUR_START * 60) / 60 * PPH}px;bottom:0"></div>` : "";
    const now = d === t && nm >= HOUR_START * 60 ? `<div class="nowline" style="top:${(nm - HOUR_START * 60) / 60 * PPH}px"></div>` : "";
    const trips = travelSegs(d).filter((x) => x.e > HOUR_START * 60).map((x) => {
      const s1 = Math.max(x.s, HOUR_START * 60);
      const hol = !!x.tr.holiday;
      const lab = rsvPartial(x) && !rsvGlued(x, d) ? `<button class="trip-l rsv-l" style="background:${rtOf(x.tr).l}" data-travel="${esc(x.tr.id)}" data-tooltip-travel="${esc(x.tr.id)}">${rtOf(x.tr).label.toUpperCase()}${x.tr.title ? ": " + esc(x.tr.title) : ""}</button>` : "";
      return `<div class="trip${hol ? " hol" : ""}" data-trid="${esc(x.tr.id)}" style="--tc:${rtOf(x.tr).c};top:${(s1 - HOUR_START * 60) / 60 * PPH}px;height:${(x.e - s1) / 60 * PPH + (x.e >= HOUR_END * 60 - 1 ? EXTRA : 0)}px">${lab}</div>`;
    }).join("");
    return `<div class="g-col ${work ? "" : "off"}${d === S.cursor && !cont ? " is-selected" : ""}${cont && dow(d) === 0 ? " wkstart" : ""}" data-date="${d}" style="height:${H + EXTRA}px">${off}${trips}${laid.filter((o) => !merged.has(o.key)).map(
      (o) => evHTML(
        o,
        o.status !== "cancelada" && overlaps(
          o,
          active.filter((x) => x.id !== o.id)
        ).length > 0
      )
    ).join("")}${bblk}${revHTML}${dayFoldHTML(d)}${now}</div>`;
  }).join("");
  const spans = big.map((r) => {
    const ess = r.occs.map(effStatus);
    const same = ess.every((x) => x === ess[0]);
    return evHTML(r.occs[0], false, {
      i: r.start,
      k: r.occs.length,
      n,
      first: r.occs[0].date,
      last: r.occs[r.occs.length - 1].date,
      es: same ? ess[0] : "planejada"
    });
  }).join("");
  const pcells = days.map((d) => peopleChips(d, "ad-chip", true));
  const allday = pcells.some(Boolean) ? `<div class="g-allday"><div class="g-gut">DATAS</div>${pcells.map((c) => `<div class="ad-cell">${c}</div>`).join("")}</div>` : "";
  return `<div class="g-scroll${cont ? " cont-x" : ""}"><div class="g-inner ${cont ? "cont" : n === 7 ? "n7" : ""}" style="--n:${n};--pph:${PPH}px${cont && S.weekColW ? `;--colw:${S.weekColW}px` : ""}"><div class="g-top">${head}${allday}</div><div class="g-body"><div class="g-hours" style="height:${H}px">${hours}</div>${cols}<div class="g-span" style="height:${H}px">${spans}</div></div></div></div>`;
}
export function yearHTML() {
  const Y = parse(S.cursor).getFullYear();
  const t = todayY();
  const counts = {};
  for (const o of visible(expand(`${Y}-01-01`, `${Y}-12-31`))) {
    if (o.status !== "reagendada" && o.status !== "cancelada") counts[o.date] = (counts[o.date] || 0) + 1;
  }
  const months = MONTHS_EN.map((name, m) => {
    const first = ymd(new Date(Y, m, 1));
    const start = weekStart(first);
    let cells = "";
    for (let i = 0; i < 42; i++) {
      const d = addY(start, i);
      const dd = parse(d);
      if (dd.getMonth() !== m) {
        cells += "<i></i>";
        continue;
      }
      const n = counts[d] || 0;
      const lv = n >= 4 ? "l3" : n >= 2 ? "l2" : n ? "l1" : "";
      cells += `<button data-goto="${d}" class="${lv} ${d === t ? "today" : ""} ${tripSegs(d).length ? "trip-day" : ""} ${holSegs(d).length ? "hol-day" : ""}"${tripSegs(d).length ? ` style="--tc:${rtOf(tripSegs(d)[0].tr).c}"` : ""} aria-label="${fmtDL(d)}: ${n} ${plural(n, "atividade", "atividades")}" title="${n ? n + " " + plural(n, "atividade", "atividades") : ""}">${dd.getDate()}</button>`;
    }
    return `<div><button class="y-h" data-gomonth="${first}">${name}</button><div class="y-grid">${["S", "M", "T", "W", "T", "F", "S"].map((w) => `<span>${w}</span>`).join("")}${cells}</div></div>`;
  }).join("");
  return `<div class="year-wrap"><div class="year">${months}</div><div class="y-legend"><span><i style="background:color-mix(in srgb,var(--accent) 18%,transparent)"></i>1 atividade</span><span><i style="background:color-mix(in srgb,var(--accent) 36%,transparent)"></i>2 a 3</span><span><i style="background:color-mix(in srgb,var(--accent) 60%,transparent)"></i>4 ou mais</span><span>Clique num dia para abrir, ou no nome do mês.</span></div></div>`;
}
export function monthHTML() {
  const c = parse(S.cursor);
  const first = ymd(new Date(c.getFullYear(), c.getMonth(), 1));
  const start = weekStart(first);
  const t = todayY();
  const days = Array.from({ length: 42 }, (_, i) => addY(start, i));
  const by = {};
  for (const o of visible(withSubs(expand(days[0], days[41]), days[0], days[41])).filter((o2) => o2.status !== "reagendada")) {
    (by[o.date] = by[o.date] || []).push(o);
  }
  const cells = days.map((d) => {
    const l = (by[d] || []).slice().sort((a, b) => (b.item.rotina ? 1 : 0) - (a.item.rotina ? 1 : 0));
    const chips = l.slice(0, 3).map(
      (o) => `<div class="chip${S.msel.has(o.key) ? " is-msel" : ""} st-${effStatus(o)}" ${tooltipAttr(o)} data-key="${esc(
        o.key
      )}" tabindex="0" role="button" style="--c:${safeColor(colorOf(o.item))}"><i></i><span class="chip-t">${vnumHTML(o)}${esc(
        occTitle(o)
      )}</span>${o.isSub ? "" : markIcons(o.item, o.key)}</div>`
    ).join("");
    const tsegs = tripSegs(d);
    const tr0 = tsegs[0] && tsegs[0].tr;
    const hs = holSegs(d);
    const ho0 = hs[0] && hs[0].tr;
    const tlab = (ho0 && (ho0.hday || ho0.date) === d ? `<button class="m-trip hol" data-travel="${esc(ho0.id)}" data-tooltip-travel="${esc(ho0.id)}">FERIADO${ho0.title ? ": " + esc(ho0.title) : ""}</button>` : "") + (tr0 && (Array.isArray(tr0.slots) && tr0.slots.length ? tsegs.some((x) => x.tr === tr0 && !rsvGlued(x, d)) : trTagDay(tr0, d)) ? `<button class="m-trip" style="background:${rtOf(tr0).l}" data-travel="${esc(tr0.id)}" data-tooltip-travel="${esc(tr0.id)}">${rtOf(tr0).label.toUpperCase()}${tr0.title ? ": " + esc(tr0.title) : ""}</button>` : "");
    return `<div class="m-cell ${parse(d).getMonth() !== c.getMonth() ? "out" : ""} ${d === t ? "today" : ""} ${tr0 ? "trip-day" : ""} ${ho0 ? "hol-day" : ""}"${tr0 ? ` style="--tc:${rtOf(tr0).c}"` : ""} data-date="${d}"><button class="m-num" data-goto="${d}">${parse(d).getDate()}</button>${tlab}${peopleChips(
      d,
      "m-pchip"
    )}${chips}${l.length > 3 ? `<button class="m-more" data-goto="${d}">+${l.length - 3} mais</button>` : ""}</div>`;
  }).join("");
  return `<div class="month"><div class="m-head">${WD_EN.map(
    (w) => `<span><b class="full">${w}</b><b class="short">${w.slice(0, 3)}</b></span>`
  ).join("")}</div><div class="m-grid">${cells}</div></div>`;
}
export function normTxt(x) {
  return String(x || "").replace(/<[^>]+>/g, " ").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}
export function levLim(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let pp = null;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = cur[0];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (pp && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) cur[j] = Math.min(cur[j], pp[j - 2] + 1);
      if (cur[j] < best) best = cur[j];
    }
    if (best > max) return max + 1;
    pp = prev;
    prev = cur;
  }
  return prev[b.length];
}
export function fuzzyHas(text, q, exactOnly) {
  const Q = normTxt(q).trim();
  if (!Q) return true;
  const T = normTxt(text);
  if (T.includes(Q)) return true;
  if (exactOnly) return Q.split(/[^a-z0-9]+/).filter(Boolean).every((tok) => T.includes(tok));
  const words = T.split(/[^a-z0-9]+/).filter(Boolean);
  return Q.split(/[^a-z0-9]+/).filter(Boolean).every((tok) => {
    if (T.includes(tok)) return true;
    const tol = tok.length >= 7 ? 2 : tok.length >= 4 ? 1 : 0;
    if (!tol) return false;
    return words.some((w) => {
      if (levLim(w, tok, tol) <= tol) return true;
      if (w.length > tok.length) {
        for (let L = Math.max(1, tok.length - tol); L <= Math.min(w.length, tok.length + tol); L++) if (levLim(w.slice(0, L), tok, tol) <= tol) return true;
      }
      return false;
    });
  });
}
export function matchQ(o, q, exactOnly) {
  if (!q) return true;
  const it = o.item;
  return fuzzyHas([
    it.title,
    it.notes,
    cat(it.category).name,
    ...(it.links || []).map((l) => l.label + " " + l.url),
    ...(it.files || []).map((f) => f.name),
    ...(it.subtasks || []).map((x) => x.text)
  ].join(" \n "), q, exactOnly);
}
export let LKINDS = [["tudo", "Tudo (qualquer agendamento)"], ["atividades", "Atividades"], ["viagem", "Viagens"], ["ferias", "Férias"], ["reservado", "Reservados"], ["feriado", "Feriados"], ["projetos", "Projetos"], ["escala", "Escala de pregação"], ["aniversario", "Aniversários"], ["profissional", "Dias profissionais"], ["metas", "Metas"], ["estudos", "Estudos"], ["revisoes", "Painel de estudos e revisões"], ["visitas", "Visitas pastorais"], ["semana", "Dias da semana"]];
export let PDF_BTN = `<button type="button" class="btn btn-sm lpdf-btn" data-act="list-pdf" title="Gerar PDF desta lista">${"PDF"}</button>`;
export function viewSeg() {
  return `<div class="seg lview-seg" role="group" aria-label="Visualizar"><button type="button" data-lwdview="lista" aria-pressed="${S.listView !== "grade"}">Lista</button><button type="button" data-lwdview="grade" aria-pressed="${S.listView === "grade"}">Grade</button></div>`;
}
export function planStatus(it) {
  if (!it) return null;
  const isStudy = !!(it.study && Array.isArray(it.study.revs));
  const planned = it.goal && it.goal.enabled && Array.isArray(it.goal.dates) && it.goal.dates.length;
  if (!isStudy && !planned) return null;
  const ses = planned ? it.goal.dates : it.recur && it.recur.freq === "custom" && Array.isArray(it.recur.dates) ? it.recur.dates : [it.date];
  const ov = it.overrides || {};
  const live = ses.filter((x) => !(ov[x] && ov[x].deleted));
  const isDone = (x) => isRec(it) ? !!(ov[x] && ov[x].status === "concluida") : it.status === "concluida";
  const t = todayY();
  const done = live.filter(isDone).length;
  const past = live.filter((x) => x < t).length;
  const upto = live.filter((x) => x <= t).length;
  const missed = live.filter((x) => x < t && !isDone(x)).length;
  let state = "dia", diff = 0;
  if (done < past) {
    state = "atrasado";
    diff = past - done;
  } else if (done > upto) {
    state = "adiantado";
    diff = done - upto;
  }
  let revLate = 0, revToday = 0, revDone = 0, revDueN = 0;
  if (isStudy) {
    const dn = it.study.done || {};
    live.forEach((s0) => it.study.revs.forEach((r, ri) => {
      const dd = revDue(it, s0, ri).date;
      const ok = (dn[s0] || []).includes(ri);
      if (dd <= t) revDueN++;
      if (ok) revDone++;
      else if (dd < t) revLate++;
      else if (dd === t) revToday++;
    }));
  }
  return { isStudy, total: live.length, done, past, upto, missed, state, diff, revLate, revToday, revDone, revDue: revDueN };
}
export function planStatusHTML(it) {
  const p = planStatus(it);
  if (!p) return "";
  const lab = p.state === "atrasado" ? `Atrasado · ${p.diff} ${plural(p.diff, "sessão", "sessões")}` : p.state === "adiantado" ? `Adiantado · +${p.diff}` : "Em dia";
  const rv = p.isStudy ? p.revLate ? `<span class="ps-pill ps-atrasado">Revisões atrasadas · ${p.revLate}</span>` : p.revToday ? `<span class="ps-pill ps-hoje">Revisões para hoje · ${p.revToday}</span>` : p.revDue ? `<span class="ps-pill ps-dia">Revisões em dia</span>` : "" : "";
  return `<div class="plan-status"><span class="ps-pill ps-${p.state}">${lab}</span>${rv}<span class="ps-txt">${p.isStudy ? "Estudo" : "Meta"}: ${p.done} de ${p.total} feitas · ${p.upto} ${plural(p.upto, "programada", "programadas")} até hoje${p.isStudy && p.revDue ? ` · revisões ${p.revDone}/${p.revDue}` : ""}</span></div>`;
}
export function studySessionHTML(it, s0) {
  const st = it && it.study;
  if (!st || !Array.isArray(st.revs) || !st.revs.length) return "";
  const done = st.done && st.done[s0] || [];
  const topic = st.topics && st.topics[s0] || "";
  const t = todayY();
  const qs = st.qs && Array.isArray(st.qs[s0]) ? st.qs[s0] : [];
  return `<section class="ed-sec"><h3 class="ed-h">Estudo de ${fmtDW(s0)}</h3>
    <label class="field" for="ed-st-topic">O que foi estudado neste dia<input class="inp" id="ed-st-topic" data-st-id="${esc(it.id)}" data-st-s0="${s0}" value="${esc(topic)}" placeholder="Ex.: Daniel 9 — as 70 semanas" maxlength="140" ${S.readOnly ? "readonly" : ""}></label>
    <div class="field st-qs-f">Perguntas de autoteste <span class="muted small">(aparecem na hora de revisar, com a resposta escondida)</span><div class="st-qs" id="ed-st-qs" data-st-id="${esc(it.id)}" data-st-s0="${s0}">${studyQsRows(qs)}</div></div>
    <div class="st-sum" id="ed-st-sum">${esc(revSummaryTxt(it, s0))}</div>
    <div class="st-revs" id="ed-st-revs">${st.revs.map((r, ri) => {
      const dd = revDue(it, s0, ri).date;
      const ok = done.includes(ri);
      const stt = revState(it, s0, ri, t);
      const rt = st.rate && st.rate[s0 + "|" + ri];
      return `<div class="st-rv${ok ? " ok" : ""}"><button type="button" class="st-rv-sq ${stt}${ok ? " on" : ""}" data-revdone="${esc(it.id)}|${s0}|${ri}" role="checkbox" aria-checked="${ok}" title="${ok ? "Desmarcar" : "Marcar como revisado"}">${ok ? ic("check", 11) : ""}</button><b>${esc(r.label)}</b><span class="st-w st-w-${stt}">${stt === "on" ? "feita" : stt === "late" ? "atrasada" : stt === "today" ? "hoje" : "a fazer"}</span><span class="num${dd < t && !ok ? " late" : ""}">${ok && st.doneAt && st.doneAt[s0 + "|" + ri] ? fmtDW(st.doneAt[s0 + "|" + ri]) : fmtDW(dd)}</span><span class="muted small">${ok && rt ? `<b class="rt rt-${rt}">${RATES[rt]}</b>` : ""}</span></div>`;
    }).join("")}</div>
  </section>`;
}
export function studyQsRows(qs) {
  const ro = S.readOnly ? "readonly" : "";
  return qs.map((x, i) => `<div class="st-q"><input class="inp" data-stq-q="${i}" value="${esc(x.q || "")}" placeholder="Pergunta" maxlength="200" ${ro}><input class="inp" data-stq-a="${i}" value="${esc(x.a || "")}" placeholder="Resposta" maxlength="300" ${ro}>${S.readOnly ? "" : `<button type="button" class="sh" data-stq-del="${i}" aria-label="Remover pergunta">✕</button>`}</div>`).join("") + (S.readOnly ? "" : `<button type="button" class="btn btn-sm" data-stq-add>+ Adicionar pergunta</button>`);
}
export function readStudyQs(box) {
  return [...box.querySelectorAll(".st-q")].map((r) => ({ q: (r.querySelector("[data-stq-q]") || {}).value?.trim() || "", a: (r.querySelector("[data-stq-a]") || {}).value?.trim() || "" }));
}
export function setStudyQs(id, s0, rows) {
  const it0 = S.items.get(id);
  if (!it0 || !it0.study || S.readOnly) return;
  const cur = JSON.stringify(it0.study.qs && it0.study.qs[s0] || []);
  if (cur === JSON.stringify(rows)) return;
  const it = clone(it0);
  it.study.qs = { ...it.study.qs || {}, [s0]: rows };
  putItem(it);
}
export function setStudyTopic(id, s0, txt) {
  const it0 = S.items.get(id);
  if (!it0 || !it0.study || S.readOnly) return;
  const cur = it0.study.topics && it0.study.topics[s0] || "";
  if (cur === txt) return;
  const it = clone(it0);
  it.study.topics = { ...it.study.topics || {}, [s0]: txt };
  if (!txt) delete it.study.topics[s0];
  putItem(it);
}
export let RATES = { facil: "Fácil", medio: "Médio", dificil: "Difícil" };
export function toggleRevDone(id, s0, ri, rate) {
  const it0 = S.items.get(id);
  if (!it0 || !it0.study || S.readOnly) return;
  const it = clone(it0);
  it.study.done = it.study.done || {};
  const arr = new Set(it.study.done[s0] || []);
  const k = s0 + "|" + ri;
  it.study.doneAt = { ...it.study.doneAt || {} };
  it.study.rate = { ...it.study.rate || {} };
  if (arr.has(ri) && !rate) {
    arr.delete(ri);
    delete it.study.doneAt[k];
    delete it.study.rate[k];
  } else {
    arr.add(ri);
    it.study.doneAt[k] = todayY();
    it.study.rate[k] = RATES[rate] ? rate : "medio";
  }
  it.study.done[s0] = [...arr].sort((a, b) => a - b);
  const r = it.study.revs[ri];
  it.history = [...it.history || [], { at: Date.now(), text: `${r ? r.label : "Revisão"} do estudo de ${fmtD(s0)} ${arr.has(ri) ? `feita (${RATES[it.study.rate[k]]})` : "desmarcada"}` }].slice(-30);
  REV_PLAN = null;
  putItem(it);
}
export let REV_PLAN = null;
export function studySessions(it) {
  const ses = it.recur && it.recur.freq === "custom" && Array.isArray(it.recur.dates) ? it.recur.dates : [it.date];
  const ov = it.overrides || {};
  return ses.filter((s0) => validY(s0) && !(ov[s0] && ov[s0].deleted));
}
export function isStudyIt(it) {
  return !!(it && it.study && Array.isArray(it.study.revs) && it.study.revs.length);
}
export function revIsDone(it, s0, ri) {
  const st = it.study;
  return !!(st.done && (st.done[s0] || []).includes(ri));
}
export function revGap(st, ri) {
  return ri === 0 ? Math.max(1, +st.revs[0].days || 1) : Math.max(1, (+st.revs[ri].days || 0) - (+st.revs[ri - 1].days || 0));
}
export function revDueRaw(it, s0, ri, t) {
  const st = it.study;
  const mv = st.revMoves && st.revMoves[s0 + "|" + ri];
  if (mv && validY(mv.date)) return { date: mv.date, start: mv.start || "", moved: true };
  let base = s0, rate = null;
  if (ri > 0) {
    const pk = s0 + "|" + (ri - 1);
    rate = st.rate && st.rate[pk] || null;
    if (revIsDone(it, s0, ri - 1)) base = st.doneAt && validY(st.doneAt[pk]) ? st.doneAt[pk] : revDueRaw(it, s0, ri - 1, t).date;
    else {
      const pd = revDueRaw(it, s0, ri - 1, t).date;
      base = pd < t ? t : pd;
    }
  }
  let gap = revGap(st, ri);
  if (rate === "dificil") gap = 1;
  else if (rate === "facil") gap = Math.max(gap + 1, Math.round(gap * 1.5));
  return { date: addY(base, gap), start: "" };
}
export function revPlan() {
  const t = todayY();
  if (REV_PLAN && REV_PLAN.t === t) return REV_PLAN;
  const lim = +ST().revPerDay || 0;
  const map = /* @__PURE__ */ new Map();
  const pend = [];
  const count = {};
  for (const it of S.items.values()) {
    if (!isStudyIt(it)) continue;
    for (const s0 of studySessions(it)) {
      it.study.revs.forEach((r, ri) => {
        const d = revDueRaw(it, s0, ri, t);
        const k = it.id + "|" + s0 + "|" + ri;
        map.set(k, d);
        if (!lim || d.date < t) return;
        if (!revIsDone(it, s0, ri) && !d.moved) pend.push({ k, it, s0, ri, d });
        else count[d.date] = (count[d.date] || 0) + 1;
      });
    }
  }
  if (lim) {
    pend.sort((a, b) => a.d.date < b.d.date ? -1 : a.d.date > b.d.date ? 1 : a.ri - b.ri);
    for (const x of pend) {
      let day = x.d.date;
      if (x.ri > 0) {
        const prev = map.get(x.it.id + "|" + x.s0 + "|" + (x.ri - 1));
        if (prev && prev.date >= day) day = addY(prev.date, 1);
      }
      let g = 0;
      while ((count[day] || 0) >= lim && g++ < 500) day = addY(day, 1);
      count[day] = (count[day] || 0) + 1;
      if (day !== x.d.date) map.set(x.k, { date: day, start: "", spread: true });
    }
  }
  REV_PLAN = { t, map };
  return REV_PLAN;
}
export function revDue(it, s0, ri) {
  if (!isStudyIt(it) || !it.study.revs[ri]) return { date: s0, start: "" };
  return revPlan().map.get(it.id + "|" + s0 + "|" + ri) || revDueRaw(it, s0, ri, todayY());
}
export function revState(it, s0, ri, t) {
  if (revIsDone(it, s0, ri)) return "on";
  const d = revDue(it, s0, ri).date;
  return d < t ? "late" : d === t ? "today" : "fut";
}
export function revSummary(it, s0) {
  const t = todayY();
  const n = it.study.revs.length;
  let done = 0, next = null;
  it.study.revs.forEach((r, ri) => {
    if (revIsDone(it, s0, ri)) done++;
    else if (!next) next = { ri, date: revDue(it, s0, ri).date };
  });
  return { n, done, next, late: !!(next && next.date < t), t };
}
export function revSummaryTxt(it, s0) {
  const x = revSummary(it, s0);
  return `${x.done}/${x.n} ${plural(x.done, "feita", "feitas")}` + (x.next ? ` · ${x.late ? "atrasada desde" : "próxima:"} ${fmtDW(x.next.date)}` : " · concluído");
}
export function revVisible(id) {
  return ST().showRevs !== false ? !S.revHide.has(id) : S.revShow.has(id);
}
export function toggleRevVis(id) {
  const set = ST().showRevs !== false ? S.revHide : S.revShow;
  if (set.has(id)) set.delete(id);
  else set.add(id);
}
export function closeRevRate() {
  document.querySelectorAll(".rv-rate").forEach((x) => x.remove());
  document.removeEventListener("pointerdown", rvRateOut, true);
  document.removeEventListener("keydown", rvRateEsc, true);
}
export function rvRateOut(e) {
  if (!e.target.closest(".rv-rate")) closeRevRate();
}
export function rvRateEsc(e) {
  if (e.key === "Escape") {
    e.stopPropagation();
    e.preventDefault();
    closeRevRate();
  }
}
export function askRevRate(anchor, id, s0, ri, after) {
  const it = S.items.get(id);
  if (!it || !isStudyIt(it) || S.readOnly) return;
  closeRevRate();
  if (revIsDone(it, s0, ri)) {
    toggleRevDone(id, s0, ri);
    after && after();
    return;
  }
  const pop = document.createElement("div");
  pop.className = "rv-rate";
  pop.innerHTML = `<span>Como foi a ${esc(it.study.revs[ri].label || "revisão")}?</span><div><button type="button" data-r="facil" class="r-facil">Fácil</button><button type="button" data-r="medio" class="r-medio">Médio</button><button type="button" data-r="dificil" class="r-dificil">Difícil</button></div>`;
  document.body.appendChild(pop);
  const r = anchor.getBoundingClientRect();
  const w = pop.offsetWidth, h = pop.offsetHeight;
  pop.style.left = Math.min(window.innerWidth - w - 8, Math.max(8, r.left - 6)) + "px";
  pop.style.top = (r.bottom + h + 8 > window.innerHeight ? Math.max(8, r.top - h - 6) : r.bottom + 6) + "px";
  pop.addEventListener("click", (e) => {
    e.stopPropagation();
    const b = e.target.closest("[data-r]");
    if (!b) return;
    closeRevRate();
    toggleRevDone(id, s0, ri, b.dataset.r);
    toast(b.dataset.r === "dificil" ? "Revisão feita. Como foi difícil, a próxima vem já amanhã." : b.dataset.r === "facil" ? "Revisão feita. Como foi fácil, a próxima ficou mais espaçada." : "Revisão feita.");
    after && after();
  });
  setTimeout(() => {
    document.addEventListener("pointerdown", rvRateOut, true);
    document.addEventListener("keydown", rvRateEsc, true);
  }, 0);
}
export function moveRev(id, s0, ri, date, start) {
  const it0 = S.items.get(id);
  if (!it0 || !it0.study || S.readOnly) return;
  const it = clone(it0);
  it.study.revMoves = { ...it.study.revMoves || {}, [s0 + "|" + ri]: { date, start } };
  const r = it.study.revs[ri];
  it.history = [...it.history || [], { at: Date.now(), text: `${r ? r.label : "Revisão"} do estudo de ${fmtD(s0)} movida para ${fmtDW(date)} ${fmtH(start)}` }].slice(-30);
  putItem(it);
}
{
  let rd = null;
  document.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || S.readOnly) return;
    const b = e.target.closest(".rev-bal[data-revmv]");
    if (!b || e.target.closest("[data-revdone]")) return;
    rd = { b, x0: e.clientX, y0: e.clientY, moved: false };
    b.setPointerCapture && b.setPointerCapture(e.pointerId);
  }, true);
  document.addEventListener("pointermove", (e) => {
    if (!rd) return;
    const dx = e.clientX - rd.x0, dy = e.clientY - rd.y0;
    if (!rd.moved && Math.hypot(dx, dy) < 6) return;
    rd.moved = true;
    rd.b.classList.add("dragging");
    rd.b.style.transform = `translate(${dx}px, ${dy}px)`;
    rd.b.style.pointerEvents = "none";
    const col = colAtX(e.clientX);
    $$(".g-col.rev-drop").forEach((c) => c !== col && c.classList.remove("rev-drop"));
    if (col) col.classList.add("rev-drop");
  }, true);
  document.addEventListener("pointerup", (e) => {
    if (!rd) return;
    const r = rd;
    rd = null;
    $$(".g-col.rev-drop").forEach((c) => c.classList.remove("rev-drop"));
    if (!r.moved) return;
    S.suppressRevClick = Date.now();
    const col = colAtX(e.clientX);
    if (!col) {
      render();
      return;
    }
    const m = quarterAt(col, e.clientY - (r.y0 - r.b.getBoundingClientRect().top + 0) + (e.clientY - r.y0) * 0);
    const [id, s0, ri] = r.b.dataset.revmv.split("|");
    const st = fromMin(quarterAt(col, e.clientY));
    moveRev(id, s0, +ri, col.dataset.date, st);
    render();
    toast(`Revisão movida para ${fmtDW(col.dataset.date)}, ${fmtH(st)}. Arraste de novo se quiser mudar.`);
    void m;
  }, true);
}
export function lateRevs(today) {
  const out = [];
  for (const it of S.items.values()) {
    const st = it.study;
    if (!st || !Array.isArray(st.revs) || !st.revs.length) continue;
    const ses = it.recur && it.recur.freq === "custom" && Array.isArray(it.recur.dates) ? it.recur.dates : [it.date];
    const ov = it.overrides || {};
    ses.forEach((s0) => {
      if (!validY(s0) || ov[s0] && ov[s0].deleted) return;
      st.revs.forEach((r, ri) => {
        const due = revDue(it, s0, ri);
        if (!(due.date < today)) return;
        if (st.done && (st.done[s0] || []).includes(ri)) return;
        out.push({ it, s0, r, ri, due: due.date, topic: st.topics && st.topics[s0] || "" });
      });
    });
  }
  return out.sort((a, b) => a.due < b.due ? -1 : a.due > b.due ? 1 : 0);
}
export function lateRevsHTML(today) {
  const all = lateRevs(today);
  if (!all.length) return "";
  const show = all.slice(0, 8);
  return `<button type="button" class="rv-late-h" data-act="rev-panel" title="Abrir Revisar hoje">${all.length === 1 ? "REVISÃO ATRASADA" : "REVISÕES ATRASADAS"} <span class="num">${all.length}</span></button>` + show.map((x) => {
    const tema = x.topic || x.it.title || "Estudo";
    const lbl = `${String(x.r.label || "Revisão").replace(/revis[aã]o/i, "Rev.")} · ${tema}`;
    return `<button class="trow rv-late" data-jump="${esc(isRec(x.it) ? x.it.id + "@" + x.s0 : x.it.id)}" data-jdate="${x.s0}" data-jstart="${x.it.start || ""}" title="${esc(`ATRASADA desde ${fmtDW(x.due)}: ${x.r.label} de “${tema}” (estudo de ${fmtDW(x.s0)}). Clique no quadrado para marcar como feita, ou no texto para ir ao estudo.`)}"><span class="rv-late-sq" data-revdone="${esc(x.it.id)}|${x.s0}|${x.ri}" role="checkbox" aria-checked="false" aria-label="Marcar como feita"></span><span>${esc(lbl.toLocaleUpperCase("pt-BR"))}</span></button>`;
  }).join("") + (all.length > show.length ? `<p class="muted small rv-late-more">+ ${all.length - show.length} ${plural(all.length - show.length, "revisão atrasada", "revisões atrasadas")}</p>` : "");
}
export function rvEntry(it, s0, r, ri) {
  return { it, s0, r, ri, topic: it.study.topics && it.study.topics[s0] || "", due: revDue(it, s0, ri).date };
}
export function revQueue(t) {
  const late = lateRevs(t);
  const today = [], doneToday = [];
  for (const it of S.items.values()) {
    if (!isStudyIt(it)) continue;
    for (const s0 of studySessions(it)) {
      it.study.revs.forEach((r, ri) => {
        if (revIsDone(it, s0, ri)) {
          if (it.study.doneAt && it.study.doneAt[s0 + "|" + ri] === t) doneToday.push(rvEntry(it, s0, r, ri));
        } else if (revDue(it, s0, ri).date === t) today.push(rvEntry(it, s0, r, ri));
      });
    }
  }
  return { late, today, doneToday };
}
export function revPendingCount() {
  const t = todayY();
  const q = revQueue(t);
  return q.late.length + q.today.length;
}
export function hasStudies() {
  for (const it of S.items.values()) if (isStudyIt(it)) return true;
  return false;
}
export function rqCardHTML(x, kind, t) {
  const st = x.it.study;
  const k = x.s0 + "|" + x.ri;
  const tema = x.it.title.replace(/^estudo:\s*/i, "") || "Estudo";
  const qs = st.qs && Array.isArray(st.qs[x.s0]) ? st.qs[x.s0].filter((q) => q.q) : [];
  const ids = `${esc(x.it.id)}|${x.s0}|${x.ri}`;
  const rt = st.rate && st.rate[k];
  const tag = kind === "late" ? `<span class="rq-tag late">ATRASADA · desde ${fmtDW(x.due)}</span>` : kind === "today" ? `<span class="rq-tag today">HOJE</span>` : kind === "fut" ? `<span class="rq-tag fut">PREVISTA · ${fmtDW(x.due)}</span>` : `<span class="rq-tag done">FEITA${rt ? " · " + RATES[rt].toUpperCase() : ""}</span>`;
  const jkey = isRec(x.it) ? x.it.id + "@" + x.s0 : x.it.id;
  return `<div class="rq-card ${kind}" style="--c:${safeColor(colorOf(x.it))}">
    <div class="rq-h">${tag}<b>${esc(x.r.label || "Revisão")}</b><span class="rq-tema">${esc(tema)}</span></div>
    ${x.topic ? `<div class="rq-topic">${esc(x.topic)}</div>` : ""}
    <div class="rq-meta muted small">Estudo de ${fmtDW(x.s0)} · ${esc(revSummaryTxt(x.it, x.s0))}</div>
    ${qs.length && kind !== "done" ? `<ol class="rq-qs">${qs.map((q, i) => `<li><span class="rq-q">${esc(q.q)}</span>${q.a ? `<button type="button" class="rq-ans-b" data-rq-ans="${i}">Mostrar resposta</button><div class="rq-a" hidden>${esc(q.a)}</div>` : ""}</li>`).join("")}</ol>` : ""}
    <div class="rq-act">${kind === "done" ? `<button type="button" class="btn btn-sm" data-rq-undo="${ids}">Desfazer</button>` : `<span class="muted small">Revisou? Como foi:</span><button type="button" class="btn btn-sm r-facil" data-rq-rate="${ids}|facil">Fácil</button><button type="button" class="btn btn-sm r-medio" data-rq-rate="${ids}|medio">Médio</button><button type="button" class="btn btn-sm r-dificil" data-rq-rate="${ids}|dificil">Difícil</button>`}<span class="sp"></span><button type="button" class="btn btn-sm" data-rq-go="${esc(jkey)}" data-rq-date="${x.s0}" data-rq-start="${esc(x.it.start || "")}">Ir ao estudo</button></div>
  </div>`;
}
export function revPanelBody() {
  const t = todayY();
  const q = revQueue(t);
  const n = q.late.length + q.today.length;
  const sec = (title, arr, kind) => arr.length ? `<h3 class="rq-sec">${title} <span class="num">${arr.length}</span></h3>` + arr.map((x) => rqCardHTML(x, kind, t)).join("") : "";
  return (n ? "" : `<div class="rq-empty">${q.doneToday.length ? "Tudo revisado por hoje. Muito bem!" : "Nenhuma revisão para hoje."}</div>`) + sec("Atrasadas", q.late, "late") + sec("Para hoje", q.today, "today") + sec("Feitas hoje", q.doneToday, "done");
}
export function bindRq(w, refresh) {
  w.addEventListener("click", (e) => {
    const an = e.target.closest("[data-rq-ans]");
    if (an) {
      const a = an.nextElementSibling;
      if (a) a.hidden = !a.hidden;
      an.textContent = a && !a.hidden ? "Esconder resposta" : "Mostrar resposta";
      return;
    }
    const rr = e.target.closest("[data-rq-rate]");
    if (rr) {
      const [id, s0, ri, rate] = rr.dataset.rqRate.split("|");
      toggleRevDone(id, s0, +ri, rate);
      toast(rate === "dificil" ? "Feita. Como foi difícil, a próxima vem já amanhã." : rate === "facil" ? "Feita. Como foi fácil, a próxima ficou mais espaçada." : "Revisão feita.");
      refresh();
      return;
    }
    const un = e.target.closest("[data-rq-undo]");
    if (un) {
      const [id, s0, ri] = un.dataset.rqUndo.split("|");
      toggleRevDone(id, s0, +ri);
      refresh();
      return;
    }
    const go = e.target.closest("[data-rq-go]");
    if (go) {
      closeModal(w);
      goToAgenda(go.dataset.rqDate, go.dataset.rqStart, { key: go.dataset.rqGo });
    }
  });
}
export function revDetailBody(id, s0, ri) {
  const it = S.items.get(id);
  if (!it || !isStudyIt(it) || !it.study.revs[ri]) return '<p class="muted">Revisão não encontrada.</p>';
  const st = revState(it, s0, ri, todayY());
  const x = rvEntry(it, s0, it.study.revs[ri], ri);
  return rqCardHTML(x, st === "on" ? "done" : st, todayY()).replace('class="rq-card', 'class="rq-card rq-big');
}
export function openRevDetail(id, s0, ri) {
  closeRevRate();
  const it = S.items.get(id);
  if (!it || !isStudyIt(it)) return;
  showModal(
    `<div class="m-h"><span class="dot" style="--c:#6366F1;width:14px;height:14px"></span><h2>${esc((it.study.revs[ri].label || "Revisão").toLocaleUpperCase("pt-BR"))} · ${esc(it.title.toLocaleUpperCase("pt-BR"))}</h2></div>
    <div class="m-b rq-body rq-det">${revDetailBody(id, s0, ri)}</div>
    <div class="m-f"><button class="btn btn-sm" data-act="study-dash">Painel de estudos</button><span class="sp"></span><button class="btn" data-close>Fechar</button></div>`,
    (w) => {
      bindRq(w, () => {
        const b = $(".rq-det", w);
        if (b) b.innerHTML = revDetailBody(id, s0, ri);
        render();
      });
      w.addEventListener("click", (e) => {
        if (e.target.closest('[data-act="study-dash"]')) {
          e.stopPropagation();
          closeModal(w);
          openStudyDash();
        }
      });
    },
    { cls: "md" }
  );
}
export function openRevPanel() {
  closeRevRate();
  const ttl = `Revisar hoje · ${fmtDL(todayY())}`.toLocaleUpperCase("pt-BR");
  showModal(
    `<div class="m-h"><span class="dot" style="--c:#8B5CF6;width:14px;height:14px"></span><h2>${esc(ttl)}</h2></div>
    <div class="m-b rq-body">${revPanelBody()}</div>
    <div class="m-f"><button class="btn btn-sm" data-rq-dash>Painel de estudos</button><span class="sp"></span><button class="btn" data-close>Fechar</button></div>`,
    (w) => {
      const refresh = () => {
        const b = $(".rq-body", w);
        if (b) b.innerHTML = revPanelBody();
        render();
      };
      bindRq(w, refresh);
      w.addEventListener("click", (e) => {
        if (e.target.closest("[data-rq-dash]")) {
          closeModal(w);
          openStudyDash();
        }
      });
    },
    { cls: "md" }
  );
}
export function studyDashBody() {
  const t = todayY();
  const ym = t.slice(0, 7);
  let doneMonth = 0, onTime = 0;
  const rows = [];
  for (const it of S.items.values()) {
    if (!isStudyIt(it)) continue;
    const st = it.study;
    for (const s0 of studySessions(it)) {
      st.revs.forEach((r, ri) => {
        const da = st.doneAt && st.doneAt[s0 + "|" + ri];
        if (revIsDone(it, s0, ri) && da && da.slice(0, 7) === ym) {
          doneMonth++;
          if (da <= revDue(it, s0, ri).date) onTime++;
        }
      });
      const sm = revSummary(it, s0);
      const state = !sm.next ? "concluido" : sm.next.date < t ? "atrasado" : sm.next.date === t ? "hoje" : "dia";
      rows.push({ it, s0, sm, state, topic: st.topics && st.topics[s0] || "" });
    }
  }
  const ord = { atrasado: 0, hoje: 1, dia: 2, concluido: 3 };
  rows.sort((a, b) => ord[a.state] - ord[b.state] || ((a.sm.next ? a.sm.next.date : "9") < (b.sm.next ? b.sm.next.date : "9") ? -1 : 1));
  const q = revQueue(t);
  const lab = { atrasado: "Atrasado", hoje: "Revisar hoje", dia: "Em dia", concluido: "Concluído" };
  const pct = doneMonth ? Math.round(onTime / doneMonth * 100) : 0;
  return `<div class="sd-stats"><div><b class="num">${doneMonth}</b><span>revisões feitas em ${MONTHS[+ym.slice(5) - 1].toLowerCase()}</span></div><div><b class="num">${doneMonth ? pct + "%" : "—"}</b><span>feitas no prazo</span></div><div class="${q.late.length ? "bad" : ""}"><b class="num">${q.late.length}</b><span>atrasadas agora</span></div><div><b class="num">${q.today.length}</b><span>para hoje</span></div></div>
  ${rows.length ? `<div class="sd-list">${rows.map((x) => {
    const tema = x.it.title.replace(/^estudo:\s*/i, "");
    const jkey = isRec(x.it) ? x.it.id + "@" + x.s0 : x.it.id;
    return `<button type="button" class="sd-row" data-rq-go="${esc(jkey)}" data-rq-date="${x.s0}" data-rq-start="${esc(x.it.start || "")}" style="--c:${safeColor(colorOf(x.it))}"><span class="sd-t"><b>${esc(x.topic || tema)}</b><small class="muted">${x.topic ? esc(tema) + " · " : ""}estudo de ${fmtDW(x.s0)}</small></span><span class="sd-bar"><i style="width:${Math.round(x.sm.done / x.sm.n * 100)}%"></i></span><span class="sd-n num">${x.sm.done}/${x.sm.n}</span><span class="sd-next num">${x.sm.next ? fmtDW(x.sm.next.date) : "—"}</span><span class="ps-pill sd-${x.state}">${lab[x.state]}</span></button>`;
  }).join("")}</div>` : '<p class="muted">Nenhum estudo com revisões ainda.</p>'}`;
}
export function openStudyDash() {
  showModal(
    `<div class="m-h"><span class="dot" style="--c:#8B5CF6;width:14px;height:14px"></span><h2>PAINEL DE ESTUDOS</h2></div>
    <div class="m-b">${studyDashBody()}</div>
    <div class="m-f"><button class="btn btn-sm" data-sd-rev>Revisar hoje</button><span class="sp"></span><button class="btn" data-close>Fechar</button></div>`,
    (w) => {
      w.addEventListener("click", (e) => {
        const go = e.target.closest("[data-rq-go]");
        if (go) {
          closeModal(w);
          goToAgenda(go.dataset.rqDate, go.dataset.rqStart, { key: go.dataset.rqGo });
          return;
        }
        if (e.target.closest("[data-sd-rev]")) {
          closeModal(w);
          openRevPanel();
        }
      });
    },
    { cls: "lg" }
  );
}
export function studyRevsOn(d) {
  const out = [];
  for (const it of S.items.values()) {
    const st = it.study;
    if (!st || !Array.isArray(st.revs) || !st.revs.length || !revVisible(it.id)) continue;
    const ses = it.recur && it.recur.freq === "custom" && Array.isArray(it.recur.dates) ? it.recur.dates : [it.date];
    const ov = it.overrides || {};
    ses.forEach((s0, si) => {
      if (ov[s0] && ov[s0].deleted) return;
      st.revs.forEach((r, ri) => {
        const due = revDue(it, s0, ri);
        if (due.date === d) out.push({ it, s0, si, r, ri, n: st.revs.length, done: !!(st.done && (st.done[s0] || []).includes(ri)), moved: !!(st.revMoves && st.revMoves[s0 + "|" + ri]), mvStart: due.start, late: false });
      });
    });
  }
  return out;
}
export function goToAgenda(date, start, target) {
  if (!validY(date)) return;
  S.customDays = [];
  S.tab = "agenda";
  S.view = "week";
  S.cursor = date;
  S.weekAnchor = null;
  S.weekBase = date;
  const m = validT(start) ? toMin(start) : 8 * 60;
  S.scroll = Math.max(0, (m - HOUR_START * 60) / 60 * PPH - 60);
  render();
  setTimeout(() => {
    let els = [];
    if (target.key) els = $$(".ev, .chip").filter((x) => x.dataset.key === target.key);
    else if (target.tr) els = $$(`.trip[data-trid="${CSS.escape(target.tr)}"]`).filter((x) => x.closest(".g-col") && x.closest(".g-col").dataset.date === date);
    else if (target.bday) els = $$(`.bday-blk[data-pday="${date}"]`);
    const sc = $(".g-scroll");
    if (sc && els[0]) {
      const r = els[0].getBoundingClientRect(), rs = sc.getBoundingClientRect();
      if (r.top < rs.top + 40 || r.bottom > rs.bottom) sc.scrollTop += r.top - rs.top - 80;
    }
    els.forEach((x) => {
      x.classList.remove("flash-hit");
      void x.offsetWidth;
      x.classList.add("flash-hit");
      setTimeout(() => x.classList.remove("flash-hit"), 3200);
    });
  }, 120);
}
export function listToPDF() {
  const wrap = $(".listwrap");
  if (!wrap) return;
  const kindSel = $("#lkind");
  const kindLabel = S.q ? `Pesquisa: “${S.q}”` : kindSel ? kindSel.options[kindSel.selectedIndex].text : "Lista";
  const extra = [...wrap.querySelectorAll(".filters select")].filter((x) => x.id !== "lkind").map((x) => x.options[x.selectedIndex].text).join(" · ");
  const body = wrap.cloneNode(true);
  body.querySelectorAll(".filters, .lrow-ed, script").forEach((x) => x.remove());
  body.querySelectorAll("button").forEach((b) => {
    const d = document.createElement("div");
    d.className = b.className;
    d.innerHTML = b.innerHTML;
    b.replaceWith(d);
  });
  body.querySelectorAll(".dot").forEach((x) => {
    const c = (x.getAttribute("style") || "").match(/--c:\s*([^;]+)/);
    if (c) x.style.background = c[1];
  });
  body.querySelectorAll("svg").forEach((x) => x.remove());
  const now = new Date();
  const title = `Agenda Inteligente — ${kindLabel}`;
  const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>${esc(title)}</title><style>
    @page { size: A4; margin: 14mm 12mm; }
    * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    body { font-family: -apple-system, "Helvetica Neue", Helvetica, Arial, sans-serif; color: #111; font-size: 11pt; }
    h1 { font-size: 15pt; margin: 0 0 2px; letter-spacing: .02em; text-transform: uppercase; }
    .sub { color: #555; font-size: 9.5pt; margin-bottom: 12px; }
    .lgroup { margin: 0 0 10px; break-inside: auto; }
    .lgroup h3 { font-size: 10.5pt; font-weight: 600; margin: 10px 0 4px; padding: 4px 8px; background: #1E3A8A; color: #fff; border-radius: 3px; }
    .lrow { display: grid; grid-template-columns: 28px 10px 150px 1fr auto; gap: 8px; align-items: center; padding: 4px 6px; border-bottom: 1px solid #ddd; break-inside: avoid; }
    .lrow b { font-weight: 400; }
    .lrow.is-free b { color: #15803D; }
    .lnum { color: #666; text-align: right; font-size: 9.5pt; }
    .dot { width: 9px; height: 9px; border-radius: 50%; display: inline-block; background: #888; }
    .muted, .small { color: #666; font-size: 9pt; }
    .pill, .ps-pill { font-size: 8.5pt; border: 1px solid #999; border-radius: 99px; padding: 1px 7px; white-space: nowrap; color: #111; background: none; }
    .ps-pill { margin-left: 6px; }
    .lrow-shade { background: #f3f4f6; }
    .lgrid { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 5px; margin-bottom: 6px; }
    .as-grid .lgroup { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 5px; }
    .as-grid .lgroup > h3 { grid-column: 1 / -1; }
    .as-grid .lrow { display: flex; flex-direction: column; align-items: flex-start; gap: 2px; border: 1px solid #9aa7c7; border-radius: 6px; padding: 5px 6px; min-height: 60px; background: #eef1f8; font-size: 9pt; position: relative; }
    .as-grid .lrow .dot { position: absolute; top: 6px; right: 6px; }
    .as-grid .lrow b { white-space: normal; }
    .ltile { min-width: 0; }
    .ltile { border: 1px solid #9aa7c7; border-radius: 6px; padding: 5px 6px; min-height: 60px; font-size: 8.5pt; break-inside: avoid; display: flex; flex-direction: column; gap: 2px; background: #eef1f8; }
    .ltile.is-free { border-color: #86c79b; background: #eaf6ee; }
    .lt-h { color: #555; font-size: 8.5pt; }
    .lt-free { color: #15803D; font-size: 10pt; }
    .lt-list { display: flex; flex-direction: column; gap: 1px; }
    .lt-list span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .lgroup h3.lg-m { text-transform: capitalize; background: #e5e9f5; color: #1E3A8A; }
    p { color: #555; }
  </style></head><body><h1>${esc(title)}</h1><div class="sub">${esc(extra)}${extra ? " · " : ""}gerado em ${now.toLocaleDateString("pt-BR")} às ${now.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}</div><div class="${esc(wrap.className)}">${body.innerHTML}</div></body></html>`;
  const fr = document.createElement("iframe");
  fr.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;";
  document.body.appendChild(fr);
  const doc = fr.contentDocument;
  doc.open();
  doc.write(html);
  doc.close();
  setTimeout(() => {
    try {
      fr.contentWindow.focus();
      fr.contentWindow.print();
    } catch {
      toast("Não foi possível abrir a impressão.", "warn");
    }
    setTimeout(() => fr.remove(), 6e4);
  }, 250);
  toast("Na janela de impressão, escolha “Salvar como PDF”.");
}
export function listKindHTML() {
  const kind = S.listKind;
  const t = todayY();
  const y = +t.slice(0, 4);
  const from = `${y - 1}-01-01`, to = `${y + 2}-12-31`;
  const sel = `<select class="inp" id="lkind" aria-label="O que listar">${LKINDS.map(([v, l]) => `<option value="${v}" ${v === kind ? "selected" : ""}>${l}</option>`).join("")}</select>`;
  let n = 0;
  let rows = [];
  let count = 0;
  if (["viagem", "ferias", "reservado", "feriado"].includes(kind)) {
    const list = [...S.travels.values()].filter((tr) => (kind === "feriado" ? tr.holiday : !tr.holiday && (tr.rtype || "viagem") === kind) && tr.endDate >= from && tr.date <= to).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
    count = list.length;
    const byYear = {};
    list.forEach((tr) => (byYear[tr.date.slice(0, 4)] = byYear[tr.date.slice(0, 4)] || []).push(tr));
    rows = Object.entries(byYear).map(([yy, trs]) => `<div class="lgroup"><h3>${yy}${+yy === y ? " · ano atual" : ""}</h3>${trs.map((tr) => {
      const R = tr.holiday ? { label: "Feriado", c: "#1E3A8A" } : rtOf(tr);
      const slots = Array.isArray(tr.slots) && tr.slots.length ? tr.slots : null;
      const when = tr.holiday ? `${fmtDW(tr.hday || tr.date)}${tr.date !== tr.endDate ? ` · sombreado ${fmtD(tr.date)} a ${fmtD(tr.endDate)}` : ""}` : slots ? `${slots.length} ${plural(slots.length, "dia", "dias")} · ${fmtD(tr.date)} a ${fmtD(tr.endDate)}` : tr.date === tr.endDate ? `${fmtDW(tr.date)} · ${fmtH(tr.start)}–${fmtH(tr.end)}` : `${fmtDW(tr.date)} ${fmtH(tr.start)} → ${fmtDW(tr.endDate)} ${fmtH(tr.end)}`;
      const st = tr.endDate < t ? "concluida" : tr.date <= t ? "pendente" : "planejada";
      const stl = tr.endDate < t ? "Passou" : tr.date <= t ? "Agora" : "Próximo";
      return `<button class="lrow lrow-k" data-jump-tr="${esc(tr.id)}" data-jdate="${tr.holiday ? tr.hday || tr.date : tr.date}" data-jstart="${tr.start}" data-tooltip-travel="${esc(tr.id)}"><span class="lnum num">${++n}.</span><span class="dot" style="--c:${R.c}"></span><span class="num muted small">${when}</span><b>${R.label.toUpperCase()}${tr.title ? ": " + esc(tr.title) : ""}</b><span class="pill p-${st}">${stl}</span><span class="lrow-ed" data-travel="${esc(tr.id)}" title="Abrir detalhes" aria-label="Abrir detalhes">${ic("edit", 14)}</span></button>`;
    }).join("")}</div>`).join("");
  } else if (kind === "projetos") {
    const list = [...S.items.values()].filter((it) => it.project).map((it) => ({ it, end: it.recur && it.recur.until || it.date })).filter((x) => x.end >= from && x.it.date <= to).sort((a, b) => a.it.date.localeCompare(b.it.date));
    count = list.length;
    const byYear = {};
    list.forEach((x) => (byYear[x.it.date.slice(0, 4)] = byYear[x.it.date.slice(0, 4)] || []).push(x));
    rows = Object.entries(byYear).map(([yy, xs]) => `<div class="lgroup"><h3>${yy}${+yy === y ? " · ano atual" : ""}</h3>${xs.map(({ it, end }) => {
      const ph = (it.project.phases || []).slice().sort((a, b) => String(a.start).localeCompare(String(b.start)));
      const nd = ph.filter((x) => x.done).length;
      const done = it.status === "concluida";
      const st = done ? "concluida" : end < t ? "pendente" : it.date <= t ? "pendente" : "planejada";
      const stl = done ? "Concluído" : end < t ? "Passou do prazo" : it.date <= t ? "Em andamento" : "Planejado";
      const pct = done ? 100 : ph.length ? Math.round(nd / ph.length * 100) : 0;
      const cat = (ST().categories || []).find((c) => c.id === it.category);
      const att = (it.files || []).length + (it.links || []).length;
      return `<button class="lrow lrow-k lrow-pj" data-jump="${esc(it.id + "@" + it.date)}" data-jdate="${it.date}" data-jstart="${it.start}"><span class="lnum num">${++n}.</span><span class="dot" style="--c:${safeColor(it.color || colorOf(it))}"></span><span class="num muted small">${fmtDW(it.date)} a ${fmtDW(end)} · ${diffDaysY(it.date, end) + 1} dias${cat ? " · " + esc(cat.name) : ""}${att ? ` · ${att} ${plural(att, "anexo", "anexos")}` : ""}</span><b>PROJETO: ${esc(it.title)}</b><span class="pill p-${st}">${stl}${ph.length ? ` · ${pct}%` : ""}</span>${ph.length ? `<span class="lpj-phs">${ph.map((x, i) => `<span class="lpj-ph${x.done ? " done" : ""}" style="--pc:${safeColor(x.color || PH_COLORS[i % PH_COLORS.length])}">${x.done ? "✓ " : ""}FASE ${i + 1}${x.name ? " - " + esc(x.name) : ""} <small>${fmtD(x.start)} a ${fmtD(x.end)}</small></span>`).join("")}</span>` : ""}<span class="lrow-ed" data-pjopen-l="${esc(it.id)}" title="Abrir projeto" aria-label="Abrir projeto">${ic("edit", 14)}</span></button>`;
    }).join("")}</div>`).join("");
  } else if (kind === "escala") {
    const occs = visible(expand(from, to)).filter((o) => !o.isSub && o.item.escala && o.status !== "cancelada" && o.status !== "reagendada");
    const trs = [...S.travels.values()].filter((tr) => tr.escala && tr.endDate >= from && tr.date <= to);
    const all = [...occs.map((o) => ({ d: o.date, h: o.start, o })), ...trs.map((tr) => ({ d: tr.date, h: "00:00", tr }))].sort((a, b) => (a.d + a.h).localeCompare(b.d + b.h));
    count = all.length;
    const MN = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
    const byM = {};
    all.forEach((x) => (byM[x.d.slice(0, 7)] = byM[x.d.slice(0, 7)] || []).push(x));
    rows = Object.entries(byM).map(([ym, xs]) => `<div class="lgroup"><h3 class="lg-m">${MN[+ym.slice(5) - 1]} ${ym.slice(0, 4)} <span class="muted small">${xs.length}</span></h3>${xs.map((x) => {
      if (x.tr) return `<button class="lrow lrow-k" data-jump-tr="${esc(x.tr.id)}" data-jdate="${x.tr.date}" data-jstart="00:00"><span class="lnum num">${++n}.</span><span class="dot" style="--c:#1E3A8A"></span><span class="num muted small">${fmtDW(x.tr.date)}${x.tr.endDate > x.tr.date ? " a " + fmtDW(x.tr.endDate) : ""} · dia inteiro</span><b>${esc(x.tr.title)}</b><span class="pill p-${x.tr.endDate < t ? "concluida" : "planejada"}">${x.tr.endDate < t ? "Passou" : "Próximo"}</span></button>`;
      const o = x.o, st = o.status === "concluida" ? "concluida" : o.date < t ? "pendente" : "planejada";
      return `<button class="lrow lrow-k" data-jump="${esc(o.key)}" data-jdate="${o.date}" data-jstart="${o.start}"><span class="lnum num">${++n}.</span><span class="dot" style="--c:${safeColor(colorOf(o.item))}"></span><span class="num muted small">${fmtDW(o.date)} · ${fmtH(o.start)}–${fmtH(o.end)}</span><b>${vnumHTML(o)}${esc(o.item.title)}</b><span class="pill p-${st}">${st === "concluida" ? "Feito" : st === "pendente" ? "Passou" : "Próximo"}</span></button>`;
    }).join("")}</div>`).join("");
  } else if (kind === "aniversario" || kind === "profissional") {
    const list = [...S.people.values()].filter((pe) => kind === "aniversario" ? pe.type === "aniversario" : pe.type !== "aniversario").sort((a, b) => +a.month - +b.month || +a.day - +b.day || a.name.localeCompare(b.name));
    count = list.length;
    const MN = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
    const byM = {};
    list.forEach((pe) => (byM[pe.month] = byM[pe.month] || []).push(pe));
    rows = Object.entries(byM).map(([m, ps]) => `<div class="lgroup"><h3 style="text-transform:capitalize">${MN[+m - 1]}</h3>${ps.map((pe) => {
      const d = `${y}-${pad(+pe.month)}-${pad(+pe.day)}`;
      const nm = kind === "aniversario" ? `ANIVERSARIANTE ${shortName(pe.name).toLocaleUpperCase("pt-BR")}` : `${esc(pe.role || (PTYPES[pe.type] ? PTYPES[pe.type].label : ""))} · ${esc(pe.name)}`;
      return `<button class="lrow lrow-k" data-jump-p="${esc(pe.type)}" data-jdate="${d}" data-jstart="05:15"><span class="lnum num">${++n}.</span><span class="dot" style="--c:${safeColor(cat(PTYPES[pe.type] ? PTYPES[pe.type].cat : "").color || "#999")}"></span><span class="num muted small">${pad(+pe.day)}/${pad(+pe.month)} · todo ano</span><b>${kind === "aniversario" ? esc(nm) : nm}</b><span class="pill">${(pe.files || []).length ? "com documento" : "&nbsp;"}</span></button>`;
    }).join("")}</div>`).join("");
  } else if (kind === "estudos") {
    const list = [...S.items.values()].filter((it) => it.study || it.category === "estudos" && /estudo/i.test(it.title)).sort((a, b) => a.date.localeCompare(b.date));
    count = 0;
    const t2 = todayY();
    rows = list.map((it) => {
      const ses = it.recur && it.recur.freq === "custom" && Array.isArray(it.recur.dates) ? it.recur.dates : [it.date];
      const ov = it.overrides || {};
      const ps = planStatus(it);
      const head = ps ? `<span class="ps-pill ps-${ps.state}">${ps.state === "atrasado" ? `Atrasado · ${ps.diff}` : ps.state === "adiantado" ? `Adiantado · +${ps.diff}` : "Em dia"}</span>` : "";
      return `<div class="lgroup"><h3>${esc(it.title)} ${head} <span class="muted small">${ps ? `${ps.done}/${ps.total} feitas${ps.isStudy && ps.revDue ? ` · revisões ${ps.revDone}/${ps.revDue}` : ""}` : ""}</span></h3>${ses.filter((x) => !(ov[x] && ov[x].deleted)).map((x) => {
        const isD = isRec(it) ? ov[x] && ov[x].status === "concluida" : it.status === "concluida";
        const st = isD ? "concluida" : x < t2 ? "pendente" : "planejada";
        const stl = isD ? "Feita" : x < t2 ? "Atrasada" : x === t2 ? "Hoje" : "Planejada";
        const topic = it.study && it.study.topics && it.study.topics[x] || "";
        const rvd = it.study && Array.isArray(it.study.revs) ? `${(it.study.done && it.study.done[x] || []).length}/${it.study.revs.length} rev.` : "";
        count++;
        return `<button class="lrow" data-jump="${esc(isRec(it) ? it.id + "@" + x : it.id)}" data-jdate="${x}" data-jstart="${it.start}"><span class="lnum num">${++n}.</span><span class="dot" style="--c:${safeColor(colorOf(it))}"></span><span class="num muted small">${fmtDW(x)} · ${fmtH(it.start)}</span><b>${topic ? esc(topic) : esc(it.title)}${rvd ? ` <span class="muted small">· ${rvd}</span>` : ""}</b><span class="pill p-${st}">${stl}</span></button>`;
      }).join("")}</div>`;
    }).join("");
  } else if (kind === "visitas") {
    const per = S.listVPer || "ano";
    const vf = per === "3m" ? weekStartY(addY(t, -92)) : per === "prox" ? weekStartY(t) : per === "tudo" ? from : `${y}-01-01`;
    const vt = per === "3m" ? addY(weekStartY(t), 6) : per === "prox" ? addY(t, 92) : per === "tudo" ? to : `${y}-12-31`;
    const fst = S.listVSt || "todas";
    const occs = expand(weekStartY(vf), addY(weekStartY(vt), 6)).filter((o) => !o.isSub && isVisit(o.item));
    const stOf = (o) => {
      const e = effStatus(o);
      return e === "planejada" ? "agendada" : e === "concluida" ? "feita" : e === "pendente" ? "pendente" : e === "cancelada" ? "cancelada" : "remarcada";
    };
    const VSL = { agendada: "Agendada", feita: "Feita", pendente: "Não marcada", cancelada: "Cancelada", remarcada: "Remarcada" };
    const VPC = { agendada: "planejada", feita: "concluida", pendente: "pendente", cancelada: "cancelada", remarcada: "reagendada" };
    const byW = {};
    occs.forEach((o) => (byW[weekStartY(o.date)] = byW[weekStartY(o.date)] || []).push(o));
    const tot = { feita: 0, agendada: 0, pendente: 0, cancelada: 0, remarcada: 0 };
    occs.forEach((o) => tot[stOf(o)]++);
    count = 0;
    rows = Object.keys(byW).sort().map((ws) => {
      const all = byW[ws].sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
      const sh = all.filter((o) => fst === "todas" || stOf(o) === fst);
      if (!sh.length) return "";
      count += sh.length;
      const nV = all.filter((o) => visitNum(o)).length;
      const nF = all.filter((o) => stOf(o) === "feita").length;
      const wk = weekNo(ws);
      return `<div class="lgroup"><h3 class="vwk${ws === weekStartY(t) ? " is-now" : ""}">SEMANA ${wk} · ${fmtD(ws)} a ${fmtD(addY(ws, 6))}${ws === weekStartY(t) ? " · esta semana" : ""} <span class="muted small">${nV} ${plural(nV, "visita", "visitas")} · ${nF} ${plural(nF, "feita", "feitas")}</span></h3>${sh.map((o) => {
        const st = stOf(o);
        const vn = visitNum(o);
        return `<button class="lrow lrow-v" data-jump="${esc(o.key)}" data-jdate="${o.date}" data-jstart="${o.start}"><span class="vnum vnum-l num">${vn || "–"}</span><span class="dot" style="--c:${safeColor(colorOf(o.item))}"></span><span class="num muted small">${fmtDW(o.date)} · ${fmtH(o.start)}</span><b>${esc(o.item.title)}</b><span class="pill p-${VPC[st]}">${VSL[st]}</span></button>`;
      }).join("")}</div>`;
    }).join("");
    rows = `<div class="lgroup vsum"><h3 class="vwk">${tot.feita} ${plural(tot.feita, "feita", "feitas")} · ${tot.agendada} ${plural(tot.agendada, "agendada", "agendadas")} · ${tot.pendente} sem marcar · ${tot.cancelada} ${plural(tot.cancelada, "cancelada", "canceladas")} · ${tot.remarcada} ${plural(tot.remarcada, "remarcada", "remarcadas")}</h3></div>` + rows;
  } else if (kind === "revisoes") {
    const per = S.listRvPer || "pm";
    const ws0 = weekStartY(t);
    const rf = per === "pm" ? addY(ws0, -14) : per === "8s" ? ws0 : per === "ano" ? `${y}-01-01` : ws0;
    const rt = per === "pm" ? addY(ws0, 34) : per === "8s" ? addY(ws0, 55) : per === "ano" ? `${y}-12-31` : addY(ws0, 27);
    const fst = S.listRvSt || "todas";
    const ents = [];
    for (const it of S.items.values()) {
      if (!isStudyIt(it)) continue;
      for (const s0 of studySessions(it)) it.study.revs.forEach((r, ri) => {
        const done = revIsDone(it, s0, ri);
        const da = done && it.study.doneAt && it.study.doneAt[s0 + "|" + ri];
        const due = revDue(it, s0, ri);
        const date = da || due.date;
        const state = revState(it, s0, ri, t);
        if (date < weekStartY(rf) || date > addY(weekStartY(rt), 6)) return;
        if (fst === "fazer" && (state === "on" || state === "late") || fst === "feitas" && state !== "on" || fst === "atrasadas" && state !== "late") return;
        ents.push({ it, s0, r, ri, date, state, topic: it.study.topics && it.study.topics[s0] || "", start: due.start || it.study.revTime || it.start });
      });
    }
    ents.sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
    count = ents.length;
    const byW = {};
    ents.forEach((x) => (byW[weekStartY(x.date)] = byW[weekStartY(x.date)] || []).push(x));
    const SL = { on: "Feita", late: "Atrasada", today: "Hoje", fut: "A fazer" };
    const tema = (x) => x.it.title.replace(/^estudo( de| do| da)?\s+/i, "");
    const lbl = (x) => String(x.r.label || "Revisão").replace(/revis[aã]o/i, "Rev.");
    const ids = (x) => `${esc(x.it.id)}|${x.s0}|${x.ri}`;
    const q = revQueue(t);
    const head = `<div class="rvp-top"><div class="sd-stats">${(() => {
      let dm = 0, ot = 0;
      const ym = t.slice(0, 7);
      for (const it of S.items.values()) if (isStudyIt(it)) for (const s0 of studySessions(it)) it.study.revs.forEach((r, ri) => {
        const da = it.study.doneAt && it.study.doneAt[s0 + "|" + ri];
        if (revIsDone(it, s0, ri) && da && da.slice(0, 7) === ym) {
          dm++;
          if (da <= revDue(it, s0, ri).date) ot++;
        }
      });
      return `<div><b class="num">${dm}</b><span>feitas neste mês</span></div><div><b class="num">${dm ? Math.round(ot / dm * 100) + "%" : "—"}</b><span>no prazo</span></div><div class="${q.late.length ? "bad" : ""}"><b class="num">${q.late.length}</b><span>atrasadas</span></div><div><b class="num">${q.today.length}</b><span>para hoje</span></div>`;
    })()}</div><div class="rvp-btns"><button type="button" class="btn btn-primary btn-sm" data-act="study-dash">Painel de estudos</button><button type="button" class="btn btn-sm" data-act="rev-panel">Revisar hoje</button></div></div>`;
    if (S.listView === "grade") {
      const WDS = ["DOM", "SEG", "TER", "QUA", "QUI", "SEX", "SÁB"];
      for (let w = weekStartY(rf); w <= weekStartY(rt); w = addY(w, 7)) byW[w] = byW[w] || [];
      rows = head + Object.keys(byW).sort().map((ws) => `<div class="rvwk"><h3 class="vwk${ws === ws0 ? " is-now" : ""}">SEMANA ${weekNo(ws)} · ${fmtD(ws)} a ${fmtD(addY(ws, 6))}${ws === ws0 ? " · esta semana" : ""} <span class="muted small">${byW[ws].length} ${plural(byW[ws].length, "revisão", "revisões")}</span></h3><div class="rvwk-g">${WDS.map((w, i) => {
        const d = addY(ws, i);
        const l = byW[ws].filter((x) => x.date === d);
        return `<div class="rvwk-d${d === t ? " is-today" : ""}"><div class="rvwk-h">${w} <span class="num">${fmtD(d).slice(0, 5)}</span></div>${l.map((x) => `<button type="button" class="rvchip st-${x.state}" data-rv-detail="${ids(x)}" title="${esc(`${x.r.label} · ${x.topic || tema(x)} — ${SL[x.state]}. Dois cliques ou um clique abrem a revisão.`)}"><b>${esc(lbl(x))}</b><span>${esc(x.topic || tema(x))}</span></button>`).join("")}</div>`;
      }).join("")}</div></div>`).join("");
    } else {
      rows = head + Object.keys(byW).sort().map((ws) => {
        const byD = {};
        byW[ws].forEach((x) => (byD[x.date] = byD[x.date] || []).push(x));
        return `<div class="lgroup"><h3 class="vwk${ws === ws0 ? " is-now" : ""}">SEMANA ${weekNo(ws)} · ${fmtD(ws)} a ${fmtD(addY(ws, 6))}${ws === ws0 ? " · esta semana" : ""} <span class="muted small">${byW[ws].length} ${plural(byW[ws].length, "revisão", "revisões")}</span></h3>${Object.keys(byD).sort().map((d) => `<div class="rv-dh${d === t ? " is-today" : ""}">${esc(fmtDW(d).toLocaleUpperCase("pt-BR"))}${d === t ? " · HOJE" : ""}</div>${byD[d].map((x) => `<button class="lrow lrow-rv" data-rv-detail="${ids(x)}"><span class="lnum num">${++n}.</span><span class="rv-late-sq st-${x.state}" data-revdone="${ids(x)}" role="checkbox" aria-checked="${x.state === "on"}" title="${x.state === "on" ? "Desmarcar" : "Marcar como feita"}">${x.state === "on" ? ic("check", 9) : ""}</span><span class="small"><b>${esc(lbl(x))}</b></span><b>${esc(x.topic || tema(x))}</b><span class="muted small">${esc(tema(x))} · estudo de ${fmtD(x.s0)}</span><span class="pill rvp-${x.state}">${SL[x.state]}</span></button>`).join("")}`).join("")}</div>`;
      }).join("");
    }
    if (!count) {
      rows = head;
      count = -1;
    }
  } else if (kind === "semana") {
    const wd = S.listWd ?? 6;
    const per = S.listWdPer || "12m";
    const from = per === "ano" ? `${y}-01-01` : t;
    const to = per === "3m" ? addY(t, 92) : per === "6m" ? addY(t, 183) : per === "ano" ? `${y}-12-31` : addY(t, 366);
    let first = from;
    if (wd < 7) while (dow(first) !== wd) first = addY(first, 1);
    const show = S.listWdShow || "todos";
    const ignR = S.listWdIgnore !== false;
    const occs = visible(expand(first, to)).filter((o) => o.status !== "reagendada" && o.status !== "cancelada" && !(ignR && o.rec && !o.item.span && o.item.recur && ["daily", "weekdays"].includes(o.item.recur.freq)));
    const byD = {};
    occs.forEach((o) => (byD[o.date] = byD[o.date] || []).push(o));
    const out = [];
    let free = 0;
    let busy = 0;
    const tiles = [];
    for (let d = first; d <= to; d = addY(d, wd < 7 ? 7 : 1)) {
      const evs = (byD[d] || []).sort((m, k) => toMin(m.start) - toMin(k.start));
      const shades = travelSegs(d).map((x) => `${(x.tr.holiday ? "Feriado" : rtOf(x.tr).label).toUpperCase()}${x.tr.title ? ": " + x.tr.title : ""}`);
      const bd = peopleOn(d).aniversario.map((pe) => `ANIVERSARIANTE ${shortName(pe.name).toLocaleUpperCase("pt-BR")}`);
      const items = [...[...new Set(shades)], ...bd, ...evs.map((o) => `${fmtH(o.start)} ${o.item.title}`)];
      const isFree = !items.length;
      if (isFree) free++;
      else busy++;
      if (show === "livres" && !isFree || show === "ocupados" && isFree) continue;
      tiles.push({ d, isFree, items, key: evs[0] ? evs[0].key : "", start: evs[0] ? evs[0].start : "08:00" });
      out.push(`<button class="lrow lrow-wd${isFree ? " is-free" : ""}" data-jump="${evs[0] ? esc(evs[0].key) : ""}" data-jdate="${d}" data-jstart="${evs[0] ? evs[0].start : "08:00"}"><span class="lnum num">${++n}.</span><span class="dot" style="--c:${isFree ? "#16A34A" : "#1E3A8A"}"></span><span class="num muted small">${fmtDW(d)}</span><b>${isFree ? "Livre" : esc(items.slice(0, 6).join(" · ")) + (items.length > 6 ? ` <span class="muted small">e mais ${items.length - 6}</span>` : "")}</b><span class="pill ${isFree ? "p-concluida" : "p-planejada"}">${isFree ? "Livre" : `${items.length} ${plural(items.length, "evento", "eventos")}`}</span></button>`);
    }
    count = out.length;
    const WDN = ["Domingos", "Segundas", "Terças", "Quartas", "Quintas", "Sextas", "Sábados", "Todos os dias"];
    const head = `${WDN[wd]} · ${free} ${plural(free, "livre", "livres")} · ${busy} ${plural(busy, "ocupado", "ocupados")}${show !== "todos" ? ` · mostrando só os ${show}` : ""}`;
    if (S.listView === "grade") {
      const MN = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
      const byM = {};
      tiles.forEach((x) => (byM[x.d.slice(0, 7)] = byM[x.d.slice(0, 7)] || []).push(x));
      let k = 0;
      rows = `<div class="lgroup"><h3>${head}</h3></div>` + Object.entries(byM).map(([ym, ts]) => `<div class="lgroup"><h3 class="lg-m">${MN[+ym.slice(5) - 1]} ${ym.slice(0, 4)}</h3><div class="lgrid">${ts.map((x) => `<button class="ltile${x.isFree ? " is-free" : ""}" data-jump="${esc(x.key)}" data-jdate="${x.d}" data-jstart="${x.start}"><span class="lt-h"><span class="num">${++k}.</span> ${fmtDW(x.d)}</span>${x.isFree ? `<span class="lt-free">Livre</span>` : `<span class="lt-list">${x.items.slice(0, 5).map((t3) => `<span>${esc(t3)}</span>`).join("")}${x.items.length > 5 ? `<span class="muted">e mais ${x.items.length - 5}</span>` : ""}</span>`}</button>`).join("")}</div></div>`).join("");
    } else rows = `<div class="lgroup"><h3>${head}</h3>${out.join("")}</div>`;
  } else if (kind === "metas") {
    const list = [...S.items.values()].filter((it) => it.goal && it.goal.enabled).map((it) => ({ it, st: goalStats(it) })).filter((x) => x.st);
    count = list.length;
    rows = `<div class="lgroup">${list.map(({ it, st }) => `<button class="lrow lrow-k" data-gl-open="${esc(it.id)}"><span class="lnum num">${++n}.</span><span class="dot" style="--c:${safeColor(colorOf(it))}"></span><span class="num muted small">${it.goal.until ? "até " + fmtD(it.goal.until) : "sem limite"}</span><b>${esc(st.name)} <span class="muted small">· ${esc(it.title)}</span></b><span class="pill ${st.done >= st.target ? "p-concluida" : "p-planejada"}">${st.done}/${st.target}</span></button>`).join("")}</div>`;
  }
  const range = kind === "visitas" ? `<select class="inp" id="lvst" aria-label="Situação">${[["todas", "Todas"], ["agendada", "Agendadas"], ["feita", "Feitas"], ["pendente", "Não marcadas"], ["cancelada", "Canceladas"], ["remarcada", "Remarcadas"]].map(([v, l]) => `<option value="${v}" ${(S.listVSt || "todas") === v ? "selected" : ""}>${l}</option>`).join("")}</select><select class="inp" id="lvper" aria-label="Período">${[["ano", "Ano atual"], ["3m", "Últimos 3 meses"], ["prox", "Próximos 3 meses"], ["tudo", `${y - 1} a ${y + 2}`]].map(([v, l]) => `<option value="${v}" ${(S.listVPer || "ano") === v ? "selected" : ""}>${l}</option>`).join("")}</select>` : kind === "revisoes" ? `<select class="inp" id="lrvst" aria-label="Situação">${[["todas", "Todas"], ["fazer", "A fazer"], ["atrasadas", "Atrasadas"], ["feitas", "Feitas"]].map(([v, l]) => `<option value="${v}" ${(S.listRvSt || "todas") === v ? "selected" : ""}>${l}</option>`).join("")}</select><select class="inp" id="lrvper" aria-label="Período">${[["pm", "2 semanas atrás + 5 próximas"], ["4s", "Esta e as 3 próximas"], ["8s", "Esta e as 7 próximas"], ["ano", "Ano atual"]].map(([v, l]) => `<option value="${v}" ${(S.listRvPer || "pm") === v ? "selected" : ""}>${l}</option>`).join("")}</select>` : kind === "semana" ? `<select class="inp" id="lwd" aria-label="Dia da semana">${["Domingos", "Segundas", "Terças", "Quartas", "Quintas", "Sextas", "Sábados", "Todos os dias"].map((l, i) => `<option value="${i}" ${i === (S.listWd ?? 6) ? "selected" : ""}>${l}</option>`).join("")}</select><select class="inp" id="lwdshow" aria-label="Mostrar">${[["todos", "Livres e ocupados"], ["livres", "Só livres"], ["ocupados", "Só ocupados"]].map(([v, l]) => `<option value="${v}" ${(S.listWdShow || "todos") === v ? "selected" : ""}>${l}</option>`).join("")}</select><select class="inp" id="lwdper" aria-label="Período">${[["3m", "Próximos 3 meses"], ["6m", "Próximos 6 meses"], ["12m", "Próximos 12 meses"], ["ano", "Ano atual inteiro"]].map(([v, l]) => `<option value="${v}" ${(S.listWdPer || "12m") === v ? "selected" : ""}>${l}</option>`).join("")}</select><label class="small" style="display:inline-flex;align-items:center;gap:5px"><input type="checkbox" id="lwdign" ${S.listWdIgnore !== false ? "checked" : ""}> Ignorar rotina diária</label>` : ["aniversario", "profissional", "metas", "estudos"].includes(kind) ? "" : `<span class="muted small">${y - 1} a ${y + 2}</span>`;
  const cnt = Math.max(0, count);
  return `<div style="overflow:auto;flex:1"><div class="listwrap${S.listView === "grade" && kind !== "semana" && kind !== "revisoes" ? " as-grid" : ""}${kind === "revisoes" ? " is-rvp" : ""}"><div class="filters">${sel}${range}<span class="muted small num">${cnt} ${plural(cnt, "registro", "registros")}</span>${viewSeg()}${PDF_BTN}</div>${count ? rows : `<p class="muted">Nenhum registro encontrado.</p>`}${count < 0 ? `<p class="muted">Nenhuma revisão neste período.</p>` : ""}</div></div>`;
}
export function listHTML() {
  if (S.listKind && S.listKind !== "atividades" && S.listKind !== "tudo" && !S.q) return listKindHTML();
  const t = todayY();
  const range = S.q ? "all" : S.listRange;
  const [a, b] = range === "cursor" ? [S.cursor, addY(S.cursor, 6)] : range === "next" ? [t, addY(t, 30)] : range === "past" ? [addY(t, -30), t] : [addY(t, -365), addY(t, 365)];
  const all0 = visible(withSubs(expand(a, b), a, b)).filter((o) => o.status !== "reagendada");
  const trLab = (tr) => `${(tr.holiday ? "Feriado" : rtOf(tr).label).toUpperCase()}${tr.title ? ": " + tr.title : ""} ${noteToPlain(tr.notes)}`;
  const qExact = !S.q || all0.some((o) => matchQ(o, S.q, true) || o.isSub && fuzzyHas(o.sub.text, S.q, true)) || [...S.travels.values()].some((tr) => fuzzyHas(trLab(tr), S.q, true));
  let l = all0.filter((o) => matchQ(o, S.q, qExact) || o.isSub && fuzzyHas(o.sub.text, S.q, qExact));
  if (S.listStatus !== "all") l = l.filter((o) => effStatus(o) === S.listStatus);
  const groups = {};
  for (const o of l) (groups[o.date] = groups[o.date] || []).push(o);
  if (S.listStatus === "all") {
    const q = (S.q || "").toLowerCase();
    for (const tr of S.travels.values()) {
      if (tr.endDate < a || tr.date > b) continue;
      const R = tr.holiday ? { label: "Feriado", c: "#1E3A8A" } : rtOf(tr);
      const label = `${R.label.toUpperCase()}${tr.title ? ": " + tr.title : ""}`;
      if (q && !fuzzyHas(label + " " + noteToPlain(tr.notes), q, qExact)) continue;
      let blocks = [];
      if (Array.isArray(tr.slots) && tr.slots.length) {
        const sl = tr.slots.slice().sort((m, n) => (m.date + m.start).localeCompare(n.date + n.start));
        let cur = null;
        for (const x of sl) {
          const xs = toMin(x.start), xe = toMin(x.end);
          const glued = cur && (x.date === cur.lastDate && xs <= cur.lastE || x.date === addY(cur.lastDate, 1) && (xs < cur.lastE && xe > cur.lastS || cur.lastE >= 1439 && xs === 0));
          if (glued) {
            if (x.start !== cur.t1 || x.end !== cur.t2) cur.mixed = true;
            cur.d2 = x.date;
            cur.t2 = x.end;
            cur.lastDate = x.date;
            cur.lastS = xs;
            cur.lastE = xe;
          } else {
            cur = { d1: x.date, t1: x.start, d2: x.date, t2: x.end, lastDate: x.date, lastS: xs, lastE: xe, daily: true };
            blocks.push(cur);
          }
        }
      } else blocks = [{ d1: tr.date, t1: tr.start, d2: tr.endDate, t2: tr.end }];
      for (const bl of blocks) {
        if (bl.d2 < a || bl.d1 > b) continue;
        const at = bl.d1 < a ? a : bl.d1;
        const whole = toMin(bl.t1) <= 0 && toMin(bl.t2) >= 1439;
        const when = bl.daily && !bl.mixed && bl.d1 !== bl.d2 && !whole ? `${fmtD(bl.d1)} a ${fmtD(bl.d2)} · ${fmtH(bl.t1)}–${fmtH(bl.t2)}` : bl.d1 === bl.d2 ? whole ? "dia inteiro" : `${fmtH(bl.t1)}–${fmtH(bl.t2)}` : whole ? `${fmtD(bl.d1)} a ${fmtD(bl.d2)}` : `${fmtD(bl.d1)} ${fmtH(bl.t1)} → ${fmtD(bl.d2)} ${fmtH(bl.t2)}`;
        const nd = diffDaysY(bl.d1, bl.d2) + 1;
        (groups[at] = groups[at] || []).push({ shade: true, date: at, tr, R, label, when, nd, start: bl.d1 < a ? "00:00" : bl.t1 });
      }
    }
    if (S.listKind === "tudo" || S.q) {
      const q2 = S.q || "";
      const tq = todayY();
      const pick = /* @__PURE__ */ new Map();
      for (let d = a; d <= b; d = addY(d, 1)) {
        const on = peopleOn(d);
        for (const k of Object.keys(PTYPES)) {
          for (const pe of on[k] || []) {
            const label = k === "aniversario" ? `ANIVERSARIANTE ${shortName(pe.name).toLocaleUpperCase("pt-BR")}` : `${pe.role || PTYPES[k].label} · ${pe.name}`;
            if (q2 && !fuzzyHas(label + " " + pe.name, q2, qExact)) continue;
            const row = { extra: "p", date: d, label, start: "05:15", ptype: k, c: safeColor(cat(PTYPES[k].cat).color || "#999"), pill: k === "aniversario" ? "Aniversário" : "Data" };
            if (!q2) {
              (groups[d] = groups[d] || []).push(row);
              continue;
            }
            const cur = pick.get(pe.id);
            if (!cur || cur.date < tq && d >= tq) pick.set(pe.id, row);
          }
        }
      }
      for (const row of pick.values()) (groups[row.date] = groups[row.date] || []).push(row);
      if (q2) {
        for (const it of S.items.values()) {
          if (!it.prayer || !it.prayers) continue;
          for (const d0 of Object.keys(it.prayers)) {
            if (d0 < a || d0 > b) continue;
            const rows = Array.isArray(it.prayers[d0]) ? it.prayers[d0] : [];
            rows.forEach((x) => {
              if (!x || !(x.n || x.p) || !fuzzyHas(`${x.n || ""} ${x.p || ""}`, q2, qExact)) return;
              const key = it.id + "@" + d0;
              const ov = it.overrides && it.overrides[d0] || {};
              const date = ov.date || d0;
              (groups[date] = groups[date] || []).push({ extra: "pr", date, key, label: `ORAÇÃO · ${x.n || ""}${x.p ? " — " + x.p : ""}`, start: ov.start || it.start, ok: !!x.ok, c: safeColor(colorOf(it)) });
            });
          }
        }
      }
      for (const it of S.items.values()) {
        const st = it.study;
        if (!st || !Array.isArray(st.revs) || !st.revs.length) continue;
        const ses = it.recur && it.recur.freq === "custom" && Array.isArray(it.recur.dates) ? it.recur.dates : [it.date];
        const tema = it.title.replace(/^estudo:\s*/i, "");
        ses.forEach((s0) => st.revs.forEach((r, ri) => {
          const due = revDue(it, s0, ri);
          if (due.date < a || due.date > b) return;
          const topic = st.topics && st.topics[s0] || "";
          const label = `${r.label} · ${tema}${topic ? ": " + topic : ""} (estudo ${fmtD(s0)})`;
          if (q2 && !fuzzyHas(label + " revisao", q2, qExact)) return;
          const ok = (st.done && st.done[s0] || []).includes(ri);
          (groups[due.date] = groups[due.date] || []).push({ extra: "r", date: due.date, label, start: due.start || st.revTime || it.end, c: safeColor(colorOf(it)), pill: ok ? "Revisada" : "Revisão", key: isRec(it) ? it.id + "@" + s0 : it.id, s0, jstart: it.start, ok });
        }));
      }
    }
    for (const d of Object.keys(groups)) groups[d].sort((m, n) => (m.shade ? 0 : 1) - (n.shade ? 0 : 1) || toMin(m.start) - toMin(n.start));
  }
  const gkeys = Object.keys(groups).sort();
  if (range === "past") gkeys.reverse();
  const ordered = {};
  gkeys.forEach((k) => ordered[k] = groups[k]);
  const opt = (v, cur, label) => `<option value="${v}" ${v === cur ? "selected" : ""}>${label}</option>`;
  const filt = `<div class="filters">${S.q ? "" : `<select class="inp" id="lkind" aria-label="O que listar">${LKINDS.map(([v, l]) => `<option value="${v}" ${v === S.listKind ? "selected" : ""}>${l}</option>`).join("")}</select>`}${S.q ? `<span class="pill">Pesquisa: ${esc(S.q)}</span><button class="btn btn-sm" data-act="clearq">Limpar pesquisa</button>` : `<select class="inp" id="lrange" aria-label="Período">${opt("cursor", S.listRange, `Semana: ${fmtD(S.cursor)} a ${fmtD(addY(S.cursor, 6))} (setas)`)}${opt("next", S.listRange, "Próximos 30 dias")}${opt(
    "past",
    S.listRange,
    "Últimos 30 dias"
  )}${opt("all", S.listRange, "Um ano para trás e para frente")}</select>`}
  <select class="inp" id="lstatus" aria-label="Status">${opt("all", S.listStatus, "Todos os status")}${[
    "planejada",
    "concluida",
    "pendente",
    "cancelada"
  ].map((s) => opt(s, S.listStatus, STATUS[s])).join("")}</select><span class="muted small num">${l.length} ${plural(l.length, "atividade", "atividades")}</span></div>`;
  void 0;
  let lno = 0;
  const body = Object.keys(ordered).length ? Object.entries(ordered).map(
    ([d, os]) => `<div class="lgroup"><h3>${fmtDL(d)}${d === t ? " · hoje" : ""}</h3>${os.map((o) => {
      if (o.extra === "p") return `<button class="lrow lrow-shade" data-jump-p="${esc(o.ptype)}" data-jdate="${o.date}" data-jstart="05:15" style="--sc:${o.c}"><span class="lnum num">${++lno}.</span><span class="dot" style="--c:${o.c}"></span><span class="num muted small">todo ano</span><b>${esc(o.label)}</b><span class="pill">${o.pill}</span></button>`;
      if (o.extra === "pr") return `<button class="lrow" data-open="${esc(o.key)}"><span class="lnum num">${++lno}.</span><span class="dot" style="--c:${o.c}"></span><span class="num muted small">${fmtH(o.start)}</span><b>${esc(o.label)}</b><span class="pill ${o.ok ? "p-concluida" : "p-planejada"}">${o.ok ? "Orado" : "Oração"}</span></button>`;
      if (o.extra === "r") return `<button class="lrow" data-jump="${esc(o.key)}" data-jdate="${o.s0}" data-jstart="${o.jstart}"><span class="lnum num">${++lno}.</span><span class="dot" style="--c:${o.c}"></span><span class="num muted small">${fmtH(o.start)}</span><b>↻ ${esc(o.label)}</b><span class="pill ${o.ok ? "p-concluida" : "p-planejada"}">${o.pill}</span></button>`;
      if (o.shade) {
        return `<button class="lrow lrow-shade" data-jump-tr="${esc(o.tr.id)}" data-jdate="${o.date}" data-jstart="${o.start}" data-tooltip-travel="${esc(o.tr.id)}" style="--sc:${o.R.c}"><span class="lnum num">${++lno}.</span><span class="dot" style="--c:${o.R.c}"></span><span class="num muted small">${o.when}</span><b>${esc(o.label)}</b><span class="pill">${o.nd > 1 ? `${o.nd} dias` : o.R.label}</span><span class="lrow-ed" data-travel="${esc(o.tr.id)}" title="Abrir detalhes" aria-label="Abrir detalhes">${ic("edit", 14)}</span></button>`;
      }
      const es = effStatus(o);
      return `<button class="lrow" data-jump="${esc(o.key)}" data-jdate="${o.date}" data-jstart="${o.start}" ${tooltipAttr(o)} title="Ir para na agenda"><span class="lnum num">${++lno}.</span><span class="dot" style="--c:${safeColor(
        colorOf(o.item)
      )}"></span><span class="num muted small">${fmtH(o.start)}–${fmtH(o.end)}</span><b>${esc(occTitle(o))} ${o.isSub ? "" : markIcons(o.item, o.key)}</b><span class="pill p-${es}">${STATUS[es]}</span><span class="lrow-ed" data-open="${esc(o.key)}" title="Abrir detalhes" aria-label="Abrir detalhes">${ic("edit", 14)}</span></button>`;
    }).join("")}</div>`
  ).join("") : `<p class="muted">Nenhuma atividade encontrada${S.q ? " para essa pesquisa" : " nesse período"}.</p>`;
  return `<div style="overflow:auto;flex:1"><div class="listwrap${S.listView === "grade" ? " as-grid" : ""}">${filt.replace(/<\/div>$/, viewSeg() + PDF_BTN + "</div>")}${body}</div></div>`;
}
export function pendHTML() {
  const sug = S.loaded ? suggestAll() : [];
  const rows = sug.map((s) => {
    const o = s.o;
    const k = o.key;
    const pr = o.item.priority || "media";
    return `<div class="prow ${s.conflict ? "is-conflict" : ""}">
    <div class="prow-main"><span class="dot" style="--c:${safeColor(colorOf(o.item))}"></span><div><b>${esc(
      o.item.title
    )}</b><span class="num">Era ${fmtDW(o.date)}, ${fmtH(o.start)}–${fmtH(o.end)} · prioridade ${PRIO[pr].label.toLowerCase()}${o.item.fixed && o.item.deadline ? ` · prazo fixo ${fmtD(o.item.deadline)}` : ""}${o.rec ? " · repete" : ""}</span></div></div>
    <div class="prow-sug">${s.conflict ? `<span class="err">${esc(s.conflict)}</span>` : `<span class="muted">Sugestão: ${fmtDW(s.date)}, ${fmtH(s.start)}–${fmtH(s.end)}</span>`}</div>
    <div class="prow-act"><button class="btn btn-primary btn-sm" data-act="pend-ok" data-key="${esc(k)}" ${S.readOnly ? "disabled" : ""}>Remarcar</button><button class="btn btn-sm" data-act="pend-done" data-key="${esc(k)}" ${S.readOnly ? "disabled" : ""}>Já concluí</button><button class="btn btn-sm" data-act="pend-keep" data-key="${esc(k)}" ${S.readOnly ? "disabled" : ""}>Deixar como está</button></div></div>`;
  }).join("");
  const since = Date.now() - 14 * 864e5;
  const recent = [];
  for (const it of S.items.values()) {
    for (const h of it.history || []) {
      if (h.at >= since && /^Remarcada/.test(h.text)) recent.push({ it, h });
    }
  }
  recent.sort((a, b) => b.h.at - a.h.at);
  const okCount = sug.filter((s) => !s.conflict).length;
  return `<section class="page pform">
  <div class="page-h"><div><h1>Pendências</h1></div></div>
  <div class="flow"><div><b><em>1</em>Não concluída</b><small>A atividade passou do horário sem ser marcada como concluída.</small></div><div><b><em>2</em>Verifica</b><small>Olha a prioridade, o prazo fixo e os horários livres no seu horário útil.</small></div><div><b><em>3</em>Reagenda</b><small>Só com a sua autorização: você clica em Remarcar e o histórico fica guardado.</small></div></div>
  <div class="card modecard"><p><b>Nada muda de semana sem a sua autorização.</b> A agenda sugere um novo horário para cada pendência; você pode mudar a data e a hora e só então clicar em “Remarcar”.</p></div>
  ${!S.loaded ? '<p class="muted">Carregando…</p>' : sug.length ? `<div class="filters"><b class="num">${sug.length} ${plural(sug.length, "pendência", "pendências")}</b>${okCount ? `<button class="btn btn-sm btn-primary" data-act="pend-all" ${S.readOnly ? "disabled" : ""}>Remarcar ${okCount === sug.length ? "todas" : `as ${okCount} com sugestão`}</button>` : ""}</div><div style="display:flex;flex-direction:column;gap:8px">${rows}</div>` : '<div class="card"><b>Nenhuma pendência.</b> <span class="muted">Tudo o que passou foi concluído, cancelado ou já está remarcado.</span></div>'}
  <div class="card"><h2 style="margin-bottom:10px">Remarcadas nos últimos 14 dias</h2>${recent.length ? `<ul class="simple">${recent.slice(0, 15).map(
    (r) => `<li><span class="dot" style="--c:${safeColor(colorOf(r.it))}"></span><span><b>${esc(
      r.it.title
    )}</b> <span class="muted small">${esc(r.h.text.replace(/^Remarcada /, ""))}</span></span></li>`
  ).join("")}</ul>` : '<p class="muted" style="margin:0">Nada remarcado recentemente.</p>'}</div>
</section>`;
}
export function weekStats(ws) {
  const we = addY(ws, 6);
  const l = expand(ws, we).filter((o) => o.status !== "reagendada");
  const st = {
    total: l.length,
    done: 0,
    pend: 0,
    canc: 0,
    plan: 0,
    days: Array.from({ length: 7 }, () => ({ total: 0, done: 0 })),
    cats: {},
    pendList: [],
    cancList: []
  };
  for (const o of l) {
    const es = effStatus(o);
    const i = dayDiff(ws, o.date);
    const mins = toMin(o.end) - toMin(o.start);
    st.days[i].total++;
    const c = st.cats[o.item.category || ""] = st.cats[o.item.category || ""] || { plan: 0, done: 0 };
    if (es !== "cancelada") c.plan += mins;
    if (es === "concluida") {
      st.done++;
      st.days[i].done++;
      c.done += mins;
    } else if (es === "pendente") {
      st.pend++;
      st.pendList.push(o);
    } else if (es === "cancelada") {
      st.canc++;
      st.cancList.push(o);
    } else {
      st.plan++;
    }
  }
  st.rate = st.total - st.canc > 0 ? Math.round(st.done / (st.total - st.canc) * 100) : 0;
  return st;
}
export function weekLabel(ws) {
  const we = addY(ws, 6);
  return `${fmtD(ws)} a ${fmtD(we)}`;
}
export function chartSVG(st) {
  const W = 560;
  const H = 220;
  const L = 34;
  const B = 30;
  const T = 18;
  const max = Math.max(1, ...st.days.map((d) => d.total));
  const step = Math.max(1, Math.ceil(max / 4));
  const top = step * Math.ceil(max / step);
  const y = (v) => T + (H - T - B) * (1 - v / top);
  const bw = (W - L - 10) / 7;
  let g = "";
  for (let v = 0; v <= top; v += step) {
    g += `<line x1="${L}" x2="${W - 6}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${v}</text>`;
  }
  const labels = WD;
  st.days.forEach((d, i) => {
    const x = L + i * bw + bw * 0.2;
    const w = bw * 0.6;
    g += `<rect x="${x}" y="${y(d.total)}" width="${w}" height="${y(0) - y(d.total)}" rx="4" fill="var(--soft)" stroke="var(--line)"/>`;
    if (d.done) {
      g += `<rect x="${x}" y="${y(d.done)}" width="${w}" height="${y(0) - y(d.done)}" rx="4" fill="var(--accent)"/><text class="v" x="${x + w / 2}" y="${y(d.done) - 6}" text-anchor="middle">${d.done}</text>`;
    }
    g += `<text x="${x + w / 2}" y="${H - 10}" text-anchor="middle">${labels[i]}</text>`;
  });
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Atividades concluídas por dia">${g}</svg>`;
}
export function summaryText(ws) {
  const st = weekStats(ws);
  let t = `*Resumo semanal · ${weekLabel(ws)}*
Programadas: ${st.total} | Concluídas: ${st.done} | Pendentes: ${st.pend} | Canceladas: ${st.canc}
Taxa de conclusão: ${st.rate}%`;
  if (st.pendList.length) {
    t += "\n\nPendentes:\n" + st.pendList.map((o) => `- ${o.item.title} (${fmtDW(o.date)}, ${fmtH(o.start)})`).join("\n");
  }
  return t;
}
export function resumoHTML() {
  const ws = S.sumWeek;
  const st = weekStats(ws);
  const cats = Object.entries(st.cats).sort((a, b) => b[1].plan - a[1].plan);
  const maxPlan = Math.max(1, ...cats.map((c) => c[1].plan));
  const hrs = (m) => (m / 60).toFixed(m % 60 ? 1 : 0).replace(".", ",") + " h";
  const tile = (n, l, c) => `<div class="tile" style="--tc:${c}"><b>${n}</b><span>${l}</span></div>`;
  return `<section class="page pform">
  <div class="page-h"><div><h1>Resumo semanal</h1></div>
    <div class="filters"><button class="iconbtn" data-act="wprev" aria-label="Semana anterior">${ic(
    "left"
  )}</button><button class="btn btn-sm" data-act="wthis">Esta semana</button><button class="iconbtn" data-act="wnext" aria-label="Próxima semana">${ic(
    "right"
  )}</button></div></div>
  <div class="tiles">${tile(st.total, "Programadas", "var(--accent)")}${tile(st.done, "Concluídas", "var(--ok)")}${tile(
    st.pend,
    "Pendentes",
    "var(--warn)"
  )}${tile(st.canc, "Canceladas", "var(--bad)")}</div>
  <div class="two">
    <div class="card"><h2>Produtividade da semana</h2><p class="note" style="margin:2px 0 8px">Atividades concluídas por dia, sobre o total programado.</p>${chartSVG(
    st
  )}<div class="legend"><span><i style="background:var(--accent)"></i>Concluídas</span><span><i style="background:var(--soft);outline:1px solid var(--line)"></i>Programadas</span></div></div>
    <div class="card"><h2 style="margin-bottom:12px">Tempo por categoria</h2>${cats.length ? cats.map(([id, c]) => {
    const k = cat(id);
    return `<div class="catbar" style="--c:${safeColor(k.color)}"><span>${esc(
      k.name
    )}</span><span class="track"><i style="width:${c.plan / maxPlan * 100}%"></i><u style="width:${c.done / maxPlan * 100}%"></u></span><span class="num muted small">${hrs(c.done)} de ${hrs(c.plan)}</span></div>`;
  }).join("") + '<p class="note">Cor cheia: tempo concluído. Cor clara: tempo programado.</p>' : '<p class="muted">Sem atividades nesta semana.</p>'}</div>
  </div>
  <div class="card"><h2 style="margin-bottom:10px">O que ficou pendente</h2>${st.pendList.length ? `<ul class="simple">${st.pendList.map(
    (o) => `<li><span class="dot" style="--c:${safeColor(colorOf(o.item))}"></span>${esc(
      o.item.title
    )}<span class="muted num">${fmtDW(o.date)}, ${fmtH(o.start)}</span></li>`
  ).join("")}</ul>` : '<p class="muted" style="margin:0">Nada pendente nesta semana.</p>'}
    ${st.cancList.length ? `<h3 style="margin:14px 0 6px">Canceladas</h3><ul class="simple">${st.cancList.map(
    (o) => `<li><span class="dot" style="--c:${safeColor(colorOf(o.item))}"></span>${esc(
      o.item.title
    )}<span class="muted num">${fmtDW(o.date)}</span></li>`
  ).join("")}</ul>` : ""}</div>
  <div class="actions"><button class="btn btn-primary" data-act="pdf">${ic(
    "dl",
    16
  )} Baixar em PDF</button><button class="btn" data-act="copysum">${ic(
    "copy",
    16
  )} Copiar resumo</button><a class="btn" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(
    summaryText(ws)
  )}">${ic("wa", 16)} Enviar no WhatsApp</a></div>
</section>`;
}
export async function downloadPDF() {
  const ws = S.sumWeek;
  const st = weekStats(ws);
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const acc = [42, 76, 219];
  doc.setFont("helvetica", "normal");
  doc.setFontSize(20);
  doc.text("Agenda Inteligente - Resumo semanal", 48, 64);
  doc.setFontSize(11);
  doc.setTextColor(90);
  doc.text(`Semana de ${weekLabel(ws)}  |  Taxa de conclusao: ${st.rate}%`, 48, 84);
  const tiles = [
    ["Programadas", st.total],
    ["Concluidas", st.done],
    ["Pendentes", st.pend],
    ["Canceladas", st.canc]
  ];
  tiles.forEach(([l, n], i) => {
    const x = 48 + i * 126;
    doc.setDrawColor(220);
    doc.roundedRect(x, 104, 114, 62, 6, 6);
    doc.setTextColor(20);
    doc.setFontSize(24);
    doc.text(String(n), x + 12, 138);
    doc.setFontSize(10);
    doc.setTextColor(90);
    doc.text(l, x + 12, 156);
  });
  doc.setTextColor(20);
  doc.setFontSize(13);
  doc.text("Concluidas por dia", 48, 200);
  const max = Math.max(1, ...st.days.map((d) => d.total));
  const ch = 120;
  const base = 340;
  const labels = WD;
  st.days.forEach((d, i) => {
    const x = 60 + i * 68;
    const w = 40;
    const ht = ch * d.total / max;
    const hd = ch * d.done / max;
    doc.setFillColor(236, 239, 250);
    doc.rect(x, base - ht, w, ht, "F");
    doc.setFillColor(...acc);
    if (hd) doc.rect(x, base - hd, w, hd, "F");
    doc.setFontSize(10);
    doc.setTextColor(90);
    doc.text(labels[i], x + w / 2, base + 16, { align: "center" });
    doc.setTextColor(20);
    doc.text(`${d.done}/${d.total}`, x + w / 2, base - Math.max(ht, hd) - 6, { align: "center" });
  });
  let y = 390;
  doc.setFontSize(13);
  doc.text("Pendentes", 48, y);
  y += 18;
  doc.setFontSize(11);
  if (!st.pendList.length) {
    doc.setTextColor(90);
    doc.text("Nada pendente nesta semana.", 48, y);
    y += 16;
  }
  for (const o of st.pendList) {
    if (y > 790) {
      doc.addPage();
      y = 64;
    }
    doc.setTextColor(20);
    doc.text(`- ${o.item.title}  (${fmtDW(o.date)}, ${fmtH(o.start)})`, 48, y);
    y += 16;
  }
  y += 10;
  doc.setFontSize(13);
  doc.text("Tempo por categoria", 48, y);
  y += 18;
  doc.setFontSize(11);
  for (const [id, c] of Object.entries(st.cats)) {
    if (y > 790) {
      doc.addPage();
      y = 64;
    }
    doc.text(
      `${cat(id).name}: ${(c.done / 60).toFixed(1).replace(".", ",")} h concluidas de ${(c.plan / 60).toFixed(1).replace(".", ",")} h`,
      48,
      y
    );
    y += 16;
  }
  triggerBrowserDownload(`resumo-semanal-${ws}.pdf`, doc.output("arraybuffer"));
  toast("Resumo salvo em PDF.");
}
export let SUGGESTIONS = [
  "O que deixei de fazer esta semana?",
  "Quais atividades tenho amanhã?",
  "Quais horários estão livres na sexta?",
  "Organize minhas pendências da próxima semana.",
  "Faça um resumo da minha produtividade no mês."
];
export function chatHTML() {
  return `<section class="page chat"><div class="page-h"><div><h1>Assistente</h1></div></div>
  <div class="chat-log" id="chat-log"></div>
  <div class="sugg" id="chat-sugg">${SUGGESTIONS.map((s) => `<button data-ask="${esc(s)}">${esc(s)}</button>`).join("")}</div>
  <form class="chat-form" id="chat-form"><textarea id="chat-in" rows="1" placeholder="Pergunte sobre seus compromissos…" aria-label="Mensagem para o assistente"></textarea><button class="btn btn-primary" type="submit" id="chat-send">Enviar</button></form></section>`;
}
export function mdLite(t) {
  return esc(t).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/\*(.+?)\*/g, "<em>$1</em>").replace(/^[-•] (.*)$/gm, "• $1").replace(/\n/g, "<br>");
}
export function renderChat() {
  const log = $("#chat-log");
  if (!log) return;
  if (!S.chat.msgs.length) {
    log.innerHTML = `<div class="msg assistant">Olá! Sou a assistente da sua agenda. Posso dizer o que você tem marcado, achar horários livres, resumir sua semana e reorganizar pendências.</div>`;
  } else {
    log.innerHTML = S.chat.msgs.map((m) => {
      if (m.role === "user") return `<div class="msg user">${esc(m.text)}</div>`;
      const props = (m.proposals || []).map((pid) => {
        const p = S.chat.proposals.get(pid);
        if (!p) return "";
        return `<div class="prop ${p.state}"><b>${esc(p.resumo || "Alterações propostas")}</b><ul>${p.acoes.map((a) => `<li>${esc(a.desc)}</li>`).join("")}</ul>${p.state === "open" ? `<div class="actions"><button class="btn btn-primary btn-sm" data-act="prop-ok" data-pid="${pid}" ${S.readOnly ? "disabled" : ""}>Confirmar</button><button class="btn btn-sm" data-act="prop-no" data-pid="${pid}">Descartar</button></div>` : `<span class="small ${p.state === "done" ? "" : "muted"}">${p.state === "done" ? "Feito. Alterações aplicadas na agenda." : "Descartado. Nada foi alterado."}</span>`}</div>`;
      }).join("");
      return `<div class="msg assistant">${m.text ? mdLite(m.text) : ""}${m.thinking ? `<span class="st">${esc(m.status || "Consultando sua agenda…")}</span>` : ""}${m.error ? `<div class="er">${esc(m.error)}</div>` : ""}${props}</div>`;
    }).join("");
  }
  const sug = $("#chat-sugg");
  if (sug) sug.hidden = S.chat.msgs.length > 0;
  const send = $("#chat-send");
  if (send) send.disabled = S.chat.busy;
  const main = $("#main");
  if (main) main.scrollTop = main.scrollHeight;
}
export async function sendChat(text) {
  text = String(text || "").trim();
  if (!text || S.chat.busy) return;
  S.chat.msgs.push({ role: "user", text });
  const m = { role: "assistant", text: "", thinking: true, status: "Consultando sua agenda…" };
  S.chat.msgs.push(m);
  S.chat.busy = true;
  renderChat();
  const t = todayY();
  const tom = addY(t, 1);
  const ws = weekStart(t);
  const occs = expand(addY(t, -14), addY(t, 21)).filter((o) => o.status !== "reagendada");
  const activities = occs.map((o) => ({
    key: o.key,
    title: o.item.title,
    date: o.date,
    dayLabel: fmtDW(o.date),
    timeLabel: `${fmtH(o.start)}–${fmtH(o.end)}`,
    status: effStatus(o),
    statusLabel: STATUS[effStatus(o)],
    category: cat(o.item.category).name
  }));
  const pendingSuggestions = suggestAll().map((s) => ({
    key: s.o.key,
    title: s.o.item.title,
    oldLabel: `${fmtDW(s.o.date)} ${fmtH(s.o.start)}`,
    newLabel: s.date ? `${fmtDW(s.date)} ${fmtH(s.start)}–${fmtH(s.end)}` : "",
    date: s.date,
    start: s.start,
    end: s.end,
    conflict: s.conflict
  }));
  let freeDate = t;
  for (let i = 0; i < 7; i++) {
    const cand = addY(t, i);
    if (dow(cand) === 5) {
      freeDate = cand;
      break;
    }
  }
  const st = ST();
  const wsMin = toMin(st.workStart);
  const weMin = toMin(st.workEnd);
  const busy = activeOn(freeDate).map((o) => [toMin(o.start), toMin(o.end)]).sort((a, b) => a[0] - b[0]);
  const freeSlots = [];
  let cur = wsMin;
  for (const [a, b] of busy) {
    if (a > cur && cur < weMin) freeSlots.push({ inicio: fmtH(fromMin(cur)), fim: fmtH(fromMin(Math.min(a, weMin))) });
    cur = Math.max(cur, b);
  }
  if (cur < weMin) freeSlots.push({ inicio: fmtH(fromMin(cur)), fim: fmtH(fromMin(weMin)) });
  const wSt = weekStats(ws);
  const catStats = {};
  for (const [cid, info] of Object.entries(wSt.cats)) {
    catStats[cat(cid).name] = {
      atividades: Math.round(info.plan / 60),
      concluidas: Math.round(info.done / 60),
      horas: (info.plan / 60).toFixed(1)
    };
  }
  try {
    const { data } = await api.post("/assistant/chat", {
      message: text,
      context: {
        today: t,
        todayLabel: fmtDL(t),
        tomorrow: tom,
        tomorrowLabel: fmtDL(tom),
        freeDayLabel: `em ${fmtDL(freeDate)}`,
        activities,
        pendingSuggestions,
        freeSlots,
        stats: {
          periodLabel: `Semana de ${weekLabel(ws)}`,
          total: wSt.total,
          concluida: wSt.done,
          pendente: wSt.pend,
          cancelada: wSt.canc,
          rate: wSt.rate,
          categories: catStats
        }
      }
    });
    m.text = data.text || "";
    m.thinking = false;
    if (data.proposal && Array.isArray(data.proposal.acoes) && data.proposal.acoes.length) {
      const pid = "p" + uid();
      S.chat.proposals.set(pid, {
        resumo: data.proposal.resumo,
        acoes: data.proposal.acoes,
        state: "open"
      });
      m.proposals = [pid];
    }
  } catch {
    m.thinking = false;
    if (pendingSuggestions.length && (text.toLowerCase().includes("organiz") || text.toLowerCase().includes("pend"))) {
      const valid = pendingSuggestions.filter((s) => !s.conflict && s.date);
      if (valid.length) {
        const pid = "p" + uid();
        S.chat.proposals.set(pid, {
          resumo: `Reorganizar ${valid.length} pendência(s) na próxima semana`,
          acoes: valid.map((s) => ({
            tipo: "mover",
            chave: s.key,
            data: s.date,
            inicio: s.start,
            fim: s.end,
            desc: `Mover “${s.title}” de ${s.oldLabel} para ${s.newLabel}`
          })),
          state: "open"
        });
        m.proposals = [pid];
        m.text = `Preparei a remarcação de **${valid.length}** pendência(s) para horários livres da próxima semana. Confirme abaixo:`;
      } else {
        m.text = "Suas pendências possuem prazo fixo vencido. Revise na aba **Pendências**.";
      }
    } else {
      m.text = `Resumo da sua semana (${weekLabel(ws)}): **${wSt.total}** atividades programadas, **${wSt.done}** concluídas (**${wSt.rate}%**) e **${wSt.pend}** pendentes.`;
    }
  } finally {
    S.chat.busy = false;
    renderChat();
  }
}
export function applyProposal(pid) {
  const p = S.chat.proposals.get(pid);
  if (!p || p.state !== "open" || S.readOnly) return;
  for (const a of p.acoes) {
    const o = findOcc(a.chave);
    if (!o) continue;
    if (a.tipo === "mover") {
      const patch = { date: a.data, start: a.inicio, end: a.fim, status: "planejada" };
      if (!o.rec) patch.kept = false;
      patchOcc(o, patch, { hist: `Movida pelo assistente de ${fmtDW(o.date)} ${fmtH(o.start)} para ${fmtDW(a.data)} ${fmtH(a.inicio)}` });
    } else if (a.tipo === "status") {
      patchOcc(o, { status: a.status }, { hist: `${o.rec ? fmtD(o.origDate) + ": " : ""}marcada como ${STATUS[a.status].toLowerCase()} pelo assistente` });
    } else if (a.tipo === "apagar") {
      if (o.rec) patchOcc(o, { deleted: true });
      else delItem(o.id);
    }
  }
  p.state = "done";
  renderChat();
  toast("Alterações aplicadas.");
}
export let AG_FONTS = [[0.85, "Pequena"], [1, "Normal"], [1.15, "Média"], [1.3, "Grande"], [1.5, "Muito grande"]];
export function settingsHTML() {
  const st = ST();
  const ro = S.readOnly ? "disabled" : "";
  const perm = "Notification" in window ? Notification.permission : "unsupported";
  const push = S.webPush;
  const pushMessage = !push ? "Verificando a disponibilidade de notificações em segundo plano…" : !push.supported ? push.reason : !push.enabled ? push.reason || "O servidor ainda não foi configurado para Web Push." : push.subscribed ? `Ativo neste aparelho${push.devices > 1 ? ` · ${push.devices} aparelhos conectados` : ""}.` : "Ative para receber avisos mesmo com a Agenda fechada.";
  const curTheme = document.documentElement.hasAttribute("data-mixed") ? "misto" : document.documentElement.getAttribute("data-theme") || "dark";
  return `<section class="page pform">
  <div class="page-h"><div><h1>Ajustes</h1></div></div>
  <div class="app-ver muted small">Versão do arquivo: <b>${APP_VERSION}</b></div>
  <div class="card"><h2 style="margin-bottom:10px">Aparência (MacBook, iPhone e iPad)</h2>
    <div class="seg" role="group">
      <button type="button" data-act="set-theme" data-val="dark" aria-pressed="${curTheme === "dark"}">Modo Escuro (Dark)</button>
      <button type="button" data-act="set-theme" data-val="light" aria-pressed="${curTheme === "light"}">Modo Claro (Light)</button>
      <button type="button" data-act="set-theme" data-val="misto" aria-pressed="${curTheme === "misto"}" title="Coluna lateral e a linha do PLANNER escuras; o resto claro">Modo Misto</button>
    </div>
  </div>
  <div class="card"><h2 style="margin-bottom:10px">Foto do Pastor (Tela de Acesso & Perfil)</h2>
    <div style="display:flex;align-items:center;gap:18px;flex-wrap:wrap">
      <div style="position:relative;width:84px;height:84px;border-radius:50%;overflow:hidden;border:3px solid var(--accent);box-shadow:0 6px 20px color-mix(in srgb, var(--accent) 35%, transparent);background:var(--surface)">
        <img id="avatar-preview-img" src="${getPastorAvatar()}" alt="Foto do Pastor" style="width:100%;height:100%;object-fit:cover;display:block">
      </div>
      <div style="display:flex;flex-direction:column;gap:8px">
        <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
          <label class="btn btn-sm btn-primary" style="cursor:pointer;margin:0">
            <svg class="i" viewBox="0 0 24 24" style="width:15px;height:15px"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/></svg>
            Escolher Nova Foto
            <input type="file" id="inp-avatar-upload" accept="image/*" style="display:none">
          </label>
          <button class="btn btn-sm" id="btn-avatar-reset" type="button">Restaurar Foto Original</button>
        </div>
      </div>
    </div>
  </div>
  <div class="card"><h2 style="margin-bottom:10px">Tamanho da letra da agenda</h2>
    <div class="seg" role="group">${AG_FONTS.map(([v, l]) => `<button type="button" data-act="set-agfont" data-val="${v}" aria-pressed="${(+st.agFont || 1) === v}" style="font-size:${Math.round(13 * v)}px">${l}</button>`).join("")}</div>
  </div>
  <div class="card"><h2 style="margin-bottom:10px">Itinerário pastoral</h2>
    <div class="bk-auto" style="margin-bottom:0"><span><b>Santo Amaro e Jd. Prudência</b><small class="muted">${(() => {
    const d = escData();
    if (!d.rows.length) return "Ainda não há itinerário. Abra para gerar.";
    const sm = escSummary(d.rows);
    return `${fmtD(d.start + "-01")} a ${fmtD(escEnd(d))} · ${d.rows.length} linhas · ${sm.ok} aprovadas`;
  })()}</small></span><button type="button" class="btn btn-primary btn-sm" data-act="escala">Abrir o itinerário</button></div>
  </div>
  <div class="card"><h2 style="margin-bottom:10px">Anexos e notas</h2>
    <div class="bk-auto" style="margin-bottom:8px"><span><b>Anexos de todos os compromissos</b><small class="muted">Escolha o ano e veja os meses em grade</small></span><button type="button" class="btn btn-primary btn-sm" data-act="ax-comp">Ver anexos do ano</button></div>
    <div class="bk-auto" style="margin-bottom:0"><span><b>Notas e documentos das pastas</b><small class="muted">Notas fiscais, arquivos do dia e Porta-arquivos · semana, mês ou ano · grade ou lista</small></span><button type="button" class="btn btn-primary btn-sm" data-act="ax-pastas">Ver notas e documentos</button></div>
  </div>
  <div class="card fd-card"><h2 style="margin-bottom:10px">Porta-arquivos</h2>
    ${fdTreeHTML()}
  </div>
  <div class="card"><h2 style="margin-bottom:10px">Anotações para melhora deste aplicativo</h2>
    <div class="id-body id-inline">${ideiasBody()}</div>
  </div>
  <div class="card"><h2 style="margin-bottom:6px">Mensagens de aniversário</h2>
    <p class="muted small" style="margin:0 0 10px">Use <b>{nome}</b> para o primeiro nome da pessoa e <b>{igreja}</b> para o nome da igreja. As mudanças são salvas ao sair do campo.</p>
    <div class="bm-list">${bdayTemplates().map((x, i) => `<div class="bm-row"><input class="inp bm-t" data-bm-t="${i}" value="${esc(x.t)}" maxlength="30" aria-label="Nome da mensagem ${i + 1}"><textarea class="inp bm-m" data-bm-m="${i}" rows="2" aria-label="Texto da mensagem ${i + 1}">${esc(x.m)}</textarea></div>`).join("")}</div>
    <div style="margin-top:8px;display:flex;gap:8px"><button type="button" class="btn btn-sm" data-act="bm-add">+ Nova mensagem</button><button type="button" class="btn btn-sm" data-act="bm-reset">Restaurar as mensagens originais</button></div>
  </div>
  <div class="card"><h2 style="margin-bottom:10px">Estudos e revisões</h2>
    <div class="bk-auto"><span><b>Revisões na agenda</b><small class="muted">Quando ocultas, continuam no botão “Revisar” e na lista Hoje</small></span><div class="seg" role="group"><button type="button" data-act="set-showrevs" data-val="on" aria-pressed="${st.showRevs !== false}">Mostrar</button><button type="button" data-act="set-showrevs" data-val="off" aria-pressed="${st.showRevs === false}">Ocultar</button></div></div>
    <div class="bk-auto" style="margin-bottom:0"><span><b>Máximo de revisões por dia</b><small class="muted">As que passarem do limite vão para os dias seguintes</small></span><div class="seg" role="group">${[[0, "Sem limite"], [2, "2"], [3, "3"], [4, "4"], [5, "5"], [6, "6"], [8, "8"]].map(([v, l]) => `<button type="button" data-act="set-revlim" data-val="${v}" aria-pressed="${(+st.revPerDay || 0) === v}">${l}</button>`).join("")}</div></div>
  </div>
  <div class="card"><h2 style="margin-bottom:12px">Horário útil e pendências</h2>
    <div class="form-grid"><label class="field" for="s-ws">Começa às<input type="time" id="s-ws" value="${st.workStart}" ${ro}></label><label class="field" for="s-we">Termina às<input type="time" id="s-we" value="${st.workEnd}" ${ro}></label></div>
    <div class="field" style="margin-top:12px">Dias úteis<div class="days">${[0, 1, 2, 3, 4, 5, 6].map(
    (g) => `<label><input type="checkbox" data-sday="${g}" ${st.workDays.includes(g) ? "checked" : ""} ${ro}>${WD[g]}</label>`
  ).join("")}</div></div></div>
  <div class="card"><h2 style="margin-bottom:12px">Categorias e cores</h2>
    <div id="catlist">${st.categories.map(
    (c, i) => `<div class="catedit"><input type="color" value="${safeColor(
      c.color
    )}" data-catcolor="${i}" aria-label="Cor de ${esc(c.name)}" ${ro}><input class="inp" value="${esc(
      c.name
    )}" data-catname="${i}" aria-label="Nome da categoria" ${ro}><button class="btn btn-sm btn-danger" data-act="catdel" data-i="${i}" ${ro || st.categories.length <= 1 ? "disabled" : ""}>Remover</button></div>`
  ).join("")}</div>
    <button class="btn btn-sm" data-act="catadd" ${ro}>Adicionar categoria</button></div>
  <div class="card"><h2 style="margin-bottom:8px">Notificações</h2>
    <div class="actions">${perm === "default" ? '<button class="btn btn-sm" data-act="notifperm">Ativar avisos do navegador</button>' : ""}<button class="btn btn-sm" data-act="notiftest">Testar lembrete</button></div></div>
  ${push?.supported && push?.enabled ? `    <div class="card"><h2 style="margin-bottom:8px">Notificações Push</h2>
    <div class="actions">${push?.supported && push?.enabled ? push.subscribed ? '<button class="btn btn-sm" data-act="webpush-test">Enviar teste Push</button><button class="btn btn-sm" data-act="webpush-disable">Desativar neste aparelho</button>' : '<button class="btn btn-sm btn-primary" data-act="webpush-enable">Ativar notificações Push</button>' : ""}</div></div>` : ""}
  <div class="card"><h2 style="margin-bottom:8px">Seus dados</h2>
    <div class="bk-auto"><span><b>Cópia de segurança automática toda semana</b><small class="muted">${(() => {
    const lb = lastBackup();
    return validY(lb) ? `Última cópia: ${fmtDW(lb)} · próxima: ${fmtDW(addY(lb, 7))}` : "Nenhuma cópia salva ainda";
  })()} · o arquivo vai para a pasta Downloads</small></span><div class="seg" role="group"><button type="button" data-act="set-autobk" data-val="on" aria-pressed="${st.autoBackup !== false}">Ligada</button><button type="button" data-act="set-autobk" data-val="off" aria-pressed="${st.autoBackup === false}">Desligada</button></div></div>
    <div class="actions"><button class="btn btn-sm" data-act="export">${ic(
    "dl",
    16
  )} Exportar cópia de segurança</button><button class="btn btn-sm" data-act="apple-cal">${ic("dl", 16)} Enviar Apple</button><label class="btn btn-sm">Importar cópia<input type="file" id="imp" accept=".json,application/json" hidden ${ro}></label><button class="btn btn-sm" data-act="seed" ${ro}>Carregar semana de exemplo</button><button class="btn btn-sm btn-danger" data-act="wipe" ${ro}>Apagar todas as atividades</button></div></div>
</section>`;
}
export function renderPop() {
  const root = $("#pop-root");
  if (!root) return;
  if (!S.popOpen) {
    root.innerHTML = "";
    return;
  }
  const list = S.notifs.slice(0, 30);
  root.innerHTML = `<div class="pop" role="dialog" aria-label="Notificações"><div class="pop-h"><b>Notificações</b>${list.some((n) => !n.read) ? '<button class="btn btn-sm" data-act="readall">Marcar como lidas</button>' : ""}</div>${list.length ? list.map(
    (n) => `<div class="nrow ${n.read ? "" : "unread"}"><b>${esc(n.title)}</b>${esc(
      n.body
    )}<br><small class="num">${new Date(n.at).toLocaleString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit"
    })}</small></div>`
  ).join("") : '<div class="nrow muted">Nenhuma notificação ainda. Lembretes e remarcações aparecem aqui.</div>'}</div>`;
}
