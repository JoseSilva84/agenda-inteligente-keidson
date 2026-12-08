// @ts-nocheck
import { api } from '../services/api';
import {
  LSK, PRIO, addY, clone, dow, fmtD, fmtDW, fmtH, fromMin, nowMin,
  parse, plural, toMin, todayY, weekStart
} from './agendaHelpers';
import { DEFAULT_SETTINGS, FileStore, normSettings, stableStr, toast } from './agendaStorage';
import {
  clearItinOnce, defaultModelGoal, ensurePrayerItem, ensureRotinaItem, importMembersOnce,
  migrateHolidays, seedPrayerNames, seedQuartas2027, seedSabados2027
} from './agendaModals';

export let S = {
  items: /* @__PURE__ */ new Map(),
  travels: /* @__PURE__ */ new Map(),
  people: /* @__PURE__ */ new Map(),
  peopleTab: "aniversario",
  settings: null,
  notifs: [],
  webPush: null,
  tab: "agenda",
  view: typeof window !== "undefined" && window.innerWidth < 720 ? "day" : "week",
  cursor: todayY(),
  customDays: [],
  multiSelectMode: false,
  hidden: /* @__PURE__ */ new Set(),
  q: "",
  listRange: "next",
  listKind: "atividades",
  listStatus: "all",
  storage: "loading",
  readOnly: false,
  loaded: false,
  gotData: false,
  loadSlow: false,
  loadErr: null,
  sumWeek: weekStart(todayY()),
  dragging: false,
  pendingRender: false,
  scroll: void 0,
  suppressClick: 0,
  pendEdits: {},
  lastDay: todayY(),
  popOpen: false,
  sideHidden: (() => {
    try {
      return localStorage.getItem(LSK + ":side") === "1";
    } catch {
      return false;
    }
  })(),
  touchLocked: (() => {
    try {
      const saved = localStorage.getItem(LSK + ":touchLock");
      if (saved === "1" || saved === "0") return saved === "1";
    } catch {
    }
    if (typeof window !== "undefined") {
      return window.innerWidth <= 900 || window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
    }
    return false;
  })(),
  clip: null,
  pasteMode: false,
  revShow: /* @__PURE__ */ new Set(),
  revHide: /* @__PURE__ */ new Set(),
  msel: /* @__PURE__ */ new Set(),
  selMode: false,
  lastTap: null,
  hoverEl: null,
  hoverSlot: null,
  _gridDays: [],
  chat: {
    turns: [],
    msgs: [],
    busy: false,
    ctl: null,
    proposals: /* @__PURE__ */ new Map(),
    disabled: null
  },
  onRender: null,
  onAfterLoad: null
};
export let ST = () => S.settings || DEFAULT_SETTINGS();
export let ensureSettings = () => {
  if (!S.settings) S.settings = DEFAULT_SETTINGS();
  return S.settings;
};
export let cat = (id) => ST().categories.find((c) => c.id === id) || { id: "", name: "Sem categoria", color: "#7A8199" };
export let colorOf = (it) => it && it.color || cat(it && it.category).color;
export let ACT_PALETTE = ["#D50000", "#FF3D00", "#FF6D00", "#FFAB00", "#FFD600", "#AEEA00", "#00C853", "#00897B", "#00B8D4", "#2962FF", "#1A237E", "#6200EA", "#AA00FF", "#C51162", "#5D4037", "#212121"];
export let isRec = (it) => !!(it && it.recur && it.recur.freq && it.recur.freq !== "none");
export function currentDoc(id) {
  if (id === "settings") return S.settings ? { ...S.settings, kind: "settings" } : null;
  if (id === "notifs") return { kind: "notifs", items: S.notifs.slice(0, 50) };
  const it = S.items.get(id) || S.travels.get(id) || S.people.get(id);
  if (!it) return null;
  return clone(it);
}
export let Undo = {
  shadow: /* @__PURE__ */ new Map(),
  undo: [],
  redo: [],
  pending: null,
  applying: false,
  seedAll() {
    this.shadow = /* @__PURE__ */ new Map();
    for (const m of [S.items, S.travels, S.people]) {
      for (const [id] of m) this.shadow.set(id, stableStr(currentDoc(id)));
    }
    if (S.settings) this.shadow.set("settings", stableStr(currentDoc("settings")));
  },
  record(docId) {
    if (docId === "notifs") return;
    const cur = stableStr(currentDoc(docId));
    const prev = this.shadow.has(docId) ? this.shadow.get(docId) : null;
    if (cur === null) this.shadow.delete(docId);
    else this.shadow.set(docId, cur);
    if (this.applying || prev === cur) return;
    if (!this.pending) {
      this.pending = [];
      setTimeout(() => {
        const g = this.pending;
        this.pending = null;
        if (g && g.length) {
          this.undo.push(g);
          if (this.undo.length > 60) this.undo.shift();
          this.redo = [];
        }
      }, 0);
    }
    const e = this.pending.find((x) => x.id === docId);
    if (e) e.next = cur;
    else this.pending.push({ id: docId, prev, next: cur });
  },
  label(g) {
    const e = g[0];
    const v = JSON.parse(e.prev || e.next || "null") || {};
    const what = v.title || v.name || (e.id === "settings" ? "ajustes" : "");
    return (what ? `“${what}”` : "") + (g.length > 1 ? ` e mais ${g.length - 1}` : "");
  },
  apply(g, dir) {
    this.applying = true;
    for (const e of g) {
      const raw = dir === "undo" ? e.prev : e.next;
      const val = raw ? JSON.parse(raw) : null;
      if (e.id === "settings") S.settings = val ? normSettings(val) : null;
      else {
        S.items.delete(e.id);
        S.travels.delete(e.id);
        S.people.delete(e.id);
        if (val) {
          const map = val.kind === "activity" ? S.items : val.kind === "travel" ? S.travels : val.kind === "person" ? S.people : null;
          if (map) map.set(e.id, { ...val, id: e.id });
        }
      }
      Store.write(e.id);
    }
    this.applying = false;
    S.onRender && S.onRender();
  },
  doUndo() {
    if (this.pending && this.pending.length) {
      this.undo.push(this.pending);
      this.pending = null;
    }
    const g = this.undo.pop();
    if (!g) {
      toast("Nada para desfazer.");
      return;
    }
    this.apply(g, "undo");
    this.redo.push(g);
    toast(`Desfeito ${this.label(g)}. ⌘+Shift+Z refaz.`);
  },
  doRedo() {
    const g = this.redo.pop();
    if (!g) {
      toast("Nada para refazer.");
      return;
    }
    this.apply(g, "redo");
    this.undo.push(g);
    toast(`Refeito ${this.label(g)}.`);
  }
};
export let Store = {
  loadItems(items) {
    const restored = [];
    for (const it of items || []) {
      if (!it.goal?.enabled) {
        const goal = defaultModelGoal(it);
        if (goal) {
          it.goal = goal;
          restored.push(it);
        }
      }
      S.items.set(it.id, it);
    }
    return restored;
  },
  async start() {
    this.loadLocalCache();
    try {
      const { data } = await api.get("/agenda/bootstrap");
      S.items.clear();
      S.travels.clear();
      S.people.clear();
      const restoredGoals = this.loadItems(data.items);
      for (const tr of data.travels || []) S.travels.set(tr.id, tr);
      for (const pe of data.people || []) S.people.set(pe.id, pe);
      S.settings = data.settings ? normSettings(data.settings) : DEFAULT_SETTINGS();
      S.notifs = data.notifs || [];
      S.storage = data.storage === "postgresql" ? "postgresql" : "cloud";
      S.loaded = true;
      S.gotData = true;
      migrateHolidays();
      importMembersOnce();
      ensurePrayerItem();
      seedPrayerNames();
      ensureRotinaItem();
      try {
        seedQuartas2027();
      } catch {
      }
      try {
        seedSabados2027();
      } catch {
      }
      try {
        clearItinOnce();
      } catch {
      }
      this.saveLocal();
      await Promise.allSettled(restoredGoals.map((it) => api.put(`/agenda/doc/${encodeURIComponent(it.id)}`, it)));
      Undo.seedAll();
      S.onAfterLoad && S.onAfterLoad();
      S.onRender && S.onRender();
    } catch {
      S.storage = "local";
      S.loaded = true;
      S.gotData = true;
      migrateHolidays();
      importMembersOnce();
      ensurePrayerItem();
      seedPrayerNames();
      ensureRotinaItem();
      try {
        seedQuartas2027();
      } catch {
      }
      try {
        seedSabados2027();
      } catch {
      }
      try {
        clearItinOnce();
      } catch {
      }
      Undo.seedAll();
      S.onAfterLoad && S.onAfterLoad();
      S.onRender && S.onRender();
    }
  },
  loadLocalCache() {
    try {
      const raw = localStorage.getItem(LSK);
      if (raw) {
        const o = JSON.parse(raw);
        this.loadItems(o.items);
        for (const tr of o.travels || []) S.travels.set(tr.id, tr);
        for (const pe of o.people || []) S.people.set(pe.id, pe);
        S.settings = o.settings ? normSettings(o.settings) : null;
        S.notifs = o.notifs || [];
      }
    } catch {
    }
  },
  saveLocal() {
    try {
      localStorage.setItem(
        LSK,
        JSON.stringify({
          items: [...S.items.values()],
          travels: [...S.travels.values()],
          people: [...S.people.values()],
          settings: S.settings,
          notifs: S.notifs.slice(0, 50)
        })
      );
    } catch {
    }
  },
  async write(docId) {
    Undo.record(docId);
    this.saveLocal();
    const data = currentDoc(docId);
    try {
      if (data) {
        await api.put(`/agenda/doc/${encodeURIComponent(docId)}`, data);
      } else {
        await api.delete(`/agenda/doc/${encodeURIComponent(docId)}`);
      }
    } catch {
    }
  }
};
export function maybeDeleteAsset(aid) {
  if (!aid) return;
  const used = () => [...S.items.values()].some((it) => (it.files || []).some((f) => f.id === aid)) || [...S.people.values()].some((pe) => (pe.files || []).some((f) => f.id === aid));
  if (used()) return;
  setTimeout(() => {
    if (!used()) Promise.resolve().then(() => FileStore.del(aid)).catch(() => {
    });
  }, 5 * 6e4);
}
export function matches(it, d) {
  const r = it.recur;
  if (d < it.date) return false;
  if (r.until && d > r.until) return false;
  switch (r.freq) {
    case "daily":
      return true;
    case "weekdays": {
      const g = dow(d);
      return g >= 1 && g <= 5;
    }
    case "weekly":
      return (r.days && r.days.length ? r.days : [dow(it.date)]).includes(dow(d));
    case "monthly":
      return parse(d).getDate() === parse(it.date).getDate();
    case "custom":
      return (r.dates || []).includes(d);
  }
  return false;
}
export function occ(it, origDate, ov) {
  const rec = isRec(it);
  return {
    key: rec ? it.id + "@" + origDate : it.id,
    id: it.id,
    item: it,
    origDate,
    date: ov && ov.date || origDate,
    start: ov && ov.start || it.start,
    end: ov && ov.end || it.end,
    status: rec ? ov && ov.status || (it.project && it.status === "concluida" ? "concluida" : "planejada") : it.status || "planejada",
    rec
  };
}
export function expand(from, to) {
  const out = [];
  for (const it of S.items.values()) {
    if (!isRec(it)) {
      if (it.date >= from && it.date <= to) out.push(occ(it, it.date, null));
      continue;
    }
    let lo = addY(from, -31);
    if (it.date > lo) lo = it.date;
    let hi = addY(to, 31);
    if (it.recur.until && it.recur.until < hi) hi = it.recur.until;
    for (let d = lo, n = 0; d <= hi && n < 1e3; d = addY(d, 1), n++) {
      if (!matches(it, d)) continue;
      const ov = it.overrides && it.overrides[d];
      if (ov && ov.deleted) continue;
      const o = occ(it, d, ov);
      if (o.date >= from && o.date <= to) out.push(o);
    }
  }
  return out.sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
}
export function subOccs(from, to) {
  const out = [];
  for (const it of S.items.values()) {
    const subs = it.subtasks || [];
    const n = subs.length;
    subs.forEach((x, i) => {
      if (!x.date || !x.start || x.date < from || x.date > to) return;
      const e = Math.min(1439, toMin(x.start) + Math.max(5, +x.dur || 30));
      out.push({
        key: "sub:" + it.id + ":" + x.id,
        id: it.id,
        item: it,
        sub: x,
        subNo: i + 1,
        n,
        date: x.date,
        start: x.start,
        end: fromMin(e),
        status: x.done ? "concluida" : "planejada",
        rec: false,
        isSub: true
      });
    });
  }
  return out;
}
export let withSubs = (list, from, to) => list.concat(subOccs(from, to)).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
export let occTitle = (o) => o.isSub ? `${o.subNo}/${o.n} ${o.sub.text} · ${o.item.title}` : o.item.title;
export let parentKey = (it) => isRec(it) ? it.id + "@" + it.date : it.id;
export function findOcc(key) {
  if (!key) return null;
  if (key.startsWith("sub:")) {
    const [, id] = key.split(":");
    const it2 = S.items.get(id);
    if (!it2) return null;
    return subOccs("0000-01-01", "9999-12-31").find((o) => o.key === key) || null;
  }
  const i = key.indexOf("@");
  if (i > 0) {
    const id = key.slice(0, i);
    const d = key.slice(i + 1);
    const it2 = S.items.get(id);
    if (!it2 || !isRec(it2)) return null;
    return occ(it2, d, it2.overrides && it2.overrides[d]);
  }
  const it = S.items.get(key);
  return it ? occ(it, it.date, null) : null;
}
export function effStatus(o) {
  if (o.status === "planejada") {
    const t = todayY();
    if (o.date < t || o.date === t && toMin(o.end) <= nowMin()) return "pendente";
  }
  return o.status;
}
export let visible = (list) => list.filter((o) => !S.hidden.has(o.item.category || ""));
export let activeOn = (d) => expand(d, d).filter((o) => !["cancelada", "reagendada"].includes(o.status));
export let overlaps = (o, list) => list.filter((x) => x.key !== o.key && toMin(x.start) < toMin(o.end) && toMin(o.start) < toMin(x.end));
export function travelSegs(d) {
  const out = [];
  for (const tr of S.travels.values()) {
    if (d < tr.date || d > tr.endDate) continue;
    if (Array.isArray(tr.slots) && tr.slots.length) {
      for (const sl of tr.slots) if (sl.date === d && toMin(sl.end) > toMin(sl.start)) out.push({ tr, s: toMin(sl.start), e: toMin(sl.end) });
      continue;
    }
    const s0 = d === tr.date ? toMin(tr.start) : 0;
    const e0 = d === tr.endDate ? toMin(tr.end) : 1440;
    if (e0 > s0) out.push({ tr, s: s0, e: e0 });
  }
  return out;
}
export const tripSegs = (d) => travelSegs(d).filter((x) => !x.tr.holiday);
export const holSegs = (d) => travelSegs(d).filter((x) => x.tr.holiday);
export let travelText = (tr) => !tr.rtype || tr.rtype === "viagem" ? `${tr.title || "Viagem"} · saída ${fmtDW(tr.date)} ${fmtH(tr.start)} · retorno ${fmtDW(tr.endDate)} ${fmtH(tr.end)}` : Array.isArray(tr.slots) && tr.slots.length ? `Reservado${tr.title ? " · " + tr.title : ""} · ${tr.slots.length} ${plural(tr.slots.length, "dia", "dias")} entre ${fmtDW(tr.date)} e ${fmtDW(tr.endDate)}` : `${tr.rtype === "ferias" ? "Férias" : "Reservado"}${tr.title ? " · " + tr.title : ""} · de ${fmtDW(tr.date)} ${fmtH(tr.start)} a ${fmtDW(tr.endDate)} ${fmtH(tr.end)}`;
export function pendingOccs() {
  const t = todayY();
  return expand(addY(t, -30), addY(t, -1)).filter((o) => {
    if (effStatus(o) !== "pendente") return false;
    if (o.item.autoResched === false) return false;
    if (o.rec) {
      const ov = o.item.overrides && o.item.overrides[o.origDate];
      if (ov && ov.kept) return false;
    } else if (o.item.kept) return false;
    return true;
  });
}
export function findSlot(o, taken) {
  const st = ST();
  const ws = toMin(st.workStart);
  const we = toMin(st.workEnd);
  const dur = Math.max(15, toMin(o.end) - toMin(o.start));
  const tomorrow = addY(todayY(), 1);
  const nextWeek = addY(weekStart(o.date), 7);
  let d = o.item.fixed ? tomorrow : nextWeek > tomorrow ? nextWeek : tomorrow;
  const deadline = o.item.fixed && o.item.deadline ? o.item.deadline : null;
  if (deadline && deadline < tomorrow) {
    return { o, conflict: `O prazo fixo (${fmtD(deadline)}) já passou. Escolha um novo horário.` };
  }
  for (let i = 0; i < 28; i++, d = addY(d, 1)) {
    if (deadline && d > deadline) {
      return { o, conflict: `Prazo fixo em ${fmtD(deadline)}: não há horário livre antes dele.` };
    }
    if (!st.workDays.includes(dow(d))) continue;
    const busy = activeOn(d).filter((x) => x.key !== o.key).map((x) => [toMin(x.start), toMin(x.end)]).concat(taken[d] || [], travelSegs(d).map((x) => [x.s, x.e]));
    const free = (s2) => s2 >= ws && s2 + dur <= we && !busy.some(([a, b]) => s2 < b && a < s2 + dur);
    let s = null;
    const pref = toMin(o.start);
    if (free(pref)) s = pref;
    else {
      for (let m = ws; m + dur <= we; m += 30) {
        if (free(m)) {
          s = m;
          break;
        }
      }
    }
    if (s !== null) {
      (taken[d] = taken[d] || []).push([s, s + dur]);
      return { o, date: d, start: fromMin(s), end: fromMin(s + dur) };
    }
  }
  return { o, conflict: "Nenhum horário livre nas próximas 4 semanas." };
}
export function suggestAll() {
  const list = pendingOccs().sort(
    (a, b) => PRIO[a.item.priority || "media"].w - PRIO[b.item.priority || "media"].w || (a.date + a.start).localeCompare(b.date + b.start)
  );
  const taken = {};
  return list.map((o) => findSlot(o, taken));
}
