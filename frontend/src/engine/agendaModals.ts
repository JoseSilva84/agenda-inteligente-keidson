// @ts-nocheck
import { verifyPasswordApi } from '../services/api';
import {
  MONTHS, REMINDERS, STATUS, WD, addY, classifyFile, clone, dayDiff,
  dow, esc, extractYouTubeId, fmtD, fmtDL, fmtDW, fmtDur, fmtH, fromMin,
  ic, isYouTubeUrl, noteToHtml, noteToPlain, nowMin, pad, parse, plural,
  safeColor, toMin, todayY, triggerBrowserDownload, uid, validT, validY,
  weekStart, ymd
} from './agendaHelpers';
import { FileStore, compressImage, inferMimeType, renderPdf, toast } from './agendaStorage';
import {
  ACT_PALETTE, S, ST, Store, activeOn, cat, colorOf, effStatus,
  ensureSettings, expand, findOcc, isRec, matches, maybeDeleteAsset,
  occ, overlaps, parentKey, suggestAll, travelSegs, travelText
} from './agendaCore';
import {
  $, $$, GOAL_WD, GOAL_WDN, PTYPES, applySug, askRevRate, cleanTStyle,
  delItem, goalCellsHTML, goalDaysHTML, goalDefaultDays, goalPlan,
  goalStats, gridHTML, isStudyIt, isVisit, normTxt, openProjectForm,
  peopleOn, planStatusHTML, putItem, readStudyQs, render, saveSettings,
  setStudyQs, setStudyTopic, studyQsRows, studySessionHTML,
  syncWeekLabel, tFamily, tfmtPopHTML, toggleGoalCell, updateHeader,
  waBtn, warnConflicts, weekColW
} from './agendaRenderers';

export let MODEL_CATEGORIES2 = [
  { id: "espiritual", name: "Devoção & Rotina", color: "#C5CA30" },
  { id: "trabalho", name: "Ministério & Trabalho", color: "#5B7CFA" },
  { id: "familia", name: "Família & Pessoal", color: "#48A999" },
  { id: "estudos", name: "Estudos", color: "#8B5CF6" },
  { id: "saude", name: "Saúde", color: "#0E9F6E" },
  { id: "pessoal", name: "Pessoal", color: "#E8811A" },
  { id: "reunioes", name: "Reuniões", color: "#DB3F78" },
  { id: "feriado", name: "Feriado", color: "#1E3A8A" },
  { id: "aniversariantes", name: "Aniversariantes", color: "#E0A100" },
  { id: "diasprof", name: "Dias profissionais", color: "#0F8C8C" }
];
export function defaultModelGoal(item) {
  const title = String(item.title || "").trim().toLocaleUpperCase("pt-BR");
  const daily = item.recur?.freq === "daily";
  if (item.id === "m_licao" || daily && title === "LIÇÃO" && item.start === "04:00" && item.end === "04:15") {
    return { enabled: true, target: 7, done: 5 };
  }
  if (item.id === "m_biblia" || daily && title === "BÍBLIA" && item.start === "04:15" && item.end === "04:45") {
    return { enabled: true, target: 30, done: 22 };
  }
  return null;
}
export function buildModelData2() {
  const t = todayY();
  const ws = weekStart(t);
  const d = (i) => addY(ws, i);
  const pastOverrides = {};
  for (let i = 0; i < 7; i++) {
    const dayStr = d(i);
    if (dayStr < t) {
      pastOverrides[dayStr] = { status: "concluida" };
    }
  }
  const mk = (idSuffix, date, start, end, title, category, extra = {}) => ({
    id: "m_" + idSuffix,
    kind: "activity",
    title,
    date,
    start,
    end,
    status: extra.status || "planejada",
    category,
    priority: extra.priority || "media",
    recur: extra.recur || { freq: "none" },
    reminder: extra.reminder ?? 30,
    fixed: !!extra.fixed,
    deadline: extra.deadline || "",
    autoResched: extra.autoResched !== false,
    notes: extra.notes || "",
    goal: extra.goal ?? defaultModelGoal({ id: "m_" + idSuffix }) ?? { enabled: false, target: 5, done: 0 },
    subtasks: extra.subtasks || [],
    links: extra.links || [],
    files: extra.files || [],
    history: [{ at: Date.now() - 864e5, text: "Criada no modelo da agenda" }],
    overrides: extra.overrides || {},
    createdAt: Date.now() - 864e5
  });
  const items = [
    // Rotina devocional da madrugada (4h às 5h) - aparece em HOJE na barra lateral
    mk("licao", d(0), "04:00", "04:15", "LIÇÃO", "espiritual", {
      recur: { freq: "daily", days: [], until: "" },
      autoResched: false,
      overrides: { ...pastOverrides }
    }),
    mk("biblia", d(0), "04:15", "04:45", "BÍBLIA", "espiritual", {
      recur: { freq: "daily", days: [], until: "" },
      autoResched: false,
      overrides: { ...pastOverrides }
    }),
    mk("espirito_profecia", d(0), "04:45", "05:00", "ESPÍRITO DE PROFECIA", "espiritual", {
      recur: { freq: "daily", days: [], until: "" },
      autoResched: false,
      overrides: { ...pastOverrides }
    }),
    // DOMINGO - d(0)
    mk("dom_treino1", d(0), "07:00", "08:00", "TREINO 1", "espiritual", { status: "concluida" }),
    mk("dom_almoco", d(0), "10:00", "14:00", "ALMOÇO JASON E FAMÍLIA", "familia", { status: "concluida" }),
    // SEGUNDA - d(1)
    mk("seg_gremio", d(1), "08:30", "08:45", "PEDIR TIRAR GRÊMIO MINISTÉRIO", "trabalho", { status: "concluida" }),
    mk("seg_samuel", d(1), "08:45", "09:00", "FALAR PR. SAMUEL", "trabalho", { status: "concluida" }),
    mk("seg_reembolso", d(1), "09:00", "09:15", "REEMBOLSO RENAN - BERMUDA", "trabalho", { status: "planejada", priority: "alta" }),
    mk("seg_teste", d(1), "09:30", "09:45", "Teste rápido", "trabalho", { status: "planejada" }),
    mk("seg_correr1", d(1), "11:00", "12:00", "CORRER 1", "espiritual", { status: "concluida" }),
    mk("seg_oracao", d(1), "12:00", "12:30", "ORAÇÃO", "espiritual", { status: "concluida" }),
    // TERÇA - d(2)
    mk("ter_msg", d(2), "07:00", "08:00", "ENVIAR MENSAGEM DESBRAVADORES", "trabalho", { status: "planejada" }),
    mk("ter_english", d(2), "08:00", "10:00", "STUDY ENGLISH", "espiritual", {
      status: "concluida",
      notes: "1. VOCABULARY"
    }),
    mk("ter_sangue", d(2), "10:00", "12:00", "DOAR SANGUE ALICE", "trabalho", { status: "planejada", priority: "alta" }),
    mk("ter_mic", d(2), "13:00", "13:15", "COMPRAR MICROFONE", "trabalho", { status: "concluida" }),
    // QUARTA - d(3)
    mk("qua_treino4", d(3), "10:00", "11:00", "TREINO 4", "espiritual", { status: "concluida" }),
    mk("qua_tecido", d(3), "11:00", "12:00", "COMPRAR TECIDO CAMISA", "trabalho", { status: "concluida" }),
    mk("qua_oracao", d(3), "12:00", "12:30", "ORAÇÃO", "espiritual", { status: "planejada", autoResched: false }),
    mk("qua_pedalar1", d(3), "12:30", "13:30", "PEDALAR 1", "espiritual", { status: "planejada" }),
    // QUINTA - d(4)
    mk("qui_oracao", d(4), "12:00", "12:30", "ORAÇÃO", "espiritual", { status: "planejada", autoResched: false }),
    // SEXTA - d(5) (e dia atual se aberto noutro dia)
    mk("sex_oracao", d(5), "12:00", "12:30", "ORAÇÃO", "espiritual", { status: "planejada", autoResched: false }),
    mk("sex_nadar3", t, "14:00", "15:00", "NADAR 3", "espiritual", { status: "planejada" }),
    mk("sex_english", t, "19:00", "20:00", "STUDY ENGLISH", "espiritual", { status: "planejada" }),
    // SÁBADO - d(6)
    mk("sab_oracao", d(6), "12:00", "12:30", "ORAÇÃO", "espiritual", { status: "planejada", autoResched: false })
  ];
  if (![d(1), d(3), d(4), d(5), d(6)].includes(t)) {
    items.push(mk("hoje_oracao", t, "12:00", "12:30", "ORAÇÃO", "espiritual", { status: "planejada", autoResched: false }));
  }
  const settings = {
    kind: "settings",
    mode: "confirm",
    workStart: "08:00",
    workEnd: "18:00",
    workDays: [1, 2, 3, 4, 5],
    categories: MODEL_CATEGORIES2,
    specialCats: true,
    categoryDefaultsMigrated: true
  };
  const notifs = [
    {
      id: "notif_modelo_1",
      at: Date.now() - 18e5,
      title: "Agenda Inteligente (Modo Offline)",
      body: "Visualização completa da agenda disponível sem internet. Todas as alterações ficam salvas neste dispositivo.",
      type: "reminder",
      read: false
    }
  ];
  return {
    storage: "local",
    settings,
    items,
    travels: [],
    people: [],
    notifs
  };
}
export function showModal(html, bind, opts = {}) {
  const wrap = document.createElement("div");
  wrap.className = "overlay";
  wrap.innerHTML = `<div class="modal ${opts.cls || ""}" role="dialog" aria-modal="true">${html}</div>`;
  const root = $("#modal-root");
  if (root) root.appendChild(wrap);
  wrap.addEventListener("mousedown", (e) => {
    if (e.target === wrap) closeModal(wrap);
  });
  wrap._onClose = opts.onClose;
  if (bind) bind(wrap);
  const f = wrap.querySelector("[autofocus]");
  if (f) f.focus();
  return wrap;
}
export function closeModal(w) {
  const root = $("#modal-root");
  w = w || root && root.lastElementChild;
  if (!w) return;
  if (w._onClose) w._onClose();
  w.remove();
  if (S.pendingRender) render();
}
export function richNotesFieldHTML(id, labelText, value, placeholder, ro, extraStyle = "") {
  const htmlVal = noteToHtml(value || "");
  const opt = (cmd, ico, lab, key) => `<button type="button" class="rte-opt" data-rte-cmd="${cmd}" role="menuitem"><span class="rte-ico">${ico}</span><span>${lab}</span>${key ? `<kbd>${key}</kbd>` : ""}</button>`;
  const toolbar = ro ? "" : `<div class="rte-menu" data-rte-for="${id}">
      <button type="button" class="rte-toggle" aria-haspopup="menu" aria-expanded="false" title="Formatar texto" aria-label="Formatar texto"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7V5h12v2"/><path d="M10 5v14"/><path d="M8 19h4"/><path d="M15 13h6"/><path d="M18 13v6"/></svg></button>
      <div class="rte-pop" role="menu" hidden>
        ${opt("bold", "<b>N</b>", "Negrito", "⌘B")}
        ${opt("italic", "<i>I</i>", "Itálico", "⌘I")}
        ${opt("underline", "<u>S</u>", "Sublinhado", "⌘U")}
        ${opt("strikeThrough", "<s>T</s>", "Tachado", "")}
        <span class="rte-hr" aria-hidden="true"></span>
        ${opt("insertOrderedList", "1.", "Lista numerada", "")}
        ${opt("insertUnorderedList", "•", "Lista com marcadores", "")}
        <span class="rte-hr" aria-hidden="true"></span>
        ${opt("removeFormat", "Tx", "Limpar formatação", "")}
      </div>
    </div>`;
  return `<div class="field rte-field" style="${extraStyle}">
  <div class="rte-header">
    <span class="rte-label">${labelText}</span>
    ${toolbar}
  </div>
  <div
    id="${id}"
    class="rte-editor"
    contenteditable="${ro ? "false" : "true"}"
    role="textbox"
    aria-multiline="true"
    aria-label="${esc(noteToPlain(labelText))}"
    data-placeholder=""
  >${htmlVal}</div>
</div>`;
}
export function getRichNoteVal(el) {
  if (!el) return "";
  const html = el.innerHTML.trim();
  const plain = (el.textContent || el.innerText || "").trim();
  if (!plain && !/<(ul|ol|li)\b/i.test(html)) return "";
  return html;
}
export function enhanceTime(inp) {
  if (inp._tm || inp.type !== "time") return;
  inp._tm = true;
  const proto = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");
  const ro = inp.readOnly || inp.disabled;
  const wrap = document.createElement("span");
  wrap.className = "tm" + (ro ? " is-ro" : "");
  wrap.innerHTML = `<input class="tm-p tm-h" type="text" inputmode="numeric" maxlength="2" autocomplete="off" aria-label="Hora" placeholder="--"${ro ? " readonly" : ""}><span class="tm-c">:</span><input class="tm-p tm-m" type="text" inputmode="numeric" maxlength="2" autocomplete="off" aria-label="Minutos" placeholder="--"${ro ? " readonly" : ""}>`;
  const hh = wrap.querySelector(".tm-h");
  const mm = wrap.querySelector(".tm-m");
  const show = (v) => {
    const m = /^(\d{1,2}):(\d{2})/.exec(v || "");
    hh.value = m ? m[1].padStart(2, "0") : "";
    mm.value = m ? m[2] : "";
  };
  show(proto.get.call(inp));
  inp.type = "hidden";
  Object.defineProperty(inp, "value", {
    configurable: true,
    get() {
      return proto.get.call(inp);
    },
    set(v) {
      proto.set.call(inp, v);
      show(v);
    }
  });
  const lab = inp.closest("label");
  if (lab) {
    lab.removeAttribute("for");
    lab.addEventListener("click", (e) => {
      if (!wrap.contains(e.target)) {
        e.preventDefault();
        hh.focus();
      }
    });
  }
  inp.after(wrap);
  const commit = () => {
    if (hh.value === "") return;
    const h = Math.min(23, +hh.value || 0);
    const m = Math.min(59, +(mm.value || 0));
    const v = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
    if (proto.get.call(inp) === v) return;
    proto.set.call(inp, v);
    inp.dispatchEvent(new Event("input", { bubbles: true }));
    inp.dispatchEvent(new Event("change", { bubbles: true }));
  };
  const toMinutes = () => {
    mm._skipSel = true;
    mm.focus();
    mm.select();
  };
  [hh, mm].forEach((el) => {
    el.addEventListener("focus", () => {
      if (el._skipSel) {
        el._skipSel = false;
        return;
      }
      el.select();
    });
    el.addEventListener("mouseup", (e) => e.preventDefault());
    el.addEventListener("mousedown", (e) => {
      if (document.activeElement === el) {
        e.preventDefault();
        el.select();
      }
    });
    el.addEventListener("keydown", (e) => {
      if (/^\d$/.test(e.key) && !e.metaKey && !e.ctrlKey && el.value.length >= 2 && el.selectionStart === el.selectionEnd) {
        el.value = "";
      }
    });
  });
  hh.addEventListener("input", () => {
    let v = hh.value.replace(/\D/g, "").slice(0, 2);
    if (v.length === 2 && +v > 23) v = "23";
    hh.value = v;
    if (v.length === 2 || v.length === 1 && +v > 2) {
      hh.value = v.padStart(2, "0");
      if (mm.value === "") mm.value = "00";
      commit();
      toMinutes();
    }
  });
  mm.addEventListener("input", () => {
    let v = mm.value.replace(/\D/g, "").slice(0, 2);
    if (v.length === 1 && +v > 5) v = "0" + v;
    if (v.length === 2 && +v > 59) v = "59";
    mm.value = v;
    if (v.length === 2) commit();
  });
  const step = (el, d) => {
    const isH = el === hh;
    const cur = +(el.value || 0);
    const max = isH ? 24 : 60;
    const inc = isH ? d : d * 5;
    let nv = isH ? (cur + inc + max) % max : (Math.round(cur / 5) * 5 + inc + max) % max;
    el.value = String(nv).padStart(2, "0");
    if (hh.value && mm.value === "") mm.value = "00";
    commit();
    el.select();
  };
  hh.addEventListener("keydown", (e) => {
    if (e.key === ":" || e.key === "." || e.key === "h" || e.key === "ArrowRight" && hh.selectionStart === hh.value.length) {
      e.preventDefault();
      if (hh.value.length === 1) hh.value = hh.value.padStart(2, "0");
      if (hh.value && mm.value === "") mm.value = "00";
      commit();
      toMinutes();
    } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      e.preventDefault();
      step(hh, e.key === "ArrowUp" ? 1 : -1);
    }
  });
  mm.addEventListener("keydown", (e) => {
    if (e.key === "Backspace" && mm.value === "" || e.key === "ArrowLeft" && mm.selectionStart === 0 && mm.selectionEnd === 0) {
      e.preventDefault();
      hh.focus();
      hh.select();
    } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      e.preventDefault();
      step(mm, e.key === "ArrowUp" ? 1 : -1);
    }
  });
  hh.addEventListener("blur", () => {
    if (hh.value.length === 1) {
      hh.value = hh.value.padStart(2, "0");
      if (mm.value === "") mm.value = "00";
    }
    commit();
  });
  mm.addEventListener("blur", () => {
    if (mm.value.length === 1) mm.value = mm.value.padStart(2, "0");
    commit();
    show(proto.get.call(inp));
  });
}
export function enhanceTimes(root) {
  (root || document).querySelectorAll('input[type="time"]').forEach(enhanceTime);
}
try {
  new MutationObserver((muts) => {
    for (const m of muts) for (const n of m.addedNodes) {
      if (n.nodeType !== 1) continue;
      if (n.matches && n.matches('input[type="time"]')) enhanceTime(n);
      else if (n.querySelector && n.querySelector('input[type="time"]')) enhanceTimes(n);
    }
  }).observe(document.documentElement, { childList: true, subtree: true });
} catch {
}
export function bindRichNotes(w, onUpdate) {
  w.querySelectorAll(".rte-editor").forEach((ed) => {
    const sync = () => {
      const val = getRichNoteVal(ed);
      ed.classList.toggle("is-empty", !val);
      if (onUpdate) onUpdate(ed.id, val);
    };
    ed.classList.toggle("is-empty", !getRichNoteVal(ed));
    ed.addEventListener("input", sync);
    ed.addEventListener("blur", sync);
  });
  w.querySelectorAll(".rte-menu").forEach((m) => {
    const tg = m.querySelector(".rte-toggle");
    const pop = m.querySelector(".rte-pop");
    const setOpen = (v) => {
      pop.hidden = !v;
      tg.setAttribute("aria-expanded", v ? "true" : "false");
      m.classList.toggle("open", v);
    };
    tg.addEventListener("mousedown", (e) => e.preventDefault());
    tg.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      setOpen(pop.hidden);
    });
    const off = (e) => {
      if (!m.isConnected) {
        document.removeEventListener("mousedown", off, true);
        return;
      }
      if (!m.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", off, true);
    pop.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpen(false);
        tg.focus();
      }
    });
    m._close = () => setOpen(false);
  });
  w.querySelectorAll("[data-rte-cmd]").forEach((btn) => {
    btn.addEventListener("mousedown", (e) => {
      e.preventDefault();
    });
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      const cmd = btn.dataset.rteCmd;
      const bar = btn.closest("[data-rte-for]");
      const targetId = bar?.dataset.rteFor;
      const ed = targetId ? w.querySelector("#" + targetId) : null;
      if (!ed) return;
      ed.focus();
      try {
        document.execCommand(cmd, false);
      } catch {
      }
      const val = getRichNoteVal(ed);
      ed.classList.toggle("is-empty", !val);
      if (onUpdate) onUpdate(ed.id, val);
      if (bar && bar._close) bar._close();
    });
  });
}
export function ask(title, text, buttons) {
  return new Promise((res) => {
    let done = false;
    const w = showModal(
      `<div class="m-h"><h2>${esc(title)}</h2></div><div class="m-b"><p style="margin:0">${esc(
        text
      )}</p></div><div class="m-f"><span class="sp"></span>${buttons.map((b, i) => `<button class="btn ${b.kind || ""}" data-ans="${i}">${esc(b.label)}</button>`).join("")}</div>`,
      (wEl) => wEl.addEventListener("click", (e) => {
        const b = e.target.closest("[data-ans]");
        if (!b) return;
        done = true;
        const v = buttons[+b.dataset.ans].value;
        closeModal(wEl);
        res(v);
      }),
      {
        cls: "sm",
        onClose: () => {
          if (!done) res(null);
        }
      }
    );
    return w;
  });
}
export function askPassword(title, text) {
  return new Promise((res) => {
    let done = false;
    showModal(
      `<form id="pwd-confirm-form" novalidate>
      <div class="m-h">
        <svg class="i" viewBox="0 0 24 24" style="width:20px;height:20px;color:var(--bad)">
          <rect x="5" y="11" width="14" height="10" rx="2"/>
          <path d="M8 11V7a4 4 0 0 1 8 0v4"/>
        </svg>
        <h2>${esc(title)}</h2>
      </div>
      <div class="m-b">
        <p style="margin:0;color:var(--muted);font-size:14px">${esc(text)}</p>
        <label class="field" for="pwd-confirm-inp">
          <span>Senha do sistema</span>
          <input
            type="password"
            id="pwd-confirm-inp"
            placeholder="Digite sua senha de acesso"
            autofocus
            required
            autocomplete="current-password"
          >
        </label>
        <div class="err-msg" id="pwd-confirm-err" role="alert"></div>
      </div>
      <div class="m-f">
        <span class="sp"></span>
        <button type="button" class="btn" data-close>Cancelar</button>
        <button type="submit" class="btn btn-danger" id="pwd-confirm-btn">Verificar senha</button>
      </div>
    </form>`,
      (wEl) => {
        const inp = $("#pwd-confirm-inp", wEl);
        const errEl = $("#pwd-confirm-err", wEl);
        const btnEl = $("#pwd-confirm-btn", wEl);
        setTimeout(() => inp?.focus(), 40);
        $("#pwd-confirm-form", wEl).addEventListener("submit", async (e) => {
          e.preventDefault();
          const pwd = inp?.value || "";
          if (!pwd) {
            if (errEl) errEl.textContent = "Por favor, digite a senha do sistema.";
            inp?.focus();
            return;
          }
          if (errEl) errEl.textContent = "";
          if (btnEl) {
            btnEl.disabled = true;
            btnEl.textContent = "Verificando…";
          }
          try {
            await verifyPasswordApi(pwd);
            done = true;
            closeModal(wEl);
            res(true);
          } catch (err) {
            if (errEl) errEl.textContent = err?.message || "Senha incorreta.";
            if (btnEl) {
              btnEl.disabled = false;
              btnEl.textContent = "Verificar senha";
            }
            inp?.select();
          }
        });
      },
      {
        cls: "sm",
        onClose: () => {
          if (!done) res(false);
        }
      }
    );
  });
}
export function blankItem(p = {}) {
  const d = p.date || S.cursor || todayY();
  let s = p.start;
  if (!s) s = d === todayY() ? fromMin(Math.min(22 * 60, Math.ceil((nowMin() + 1) / 30) * 30)) : "09:00";
  const e = p.end || fromMin(Math.min(1439, toMin(s) + 60));
  return {
    id: "a_" + uid(),
    kind: "activity",
    title: p.title || "",
    date: d,
    start: s,
    end: e,
    status: "planejada",
    category: (ST().categories[0] || {}).id || "",
    priority: "media",
    recur: p.recur || { freq: "none" },
    reminder: 30,
    fixed: false,
    deadline: "",
    autoResched: true,
    notes: "",
    goal: { enabled: false, target: 5, done: 0 },
    links: [],
    files: [],
    history: [],
    overrides: {},
    createdAt: Date.now()
  };
}
export function copyOcc(o, el) {
  if (o.isSub) {
    toast("Para copiar, use a atividade principal desta subtarefa.");
    return;
  }
  const it = o.item;
  let days = 1;
  if (el && el.dataset.span) days = dayDiff(el.dataset.first, el.dataset.last) + 1;
  else if (it.span && isRec(it) && it.recur.freq === "daily" && it.recur.until) days = dayDiff(it.date, it.recur.until) + 1;
  S.clip = {
    title: it.title,
    category: it.category,
    priority: it.priority || "media",
    notes: occNotes(it, o.origDate, o.rec),
    tstyle: it.tstyle ? clone(it.tstyle) : null,
    color: it.color || "",
    start: o.start,
    goal: it.goal && it.goal.enabled && !(Array.isArray(it.goal.dates) && it.goal.dates.length) ? { ...clone(it.goal), done: 0 } : { enabled: false, target: 5, done: 0 },
    subtasks: (it.subtasks || []).map((x) => ({ id: uid(), text: x.text, done: false, dur: x.dur || 30 })),
    links: clone(it.links || []),
    files: clone(it.files || []),
    reminder: it.reminder ?? 30,
    fixed: !!it.fixed,
    dur: Math.max(15, toMin(o.end) - toMin(o.start)),
    days
  };
  S.pasteMode = true;
  render();
  toast(
    `Copiado: “${it.title}”${days > 1 ? `, ${days} dias` : ""}. Agora clique no dia e horário onde quer colar${S.view === "month" ? " (no Mês, cola no mesmo horário)" : ""}. Esc cancela.`
  );
}
export let RTYPES = {
  viagem: { label: "Viagem", ph: "Destino da viagem", s: "Saída", e: "Retorno", c: "#4B5563", l: "#374151" },
  ferias: { label: "Férias", ph: "Férias (ex.: Férias em família)", s: "Início", e: "Fim", c: "#FACC15", l: "#A16207" },
  reservado: { label: "Reservado", ph: "Reservado para… (ex.: Bloqueio, preparo do sermão)", s: "Início", e: "Fim", c: "#4ADE80", l: "#15803D" }
};
export function rsvPartial(x) {
  // reserva de um recorte do dia (não o dia inteiro): etiqueta vai no canto do próprio sombreado
  return x && x.tr && x.tr.rtype === "reservado" && (x.s > 0 || x.e < 1439);
}
export function rsvGlued(x, d) {
  // encostado em outro horário reservado (mesmo dia, ou dia anterior no mesmo horário): não repete a etiqueta
  const prev = addY(d, -1);
  if (Array.isArray(x.tr.slots) && x.tr.slots.length) {
    return x.tr.slots.some((sl) => {
      const a = toMin(sl.start), b = toMin(sl.end);
      if (sl.date === d) return b === x.s;
      if (sl.date === prev) return a < x.e && b > x.s || b >= 1439 && x.s === 0;
      return false;
    });
  }
  return d > x.tr.date;
}
export function trTagDay(tr, d) {
  // etiqueta no topo: no primeiro dia de cada bloco de dias seguidos
  if (Array.isArray(tr.slots) && tr.slots.length) {
    const has = (x) => tr.slots.some((sl) => sl.date === x);
    return has(d) && !has(addY(d, -1));
  }
  return tr.date === d;
}
export function rtOf(tr) {
  return RTYPES[tr && tr.rtype] || RTYPES.viagem;
}
document.addEventListener("click", (e) => {
  const b = e.target.closest('[data-act="to-ferias"], [data-act="to-reservado"], #trform [data-act="to-travel"]');
  if (!b) return;
  const w = b.closest(".overlay");
  if (!w) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  const pick = (ids) => {
    for (const id of ids) {
      const el = w.querySelector(id);
      if (el && el.value) return el.value;
    }
    return "";
  };
  const nEl = w.querySelector("#ed-notes, #tr-notes, #hol-notes, #st-notes");
  const preset = {
    rtype: b.dataset.act === "to-travel" ? "viagem" : b.dataset.act.slice(3),
    title: (w.querySelector("input.title") || {}).value || "",
    date: pick(["#ed-date", "#st-date", "#tr-d1", "#hol-day", "#hol-date"]),
    start: pick(["#ed-start", "#st-start", "#tr-t1", "#hol-start"]),
    end: pick(["#ed-end", "#st-end", "#tr-t2"]),
    notes: nEl ? getRichNoteVal(nEl) : ""
  };
  closeModal(w);
  openTravel(null, preset);
}, true);
export function rsDaysHTML(rmode) {
  return `<div id="rs-days" class="${rmode === "inteiros" ? "rs-whole" : ""}" ${rmode !== "continuo" ? "" : "hidden"}>
    <section class="ed-sec"><h3 class="ed-h"><span class="rs-h-d">Dias e horários</span><span class="rs-h-w">Dias inteiros</span></h3>
      <div class="rs-top">
        <div class="rs-cal" id="rs-cal"></div>
        <div class="rs-side">
          <div class="form-grid rs-times"><label class="field" for="rs-t1">Das<input type="time" id="rs-t1" value="08:00" step="300"></label><label class="field" for="rs-t2">Às<input type="time" id="rs-t2" value="12:00" step="300"></label></div>
          <p class="rs-hint"><span class="rs-h-d">Clique nos dias do calendário para reservar nesse horário (dias avulsos).</span><span class="rs-h-w">Clique nos dias do calendário: cada dia clicado fica reservado inteiro.</span> Ou use uma repetição:</p>
          <label class="field" for="rs-rep">Repetir<select class="inp" id="rs-rep"><option value="semanal">Toda semana</option><option value="quinzenal">A cada 2 semanas</option><option value="mensal">Todo mês (mesmo dia do mês)</option><option value="diario">Todo dia</option><option value="uteis">Dias úteis (seg a sex)</option></select></label>
          <div class="gl-days" id="rs-wd" style="margin-top:6px">${GOAL_WD.map((l, i) => `<button type="button" class="gl-day" data-rs-wd="${i}" aria-pressed="false" title="${GOAL_WDN[i]}">${l}</button>`).join("")}</div>
          <div class="rs-row"><label class="field" for="rs-from">A partir de<input type="date" id="rs-from"></label><label class="field" for="rs-until">Até<input type="date" id="rs-until"></label><button type="button" class="btn btn-sm" data-act="rs-addwd">Adicionar</button></div>
        </div>
      </div>
      <div class="rs-list" id="rs-list"></div>
    </section>
  </div>`;
}
export function openTravel(id, preset = {}) {
  if (!id && S.readOnly) {
    toast("Esta agenda está disponível só para leitura.");
    return;
  }
  const tr = id ? S.travels.get(id) : null;
  if (id && !tr) return;
  if (tr && tr.escala && !S.edForce) {
    openEscalaForm({ trId: id });
    return;
  }
  const rt = tr ? tr.rtype && RTYPES[tr.rtype] ? tr.rtype : "viagem" : RTYPES[preset.rtype] ? preset.rtype : "viagem";
  const R = RTYPES[rt];
  const d0 = preset.date || todayY();
  let rmode = tr && Array.isArray(tr.slots) && tr.slots.length ? tr.slots.every((x) => x.start === "00:00" && toMin(x.end) >= 1439) ? "inteiros" : "dias" : "continuo";
  let slots = tr && Array.isArray(tr.slots) ? clone(tr.slots) : [];
  let rsMonth = (tr ? tr.date : d0).slice(0, 7) + "-01";
  let rsWd = [];
  const v = tr ? clone(tr) : {
    id: "t_" + uid(),
    kind: "travel",
    rtype: rt,
    title: preset.title || "",
    date: d0,
    start: rt === "ferias" ? "00:00" : preset.start || "08:00",
    endDate: rt === "ferias" ? addY(d0, 6) : rt === "reservado" ? d0 : addY(d0, 1),
    end: rt === "ferias" ? "23:59" : rt === "reservado" ? preset.end && preset.end > (preset.start || "08:00") ? preset.end : "18:00" : "18:00",
    notes: preset.notes || ""
  };
  const ro = S.readOnly;
  showModal(
    `<form id="trform" class="pform" novalidate><div class="m-h"><svg class="i" viewBox="0 0 24 24" style="width:20px;height:20px"><path d="M2.5 19.5h19M3.6 13.4l3.1 2.9 13-4.4c1.2-.4 1.6-1.6.9-2.4-.5-.6-1.4-.8-2.2-.5L14.6 10.4 7.9 6.5l-1.7.6 4.1 5-4 1.3-1.7-1.3z"/></svg><input class="title" id="tr-title" placeholder="${esc(R.ph)}" value="${esc(
      v.title
    )}" ${tr ? "" : "autofocus"} aria-label="${esc(R.ph)}" ${ro ? "readonly" : ""}><span class="rt-dot" style="background:${R.c}"></span></div>
  <div class="m-b">
    ${!tr ? `<div class="seg kind-seg" role="group"><button type="button" data-act="to-activity" aria-pressed="false">Atividade</button><button type="button" data-act="to-study" aria-pressed="false">Estudos</button>${["viagem", "ferias", "reservado"].map((k) => `<button type="button" data-act="to-${k === "viagem" ? "travel" : k}" aria-pressed="${k === rt}">${RTYPES[k].label}</button>`).join("")}<button type="button" data-act="to-holiday" aria-pressed="false">Feriado</button><button type="button" data-act="to-projeto" aria-pressed="false">Projeto</button><button type="button" data-act="to-escala" aria-pressed="false">Escala de pregação</button></div>` : !tr.escala && !S.readOnly ? `<div class="escf-convbar"><button type="button" class="btn btn-sm" data-act="to-escala-conv" data-conv-kind="travel" data-conv-id="${esc(tr.id)}">Mudar para Escala de pregação</button></div>` : ""}
    ${rt === "reservado" ? `<div class="seg rs-mode" role="group" id="rs-mode"><button type="button" data-rs-mode="continuo" aria-pressed="${rmode === "continuo"}">Período contínuo</button><button type="button" data-rs-mode="inteiros" aria-pressed="${rmode === "inteiros"}">Dias inteiros</button><button type="button" data-rs-mode="dias" aria-pressed="${rmode === "dias"}">Dias e horários específicos</button></div>` : ""}<div id="rs-cont" ${rmode !== "continuo" ? "hidden" : ""}><section class="ed-sec"><h3 class="ed-h">${R.s}</h3><div class="form-grid"><label class="field" for="tr-d1">Dia<input type="date" id="tr-d1" value="${v.date}"></label><label class="field" for="tr-t1">Hora<input type="time" id="tr-t1" value="${v.start}" step="300"></label></div></section>
    <section class="ed-sec"><h3 class="ed-h">${R.e}</h3>
    <div class="form-grid"><label class="field" for="tr-d2">Dia<input type="date" id="tr-d2" value="${v.endDate}"></label><label class="field" for="tr-t2">Hora<input type="time" id="tr-t2" value="${v.end}" step="300"></label></div></section></div>${rt === "reservado" ? rsDaysHTML(rmode) : ""}
    <section class="ed-sec"><h3 class="ed-h">Anotações</h3>${richNotesFieldHTML("tr-notes", "", v.notes || "", "", ro)}</section>
    <div class="err-msg" id="tr-err" role="alert"></div>
  </div>
  <div class="m-f">${tr && !ro ? `<button type="button" class="btn btn-danger btn-sm" data-act="tr-del">Apagar ${R.label.toLowerCase()}</button>` : ""}<span class="sp"></span><button type="button" class="btn" data-close>Cancelar</button>${ro ? "" : `<button type="submit" class="btn btn-primary">${tr ? "Salvar" : "Sombrear período"}</button>`}</div></form>`,
    (w) => {
      bindRichNotes(w, (id2, val) => {
        if (id2 === "tr-notes") v.notes = val;
      });
      if (tr) notesToTop(w);
      const rsSort = () => slots.sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
      const rsRender = () => {
        const cal = $("#rs-cal", w);
        if (!cal) return;
        const first = rsMonth;
        const startD = addY(first, -dow(first));
        const mo = +first.slice(5, 7);
        const has = new Set(slots.map((x) => x.date));
        const MN = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
        let html = `<div class="rs-cal-h"><button type="button" class="iconbtn" data-rs-nav="-1" aria-label="Mês anterior">${ic("left", 14)}</button><b>${MN[mo - 1]} ${first.slice(0, 4)}</b><button type="button" class="iconbtn" data-rs-nav="1" aria-label="Próximo mês">${ic("right", 14)}</button></div><div class="rs-cal-g">${GOAL_WD.map((l) => `<span>${l}</span>`).join("")}`;
        for (let k = 0; k < 42; k++) {
          const dd = addY(startD, k);
          const out = +dd.slice(5, 7) !== mo;
          html += `<button type="button" data-rs-day="${dd}" class="${out ? "out" : ""}${dd === todayY() ? " today" : ""}" aria-pressed="${has.has(dd)}">${+dd.slice(8)}</button>`;
        }
        cal.innerHTML = html + "</div>";
        rsSort();
        $("#rs-list", w).innerHTML = slots.length ? slots.map((x, i) => rmode === "inteiros" ? `<div class="rs-item rs-item-w"><span class="rs-d">${fmtDW(x.date)}</span><span class="muted">dia inteiro</span><button type="button" class="x" data-rs-del="${i}" aria-label="Tirar este dia">✕</button></div>` : `<div class="rs-item"><span class="rs-d">${fmtDW(x.date)}</span><input type="time" data-rs-s="${i}" value="${x.start}" step="300" aria-label="Início"><span class="muted">às</span><input type="time" data-rs-e="${i}" value="${x.end}" step="300" aria-label="Fim"><button type="button" class="x" data-rs-del="${i}" aria-label="Tirar este dia">✕</button></div>`).join("") : `<p class="muted small" style="margin:6px 0 0">Nenhum dia escolhido ainda.</p>`;
      };
      rsRender();
      w.addEventListener("change", (e) => {
        if (e.target.id === "rs-rep") {
          const wd = $("#rs-wd", w);
          if (wd) wd.hidden = !["semanal", "quinzenal"].includes(e.target.value);
        }
      });
      if ($("#rs-from", w)) $("#rs-from", w).value = slots.length ? slots[0].date : d0;
      w.addEventListener("input", (e) => {
        const t = e.target;
        if (t.dataset && t.dataset.rsS != null) slots[+t.dataset.rsS].start = t.value;
        if (t.dataset && t.dataset.rsE != null) slots[+t.dataset.rsE].end = t.value;
      });
      w.addEventListener("click", (e) => {
        const b = e.target.closest("button");
        if (!b || !w.contains(b)) return;
        if (b.dataset.rsMode) {
          rmode = b.dataset.rsMode;
          $$("[data-rs-mode]", w).forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
          $("#rs-cont", w).hidden = rmode !== "continuo";
          $("#rs-days", w).hidden = rmode === "continuo";
          $("#rs-days", w).classList.toggle("rs-whole", rmode === "inteiros");
          if (rmode === "inteiros") slots.forEach((x) => {
            x.start = "00:00";
            x.end = "23:59";
          });
          rsRender();
          return;
        }
        if (b.dataset.rsNav) {
          const [y, m] = rsMonth.split("-").map(Number);
          const nd = new Date(y, m - 1 + +b.dataset.rsNav, 1);
          rsMonth = `${nd.getFullYear()}-${pad(nd.getMonth() + 1)}-01`;
          rsRender();
          return;
        }
        if (b.dataset.rsDay) {
          const dd = b.dataset.rsDay;
          if (slots.some((x) => x.date === dd)) slots = slots.filter((x) => x.date !== dd);
          else slots.push(rmode === "inteiros" ? { date: dd, start: "00:00", end: "23:59" } : { date: dd, start: validT($("#rs-t1", w).value) || "08:00", end: validT($("#rs-t2", w).value) || "12:00" });
          rsRender();
          return;
        }
        if (b.dataset.rsDel != null) {
          slots.splice(+b.dataset.rsDel, 1);
          rsRender();
          return;
        }
        if (b.dataset.rsWd != null) {
          const k = +b.dataset.rsWd;
          rsWd = rsWd.includes(k) ? rsWd.filter((x) => x !== k) : [...rsWd, k];
          b.setAttribute("aria-pressed", String(rsWd.includes(k)));
          return;
        }
        if (b.dataset.act === "rs-addwd") {
          const err = $("#tr-err", w);
          const repv = $("#rs-rep", w).value;
          const until = validY($("#rs-until", w).value);
          const st = rmode === "inteiros" ? "00:00" : validT($("#rs-t1", w).value) || "08:00";
          const en = rmode === "inteiros" ? "23:59" : validT($("#rs-t2", w).value) || "12:00";
          const from = validY($("#rs-from", w).value) || (slots.length ? slots[0].date : $("#tr-d1", w).value || d0);
          if (!until || until < from) {
            err.textContent = "Escolha a data “Até” (depois de “A partir de”).";
            return;
          }
          const wds = rsWd.length ? rsWd : [dow(from)];
          const wk0 = addY(from, -dow(from));
          const dom = +from.slice(8);
          const want = (x) => repv === "diario" ? true : repv === "uteis" ? dow(x) >= 1 && dow(x) <= 5 : repv === "mensal" ? +x.slice(8) === dom : repv === "quinzenal" ? wds.includes(dow(x)) && Math.floor(diffDaysY(wk0, x) / 7) % 2 === 0 : wds.includes(dow(x));
          let n = 0;
          for (let x = from; x <= until && n < 500; x = addY(x, 1)) {
            if (want(x) && !slots.some((y) => y.date === x && y.start === st)) {
              slots.push({ date: x, start: st, end: en });
              n++;
            }
          }
          err.textContent = "";
          toast(n ? `${n} ${plural(n, "dia adicionado", "dias adicionados")}.` : "Nenhum dia novo nesse intervalo.");
          rsRender();
          return;
        }
      });
      w.addEventListener("click", async (e) => {
        const b = e.target.closest("button");
        if (!b) return;
        if (b.dataset.act === "to-activity") {
          const p = {
            date: $("#tr-d1", w).value || v.date,
            start: $("#tr-t1", w).value || "09:00",
            title: $("#tr-title", w).value,
            notes: getRichNoteVal($("#tr-notes", w))
          };
          closeModal(w);
          openEditor(null, p);
        }
        if (b.dataset.act === "to-study") {
          const p = {
            date: $("#tr-d1", w)?.value || v.date,
            start: $("#tr-t1", w)?.value || "09:00",
            title: $("#tr-title", w)?.value,
            notes: getRichNoteVal($("#tr-notes", w))
          };
          closeModal(w);
          openStudy(null, p);
        }
        if (b.dataset.act === "to-holiday") {
          const p = {
            date: $("#tr-d1", w)?.value || v.date,
            start: $("#tr-t1", w)?.value || "08:00",
            title: $("#tr-title", w)?.value,
            notes: getRichNoteVal($("#tr-notes", w))
          };
          closeModal(w);
          openHoliday(null, p);
        }
        if (b.dataset.act === "tr-del") {
          if (!await deleteShade(tr || v, preset.day, R.label)) return;
          closeModal(w);
          render();
        }
      });
      $("#trform", w).addEventListener("submit", (e) => {
        e.preventDefault();
        if (rt === "reservado" && (rmode === "dias" || rmode === "inteiros")) {
          const err = $("#tr-err", w);
          const ok = slots.filter((x) => validY(x.date) && validT(x.start) && validT(x.end));
          if (!ok.length) {
            err.textContent = "Escolha pelo menos um dia no calendário.";
            return;
          }
          const bad = ok.find((x) => toMin(x.end) <= toMin(x.start));
          if (bad) {
            err.textContent = `Em ${fmtDW(bad.date)}, o fim precisa ser depois do início.`;
            return;
          }
          ok.sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
          Object.assign(v, {
            title: $("#tr-title", w).value.trim().slice(0, 120),
            slots: ok.map((x) => ({ date: x.date, start: x.start, end: x.end })),
            date: ok[0].date,
            start: ok[0].start,
            endDate: ok[ok.length - 1].date,
            end: ok[ok.length - 1].end,
            notes: getRichNoteVal($("#tr-notes", w)),
            kind: "travel",
            rtype: rt,
            updatedAt: Date.now()
          });
          S.travels.set(v.id, v);
          Store.write(v.id);
          closeModal(w);
          render();
          toast(`Reservado${v.title ? " · " + v.title : ""}: ${ok.length} ${plural(ok.length, "dia", "dias")} de ${fmtDW(v.date)} a ${fmtDW(v.endDate)}.`);
          return;
        }
        const d1 = validY($("#tr-d1", w).value);
        const t1 = validT($("#tr-t1", w).value);
        const d2 = validY($("#tr-d2", w).value);
        const t2 = validT($("#tr-t2", w).value);
        const err = $("#tr-err", w);
        if (!d1 || !t1 || !d2 || !t2) {
          err.textContent = "Preencha o dia e a hora da saída e do retorno.";
          return;
        }
        if (d2 + t2 <= d1 + t1) {
          err.textContent = "O retorno precisa ser depois da saída.";
          return;
        }
        Object.assign(v, {
          title: $("#tr-title", w).value.trim().slice(0, 120),
          date: d1,
          start: t1,
          endDate: d2,
          end: t2,
          notes: getRichNoteVal($("#tr-notes", w)),
          kind: "travel",
          rtype: rt,
          updatedAt: Date.now()
        });
        delete v.slots;
        S.travels.set(v.id, v);
        Store.write(v.id);
        closeModal(w);
        render();
        toast(`Período sombreado: ${travelText(v)}.`);
      });
    }
  );
}
export function openStudy(id, preset = {}) {
  if (S.readOnly) {
    toast("Esta agenda está disponível só para leitura.");
    return;
  }
  const v = {
    title: preset.title || "",
    date: preset.date || todayY(),
    start: preset.start || "09:00",
    end: preset.end || fromMin(Math.min(1439, toMin(preset.start || "09:00") + 60)),
    notes: preset.notes || "",
    revTime: preset.start || "09:00",
    revDur: 30,
    rmode: "uma",
    wd: [],
    until: "",
    picks: [],
    calM: (preset.date || todayY()).slice(0, 7) + "-01",
    goalOn: true,
    goalName: ""
  };
  const intervals = [
    { step: 1, days: 1, label: "1ª Revisão", desc: "Amanhã (+1 dia)", active: true },
    { step: 2, days: 3, label: "2ª Revisão", desc: "Daqui a 3 dias (+3 dias)", active: true },
    { step: 3, days: 7, label: "3ª Revisão", desc: "Daqui a 7 dias (+7 dias)", active: true },
    { step: 4, days: 14, label: "4ª Revisão", desc: "Daqui a 14 dias (+14 dias)", active: true },
    { step: 5, days: 30, label: "5ª Revisão", desc: "Daqui a 30 dias (+30 dias)", active: true },
    { step: 6, days: 90, label: "6ª Revisão", desc: "Daqui a 90 dias (+90 dias)", active: true },
    { step: 7, days: 180, label: "7ª Revisão", desc: "Daqui a 180 dias (+180 dias)", active: true }
  ];
  const renderRevRows = () => {
    return intervals.map((it, idx) => {
      const targetDate = addY(v.date, it.days);
      const targetFormatted = fmtDW(targetDate);
      return `<div class="st-rev-row" style="display:flex;align-items:center;justify-content:space-between;gap:12px;padding:9px 12px;border:1px solid var(--line);border-radius:9px;background:${it.active ? "var(--surface)" : "transparent"};opacity:${it.active ? "1" : "0.55"};transition:all 0.15s">
        <label style="display:flex;align-items:center;gap:10px;cursor:pointer;flex:1;user-select:none">
          <input type="checkbox" class="st-rev-check" data-idx="${idx}" ${it.active ? "checked" : ""} style="accent-color:#8B5CF6;width:16px;height:16px">
          <div>
            <span style="font-weight:700;font-size:13.5px;color:var(--ink)">${it.label}</span>
            <span class="muted small" style="margin-left:6px">${it.desc}</span>
          </div>
        </label>
        <div style="display:flex;align-items:center;gap:6px">
          <span style="font-size:12.5px;font-weight:600;color:#8B5CF6">${targetFormatted}</span>
        </div>
      </div>`;
    }).join("");
  };
  showModal(
    `<form id="studyform" class="pform" novalidate>
    <div class="m-h">
      <span class="dot" style="--c:#8B5CF6;width:14px;height:14px"></span>
      <input class="title" id="st-title" placeholder="Tema ou assunto do estudo (ex: As 70 Semanas, Anatomia…)" value="${esc(
      v.title
    )}" autofocus aria-label="Tema do estudo">
    </div>
    <div class="m-b">
      <div class="seg kind-seg" role="group">
        <button type="button" data-act="to-activity" aria-pressed="false">Atividade</button>
        <button type="button" aria-pressed="true">Estudos</button>
        <button type="button" data-act="to-travel" aria-pressed="false">Viagem</button>
        <button type="button" data-act="to-ferias" aria-pressed="false">Férias</button><button type="button" data-act="to-reservado" aria-pressed="false">Reservado</button>
        <button type="button" data-act="to-holiday" aria-pressed="false">Feriado</button><button type="button" data-act="to-projeto" aria-pressed="false">Projeto</button><button type="button" data-act="to-escala" aria-pressed="false">Escala de pregação</button>
      </div>
      <section class="ed-sec"><h3 class="ed-h">Quando</h3>
      <div class="row3">
        <label class="field" for="st-date">Data do estudo<input type="date" id="st-date" value="${v.date}" required></label>
        <label class="field" for="st-start">Início<input type="time" id="st-start" value="${v.start}" step="300"></label>
        <label class="field" for="st-end">Fim<input type="time" id="st-end" value="${v.end}" step="300"></label>
        <label class="field" for="st-dur">Duração<select id="st-dur">${durOptions(toMin(v.end) - toMin(v.start))}</select></label>
      </div>
      </section>

      <section class="ed-sec"><h3 class="ed-h">Rotina de estudos</h3>
        <div class="seg" role="group" id="st-rmode">
          <button type="button" data-st-rm="uma" aria-pressed="true">Só esta data</button>
          <button type="button" data-st-rm="semana" aria-pressed="false">Dias da semana</button>
          <button type="button" data-st-rm="aleatorio" aria-pressed="false">Dias aleatórios</button>
        </div>
        <div id="st-rm-semana" hidden style="margin-top:10px">
          <div class="field">Em quais dias da semana (um, dois, três… ou todos)<div class="gl-days" id="st-wd">${GOAL_WD.map((l, i) => `<button type="button" class="gl-day" data-st-wd="${i}" aria-pressed="false" title="${GOAL_WDN[i]}">${l}</button>`).join("")}<button type="button" class="btn btn-sm" data-st-wdall style="margin-left:6px">Todos</button></div></div>
        </div>
        <div id="st-rm-aleatorio" hidden style="margin-top:10px">
          <p class="rs-hint" style="margin-top:0">Clique nos dias em que vai estudar (no horário escolhido acima).</p>
          <div class="rs-cal" id="st-cal" style="max-width:280px"></div>
        </div>
        <div id="st-rm-until" hidden class="gl-row" style="margin-top:10px">
          <label class="field" for="st-times">Quantas vezes quer estudar este tema<input type="number" class="inp" id="st-times" min="1" max="500" inputmode="numeric" placeholder="Ex.: 20"></label>
          <label class="field" for="st-until" id="st-until-f">Até (limite final)<input type="date" id="st-until"></label>
        </div>
        <div class="gl-sum" id="st-rsum" style="margin:8px 0 0"></div>
        <div id="st-goal-box" hidden style="margin-top:12px">
          <label class="di-chk"><input type="checkbox" id="st-goal-on" checked> Vincular a uma meta (aparece no painel Metas)</label>
          <label class="field" for="st-goal-name" style="margin-top:6px">Nome da meta<input class="inp" id="st-goal-name" placeholder="Ex.: Estudar Daniel 20 vezes"></label>
        </div>
      </section>

      <section class="ed-sec"><h3 class="ed-h">Revisões</h3>
      <div class="spaced-rep-box">
        <div class="spaced-rep-list" id="st-rev-list" style="display:grid;gap:6px;">
          ${renderRevRows()}
        </div>

        <div style="display:flex;align-items:center;gap:12px;margin-top:12px;padding-top:10px;border-top:1px dashed var(--line);flex-wrap:wrap;">
          <label class="field" for="st-rev-time" style="margin:0;flex:1 1 170px">Horário das revisões
            <input type="time" id="st-rev-time" value="${v.revTime}" step="300">
          </label>
          <label class="field" for="st-rev-dur" style="margin:0;flex:1 1 170px">Duração de cada revisão
            <select id="st-rev-dur">
              <option value="15">15 minutos (Rápida)</option>
              <option value="30" selected>30 minutos (Padrão)</option>
              <option value="45">45 minutos</option>
              <option value="60">1 hora (Completa)</option>
            </select>
          </label>
        </div>
      </div>
      </section>
      <section class="ed-sec"><h3 class="ed-h">Anotações</h3>${richNotesFieldHTML("st-notes", "", v.notes || "", "", false)}</section>
      <div class="err-msg" id="st-err" role="alert"></div>
    </div>
    <div class="m-f">
      <span class="sp"></span>
      <button type="button" class="btn" data-close>Cancelar</button>
      <button type="submit" class="btn btn-primary">Agendar estudo e revisões</button>
    </div>
  </form>`,
    (w) => {
      bindRichNotes(w, (id2, val) => {
        if (id2 === "st-notes") v.notes = val;
      });
      const stSessions = () => {
        const d0 = validY(v.date);
        if (!d0) return [];
        if (v.rmode === "uma") return [d0];
        if (v.rmode === "aleatorio") return [...new Set(v.picks)].filter(validY).sort();
        const times = Math.max(0, Math.min(500, +v.times || 0));
        const until = validY(v.until) || (times ? addY(d0, 3 * 366) : "");
        if (!until || !v.wd.length) return [];
        const out = [];
        for (let x = d0; x <= until && out.length < (times || 500); x = addY(x, 1)) if (v.wd.includes(dow(x))) out.push(x);
        return out;
      };
      const stRefresh = () => {
        ["semana", "aleatorio"].forEach((k) => $("#st-rm-" + k, w).hidden = v.rmode !== k);
        if (v.rmode === "semana" && +v.times && v.wd.length && !v.untilTouched) {
          v.until = "";
          const all = stSessions();
          v.until = all.length ? all[all.length - 1] : "";
          const ue = $("#st-until", w);
          if (ue) ue.value = v.until;
        }
        $("#st-rm-until", w).hidden = v.rmode === "uma";
        $("#st-until-f", w).hidden = v.rmode !== "semana";
        $("#st-goal-box", w).hidden = v.rmode === "uma";
        $$("[data-st-rm]", w).forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.stRm === v.rmode)));
        $$("[data-st-wd]", w).forEach((x) => x.setAttribute("aria-pressed", String(v.wd.includes(+x.dataset.stWd))));
        const ses = stSessions();
        const sum = $("#st-rsum", w);
        const times = +v.times || 0;
        if (sum) {
          sum.className = "gl-sum";
          if (v.rmode === "semana") {
            if (!ses.length) sum.textContent = "Escolha os dias da semana e quantas vezes (ou o limite final).";
            else if (times && ses.length < times) {
              sum.className = "gl-sum bad";
              sum.textContent = `Até ${fmtD(v.until)} cabem só ${ses.length} de ${times} vezes com ${v.wd.length}x por semana. Aumente os dias ou o limite.`;
            } else sum.textContent = `${ses.length} ${plural(ses.length, "vez", "vezes")} · ${v.wd.length}x por semana · de ${fmtD(ses[0])} a ${fmtD(ses[ses.length - 1])}${times && !v.untilTouched ? " (data final sugerida)" : ""}`;
          } else if (v.rmode === "aleatorio") {
            sum.className = times && ses.length < times ? "gl-sum bad" : "gl-sum";
            sum.textContent = times ? `${ses.length} de ${times} ${plural(times, "dia escolhido", "dias escolhidos")}${ses.length < times ? ` — faltam ${times - ses.length}` : ""}` : `${ses.length} ${plural(ses.length, "dia escolhido", "dias escolhidos")}`;
          } else sum.textContent = "";
        }
        const gn = $("#st-goal-name", w);
        if (gn && !v.goalNameTouched) gn.value = v.title ? `Estudar ${v.title.replace(/^estudo:?\s*/i, "")}${ses.length > 1 ? ` ${ses.length} vezes` : ""}` : "";
        const cal = $("#st-cal", w);
        if (cal && v.rmode === "aleatorio") {
          const first = v.calM, mo = +first.slice(5, 7), startD = addY(first, -dow(first));
          const MN = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
          let html = `<div class="rs-cal-h"><button type="button" class="iconbtn" data-st-nav="-1" aria-label="Mês anterior">${ic("left", 14)}</button><b>${MN[mo - 1]} ${first.slice(0, 4)}</b><button type="button" class="iconbtn" data-st-nav="1" aria-label="Próximo mês">${ic("right", 14)}</button></div><div class="rs-cal-g">${GOAL_WD.map((l) => `<span>${l}</span>`).join("")}`;
          for (let k = 0; k < 42; k++) {
            const dd = addY(startD, k);
            html += `<button type="button" data-st-day="${dd}" class="${+dd.slice(5, 7) !== mo ? "out" : ""}${dd === todayY() ? " today" : ""}" aria-pressed="${v.picks.includes(dd)}">${+dd.slice(8)}</button>`;
          }
          cal.innerHTML = html + `</div><p class="muted small" style="margin:6px 0 0">${v.picks.length} ${plural(v.picks.length, "dia escolhido", "dias escolhidos")}</p>`;
        }
      };
      stRefresh();
      w.addEventListener("click", (e) => {
        const b = e.target.closest("button");
        if (!b || !w.contains(b)) return;
        if (b.dataset.stRm) {
          v.rmode = b.dataset.stRm;
          if (v.rmode === "semana" && !v.wd.length) v.wd = [dow(v.date)];
          if (v.rmode === "aleatorio" && !v.picks.length && validY(v.date)) v.picks = [v.date];
        } else if (b.dataset.stWd != null) {
          const k = +b.dataset.stWd;
          v.wd = v.wd.includes(k) ? v.wd.filter((x) => x !== k) : [...v.wd, k].sort((a, c) => a - c);
        } else if (b.hasAttribute("data-st-wdall")) {
          v.wd = v.wd.length === 7 ? [] : [0, 1, 2, 3, 4, 5, 6];
        } else if (b.dataset.stDay) {
          const dd = b.dataset.stDay;
          v.picks = v.picks.includes(dd) ? v.picks.filter((x) => x !== dd) : [...v.picks, dd];
        } else if (b.dataset.stNav) {
          const [yy, mm] = v.calM.split("-").map(Number);
          const nd = new Date(yy, mm - 1 + +b.dataset.stNav, 1);
          v.calM = `${nd.getFullYear()}-${pad(nd.getMonth() + 1)}-01`;
        } else return;
        e.preventDefault();
        stRefresh();
      });
      w.addEventListener("input", (e) => {
        const t = e.target;
        if (t.id === "st-until") {
          v.until = t.value;
          v.untilTouched = !!t.value;
        }
        else if (t.id === "st-times") v.times = Math.max(0, Math.min(500, parseInt(t.value, 10) || 0));
        else if (t.id === "st-goal-name") v.goalNameTouched = true;
        else if (t.id !== "st-title" && t.id !== "st-date") return;
        setTimeout(stRefresh, 0);
      });
      const updateRevList = () => {
        const box = $("#st-rev-list", w);
        if (box) box.innerHTML = renderRevRows();
      };
      const syncDur = () => {
        const sel2 = $("#st-dur", w);
        if (sel2) sel2.innerHTML = durOptions(toMin(v.end) - toMin(v.start));
      };
      w.addEventListener("input", (e) => {
        const t = e.target;
        if (t.id === "st-title") v.title = t.value;
        else if (t.id === "st-date") {
          v.date = t.value;
          updateRevList();
        } else if (t.id === "st-start") {
          const dur = toMin(v.end) - toMin(v.start);
          v.start = t.value;
          if (dur > 0 && t.value) {
            v.end = fromMin(Math.min(1439, toMin(t.value) + dur));
            const endEl = $("#st-end", w);
            if (endEl) endEl.value = v.end;
          }
          syncDur();
        } else if (t.id === "st-end") {
          v.end = t.value;
          syncDur();
        } else if (t.id === "st-notes") {
          v.notes = t.value;
        } else if (t.id === "st-rev-time") {
          v.revTime = t.value;
          v.revTouched = true;
        }
      });
      w.addEventListener("change", (e) => {
        const t = e.target;
        if (t.id === "st-dur") {
          if (t.value) {
            v.end = fromMin(Math.min(1439, toMin(v.start) + +t.value));
            const endEl = $("#st-end", w);
            if (endEl) endEl.value = v.end;
            syncDur();
          }
        } else if (t.id === "st-rev-dur") {
          v.revDur = +t.value || 30;
        } else if (t.classList.contains("st-rev-check")) {
          const idx = +t.dataset.idx;
          if (intervals[idx]) {
            intervals[idx].active = t.checked;
            updateRevList();
          }
        }
      });
      w.addEventListener("click", (e) => {
        const b = e.target.closest("button");
        if (!b) return;
        if (b.dataset.act === "to-activity") {
          const p = {
            date: $("#st-date", w)?.value || v.date,
            start: $("#st-start", w)?.value || v.start,
            end: $("#st-end", w)?.value || v.end,
            title: $("#st-title", w)?.value,
            notes: getRichNoteVal($("#st-notes", w))
          };
          closeModal(w);
          openEditor(null, p);
        } else if (b.dataset.act === "to-travel") {
          const p = {
            date: $("#st-date", w)?.value || v.date,
            start: $("#st-start", w)?.value || v.start,
            title: $("#st-title", w)?.value,
            notes: getRichNoteVal($("#st-notes", w))
          };
          closeModal(w);
          openTravel(null, p);
        } else if (b.dataset.act === "to-holiday") {
          const p = {
            date: $("#st-date", w)?.value || v.date,
            start: $("#st-start", w)?.value || v.start,
            end: $("#st-end", w)?.value || v.end,
            title: $("#st-title", w)?.value,
            notes: getRichNoteVal($("#st-notes", w))
          };
          closeModal(w);
          openHoliday(null, p);
        }
      });
      $("#studyform", w).addEventListener("submit", (e) => {
        e.preventDefault();
        const err = $("#st-err", w);
        const title = $("#st-title", w).value.trim();
        const date = validY($("#st-date", w).value);
        const start = validT($("#st-start", w).value);
        const end = validT($("#st-end", w).value);
        const notes = getRichNoteVal($("#st-notes", w));
        if (!title) {
          err.textContent = "Informe o tema ou assunto do estudo (ex: As 70 Semanas).";
          $("#st-title", w).focus();
          return;
        }
        if (!date || !start || !end) {
          err.textContent = "Preencha a data e os horários do estudo.";
          return;
        }
        if (toMin(end) <= toMin(start)) {
          err.textContent = "O horário de fim precisa ser posterior ao de início.";
          return;
        }
        const activeRev = intervals.filter((x) => x.active);
        const sessions = stSessions();
        if (!sessions.length) {
          err.textContent = v.rmode === "semana" ? "Escolha os dias da semana e quantas vezes quer estudar (ou o limite final)." : "Escolha pelo menos um dia no calendário.";
          return;
        }
        if (v.rmode !== "uma" && +v.times && sessions.length < +v.times) {
          err.textContent = v.rmode === "semana" ? `Até ${fmtD(v.until)} cabem só ${sessions.length} de ${v.times} vezes. Aumente os dias da semana ou o limite.` : `Você escolheu ${sessions.length} de ${v.times} dias. Escolha mais ${+v.times - sessions.length} no calendário.`;
          return;
        }
        const goalOn = v.rmode !== "uma" && $("#st-goal-on", w).checked && sessions.length > 1;
        const goalName = ($("#st-goal-name", w).value || "").trim() || `Estudar ${title}`;
        const mainId = "s_" + uid();
        const cleanTitle = title.toLowerCase().startsWith("estudo") ? title : `Estudo: ${title}`;
        const revTime = v.revTouched ? validT($("#st-rev-time", w).value) || end : end;
        const revDur = v.revDur || 30;
        const mainItem = {
          id: mainId,
          kind: "activity",
          title: cleanTitle,
          date: sessions[0],
          start,
          end,
          category: "estudos",
          priority: "alta",
          status: "planejada",
          notes,
          recur: sessions.length > 1 ? { freq: "custom", days: [], until: "", dates: sessions } : { freq: "none" },
          reminder: 15,
          fixed: false,
          autoResched: true,
          subtasks: [],
          links: [],
          files: [],
          study: { revs: activeRev.map((r) => ({ days: r.days, label: r.label })), revTime, revDur },
          goal: goalOn ? { enabled: true, name: goalName, target: sessions.length, perWeek: v.rmode === "semana" ? v.wd.length : 0, days: v.rmode === "semana" ? v.wd.slice() : [], until: sessions[sessions.length - 1], dates: sessions, done: 0 } : { enabled: false, target: 5, done: 0 },
          history: [{ at: Date.now(), text: `Estudo criado: ${sessions.length} ${plural(sessions.length, "sessão", "sessões")}, ${activeRev.length} revisões por sessão` }]
        };
        putItem(mainItem);
        closeModal(w);
        render();
        toast(`Estudo “${title}”: ${sessions.length} ${plural(sessions.length, "sessão", "sessões")}${activeRev.length ? ` com ${activeRev.length} revisões cada (clique no ícone ↻ do estudo para ver os balões)` : ""}${goalOn ? `. Meta “${goalName}” criada no painel Metas` : ""}.`);
      });
    }
  );
}
export function diffDaysY(a, b) {
  if (!validY(a) || !validY(b)) return 0;
  const [y1, m1, d1] = a.split("-").map(Number);
  const [y2, m2, d2] = b.split("-").map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 864e5);
}
export function shadeDays(tr) {
  if (Array.isArray(tr.slots) && tr.slots.length) return [...new Set(tr.slots.map((x) => x.date))].sort();
  const out = [];
  for (let x = tr.date; x <= tr.endDate && out.length < 800; x = addY(x, 1)) out.push(x);
  return out;
}
export async function deleteShade(tr0, day, label) {
  const days = shadeDays(tr0);
  const d = day && days.includes(day) ? day : null;
  const name = `“${tr0.title || label}”`;
  let v;
  if (days.length <= 1) {
    v = await ask(`Apagar ${label.toLowerCase()}`, `Apagar ${name} e tirar o sombreado?`, [{ label: "Cancelar", value: null }, { label: "Apagar", value: "all", kind: "btn-danger" }]);
  } else {
    const opts = [{ label: "Cancelar", value: null }];
    if (d) opts.push({ label: `Somente ${fmtD(d)}`, value: "one" });
    if (d && d > days[0]) opts.push({ label: `De ${fmtD(d)} em diante`, value: "from" });
    opts.push({ label: "Todos os dias", value: "all", kind: "btn-danger" });
    v = await ask(`Apagar ${label.toLowerCase()}`, `${name} sombreia ${days.length} dias (${fmtD(days[0])} a ${fmtD(days[days.length - 1])}).${d ? ` Você abriu pelo dia ${fmtD(d)}.` : ""} O que você quer apagar?`, opts);
  }
  if (!v) return false;
  const tr = clone(tr0);
  const save = (x) => {
    x.updatedAt = Date.now();
    S.travels.set(x.id, x);
    Store.write(x.id);
  };
  const kill = () => {
    S.travels.delete(tr.id);
    Store.write(tr.id);
  };
  const clampH = (x) => {
    if (x.holiday && x.hday) {
      if (x.hday < x.date) x.hday = x.date;
      if (x.hday > x.endDate) x.hday = x.endDate;
    }
  };
  if (v === "all" || v === "from" && d <= days[0]) {
    kill();
    toast(`${label} apagado.`);
    return true;
  }
  if (Array.isArray(tr.slots) && tr.slots.length) {
    tr.slots = tr.slots.filter((x) => v === "one" ? x.date !== d : x.date < d);
    if (!tr.slots.length) kill();
    else {
      tr.date = tr.slots[0].date;
      tr.start = tr.slots[0].start;
      tr.endDate = tr.slots[tr.slots.length - 1].date;
      tr.end = tr.slots[tr.slots.length - 1].end;
      save(tr);
    }
  } else if (v === "from") {
    tr.endDate = addY(d, -1);
    tr.end = "23:59";
    clampH(tr);
    save(tr);
  } else {
    if (d === tr.date) {
      tr.date = addY(d, 1);
      tr.start = "00:00";
      clampH(tr);
      save(tr);
    } else if (d === tr.endDate) {
      tr.endDate = addY(d, -1);
      tr.end = "23:59";
      clampH(tr);
      save(tr);
    } else {
      const b = { ...clone(tr), id: (tr.holiday ? "h_" : "t_") + uid(), date: addY(d, 1), start: "00:00", createdAt: Date.now() };
      tr.endDate = addY(d, -1);
      tr.end = "23:59";
      clampH(tr);
      clampH(b);
      save(tr);
      save(b);
    }
  }
  toast(v === "one" ? `${label}: ${fmtD(d)} apagado; os outros dias continuam.` : `${label}: apagado de ${fmtD(d)} em diante.`);
  return true;
}
export function notesToTop(w) {
  const mb = w && w.querySelector(".m-b");
  if (!mb) return;
  const secs = [...mb.querySelectorAll(":scope > .ed-sec, :scope > .sect, :scope > section, :scope > div > .ed-sec")].filter((x) => {
    const h = x.querySelector(":scope > h3");
    return h && /^(anota[çc][õo]es|anexos)$/i.test(h.textContent.trim());
  });
  if (!secs.length) return;
  const anchor = mb.querySelector(":scope > .plan-status");
  let ref = anchor ? anchor.nextSibling : mb.firstChild;
  secs.forEach((x) => {
    x.classList.add("top-notes");
    mb.insertBefore(x, ref);
  });
}
export function openHoliday(id, preset = {}) {
  // Feriado = só um sombreado que reserva os dias (por cima das atividades), como o das viagens
  if (S.readOnly) {
    toast("Esta agenda está disponível só para leitura.");
    return;
  }
  const existing = id ? S.travels.get(id) : null;
  const v = {
    title: existing ? existing.title || "" : String(preset.title || "").replace(/^Feriado:\s*/i, ""),
    date: existing ? existing.date : preset.date || todayY(),
    endDate: existing ? existing.endDate : preset.endDate || preset.date || todayY(),
    hday: existing ? existing.hday || existing.date : preset.date || todayY(),
    start: existing ? existing.start : "00:00",
    end: existing ? existing.end : "23:59",
    holidayType: existing && existing.holidayType || "Nacional",
    notes: existing ? existing.notes || "" : preset.notes || ""
  };
  const types = ["Nacional", "Estadual / Municipal", "Ponto Facultativo / Recesso"];
  const labels = { "Nacional": "Nacional", "Estadual / Municipal": "Estadual / Municipal", "Ponto Facultativo / Recesso": "Recesso / Facultativo" };
  showModal(
    `<form id="holidayform" class="pform" novalidate>
    <div class="m-h">
      <span class="dot" style="--c:#1E3A8A;width:14px;height:14px"></span>
      <input class="title" id="hol-title" placeholder="Nome do feriado (ex: Natal, Sexta-feira Santa, Tiradentes…)" value="${esc(v.title)}" ${existing ? "" : "autofocus"} aria-label="Nome do feriado">
    </div>
    <div class="m-b">
      ${!existing ? `<div class="seg kind-seg" role="group">
              <button type="button" data-act="to-activity" aria-pressed="false">Atividade</button>
              <button type="button" data-act="to-study" aria-pressed="false">Estudos</button>
              <button type="button" data-act="to-travel" aria-pressed="false">Viagem</button>
              <button type="button" data-act="to-ferias" aria-pressed="false">Férias</button><button type="button" data-act="to-reservado" aria-pressed="false">Reservado</button>
              <button type="button" aria-pressed="true">Feriado</button><button type="button" data-act="to-projeto" aria-pressed="false">Projeto</button><button type="button" data-act="to-escala" aria-pressed="false">Escala de pregação</button>
            </div>`  : `<div class="escf-convbar"><button type="button" class="btn btn-sm" data-act="to-escala-conv" data-conv-kind="travel" data-conv-id="${esc(existing.id)}">Mudar para Escala de pregação</button></div>`}
      <section class="ed-sec"><h3 class="ed-h">Período</h3>
      <div class="hol-row3">
        <label class="field" for="hol-day">Dia do feriado<input type="date" id="hol-day" value="${v.hday}" required></label>
        <label class="field" for="hol-before">Sombrear dias antes<input type="number" id="hol-before" class="inp" min="0" max="60" inputmode="numeric" value="${Math.max(0, diffDaysY(v.date, v.hday))}"></label>
        <label class="field" for="hol-after">Sombrear dias depois<input type="number" id="hol-after" class="inp" min="0" max="60" inputmode="numeric" value="${Math.max(0, diffDaysY(v.hday, v.endDate))}"></label>
      </div>
      <div class="form-grid">
        <label class="field" for="hol-date">Sombreado começa em<input type="date" id="hol-date" value="${v.date}" required></label>
        <label class="field" for="hol-end-date">Sombreado termina em<input type="date" id="hol-end-date" value="${v.endDate}" required></label>
      </div>
      <div class="form-grid">
        <label class="field" for="hol-start">Começa às (no primeiro dia)<input type="time" id="hol-start" value="${v.start}" step="300"></label>
        <label class="field" for="hol-end">Termina às (no último dia)<input type="time" id="hol-end" value="${v.end}" step="300"></label>
      </div>
      </section>
      <section class="ed-sec"><h3 class="ed-h">Tipo</h3>
        <div class="field"><div class="seg" role="group" id="hol-type-seg">
          ${types.map((x) => `<button type="button" data-hol-type="${x}" aria-pressed="${x === v.holidayType}">${labels[x]}</button>`).join("")}
        </div></div>
      </section>
      <section class="ed-sec"><h3 class="ed-h">Anotações</h3>${richNotesFieldHTML("hol-notes", "", v.notes || "", "", false)}</section>
      <div class="err-msg" id="hol-err" role="alert"></div>
    </div>
    <div class="m-f">
      ${existing ? `<button type="button" class="btn btn-danger btn-sm" data-act="hol-del">Apagar feriado</button>` : ""}
      <span class="sp"></span>
      <button type="button" class="btn" data-close>Cancelar</button>
      <button type="submit" class="btn btn-primary" style="">${existing ? "Salvar" : "Sombrear feriado"}</button>
    </div>
  </form>`,
    (w) => {
      bindRichNotes(w, (id2, val) => {
        if (id2 === "hol-notes") v.notes = val;
      });
      if (existing) notesToTop(w);
      const hd = () => validY($("#hol-day", w).value);
      const fromCounts = () => {
        const day = hd();
        if (!day) return;
        const bf = Math.max(0, Math.min(60, parseInt($("#hol-before", w).value, 10) || 0));
        const af = Math.max(0, Math.min(60, parseInt($("#hol-after", w).value, 10) || 0));
        $("#hol-date", w).value = addY(day, -bf);
        $("#hol-end-date", w).value = addY(day, af);
      };
      const fromRange = () => {
        const day = hd();
        let d1 = validY($("#hol-date", w).value);
        let d2 = validY($("#hol-end-date", w).value);
        if (!day || !d1 || !d2) return;
        if (d1 > day) $("#hol-date", w).value = d1 = day;
        if (d2 < day) $("#hol-end-date", w).value = d2 = day;
        $("#hol-before", w).value = String(diffDaysY(d1, day));
        $("#hol-after", w).value = String(diffDaysY(day, d2));
      };
      w.addEventListener("input", (e) => {
        const id = e.target.id;
        if (id === "hol-day" || id === "hol-before" || id === "hol-after") fromCounts();
      });
      w.addEventListener("change", (e) => {
        const id = e.target.id;
        if (id === "hol-date" || id === "hol-end-date") fromRange();
        if (id === "hol-before" || id === "hol-after") {
          e.target.value = String(Math.max(0, Math.min(60, parseInt(e.target.value, 10) || 0)));
          fromCounts();
        }
      });
      w.addEventListener("click", async (e) => {
        const b = e.target.closest("button");
        if (!b) return;
        if (b.dataset.holType) {
          v.holidayType = b.dataset.holType;
          $$("[data-hol-type]", w).forEach((btn) => btn.setAttribute("aria-pressed", String(btn === b)));
          return;
        }
        if (b.dataset.act === "hol-del" && existing) {
          if (!await deleteShade(existing, preset.day, "Feriado")) return;
          closeModal(w);
          render();
          return;
        }
        if (b.dataset.act === "to-activity") {
          const p = {
            date: $("#hol-date", w)?.value || v.date,
            start: $("#hol-start", w)?.value || v.start,
            end: $("#hol-end", w)?.value || v.end,
            title: $("#hol-title", w)?.value,
            notes: getRichNoteVal($("#hol-notes", w))
          };
          closeModal(w);
          openEditor(null, p);
        } else if (b.dataset.act === "to-study") {
          const p = {
            date: $("#hol-date", w)?.value || v.date,
            start: $("#hol-start", w)?.value || v.start,
            end: $("#hol-end", w)?.value || v.end,
            title: $("#hol-title", w)?.value,
            notes: getRichNoteVal($("#hol-notes", w))
          };
          closeModal(w);
          openStudy(null, p);
        } else if (b.dataset.act === "to-travel") {
          const p = {
            date: $("#hol-date", w)?.value || v.date,
            start: $("#hol-start", w)?.value || v.start,
            title: $("#hol-title", w)?.value,
            notes: getRichNoteVal($("#hol-notes", w))
          };
          closeModal(w);
          openTravel(null, p);
        }
      });
      $("#holidayform", w).addEventListener("submit", (e) => {
        e.preventDefault();
        const err = $("#hol-err", w);
        const title = $("#hol-title", w).value.trim().replace(/^Feriado:\s*/i, "");
        const hday = validY($("#hol-day", w).value);
        const d1 = validY($("#hol-date", w).value);
        const d2 = validY($("#hol-end-date", w).value) || d1;
        const start = validT($("#hol-start", w).value) || "00:00";
        const end = validT($("#hol-end", w).value) || "23:59";
        const notes = getRichNoteVal($("#hol-notes", w));
        if (!title) {
          err.textContent = "Informe o nome do feriado.";
          $("#hol-title", w).focus();
          return;
        }
        if (!d1 || !d2) {
          err.textContent = "Preencha o primeiro e o último dia do feriado.";
          return;
        }
        if (d2 < d1) {
          err.textContent = "O último dia precisa ser igual ou depois do primeiro.";
          return;
        }
        if (!hday || hday < d1 || hday > d2) {
          err.textContent = "O dia do feriado precisa estar dentro do período sombreado.";
          return;
        }
        if (d1 === d2 && toMin(end) <= toMin(start)) {
          err.textContent = "O horário de fim precisa ser depois do início.";
          return;
        }
        const hv = {
          id: existing ? existing.id : "t_" + uid(),
          kind: "travel",
          holiday: true,
          holidayType: v.holidayType,
          title,
          date: d1,
          hday,
          start,
          endDate: d2,
          end,
          notes,
          createdAt: existing ? existing.createdAt || Date.now() : Date.now(),
          updatedAt: Date.now()
        };
        S.travels.set(hv.id, hv);
        Store.write(hv.id);
        closeModal(w);
        render();
        toast(d1 === d2 ? `Feriado “${title}” sombreado em ${fmtDW(d1)}.` : `Feriado “${title}” (${fmtDW(hday)}) sombreado de ${fmtDW(d1)} a ${fmtDW(d2)}.`);
      });
    }
  );
}
// Membros IASD Santo Amaro (importados da planilha): [NOME, ano, mês, dia]
export let IMPORT_MEMBERS = [["ABILIO LIMA PORTUGAL FILHO",1975,8,10],["ADENILDA SANTANA RANGEL",1978,3,13],["ADNAN GOMES DA SILVA",1976,1,5],["ADRIANA FREITAS VALENTIM",1972,8,15],["ADRIANA MARIA MACEDO DE SOUZA SILVA",1973,2,23],["ADRIANO RODRIGUES ALENCAR",1978,2,11],["AGUINALDO VIEIRA COSTA",1950,6,20],["AHYLA DE JESUS CABRAL",2003,12,4],["ALAN JANUARIO DA SILVA",1981,4,27],["ALANNA VIEGAS LIMA DA SILVA",2014,8,24],["ALCEDINO DE SOUZA",1926,3,5],["ALCIDES FERREIRA CABRAL",1950,2,4],["ALCILENE LIMEIRA LOPES TOMAZELI",1972,7,23],["ALDOMIRO JOAQUIM DA SILVA",1951,8,5],["ALEXANDRE ANTONIO DE SOUZA LEÃO",1958,12,6],["ALEXANDRE ROBERTO DOS SANTOS",1980,11,14],["ALINE EMILIO DOS SANTOS",1986,9,29],["ALINE PEREIRA CAVALCANTI",1997,10,10],["AMANDA CABRERIZO BRAVO",1990,4,20],["AMANDA GOMES ARCANJO",1981,10,17],["ANA BEATRIZ MARCELINO NOBRE",1999,7,28],["ANA CLARA ALMEIDA ALENCAR",2009,3,5],["ANA CLARA SALES DE CAMPOS",2010,1,10],["ANA CLAUDIA SANTOS GOMES",1992,10,6],["ANA CONCEIÇÃO VIEIRA DOS SANTOS",1981,10,1],["ANA CRISTINA VIDIGAL NAVARROS",2004,1,23],["ANA NERY SANTOS DA SILVA",1980,9,28],["ANA PAULA VIDGAL FIGUEIREDO",1976,2,24],["ANANDO AGNEY BALIZA DE SOUZA",1991,9,12],["ANDIARA CRISTINA PLACIDES PEREIRA",1975,10,14],["ANDREIA DA CONCEICAO ANDRE",1974,9,12],["ANDREIA DE SA TORRES RAMOS",1981,11,3],["ANDREIA LUCIA DE MELLO BLAU",1972,4,23],["ANGELA MARIA DOS SANTOS FELIPE",1970,10,18],["ANTHONY DE ARAÚJO TAVARES",2005,11,5],["ANTONIA RUIZ DIAS ROCHA",1952,2,25],["ANTONIO CARLITO DOS SANTOS RANGEL",1975,1,26],["ANTONIO RAIMUNDO DOS SANTOS",1954,12,7],["ARISTIDES DA SILVA",1926,4,16],["ARTHUR BALDUINO DE ALMEIDA",2011,8,17],["ARTHUR MARINHO VIEIRA",2006,9,19],["ARTHUR SILVA BERDUSCO DE SOUZA",2000,6,6],["ATHAYNARA DE JESUS CABRAL",1996,10,8],["AUGUSTA SMOLER",1930,2,25],["AUGUSTO CESAR SILVA LEOPOLDO",1980,9,5],["AUGUSTO CHAGAS LIMA DO CARMO",1988,12,24],["BARBARA IVANIA RANGEL PRAZERES",1976,8,18],["BARBARA LARA CORDEIRO",1993,9,22],["BEATRIZ KATZENWADEN LOPES DA SILVA",2000,1,16],["BEATRIZ SALLES SIQUEIRA",2004,5,19],["BEATRIZ TRINDADE COSTA",1998,10,12],["BENEDICTA FORTUNATA PEREIRA",1920,9,29],["BENEDITO LAMEIRA MOREIRA",1961,3,25],["BENJAMIN DE JESUS PALMEIRA",2012,3,9],["BETANIA GOMES DA SILVA",1967,5,16],["BIANCA CRUZ E SILVA TERASHIMA",1989,8,17],["BRUNO SALLES SIQUEIRA",1998,4,19],["CAIO VALDECY QUEIROZ DOS SANTOS FIDENCIO",2002,6,22],["CAMILA ALVES GAGLIARDI DIAS",1979,3,22],["CARLOS ALBERTO PUCCI",1956,5,18],["CARLOS ANTONIO BAREIRO PICO",1960,11,18],["CARLOS AUGUSTO OLIVEIRA VASCONCELLOS",1982,4,2],["CARLOS ROBERTO PEREIRA CORREA",1953,7,5],["CAROLINA APARECIDA NOBRE",1970,6,28],["CELIA PEGORIN DA SILVA",1939,5,8],["CELSO PAULO SIQUEIRA LIMA",1945,8,22],["CESAR PEIXOTO AZEVEDO DE PAULO",1988,10,14],["CHRISTINA FELLAO CRISPIM NARCISO",1973,8,20],["CIBELE PEREIRA DE ARAUJO",1988,8,22],["CLAUDETE NAZARE PEREIRA DA CONCEICAO",1959,2,2],["CLAUDIO ALMEIDA FUSCO",1989,1,30],["CLAUDIO DE JESUS GOMES",1982,8,3],["CLEONICE DE JESUS ARAUJO",1969,2,11],["CLEUDIMAR DOS REIS PEREIRA",1974,12,22],["CRISTIANE REIS DE OLIVEIRA LOPES",1978,11,21],["CRISTIANE SIQUEIRA SANT´ANNA",1988,1,23],["CRISTIANE TAVARES CAVALCANTE",1980,2,10],["DALILA MADALENA MACHADO",1953,8,17],["DALVA RIBEIRO DE MOURA",1932,7,31],["DANIELE DE MATOS GOMES",1985,10,22],["DANIELLE BORGES NOBRE",1983,8,19],["DANILO MASSANORI TERASHIMA DA SILVA",1990,8,13],["DANILO ROSA DE LIMA",1991,10,21],["DANNY BERGAMI BRAVO",1991,7,20],["DAVI WILLIAM OLIVEIRA DE BRITO",1991,2,2],["DAVID ALISSON HONÓRIO BRITO",1996,12,18],["DERCI PINTO DE SOUZA SANTANA",1959,9,1],["DJANIRA ERMINIA DE SOUZA",1940,9,22],["DOMINIQUE ALVES MAIA",2009,4,9],["DORALICE CERQUEIRA DA CRUZ E SILVA",1962,3,12],["DORIVALDO DE FRANÇA CUNHA",1976,5,1],["EDEMAR JOÃO TOMAZELI",1963,1,18],["EDILSON DE LIMA PAES LANDIN",1968,4,13],["EDINA MARIA BRASIL MEZA",1945,7,27],["EDMILSON PONTES DE SOUZA",1969,1,21],["EDUARDO BECKER",1955,7,19],["EDUARDO BECKER JUNIOR",1976,11,21],["ELAINE FELLAO CRISPIM",1966,3,15],["ELAINE RODRIGUES CORREIA",1989,3,27],["ELIANA CARDEAL DE OLIVEIRA KANEGUSUKE",1963,10,1],["ELIANA CONRADO GOTTSFRITZ FERNANDES",1977,11,9],["ELIEL PITLOVANCIV",1969,3,14],["ELISA POLLASTRINI MOREIRA",1940,10,15],["ELISABETE DE PONTES ATTENE GREGOR",1966,6,29],["ELISANGELA VIEGAS LIMA DA SILVA",1979,7,21],["ELIZIA MARIA BATISTA",1948,6,11],["ELLEN DE OLIVEIRA NARCISO PITLOVANCIV",1966,7,13],["ELLEN FERREIRA DE LIMA",2009,4,24],["ELZA DOS SANTOS GARCEZ",1939,9,9],["EMERSON NARCISO PITLOVANCIV",1998,4,16],["ENZO NOBRE DAMASIO",2011,4,6],["ERICK ADOLFO ARADO",1981,10,5],["ERONDI BECKER",1952,5,17],["ESDRAS LEITE SANTOS",1978,8,31],["ESTER FERNANDES PEREIRA SAMPAIO",1990,2,14],["ESTER ROSA DA SILVA",1988,3,15],["EVELYN ZUMEIG QUEIROS SANTOS",1979,10,8],["EVERALDO DE ALMEIDA VIEIRA",1982,4,19],["FABRICIO BARROS BARBOSA DE SOUZA",1999,11,29],["FATIMA MONIQUE DE OLIVEIRA DOS SANTOS",1980,10,28],["FELIPE RICARDO BARBOSA BEZERRA",2002,4,1],["FELIPE SANTANA RANGEL",2010,2,19],["FILIPE KUMPEL VALENTIM MENDES",1994,9,3],["FILLIPE DE CARVALHO SOUZA",1990,8,13],["FILOMENA ALVES DE QUEIROZ",1933,11,14],["FLAVIA FERREIRA DE ARAUJO",1977,7,28],["FLAVIA PONTES QUEIROZ SANTOS",2003,6,24],["FLÁVIA SILVA DOS ANJOS",1993,1,31],["FLÁVIA STORCHE BITTENCOURT CARVALHO",2003,7,22],["FRANCINE DE OLIVEIRA ARAUJO",1994,2,19],["FRANCISCA BARROS DA COSTA AMORIM",1964,6,24],["FRANCISCA DA NOBREGA PRADO",1963,8,9],["FRANKLIN PLACIDES PEREIRA",1969,9,27],["GABRIEL ARPAD RIBEIRO SARKANY",2001,10,12],["GABRIEL MARCELINO NOBRE",2002,10,24],["GABRIELA FERREIRA VENTURELLI GAYA",1997,4,29],["GABRIELI VITORIA BARROS DA SILVA",2002,3,9],["GEAN CARLOS MONTE SANTOS",1994,3,8],["GELVA DOS SANTOS CORREA",1956,9,28],["GENILDA MARIA MARCELINO NOBRE",1970,2,7],["GENIVAL ARAUJO DOS SANTOS",1978,4,8],["GEOVANNA SILVA MOURA",2002,6,11],["GERY ALVES DE SOUZA",1952,8,22],["GILBERTO ALVES GONÇALVES",1967,2,28],["GILBERTO BARBOSA",1972,11,19],["GILSON GOMES CARVALHO",1970,10,27],["GIOVANNA DA SILVA MOREIRA",2001,9,19],["GIOVANNA DE PAULA SIMÕES",1999,11,6],["GIOVANNA NARCISO PITLOVANCIV",2002,8,21],["GIOVANNI PERROTA PAULINO",2003,11,12],["GIULIA BASTOS DA SILVA",2004,4,2],["GIUSEPPE MELAZZO FILHO",1997,4,2],["GLENDA POTJE GERALDO",1975,5,18],["GRACIELA ELIZABETH CAMPOS MONTERO",1958,5,20],["GRAZIELLE APARECIDA DE SOUSA GOMES",2004,3,16],["GRAZIELY BARROS DA SILVA",2005,9,7],["GUILHERME BORGES LEOPOLDO",2006,6,27],["GUILHERME DA SILVA MOREIRA",1998,4,8],["HAGAR FOGAÇA DOS SANTOS",1980,9,24],["HANNAH OLIVEIRA LEITE GONÇALVES",2002,3,8],["HEBERT NOBRE",1969,2,13],["HELLEN OLIVEIRA CARDOSO",1991,1,10],["HENRIQUE ESTEVES RAMOS",1982,3,15],["HENRIQUE NOGUEIRA LEMOS",2004,2,27],["HERNANI LOPES DOS SANTOS",1978,7,23],["HIAGO GOMES DE FREITAS",2010,10,23],["IDA FUQUINER KLEIN",1931,5,20],["IRACEMA MOREIRA",1942,12,12],["IRENE SPINELI DE ANDRADE",1939,9,19],["ISABELLA ALVES BARG",1999,12,27],["ISIDRO CHICULO SANENE",1988,10,30],["ISMAEL ANTONIO NOBRE",1980,11,10],["ISRAEL DA SILVA",1998,10,24],["ITALO ALAMINO DOSSANTOS",1993,1,21],["IVANI OLIVEIRA FERRARI",1935,9,10],["IVANIR MIGUEL DA SILVA",1960,3,11],["IVONE DA SILVA OLIVEIRA",1974,4,4],["IZABEL PEREIRA DE ARAUJO",1956,1,19],["IZABELLA VILACA PEREIRA",2000,9,8],["IZILDA MARIA LOPES ALBANO",1953,7,19],["JACQUELINE SAYURI DE OLIVEIRA KANEGUSUKE",1994,12,10],["JANAINA SILVA GOMES",1993,7,1],["JANES BATISTA DA COSTA",1959,3,25],["JANUBIO NEVES DA SILVA",1975,1,28],["JEFFERSON JANZEN",1982,4,13],["JENEFER SILVA MONTEIRO",1987,4,22],["JEOVA FERRAZ CORDEIRO",1965,9,6],["JERUZA DA SILVA SANTOS MATIAS",1992,6,1],["JESSICA SANTOS PEDROSO BELLA",1989,7,20],["JESSICA TENÓRIO SILVA SILVA",1992,3,31],["JHONIELSON JOGLI CONTENTE MOREIRA",1988,6,28],["JOANA SILVA OLIVEIRA",1955,6,23],["JOANNA D´AMICO MIGLIOLI",2009,1,8],["JOÃO BATISTA RAMALHO DAMÁSIO",1973,5,16],["JOAO CARLOS BELLA JUNIOR",1987,1,3],["JOAO CARLOS FERRAZ CORDEIRO",1975,7,15],["JOÃO PAULO COSTA RAMPAZZO",1980,7,29],["JOÃO PEDRO CARDOSO XAVIER DA SILVA",2003,4,21],["JOÃO VICTOR LOPES RODRIGUES",2001,7,10],["JOÃO VITOR DE OLIVEIRA VIEIRA",2004,3,2],["JOÃO VITOR SANTOS DA SILVA SOUZA",2009,9,10],["JOSAFA FERRAZ CORDEIRO",1966,9,10],["JOSE BELTRAO DE LIMA",1945,12,28],["JOSE DE ABREU ROCHA",1945,12,2],["JOSE LIMA SANTOS",1959,5,15],["JOSE MALRIDINO DE BRITO",1960,3,17],["JOSE NAPOLEAO DE SOUSA",1942,8,16],["JOSE ROMILDO BATISTA",1964,7,31],["JOSEFINA SOUZA MARQUES",1951,3,21],["JOSELINA DE OLIVEIRA GARCIA",1942,1,7],["JOVITA LOPES MILITAO",1928,10,5],["JUAN CARLOS CORREIA DA SILVA",1982,11,15],["JUCELIO GOMES ARAÚJO DE FREITAS",2006,11,7],["JULIA BORGES DA SILVA",2007,7,20],["JULIA FRANCISCO DA PAZ MARTINS",2006,2,17],["JULIA SABINA DE OLIVEIRA",1938,12,6],["JULIA SOUZA ARAUJO",2011,5,24],["JULIA VILACA PEREIRA",2003,5,29],["JULIANA FLORENCIO COSTA",1995,9,19],["JULIO CESAR DUARTE CAVALCANTE",1981,4,9],["JUSTINA SCANDIUSS DA SILVA",1928,7,14],["KARINA HUSSEIN NASSER",1974,8,30],["KATIA CAMILO DE SOUZA",1977,7,11],["KATIANE MARIA DE JESUS",1989,6,7],["KAUAN LINSTEM DE PAULA E SILVA",1992,12,15],["KAUANE DE SOUZA RODRIGUES",1999,11,19],["KESSLER GONCALVES DOS REIS",1996,11,12],["KIMBERLY OLIVEIRA LEITE GONÇALVES",2005,9,26],["KRYSTEE OLIVEIRA LEITE GONÇALVES",2005,9,26],["LAERCIO ANTONIO DIAS",1963,6,14],["LAIS LUCENA DA SILVA",1998,8,4],["LAISA VITÓRIA NASCIMENTO SANTOS",2003,6,5],["LAURA BEZERRA FIGUEIRA",1941,1,13],["LAURA BORGES DA SILVA",2015,4,30],["LAURA DA CRUZ MOLEIRO",2009,1,17],["LAURA PEIXOTO AZEVEDO DE PAULO",1998,7,10],["LEIA ELIANA LENZ LOPES",1967,3,3],["LIDIA MATTOS",1933,10,27],["LIVIA GABRIELLY PUCCINELLI SOARES",2002,2,19],["LIZA DE SOUZA VIEGAS",1982,5,18],["LOUVANE DIAS E SILVA",1982,9,28],["LUAN D´AMICO MIGLIOLI",2010,3,4],["LUCI DE FATIMA RUAO DEUSDEANTE",1963,9,29],["LUCIA MARIA CARDOSO NORMANDA DA SILVA",1951,3,17],["LUCILENE PEREIRA SENA",1967,11,30],["LUIDY MATIAS DA SILVA",1998,5,29],["LUIZ CLAUDIO FERREIRA DE SOUZA",1978,1,17],["LUIZ DAVI VIEIRA DOS SANTOS",2013,6,25],["LUZINALVA MARIA DE SENA DA SILVA",1959,7,25],["MANUELA ROSA CORREIA",2016,9,12],["MARCELO DOS SANTOS BARROS",1983,10,25],["MARCELO MATIAS BRANDÃO",1986,11,13],["MARCIA APARECIDA DOS SANTOS",1967,3,2],["MARCIA APARECIDA LOFRANO",1957,3,11],["MARCIA BORGES LEOPOLDO",1982,2,17],["MARCIA RENATA BECKER VASCONCELLOS",1980,1,14],["MARCIANA BALDUINO DE SOUZA",1984,8,27],["MARCOS DE OLIVEIRA VALENTIM",1982,5,4],["MARGARIDA DE CAMARGO SILVA",1949,2,7],["MARIA CELIA FEITOZA",1953,2,15],["MARIA CONCEICAO DE CARVALHO",1936,12,12],["MARIA DA CONCEIÇAO ALVES DA SILVA",1974,12,10],["MARIA DA CONCEIÇÃO SILVA",1965,4,14],["MARIA DAS GRACAS RIBEIRO",1954,6,20],["MARIA DAS MERCES FERNANDES LOBO",1975,8,28],["MARIA DE FATIMA ANDRADE DOS SANTOS",1968,5,7],["MARIA DE LOURDES FERRAO PINTO BECKER",1956,7,10],["MARIA DO CARMO DE ANDRADE",1963,12,13],["MARIA DO CARMO GOMES DE OLIVEIRA",1930,10,18],["MARIA EDILENE SALES DE CAMPOS",1979,12,9],["MARIA EDUARDA PEREIRA DA SILVA",2003,3,2],["MARIA EDVANIA BARROS DA SILVA",1973,12,15],["MARIA ELIZONETE SOUSA DE JESUS",1979,8,4],["MARIA FERNANDES DE JESUS SANTOS",1942,6,7],["MARIA GLORIA DO NASCIMENTO",1962,8,28],["MARIA HELENA BORGES TAVARES",1945,8,31],["MARIA HELENA CAETANO DE SOUZA",1951,6,7],["MARIA INES DA COSTA",1958,1,4],["MARIA LUIZA LOFRANO AMARAL",1991,4,25],["MARIA LUIZA RODRIGUES KOVAL",1957,10,25],["MARIA MATOS SOUSA",1971,4,30],["MARIA ORLANIA TEIXEIRA FLOR",1987,12,14],["MARIA PEREIRA NOVA",1943,8,28],["MARIA ROSÁRIO MAMANI RIOS",1987,11,5],["MARIA SIQUEIRA BARBOSA LIMA",1955,7,3],["MARIA TERESA PEIXOTO DE AZEVEDO PAULO",1959,10,22],["MARIA TORQUATO SOBRINHA",1956,4,17],["MARIANA BATISTA SALOMAO",1987,3,7],["MARIANA SALES DE CAMPOS",2015,2,20],["MARILDA AMARAL FREITAS",1950,10,22],["MARILENE SILVA BEDUSCO",1970,4,25],["MARINA GOMES DO ESPÍRITO SANTO",1987,9,12],["MARLEIDE TENORIO ALVES",1967,7,19],["MARTA BATISTA DE OLIVEIRA REIS",1967,1,14],["MARTA SANDRA GOMES DE ALMEIDA ALENCAR",1971,7,26],["MATEUS SOUZA ARAUJO",2015,2,15],["MATHEUS FELIPE MARINHO BANDEIRA SANTOS",2005,9,17],["MATHEUS KUMPEL VALENTIM MENDES",2004,1,27],["MATHEUS PONTES QUEIROZ SANTOS",1999,7,14],["MATHEUS UZAU LUCENA DA SILVA",1999,9,30],["MATTHEW DE OLIVEIRA",2007,5,3],["MAURO EDSON DA COSTA DIAS",1981,4,23],["MAYARA DE OLIVEIRA ALENCAR",1997,6,23],["MAYARA MELLISSA RINALDI BALIZA",1998,7,24],["MICAEL CONCEIÇÃO TEIXEIRA",1997,7,25],["MICHELE PRECIVALE LAVERDE",1978,1,17],["MICHELLI SANTOS LINCH DIAS",1983,1,13],["MIKAELY BARROS DA SILVA",1996,10,6],["MIRIAM DE QUEIROZ SANTOS",1948,3,18],["MOACYR DE OLIVEIRA NARCISO",1967,8,18],["MONICA HUSSEIN NASSER",1981,8,30],["MORGANA DOS SANTOS",1978,3,20],["MURILO BECKER VASCONCELLOS",2013,7,10],["NAIDE GARCIA COSTA",1953,8,6],["NAIR DE SOUZA CORDEIRO",1936,11,27],["NATHALIA BALDUINO DE ALMEIDA",2006,5,4],["NAYARA RODRIGUES ALVES DE SOUSA",2003,8,23],["NEIDE JANE GOMES ALVES DE SOUZA",1978,2,11],["NEIDE PEREIRA CLEMENTE",1956,10,12],["NEIDE PEREIRA SILVA GONÇALVES",1971,5,2],["NELSON ANTONIO CORREIA",1949,4,8],["NELSON DA SILVA",1936,7,28],["NEUDA MARIA LOPES DOS SANTOS",1951,2,26],["NEUSA DE LARA CORDEIRO",1956,3,5],["NEUSA FERREIRA JORGE",1946,1,12],["NICOLAS CAMILO DE SOUZA",2015,1,5],["NILDA GERALDO",1943,5,3],["NILSA SOUZA DA SILVA",1941,5,28],["NILSON BRITO DE SOUZA",1967,4,21],["NOELI MONTEIRO COSTA",1947,7,13],["ODEMY OLIVEIRA E SILVA",1963,10,26],["ODETTE FERNANDES PEIXOTO DE AZEVEDO",1931,12,19],["ODUVALDO VERZOLA",1951,1,21],["OLIMERI MAGRI FRAUCHES",1952,7,19],["OLIVER ARAUJO BECKER",2006,11,23],["OSVALDO BEU",1936,11,25],["PABLO GEOVANNE DO ESPIRITO SANTO",1994,9,4],["PAMELA SILVA DE OLIVEIRA PAULO",1983,10,6],["PATRICIA DAMIANA ROSA DE LIMA",1983,9,23],["PATRICIA ESTRELA BRANDÃO",1984,7,27],["PATRICIA RENATA SOUZA ARAUJO",1984,9,23],["PATRICK FORTES DE LARA",1986,1,21],["PAULINO MATIAS BARACHA",1984,4,9],["PAULO HENRIQUE DO ESPIRITO SANTO",1990,5,20],["PAULO ROBERTO REINA DE ABREU",1980,6,24],["PAULO TADEU DE OLIVEIRA DEUSDEANTE",1964,12,26],["PEDRO COSTA AMORIM",2004,10,22],["PEDRO HENRIQUE DE LIMA SIMOES MAGRO",2003,8,8],["POLICARPO ALVES DA SILVA",1955,1,26],["PRISCILA AMORIM RAMPAZZO",1981,6,1],["PRISCILLA CHERYL MAKAWETSKAS SILVA",1978,7,15],["RAFAEL FERNANDO DA SILVA",1988,5,9],["RAIMUNDA NONATO DA SILVA DE JESUS",1948,1,16],["RAPHAEL BERNARD DA SILVA VIEGAS",2014,2,14],["RAQUEL DE ARAUJO BORGES JANZEN",1977,7,10],["REBECA OLIVEIRA DE BRITO",1990,1,29],["REGINA CELIA SANTOS MORALLES PIVA",1960,5,5],["REGINA MONTEIRO LIMA DE SOUZA",1942,3,2],["REGIS RAIMUNDO RIBEIRO AGUIAR",1964,11,3],["RENATA TENÓRIO ALVES DE OLIVEIRA XAVIER",1986,12,31],["RENATO FERNANDES ARAUJO SANTOS",1994,5,7],["RENATO PEREIRA ARAUJO",1981,12,2],["RISEUDA HENRIQUE DA SILVA",1945,6,7],["RITA NICOLLY OLIVEIRA SILVA",1990,5,6],["RIVELI EUTERIO DOS SANTOS",1972,8,5],["ROBERTO APARECIDO DOS SANTOS",1962,3,15],["RODOLFO PEREIRA SENA",1990,8,14],["RODRIGO JOSE GARANHANI",1992,8,29],["ROGERIO ISHIDA",1970,11,2],["ROMILDE VIEIRA DIAS",1952,3,16],["ROMULO PEREIRA SENA",1996,5,11],["RONALDO MAGNO CEZAR DE SOUZA",1986,11,13],["ROOSEVELT LOUIS",1993,9,14],["ROSA AMELIA DE ALBUQUERQUE SANTOS",1949,11,13],["ROSA GERALDO DOLACIO",1936,11,16],["ROSANGELA MACIEL DE SOUZA LEAO",1971,5,17],["ROSE DANIELI FERREIRA CONTENTE",1991,8,14],["ROSELI DI PARDI",1945,7,26],["ROSELI MARIA RIBEIRO AGUIAR",1975,3,16],["ROSILDA MARIA DUARTE BECKER",1952,10,3],["ROSIMAR BRITO MARQUES FERRAZ",1979,5,18],["RUTE FRANÇA OLIVEIRA",1958,5,7],["RUTH MAXIMINO",1930,5,1],["SÂMELA KAYLA PEREIRA SANTOS",2015,2,20],["SAMILA DIAS DE SOUZA",2001,8,24],["SAMUEL ARAUJO DOS SANTOS",1996,1,11],["SAMUEL BARRA LOPES",2010,9,10],["SEBASTIAN MENGA GERICA NVILE",1997,5,18],["SEBASTIAO LOPES DOS SANTOS",1945,1,28],["SHEILA APARECIDA GOMES",1979,6,5],["SILVIA ROSANE GONCALVES DOS REIS",1964,8,11],["SIMONE RODRIGUES DE ARAUJO",1979,1,3],["SIRLETE NUNES DOS SANTOS",1993,1,16],["SOLANGE PONTES SANTOS",1972,7,14],["STHEPHANY MAKAWETSKAS GABOARDI",2007,3,12],["SUELI MOREIRA CORDEIRO",1963,6,8],["TAMYRES CARVALHO VIANA SANTOS",2001,9,26],["TATIANA APARECIDA SAMPAIO SILVA",1996,11,20],["TATIANA SILVA BORGES",1985,5,2],["TELMA MORAIS ISHIDA",1981,8,16],["TEO CARVALHO",1999,10,13],["TEREZA BECCARI DE OLIVEIRA",1938,9,13],["TEREZA DOS SANTOS BASSI",1952,9,1],["TEREZA VIANA DE SOUSA",1951,6,2],["TEREZINHA DE JESUS FREIRE DA SILVA",1945,4,22],["TEREZINHA FERREIRA RABELLO",1953,3,27],["THAIS FREIRE TOURINHO",1991,6,25],["THATYANNE LOPES SILVA MAGALHÃES",1981,9,6],["THIAGO ASSIS DOS SANTOS",1987,2,16],["THIAGO CESAR BURLANDY GAYA",1996,1,8],["THIAGO DA SILVA MONTEIRO",1986,10,10],["TOSCA NORMA HELENA FUCKNER",1936,10,22],["VALDEMIRO EDVALDO DA SILVA",1972,12,3],["VALÉRIO SALES DE CAMPOS",1978,10,16],["VANESSA BATISTA DE ALENCAR",1993,10,25],["VANESSA CAVALCANTE MARCUS",1983,3,12],["VANESSA DA SILVA TEIXEIRA",1982,6,7],["VANIA RODRIGUES NUNES DE CASTRO",1958,11,20],["VANUZA GOMES DE ARAÚJO",1984,8,28],["VERA DE LIMA ESTELITA SIMOES MAGRO",1975,7,2],["VICTOR HUGO TEIXEIRA LEITE",2014,1,27],["VICTOR NUNES GARABELLI",1984,5,6],["VICTORIA DE OLIVEIRA",2002,11,9],["VICTÓRIA GOMES DE FREITAS",2007,11,24],["VILMA APARECIDA DE CARVALHO",1961,8,30],["VITÓRIA ALVES CARDOSO",2012,12,24],["VITÓRIA GIULIANA ALVES SANTANA",1996,11,14],["WALDEMAR AMBRUS",1955,12,10],["WALMY PREUSS ANDRADE",1936,8,25],["WALQUER SILVA LIMA",1983,11,13],["WENDEL MIGUEL",2001,9,13],["WESLEY DE SOUSA SOARES",1995,4,15],["YASMIN TEIXEIRA LEITE",2008,7,1],["YURI MOYSES DA SILVA",1999,9,9],["ZELMINDIA COSTA DE SOUZA COELHO",1942,1,15],["ZENAIDE DE ALMEIDA CRUZ",1971,12,28],["ZILDO MOREIRA DA SILVA",1981,9,15],["ZITA ALVES DA SILVA",1945,4,19]];
export let IMPORT_PRUD = [["EDINELIA RIBEIRO PRATES", 0, 1, 12], ["NEUZA MARIA ALVES BIONDO", 0, 1, 17], ["JULIA DOS REIS GOMES DA SILVA", 0, 1, 19], ["NEUZA MARIA DUARTE E REIS", 0, 1, 20], ["GENILDA JUSTINIANA DOS ANJOS BORBA", 0, 1, 23], ["KAUÃ OLYMPIO DA SILVA", 0, 1, 23], ["SÉRGIO SANTOS DA SILVA", 0, 1, 28], ["ALEX SANDRA MARIA DE LIMA", 0, 1, 29], ["TALITA RAMALHO DE LIMA", 0, 2, 8], ["GEOVANNA DA SILVA BELMIRO", 0, 2, 12], ["GABRIEL PEREIRA FONSECA", 0, 2, 13], ["OTAVIO PRESENTINO DE SENA FILHO", 0, 2, 19], ["WAGNER BOVO", 0, 2, 24], ["ISADORA DE ARAUJO BOVO", 0, 2, 28], ["LEVI HENRIQUE MIRANDA DOS SANTOS", 0, 2, 28], ["TOBIAS BARG DA SILVA", 0, 2, 28], ["ALCINDA NERY FERRAZZO", 0, 3, 2], ["GISZANDRA SILVIA MIRANDA", 0, 3, 2], ["JAILMA DA SILVA", 0, 3, 2], ["KAIO OLYMPIO DA SILVA", 0, 3, 3], ["JOSÉ CARLOS DA SILVA", 0, 3, 4], ["LUCAS DA SILVA", 0, 3, 9], ["MARCIA REGINA VERONEZE MENDES", 0, 3, 9], ["DANIEL MIGUEL DE SOUZA", 0, 3, 10], ["MANOEL RODRIGUES DE ANDRADE", 0, 3, 17], ["JÚLIA REBOUÇAS DA LUZ", 0, 3, 19], ["MARIA CECILIA PEREIRA ALMEIDA", 0, 3, 20], ["CLAILDES LINDOSO PEREIRA ALMEIDA", 0, 3, 23], ["KEILA ROSA MATOS DA SILVA", 0, 3, 29], ["GENIVAL SANTOS DE LIMA", 0, 3, 30], ["ELIAS OLIVEIRA GARCIA", 0, 4, 2], ["SUELY MARIA ALVES", 0, 4, 3], ["THAIS OLIVEIRA DE AZEVEDO", 0, 4, 17], ["ANSELMO RODRIGUES DOS ANJOS BORBA", 0, 4, 18], ["JOSINETE AMORIM PEREIRA", 0, 4, 20], ["LUIZ ALVES DA SILVA", 0, 4, 20], ["PRISCILA CERQUEIRA CAMPOS FERRAZZO", 0, 4, 28], ["ARNALDO GONÇALVES DO NASCIMENTO", 0, 4, 30], ["ANDERSON KASPERAVICIUS", 0, 5, 1], ["DAVI NOVAES DE OLIVEIRA", 0, 5, 1], ["MARIA DO SOCORRO DA SILVA", 0, 5, 2], ["OLINDO CARDOSO DE SÁ", 0, 5, 3], ["RAQUEL TEREZA FERRAZZO", 0, 5, 5], ["LUZANIRA ALVES DA SILVA", 0, 5, 13], ["MARIA ISAURA RODRIGUES GARCIA", 0, 5, 15], ["VICTORYA RIBEIRO", 0, 5, 21], ["LILIAN CRISTIANE DA SILVA KASPERAVICIUS", 0, 5, 23], ["EDSON DOS ANJOS", 0, 5, 24], ["WILLIAM FERNANDES TOLEDO", 0, 5, 24], ["PEDRO LUIZ FERREIRA BRAZ", 0, 5, 29], ["ÂNGELA FERREIRA DE SOUZA", 0, 5, 31], ["BRUNA SOARES DA SILVA", 0, 5, 31], ["FELIPE DA SILVA FRANÇA", 0, 6, 8], ["SABRINI MARIA DE ARAUJO BOVO", 0, 6, 11], ["ROSANGELA SANTANA MIRANDA", 0, 6, 16], ["MAURINA SILVA DOS ANJOS", 0, 6, 19], ["WAGNER MENDES", 0, 6, 21], ["ADILMA MARIA BEZERRA DE LIMA", 0, 6, 23], ["JOILDE MARIA DA SILVA GOMES", 0, 6, 23], ["EDERSON DE PADUA BATISTA JUSTINO", 0, 6, 26], ["HELVIO ROCHOLLI", 0, 6, 28], ["SAMUEL REFFAELI FERRAZO", 0, 6, 28], ["MARIA ZINGARI MOTA ROCHOLLI", 0, 7, 5], ["ANA HELENA DE JESUS MIRANDA", 0, 7, 7], ["FRANCIS NETTO DE SÁ", 0, 7, 7], ["NICOLAS MATOS ALVARENGA", 0, 7, 7], ["HUBERT BARG DA SILVA", 0, 7, 8], ["DEBORA CHAVES DE OLIVEIRA TAVARES", 0, 7, 12], ["FRANCISCO HUMBERTO BARG DA SILVA", 0, 7, 14], ["SILVIA DE MELO DIAS", 0, 7, 17], ["JOÃO SANTANA MIRANDA", 0, 7, 18], ["ANA PAULA OLIVEIRA AZEVEDO", 0, 7, 19], ["JOÃO VICTOR DIAS SOARES GASPAR", 0, 7, 21], ["SANDRA CRUZ CAVALCANTE", 0, 7, 28], ["MARLY JUSTINIANA DOS ANJOS", 0, 8, 4], ["ANA MARIA MIRANDA", 0, 8, 8], ["FATIMA RESENDE DO NASCIMENTO", 0, 8, 8], ["JOANA MARIA DOS SANTOS", 0, 8, 8], ["IRACI ALVES PONTES", 0, 8, 18], ["MATHEUS HENRIQUE DE ABREU MESSIAS", 0, 8, 22], ["NICOLAS DA SILVA BELMIRO", 0, 8, 27], ["ANA CARLA TRINDADE ALVES", 0, 8, 31], ["MARCOS ANTONIO G. ALMEIDA", 0, 9, 3], ["ALTEMIR REGO VIEIRA", 0, 9, 4], ["CELIA OLIVEIRA LIMA SOARES", 0, 9, 5], ["RAQUEL MESQUITA DA COSTA TOLEDO", 0, 9, 5], ["LUIZ CARLOS PEREIRA", 0, 9, 7], ["WAGNER AUGUSTO MIRANDA JUNIOR", 0, 9, 8], ["EMELLY THAINARA LINDOSO PEREIRA", 0, 9, 12], ["PRISCILA MARTINS DOS SANTOS", 0, 9, 13], ["PENELOPE CAITANO", 0, 9, 16], ["SÉRGIO SOARES DOS PASSOS", 0, 9, 17], ["SABRINA BEZERRA DE ARAUJO BOVO", 0, 9, 18], ["UILTON TAVARES DA SILVA", 0, 9, 28], ["ELIANA APARECIDA PONTES", 0, 9, 30], ["MARIA APARECIDA CAMPILONGO", 0, 10, 7], ["ILMA RODRIGUES DE ALMEIDA E SILVA", 0, 10, 15], ["MATHEUS OLYMPIO DA SILVA", 0, 10, 15], ["GABRIEL OLIVEIRA AZEVEDO SCURA", 0, 10, 24], ["ISABELLA MELO DIAS DA SILVA", 0, 10, 25], ["CRISTINA DE OLIVEIRA DA SILVA", 0, 10, 26], ["LARISSA CRISTINE MIRANDA DOS SANTOS", 0, 10, 26], ["NUZIENE DA SILVA REBOUÇAS", 0, 11, 1], ["GABRIELA COSTA DE AMORIM MESSIAS", 0, 11, 2], ["VERA LUCIA DE JESUS", 0, 11, 7], ["ERIC HENRIQUE DOS REIS BORBA", 0, 11, 12], ["ROBERTA DE NEGREIROS SILVA DANTAS", 0, 11, 13], ["GISELY MARTINS GOMES PADILHA", 0, 11, 19], ["ANA MARIA BARG DA SILVA", 0, 11, 21], ["WAGNER AUGUSTO MIRANDA", 0, 11, 23], ["NOELI TRINDADE", 0, 11, 28], ["EMILYN CÂNDIDO FAUSTINO", 0, 11, 30], ["MARISA BOVO", 0, 11, 30], ["FERNANDO DE SOUZA PINHEIRO DA SILVA", 0, 12, 1], ["ALEXANDRE A. DE SOUZA LEAO", 0, 12, 6], ["EVELYN ROCHA DE PADUA", 0, 12, 8], ["ZENAIDE GONÇALVES DE OLIVEIRA", 0, 12, 15], ["ROSANETE RODRIGUES DOS REIS", 0, 12, 16], ["ALINE WESLEY TEIXEIRA DE OLIVEIRA", 0, 12, 17], ["TANIA DOS SANTOS RAMALHO LIMA", 0, 12, 22], ["LUCAS HENRIQUE DOS SANTOS", 0, 12, 26]];
export let MEMBER_GROUPS = [
  { key: "agenda-import-iasd-santo-amaro-v1", label: "IASD SANTO AMARO", toastName: "IASD Santo Amaro", source: "Membros IASD Santo Amaro", list: () => IMPORT_MEMBERS },
  { key: "agenda-import-iasd-jd-prudencia-v1", label: "IASD JD PRUDÊNCIA", toastName: "IASD Jd Prudência", source: "Membros IASD Jd Prudência", list: () => IMPORT_PRUD }
];
export let ROT_FIELDS = [
  ["km", "KM do carro", "km", "Ex.: 85.430"],
  ["peso", "Peso", "kg", "Ex.: 82,5"]
];
export let ROT_DISMISS = "agenda-rotina-later";
export function isHolidayY(d) {
  for (const tr of S.travels.values()) if (tr.holiday && (tr.hday || tr.date) === d) return true;
  return false;
}
export function firstBizDay(ym) {
  let d = ym + "-01";
  for (let i = 0; i < 10; i++, d = addY(d, 1)) {
    const w = dow(d);
    if (w !== 0 && w !== 6 && !isHolidayY(d)) return d;
  }
  return ym + "-01";
}
export function prevYM(ym) {
  const [y, m] = ym.split("-").map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${pad(m - 1)}`;
}
export function numBR(v) {
  const x = parseFloat(String(v || "").replace(/\./g, "").replace(",", "."));
  return isFinite(x) ? x : null;
}
export function rotinaCheck() {
  if (S.readOnly) return;
  const t = todayY();
  const ym = t.slice(0, 7);
  const R = ST().rotina || {};
  if (R[ym]) return;
  if (t < firstBizDay(ym)) return;
  try {
    if (localStorage.getItem(ROT_DISMISS) === t) return;
  } catch {
  }
  if ($(".overlay")) {
    setTimeout(rotinaCheck, 4e3);
    return;
  }
  openRotina(ym, true);
}
export function rotinaHist() {
  const R = ST().rotina || {};
  const ms = Object.keys(R).filter((k) => !R[k].skip).sort().reverse().slice(0, 12);
  if (!ms.length) return '<p class="muted small">Ainda não há meses anotados.</p>';
  const cols = ROT_FIELDS.filter(([k]) => k !== "meta");
  return `<div class="rot-hist"><table><thead><tr><th>Mês</th>${cols.map(([, l, u]) => `<th>${esc(l.split(" (")[0].replace(" no mês passado", "").replace(" por semana", "/sem."))}${u ? ` <small>(${esc(u)})</small>` : ""}</th>`).join("")}</tr></thead><tbody>${ms.map((k) => `<tr><td class="num">${MONTHS[+k.slice(5) - 1].slice(0, 3)}/${k.slice(2, 4)}</td>${cols.map(([f]) => `<td class="num">${esc(R[k][f] || "—")}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
}
export function openRotina(ym, auto, occKey) {
  ym = ym || todayY().slice(0, 7);
  const R = ST().rotina || {};
  const cur = R[ym] && !R[ym].skip ? R[ym] : {};
  const pv = R[prevYM(ym)] && !R[prevYM(ym)].skip ? R[prevYM(ym)] : null;
  const pym = prevYM(ym);
  const vis = expand(pym + "-01", addY(ym + "-01", -1)).filter((o) => !o.isSub && isVisit(o.item) && effStatus(o) === "concluida").length;
  const mName = MONTHS[+ym.slice(5) - 1];
  const fld = ([k, l, u, ph]) => {
    const prev = pv && pv[k];
    let diff = "";
    if (prev && k !== "meta" && k !== "pressao") {
      const a = numBR(cur[k]), b = numBR(prev);
      if (a != null && b != null) {
        const dlt = Math.round((a - b) * 10) / 10;
        diff = k === "km" ? ` · rodados: ${dlt.toLocaleString("pt-BR")} km` : dlt ? ` · ${dlt > 0 ? "+" : ""}${dlt.toLocaleString("pt-BR")}` : " · igual";
      }
    }
    return `<label class="field rot-f${k === "meta" ? " rot-wide" : ""}" for="rot-${k}"><span>${esc(l)}${u ? ` (${esc(u)})` : ""}</span><input class="inp" id="rot-${k}" data-rot="${k}" value="${esc(cur[k] || "")}" placeholder="${esc(ph)}" ${k === "meta" ? 'maxlength="200"' : 'maxlength="20" inputmode="decimal"'}><small class="muted rot-prev">${prev ? `mês passado: ${esc(prev)}${diff}` : "&nbsp;"}</small></label>`;
  };
  showModal(
    `<div class="m-h"><span class="dot" style="--c:#1E3A8A;width:14px;height:14px"></span><h2>DADOS DA ROTINA · ${esc(mName.toLocaleUpperCase("pt-BR"))} ${ym.slice(0, 4)}</h2></div>
    <div class="m-b"><div class="rot-grid">${ROT_FIELDS.map(fld).join("")}</div>
    <details class="rot-h"><summary>Histórico dos últimos meses</summary>${rotinaHist()}</details></div>
    <div class="m-f">${auto ? '<button class="btn btn-sm" data-rot-skip>Pular este mês</button><button class="btn btn-sm" data-rot-later>Lembrar amanhã</button>' : ""}${occKey && !S.readOnly ? '<button class="btn btn-sm" data-rot-edit>Editar compromisso</button>' : ""}<span class="sp"></span><button class="btn" data-close>Fechar</button><button class="btn btn-primary" data-rot-save>Salvar</button></div>`,
    (w) => {
      w.addEventListener("click", (e) => {
        if (e.target.closest("[data-rot-save]")) {
          const data = { at: Date.now(), visitas: vis };
          w.querySelectorAll("[data-rot]").forEach((i) => {
            if (i.value.trim()) data[i.dataset.rot] = i.value.trim();
          });
          const st = ensureSettings();
          st.rotina = { ...st.rotina || {}, [ym]: data };
          saveSettings();
          closeModal(w);
          toast(`Dados da rotina de ${mName.toLowerCase()} salvos.`);
          return;
        }
        if (e.target.closest("[data-rot-edit]")) {
          closeModal(w);
          setTimeout(() => {
            S.edForce = true;
            openEditor(occKey);
            S.edForce = false;
          }, 30);
          return;
        }
        if (e.target.closest("[data-rot-skip]")) {
          const st = ensureSettings();
          st.rotina = { ...st.rotina || {}, [ym]: { skip: true, at: Date.now() } };
          saveSettings();
          closeModal(w);
          return;
        }
        if (e.target.closest("[data-rot-later]")) {
          try {
            localStorage.setItem(ROT_DISMISS, todayY());
          } catch {
          }
          closeModal(w);
        }
      });
      w.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && e.target.matches("[data-rot]")) {
          e.preventDefault();
          const all = [...w.querySelectorAll("[data-rot]")];
          const nx = all[all.indexOf(e.target) + 1];
          if (nx) nx.focus();
          else w.querySelector("[data-rot-save]").click();
        }
      });
    },
    { cls: "md" }
  );
}
export let ROT_ITEM_KEY = "agenda-rotina-item-v2";
export function ensureRotinaItem() {
  if (S.readOnly) return;
  for (const it of S.items.values()) if (it.rotina) {
    if (it.recur && it.recur.freq === "monthly" && it.date.slice(8) === "01") {
      if (S.hidden && S.hidden.has(it.category)) S.hidden.delete(it.category);
      return;
    }
    const fx = clone(it);
    fx.date = fx.date.slice(0, 8) + "01";
    fx.recur = { freq: "monthly", days: [], until: "" };
    putItem(fx);
    return;
  }
  const cats = ST().categories || [];
  let pr = null;
  for (const it of S.items.values()) if (it.prayer) pr = it;
  const c = pr && cats.find((x) => x.id === pr.category) || cats.find((x) => x.id === "espiritual") || cats[0] || {};
  const it = blankItem({ date: "2026-12-01" < todayY().slice(0, 7) + "-01" ? todayY().slice(0, 7) + "-01" : "2026-12-01", start: "05:30", end: "05:45", title: "DADOS DA ROTINA", recur: { freq: "monthly", days: [], until: "" } });
  Object.assign(it, { rotina: true, category: c.id || "", reminder: 0, autoResched: false });
  it.history = [{ at: Date.now(), text: "Dados da rotina criado (todo dia 1º)" }];
  putItem(it);
  try {
    localStorage.setItem(ROT_ITEM_KEY, "1");
  } catch {
  }
}
export let APP_VERSION = "07/12/2026 · 18h40";
export function navMonthJump(act, base) {
  const k = act === "prev" ? -1 : 1;
  clearTimeout(S.navT);
  S.navT = null;
  S.navLast = null;
  S.navMonthAt = Date.now();
  const c = parse(base);
  S.weekNavTo = null;
  const day1 = ymd(new Date(c.getFullYear(), c.getMonth() + k, 1));
  S.cursor = day1;
  if (S.view === "list") S.listRange = "cursor";
  S.weekSyncedCursor = null;
  render();
  if (S.view === "week") {
    const fix = () => {
      const sc = $(".g-scroll.cont-x");
      const days = S._gridDays || [];
      const colw = S.weekColW || 160;
      const i = days.indexOf(day1);
      if (!sc || i < 0) return;
      const start = i;
      sc.scrollLeft = start * colw;
      syncWeekLabel(days[start]);
    };
    fix();
    requestAnimationFrame(fix);
  }
  toast(`${fmtDW(day1)} · início de ${MONTHS[parse(day1).getMonth()].toLowerCase()}`);
}
document.addEventListener("dblclick", (e) => {
  const b = e.target.closest && e.target.closest('[data-act="prev"], [data-act="next"]');
  if (!b || S.view === "month" || S.view === "year") return;
  e.preventDefault();
  if (S.navMonthAt && Date.now() - S.navMonthAt < 900) return;
  navMonthJump(b.dataset.act, S.navLast && S.navLast.base || (S.view === "week" && S.visStart ? addY(S.visStart, 3) : S.cursor));
});
export let FD_COLORS = ["#1E3A8A", "#2563EB", "#0EA5E9", "#14B8A6", "#16A34A", "#84CC16", "#FACC15", "#F59E0B", "#EA580C", "#DC2626", "#DB2777", "#8B5CF6", "#6B7280", "#111827"];
export function fdIcon(c, sz = 18) {
  return `<svg viewBox="0 0 24 24" width="${sz}" height="${sz}" aria-hidden="true" style="flex:none"><path d="M3 6.5A1.5 1.5 0 0 1 4.5 5h4.2l2 2h8.8A1.5 1.5 0 0 1 21 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z" fill="${c}" stroke="rgba(0,0,0,.25)" stroke-width="1"/></svg>`;
}
export function fdList() {
  const f = ST().folders;
  if (Array.isArray(f)) return f;
  return [{ id: "fd_docs", name: "DOCUMENTOS", color: "#2563EB", parent: null, files: [], at: Date.now() }];
}
export function fdSave(arr) {
  ensureSettings().folders = arr;
  saveSettings();
}
export function fdMut(fn) {
  const arr = fdList().map((x) => ({ ...x, files: [...x.files || []] }));
  fn(arr);
  fdSave(arr);
}
export function fdDesc(arr, id) {
  const out = [id];
  for (let i = 0; i < out.length; i++) arr.forEach((x) => x.parent === out[i] && out.push(x.id));
  return out;
}
export function fdTreeHTML() {
  const arr = fdList();
  S.fdOpen = S.fdOpen || /* @__PURE__ */ new Set(["fd_docs"]);
  const ro = S.readOnly;
  const grid = ST().fdView === "grade";
  const row = (fd, depth) => {
    const kids = arr.filter((x) => x.parent === fd.id).sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
    const files = (fd.files || []).slice().sort((a, b) => (b.at || 0) - (a.at || 0));
    const open = S.fdOpen.has(fd.id);
    const nAll = fdDesc(arr, fd.id).reduce((n, id) => n + ((arr.find((x) => x.id === id) || {}).files || []).length, 0);
    return `<div class="fd" data-fd="${esc(fd.id)}" style="--fc:${safeColor(fd.color || "#2563EB")};--dp:${depth}">
      <div class="fd-row" data-fd-drop="${esc(fd.id)}">
        <button type="button" class="fd-tg" data-fd-tg="${esc(fd.id)}" aria-expanded="${open}" title="${open ? "Fechar" : "Abrir"} pasta">${open ? "▾" : "▸"}</button>
        <span class="fd-ic" data-fd-tg="${esc(fd.id)}">${fdIcon(safeColor(fd.color || "#2563EB"))}</span>
        <b class="fd-name" data-fd-tg="${esc(fd.id)}">${esc(fd.name)}</b>
        <span class="muted small num">${nAll} ${plural(nAll, "arquivo", "arquivos")}${kids.length ? ` · ${kids.length} ${plural(kids.length, "subpasta", "subpastas")}` : ""}</span>
        <span class="sp"></span>
        ${ro ? "" : `<label class="btn btn-sm fd-up" title="Anexar um ou vários arquivos nesta pasta">${ic("clip", 14)} Anexar<input type="file" multiple hidden data-fd-up="${esc(fd.id)}"></label>
        <button type="button" class="btn btn-sm" data-fd-sub="${esc(fd.id)}" title="Criar uma subpasta dentro desta">+ Subpasta</button>
        <button type="button" class="btn btn-sm fd-cbtn" data-fd-cor="${esc(fd.id)}" title="Mudar a cor"><i style="background:var(--fc)"></i> Cor</button>
        <button type="button" class="sh" data-fd-ren="${esc(fd.id)}" title="Renomear">${ic("edit", 14)}</button>
        <button type="button" class="sh" data-fd-del="${esc(fd.id)}" title="Apagar pasta">${ic("trash", 14)}</button>`}
      </div>
      ${S.fdColorFor === fd.id ? `<div class="fd-pal">${FD_COLORS.map((c) => `<button type="button" class="fd-sw${c === fd.color ? " on" : ""}" data-fd-setc="${esc(fd.id)}|${c}" style="background:${c}" aria-label="Cor ${c}"></button>`).join("")}<label class="fd-sw fd-sw-c" title="Outra cor"><input type="color" value="${safeColor(fd.color || "#2563EB")}" data-fd-color="${esc(fd.id)}">+</label></div>` : ""}
      ${open ? `<div class="fd-body">${files.length && grid ? `<div class="fd-grid">${files.map((f) => {
      const cls = classifyFile(f);
      const isImg = /^image\//.test(f.type || "") || /\.(png|jpe?g|gif|webp|heic)$/i.test(f.name || "");
      return `<div class="fd-tile"><button type="button" class="fd-tile-b" data-fd-view="${esc(fd.id)}|${esc(f.id)}" title="${esc(f.name)}"><span class="fd-thumb" style="--kc:${cls.color}"${isImg ? ` data-fd-thumb="${esc(fd.id)}|${esc(f.id)}"` : ""}>${ic(cls.icon, 34)}<em>${esc(cls.badge)}</em></span><span class="fd-tn">${esc(f.name)}</span><span class="muted small num">${formatFileSize(f.size || 0)}${f.at ? " · " + fmtD(new Date(f.at).toISOString().slice(0, 10)) : ""}</span></button><div class="fd-tact"><button type="button" class="sh" data-fd-dl="${esc(fd.id)}|${esc(f.id)}" title="Baixar">${ic("dl", 13)}</button>${ro ? "" : `<button type="button" class="sh" data-fd-fdel="${esc(fd.id)}|${esc(f.id)}" title="Apagar arquivo">✕</button>`}</div></div>`;
    }).join("")}</div>` : files.length ? `<div class="fd-files">${files.map((f) => {
      const cls = classifyFile(f);
      return `<div class="fd-file"><button type="button" class="fd-fopen" data-fd-view="${esc(fd.id)}|${esc(f.id)}" title="Abrir"><span class="fd-fk" style="color:${cls.color}">${ic(cls.icon, 15)}</span><span class="fd-fn">${esc(f.name)}</span></button><span class="muted small num">${formatFileSize(f.size || 0)}${f.at ? " · " + fmtD(new Date(f.at).toISOString().slice(0, 10)) : ""}</span><button type="button" class="sh" data-fd-dl="${esc(fd.id)}|${esc(f.id)}" title="Baixar">${ic("dl", 14)}</button>${ro ? "" : `<button type="button" class="sh" data-fd-fdel="${esc(fd.id)}|${esc(f.id)}" title="Apagar arquivo">✕</button>`}</div>`;
    }).join("")}</div>` : kids.length ? "" : `<div class="fd-empty muted small">Pasta vazia. Clique em “Anexar” ou arraste arquivos para cá.</div>`}${kids.map((k) => row(k, depth + 1)).join("")}</div>` : ""}
    </div>`;
  };
  const roots = arr.filter((x) => !x.parent || !arr.some((y) => y.id === x.parent)).sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  setTimeout(fdThumbs, 0);
  return `<div class="fd-top">${ro ? "" : `<button type="button" class="btn btn-sm btn-primary" data-fd-new>+ Nova pasta</button><span class="muted small">Arraste arquivos para cima de uma pasta para anexar.</span>`}<span class="sp"></span><div class="seg" role="group" aria-label="Visualização"><button type="button" data-fd-view-mode="lista" aria-pressed="${!grid}">Lista</button><button type="button" data-fd-view-mode="grade" aria-pressed="${grid}">Grade</button></div></div><div class="fd-tree">${roots.map((r) => row(r, 0)).join("") || '<p class="muted small">Nenhuma pasta.</p>'}</div>`;
}
export function askDate(title, label, val, okLabel) {
  return new Promise((res) => {
    let done = false;
    showModal(
      `<div class="m-h"><h2>${esc(title)}</h2></div><div class="m-b"><label class="field" for="ask-d">${esc(label)}<input type="date" class="inp" id="ask-d" value="${esc(val || "")}"></label><p class="note" id="ask-dw" style="margin:6px 0 0">${val ? fmtDL(val) : ""}</p></div><div class="m-f"><span class="sp"></span><button class="btn" data-close>Cancelar</button><button class="btn btn-primary" data-ok>${esc(okLabel || "Inserir")}</button></div>`,
      (w) => {
        const inp = $("#ask-d", w);
        const ok = () => {
          const v = validY(inp.value);
          if (!v) return inp.focus();
          done = true;
          closeModal(w);
          res(v);
        };
        w.addEventListener("click", (e) => e.target.closest("[data-ok]") && ok());
        inp.addEventListener("input", () => $("#ask-dw", w).textContent = validY(inp.value) ? fmtDL(inp.value) : "");
        inp.addEventListener("keydown", (e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            ok();
          }
        });
        setTimeout(() => inp.focus(), 50);
      },
      { cls: "sm", onClose: () => {
        if (!done) res(null);
      } }
    );
  });
}
export function askText(title, label, val) {
  return new Promise((res) => {
    let done = false;
    showModal(
      `<div class="m-h"><h2>${esc(title)}</h2></div><div class="m-b"><label class="field" for="ask-t">${esc(label)}<input class="inp" id="ask-t" value="${esc(val || "")}" maxlength="60"></label></div><div class="m-f"><span class="sp"></span><button class="btn" data-close>Cancelar</button><button class="btn btn-primary" data-ok>OK</button></div>`,
      (w) => {
        const inp = $("#ask-t", w);
        const ok = () => {
          done = true;
          const v = inp.value;
          closeModal(w);
          res(v);
        };
        w.addEventListener("click", (e) => e.target.closest("[data-ok]") && ok());
        inp.addEventListener("keydown", (e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            ok();
          }
        });
        setTimeout(() => {
          inp.focus();
          inp.select();
        }, 50);
      },
      { cls: "sm", onClose: () => {
        if (!done) res(null);
      } }
    );
  });
}
export let FD_THUMBS = /* @__PURE__ */ new Map();
export async function fdThumbs() {
  for (const el of document.querySelectorAll("[data-fd-thumb]")) {
    const [fid, fileId] = el.dataset.fdThumb.split("|");
    let url = FD_THUMBS.get(fileId);
    if (!url) {
      const fd = fdList().find((x) => x.id === fid);
      const f = fd && (fd.files || []).find((x) => x.id === fileId);
      if (!f) continue;
      try {
        const b = await FileStore.blob(f);
        url = URL.createObjectURL(b);
        FD_THUMBS.set(fileId, url);
      } catch {
        continue;
      }
    }
    if (!el.isConnected) continue;
    el.classList.add("has-img");
    el.style.backgroundImage = `url("${url}")`;
  }
}
export async function fdUpload(fid, fileList) {
  const files = [...fileList || []];
  if (!files.length || S.readOnly) return;
  const metas = [];
  for (const file of files) {
    if (file.size > FileStore.limit()) {
      toast(`“${file.name}” passa de 50 MB e não foi anexado.`, "warn");
      continue;
    }
    try {
      const r = await FileStore.put(file, file.name);
      metas.push({ ...r, name: file.name, type: inferMimeType(file.name, file.type), size: file.size, at: Date.now() });
    } catch {
      toast(`Não foi possível guardar “${file.name}”.`, "warn");
    }
  }
  if (!metas.length) return;
  fdMut((arr) => {
    const fd = arr.find((x) => x.id === fid);
    if (fd) fd.files = [...metas, ...fd.files];
  });
  S.fdOpen = S.fdOpen || /* @__PURE__ */ new Set();
  S.fdOpen.add(fid);
  render();
  toast(`${metas.length} ${plural(metas.length, "arquivo anexado", "arquivos anexados")}.`);
}
{
  const inFd = (e) => e.target.closest && e.target.closest(".fd-card");
  const findF = (v) => {
    const [fid, fileId] = v.split("|");
    const fd = fdList().find((x) => x.id === fid);
    return { fid, fileId, fd, f: fd && (fd.files || []).find((x) => x.id === fileId) };
  };
  document.addEventListener("click", async (e) => {
    if (!inFd(e)) return;
    const t = e.target;
    const vm = t.closest("[data-fd-view-mode]");
    if (vm) {
      ensureSettings().fdView = vm.dataset.fdViewMode;
      saveSettings();
      return;
    }
    const tg = t.closest("[data-fd-tg]");
    if (tg) {
      S.fdOpen = S.fdOpen || /* @__PURE__ */ new Set();
      const id = tg.dataset.fdTg;
      S.fdOpen.has(id) ? S.fdOpen.delete(id) : S.fdOpen.add(id);
      render();
      return;
    }
    if (t.closest("[data-fd-new]") || t.closest("[data-fd-sub]")) {
      const parent = t.closest("[data-fd-sub]")?.dataset.fdSub || null;
      const name = ((await askText(parent ? "Nova subpasta" : "Nova pasta", "Nome da pasta", "")) || "").trim();
      if (!name) return;
      const pc = parent && (fdList().find((x) => x.id === parent) || {}).color;
      const id = "fd_" + uid();
      fdMut((arr) => arr.push({ id, name: name.toLocaleUpperCase("pt-BR"), color: pc || FD_COLORS[(arr.length * 3) % FD_COLORS.length], parent, files: [], at: Date.now() }));
      S.fdOpen = S.fdOpen || /* @__PURE__ */ new Set();
      if (parent) S.fdOpen.add(parent);
      S.fdOpen.add(id);
      render();
      return;
    }
    const cor = t.closest("[data-fd-cor]");
    if (cor) {
      S.fdColorFor = S.fdColorFor === cor.dataset.fdCor ? null : cor.dataset.fdCor;
      render();
      return;
    }
    const sc = t.closest("[data-fd-setc]");
    if (sc) {
      const [id, c] = sc.dataset.fdSetc.split("|");
      S.fdColorFor = null;
      fdMut((arr) => {
        const fd = arr.find((x) => x.id === id);
        if (fd) fd.color = c;
      });
      return;
    }
    const ren = t.closest("[data-fd-ren]");
    if (ren) {
      const fd = fdList().find((x) => x.id === ren.dataset.fdRen);
      if (!fd) return;
      const name = ((await askText("Renomear pasta", "Nome da pasta", fd.name)) || "").trim();
      if (!name || name === fd.name) return;
      fdMut((arr) => {
        arr.find((x) => x.id === fd.id).name = name.toLocaleUpperCase("pt-BR");
      });
      return;
    }
    const del = t.closest("[data-fd-del]");
    if (del) {
      const arr0 = fdList();
      const ids = fdDesc(arr0, del.dataset.fdDel);
      const fd = arr0.find((x) => x.id === del.dataset.fdDel);
      const nf = ids.reduce((n, id) => n + ((arr0.find((x) => x.id === id) || {}).files || []).length, 0);
      const ok = await ask("Apagar pasta", `Apagar a pasta “${fd ? fd.name : ""}”${ids.length > 1 ? `, as ${ids.length - 1} ${plural(ids.length - 1, "subpasta", "subpastas")}` : ""}${nf ? ` e ${nf} ${plural(nf, "arquivo", "arquivos")}` : ""}?`, [{ label: "Cancelar", value: false }, { label: "Apagar", value: true, kind: "btn-danger" }]);
      if (!ok) return;
      ids.forEach((id) => ((arr0.find((x) => x.id === id) || {}).files || []).forEach((f) => FileStore.del(f.id)));
      fdMut((arr) => {
        for (let i = arr.length - 1; i >= 0; i--) if (ids.includes(arr[i].id)) arr.splice(i, 1);
      });
      return;
    }
    const vw = t.closest("[data-fd-view]");
    if (vw) {
      const { f } = findF(vw.dataset.fdView);
      if (f) openViewer(f);
      return;
    }
    const dl = t.closest("[data-fd-dl]");
    if (dl) {
      const { f } = findF(dl.dataset.fdDl);
      if (!f) return;
      try {
        triggerBrowserDownload(f.name, await FileStore.blob(f));
      } catch {
        toast("Não foi possível baixar o arquivo.", "warn");
      }
      return;
    }
    const fdel = t.closest("[data-fd-fdel]");
    if (fdel) {
      const { fid, fileId, f } = findF(fdel.dataset.fdFdel);
      if (!f) return;
      const ok = await ask("Apagar arquivo", `Apagar “${f.name}”?`, [{ label: "Cancelar", value: false }, { label: "Apagar", value: true, kind: "btn-danger" }]);
      if (!ok) return;
      FileStore.del(fileId);
      fdMut((arr) => {
        const fd = arr.find((x) => x.id === fid);
        if (fd) fd.files = fd.files.filter((x) => x.id !== fileId);
      });
    }
  });
  document.addEventListener("change", (e) => {
    if (!inFd(e)) return;
    const up = e.target.closest("[data-fd-up]");
    if (up) {
      e.stopPropagation();
      fdUpload(up.dataset.fdUp, up.files);
      return;
    }
    const ci = e.target.closest("[data-fd-color]");
    if (ci) {
      e.stopPropagation();
      S.fdColorFor = null;
      const id = ci.dataset.fdColor, c = ci.value;
      fdMut((arr) => {
        const fd = arr.find((x) => x.id === id);
        if (fd) fd.color = c;
      });
    }
  }, true);
  document.addEventListener("dragover", (e) => {
    const r = e.target.closest && e.target.closest("[data-fd-drop]");
    if (!r || !e.dataTransfer || ![...e.dataTransfer.types].includes("Files")) return;
    e.preventDefault();
    document.querySelectorAll(".fd-row.is-over").forEach((x) => x !== r && x.classList.remove("is-over"));
    r.classList.add("is-over");
  });
  document.addEventListener("dragleave", (e) => {
    const r = e.target.closest && e.target.closest("[data-fd-drop]");
    if (r && !r.contains(e.relatedTarget)) r.classList.remove("is-over");
  });
  document.addEventListener("drop", (e) => {
    const r = e.target.closest && e.target.closest("[data-fd-drop]");
    if (!r || !e.dataTransfer || !e.dataTransfer.files.length) return;
    e.preventDefault();
    r.classList.remove("is-over");
    fdUpload(r.dataset.fdDrop, e.dataTransfer.files);
  });
}

export let ESC_CH = { SA: { n: "Santo Amaro", full: "IASD Santo Amaro", c: "#1E3A8A" }, JP: { n: "Jd. Prudência", full: "IASD Jd. Prudência", c: "#0F8C8C" }, AMB: { n: "Ambas", full: "Distrito (as duas igrejas)", c: "#6B7280" } };
export let ESC_EVT = ["Semana de Oração", "Santa Ceia", "Batismo", "Comissão da Igreja", "Reunião do Ancionato", "Programa Especial", "Celebra Salvação", "Evangelismo", "Semana de Colheita", "Comissão de Nomeações", "Encontro de Casais", "Programa Jovem", "Treinamento", "Retiro Espiritual", "Dia das Crianças", "Dia dos Namorados", "Dia do Pastor", "Dia do Ancião", "Compromisso da Associação", "Outra data especial"];
export let ESC_DIA = ["DOMINGO", "SEGUNDA-FEIRA", "TERÇA-FEIRA", "QUARTA-FEIRA", "QUINTA-FEIRA", "SEXTA-FEIRA", "SÁBADO"];
export function escChUp(c) {
  if (!c) return "";
  return c === "AMB" ? "DISTRITAL" : (ESC_CH[c] ? ESC_CH[c].n : c).toLocaleUpperCase("pt-BR");
}
export function escLine(r) {
  if (r.tData !== void 0) {
    const parts = [r.tData, r.tHora, r.tDia, r.tIgreja].map((x) => String(x || "").trim()).filter(Boolean);
    const ac = String(r.tAcao || "").trim();
    return parts.join(" – ") + (ac ? ` (${ac})` : "");
  }
  const dm = (x) => x.slice(8) + "/" + x.slice(5, 7);
  const note = r.note ? ` – ${r.note}` : "";
  if (r.type !== "evt") {
    if (r.fn === "assoc") return `${dm(r.date)} – ${ESC_DIA[dow(r.date)]} – COMPROMISSO DA ASSOCIAÇÃO${note}`;
    const fx = r.fn && !(r.fn in ESC_FN) ? r.fn : { pregar: "pregar", ceia: "pregar e Santa Ceia", presenca: "presença" }[r.fn || ""];
    return `${dm(r.date)} – ${ESC_DIA[dow(r.date)]}${r.tm === "all" ? " – DIA INTEIRO" : ""}${r.church ? ` – ${escChUp(r.church)}` : ""}${fx ? ` (${fx})` : ""}${note}`;
  }
  const multi = r.end && r.end > r.date;
  const dpart = multi ? r.date.slice(5, 7) === r.end.slice(5, 7) ? `${r.date.slice(8)}–${dm(r.end)}` : `${dm(r.date)}–${dm(r.end)}` : dm(r.date);
  const tpart = r.tm === "all" ? " – DIA INTEIRO" : r.tm === "none" ? "" : !multi && r.start ? ` – ${r.start}` : "";
  const dia = multi ? "" : ` – ${ESC_DIA[dow(r.date)]}`;
  const ch = !r.church ? "" : r.church === "AMB" ? " – DISTRITAL" : ESC_CH[r.church] ? ` – NA IGREJA DO ${escChUp(r.church)}` : ` – ${escChUp(r.church)}`;
  const efn = r.fn ? ` (${r.fn in ESC_FN ? ESC_FN[r.fn].toLowerCase() : r.fn})` : "";
  return `${dpart}${tpart}${dia} – ${(r.kind || "EVENTO").toLocaleUpperCase("pt-BR")}${ch}${efn}${note}`;
}
export function escRange(a, b) {
  if (!a || !b || a === b) return "";
  return a.slice(0, 7) === b.slice(0, 7) ? `${+a.slice(8)}-${+b.slice(8)}` : `${a.slice(8)}/${a.slice(5, 7)}-${b.slice(8)}/${b.slice(5, 7)}`;
}
export function escAgendaOn(d) {
  const out = [];
  const wd = dow(d);
  const keyDay = wd === 0 || wd === 3 || wd === 6;
  for (const tr of S.travels.values()) {
    if (tr.holiday) {
      if ((tr.hday || tr.date) === d) out.push({ t: "", txt: `FERIADO: ${tr.title || "Feriado"}`, c: "#1E3A8A" });
      continue;
    }
    if (d < tr.date || d > tr.endDate) continue;
    if (Array.isArray(tr.slots) && tr.slots.length && !tr.slots.some((x) => x.date === d)) continue;
    const R = rtOf(tr);
    const rg = Array.isArray(tr.slots) && tr.slots.length ? escRange(tr.slots[0].date, tr.slots[tr.slots.length - 1].date) : escRange(tr.date, tr.endDate);
    out.push({ t: "", txt: `${rg ? rg + " " : ""}${R.label.toLocaleUpperCase("pt-BR")}${tr.title ? ": " + tr.title : ""}`, c: R.l });
  }
  if (keyDay) try {
    expand(d, d).filter((o) => {
      return !o.isSub && o.date === d && o.status !== "cancelada" && o.status !== "reagendada" && !o.item.virtual && !(o.item.recur && !o.item.span && !o.item.recur.until && (o.item.recur.freq === "daily" || o.item.recur.freq === "weekdays")) && !/^(agenda de ora|dados da rotina)/i.test(o.item.title || "") && !isStudyIt(o.item) && !/visita pastoral|estudo|treino/.test(normTxt(o.item.title || ""));
    }).sort((a, b) => (a.start || "").localeCompare(b.start || "")).forEach((o) => {
      const it = o.item;
      const rg = it.span && it.recur && it.recur.freq === "daily" && it.recur.until ? escRange(it.date, it.recur.until) : "";
      out.push(rg ? { t: "", txt: `${rg} ${it.title}`, c: safeColor(colorOf(it)) } : { t: o.start, txt: it.title + (o.status === "concluida" ? " ✓" : ""), c: safeColor(colorOf(it)) });
    });
  } catch {
  }
  return out.sort((a, b) => (a.t || "").localeCompare(b.t || ""));
}
export function escAgendaHTML(d) {
  const l = escAgendaOn(d);
  return l.length ? `<div class="esc-agw">${l.map((x) => `<span class="esc-ag-i" style="--ac:${x.c}">${x.t ? `<b class="num">${fmtH(x.t)}</b> ` : ""}${esc(x.txt)}</span>`).join("")}</div>` : '<span class="muted small">— livre —</span>';
}
export function escListHTML(d, rows) {
  const ro = S.readOnly;
  const dupIds = new Set(escDupGroups(d.rows).flat().map((r) => r.id));
  let last = "", h = "";
  rows.forEach((r) => {
    const m = r.date.slice(0, 7);
    if (m !== last) {
      if (last) h += "</div>";
      last = m;
      h += `<div class="escl-m"><h3>MÊS DE ${MONTHS[+m.slice(5) - 1].toLocaleUpperCase("pt-BR")} ${m.slice(0, 4)}</h3>`;
    }
    h += `<div class="escl-r st-${r.status || "pend"} ty-${r.type}${r.touched ? " is-touched" : ""}${dupIds.has(r.id) ? " is-dup" : ""}" data-esc-r="${esc(r.id)}">${ro ? "" : `<input type="checkbox" class="esc-sel" data-esc-sel ${S.escSel && S.escSel.has(r.id) ? "checked" : ""}><span class="esc-drag" data-esc-drag title="Arraste para cima ou para baixo">⋮⋮</span>`}<span class="escl-num">${(d.rows.findIndex((x) => x.id === r.id) + 1) || ""}</span>${dupIds.has(r.id) ? '<span class="esc-dupb">REPETIDA</span>' : ""}${ro ? "" : `<button type="button" class="esc-b ok${r.status === "ok" ? " on" : ""}" data-esc-st="ok" title="Concordo">✓</button><button type="button" class="esc-b no${r.status === "nao" ? " on" : ""}" data-esc-st="nao" title="Não concordo">✗</button>`}<span class="escl-t"><i style="background:${escCC(r.church)}"></i>${esc(escLine(r))}${(() => {
      const ag = escAgendaOn(r.date);
      return ag.length ? `<small class="escl-ag">📅 ${ag.map((x) => `${x.t ? fmtH(x.t) + " " : ""}${esc(x.txt)}`).join(" · ")}</small>` : "";
    })()}</span>${ro ? "" : `<button type="button" class="sh" data-esc-edit title="Editar esta linha na tabela">${ic("edit", 13)}</button><button type="button" class="sh" data-esc-del title="Eliminar esta linha">${ic("trash", 13)}</button>`}</div>`;
  });
  return h ? h + "</div>" : '<p class="muted">Nada neste filtro.</p>';
}
export let ESC_TL = { sab: "Sábado", dom: "Domingo", qua: "Quarta" };
export let ESC_FN = { "": "", pregar: "Pregar", ceia: "Pregar e Santa Ceia", presenca: "Só presença", assoc: "Compromisso da Associação" };
export function escFnL(r) {
  const f = r.fn || "";
  return f in ESC_FN ? ESC_FN[f] : f;
}
export function escCC(c) {
  return c ? ESC_CH[c] ? ESC_CH[c].c : "#7C3AED" : "#9CA3AF";
}
export function escOther(c) {
  return c === "SA" ? "JP" : "SA";
}
export function escData() {
  const e = ST().escala;
  const t = todayY();
  const nm = ymd(new Date(+t.slice(0, 4), +t.slice(5, 7), 1)).slice(0, 7);
  const d = e && typeof e === "object" ? JSON.parse(JSON.stringify(e)) : {};
  return {
    start: d.start || nm,
    months: d.months || 6,
    seq: d.seq || 6,
    domFirst: d.domFirst || "JP",
    times: { sab: ["09:00", "12:00"], dom: ["19:00", "20:30"], qua: ["19:30", "21:00"], evt: ["19:30", "21:00"], ...d.times || {} },
    cols: Array.isArray(d.cols) ? d.cols : [],
    rows: (Array.isArray(d.rows) ? d.rows : []).map((r) => r.tData === void 0 ? escTextFill(r) : r),
    kinds: Array.isArray(d.kinds) ? d.kinds : [],
    fns: Array.isArray(d.fns) ? d.fns : [],
    chs: Array.isArray(d.chs) ? d.chs : [],
    intro: d.intro || "",
    sign: d.sign || "",
    skip: Array.isArray(d.skip) ? d.skip : []
  };
}
export function escRemember(name) {
  const d = escData();
  if (ESC_EVT.includes(name) || d.kinds.includes(name)) return;
  d.kinds.push(name);
  escSave(d);
}
export function escSave(d) {
  ensureSettings().escala = d;
  saveSettings();
}
export function escEnd(d) {
  const [y, m] = d.start.split("-").map(Number);
  return ymd(new Date(y, m - 1 + d.months, 0));
}
export function escNewRow(type, date, d, extra) {
  const tt = d.times[type === "evt" ? "evt" : type] || ["19:30", "21:00"];
  return { id: "er_" + uid(), type, kind: "", date, end: "", church: "SA", fn: type === "evt" ? "" : "pregar", start: tt[0], endT: tt[1], note: "", status: "", extra: {}, ...extra || {} };
}
export function escGenerate(d) {
  const from = d.start + "-01", to = escEnd(d);
  const old = /* @__PURE__ */ new Map();
  d.rows.forEach((r) => r.type !== "evt" && old.set(r.date + "|" + r.type, r));
  const rows = d.rows.filter((r) => r.type === "evt" || r.touched);
  const P4 = [["SA", "pregar"], ["JP", "pregar"], ["SA", "pregar"], ["SA", "presenca"]];
  const P5 = [["SA", "pregar"], ["JP", "pregar"], ["SA", "pregar"], ["JP", "pregar"], ["SA", "presenca"]];
  const keepOld = (r) => {
    const o = old.get(r.date + "|" + r.type);
    if (!o) return escTextFill(r);
    if (o.touched) return o;
    const same = o.church === r.church && o.fn === r.fn;
    return escTextFill({ ...r, id: o.id, note: o.note, extra: o.extra || {}, itemId: o.itemId, start: o.start, endT: o.endT, status: same ? o.status : "", touched: false, tm: o.tm || "", trId: o.trId });
  };
  const occ = /* @__PURE__ */ new Set();
  d.rows.forEach((r) => r.touched && occ.add(r.date + "|" + r.type));
  rows.forEach((r) => occ.add(r.date + "|" + r.type));
  const push0 = rows.push.bind(rows);
  rows.push = (r) => {
    const k = r.date + "|" + r.type;
    const o = old.get(k);
    if (rows.some((x) => x.id === r.id)) return rows.length;
    if (occ.has(k) && !(o && o.id === r.id)) return rows.length;
    occ.add(k);
    return push0(r);
  };
  for (let m = 0; m < d.months; m++) {
    const [y, mo] = d.start.split("-").map(Number);
    const first = ymd(new Date(y, mo - 1 + m, 1));
    const last = ymd(new Date(y, mo + m, 0));
    const sats = [];
    for (let x = first; x <= last; x = addY(x, 1)) if (dow(x) === 6) sats.push(x);
    const pat = sats.length >= 5 ? P5 : P4;
    sats.forEach((x, i) => rows.push(keepOld(escNewRow("sab", x, d, { church: pat[i][0], fn: pat[i][1] }))));
  }
  let w0 = from;
  while (dow(w0) !== 0) w0 = addY(w0, 1);
  for (let x = from; x <= to; x = addY(x, 1)) {
    const w = dow(x);
    if (w !== 0 && w !== 3) continue;
    const blk = Math.floor(Math.max(0, Math.floor(diffDaysY(w0, x) / 7)) / Math.max(1, d.seq));
    const domCh = blk % 2 === 0 ? d.domFirst : escOther(d.domFirst);
    rows.push(keepOld(escNewRow(w === 0 ? "dom" : "qua", x, d, { church: w === 0 ? domCh : escOther(domCh), fn: "pregar" })));
  }
  d.rows = escSort([...rows]);
  return d;
}
export function escSort(rows) {
  if (rows.some((r) => typeof r.ord === "number")) {
    // ordem manual (linhas arrastadas): mantém a ordem; linhas novas entram na posição da data
    const fixed = rows.filter((r) => typeof r.ord === "number").sort((a, b) => a.ord - b.ord);
    rows.filter((r) => typeof r.ord !== "number").sort((a, b) => a.date.localeCompare(b.date)).forEach((r) => {
      let k = fixed.length;
      for (let i = 0; i < fixed.length; i++) if (fixed[i].date > r.date) {
        k = i;
        break;
      }
      const lo = k > 0 ? fixed[k - 1].ord : (fixed[0] ? fixed[0].ord : 0) - 1e3;
      const hi = k < fixed.length ? fixed[k].ord : lo + 2e3;
      r.ord = (lo + hi) / 2;
      fixed.splice(k, 0, r);
    });
    return fixed;
  }
  const idx = /* @__PURE__ */ new Map();
  rows.forEach((r, i) => idx.set(r.id, i));
  return rows.slice().sort((a, b) => a.date.localeCompare(b.date) || (a.after && a.after === b.id ? 1 : b.after && b.after === a.id ? -1 : 0) || idx.get(a.id) - idx.get(b.id));
}
export function escTypeLabel(r) {
  return r.type === "evt" ? r.kind || "Evento" : ESC_TL[r.type];
}
export function escTitle(r) {
  if (r.tData !== void 0) {
    const ac = String(r.tAcao || "").trim().toLocaleUpperCase("pt-BR");
    const ig = String(r.tIgreja || "").trim().toLocaleUpperCase("pt-BR");
    const dia = String(r.tDia || "").trim().toLocaleUpperCase("pt-BR");
    if (ig && ac) return `${ig} - ${ac}`;
    return ig || ac || dia || "ESCALA";
  }
  const ch = r.church ? " · " + escChUp(r.church) : "";
  if (r.type === "evt") return `${(r.kind || "EVENTO").toLocaleUpperCase("pt-BR")}${r.fn ? " – " + escFnL(r).toLocaleUpperCase("pt-BR") : ""}${ch}`;
  if (!r.fn) return `${r.type === "sab" ? "SÁBADO" : r.type === "dom" ? "DOMINGO" : "QUARTA"}${ch}`;
  if (!(r.fn in ESC_FN)) return `${r.type === "sab" ? "SÁBADO" : r.type === "dom" ? "DOMINGO" : "QUARTA"} – ${r.fn.toLocaleUpperCase("pt-BR")}${ch}`;
  if (r.type === "sab") return r.fn === "presenca" ? `SÁBADO (PRESENÇA)${ch}` : r.fn === "ceia" ? `PREGAÇÃO SÁBADO E SANTA CEIA${ch}` : `PREGAÇÃO SÁBADO${ch}`;
  return `PREGAÇÃO ${r.type === "dom" ? "DOMINGO" : "QUARTA"}${r.fn === "ceia" ? " E SANTA CEIA" : ""}${ch}`;
}
export function escSummary(rows) {
  const c = { sab: { SA: 0, JP: 0, AMB: 0, pres: 0 }, dom: { SA: 0, JP: 0, AMB: 0 }, qua: { SA: 0, JP: 0, AMB: 0 }, evt: 0, ok: 0, no: 0 };
  rows.forEach((r) => {
    if (r.type === "evt") c.evt++;
    else {
      c[r.type][r.church] = (c[r.type][r.church] || 0) + 1;
      if (r.type === "sab" && r.fn === "presenca") c.sab.pres++;
    }
    if (r.status === "ok") c.ok++;
    if (r.status === "nao") c.no++;
  });
  return c;
}
export let ESC_TF = [["tData", "Data", "Ex.: 02/01"], ["tHora", "Horário", "Ex.: 09:00"], ["tDia", "Dia da semana", "Ex.: SÁBADO"], ["tIgreja", "Igreja", "Ex.: SANTO AMARO"], ["tAcao", "Ação", "Ex.: PREGAR"]];
export function escTextFill(r) {
  const dm = (x) => x.slice(8) + "/" + x.slice(5, 7);
  r.tData = r.end && r.end > r.date ? `${dm(r.date)} a ${dm(r.end)}` : dm(r.date);
  r.tHora = r.tm === "all" ? "DIA INTEIRO" : r.tm === "none" ? "" : r.start ? r.start + (r.endT ? " às " + r.endT : "") : "";
  r.tDia = r.end && r.end > r.date ? "" : ESC_DIA[dow(r.date)];
  r.tIgreja = r.church ? escChUp(r.church) : "";
  const fx = r.fn ? (r.fn in ESC_FN ? ESC_FN[r.fn] : r.fn).toLocaleUpperCase("pt-BR") : "";
  r.tAcao = r.type === "evt" ? [String(r.kind || "").toLocaleUpperCase("pt-BR"), fx].filter(Boolean).join(" – ") : fx;
  return r;
}
export function escNorm(x) {
  return String(x || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().trim();
}
export function escWd(txt) {
  const t = escNorm(txt);
  if (!t) return -1;
  const k = ["DOM", "SEG", "TER", "QUA", "QUI", "SEX", "SAB"].findIndex((x) => t.startsWith(x));
  return k;
}
export function escSync(r) {
  const m = r.freeDate ? null : String(r.tData || "").match(/(\d{1,2})\s*[\/.\-]\s*(\d{1,2})(?:\s*[\/.\-]\s*(\d{2,4}))?/);
  if (m) {
    const dd = +m[1], mm = +m[2];
    let yy = m[3] ? +m[3] < 100 ? 2e3 + +m[3] : +m[3] : +r.date.slice(0, 4);
    if (!m[3]) {
      // ano não digitado: 1º o ano em que o dia da semana digitado confere; 2º o ano já guardado, se dia/mês não mudaram; 3º o mais próximo de hoje para frente
      const cands = [yy - 1, yy, yy + 1, yy + 2].filter((y) => {
        const x = new Date(y, mm - 1, dd);
        return x.getDate() === dd;
      });
      const wd = escWd(r.tDia);
      const okWd = wd >= 0 ? cands.filter((y) => new Date(y, mm - 1, dd).getDay() === wd) : [];
      const same = +r.date.slice(5, 7) === mm && +r.date.slice(8) === dd;
      const ref = addY(todayY(), -60);
      const pick = (list) => {
        const fut = list.filter((y) => ymd(new Date(y, mm - 1, dd)) >= ref);
        return (fut.length ? fut : list).sort((a, b) => a - b)[0];
      };
      if (okWd.length) yy = okWd.includes(+r.date.slice(0, 4)) ? +r.date.slice(0, 4) : pick(okWd);
      else if (same) yy = +r.date.slice(0, 4);
      else yy = pick(cands) ?? yy;
    }
    const nd = ymd(new Date(yy, mm - 1, dd));
    if (validY(nd) && +nd.slice(8) === dd) r.date = nd;
    const rest = String(r.tData).slice(m.index + m[0].length);
    const m2 = rest.match(/(?:a|até|–|-)\s*(\d{1,2})\s*[\/.\-]\s*(\d{1,2})/i);
    const m3 = String(r.tData).match(/^\s*(\d{1,2})\s*(?:a|–|-)\s*(\d{1,2})\s*[\/.\-]\s*(\d{1,2})/i);
    if (m3) {
      r.date = ymd(new Date(yy, +m3[3] - 1, +m3[1]));
      r.end = ymd(new Date(yy, +m3[3] - 1, +m3[2]));
    } else if (m2) {
      let e = ymd(new Date(yy, +m2[2] - 1, +m2[1]));
      if (e < r.date) e = ymd(new Date(yy + 1, +m2[2] - 1, +m2[1]));
      r.end = e;
    } else r.end = "";
  }
  const dia = escNorm(r.tDia);
  r.type = r.end && r.end > r.date || r.special ? "evt" : /^SAB/.test(dia) ? "sab" : /^DOM/.test(dia) ? "dom" : /^QUA[R ]|^QUARTA/.test(dia) ? "qua" : "evt";
  const ig = escNorm(r.tIgreja);
  r.church = !ig ? "" : ig.includes("SANTO AMARO") ? "SA" : ig.includes("PRUD") ? "JP" : ig.includes("DISTRIT") || ig.includes("AMBAS") ? "AMB" : r.tIgreja.trim();
  const ac = escNorm(r.tAcao);
  r.fn = ac.includes("PRESEN") ? "presenca" : ac.includes("ASSOCIA") ? "assoc" : ac ? "x" : "";
  const h = escNorm(r.tHora);
  if (!h) r.tm = "none";
  else if (h.includes("INTEIRO") || h.includes("TODO")) r.tm = "all";
  else {
    const tms = [...h.matchAll(/(\d{1,2})\s*(?:[:H]\s*(\d{2}))?/g)].map((x) => pad(Math.min(23, +x[1])) + ":" + (x[2] || "00"));
    if (tms.length) {
      r.tm = "";
      r.start = tms[0];
      r.endT = tms[1] || fromMin(Math.min(1439, toMin(tms[0]) + 90));
    } else r.tm = "none";
  }
  return r;
}
export function escSpecialForm(d) {
  return new Promise((res) => {
    let done = false;
    const sug = [...ESC_EVT.filter((x) => x !== "Outra data especial"), ...d.kinds || []];
    showModal(
      `<div class="m-h"><span class="dot" style="--c:#F59E0B;width:14px;height:14px"></span><h2>INCLUIR EVENTO ESPECIAL</h2></div>
      <div class="m-b">
        <label class="field" for="se-name">Evento<input class="inp" id="se-name" list="se-list" placeholder="Ex.: SEMANA DE ORAÇÃO" maxlength="80" autocomplete="off"><datalist id="se-list">${sug.map((x) => `<option value="${esc(x.toLocaleUpperCase("pt-BR"))}">`).join("")}</datalist></label>
        <div class="se-2"><label class="field" for="se-d1">Começa em<input type="date" class="inp" id="se-d1" value="${d.start}-01"></label><label class="field" for="se-d2">Termina em<input type="date" class="inp" id="se-d2"></label></div>
        <div class="se-hint muted small" id="se-hint"></div><div class="muted small" style="margin-top:-8px">Deixe “Termina em” vazio se o evento for de um dia só.</div>
        <div class="se-2"><label class="field" for="se-h">Horário<input class="inp" id="se-h" placeholder="Ex.: 19:30 ou DIA INTEIRO"></label><label class="field" for="se-ig">Igreja<input class="inp" id="se-ig" placeholder="Ex.: SANTO AMARO"></label></div>
        <label class="field" for="se-ac">Ação<input class="inp" id="se-ac" placeholder="Ex.: PREGAR TODAS AS NOITES"></label>
        <label class="se-each"><input type="checkbox" id="se-each"> Criar uma linha para cada dia do evento</label>
      </div>
      <div class="m-f"><span class="sp"></span><button class="btn" data-close>Cancelar</button><button class="btn btn-primary" data-se-ok>Incluir na escala</button></div>`,
      (w) => {
        const name = $("#se-name", w), d1 = $("#se-d1", w), d2 = $("#se-d2", w), hint = $("#se-hint", w);
        let autoD2 = true, adj = "";
        d2.addEventListener("input", () => autoD2 = false);
        const upd = () => {
          const n = escNorm(name.value);
          adj = "";
          if (n.includes("SEMANA DE ORA") && validY(d1.value) && (autoD2 || !d2.value || d2.value <= d1.value)) {
            let s0 = d1.value;
            if (dow(s0) !== 6) {
              s0 = addY(s0, (6 - dow(s0) + 7) % 7);
              adj = " (ajustado para começar no sábado)";
            }
            d1.value = s0;
            d2.value = addY(s0, 7);
            autoD2 = true;
          }
          if (validY(d1.value) && validY(d2.value) && d2.value > d1.value) {
            const nd = diffDaysY(d1.value, d2.value) + 1;
            hint.textContent = `${fmtDW(d1.value)} a ${fmtDW(d2.value)} · ${nd} dias${adj}`;
          } else hint.textContent = validY(d1.value) ? fmtDW(d1.value) : "";
        };
        name.addEventListener("change", upd);
        d1.addEventListener("change", upd);
        d2.addEventListener("change", upd);
        upd();
        w.addEventListener("click", (e) => {
          if (!e.target.closest("[data-se-ok]")) return;
          const nm = name.value.trim();
          if (!nm) {
            name.focus();
            toast("Escreva o nome do evento.");
            return;
          }
          if (!validY(d1.value)) {
            d1.focus();
            return;
          }
          done = true;
          const out = { name: nm.toLocaleUpperCase("pt-BR"), start: d1.value, end: validY(d2.value) && d2.value > d1.value ? d2.value : "", hora: $("#se-h", w).value.trim(), igreja: $("#se-ig", w).value.trim().toLocaleUpperCase("pt-BR"), acao: $("#se-ac", w).value.trim().toLocaleUpperCase("pt-BR"), each: $("#se-each", w).checked };
          closeModal(w);
          res(out);
        });
        setTimeout(() => name.focus(), 60);
      },
      { cls: "md", onClose: () => {
        if (!done) res(null);
      } }
    );
  });
}
export function escDupGroups(rows) {
  const g = /* @__PURE__ */ new Map();
  rows.forEach((r) => {
    if (r.type === "evt") {
      const k = "e|" + r.date + "|" + escNorm(r.tAcao) + "|" + escNorm(r.tIgreja) + "|" + escNorm(r.tHora);
      (g.get(k) || g.set(k, []).get(k)).push(r);
    } else {
      const k = "w|" + r.date + "|" + r.type;
      (g.get(k) || g.set(k, []).get(k)).push(r);
    }
  });
  return [...g.values()].filter((x) => x.length > 1);
}
export function escBody(d) {
  const ro = S.readOnly;
  const dupG = escDupGroups(d.rows);
  const dupIds = new Set(dupG.flat().map((r) => r.id));
  const f = S.escF || "todos";
  S.escKeep = S.escKeep || /* @__PURE__ */ new Set();
  const q = escNorm(S.escQ || "").trim();
  const mon = q ? "" : S.escMonth || "";
  const qw = q ? q.split(/\s+/).filter(Boolean).map((x) => x.length > 3 ? x.replace(/S$/, "") : x) : [];
  const rowTxt = (r) => {
    const it = r.itemId && S.items.get(r.itemId), tr = r.trId && S.travels.get(r.trId);
    return escNorm([r.tData, r.tHora, r.tDia, r.tIgreja, r.tAcao, r.note, r.kind, ...Object.values(r.extra || {}), it ? it.title : "", tr ? tr.title : ""].join(" "));
  };
  const rows = d.rows.filter((r) => (!mon || r.date.slice(0, 7) === mon) && (!qw.length || (() => {
    const tx = rowTxt(r);
    return qw.every((w0) => tx.includes(w0));
  })()) && (f === "todos" || r.type === f || f === "pend" && r.status !== "ok" || S.escKeep.has(r.id)));
  const sm = escSummary(d.rows);
  const months = [...new Set(d.rows.map((r) => r.date.slice(0, 7)))].sort();
  const tabs = d.rows.length ? `<div class="esc-tabs" role="tablist"><button type="button" class="esc-tab${!mon ? " on" : ""}" data-esc-mon="">TODOS</button>${months.map((m) => {
    const n = d.rows.filter((r) => r.date.slice(0, 7) === m).length;
    return `<button type="button" class="esc-tab${mon === m ? " on" : ""}" data-esc-mon="${m}" title="${n} linhas">${MONTHS[+m.slice(5) - 1].slice(0, 3).toLocaleUpperCase("pt-BR")} ${m.slice(2, 4)}</button>`;
  }).join("")}</div>` : "";
  const gridHTML = () => {
    const ms = mon ? [mon] : [...new Set(rows.map((r) => r.date.slice(0, 7)))].sort();
    const WD = ["DOM", "SEG", "TER", "QUA", "QUI", "SEX", "SÁB"];
    const t0 = todayY();
    return ms.map((m) => {
      const [y, mo] = m.split("-").map(Number);
      const first = `${m}-01`, last = ymd(new Date(y, mo, 0));
      let cur = addY(first, -dow(first));
      const end = addY(last, 6 - dow(last));
      let cells = "";
      for (; cur <= end; cur = addY(cur, 1)) {
        const inM = cur.slice(0, 7) === m;
        const rs = inM ? rows.filter((r) => r.date === cur || r.end && r.date < cur && r.end >= cur) : [];
        cells += `<div class="escg-d${inM ? "" : " out"}${cur === t0 ? " today" : ""}${dow(cur) === 6 ? " sab" : ""}"><div class="escg-n">${inM ? +cur.slice(8) : ""}</div>${rs.map((r) => `<button type="button" class="escg-c st-${r.status || "pend"}${r.touched ? " is-touched" : ""}" data-esc-r="${esc(r.id)}" data-esc-edit style="--cc:${escCC(r.church)}" title="${esc(escLine(r))}"><b>${esc(r.tAcao || r.tDia || "—")}</b><span>${esc([r.tHora, r.tIgreja].filter(Boolean).join(" · "))}</span></button>`).join("")}</div>`;
      }
      return `<div class="escg-m"><h3>${MONTHS[mo - 1].toLocaleUpperCase("pt-BR")} ${y}</h3><div class="escg"><div class="escg-h">${WD.map((x) => `<span>${x}</span>`).join("")}</div><div class="escg-g">${cells}</div></div></div>`;
    }).join("") || '<p class="muted">Nada neste filtro.</p>';
  };
  const colH = d.cols.map((c, i) => `<th class="esc-cc"><input class="esc-cn" data-esc-cn="${i}" value="${esc(c.name)}" ${ro ? "readonly" : ""}>${ro ? "" : `<button type="button" class="sh" data-esc-addcol="${i}" title="Adicionar coluna ao lado">+</button><button type="button" class="sh" data-esc-delcol="${i}" title="Apagar coluna">✕</button>`}</th>`).join("");
  const ncol = 9 + d.cols.length;
  const rnum = /* @__PURE__ */ new Map();
  d.rows.forEach((x, i) => rnum.set(x.id, i + 1));
  const view = S.escView || "lista";
  let lastM = "";
  let body = "";
  rows.forEach((r) => {
    const m = r.date.slice(0, 7);
    if (m !== lastM) {
      lastM = m;
      const mr = d.rows.filter((x) => x.date.slice(0, 7) === m);
      const ms = escSummary(mr);
      const nsat = mr.filter((x) => x.type === "sab").length;
      body += `<tr class="esc-mh"><td colspan="${ncol}"><b>${MONTHS[+m.slice(5) - 1].toLocaleUpperCase("pt-BR")} ${m.slice(0, 4)}</b><span>${nsat} sábados: Santo Amaro ${ms.sab.SA} (${ms.sab.pres} só presença) · Jd. Prudência ${ms.sab.JP}</span><span>Domingos: SA ${ms.dom.SA} · JP ${ms.dom.JP}</span><span>Quartas: SA ${ms.qua.SA} · JP ${ms.qua.JP}</span><span>${ms.ok}/${mr.length} aprovados</span>${ro ? "" : `<button type="button" class="btn btn-sm" data-esc-okm="${m}">✓ Aprovar o mês</button>`}</td></tr>`;
    }
    body += `<tr class="esc-r st-${r.status || "pend"} ty-${r.type}${r.touched ? " is-touched" : ""}${dupIds.has(r.id) ? " is-dup" : ""}" data-esc-r="${esc(r.id)}" style="--cc:${escCC(r.church)}">
      <td class="esc-num">${ro ? "" : `<input type="checkbox" class="esc-sel" data-esc-sel ${S.escSel && S.escSel.has(r.id) ? "checked" : ""} aria-label="Selecionar linha ${rnum.get(r.id) || ""}"><span class="esc-drag" data-esc-drag title="Arraste para cima ou para baixo">⋮⋮</span>`}<span class="esc-n">${rnum.get(r.id) || ""}</span></td>
      <td class="esc-ok">${dupIds.has(r.id) ? '<span class="esc-dupb" title="Esta data aparece mais de uma vez">REPETIDA</span>' : ""}${!r.end && !r.freeDate && escWd(r.tDia) >= 0 && escWd(r.tDia) !== dow(r.date) ? `<span class="esc-dupb" title="A data ${fmtD(r.date)}/${r.date.slice(0, 4)} é ${ESC_DIA[dow(r.date)].toLowerCase()}, mas está escrito ${esc(r.tDia)}">DIA ≠</span>` : ""}${ro ? (r.status === "ok" ? "✓" : r.status === "nao" ? "✗" : "") : `<button type="button" class="esc-b ok${r.status === "ok" ? " on" : ""}" data-esc-st="ok" title="Concordo">✓</button><button type="button" class="esc-b no${r.status === "nao" ? " on" : ""}" data-esc-st="nao" title="Não concordo">✗</button><button type="button" class="esc-b del" data-esc-del title="Eliminar esta linha">${ic("trash", 13)}</button>`}</td>
      ${ESC_TF.map(([k, , ph]) => `<td class="esc-tc esc-${k}"><input class="inp esc-ti" data-esc-t="${k}" value="${esc(r[k] || "")}" placeholder="${esc(ph)}" spellcheck="false" ${ro ? "readonly" : ""}></td>`).join("")}
      ${d.cols.map((c) => `<td class="esc-tc"><input class="inp esc-ti" data-esc-x="${esc(c.id)}" value="${esc(r.extra && r.extra[c.id] || "")}" ${ro ? "readonly" : ""}></td>`).join("")}
      <td class="esc-agc">${escAgendaHTML(r.date)}</td>
      <td class="esc-act">${ro ? "" : `<button type="button" class="sh" data-esc-below title="Adicionar linha abaixo">+ linha</button>`}${r.itemId && S.items.has(r.itemId) || r.trId && S.travels.has(r.trId) ? `<span class="esc-ag" title="Já está na agenda">📅</span>` : ""}</td>
    </tr>`;
  });
  return `<div class="esc-cfg">
      <label>Início <input type="month" class="inp" data-esc-c="start" value="${d.start}" ${ro ? "readonly" : ""}></label>
      <label>Meses <select class="inp" data-esc-c="months" ${ro ? "disabled" : ""}>${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((n) => `<option ${d.months === n ? "selected" : ""}>${n}</option>`).join("")}</select></label>
      ${ro ? "" : `<button type="button" class="btn btn-primary btn-sm" data-esc-gen>${d.rows.some((r) => r.type !== "evt") ? "Refazer a escala" : "Gerar escala"}</button>`}
    </div>
    <div class="esc-bar">
      <div class="seg" role="group" aria-label="Visualização">${[["lista", "Lista"], ["tabela", "Tabela"], ["grade", "Grade"]].map(([k, l]) => `<button type="button" data-esc-view="${k}" aria-pressed="${view === k}">${l}</button>`).join("")}</div>
      <div class="seg" role="group">${[["todos", "Tudo"], ["sab", "Sábados"], ["dom", "Domingos"], ["qua", "Quartas"], ["evt", "Outros"], ["pend", "A aprovar"]].map(([k, l]) => `<button type="button" data-esc-flt="${k}" aria-pressed="${f === k}">${l}</button>`).join("")}</div>
      <label class="esc-qw"><input class="inp esc-q" data-esc-q type="search" list="esc-qlist" value="${esc(S.escQ || "")}" placeholder="Buscar evento (ex.: mordomia)" aria-label="Buscar no itinerário">${q ? `<span class="esc-qn">${rows.length} ${plural(rows.length, "linha", "linhas")}</span>` : ""}</label>
      <datalist id="esc-qlist">${[...new Set(d.rows.map((r) => (r.tAcao || "").trim()).filter(Boolean))].sort().slice(0, 80).map((x) => `<option value="${esc(x)}">`).join("")}</datalist>
      ${ro ? "" : `<button type="button" class="btn btn-sm" data-esc-undo title="Desfazer a última mudança (⌘Z)" ${(S.escUndo || []).length ? "" : "disabled"}>↶ Desfazer</button><button type="button" class="btn btn-sm btn-primary" data-esc-bring title="Traz para o itinerário todos os compromissos da Escala de pregação que estão na agenda (sem duplicar)">⇩ Trazer Escala pastoral</button><button type="button" class="btn btn-sm btn-primary" data-esc-special title="Semana de Oração, Santa Ceia, Evangelismo, datas especiais…">+ Evento especial</button><button type="button" class="btn btn-sm" data-esc-newrow title="Acrescenta uma linha na data que você escolher">+ Linha</button><button type="button" class="btn btn-sm" data-esc-addcol="end">+ Coluna</button><button type="button" class="btn btn-sm" data-esc-copy title="Copia a tabela para colar no Excel, Word ou WhatsApp">${ic("copy", 14)} Copiar tabela</button><button type="button" class="btn btn-sm" data-esc-okall>✓ Aprovar tudo</button>${d.rows.length ? `<button type="button" class="btn btn-sm esc-clear" data-esc-clear title="Apaga todas as linhas do itinerário">${ic("trash", 13)} Limpar todo o itinerário</button>` : ""}${sm.no ? `<button type="button" class="btn btn-sm" data-esc-delno title="Elimina todas as linhas marcadas com ✗">${ic("trash", 13)} Eliminar as ✗ (${sm.no})</button>` : ""}`}
      <span class="sp"></span>
      <button type="button" class="btn btn-sm" data-esc-pdf>${ic("pdf", 15)} Relatório PDF</button>
      ${ro ? "" : `<button type="button" class="btn btn-sm btn-primary" data-esc-xfer>${ic("agenda", 15)} Transferir para a agenda</button>`}
    </div>
    <div class="esc-sum">Sábados: <b>Santo Amaro ${sm.sab.SA}</b> (${sm.sab.pres} só presença) · <b>Jd. Prudência ${sm.sab.JP}</b> &nbsp;|&nbsp; Domingos: SA ${sm.dom.SA} · JP ${sm.dom.JP} &nbsp;|&nbsp; Quartas: SA ${sm.qua.SA} · JP ${sm.qua.JP} &nbsp;|&nbsp; Outros: ${sm.evt} &nbsp;|&nbsp; <b>${sm.ok}</b> de ${d.rows.length} aprovados${sm.no ? ` · <span class="esc-no">${sm.no} para rever</span>` : ""}${dupG.length ? ` · <span class="esc-no">⚠ ${dupG.length} ${plural(dupG.length, "data repetida", "datas repetidas")}</span>${ro ? "" : ` <button type="button" class="btn btn-sm" data-esc-dedup>Remover repetidas</button>`}` : ""}</div>
    ${!ro && S.escSel && S.escSel.size ? `<div class="esc-selbar"><b>${S.escSel.size} ${plural(S.escSel.size, "linha selecionada", "linhas selecionadas")}</b><button type="button" class="btn btn-sm btn-danger" data-esc-seldel>${ic("trash", 13)} Apagar selecionadas</button><button type="button" class="btn btn-sm" data-esc-selnone>Desmarcar</button><span class="muted">Dica: Shift + clique marca um intervalo.</span></div>` : ""}
    <details class="esc-intro"><summary>Carta de apresentação do relatório (opcional)</summary><textarea class="inp" data-esc-c="intro" rows="6" placeholder="Texto que aparece na 1ª página do PDF, antes da escala…" ${ro ? "readonly" : ""}>${esc(d.intro || "")}</textarea><input class="inp" data-esc-c="sign" value="${esc(d.sign || "")}" placeholder="Assinatura (ex.: Pr. Fulano de Tal)" ${ro ? "readonly" : ""}></details>
    ${d.rows.length && view === "grade" ? `<div class="esc-wrap escg-wrap">${gridHTML()}</div>${tabs}` : d.rows.length && view === "lista" ? `<div class="esc-wrap escl">${escListHTML(d, rows)}</div>${tabs}` : d.rows.length ? `<div class="esc-wrap"><table class="esc-t esc-txt"><thead><tr><th class="esc-num">${ro ? "" : `<input type="checkbox" class="esc-sel" data-esc-selall ${rows.length && S.escSel && rows.every((x) => S.escSel.has(x.id)) ? "checked" : ""} title="Selecionar todas as linhas visíveis">`} Nº</th><th>OK?</th>${ESC_TF.map(([k, l]) => `<th>${l}</th>`).join("")}${colH}<th class="esc-cc">Na agenda${ro ? "" : `<button type="button" class="sh" data-esc-addcol="end" title="Adicionar coluna">+</button>`}</th><th></th></tr></thead><tbody>${body || `<tr><td colspan="${ncol}" class="muted">Nada neste filtro.</td></tr>`}</tbody></table></div>${tabs}` : `<div class="esc-empty">Clique em <b>⇩ Trazer Escala pastoral</b> para trazer os compromissos da agenda, ou escolha o mês de início e clique em <b>Gerar escala</b>.</div>`}`;
}
export function printHTML(title, inner, css) {
  const now = new Date();
  const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>${esc(title)}</title><style>
    @page { size: A4 landscape; margin: 12mm 10mm; }
    * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    body { font-family: -apple-system, "Helvetica Neue", Helvetica, Arial, sans-serif; color: #111; font-size: 10pt; }
    h1 { font-size: 15pt; margin: 0 0 2px; text-transform: uppercase; letter-spacing: .02em; }
    .sub { color: #555; font-size: 9pt; margin-bottom: 10px; }
    ${css || ""}
  </style></head><body><h1>${esc(title)}</h1><div class="sub">gerado em ${now.toLocaleDateString("pt-BR")} às ${now.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}</div>${inner}</body></html>`;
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
export function escPDF(d, fmt) {
  const letter = d.intro ? `<div class="letter">${esc(d.intro).replace(/\n/g, "<br>")}${d.sign ? `<p class="sign">${esc(d.sign)}</p>` : ""}</div>` : "";
  if (fmt === "lista") {
    const byM2 = {};
    d.rows.filter((r) => r.status !== "nao").forEach((r) => (byM2[r.date.slice(0, 7)] = byM2[r.date.slice(0, 7)] || []).push(r));
    const inner2 = letter + `<div class="${letter ? "brk" : ""}"><h1 class="t2">ESCALA DE PREGAÇÃO PASTORAL</h1>${Object.keys(byM2).sort().map((m) => `<h2>MÊS DE ${MONTHS[+m.slice(5) - 1].toLocaleUpperCase("pt-BR")}${m.slice(0, 4) !== d.start.slice(0, 4) || Object.keys(byM2).some((k) => k.slice(0, 4) !== m.slice(0, 4)) ? " " + m.slice(0, 4) : ""}</h2>${byM2[m].map((r) => `<p class="ln ${r.type}">${esc(escLine(r))}</p>`).join("")}`).join("")}</div>`;
    printHTML(`Escala de pregação — ${MONTHS[+d.start.slice(5) - 1]} de ${d.start.slice(0, 4)} a ${MONTHS[+escEnd(d).slice(5, 7) - 1]} de ${escEnd(d).slice(0, 4)}`, inner2, `
      @page { size: A4 portrait; margin: 16mm 16mm; }
      .letter { font-size: 11pt; line-height: 1.55; text-align: justify; }
      .letter .sign { text-align: right; font-weight: 700; margin-top: 18px; }
      .brk { break-before: page; }
      h1.t2 { text-align: center; font-size: 14pt; margin: 6px 0 10px; }
      h2 { font-size: 11pt; margin: 14px 0 4px; text-decoration: underline; }
      p.ln { margin: 0 0 3px; font-size: 10.5pt; }
      p.ln.evt { font-style: italic; }`);
    return;
  }
  const byM = {};
  d.rows.forEach((r) => (byM[r.date.slice(0, 7)] = byM[r.date.slice(0, 7)] || []).push(r));
  const WD = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
  const inner = Object.keys(byM).sort().map((m) => {
    const ms = escSummary(byM[m]);
    return `<h2>${MONTHS[+m.slice(5) - 1].toLocaleUpperCase("pt-BR")} ${m.slice(0, 4)} <small>Sábados: Santo Amaro ${ms.sab.SA} (${ms.sab.pres} só presença) · Jd. Prudência ${ms.sab.JP} — Domingos: SA ${ms.dom.SA} · JP ${ms.dom.JP} — Quartas: SA ${ms.qua.SA} · JP ${ms.qua.JP}</small></h2>
    <table><thead><tr><th>Data</th><th>Horário</th><th>Dia da semana</th><th>Igreja</th><th>Ação</th>${d.cols.map((c) => `<th>${esc(c.name)}</th>`).join("")}<th>OK</th></tr></thead><tbody>${byM[m].map((r) => `<tr class="${r.type}"><td>${esc(r.tData || "")}</td><td>${esc(r.tHora || "")}</td><td>${esc(r.tDia || "")}</td><td>${r.tIgreja ? `<span class="ch" style="background:${escCC(r.church)}">${esc(r.tIgreja)}</span>` : ""}</td><td><b>${esc(r.tAcao || "")}</b></td>${d.cols.map((c) => `<td>${esc(r.extra && r.extra[c.id] || "")}</td>`).join("")}<td>${r.status === "ok" ? "✓" : r.status === "nao" ? "✗" : ""}</td></tr>`).join("")}</tbody></table>`;
  }).join("");
  printHTML(`Escala de pregação — ${fmtD(d.start + "-01")} a ${fmtD(escEnd(d))}`, letter + `<div class="${letter ? "brk" : ""}">${inner}</div>`, `
    .letter { font-size: 11pt; line-height: 1.55; text-align: justify; }
    .letter .sign { text-align: right; font-weight: 700; margin-top: 18px; }
    .brk { break-before: page; }
    h2 { font-size: 11pt; margin: 14px 0 4px; padding: 5px 8px; background: #1E3A8A; color: #fff; border-radius: 3px; }
    h2 small { font-weight: 400; font-size: 8.5pt; margin-left: 8px; opacity: .9; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 6px; }
    th { text-align: left; font-size: 8.5pt; color: #555; border-bottom: 1.5px solid #999; padding: 3px 5px; }
    td { border-bottom: 1px solid #ddd; padding: 3px 5px; font-size: 9.5pt; vertical-align: top; }
    tr { break-inside: avoid; }
    tr.sab td { background: #f3f5fb; }
    tr.evt td { background: #fff7e6; }
    .ch { color: #fff; border-radius: 4px; padding: 1px 6px; font-size: 8.5pt; white-space: nowrap; }`);
}
export async function escTransfer(d, w) {
  const nOk = d.rows.filter((r) => r.status === "ok").length;
  const ans = await ask("Transferir para a agenda", `Quais linhas devem ir para a agenda? Aprovadas: ${nOk} · Todas: ${d.rows.length}. Linhas que já estão na agenda são atualizadas, sem duplicar.`, [{ label: "Cancelar", value: null }, { label: `Todas (${d.rows.length})`, value: "all" }, { label: `Só as aprovadas (${nOk})`, value: "ok", kind: "btn-primary" }]);
  if (!ans) return;
  const cats = ST().categories || [];
  const c = cats.find((x) => x.id === "trabalho") || cats[0] || {};
  let nNew = 0, nUpd = 0;
  for (const r of d.rows) {
    if (ans === "ok" && r.status !== "ok") continue;
    if (r.status === "nao" || r.fn === "assoc") continue;
    if (r.occ) continue;
    if (r.tData !== void 0) escSync(r);
    const fields = { title: escTitle(r), date: r.date, start: r.start || "09:00", end: r.endT || r.start || "10:00", notes: [r.tAcao || "", r.note || "", ...d.cols.map((cc) => r.extra && r.extra[cc.id] ? `${cc.name}: ${r.extra[cc.id]}` : "")].filter(Boolean).join("\n"), recur: r.end && r.end > r.date ? { freq: "daily", days: [], until: r.end } : { freq: "none", days: [], until: "" }, escRange: !!(r.end && r.end > r.date) };
    if (r.tm === "all" || r.tm === "none") {
      if (r.itemId && S.items.has(r.itemId)) delItem(r.itemId);
      r.itemId = "";
      const end = r.end && r.end > r.date ? r.end : r.date;
      const old = r.trId && S.travels.get(r.trId);
      const v = old ? { ...old } : { id: "t_" + uid(), createdAt: Date.now() };
      Object.assign(v, { title: fields.title + (r.tm === "none" ? " (sem horário)" : ""), date: r.date, start: "00:00", endDate: end, end: "23:59", notes: fields.notes, kind: "travel", rtype: "reservado", escala: true, updatedAt: Date.now() });
      delete v.slots;
      S.travels.set(v.id, v);
      Store.write(v.id);
      r.trId = v.id;
      old ? nUpd++ : nNew++;
      continue;
    }
    if (r.trId && S.travels.has(r.trId)) {
      S.travels.delete(r.trId);
      Store.write(r.trId);
    }
    r.trId = "";
    const ex = r.itemId && S.items.get(r.itemId);
    if (ex) {
      const it = clone(ex);
      Object.assign(it, fields);
      putItem(it);
      nUpd++;
    } else {
      const it = blankItem({ date: fields.date, start: fields.start, end: fields.end, title: fields.title, recur: fields.recur });
      Object.assign(it, { notes: fields.notes, category: c.id || it.category, escala: true, reminder: 0 });
      it.history = [{ at: Date.now(), text: "Criado pela Escala de pregação" }];
      putItem(it);
      r.itemId = it.id;
      nNew++;
    }
  }
  escSave(d);
  render();
  toast(`Agenda atualizada: ${nNew} ${plural(nNew, "compromisso novo", "compromissos novos")}${nUpd ? `, ${nUpd} ${plural(nUpd, "atualizado", "atualizados")}` : ""}.`);
  if (w) {
    const b = $(".esc-body", w);
    if (b) b.innerHTML = escBody(escData());
  }
}
document.addEventListener("click", (e) => {
  const b = e.target.closest('.kind-seg [data-act="to-escala"], [data-act="to-escala-conv"]');
  if (!b) return;
  const w = b.closest(".overlay");
  e.preventDefault();
  e.stopImmediatePropagation();
  if (b.dataset.act === "to-escala-conv") {
    if (w) closeModal(w);
    openEscalaForm({ conv: { kind: b.dataset.convKind, id: b.dataset.convId } });
    return;
  }
  const dEl = w && w.querySelector("#ed-date, #st-date, #tr-d1, #hol-day, #hol-date");
  const tEl = w && w.querySelector("#ed-title, #st-title, #tr-title, #hol-title, input.title");
  const date = dEl && validY(dEl.value) || todayY();
  if (w) closeModal(w);
  openEscalaForm({ date, acao: tEl && tEl.value || "" });
}, true);
export let ESC_HOPTS = [["Culto de domingo", "09:00", "10:00"], ["Quarta", "20:00", "21:00"], ["Sábado", "09:00", "12:00"], ["O dia inteiro", "", ""], ["", "14:00", "16:00"], ["", "15:00", "17:00"]];
export function escRowFor(id) {
  const d = escData();
  return d.rows.find((r) => r.itemId === id || r.trId === id) || null;
}
export function escUnlinkRows(id) {
  const e = ST().escala;
  if (!e || !Array.isArray(e.rows)) return false;
  const n = e.rows.length;
  e.rows = e.rows.filter((r) => r.itemId !== id && r.trId !== id);
  if (e.rows.length === n) return false;
  Store.write("settings");
  return true;
}
export function escIsRange(it) {
  const r = it.recur || {};
  return r.freq === "daily" && !!r.until && (!!it.span || !!it.escRange);
}
// Itinerário pastoral: uma linha para cada compromisso/dia da Escala de pregação que está na agenda
export function escSyncAgenda(dd, only) {
  let ch = false;
  const want = /* @__PURE__ */ new Map();
  const hora = (a, b) => a === "00:00" && b === "23:59" ? "DIA INTEIRO" : a + (b ? " às " + b : "");
  const mk = (it, date, end, occ, start, endT) => {
    const e0 = it.esc || {};
    const t = String(it.title || "").split(" - ");
    return { tData: end ? `${date.slice(8)}/${date.slice(5, 7)} a ${end.slice(8)}/${end.slice(5, 7)}` : `${date.slice(8)}/${date.slice(5, 7)}`, tHora: it.kind === "travel" ? "DIA INTEIRO" : hora(start, endT), tDia: end ? "" : ESC_DIA[dow(date)], tIgreja: e0.igreja ?? (t.length > 1 ? t[0] : ""), tAcao: e0.acao ?? (t.length > 1 ? t.slice(1).join(" - ") : it.title || ""), date, end: end || "", occ: occ || "" };
  };
  for (const r of dd.rows) {
    const it = r.itemId && r.end && S.items.get(r.itemId);
    if (it && !it.span && !it.escRange && it.recur && it.recur.freq === "daily" && it.recur.until === r.end) {
      it.escRange = true;
      Store.write(it.id);
    }
  }
  for (const it of S.items.values()) {
    if (!it.escala || it.noItin) continue;
    if (!isRec(it) || escIsRange(it)) {
      want.set("i|" + it.id + "|", { k: "i", id: it.id, f: mk(it, it.date, escIsRange(it) ? it.recur.until : "", "", it.start, it.end) });
      continue;
    }
    const hi = it.recur.until || addY(it.date, 365);
    let sk = 0;
    for (let d = it.date, n = 0; d <= hi && n < 800; d = addY(d, 1), n++) {
      if (!matches(it, d)) continue;
      const ov = it.overrides && it.overrides[d];
      if (ov && (ov.deleted || ov.status === "cancelada")) continue;
      const f = mk(it, ov && ov.date || d, "", d, ov && ov.start || it.start, ov && ov.end || it.end);
      if (it.serie) f.tAcao = `${f.tAcao} (${++sk}/${it.serie.n})`;
      want.set("i|" + it.id + "|" + d, { k: "i", id: it.id, f });
    }
  }
  for (const tr of S.travels.values()) {
    if (!tr.escala || tr.noItin) continue;
    want.set("t|" + tr.id + "|", { k: "t", id: tr.id, f: mk(tr, tr.date, tr.endDate > tr.date ? tr.endDate : "", "", "", "") });
  }
  for (const k of dd.skip || []) want.delete(k);
  if (only) for (const [k, x] of [...want]) if (x.id !== only) want.delete(k);
  const have = /* @__PURE__ */ new Set();
  dd.rows = dd.rows.filter((r) => {
    if (!r.itemId && !r.trId) return true;
    if (only && r.itemId !== only && r.trId !== only) return true;
    const it = r.itemId ? S.items.get(r.itemId) : null;
    if (r.itemId && !it) return ch = true, false;
    if (r.trId && !S.travels.has(r.trId)) return ch = true, false;
    if (it && isRec(it) && !escIsRange(it) && !r.occ) {
      if (matches(it, r.date) && !have.has("i|" + it.id + "|" + r.date)) r.occ = r.date;
      else return ch = true, false;
      ch = true;
    }
    if (it && (!isRec(it) || escIsRange(it)) && r.occ) {
      r.occ = "";
      ch = true;
    }
    const key = r.itemId ? "i|" + r.itemId + "|" + (r.occ || "") : "t|" + r.trId + "|";
    if (!want.has(key) || have.has(key)) return ch = true, false;
    have.add(key);
    const f = want.get(key).f;
    if (r.occ && r.date !== f.date) {
      r.date = f.date;
      r.tData = f.tData;
      r.tDia = f.tDia;
      ch = true;
    }
    return true;
  });
  for (const [key, x] of want) {
    if (have.has(key)) continue;
    const f = x.f;
    const ty = f.end ? "evt" : dow(f.date) === 6 ? "sab" : dow(f.date) === 0 ? "dom" : dow(f.date) === 3 ? "qua" : "evt";
    let r = ty !== "evt" && dd.rows.find((y) => y.date === f.date && y.type === ty && !y.itemId && !y.trId && !y.end && !y.touched);
    if (!r) {
      r = escNewRow(ty, f.date, dd, { special: !!f.end });
      dd.rows.push(r);
    }
    Object.assign(r, f, { touched: true, itemId: x.k === "i" ? x.id : "", trId: x.k === "t" ? x.id : "" });
    escSync(r);
    ch = true;
  }
  if (ch) dd.rows = escSort(dd.rows);
  return ch;
}
export function occListOf(it) {
  const out = [];
  if (!it || !isRec(it)) return out;
  const hi = it.recur.until || addY(it.date, 365);
  let k = 0;
  for (let d = it.date, n = 0; d <= hi && n < 1500; d = addY(d, 1), n++) {
    if (!matches(it, d)) continue;
    const ov = it.overrides && it.overrides[d];
    if (ov && ov.deleted) continue;
    const st = ov && ov.status || "planejada";
    if (st !== "cancelada") k++;
    out.push({ orig: d, date: ov && ov.date || d, start: ov && ov.start || it.start, end: ov && ov.end || it.end, st, n: st !== "cancelada" ? k : 0 });
  }
  return out;
}
export function openOccView(id, mode) {
  const it = S.items.get(id);
  if (!it) return;
  let view = mode === "lista" ? "lista" : "grade";
  const RL = { daily: "todos os dias", weekdays: "dias úteis", weekly: "toda semana", monthly: "todo mês", custom: "dias escolhidos" };
  const ST2 = { concluida: "✓ feito", cancelada: "cancelado", reagendada: "remarcado", planejada: "" };
  const body = () => {
    const L = occListOf(it);
    if (!L.length) return '<p class="muted">Nenhum dia.</p>';
    if (view === "lista") return `<div class="occ-list">${L.map((x) => `<button type="button" class="occ-row st-${x.st}" data-occgo="${x.date}"><span class="vnum ${it.serie ? "snum" : "onum"} num">${x.n || "–"}</span><b>${fmtDW(x.date)}</b><span>${fmtH(x.start)}–${fmtH(x.end)}</span><span class="muted">${x.date !== x.orig ? "remarcado de " + fmtD(x.orig) + " · " : ""}${ST2[x.st] || ""}</span></button>`).join("")}</div>`;
    const byM = /* @__PURE__ */ new Map();
    L.forEach((x) => {
      const m = x.date.slice(0, 7);
      if (!byM.has(m)) byM.set(m, /* @__PURE__ */ new Map());
      byM.get(m).set(x.date, x);
    });
    const t0 = todayY();
    return `<div class="occ-grid">${[...byM.keys()].sort().map((m) => {
      const mm = byM.get(m);
      const [y, mo] = m.split("-").map(Number);
      const first = m + "-01";
      let cells = "";
      for (let i = 0; i < dow(first); i++) cells += "<span></span>";
      const nd = new Date(y, mo, 0).getDate();
      for (let dd = 1; dd <= nd; dd++) {
        const x = m + "-" + pad(dd);
        const o = mm.get(x);
        cells += o ? `<button type="button" class="occ-d on st-${o.st}${x === t0 ? " today" : ""}" data-occgo="${x}" title="${fmtDW(x)} · ${fmtH(o.start)}–${fmtH(o.end)}${ST2[o.st] ? " · " + ST2[o.st] : ""}">${dd}${o.n ? `<i>${o.n}</i>` : ""}</button>` : `<span class="occ-d${x === t0 ? " today" : ""}">${dd}</span>`;
      }
      return `<div class="occ-m"><h4>${MONTHS[mo - 1]} ${y} <small>${mm.size}</small></h4><div class="occ-wd">${WD.map((w0) => `<span>${w0[0]}</span>`).join("")}</div><div class="occ-cal">${cells}</div></div>`;
    }).join("")}</div>`;
  };
  const L0 = occListOf(it);
  const head = `${L0.length} ${plural(L0.length, "dia", "dias")} · repete ${RL[it.recur.freq] || ""}${it.recur.until ? " até " + fmtD(it.recur.until) : ""}${it.serie ? ` · série de ${it.serie.n}` : ""}`;
  showModal(
    `<div class="m-h"><span class="dot" style="--c:${safeColor(colorOf(it))};width:14px;height:14px"></span><h2>${esc(it.title || "(sem nome)")}</h2></div>
    <div class="m-b"><div class="occ-top"><span class="muted">${head}</span><span class="sp" style="flex:1"></span><div class="seg" role="group" aria-label="Visualização">${[["grade", "Grade"], ["lista", "Lista"]].map(([k, l]) => `<button type="button" data-occv="${k}" aria-pressed="${view === k}">${l}</button>`).join("")}</div></div><div class="occ-body">${body()}</div><p class="note" style="margin:8px 0 0">Clique num dia para ir até ele na agenda.</p></div>
    <div class="m-f"><span class="sp" style="flex:1"></span><button type="button" class="btn" data-occclose>Fechar</button></div>`,
    (w) => w.addEventListener("click", (e) => {
      const v0 = e.target.closest("[data-occv]");
      if (v0) {
        view = v0.dataset.occv;
        S.occView = view;
        w.querySelectorAll("[data-occv]").forEach((b) => b.setAttribute("aria-pressed", b === v0));
        $(".occ-body", w).innerHTML = body();
        return;
      }
      if (e.target.closest("[data-occclose]")) return closeModal(w);
      const g = e.target.closest("[data-occgo]");
      if (g) {
        const root = $("#modal-root");
        while (root && root.lastElementChild) closeModal(root.lastElementChild);
        S.cursor = g.dataset.occgo;
        if (location.hash !== "#agenda") location.hash = "#agenda";
        render();
      }
    }),
    { cls: "occ-modal" }
  );
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-occview]");
  if (!b) return;
  e.preventDefault();
  e.stopPropagation();
  openOccView(b.dataset.occview, b.dataset.occmode || S.occView);
}, true);
export function occBtnsHTML(id) {
  return `<div class="occ-btns"><span>${ic("rep", 14)} Ver todos os dias:</span><button type="button" class="btn btn-sm" data-occview="${esc(id)}" data-occmode="grade">Grade</button><button type="button" class="btn btn-sm" data-occview="${esc(id)}" data-occmode="lista">Lista</button></div>`;
}
export function openEscalaForm(o = {}) {
  if (S.readOnly) {
    toast("Esta agenda está disponível só para leitura.");
    return;
  }
  // origem: compromisso da escala já existente, conversão de outro tipo, ou novo
  let it = o.itemId ? S.items.get(o.itemId) : null;
  let tr = o.trId ? S.travels.get(o.trId) : null;
  let conv = null;
  if (o.conv) {
    if (o.conv.kind === "item") {
      const x = S.items.get(o.conv.id);
      if (x && x.escala) it = x;
      else if (x) conv = { kind: "item", src: x };
    } else {
      const x = S.travels.get(o.conv.id);
      if (x && x.escala) tr = x;
      else if (x) conv = { kind: "travel", src: x };
    }
  }
  const cur = it || tr;
  const row = cur ? escRowFor(cur.id) : null;
  const v = { serie: 0, cat: "", rec: null, slots: null, rtype: "reservado", date: o.date || todayY(), end: "", start: "", endT: "", all: false, igreja: "", acao: o.acao || "", notes: "", reminder: 30, itin: true };
  const fromTitle = (t) => {
    const m = String(t || "").split(" · ");
    return { acao: m[0] || "", igreja: m[1] || "" };
  };
  const src = cur || conv && conv.src;
  if (src) {
    const isTr = !!(tr || conv && conv.kind === "travel");
    const ft = fromTitle(String(src.title || "").replace(/ \(sem horário\)$/, ""));
    const e0 = src.esc || {};
    Object.assign(v, {
      date: src.date,
      end: isTr ? src.endDate > src.date ? src.endDate : "" : escIsRange(src) && src.recur.until > src.date ? src.recur.until : "",
      start: isTr ? "" : src.start,
      endT: isTr ? "" : src.end,
      all: isTr,
      igreja: e0.igreja ?? (row ? row.tIgreja : cur ? ft.igreja : ""),
      acao: e0.acao ?? (row ? row.tAcao : cur ? ft.acao : src.title || ""),
      notes: String(src.notes || "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").trim(),
      reminder: isTr ? 0 : src.reminder ?? 30,
      itin: cur ? !cur.noItin : true
    });
    const rc = !isTr && src.recur || {};
    // repetição que não é um período contínuo (semanal, dias escolhidos…): manter como está
    v.rec = !isTr && rc.freq && rc.freq !== "none" && !escIsRange(src) ? clone(rc) : null;
    if (v.rec) v.end = "";
    if (!isTr && src.category) v.cat = src.category;
    if (!isTr && src.serie && src.serie.n) v.serie = src.serie.n;
    v.slots = isTr && Array.isArray(src.slots) && src.slots.length ? clone(src.slots) : null;
    v.rtype = isTr && !src.holiday && ["viagem", "ferias", "reservado"].includes(src.rtype) ? src.rtype : "reservado";
    if (row && !e0.acao && cur) v.notes = v.notes.split("\n").filter((l) => l.trim() && l.trim() !== String(row.tAcao || "").trim()).join("\n");
  } else {
    const wd = dow(v.date);
    const h = wd === 0 ? ESC_HOPTS[0] : wd === 3 ? ESC_HOPTS[1] : wd === 6 ? ESC_HOPTS[2] : null;
    if (h) {
      v.start = h[1];
      v.endT = h[2];
    } else {
      v.start = "09:00";
      v.endT = "10:00";
    }
  }
  const d = escData();
  const n = d.rows.length;
  const per = n ? `${MONTHS[+d.start.slice(5) - 1].slice(0, 3)}/${d.start.slice(2, 4)} a ${MONTHS[+escEnd(d).slice(5, 7) - 1].slice(0, 3)}/${escEnd(d).slice(2, 4)} · ${n} ${plural(n, "linha", "linhas")}` : "ainda vazio";
  const kinds = [["to-activity", "Atividade"], ["to-study", "Estudos"], ["viagem", "Viagem"], ["ferias", "Férias"], ["reservado", "Reservado"], ["to-holiday", "Feriado"]];
  const isNew = !cur && !conv;
  const R = v.rec ? { freq: v.rec.freq, days: [...v.rec.days || []], dates: [...v.rec.dates || []], until: v.rec.freq === "custom" ? "" : v.rec.until || "" } : { freq: "none", days: [], dates: [], until: "" };
  const chip = (h) => {
    const on = h[1] ? !v.all && v.start === h[1] && v.endT === h[2] : v.all;
    return `<button type="button" class="escf-chip${on ? " on" : ""}" data-escf-h="${h[1]}|${h[2]}">${h[1] ? `<b>${h[1].replace(":00", "h")}–${h[2].replace(":00", "h")}</b>` : "<b>Dia inteiro</b>"}${h[0] && h[1] ? `<span>${h[0]}</span>` : ""}</button>`;
  };
  showModal(
    `<form class="pform escf" novalidate>
    <div class="m-h"><span class="dot" style="--c:#1E3A8A;width:14px;height:14px"></span><h2>${cur ? "Escala de pregação" : conv ? "Mudar para Escala de pregação" : "Escala de pregação"}</h2></div>
    <div class="m-b">
      ${isNew ? `<div class="seg kind-seg" role="group">${kinds.map(([k, l]) => `<button type="button" data-qk="${k}" aria-pressed="false">${l}</button>`).join("")}<button type="button" data-qk="to-projeto" aria-pressed="false">Projeto</button><button type="button" aria-pressed="true">Escala de pregação</button></div>` : ""}
      ${conv ? `<p class="escf-conv">“${esc(conv.src.title || "")}” vai deixar de ser ${conv.kind === "item" ? "atividade" : conv.src.holiday ? "feriado" : rtOf(conv.src).label.toLowerCase()} e passa a ser um compromisso da Escala de pregação.</p>` : ""}
      ${v.slots ? `<p class="escf-info">Este período tem ${v.slots.length} ${plural(v.slots.length, "dia marcado", "dias marcados")}. Os dias continuam os mesmos.</p>` : ""}
      ${it && isRec(it) && !escIsRange(it) ? occBtnsHTML(it.id) : ""}
      <div class="escf-band">EVENTO E IGREJA</div>
      <label class="field">Ação / evento<input id="escf-acao" list="escf-acoes" value="${esc(v.acao)}" placeholder="Ex.: PREGAR, SANTA CEIA, CONCÍLIO PASTORAL" ${isNew ? "autofocus" : ""}></label>
      <datalist id="escf-acoes">${["PREGAR", "PRESENÇA", "SANTA CEIA", "BATISMO", "SEMANA DE ORAÇÃO", "EVANGELISMO", "CONCÍLIO PASTORAL"].map((x) => `<option value="${x}">`).join("")}</datalist>
      <label class="field">Igreja / local<input id="escf-igreja" list="escf-igrejas" value="${esc(v.igreja)}" placeholder="Ex.: SANTO AMARO"></label>
      <datalist id="escf-igrejas">${["SANTO AMARO", "JD. PRUDÊNCIA", "DISTRITAL"].map((x) => `<option value="${x}">`).join("")}</datalist>
      <div class="escf-band">DATA</div>
      <div class="row2">
        <label class="field">Data<input type="date" id="escf-date" value="${v.date}" required></label>
        <label class="field">Até (se for mais de um dia)<input type="date" id="escf-end" value="${v.end}"></label>
      </div>
      <div class="escf-band">HORÁRIO</div>
      <div class="field"><div class="escf-chips">${ESC_HOPTS.map(chip).join("")}</div>
        <div class="escf-times"${v.all ? " hidden" : ""}><label>Início <input type="time" id="escf-t1" value="${v.start}" step="300"></label><label>Fim <input type="time" id="escf-t2" value="${v.endT}" step="300"></label></div>
      </div>
      <div class="escf-band">CLASSIFICAÇÃO E REPETIÇÃO</div>
      <div class="row2">
        <label class="field">Classificação<select id="escf-cat">${(ST().categories || []).map((cc) => `<option value="${esc(cc.id)}" ${cc.id === (v.cat || ((ST().categories || []).find((y) => y.id === "trabalho") || {}).id) ? "selected" : ""}>${esc(cc.name)}</option>`).join("")}</select></label>
        <label class="field">Repetir<select id="escf-freq">${[["none", "Não repete"], ["daily", "Todos os dias"], ["weekdays", "Dias úteis (seg a sex)"], ["weekly", "Toda semana"], ["monthly", "Todo mês"], ["custom", "Dias escolhidos no calendário"]].map(([k, l]) => `<option value="${k}" ${k === R.freq ? "selected" : ""}>${l}</option>`).join("")}</select></label>
      </div>
      <div class="row2 escf-serie-row">
        <label class="escf-itin"><input type="checkbox" id="escf-serie" ${v.serie ? "checked" : ""}> É uma série? (numerar 1, 2, 3…)</label>
        <label class="field escf-sn"${v.serie ? "" : " hidden"}>Quantos dias?<input type="number" id="escf-sn" min="2" max="60" value="${v.serie || 6}"></label>
      </div>
      <div class="escf-recur form-grid"${R.freq === "none" || R.freq === "custom" ? " hidden" : ""}>
        <div class="field escf-days"${R.freq === "weekly" ? "" : " hidden"}>Dias da semana<div class="days">${[0, 1, 2, 3, 4, 5, 6].map((g) => `<label><input type="checkbox" data-escf-wday="${g}" ${(R.days || []).includes(g) ? "checked" : ""}>${WD[g]}</label>`).join("")}</div></div>
        <label class="field"${v.serie ? " hidden" : ""}>Repetir até (opcional)<input type="date" id="escf-until" value="${esc(R.until || "")}"></label>
      </div>
      <div class="field escf-cal"${R.freq === "custom" ? "" : " hidden"}>Clique nos dias em que o compromisso acontece<div class="pick-wrap" id="escf-pick"></div></div>
      <div class="escf-band">LEMBRETE · ITINERÁRIO · OBSERVAÇÃO</div>
      <div class="row2">
        <label class="field">Lembrete<select id="escf-rem">${REMINDERS.map(([x, l]) => `<option value="${x}" ${x === +v.reminder ? "selected" : ""}>${l}</option>`).join("")}</select></label>
        <label class="escf-itin"><input type="checkbox" id="escf-itin" ${v.itin ? "checked" : ""}> Levar para o Itinerário pastoral</label>
      </div>
      <label class="field">Observação<textarea id="escf-notes" rows="2" placeholder="Opcional">${esc(v.notes)}</textarea></label>
      <p class="err" id="escf-err" role="alert"></p>
      <div class="escf-itbar"><span>Itinerário pastoral: <b>${per}</b></span><span class="sp" style="flex:1"></span>${n ? `<button type="button" class="btn btn-sm" data-escq="pdf">${ic("pdf", 14)} Gerar relatório</button>` : ""}<button type="button" class="btn btn-sm" data-escq="open">Abrir o itinerário</button></div>
    </div>
    <div class="m-f">${cur ? `<button type="button" class="btn btn-danger" data-escq="del">${ic("trash", 14)} Excluir</button>${it ? '<button type="button" class="btn" data-escq="full" title="Abrir no editor completo de atividade">Editor completo</button>' : ""}` : ""}<span class="sp" style="flex:1"></span><button type="button" class="btn" data-escq="close">Cancelar</button><button type="submit" class="btn btn-primary">${conv ? "Mudar e salvar" : "Salvar"}</button></div>
    </form>`,
    (w) => {
      let all = v.all;
      R.pm = R.pm || (R.dates[0] || v.date).slice(0, 8) + "01";
      const refreshPick = () => {
        const box = $("#escf-pick", w);
        if (!box || R.freq !== "custom") return;
        const c = parse(R.pm), start = weekStart(R.pm), sel2 = new Set(R.dates), t0 = todayY();
        let cells = "";
        for (let i = 0; i < 42; i++) {
          const x = addY(start, i);
          const out = parse(x).getMonth() !== c.getMonth();
          cells += `<button type="button" class="${out ? "out" : ""} ${x === t0 ? "today" : ""}" data-escf-pick="${x}" aria-pressed="${sel2.has(x)}" aria-label="${fmtDL(x)}">${parse(x).getDate()}</button>`;
        }
        const list = [...sel2].sort(), n = list.length;
        box.innerHTML = `<div class="pick-h"><button type="button" data-escf-pm="-1" aria-label="Mês anterior">${ic("left", 16)}</button><span>${MONTHS[c.getMonth()]} ${c.getFullYear()}</span><button type="button" data-escf-pm="1" aria-label="Próximo mês">${ic("right", 16)}</button></div><div class="pick">${WD.map((x) => `<span>${x[0]}</span>`).join("")}${cells}</div><p class="note" style="margin:0">${n ? `${n} ${plural(n, "dia escolhido", "dias escolhidos")}: ${list.slice(0, 8).map(fmtD).join(", ")}${n > 8 ? "…" : ""} <button type="button" class="btn btn-sm" data-escf-pclear>Limpar</button>` : "Nenhum dia escolhido ainda."}</p>`;
      };
      refreshPick();
      w.addEventListener("click", (e) => {
        const pk = e.target.closest("[data-escf-pick]");
        if (pk) {
          const x = pk.dataset.escfPick;
          R.dates = R.dates.includes(x) ? R.dates.filter((y) => y !== x) : [...R.dates, x].sort();
          refreshPick();
          return;
        }
        const pm = e.target.closest("[data-escf-pm]");
        if (pm) {
          const c = parse(R.pm);
          R.pm = ymd(new Date(c.getFullYear(), c.getMonth() + +pm.dataset.escfPm, 1));
          refreshPick();
          return;
        }
        if (e.target.closest("[data-escf-pclear]")) {
          R.dates = [];
          refreshPick();
        }
      });
      const setChips = () => {
        const t1 = $("#escf-t1", w).value, t2 = $("#escf-t2", w).value;
        w.querySelectorAll(".escf-chip").forEach((c) => {
          const [a1, a2] = c.dataset.escfH.split("|");
          c.classList.toggle("on", a1 ? !all && a1 === t1 && a2 === t2 : all);
        });
        $(".escf-times", w).hidden = all;
      };
      w.addEventListener("input", (e) => {
        if (e.target.matches("#escf-t1, #escf-t2")) setChips();
      });
      w.addEventListener("change", (e) => {
        if (e.target.id === "escf-serie") {
          $(".escf-sn", w).hidden = !e.target.checked;
          const fs = $("#escf-freq", w);
          if (e.target.checked && fs.value === "none") {
            fs.value = "weekly";
            fs.dispatchEvent(new Event("change", { bubbles: true }));
          }
          $("#escf-until", w).closest("label").hidden = e.target.checked;
          return;
        }
        if (e.target.id === "escf-freq") {
          R.freq = e.target.value;
          $(".escf-recur", w).hidden = R.freq === "none" || R.freq === "custom";
          $(".escf-days", w).hidden = R.freq !== "weekly";
          $(".escf-cal", w).hidden = R.freq !== "custom";
          const dt = validY($("#escf-date", w).value) || v.date;
          if (R.freq === "custom" && !R.dates.length) R.dates = [dt];
          if (R.freq === "weekly" && !R.days.length) {
            R.days = [dow(dt)];
            w.querySelectorAll("[data-escf-wday]").forEach((x) => x.checked = +x.dataset.escfWday === dow(dt));
          }
          refreshPick();
        } else if (e.target.dataset && e.target.dataset.escfWday !== void 0) R.days = [...w.querySelectorAll("[data-escf-wday]:checked")].map((x) => +x.dataset.escfWday);
      });
      w.addEventListener("click", async (e) => {
        const q = e.target.closest("[data-qk]");
        if (q) {
          const k = q.dataset.qk;
          const date = validY($("#escf-date", w).value) || v.date;
          closeModal(w);
          if (k === "to-activity") openEditor(null, { date });
          else if (k === "to-study") openStudy(null, { date });
          else if (k === "to-holiday") openHoliday(null, { date });
          else if (k === "to-projeto") openProjectForm({ date });
          else openTravel(null, { date, rtype: k });
          return;
        }
        const hc = e.target.closest("[data-escf-h]");
        if (hc) {
          const [a1, a2] = hc.dataset.escfH.split("|");
          all = !a1;
          if (a1) {
            $("#escf-t1", w).value = a1;
            $("#escf-t2", w).value = a2;
          }
          setChips();
          return;
        }
        const a = e.target.closest("[data-escq]");
        if (!a) return;
        const k = a.dataset.escq;
        if (k === "close") closeModal(w);
        else if (k === "open") {
          closeModal(w);
          openEscala();
        } else if (k === "pdf") {
          const f = await ask("Gerar relatório", "Em qual formato?", [{ label: "Cancelar", value: null }, { label: "Tabela", value: "tabela" }, { label: "Lista", value: "lista", kind: "btn-primary" }]);
          if (f) escPDF(escData(), f);
        } else if (k === "full") {
          closeModal(w);
          S.edForce = true;
          try {
            openEditor(findOcc(it.id + "@" + it.date) ? it.id + "@" + it.date : it.id);
          } finally {
            S.edForce = false;
          }
        } else if (k === "del") {
          const r0 = escRowFor(cur.id);
          const rep0 = it && isRec(it) && !escIsRange(it);
          const ok = await ask("Excluir compromisso", rep0 ? `“${cur.title}” se repete. Excluir apenas ${o.occ ? "o dia " + fmtDW(o.occ) : "um dia"} ou todos os dias? Sai da agenda e do Itinerário pastoral.` : `Excluir “${cur.title}”? Ele sai da agenda${r0 ? " e do Itinerário pastoral" : ""}.`, rep0 ? [{ label: "Cancelar", value: false }, ...o.occ ? [{ label: "Apenas este", value: "one" }] : [], { label: "Excluir todos", value: true, kind: "btn-danger" }] : [{ label: "Cancelar", value: false }, { label: "Excluir", value: true, kind: "btn-danger" }]);
          if (!ok) return;
          if (ok === "one") {
            it.overrides = { ...it.overrides || {}, [o.occ]: { ...(it.overrides || {})[o.occ] || {}, deleted: true } };
            it.updatedAt = Date.now();
            Store.write(it.id);
            const dd = escData();
            const n0 = dd.rows.length;
            dd.rows = dd.rows.filter((y) => !(y.itemId === it.id && y.occ === o.occ));
            closeModal(w);
            if (dd.rows.length !== n0) escSave(dd);
            render();
            toast(`Excluído só o dia ${fmtD(o.occ)}. Os outros dias continuam.`);
            return;
          }
          escUnlinkRows(cur.id);
          if (it) delItem(it.id);
          else {
            S.travels.delete(tr.id);
            Store.write(tr.id);
          }
          closeModal(w);
          render();
          toast("Compromisso excluído da agenda" + (r0 ? " e do Itinerário pastoral." : "."));
        }
      });
      $("form", w).addEventListener("submit", (e) => {
        e.preventDefault();
        const err = $("#escf-err", w);
        let date = validY($("#escf-date", w).value);
        if ($("#escf-freq", w).value === "custom" && R.dates.length) date = R.dates[0];
        let end = validY($("#escf-end", w).value) || "";
        const acao = $("#escf-acao", w).value.trim().toLocaleUpperCase("pt-BR");
        const igreja = $("#escf-igreja", w).value.trim().toLocaleUpperCase("pt-BR");
        const freq = $("#escf-freq", w).value || "none";
        let until = validY(($("#escf-until", w) || {}).value) || "";
        const serie = $("#escf-serie", w).checked;
        const sn = Math.max(2, Math.min(60, Math.round(+$("#escf-sn", w).value || 0)));
        if (serie && freq === "none") return $("#escf-err", w).textContent = "Para uma série, escolha como repete (ex.: Toda semana, domingo).";
        if (serie) until = "";
        if (freq === "custom" && !R.dates.length) return $("#escf-err", w).textContent = "Escolha pelo menos um dia no calendário.";
        if (freq === "weekly" && !R.days.length) return $("#escf-err", w).textContent = "Marque pelo menos um dia da semana.";
        const catId = $("#escf-cat", w).value;
        const recAll = all && freq !== "none";
        const t1 = recAll ? "00:00" : validT($("#escf-t1", w).value), t2 = recAll ? "23:59" : validT($("#escf-t2", w).value);
        const notes = $("#escf-notes", w).value.trim();
        const rem = +$("#escf-rem", w).value || 0;
        const itin = $("#escf-itin", w).checked;
        if (!date) return err.textContent = "Informe a data.";
        if (end && end < date) return err.textContent = "A data final é antes da data inicial.";
        if (end === date) end = "";
        if (end && freq !== "none") return err.textContent = "Um compromisso de vários dias não se repete. Deixe “Até” vazio ou escolha “Não repete”.";
        if (until && until < date) return err.textContent = "“Repetir até” é antes da data.";
        if (serie && freq !== "custom") {
          const tmp = { date, recur: normRecur({ freq, days: R.days, dates: R.dates, until: "" }, date) };
          let k = 0, last = date;
          for (let d = date, n = 0; k < sn && n < 3000; d = addY(d, 1), n++) if (matches(tmp, d)) {
            k++;
            last = d;
          }
          until = last;
        }
        if (serie && freq === "custom" && R.dates.length < 2) return err.textContent = "Escolha pelo menos 2 dias no calendário para a série.";
        if (!acao && !igreja) return err.textContent = "Escreva a ação ou a igreja.";
        if (!all && !t1) return err.textContent = "Escolha o horário ou marque Dia inteiro.";
        const dm = (x) => x.slice(8) + "/" + x.slice(5, 7);
        const r = { tData: end ? `${dm(date)} a ${dm(end)}` : dm(date), tHora: all ? "DIA INTEIRO" : t1 + (t2 ? " às " + t2 : ""), tDia: end ? "" : ESC_DIA[dow(date)], tIgreja: igreja, tAcao: acao };
        const title = escTitle(r);
        const escI = { acao, igreja };
        // origem a ser removida (conversão de outro tipo ou troca hora/dia inteiro)
        let keepId = "";
        const oldItem = it || conv && conv.kind === "item" && conv.src;
        const oldTr = tr || conv && conv.kind === "travel" && conv.src;
        const oldId = (oldItem || oldTr || {}).id || "";
        const dd = escData();
        let rr = oldId ? dd.rows.find((y) => y.itemId === oldId || y.trId === oldId) : null;
        if (all && !recAll) {
          const base = oldTr ? { ...oldTr } : { id: "t_" + uid(), createdAt: Date.now() };
          const keepSlots = v.slots && date === v.date && (end || date) === (v.end || v.date);
          Object.assign(base, { title, date, start: keepSlots ? v.slots[0].start : "00:00", endDate: end || date, end: keepSlots ? v.slots[v.slots.length - 1].end : "23:59", notes, kind: "travel", rtype: oldTr ? v.rtype : "reservado", escala: true, esc: escI, updatedAt: Date.now() });
          if (keepSlots) base.slots = clone(v.slots);
          else delete base.slots;
          delete base.holiday;
          delete base.hday;
          S.travels.set(base.id, base);
          Store.write(base.id);
          if (oldItem) delItem(oldItem.id);
          keepId = base.id;
        } else {
          const cats = ST().categories || [];
          const c = cats.find((x) => x.id === "trabalho") || cats[0] || {};
          const x = oldItem ? clone(oldItem) : blankItem({ date, start: t1, end: t2 || fromMin(Math.min(1439, toMin(t1) + 60)) });
          Object.assign(x, { title, date, start: t1, end: t2 && t2 > t1 ? t2 : fromMin(Math.min(1439, toMin(t1) + 60)), notes, reminder: rem, escala: true, esc: escI, recur: end ? { freq: "daily", days: [], until: end } : freq === "none" ? { freq: "none", days: [], until: "" } : normRecur({ freq, days: R.days, dates: R.dates, until }, date), span: !!end, escRange: false, serie: serie && !end ? { n: freq === "custom" ? R.dates.length : sn } : null, overrides: oldItem && !end && freq === ((oldItem.recur || {}).freq || "none") && date === v.date ? oldItem.overrides || {} : {} });
          if (catId) x.category = catId;
          if (!oldItem) {
            x.category = catId || c.id || x.category;
            x.history = [{ at: Date.now(), text: "Criado pela Escala de pregação" }];
          } else x.history = [...x.history || [], { at: Date.now(), text: conv ? "Mudado para Escala de pregação" : "Editado na Escala de pregação" }];
          putItem(x);
          if (oldTr) {
            S.travels.delete(oldTr.id);
            Store.write(oldTr.id);
          }
          keepId = x.id;
        }
        // Itinerário pastoral: só compromissos da escala
        if (itin) {
          if (!rr) {
            const ty = end ? "evt" : dow(date) === 6 ? "sab" : dow(date) === 0 ? "dom" : dow(date) === 3 ? "qua" : "evt";
            rr = ty !== "evt" && dd.rows.find((y) => y.date === date && y.type === ty && !y.itemId && !y.trId && !y.end);
            if (!rr) {
              rr = escNewRow(ty, date, dd, { special: !!end });
              dd.rows.push(rr);
            }
          }
          Object.assign(rr, r, { date, end, note: notes, touched: true, itemId: all && !recAll ? "" : keepId, trId: all && !recAll ? keepId : "" });
          escSync(rr);
          dd.rows = escSort(dd.rows);
          S.escKeep = S.escKeep || new Set();
        } else if (rr) dd.rows = dd.rows.filter((y) => y !== rr);
        const xk = S.items.get(keepId) || S.travels.get(keepId);
        if (xk) {
          xk.noItin = !itin;
          Store.write(xk.id);
        }
        if (!itin) dd.rows = dd.rows.filter((y) => y.itemId !== keepId && y.trId !== keepId);
        else {
          const xi = S.items.get(keepId);
          if (xi && isRec(xi) && !escIsRange(xi)) dd.rows = dd.rows.filter((y) => y.itemId !== keepId);
          escSyncAgenda(dd, keepId);
        }
        closeModal(w);
        escSave(dd);
        render();
        toast(`${conv ? "Mudado para a Escala de pregação" : "Compromisso salvo"}${itin ? " · no Itinerário pastoral" : ""}.`);
      });
    }
  );
}
export function escRepairDates(d) {
  // linhas cujo dia da semana digitado não confere com a data guardada (ex.: 16/04 SEXTA-FEIRA guardada em 2026, que é quinta)
  let n = 0;
  for (const r of d.rows) {
    if (r.itemId || r.trId || r.end || r.freeDate) continue;
    const wd = escWd(r.tDia);
    if (wd < 0 || dow(r.date) === wd) continue;
    if (/\d{1,2}\s*[\/.\-]\s*\d{1,2}\s*[\/.\-]\s*\d{2,4}/.test(r.tData || "")) continue;
    const before = r.date;
    escSync(r);
    if (r.date !== before) n++;
  }
  if (n) d.rows = escSort(d.rows);
  return n;
}
export function openEscala() {
  try {
    const d0 = escData();
    const nfix = escRepairDates(d0);
    if (nfix) setTimeout(() => toast(`Itinerário: ${nfix} ${plural(nfix, "linha estava com o ano errado e foi corrigida", "linhas estavam com o ano errado e foram corrigidas")} (o dia da semana não conferia com a data).`), 400);
    if (nfix) {
      ensureSettings().escala = d0;
      Store.write("settings");
    }
  } catch (e) {
    console.warn(e);
  }
  showModal(
    `<div class="m-h"><span class="dot" style="--c:#1E3A8A;width:14px;height:14px"></span><h2>ITINERÁRIO PASTORAL · SANTO AMARO E JD. PRUDÊNCIA</h2><span class="sp" style="flex:1"></span><button type="button" class="btn btn-sm" data-esc-max title="Maximizar / restaurar a janela">⤢ Maximizar</button></div>
    <div class="m-b esc-body">${escBody(escData())}</div>
    <div class="m-f"><span class="muted small">Sábados: 4 no mês → 3 Santo Amaro (2 pregando + 1 só presença) e 1 Jd. Prudência · 5 no mês → 3 Santo Amaro e 2 Jd. Prudência. Domingos e quartas em blocos, sempre em igrejas opostas.</span><span class="sp"></span><button class="btn" data-close>Fechar</button></div>`,
    (w) => {
      const HP = [["Culto de domingo", "09:00 às 10:00"], ["Quarta", "20:00 às 21:00"], ["Sábado", "09:00 às 12:00"], ["O dia inteiro", "DIA INTEIRO"], ["Tarde", "14:00 às 16:00"], ["Tarde", "15:00 às 17:00"]];
      let hpop = null, hInp = null;
      const hClose = () => {
        if (hpop) hpop.remove();
        hpop = null;
        hInp = null;
      };
      const hOpen = (inp) => {
        if (S.readOnly) return;
        if (hInp === inp && hpop) return;
        hClose();
        hInp = inp;
        hpop = document.createElement("div");
        hpop.className = "esc-hpop";
        hpop.setAttribute("role", "listbox");
        hpop.innerHTML = HP.map(([l, v]) => `<button type="button" class="esc-hopt${escNorm(inp.value) === escNorm(v) ? " on" : ""}" data-hv="${esc(v)}"><b>${esc(v === "DIA INTEIRO" ? "O dia inteiro" : v.replace(" às ", " – "))}</b><span>${esc(v === "DIA INTEIRO" ? "sem horário marcado" : l)}</span></button>`).join("") + '<div class="esc-hnote">ou digite outro horário</div>';
        w.querySelector(".modal").appendChild(hpop);
        const rc = inp.getBoundingClientRect(), mr = (hpop.offsetParent || w.querySelector(".modal")).getBoundingClientRect();
        hpop.style.left = rc.left - mr.left + "px";
        const below = rc.bottom + 250 < innerHeight;
        hpop.style.top = (below ? rc.bottom - mr.top + 4 : rc.top - mr.top - hpop.offsetHeight - 4) + "px";
        hpop.addEventListener("mousedown", (e) => e.preventDefault());
        hpop.addEventListener("click", (e) => {
          const o = e.target.closest("[data-hv]");
          if (!o || !hInp) return;
          const el = hInp;
          el.value = o.dataset.hv;
          hClose();
          el.dispatchEvent(new Event("change", { bubbles: true }));
        });
      };
      // ---- seleção de várias linhas e apagar de uma vez
      S.escSel = S.escSel || /* @__PURE__ */ new Set();
      let lastSel = null;
      const visIds = () => [...w.querySelectorAll(".esc-wrap [data-esc-r]")].map((x) => x.dataset.escR);
      w.addEventListener("click", async (e) => {
        const t = e.target;
        const cb = t.closest && t.closest("[data-esc-sel]");
        if (cb) {
          e.stopPropagation();
          const id = cb.closest("[data-esc-r]").dataset.escR;
          const on = cb.checked;
          if (e.shiftKey && lastSel) {
            const ids = visIds();
            const a = ids.indexOf(lastSel), b = ids.indexOf(id);
            if (a >= 0 && b >= 0) ids.slice(Math.min(a, b), Math.max(a, b) + 1).forEach((x) => on ? S.escSel.add(x) : S.escSel.delete(x));
          } else on ? S.escSel.add(id) : S.escSel.delete(id);
          lastSel = id;
          redraw();
          return;
        }
        if (t.closest && t.closest("[data-esc-selall]")) {
          e.stopPropagation();
          const ids = visIds();
          if (t.checked) ids.forEach((x) => S.escSel.add(x));
          else ids.forEach((x) => S.escSel.delete(x));
          redraw();
          return;
        }
        if (t.closest && t.closest("[data-esc-selnone]")) {
          e.stopPropagation();
          S.escSel.clear();
          redraw();
          return;
        }
        if (t.closest && t.closest("[data-esc-seldel]")) {
          e.stopPropagation();
          const d0 = escData();
          const sel = d0.rows.filter((r) => S.escSel.has(r.id));
          if (!sel.length) return;
          const linked = sel.filter((r) => r.itemId && S.items.has(r.itemId) || r.trId && S.travels.has(r.trId));
          const opts = [{ label: "Cancelar", value: null }, { label: linked.length ? "Só do itinerário" : "Apagar", value: "linha", kind: linked.length ? "" : "btn-danger" }];
          if (linked.length) opts.push({ label: "Do itinerário e da agenda", value: "ambos", kind: "btn-danger" });
          const a = await ask("Apagar linhas", `Apagar ${sel.length} ${plural(sel.length, "linha", "linhas")} do Itinerário pastoral?${linked.length ? ` ${linked.length} ${plural(linked.length, "delas também está", "delas também estão")} na agenda: escolha se quer apagar de lá também (nos compromissos que se repetem, só aquele dia).` : ""} Dá para voltar com ↶ Desfazer.`, opts);
          if (!a) return;
          const ids = new Set(sel.map((r) => r.id));
          mut((d) => {
            d.rows = d.rows.filter((x) => !ids.has(x.id));
            if (a === "linha") d.skip = [...new Set([...d.skip || [], ...linked.map((r) => r.itemId ? "i|" + r.itemId + "|" + (r.occ || "") : "t|" + r.trId + "|")])];
          });
          if (a === "ambos") {
            for (const r of linked) {
              const it0 = r.itemId && S.items.get(r.itemId);
              if (it0 && r.occ && isRec(it0)) {
                it0.overrides = { ...it0.overrides || {}, [r.occ]: { ...(it0.overrides || {})[r.occ] || {}, deleted: true } };
                it0.updatedAt = Date.now();
                Store.write(it0.id);
              } else if (it0) delItem(it0.id);
              else if (r.trId && S.travels.has(r.trId)) {
                S.travels.delete(r.trId);
                Store.write(r.trId);
              }
            }
            render();
          }
          S.escSel.clear();
          redraw();
          toast(`${sel.length} ${plural(sel.length, "linha apagada", "linhas apagadas")}${a === "ambos" ? " do itinerário e da agenda" : ""}.`);
          return;
        }
      }, true);
      // ---- arrastar linhas para cima ou para baixo
      let drag = null;
      w.addEventListener("pointerdown", (e) => {
        const h = e.target.closest && e.target.closest("[data-esc-drag]");
        if (!h || e.button !== 0) return;
        const row = h.closest("[data-esc-r]");
        const wr = h.closest(".esc-wrap");
        if (!row || !wr) return;
        e.preventDefault();
        const line = document.createElement("div");
        line.className = "esc-dropline";
        wr.appendChild(line);
        row.classList.add("esc-dragging");
        drag = { id: row.dataset.escR, row, wr, line, target: null, after: false, y: e.clientY };
        try {
          h.setPointerCapture(e.pointerId);
        } catch {
        }
      });
      w.addEventListener("pointermove", (e) => {
        if (!drag) return;
        const { wr, line } = drag;
        const rc = wr.getBoundingClientRect();
        if (e.clientY < rc.top + 40) wr.scrollTop -= 14;
        else if (e.clientY > rc.bottom - 40) wr.scrollTop += 14;
        const els = [...wr.querySelectorAll("[data-esc-r]")];
        let best = null, after = false;
        for (const el of els) {
          const r = el.getBoundingClientRect();
          if (e.clientY < r.top + r.height / 2) {
            best = el;
            after = false;
            break;
          }
          best = el;
          after = true;
        }
        drag.target = best;
        drag.after = after;
        if (best) {
          const r = best.getBoundingClientRect();
          line.style.top = (after ? r.bottom : r.top) - rc.top + wr.scrollTop - 1 + "px";
          line.style.display = "block";
        }
      });
      const endDrag = () => {
        if (!drag) return;
        const { id, row, line, target, after } = drag;
        drag = null;
        line.remove();
        row.classList.remove("esc-dragging");
        if (!target || target.dataset.escR === id) return;
        const tid = target.dataset.escR;
        mut((d) => {
          d.rows.forEach((r, i) => {
            if (typeof r.ord !== "number") r.ord = (i + 1) * 1e3;
          });
          d.rows.sort((a, b) => a.ord - b.ord);
          const mv = d.rows.find((r) => r.id === id);
          const rest = d.rows.filter((r) => r.id !== id);
          const k = rest.findIndex((r) => r.id === tid);
          if (!mv || k < 0) return;
          const pos = after ? k + 1 : k;
          rest.splice(pos, 0, mv);
          rest.forEach((r, i) => r.ord = (i + 1) * 1e3);
          d.rows = rest;
        });
        setTimeout(() => focusRow(id, false), 30);
      };
      w.addEventListener("pointerup", endDrag);
      w.addEventListener("pointercancel", endDrag);
      let guard = null;
      w.addEventListener("pointerdown", (e) => {
        const wr = e.target.closest && e.target.closest(".esc-wrap");
        guard = wr && e.target.closest("input, textarea, select") ? { wr, y: wr.scrollTop, x: wr.scrollLeft, mb: w.querySelector(".m-b, .esc-body") && w.querySelector(".m-b, .esc-body").scrollTop, at: Date.now() } : null;
      }, true);
      const keepScroll = () => {
        if (!guard || Date.now() - guard.at > 900 || !guard.wr.isConnected) return;
        const g = guard;
        const fix = () => {
          if (Math.abs(g.wr.scrollTop - g.y) > 4) g.wr.scrollTop = g.y;
          if (Math.abs(g.wr.scrollLeft - g.x) > 4) g.wr.scrollLeft = g.x;
        };
        fix();
        requestAnimationFrame(fix);
        setTimeout(fix, 60);
        setTimeout(fix, 200);
      };
      w.addEventListener("focusin", (e) => {
        const t = e.target;
        keepScroll();
        if (t.matches && t.matches('[data-esc-t="tHora"]')) hOpen(t);
        else if (hpop && !(hpop.contains(t))) hClose();
      });
      w.addEventListener("click", (e) => {
        const t = e.target;
        if (t.matches && t.matches('[data-esc-t="tHora"]')) hOpen(t);
      }, true);
      w.addEventListener("focusout", (e) => {
        if (e.target === hInp) setTimeout(() => {
          if (hInp && document.activeElement !== hInp) hClose();
        }, 120);
      });
      w.addEventListener("keydown", (e) => {
        if (hpop && e.key === "Escape") {
          e.stopPropagation();
          hClose();
        }
      }, true);
      w.addEventListener("input", (e) => {
        if (e.target === hInp) hClose();
      });
      w.addEventListener("scroll", () => hClose(), true);
      if (S.escMax) {
        w.querySelector(".modal").classList.add("esc-max");
        const mb = w.querySelector("[data-esc-max]");
        if (mb) mb.textContent = "⤡ Restaurar";
      }
      const redraw = (d) => {
        const b = $(".esc-body", w);
        const wr = b.querySelector(".esc-wrap");
        const sy = wr ? wr.scrollTop : 0, sx = wr ? wr.scrollLeft : 0;
        b.innerHTML = escBody(d || escData());
        const wr2 = b.querySelector(".esc-wrap");
        if (wr2) {
          wr2.scrollTop = sy;
          wr2.scrollLeft = sx;
        }
      };
      const focusRow = (rid, scroll, focusDate) => {
        const row = w.querySelector(`[data-esc-r="${CSS.escape(rid)}"]`);
        if (!row) return;
        if (scroll) row.scrollIntoView({ block: "center", behavior: "smooth" });
        row.classList.remove("esc-flash");
        void row.offsetWidth;
        row.classList.add("esc-flash");
        if (focusDate) {
          const di = row.querySelector('[data-esc-f="date"]');
          if (di) di.focus();
        }
      };
      const mut = (fn, noRedraw) => {
        const d = escData();
        const before = JSON.stringify(d);
        fn(d);
        if (JSON.stringify(d) === before) return;
        S.escUndo = S.escUndo || [];
        S.escUndo.push(before);
        if (S.escUndo.length > 50) S.escUndo.shift();
        escSave(d);
        if (!noRedraw) redraw(d);
        else {
          const ub = $("[data-esc-undo]", w);
          if (ub) ub.disabled = false;
        }
      };
      const undo = () => {
        const prev = (S.escUndo || []).pop();
        if (!prev) {
          toast("Nada para desfazer.");
          return;
        }
        const d = JSON.parse(prev);
        escSave(d);
        redraw(escData());
        toast("Desfeito.");
      };
      const onKey = (e) => {
        if (!w.isConnected) {
          document.removeEventListener("keydown", onKey, true);
          return;
        }
        if (document.querySelectorAll(".overlay").length > 1 && !w.contains(e.target)) return;
        if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === "z" && !(e.target.matches && e.target.matches("input[type=text], input:not([type]), textarea"))) {
          e.preventDefault();
          e.stopImmediatePropagation();
          undo();
        }
      };
      document.addEventListener("keydown", onKey, true);
      w.addEventListener("click", async (e) => {
        const t = e.target;
        const tr = t.closest("[data-esc-r]");
        const rid = tr && tr.dataset.escR;
        if (t.closest("[data-esc-gen]")) {
          const d0 = escData();
          if (d0.rows.some((r) => r.type !== "evt" && r.status)) {
            const ok = await ask("Refazer a escala", "Refazer a escala de sábados, domingos e quartas? Eventos especiais, observações e aprovações das linhas que não mudarem são mantidos.", [{ label: "Cancelar", value: false }, { label: "Refazer", value: true, kind: "btn-primary" }]);
            if (!ok) return;
          }
          mut((d) => escGenerate(d));
          return;
        }
        const mx = t.closest("[data-esc-max]");
        if (mx) {
          const md = w.querySelector(".modal");
          const on = !md.classList.contains("esc-max");
          md.classList.toggle("esc-max", on);
          S.escMax = on;
          mx.textContent = on ? "⤡ Restaurar" : "⤢ Maximizar";
          try {
            if (on && !document.fullscreenElement && document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen();
            else if (!on && document.fullscreenElement) await document.exitFullscreen();
          } catch {
          }
          return;
        }
        const mtab = t.closest("[data-esc-mon]");
        if (mtab) {
          S.escMonth = mtab.dataset.escMon;
          redraw();
          const wr = w.querySelector(".esc-wrap");
          if (wr) wr.scrollTop = 0;
          const on = w.querySelector(".esc-tab.on");
          if (on) on.scrollIntoView({ block: "nearest", inline: "nearest" });
          return;
        }
        if (t.closest("[data-esc-bring]")) {
          let n0 = 0, n1 = 0, nOut = 0;
          mut((d) => {
            n0 = d.rows.length;
            escSyncAgenda(d);
            n1 = d.rows.length;
          });
          const nItems = [...S.items.values()].filter((x) => x.escala).length + [...S.travels.values()].filter((x) => x.escala).length;
          S.escMonth = "";
          redraw();
          toast(nItems ? n1 > n0 ? `${n1 - n0} ${plural(n1 - n0, "linha trazida", "linhas trazidas")} da Escala de pregação para o itinerário.` : "Tudo da Escala de pregação já está no itinerário." : "Não há compromissos da Escala de pregação na agenda.");
          return;
        }
        if (t.closest("[data-esc-special]")) {
          const r = await escSpecialForm(escData());
          if (!r) return;
          let ids = [];
          mut((d) => {
            const DIA = (x) => ESC_DIA[dow(x)];
            const dm = (x) => x.slice(8) + "/" + x.slice(5, 7);
            const mk = (date, end) => {
              const nr = { id: "er_" + uid(), type: "evt", kind: r.name, date, end: end || "", church: "", fn: "", start: "", endT: "", tm: "", note: "", status: "", extra: {}, touched: true, special: true };
              nr.tData = end ? `${dm(date)} a ${dm(end)}` : dm(date);
              nr.tHora = r.hora;
              nr.tDia = end ? `${DIA(date)} A ${DIA(end)}` : DIA(date);
              nr.tIgreja = r.igreja;
              nr.tAcao = [r.name, r.acao].filter(Boolean).join(" – ");
              escSync(nr);
              nr.kind = r.name;
              return nr;
            };
            if (r.each && r.end && r.end > r.start) {
              for (let x = r.start; x <= r.end; x = addY(x, 1)) {
                const nr = mk(x, "");
                ids.push(nr.id);
                d.rows.push(nr);
              }
            } else {
              const nr = mk(r.start, r.end > r.start ? r.end : "");
              ids.push(nr.id);
              d.rows.push(nr);
            }
            d.rows = escSort(d.rows);
            if (!ESC_EVT.includes(r.name) && !(d.kinds || []).includes(r.name)) d.kinds = [...d.kinds || [], r.name];
          });
          S.escKeep = S.escKeep || /* @__PURE__ */ new Set();
          ids.forEach((x) => S.escKeep.add(x));
          redraw();
          setTimeout(() => focusRow(ids[0], true), 40);
          toast(`“${r.name}” incluído na escala${ids.length > 1 ? ` (${ids.length} linhas)` : ""}.`);
          return;
        }
        if (t.closest("[data-esc-clear]")) {
          const d0 = escData();
          const n = d0.rows.length;
          if (!n) return;
          const linked = d0.rows.filter((r) => r.itemId && S.items.has(r.itemId) || r.trId && S.travels.has(r.trId));
          const opts = [{ label: "Cancelar", value: false }, { label: "Sim, limpar o itinerário", value: "esc", kind: "btn-danger" }];
          if (linked.length) opts.push({ label: `Limpar e tirar ${linked.length} da agenda`, value: "all", kind: "btn-danger" });
          const ok = await ask("Tem certeza?", `Você vai apagar TODAS as ${n} linhas do Itinerário pastoral.${linked.length ? ` ${linked.length} ${plural(linked.length, "linha já foi transferida", "linhas já foram transferidas")} para a agenda: escolha se quer tirar também da agenda ou deixar lá.` : ""} O itinerário apagado pode voltar com ↶ Desfazer enquanto esta janela estiver aberta.`, opts);
          if (!ok) return;
          S.escMonth = "";
          S.escKeep = new Set();
          mut((d) => d.rows = []);
          if (ok === "all") linked.forEach((r) => {
            if (r.itemId && S.items.has(r.itemId)) delItem(r.itemId);
            if (r.trId && S.travels.has(r.trId)) {
              S.travels.delete(r.trId);
              Store.write(r.trId);
            }
          });
          render();
          toast(`Itinerário limpo · ${n} ${plural(n, "linha apagada", "linhas apagadas")}.`);
          return;
        }
        if (t.closest("[data-esc-dedup]")) {
          const d0 = escData();
          const groups = escDupGroups(d0.rows);
          const nDel = groups.reduce((n, g) => n + g.length - 1, 0);
          const ok = await ask("Remover repetidas", `Há ${groups.length} ${plural(groups.length, "data repetida", "datas repetidas")}. Em cada uma fica só uma linha (a aprovada ✓, ou a que você editou, ou a primeira) e ${nDel} ${plural(nDel, "linha sai", "linhas saem")}. Dá para desfazer depois.`, [{ label: "Cancelar", value: false }, { label: "Remover", value: true, kind: "btn-primary" }]);
          if (!ok) return;
          const score = (r) => (r.status === "ok" ? 4 : 0) + (r.touched ? 2 : 0) + (r.itemId || r.trId ? 1 : 0);
          const drop = /* @__PURE__ */ new Set();
          groups.forEach((g) => {
            const keep = g.slice().sort((a, b) => score(b) - score(a))[0];
            g.forEach((r) => r !== keep && drop.add(r.id));
          });
          const dropRows = d0.rows.filter((r) => drop.has(r.id));
          dropRows.forEach((r) => {
            if (r.itemId && S.items.has(r.itemId)) delItem(r.itemId);
            if (r.trId && S.travels.has(r.trId)) {
              S.travels.delete(r.trId);
              Store.write(r.trId);
            }
          });
          mut((d) => d.rows = d.rows.filter((r) => !drop.has(r.id)));
          toast(`${drop.size} ${plural(drop.size, "linha repetida removida", "linhas repetidas removidas")}.`);
          return;
        }
        if (t.closest("[data-esc-newrow]") || t.closest("[data-esc-below]") && rid) {
          const d0 = escData();
          const src0 = rid && t.closest("[data-esc-below]") ? d0.rows.find((x) => x.id === rid) : null;
          const last = d0.rows[d0.rows.length - 1];
          const def = src0 ? src0.date : S.escMonth ? S.escMonth + "-01" : last ? last.date : d0.start + "-01";
          const dt = await askDate("Nova linha", "Em qual data a linha deve entrar?", def);
          if (!dt) return;
          let nid = null;
          mut((d) => {
            const g = dow(dt);
            let ty = g === 6 ? "sab" : g === 0 ? "dom" : g === 3 ? "qua" : "evt";
            if (ty !== "evt" && d.rows.some((x) => x.date === dt && x.type === ty)) ty = "evt";
            const nr = { id: "er_" + uid(), type: ty, kind: "", date: dt, end: "", church: "", fn: "", start: "", endT: "", tm: "none", note: "", status: "", extra: {}, touched: true, tData: dt.slice(8) + "/" + dt.slice(5, 7), tHora: "", tDia: ESC_DIA[g], tIgreja: "", tAcao: "" };
            nid = nr.id;
            d.rows.push(nr);
            d.rows = escSort(d.rows);
          });
          S.escKeep = S.escKeep || /* @__PURE__ */ new Set();
          if (nid) S.escKeep.add(nid);
          if (S.escMonth && S.escMonth !== dt.slice(0, 7)) S.escMonth = dt.slice(0, 7);
          S.escView = "tabela";
          redraw();
          setTimeout(() => {
            focusRow(nid, true);
            w.querySelector(`[data-esc-r="${CSS.escape(nid)}"] [data-esc-t="tHora"]`)?.focus();
          }, 30);
          return;
        }
        if (t.closest("[data-esc-copy]")) {
          const d0 = escData();
          const f0 = S.escF || "todos";
          const rr = d0.rows.filter((r) => f0 === "todos" || r.type === f0 || f0 === "pend" && r.status !== "ok");
          const head = [...ESC_TF.map((x) => x[1]), ...d0.cols.map((c) => c.name)];
          const tsv = [head, ...rr.map((r) => [...ESC_TF.map(([k]) => r[k] || ""), ...d0.cols.map((c) => r.extra && r.extra[c.id] || "")])].map((x) => x.map((v) => String(v).replace(/[\t\n]+/g, " ")).join("\t")).join("\n");
          const html = `<table border="1" cellspacing="0" cellpadding="4">${[head, ...rr.map((r) => [...ESC_TF.map(([k]) => r[k] || ""), ...d0.cols.map((c) => r.extra && r.extra[c.id] || "")])].map((x, i) => `<tr>${x.map((v) => i ? `<td>${esc(v)}</td>` : `<th>${esc(v)}</th>`).join("")}</tr>`).join("")}</table>`;
          try {
            if (window.ClipboardItem && navigator.clipboard.write) await navigator.clipboard.write([new ClipboardItem({ "text/plain": new Blob([tsv], { type: "text/plain" }), "text/html": new Blob([html], { type: "text/html" }) })]);
            else await navigator.clipboard.writeText(tsv);
            toast(`Tabela copiada (${rr.length} ${plural(rr.length, "linha", "linhas")}). É só colar no Excel, Word ou Pages.`);
          } catch {
            const ta = document.createElement("textarea");
            ta.value = tsv;
            document.body.appendChild(ta);
            ta.select();
            document.execCommand("copy");
            ta.remove();
            toast("Tabela copiada.");
          }
          return;
        }
        if (t.closest("[data-esc-undo]")) {
          undo();
          return;
        }
        const vw = t.closest("[data-esc-view]");
        if (vw) {
          S.escView = vw.dataset.escView;
          redraw();
          return;
        }
        const ed = t.closest("[data-esc-edit]");
        if (ed && rid) {
          S.escView = "tabela";
          redraw();
          const row = w.querySelector(`.esc-t [data-esc-r="${CSS.escape(rid)}"]`);
          if (row) {
            row.scrollIntoView({ block: "center" });
            row.classList.add("esc-flash");
            setTimeout(() => row.classList.remove("esc-flash"), 1600);
          }
          return;
        }
        const fl = t.closest("[data-esc-flt]");
        if (fl) {
          S.escKeep = /* @__PURE__ */ new Set();
          S.escF = fl.dataset.escFlt;
          redraw();
          return;
        }
        const tmb = t.closest("[data-esc-tm]");
        if (tmb && rid) {
          mut((d) => {
            const r = d.rows.find((x) => x.id === rid);
            if (!r) return;
            r.tm = tmb.dataset.escTm;
            r.touched = true;
            if (r.status === "ok") r.status = "";
          });
          return;
        }
        const st = t.closest("[data-esc-st]");
        if (st && rid) {
          mut((d) => {
            const r = d.rows.find((x) => x.id === rid);
            if (r) r.status = r.status === st.dataset.escSt ? "" : st.dataset.escSt;
          });
          return;
        }
        const okm = t.closest("[data-esc-okm]");
        if (okm) {
          mut((d) => d.rows.forEach((r) => r.date.slice(0, 7) === okm.dataset.escOkm && r.status !== "nao" && (r.status = "ok")));
          return;
        }
        if (t.closest("[data-esc-delno]")) {
          const d0 = escData();
          const no = d0.rows.filter((r) => r.status === "nao");
          const ok = await ask("Eliminar linhas", `Eliminar as ${no.length} ${plural(no.length, "linha marcada", "linhas marcadas")} com ✗?${no.some((r) => r.itemId && S.items.has(r.itemId)) ? " Os compromissos dessas linhas que já estavam na agenda também serão apagados." : ""}`, [{ label: "Cancelar", value: false }, { label: "Eliminar", value: true, kind: "btn-danger" }]);
          if (!ok) return;
          no.forEach((r) => {
            if (r.itemId && S.items.has(r.itemId)) delItem(r.itemId);
            if (r.trId && S.travels.has(r.trId)) {
              S.travels.delete(r.trId);
              Store.write(r.trId);
            }
          });
          mut((d) => d.rows = d.rows.filter((r) => r.status !== "nao"));
          return;
        }
        if (t.closest("[data-esc-okall]")) {
          mut((d) => d.rows.forEach((r) => r.status !== "nao" && (r.status = "ok")));
          return;
        }
        if (t.closest("[data-esc-del]") && rid) {
          const d0 = escData();
          const r0 = d0.rows.find((x) => x.id === rid);
          if (r0) {
            let lk = r0.itemId && S.items.has(r0.itemId) ? { k: "i", id: r0.itemId } : r0.trId && S.travels.has(r0.trId) ? { k: "t", id: r0.trId } : null;
            if (!lk) {
              const tt = escTitle(r0);
              const m = [...S.items.values()].find((x) => x.escala && x.date === r0.date && x.title === tt);
              if (m) lk = { k: "i", id: m.id };
            }
            if (lk) {
              const it0 = lk.k === "i" ? S.items.get(lk.id) : null;
              const one = !!(it0 && r0.occ && isRec(it0));
              const a = await ask("Apagar", `“${escTitle(r0)}” (${fmtDW(r0.date)}) também está na agenda. Apagar do Itinerário pastoral e da agenda?${one ? " Só este dia é apagado; os outros dias que se repetem continuam." : ""}`, [{ label: "Cancelar", value: null }, { label: "Só do itinerário", value: "linha" }, { label: "Do itinerário e da agenda", value: "ambos", kind: "btn-danger" }]);
              if (!a) return;
              if (a === "linha") {
                const key = lk.k === "i" ? "i|" + lk.id + "|" + (r0.occ || "") : "t|" + lk.id + "|";
                mut((d) => {
                  d.rows = d.rows.filter((x) => x.id !== rid);
                  d.skip = [...new Set([...d.skip || [], key])];
                });
                return;
              }
              if (a === "ambos") {
                mut((d) => d.rows = d.rows.filter((x) => x.id !== rid));
                if (one) {
                  it0.overrides = { ...it0.overrides || {}, [r0.occ]: { ...(it0.overrides || {})[r0.occ] || {}, deleted: true } };
                  it0.updatedAt = Date.now();
                  Store.write(it0.id);
                } else if (lk.k === "i") delItem(lk.id);
                else {
                  S.travels.delete(lk.id);
                  Store.write(lk.id);
                }
                render();
                return;
              }
            }
          }
          mut((d) => d.rows = d.rows.filter((x) => x.id !== rid));
          return;
        }
        const ac = t.closest("[data-esc-addcol]");
        if (ac) {
          const name = ((await askText("Nova coluna", "Nome da coluna", "")) || "").trim();
          if (!name) return;
          mut((d) => {
            const pos = ac.dataset.escAddcol === "end" ? d.cols.length : +ac.dataset.escAddcol + 1;
            d.cols.splice(pos, 0, { id: "ec_" + uid(), name });
          });
          return;
        }
        const dc = t.closest("[data-esc-delcol]");
        if (dc) {
          const d0 = escData();
          const col = d0.cols[+dc.dataset.escDelcol];
          const ok = await ask("Apagar coluna", `Apagar a coluna “${col ? col.name : ""}” e o que foi escrito nela?`, [{ label: "Cancelar", value: false }, { label: "Apagar", value: true, kind: "btn-danger" }]);
          if (!ok) return;
          mut((d) => d.cols.splice(+dc.dataset.escDelcol, 1));
          return;
        }
        if (t.closest("[data-esc-pdf]")) {
          const fmt = await ask("Relatório PDF", "Em qual formato?", [{ label: "Cancelar", value: null }, { label: "Tabela", value: "tabela" }, { label: "Lista (como o modelo de 2018)", value: "lista", kind: "btn-primary" }]);
          if (fmt) escPDF(escData(), fmt);
          return;
        }
        if (t.closest("[data-esc-xfer]")) {
          escTransfer(escData(), w);
        }
      });
      w.addEventListener("paste", (e) => {
        const t = e.target;
        if (!t.matches || !t.matches("[data-esc-t], [data-esc-x]")) return;
        const txt = (e.clipboardData || window.clipboardData).getData("text");
        if (!txt || !/[\t\n]/.test(txt.replace(/\n+$/, ""))) return;
        e.preventDefault();
        const lines = txt.replace(/\r/g, "").replace(/\n+$/, "").split("\n").map((l) => l.split("\t"));
        const d0 = escData();
        const keys = [...ESC_TF.map((x) => "t:" + x[0]), ...d0.cols.map((c) => "x:" + c.id)];
        const k0 = keys.indexOf(t.dataset.escT ? "t:" + t.dataset.escT : "x:" + t.dataset.escX);
        const vis = [...w.querySelectorAll(".esc-t [data-esc-r]")].map((x) => x.dataset.escR);
        const startRid = t.closest("[data-esc-r]").dataset.escR;
        let ri = vis.indexOf(startRid);
        let added = 0;
        mut((d) => {
          lines.forEach((cells, li) => {
            let r = d.rows.find((x) => x.id === vis[ri + li]);
            if (!r) {
              const last = d.rows[d.rows.length - 1];
              r = { id: "er_" + uid(), type: "evt", kind: "", date: last ? last.date : d.start + "-01", end: "", church: "", fn: "", start: "", endT: "", tm: "none", note: "", status: "", extra: {}, tData: "", tHora: "", tDia: "", tIgreja: "", tAcao: "" };
              d.rows.push(r);
              added++;
            }
            cells.forEach((v, ci) => {
              const k = keys[k0 + ci];
              if (!k) return;
              if (k.startsWith("t:")) r[k.slice(2)] = v.trim();
              else r.extra = { ...r.extra || {}, [k.slice(2)]: v.trim() };
            });
            escSync(r);
            r.touched = true;
            if (r.status === "ok") r.status = "";
          });
          d.rows = escSort(d.rows);
        });
        toast(`Colado: ${lines.length} ${plural(lines.length, "linha", "linhas")}${added ? ` (${added} ${plural(added, "nova", "novas")})` : ""}.`);
      });
      w.addEventListener("input", (e) => {
        const t = e.target;
        if (!t.matches || !t.matches("[data-esc-q]")) return;
        S.escQ = t.value;
        const pos = t.selectionStart;
        redraw();
        const n = w.querySelector("[data-esc-q]");
        if (n) {
          n.focus();
          try {
            n.setSelectionRange(pos, pos);
          } catch {
          }
        }
        const wr = w.querySelector(".esc-wrap");
        if (wr) wr.scrollTop = 0;
      });
      w.addEventListener("change", async (e) => {
        const t = e.target;
        if (t.matches("[data-esc-sel], [data-esc-selall], [data-esc-q]")) return;
        if (t.matches("[data-esc-addev]")) {
          let kind = t.value;
          if (!kind) return;
          if (kind === "__new") {
            t.value = "";
            kind = ((await askText("Novo evento", "Nome do evento", "")) || "").trim();
            if (!kind) return;
            escRemember(kind);
          }
          let newId = null;
          mut((d) => {
            const date = d.start + "-01";
            const nr = escNewRow("evt", date, d, { kind, church: "AMB", end: kind === "Semana de Oração" ? addY(date, 7) : "", touched: true });
            newId = nr.id;
            d.rows.push(nr);
            d.rows = escSort(d.rows);
          });
          S.escKeep = S.escKeep || /* @__PURE__ */ new Set();
          if (newId) {
            S.escKeep.add(newId);
            S.escView = "tabela";
            redraw();
            setTimeout(() => focusRow(newId, true, true), 30);
          }
          S.escF = S.escF === "evt" || S.escF === "todos" || !S.escF ? S.escF : "todos";
          toast(`“${kind}” adicionado. Escolha a data dele.`);
          return;
        }
        const cfg = t.closest("[data-esc-c]");
        if (cfg) {
          mut((d) => {
            const k = cfg.dataset.escC;
            d[k] = k === "months" || k === "seq" ? +t.value : t.value;
          }, true);
          if (cfg.dataset.escC === "intro" || cfg.dataset.escC === "sign") toast("Carta salva.");
          return;
        }
        const cn = t.closest("[data-esc-cn]");
        if (cn) {
          mut((d) => {
            const c = d.cols[+cn.dataset.escCn];
            if (c && t.value.trim()) c.name = t.value.trim();
          });
          return;
        }
        const tr = t.closest("[data-esc-r]");
        if (!tr) return;
        const rid = tr.dataset.escR;
        if (t.dataset.escT) {
          S.escKeep = S.escKeep || /* @__PURE__ */ new Set();
          S.escKeep.add(rid);
          mut((d) => {
            const r = d.rows.find((x) => x.id === rid);
            if (!r) return;
            r[t.dataset.escT] = t.value;
            // a coluna Data é texto livre: não muda a data guardada nem a ordem das linhas
            if (t.dataset.escT === "tData") r.freeDate = true;
            escSync(r);
            r.touched = true;
            if (r.status === "ok") r.status = "";
          }, true);
          {
            const trn = w.querySelector(`.esc-t [data-esc-r="${CSS.escape(rid)}"]`);
            if (trn) trn.classList.add("is-touched");
          }
          return;
        }
        S.escKeep = S.escKeep || /* @__PURE__ */ new Set();
        S.escKeep.add(rid);
        setTimeout(() => focusRow(rid, t.dataset.escF === "date"), 30);
        if (t.dataset.escF === "church" && t.value === "__new") {
          const nm = ((await askText("Escrever outra", "Igreja ou local (ex.: Associação Paulistana, Igreja Central, Online)", "")) || "").trim();
          if (!nm) {
            redraw();
            return;
          }
          const d1 = escData();
          if (!ESC_CH[nm] && !d1.chs.includes(nm)) {
            d1.chs.push(nm);
            escSave(d1);
          }
          mut((d) => {
            const r = d.rows.find((x) => x.id === rid);
            if (!r) return;
            r.church = nm;
            r.touched = true;
            if (r.status === "ok") r.status = "";
          });
          return;
        }
        if (t.dataset.escF === "fn" && t.value === "__new") {
          const nm = ((await askText("Escrever outra coisa", "Texto (ex.: Batizar, Ordenar diáconos, Visitar classe)", "")) || "").trim();
          if (!nm) {
            redraw();
            return;
          }
          const d1 = escData();
          if (!(nm in ESC_FN) && !d1.fns.includes(nm)) {
            d1.fns.push(nm);
            escSave(d1);
          }
          mut((d) => {
            const r = d.rows.find((x) => x.id === rid);
            if (!r) return;
            r.fn = nm;
            r.touched = true;
            if (r.status === "ok") r.status = "";
          });
          return;
        }
        if (t.dataset.escF === "type" && t.value === "__new") {
          const nm = ((await askText("Novo evento", "Nome do evento", "")) || "").trim();
          if (!nm) {
            redraw();
            return;
          }
          escRemember(nm);
          mut((d) => {
            const r = d.rows.find((x) => x.id === rid);
            if (!r) return;
            r.type = "evt";
            r.kind = nm;
            r.touched = true;
            if (r.status === "ok") r.status = "";
          });
          return;
        }
        mut((d) => {
          const r = d.rows.find((x) => x.id === rid);
          if (!r) return;
          if (t.dataset.escX) {
            r.extra = { ...r.extra || {}, [t.dataset.escX]: t.value };
            return;
          }
          const f = t.dataset.escF;
          if (f === "type") {
            if (t.value.startsWith("evt:")) {
              r.type = "evt";
              r.kind = t.value.slice(4);
            } else {
              r.type = t.value;
              r.kind = "";
              if (!r.fn) r.fn = "pregar";
            }
          } else if (f === "date") {
            if (validY(t.value)) r.date = t.value;
            d.rows = escSort(d.rows);
          } else if (f) r[f] = t.value;
          if (f !== "note") r.status = r.status === "ok" ? "" : r.status;
          r.touched = true;
        }, t.dataset.escF === "note" || !!t.dataset.escX);
      });
    },
    { cls: "xl" }
  );
}
export function ideiasList() {
  return Array.isArray(ST().ideias) ? ST().ideias : [];
}
export function saveIdeias(arr) {
  ensureSettings().ideias = arr;
  saveSettings();
}
export function fmtStamp(ms) {
  const d = new Date(ms);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} às ${pad(d.getHours())}h${pad(d.getMinutes())}`;
}
export function ideiasBody() {
  const arr = ideiasList().slice().sort((a, b) => b.at - a.at);
  const ro = S.readOnly;
  return `${ro ? "" : `<div class="id-new"><textarea class="inp" id="id-txt" rows="3" placeholder="Escreva aqui uma ideia de melhoria para as próximas versões…"></textarea><button type="button" class="btn btn-primary btn-sm" data-id-add>Anotar</button></div>`}
    <div class="id-count muted small">${arr.length ? `${arr.length} ${plural(arr.length, "anotação", "anotações")} · ${arr.filter((x) => x.done).length} já ${plural(arr.filter((x) => x.done).length, "feita", "feitas")}` : "Nenhuma anotação ainda."}</div>
    <div class="id-list">${arr.map((x) => `<div class="id-item${x.done ? " is-done" : ""}" data-id="${esc(x.id)}"><div class="id-meta"><span class="num">${fmtStamp(x.at)}</span>${x.edited ? `<span class="muted"> · editada em ${fmtStamp(x.edited)}</span>` : ""}${ro ? "" : `<span class="sp"></span><label class="id-done"><input type="checkbox" data-id-done ${x.done ? "checked" : ""}> Feita</label><button type="button" class="sh" data-id-del title="Apagar anotação" aria-label="Apagar anotação">✕</button>`}</div><textarea class="inp id-t" data-id-t rows="${Math.min(10, Math.max(2, String(x.txt).split("\n").length + Math.floor(String(x.txt).length / 90)))}" ${ro ? "readonly" : ""}>${esc(x.txt)}</textarea></div>`).join("")}</div>`;
}
{
  const inl = (e) => e.target.closest && e.target.closest(".id-inline");
  const addInl = (root) => {
    const ta = root.querySelector("#id-txt");
    const v = ta && ta.value.trim();
    if (!v) return;
    saveIdeias([...ideiasList(), { id: "id" + Date.now().toString(36), at: Date.now(), txt: v, done: false }]);
    toast("Anotação guardada.");
    setTimeout(() => document.querySelector(".id-inline #id-txt")?.focus(), 30);
  };
  document.addEventListener("click", (e) => {
    const root = inl(e);
    if (!root) return;
    if (e.target.closest("[data-id-add]")) return addInl(root);
    const del = e.target.closest("[data-id-del]");
    if (del) saveIdeias(ideiasList().filter((x) => x.id !== del.closest(".id-item").dataset.id));
  });
  document.addEventListener("keydown", (e) => {
    const root = inl(e);
    if (root && e.target.id === "id-txt" && e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      addInl(root);
    }
  });
  document.addEventListener("input", (e) => {
    if (inl(e) && e.target.matches(".id-t")) {
      e.target.style.height = "auto";
      e.target.style.height = Math.min(260, e.target.scrollHeight + 2) + "px";
    }
  });
  document.addEventListener("change", (e) => {
    if (!inl(e)) return;
    e.stopPropagation();
    const item = e.target.closest(".id-item");
    if (!item) return;
    const arr = ideiasList().map((x) => ({ ...x }));
    const x = arr.find((y) => y.id === item.dataset.id);
    if (!x) return;
    if (e.target.matches("[data-id-done]")) x.done = e.target.checked;
    else if (e.target.matches("[data-id-t]")) {
      const v = e.target.value.trim();
      if (!v || v === x.txt) return;
      x.txt = v;
      x.edited = Date.now();
    }
    saveIdeias(arr);
  }, true);
}
export function openIdeias() {
  showModal(
    `<div class="m-h"><span class="dot" style="--c:#F59E0B;width:14px;height:14px"></span><h2>ANOTAÇÕES PARA MELHORA DESTE APLICATIVO</h2></div>
    <div class="m-b id-body">${ideiasBody()}</div>
    <div class="m-f"><span class="muted small">As ideias ficam guardadas junto com a agenda e vão na cópia de segurança.</span><span class="sp"></span><button class="btn" data-close>Fechar</button></div>`,
    (w) => {
      const refresh = () => {
        $(".id-body", w).innerHTML = ideiasBody();
        w.querySelectorAll(".id-t").forEach(autoH);
      };
      const autoH = (t) => {
        t.style.height = "auto";
        t.style.height = Math.min(260, t.scrollHeight + 2) + "px";
      };
      w.querySelectorAll(".id-t").forEach(autoH);
      const add = () => {
        const ta = $("#id-txt", w);
        const v = ta && ta.value.trim();
        if (!v) return;
        saveIdeias([...ideiasList(), { id: "id" + Date.now().toString(36), at: Date.now(), txt: v, done: false }]);
        refresh();
        $("#id-txt", w)?.focus();
        toast("Anotação guardada.");
      };
      w.addEventListener("click", (e) => {
        if (e.target.closest("[data-id-add]")) return add();
        const del = e.target.closest("[data-id-del]");
        if (del) {
          const id = del.closest(".id-item").dataset.id;
          saveIdeias(ideiasList().filter((x) => x.id !== id));
          refresh();
        }
      });
      w.addEventListener("keydown", (e) => {
        if (e.target.id === "id-txt" && e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
          e.preventDefault();
          add();
        }
      });
      w.addEventListener("input", (e) => {
        if (e.target.matches(".id-t")) autoH(e.target);
      });
      w.addEventListener("change", (e) => {
        const item = e.target.closest(".id-item");
        if (!item) return;
        const id = item.dataset.id;
        const arr = ideiasList().map((x) => ({ ...x }));
        const x = arr.find((y) => y.id === id);
        if (!x) return;
        if (e.target.matches("[data-id-done]")) x.done = e.target.checked;
        else if (e.target.matches("[data-id-t]")) {
          const v = e.target.value.trim();
          if (!v || v === x.txt) return;
          x.txt = v;
          x.edited = Date.now();
        }
        saveIdeias(arr);
        refresh();
      });
      setTimeout(() => $("#id-txt", w)?.focus(), 60);
    },
    { cls: "md" }
  );
}
export let PRAYER_KEY = "agenda-prayer-v1";
export let PRAYER_ROWS = 15;
export let PRAYER_RED = "#EF4444";
export function ensurePrayerItem() {
  if (S.readOnly) return;
  const t = todayY();
  for (const it of S.items.values()) if (it.prayer) {
    if (S.hidden && S.hidden.has(it.category)) S.hidden.delete(it.category);
    const r = it.recur || {};
    const ovT = it.overrides && it.overrides[t];
    const needRed = !it.redV1;
    if (r.freq === "daily" && !r.until && it.date <= t && !(ovT && ovT.deleted) && !needRed) return;
    const fx = clone(it);
    if (needRed) {
      fx.color = PRAYER_RED;
      fx.redV1 = true;
    }
    fx.recur = { ...r, freq: "daily", until: "" };
    if (fx.date > t) fx.date = t;
    if (ovT && ovT.deleted) {
      fx.overrides = { ...fx.overrides };
      delete fx.overrides[t];
    }
    putItem(fx);
    return;
  }
  const cats = ST().categories || [];
  const c = cats.find((x) => x.id === "espiritual") || cats[0] || {};
  const it = blankItem({ date: todayY(), start: "05:00", end: "05:15", title: "AGENDA DE ORAÇÃO", recur: { freq: "daily", days: [], until: "" } });
  Object.assign(it, { prayer: true, prayers: {}, category: c.id || "", reminder: 0, autoResched: false, priority: "alta", color: PRAYER_RED, redV1: true });
  it.history = [{ at: Date.now(), text: "Agenda de oração criada" }];
  putItem(it);
  try {
    localStorage.setItem(PRAYER_KEY, "1");
  } catch {
  }
}
export let PRAYER_SEED_KEY = "agenda-prayer-seed-2027-v2";
export let PRAYER_SEED_NAMES = ["ROBERTA DE NEGREIROS SILVA DANTAS", "GISZANDRA SILVIA MIRANDA", "PRISCILLA CHERYL MAKAWETSKAS SILVA", "ALCIDES FERREIRA CABRAL", "ROSANETE RODRIGUES DOS REIS", "GLENDA POTJE GERALDO", "MARLY JUSTINIANA DOS ANJOS", "ISABELLA ALVES BARG", "AMANDA GOMES ARCANJO", "NELSON ANTONIO CORREIA", "SAMUEL BARRA LOPES", "GABRIEL PEREIRA FONSECA", "IRACI ALVES PONTES", "ELIANA CARDEAL DE OLIVEIRA KANEGUSUKE", "LEVI HENRIQUE MIRANDA DOS SANTOS", "NILDA GERALDO", "MARILDA AMARAL FREITAS", "BENEDITO LAMEIRA MOREIRA", "ANDREIA DA CONCEICAO ANDRE", "LUZANIRA ALVES DA SILVA", "JOANA MARIA DOS SANTOS", "ROSA AMELIA DE ALBUQUERQUE SANTOS", "JOAO CARLOS BELLA JUNIOR", "KATIANE MARIA DE JESUS", "ALINE WESLEY TEIXEIRA DE OLIVEIRA", "PAULO HENRIQUE DO ESPIRITO SANTO", "EDINELIA RIBEIRO PRATES", "CLAILDES LINDOSO PEREIRA ALMEIDA", "TEO CARVALHO", "BEATRIZ SALLES SIQUEIRA", "RITA NICOLLY OLIVEIRA SILVA", "PEDRO HENRIQUE DE LIMA SIMOES MAGRO", "FATIMA RESENDE DO NASCIMENTO", "RAQUEL TEREZA FERRAZZO", "DJANIRA ERMINIA DE SOUZA", "ESTER FERNANDES PEREIRA SAMPAIO", "ALEX SANDRA MARIA DE LIMA", "EDSON DOS ANJOS", "IZABEL PEREIRA DE ARAUJO", "ROSE DANIELI FERREIRA CONTENTE", "JULIA BORGES DA SILVA", "HIAGO GOMES DE FREITAS", "GEAN CARLOS MONTE SANTOS", "PAULINO MATIAS BARACHA", "MATHEUS UZAU LUCENA DA SILVA", "KARINA HUSSEIN NASSER", "REBECA OLIVEIRA DE BRITO", "BRUNO SALLES SIQUEIRA", "ELIANA APARECIDA PONTES", "MARIA PEREIRA NOVA", "ALEXANDRE ANTONIO DE SOUZA LEÃO", "RENATO PEREIRA ARAUJO", "HENRIQUE ESTEVES RAMOS", "FRANCISCA BARROS DA COSTA AMORIM", "EVELYN ROCHA DE PADUA", "ZITA ALVES DA SILVA", "CLAUDETE NAZARE PEREIRA DA CONCEICAO", "RODRIGO JOSE GARANHANI", "FELIPE RICARDO BARBOSA BEZERRA", "ANA HELENA DE JESUS MIRANDA", "ANA CLAUDIA SANTOS GOMES", "IVANI OLIVEIRA FERRARI", "RISEUDA HENRIQUE DA SILVA", "JOSE ROMILDO BATISTA", "ANTONIO CARLITO DOS SANTOS RANGEL", "EVELYN ZUMEIG QUEIROS SANTOS", "MICAEL CONCEIÇÃO TEIXEIRA", "ANA PAULA OLIVEIRA AZEVEDO", "JUSTINA SCANDIUSS DA SILVA", "THIAGO DA SILVA MONTEIRO", "GISELY MARTINS GOMES PADILHA", "BARBARA IVANIA RANGEL PRAZERES", "WALQUER SILVA LIMA", "LARISSA CRISTINE MIRANDA DOS SANTOS", "ROSELI MARIA RIBEIRO AGUIAR", "MARIA DO CARMO GOMES DE OLIVEIRA", "DAVID ALISSON HONÓRIO BRITO", "CLAUDIO DE JESUS GOMES", "FRANCIS NETTO DE SÁ", "VICTOR NUNES GARABELLI", "MATHEUS HENRIQUE DE ABREU MESSIAS", "MARIA MATOS SOUSA", "FRANCISCO HUMBERTO BARG DA SILVA", "MAYARA MELLISSA RINALDI BALIZA", "ERIC HENRIQUE DOS REIS BORBA", "VALDEMIRO EDVALDO DA SILVA", "NAIR DE SOUZA CORDEIRO", "GABRIELA COSTA DE AMORIM MESSIAS", "MATHEUS FELIPE MARINHO BANDEIRA SANTOS", "LAURA DA CRUZ MOLEIRO", "PRISCILA CERQUEIRA CAMPOS FERRAZZO", "JOSAFA FERRAZ CORDEIRO", "MATHEUS KUMPEL VALENTIM MENDES", "MARIANA SALES DE CAMPOS", "HERNANI LOPES DOS SANTOS", "NOELI MONTEIRO COSTA", "MOACYR DE OLIVEIRA NARCISO", "RAQUEL MESQUITA DA COSTA TOLEDO", "ANA CRISTINA VIDIGAL NAVARROS", "GIOVANNI PERROTA PAULINO", "CAMILA ALVES GAGLIARDI DIAS", "SABRINI MARIA DE ARAUJO BOVO", "CAROLINA APARECIDA NOBRE", "LUCILENE PEREIRA SENA", "GERY ALVES DE SOUZA", "EDILSON DE LIMA PAES LANDIN", "ABILIO LIMA PORTUGAL FILHO", "VICTORIA DE OLIVEIRA", "ALINE PEREIRA CAVALCANTI", "TANIA DOS SANTOS RAMALHO LIMA", "THIAGO CESAR BURLANDY GAYA", "MARIA ELIZONETE SOUSA DE JESUS", "ANA NERY SANTOS DA SILVA", "SILVIA DE MELO DIAS", "MARIA APARECIDA CAMPILONGO", "VALÉRIO SALES DE CAMPOS", "NUZIENE DA SILVA REBOUÇAS", "JOÃO PAULO COSTA RAMPAZZO", "JOSE NAPOLEAO DE SOUSA", "JÚLIA REBOUÇAS DA LUZ", "BEATRIZ KATZENWADEN LOPES DA SILVA", "POLICARPO ALVES DA SILVA", "WALMY PREUSS ANDRADE", "TATIANA APARECIDA SAMPAIO SILVA", "JANAINA SILVA GOMES", "SÉRGIO SANTOS DA SILVA", "FILOMENA ALVES DE QUEIROZ", "JOANA SILVA OLIVEIRA", "DANILO MASSANORI TERASHIMA DA SILVA", "MARGARIDA DE CAMARGO SILVA", "CELIA OLIVEIRA LIMA SOARES", "GABRIEL ARPAD RIBEIRO SARKANY", "CIBELE PEREIRA DE ARAUJO", "ISIDRO CHICULO SANENE", "JAILMA DA SILVA", "TATIANA SILVA BORGES", "TEREZA DOS SANTOS BASSI", "MARIA DAS GRACAS RIBEIRO", "ARISTIDES DA SILVA", "MARILENE SILVA BEDUSCO", "RUTH MAXIMINO", "LIDIA MATTOS", "MARCELO DOS SANTOS BARROS", "WALDEMAR AMBRUS", "ELISABETE DE PONTES ATTENE GREGOR", "SÂMELA KAYLA PEREIRA SANTOS", "MARIA DE FATIMA ANDRADE DOS SANTOS", "VANESSA CAVALCANTE MARCUS", "MARCOS DE OLIVEIRA VALENTIM", "ESTER ROSA DA SILVA", "ADNAN GOMES DA SILVA", "ERONDI BECKER", "CARLOS ROBERTO PEREIRA CORREA", "FILIPE KUMPEL VALENTIM MENDES", "JUCELIO GOMES ARAÚJO DE FREITAS", "EMERSON NARCISO PITLOVANCIV", "RENATO FERNANDES ARAUJO SANTOS", "VERA LUCIA DE JESUS", "GABRIELI VITORIA BARROS DA SILVA", "DALILA MADALENA MACHADO", "ROBERTO APARECIDO DOS SANTOS", "ANDIARA CRISTINA PLACIDES PEREIRA", "GENILDA MARIA MARCELINO NOBRE", "PENELOPE CAITANO", "MARCIA RENATA BECKER VASCONCELLOS", "MAURINA SILVA DOS ANJOS", "YASMIN TEIXEIRA LEITE", "CARLOS AUGUSTO OLIVEIRA VASCONCELLOS", "RAFAEL FERNANDO DA SILVA", "IVONE DA SILVA OLIVEIRA", "AMANDA CABRERIZO BRAVO", "JOSÉ CARLOS DA SILVA", "MARIA EDVANIA BARROS DA SILVA", "JOÃO VITOR SANTOS DA SILVA SOUZA", "ROMILDE VIEIRA DIAS", "ELLEN FERREIRA DE LIMA", "SEBASTIAO LOPES DOS SANTOS", "ERICK ADOLFO ARADO", "NICOLAS DA SILVA BELMIRO", "CHRISTINA FELLAO CRISPIM NARCISO", "ISABELLA MELO DIAS DA SILVA", "NEIDE JANE GOMES ALVES DE SOUZA", "JULIANA FLORENCIO COSTA", "CARLOS ALBERTO PUCCI", "MARIA DO SOCORRO DA SILVA", "SHEILA APARECIDA GOMES", "PAULO ROBERTO REINA DE ABREU", "JULIA SABINA DE OLIVEIRA", "VERA DE LIMA ESTELITA SIMOES MAGRO", "NEUDA MARIA LOPES DOS SANTOS", "PEDRO COSTA AMORIM", "EDERSON DE PADUA BATISTA JUSTINO", "ROSIMAR BRITO MARQUES FERRAZ", "EMELLY THAINARA LINDOSO PEREIRA", "NEIDE PEREIRA SILVA GONÇALVES", "ELZA DOS SANTOS GARCEZ", "MARISA BOVO", "IZILDA MARIA LOPES ALBANO", "MARCIA BORGES LEOPOLDO", "ANTONIA RUIZ DIAS ROCHA", "RENATA TENÓRIO ALVES DE OLIVEIRA XAVIER", "ADRIANA MARIA MACEDO DE SOUZA SILVA", "MIRIAM DE QUEIROZ SANTOS", "WAGNER MENDES", "JULIA SOUZA ARAUJO", "BRUNA SOARES DA SILVA", "ROSA GERALDO DOLACIO", "TEREZINHA FERREIRA RABELLO", "MARIA LUIZA LOFRANO AMARAL", "ZENAIDE DE ALMEIDA CRUZ", "ZELMINDIA COSTA DE SOUZA COELHO", "LAIS LUCENA DA SILVA", "EDUARDO BECKER JUNIOR", "MARIA EDUARDA PEREIRA DA SILVA", "SOLANGE PONTES SANTOS", "GEOVANNA SILVA MOURA", "LOUVANE DIAS E SILVA", "MARIA CONCEICAO DE CARVALHO", "BIANCA CRUZ E SILVA TERASHIMA", "TEREZA VIANA DE SOUSA", "MURILO BECKER VASCONCELLOS", "MANOEL RODRIGUES DE ANDRADE", "PAMELA SILVA DE OLIVEIRA PAULO", "MAURO EDSON DA COSTA DIAS", "ARTHUR MARINHO VIEIRA", "MARIA ORLANIA TEIXEIRA FLOR", "MARIA GLORIA DO NASCIMENTO", "OSVALDO BEU", "DAVI NOVAES DE OLIVEIRA", "MIKAELY BARROS DA SILVA", "JOANNA D´AMICO MIGLIOLI", "MARIA LUIZA RODRIGUES KOVAL", "AHYLA DE JESUS CABRAL", "MARIA TERESA PEIXOTO DE AZEVEDO PAULO", "HANNAH OLIVEIRA LEITE GONÇALVES", "VANESSA DA SILVA TEIXEIRA", "MARIA HELENA BORGES TAVARES", "DANIELLE BORGES NOBRE", "CESAR PEIXOTO AZEVEDO DE PAULO", "NEUZA MARIA DUARTE E REIS", "GIOVANNA DA SILVA MOREIRA", "ANA CLARA ALMEIDA ALENCAR", "EMILYN CÂNDIDO FAUSTINO", "LEIA ELIANA LENZ LOPES", "MARIA INES DA COSTA", "ANANDO AGNEY BALIZA DE SOUZA", "JULIA FRANCISCO DA PAZ MARTINS", "VILMA APARECIDA DE CARVALHO", "CLEUDIMAR DOS REIS PEREIRA", "JACQUELINE SAYURI DE OLIVEIRA KANEGUSUKE", "TEREZA BECCARI DE OLIVEIRA", "GENIVAL SANTOS DE LIMA", "GIULIA BASTOS DA SILVA", "ANA CLARA SALES DE CAMPOS", "TOBIAS BARG DA SILVA", "TOSCA NORMA HELENA FUCKNER", "JOSE LIMA SANTOS", "CELIA PEGORIN DA SILVA", "MATTHEW DE OLIVEIRA", "ALANNA VIEGAS LIMA DA SILVA", "ALINE EMILIO DOS SANTOS", "NATHALIA BALDUINO DE ALMEIDA", "ANDREIA LUCIA DE MELLO BLAU", "LUIZ DAVI VIEIRA DOS SANTOS", "ROOSEVELT LOUIS", "BETANIA GOMES DA SILVA", "ARTHUR BALDUINO DE ALMEIDA", "VANIA RODRIGUES NUNES DE CASTRO", "GRAZIELLE APARECIDA DE SOUSA GOMES", "JOSE BELTRAO DE LIMA", "NAIDE GARCIA COSTA", "ÂNGELA FERREIRA DE SOUZA", "KEILA ROSA MATOS DA SILVA", "LUIZ CLAUDIO FERREIRA DE SOUZA", "ANA CARLA TRINDADE ALVES", "CRISTIANE SIQUEIRA SANT´ANNA", "MARCELO MATIAS BRANDÃO", "ANA MARIA BARG DA SILVA", "MARIA DO CARMO DE ANDRADE", "NEUZA MARIA ALVES BIONDO", "HAGAR FOGAÇA DOS SANTOS", "LIZA DE SOUZA VIEGAS", "PABLO GEOVANNE DO ESPIRITO SANTO", "HEBERT NOBRE", "RAIMUNDA NONATO DA SILVA DE JESUS", "RAPHAEL BERNARD DA SILVA VIEGAS", "PEDRO LUIZ FERREIRA BRAZ", "WENDEL MIGUEL", "MARIA ROSÁRIO MAMANI RIOS", "ANA PAULA VIDGAL FIGUEIREDO", "FLÁVIA STORCHE BITTENCOURT CARVALHO", "ROSANGELA SANTANA MIRANDA", "SIMONE RODRIGUES DE ARAUJO", "MARCIA APARECIDA LOFRANO", "GILBERTO BARBOSA", "ISADORA DE ARAUJO BOVO", "KRYSTEE OLIVEIRA LEITE GONÇALVES", "NILSON BRITO DE SOUZA", "OLIMERI MAGRI FRAUCHES", "IRENE SPINELI DE ANDRADE", "VITÓRIA GIULIANA ALVES SANTANA", "FRANCINE DE OLIVEIRA ARAUJO", "LILIAN CRISTIANE DA SILVA KASPERAVICIUS", "ODUVALDO VERZOLA", "ENZO NOBRE DAMASIO", "MARTA BATISTA DE OLIVEIRA REIS", "LAURA BEZERRA FIGUEIRA", "ATHAYNARA DE JESUS CABRAL", "MAYARA DE OLIVEIRA ALENCAR", "GABRIEL MARCELINO NOBRE", "LUCAS HENRIQUE DOS SANTOS", "ALCINDA NERY FERRAZZO", "KESSLER GONCALVES DOS REIS", "ADENILDA SANTANA RANGEL", "ELISANGELA VIEGAS LIMA DA SILVA", "FLÁVIA SILVA DOS ANJOS", "TELMA MORAIS ISHIDA", "MARIA ZINGARI MOTA ROCHOLLI", "TALITA RAMALHO DE LIMA", "AUGUSTO CESAR SILVA LEOPOLDO", "PATRICK FORTES DE LARA", "IRACEMA MOREIRA", "SANDRA CRUZ CAVALCANTE", "ELLEN DE OLIVEIRA NARCISO PITLOVANCIV", "PATRICIA DAMIANA ROSA DE LIMA", "EDEMAR JOÃO TOMAZELI", "GIOVANNA DE PAULA SIMÕES", "JEOVA FERRAZ CORDEIRO", "MATEUS SOUZA ARAUJO", "LUCIA MARIA CARDOSO NORMANDA DA SILVA", "JENEFER SILVA MONTEIRO", "IZABELLA VILACA PEREIRA", "MARIA DAS MERCES FERNANDES LOBO", "JULIA DOS REIS GOMES DA SILVA", "SAMUEL ARAUJO DOS SANTOS", "BARBARA LARA CORDEIRO", "MATHEUS OLYMPIO DA SILVA", "HELVIO ROCHOLLI", "HELLEN OLIVEIRA CARDOSO", "GRACIELA ELIZABETH CAMPOS MONTERO", "KAUÃ OLYMPIO DA SILVA", "DANIELE DE MATOS GOMES", "ISRAEL DA SILVA", "KAUANE DE SOUZA RODRIGUES", "MARIA DA CONCEIÇÃO SILVA", "GEOVANNA DA SILVA BELMIRO", "ROSELI DI PARDI", "MARIANA BATISTA SALOMAO", "NAYARA RODRIGUES ALVES DE SOUSA", "NEUSA FERREIRA JORGE", "MARTA SANDRA GOMES DE ALMEIDA ALENCAR", "ALAN JANUARIO DA SILVA", "KAUAN LINSTEM DE PAULA E SILVA", "GRAZIELY BARROS DA SILVA", "CLAUDIO ALMEIDA FUSCO", "THATYANNE LOPES SILVA MAGALHÃES", "KAIO OLYMPIO DA SILVA", "ILMA RODRIGUES DE ALMEIDA E SILVA", "REGIS RAIMUNDO RIBEIRO AGUIAR", "NELSON DA SILVA", "MARIA CELIA FEITOZA", "RUTE FRANÇA OLIVEIRA", "GUILHERME BORGES LEOPOLDO", "MICHELLI SANTOS LINCH DIAS", "HUBERT BARG DA SILVA", "ADILMA MARIA BEZERRA DE LIMA", "ANDREIA DE SA TORRES RAMOS", "FILLIPE DE CARVALHO SOUZA", "SUELI MOREIRA CORDEIRO", "ELIEL PITLOVANCIV", "NICOLAS CAMILO DE SOUZA", "PATRICIA RENATA SOUZA ARAUJO", "DANNY BERGAMI BRAVO", "DERCI PINTO DE SOUZA SANTANA", "JOÃO BATISTA RAMALHO DAMÁSIO", "CRISTIANE REIS DE OLIVEIRA LOPES", "LIVIA GABRIELLY PUCCINELLI SOARES", "ODETTE FERNANDES PEIXOTO DE AZEVEDO", "MARLEIDE TENORIO ALVES", "MARIA DE LOURDES FERRAO PINTO BECKER", "ELISA POLLASTRINI MOREIRA", "AUGUSTO CHAGAS LIMA DO CARMO", "ANDERSON KASPERAVICIUS", "LUIZ CARLOS PEREIRA", "MARINA GOMES DO ESPÍRITO SANTO", "FERNANDO DE SOUZA PINHEIRO DA SILVA", "NEIDE PEREIRA CLEMENTE", "WILLIAM FERNANDES TOLEDO", "VANUZA GOMES DE ARAÚJO", "MARIA SIQUEIRA BARBOSA LIMA", "BENEDICTA FORTUNATA PEREIRA", "PATRICIA ESTRELA BRANDÃO", "ANA CONCEIÇÃO VIEIRA DOS SANTOS", "ALEXANDRE ROBERTO DOS SANTOS", "JEFFERSON JANZEN", "EDUARDO BECKER", "JOÃO PEDRO CARDOSO XAVIER DA SILVA", "MANUELA ROSA CORREIA", "SAMILA DIAS DE SOUZA", "FRANCISCA DA NOBREGA PRADO", "THIAGO ASSIS DOS SANTOS", "JHONIELSON JOGLI CONTENTE MOREIRA", "JANUBIO NEVES DA SILVA", "ITALO ALAMINO DOSSANTOS", "CLEONICE DE JESUS ARAUJO", "LUCAS DA SILVA", "ROSILDA MARIA DUARTE BECKER", "GILBERTO ALVES GONÇALVES", "ELAINE FELLAO CRISPIM", "ALDOMIRO JOAQUIM DA SILVA", "YURI MOYSES DA SILVA", "GABRIEL OLIVEIRA AZEVEDO SCURA", "RAQUEL DE ARAUJO BORGES JANZEN", "JOÃO SANTANA MIRANDA", "GENIVAL ARAUJO DOS SANTOS", "LUCI DE FATIMA RUAO DEUSDEANTE", "EDMILSON PONTES DE SOUZA", "CELSO PAULO SIQUEIRA LIMA", "ODEMY OLIVEIRA E SILVA", "FATIMA MONIQUE DE OLIVEIRA DOS SANTOS", "GABRIELA FERREIRA VENTURELLI GAYA", "THAIS OLIVEIRA DE AZEVEDO", "DANIEL MIGUEL DE SOUZA", "OLINDO CARDOSO DE SÁ", "FELIPE SANTANA RANGEL", "MARCIANA BALDUINO DE SOUZA", "CRISTINA DE OLIVEIRA DA SILVA", "ALCILENE LIMEIRA LOPES TOMAZELI", "JOÃO VICTOR LOPES RODRIGUES", "NILSA SOUZA DA SILVA", "FABRICIO BARROS BARBOSA DE SOUZA", "MARIA EDILENE SALES DE CAMPOS", "PAULO TADEU DE OLIVEIRA DEUSDEANTE", "VITÓRIA ALVES CARDOSO", "ESDRAS LEITE SANTOS", "SAMUEL REFFAELI FERRAZO", "JOAO CARLOS FERRAZ CORDEIRO", "MARIA FERNANDES DE JESUS SANTOS", "SUELY MARIA ALVES", "ISMAEL ANTONIO NOBRE", "LAURA BORGES DA SILVA", "LUZINALVA MARIA DE SENA DA SILVA", "BENJAMIN DE JESUS PALMEIRA", "ARNALDO GONÇALVES DO NASCIMENTO", "ZILDO MOREIRA DA SILVA", "CARLOS ANTONIO BAREIRO PICO", "MORGANA DOS SANTOS", "ANTONIO RAIMUNDO DOS SANTOS", "ALTEMIR REGO VIEIRA", "ANGELA MARIA DOS SANTOS FELIPE", "MARIA DA CONCEIÇAO ALVES DA SILVA", "ANTHONY DE ARAÚJO TAVARES", "WAGNER BOVO", "OTAVIO PRESENTINO DE SENA FILHO", "OLIVER ARAUJO BECKER", "VICTORYA RIBEIRO", "JULIA VILACA PEREIRA", "GIOVANNA NARCISO PITLOVANCIV", "GUILHERME DA SILVA MOREIRA", "RIVELI EUTERIO DOS SANTOS", "JANES BATISTA DA COSTA", "NOELI TRINDADE", "ADRIANO RODRIGUES ALENCAR", "MATHEUS PONTES QUEIROZ SANTOS", "FELIPE DA SILVA FRANÇA", "SIRLETE NUNES DOS SANTOS", "DALVA RIBEIRO DE MOURA", "VICTOR HUGO TEIXEIRA LEITE", "NEUSA DE LARA CORDEIRO", "LAURA PEIXOTO AZEVEDO DE PAULO", "REGINA CELIA SANTOS MORALLES PIVA", "JOSEFINA SOUZA MARQUES", "ANA MARIA MIRANDA", "GIUSEPPE MELAZZO FILHO", "IVANIR MIGUEL DA SILVA", "NICOLAS MATOS ALVARENGA", "TEREZINHA DE JESUS FREIRE DA SILVA", "DOMINIQUE ALVES MAIA", "LUIDY MATIAS DA SILVA", "ELAINE RODRIGUES CORREIA", "BEATRIZ TRINDADE COSTA", "WAGNER AUGUSTO MIRANDA", "KIMBERLY OLIVEIRA LEITE GONÇALVES", "JOSINETE AMORIM PEREIRA", "KATIA CAMILO DE SOUZA", "ALCEDINO DE SOUZA", "ANA BEATRIZ MARCELINO NOBRE", "MICHELE PRECIVALE LAVERDE", "JESSICA TENÓRIO SILVA SILVA", "MARCIA APARECIDA DOS SANTOS", "UILTON TAVARES DA SILVA", "LAERCIO ANTONIO DIAS", "REGINA MONTEIRO LIMA DE SOUZA", "MARIA HELENA CAETANO DE SOUZA", "ANSELMO RODRIGUES DOS ANJOS BORBA", "JOSE MALRIDINO DE BRITO", "JOSE DE ABREU ROCHA", "GILSON GOMES CARVALHO", "SABRINA BEZERRA DE ARAUJO BOVO", "DEBORA CHAVES DE OLIVEIRA TAVARES", "ROGERIO ISHIDA", "ELIZIA MARIA BATISTA", "JULIO CESAR DUARTE CAVALCANTE", "LUAN D´AMICO MIGLIOLI", "VICTÓRIA GOMES DE FREITAS", "DAVI WILLIAM OLIVEIRA DE BRITO", "MARCIA REGINA VERONEZE MENDES", "SÉRGIO SOARES DOS PASSOS", "VANESSA BATISTA DE ALENCAR", "DORIVALDO DE FRANÇA CUNHA", "ELIANA CONRADO GOTTSFRITZ FERNANDES", "JUAN CARLOS CORREIA DA SILVA", "CAIO VALDECY QUEIROZ DOS SANTOS FIDENCIO", "JOÃO VICTOR DIAS SOARES GASPAR", "MARIA ISAURA RODRIGUES GARCIA", "PRISCILA MARTINS DOS SANTOS", "JOVITA LOPES MILITAO", "DORALICE CERQUEIRA DA CRUZ E SILVA", "ZENAIDE GONÇALVES DE OLIVEIRA", "FRANKLIN PLACIDES PEREIRA", "LAISA VITÓRIA NASCIMENTO SANTOS", "WAGNER AUGUSTO MIRANDA JUNIOR", "MARIA CECILIA PEREIRA ALMEIDA", "DANILO ROSA DE LIMA", "PRISCILA AMORIM RAMPAZZO", "EVERALDO DE ALMEIDA VIEIRA", "GENILDA JUSTINIANA DOS ANJOS BORBA", "RONALDO MAGNO CEZAR DE SOUZA", "TAMYRES CARVALHO VIANA SANTOS", "CRISTIANE TAVARES CAVALCANTE", "IDA FUQUINER KLEIN", "MARCOS ANTONIO G. ALMEIDA", "ADRIANA FREITAS VALENTIM", "ARTHUR SILVA BERDUSCO DE SOUZA", "FLAVIA FERREIRA DE ARAUJO", "THAIS FREIRE TOURINHO", "MONICA HUSSEIN NASSER", "HENRIQUE NOGUEIRA LEMOS", "ROMULO PEREIRA SENA", "AUGUSTA SMOLER", "LUIZ ALVES DA SILVA", "ELIAS OLIVEIRA GARCIA", "FLAVIA PONTES QUEIROZ SANTOS", "GELVA DOS SANTOS CORREA", "JOILDE MARIA DA SILVA GOMES", "ROSANGELA MACIEL DE SOUZA LEAO", "RODOLFO PEREIRA SENA", "JESSICA SANTOS PEDROSO BELLA", "SEBASTIAN MENGA GERICA NVILE", "STHEPHANY MAKAWETSKAS GABOARDI", "JOSELINA DE OLIVEIRA GARCIA", "EDINA MARIA BRASIL MEZA", "MARIA TORQUATO SOBRINHA", "JERUZA DA SILVA SANTOS MATIAS", "AGUINALDO VIEIRA COSTA", "SILVIA ROSANE GONCALVES DOS REIS", "JOÃO VITOR DE OLIVEIRA VIEIRA", "WESLEY DE SOUSA SOARES"];
export function prayerSeedPlan() {
  const plan = {};
  const spread = (from, to) => {
    const days = [];
    for (let d = from; d <= to; d = addY(d, 1)) days.push(d);
    const N = PRAYER_SEED_NAMES.length, D = days.length;
    days.forEach((d, k) => {
      plan[d] = PRAYER_SEED_NAMES.slice(Math.floor(k * N / D), Math.floor((k + 1) * N / D));
    });
  };
  spread("2027-01-01", "2027-06-30");
  spread("2027-07-01", "2027-12-31");
  return plan;
}
export function seedPrayerNames() {
  if (S.readOnly) return;
  try {
    if (localStorage.getItem(PRAYER_SEED_KEY)) return;
  } catch {
  }
  let it0 = null;
  for (const it of S.items.values()) if (it.prayer) it0 = it;
  if (!it0) return;
  const it = clone(it0);
  it.prayers = { ...it.prayers || {} };
  const plan = prayerSeedPlan();
  const seedSet = new Set(PRAYER_SEED_NAMES.map((x) => normTxt(x)));
  for (const d of Object.keys(it.prayers)) {
    if (d < "2027-01-01" || d > "2027-12-31" || !Array.isArray(it.prayers[d])) continue;
    const kept = it.prayers[d].filter((x) => !(x && seedSet.has(normTxt(x.n || "")) && !(x.p || "").trim()));
    if (kept.length) it.prayers[d] = kept;
    else delete it.prayers[d];
  }
  for (const d of Object.keys(plan)) {
    const cur = Array.isArray(it.prayers[d]) ? it.prayers[d].slice() : [];
    const have = new Set(cur.map((x) => normTxt(x.n || "")));
    for (const nm of plan[d]) if (!have.has(normTxt(nm))) cur.push({ n: nm, p: "", ok: false });
    it.prayers[d] = cur;
  }
  putItem(it);
  try {
    localStorage.setItem(PRAYER_SEED_KEY, "1");
  } catch {
  }
  toast(`${PRAYER_SEED_NAMES.length} nomes sorteados na Agenda de Oração de 2027.`);
}
export function prayerRows(it, d) {
  const r = it && it.prayers && Array.isArray(it.prayers[d]) ? it.prayers[d] : [];
  return r;
}
export function prayerCount(it, d) {
  const r = prayerRows(it, d).filter((x) => x && (x.n || x.p));
  return { n: r.length, ok: r.filter((x) => x.ok).length };
}
export function prayerFormRows(rows) {
  const ro = S.readOnly ? "readonly" : "";
  let h = "";
  const tot = Math.max(1, rows.length);
  for (let i = 0; i < tot; i++) {
    const x = rows[i] || {};
    h += `<div class="pr-row${x.ok ? " ok" : ""}" data-pr-i="${i}"><span class="pr-n num">${i + 1}</span><input class="inp" data-pr-n value="${esc(x.n || "")}" placeholder="Nome" maxlength="80" ${ro}><input class="inp" data-pr-p value="${esc(x.p || "")}" placeholder="Pedido de oração" maxlength="240" ${ro}><label class="pr-ok" title="Marcar como orado"><input type="checkbox" data-pr-ok ${x.ok ? "checked" : ""} ${S.readOnly ? "disabled" : ""}><span>Orado</span></label>${S.readOnly ? "" : `<button type="button" class="sh pr-del" data-pr-del="${i}" title="Remover este pedido" aria-label="Remover pedido ${i + 1}">✕</button>`}</div>`;
  }
  return h;
}
export function openPrayer(key) {
  const o = findOcc(key);
  if (!o || !o.item.prayer) return;
  const id = o.id, d0 = o.origDate || o.date;
  const ttl = `Agenda de oração · ${fmtDL(o.date)}`.toLocaleUpperCase("pt-BR");
  const sumTxt = () => {
    const c = prayerCount(S.items.get(id), d0);
    return c.n ? `${c.ok} de ${c.n} ${plural(c.n, "pedido orado", "pedidos orados")}` : "Nenhum pedido anotado";
  };
  showModal(
    `<div class="m-h"><span class="dot" style="--c:${safeColor(colorOf(o.item))};width:14px;height:14px"></span><h2>${esc(ttl)}</h2></div>
    <div class="m-b"><div class="pr-head"><span></span><span>NOME</span><span>PEDIDO</span><span>ORADO</span><span></span></div><div class="pr-list">${prayerFormRows(prayerRows(o.item, d0))}</div>${S.readOnly ? "" : '<button type="button" class="btn btn-sm pr-add" data-pr-add>+ Adicionar pedido e nome</button>'}</div>
    <div class="m-f"><span class="muted small pr-sum">${esc(sumTxt())}</span><span class="sp"></span>${S.readOnly ? "" : '<button class="btn btn-sm" data-pr-prev title="Copia para cá os pedidos que ainda não foram orados no dia anterior">Trazer não orados de ontem</button><button class="btn btn-sm" data-pr-edit>Editar compromisso</button>'}<button class="btn btn-primary" data-close>Fechar</button></div>`,
    (w) => {
      let tm = null;
      const read = () => [...w.querySelectorAll(".pr-row")].map((r) => ({ n: r.querySelector("[data-pr-n]").value.trim(), p: r.querySelector("[data-pr-p]").value.trim(), ok: r.querySelector("[data-pr-ok]").checked }));
      const save = () => {
        clearTimeout(tm);
        tm = null;
        const it0 = S.items.get(id);
        if (!it0 || S.readOnly) return;
        let rows = read();
        let last = rows.length;
        while (last > 0 && !rows[last - 1].n && !rows[last - 1].p && !rows[last - 1].ok) last--;
        rows = rows.slice(0, last);
        if (JSON.stringify(rows) === JSON.stringify(prayerRows(it0, d0))) return;
        const it = clone(it0);
        it.prayers = { ...it.prayers || {} };
        if (rows.length) it.prayers[d0] = rows;
        else delete it.prayers[d0];
        putItem(it);
        const sm = $(".pr-sum", w);
        if (sm) sm.textContent = sumTxt();
        render();
      };
      w.addEventListener("input", (e) => {
        if (!e.target.closest(".pr-row")) return;
        clearTimeout(tm);
        tm = setTimeout(save, 500);
      });
      w.addEventListener("change", (e) => {
        const cb = e.target.closest("[data-pr-ok]");
        if (cb) cb.closest(".pr-row").classList.toggle("ok", cb.checked);
        save();
      });
      w.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && e.target.matches(".pr-row input.inp")) {
          e.preventDefault();
          const all = [...w.querySelectorAll(".pr-row input.inp")];
          const nx = all[all.indexOf(e.target) + 1];
          if (nx) nx.focus();
          else w.querySelector("[data-pr-add]")?.click();
        }
      });
      w.addEventListener("click", (e) => {
        if (e.target.closest("[data-pr-add]")) {
          const cur = read();
          cur.push({ n: "", p: "", ok: false });
          $(".pr-list", w).innerHTML = prayerFormRows(cur);
          const rs = w.querySelectorAll(".pr-row");
          rs[rs.length - 1].querySelector("[data-pr-n]").focus();
          return;
        }
        const del = e.target.closest("[data-pr-del]");
        if (del) {
          const cur = read();
          cur.splice(+del.dataset.prDel, 1);
          $(".pr-list", w).innerHTML = prayerFormRows(cur);
          save();
          return;
        }
        if (e.target.closest("[data-pr-prev]")) {
          const it0 = S.items.get(id);
          const prev = prayerRows(it0, addY(d0, -1)).filter((x) => (x.n || x.p) && !x.ok);
          if (!prev.length) {
            toast("Não há pedidos sem orar no dia anterior.");
            return;
          }
          const cur = read();
          const have = new Set(cur.map((x) => (x.n + "|" + x.p).toLowerCase()));
          let k = 0;
          for (const x of prev) {
            if (have.has((x.n + "|" + x.p).toLowerCase())) continue;
            const slot = cur.findIndex((r) => !r.n && !r.p);
            if (slot < 0) cur.push({ n: x.n, p: x.p, ok: false });
            else cur[slot] = { n: x.n, p: x.p, ok: false };
            k++;
          }
          $(".pr-list", w).innerHTML = prayerFormRows(cur);
          save();
          toast(k ? `${k} ${plural(k, "pedido trazido", "pedidos trazidos")} de ontem.` : "Esses pedidos já estão na lista.");
          return;
        }
        if (e.target.closest("[data-pr-edit]")) {
          save();
          closeModal(w);
          setTimeout(() => {
            S.edForce = true;
            openEditor(key);
            S.edForce = false;
          }, 30);
        }
      });
      w.addEventListener("focusout", (e) => {
        if (e.target.closest(".pr-row")) save();
      });
      w.addEventListener("click", (e) => {
        if (e.target.closest("[data-close]")) save();
      }, true);
      w.addEventListener("keydown", (e) => {
        if (e.key === "Escape") save();
      }, true);
      setTimeout(() => {
        const f = w.querySelector(".pr-row [data-pr-n]");
        const firstEmpty = [...w.querySelectorAll(".pr-row")].find((r) => !r.querySelector("[data-pr-n]").value && !r.querySelector("[data-pr-p]").value);
        (firstEmpty ? firstEmpty.querySelector("[data-pr-n]") : f)?.focus();
      }, 60);
    },
    { cls: "lg" }
  );
}
export function importMembersOnce() {
  for (const g of MEMBER_GROUPS) importGroupOnce(g);
}
export function importGroupOnce(G) {
  const KEY = G.key;
  const LIST = G.list();
  try {
    if (localStorage.getItem(KEY)) return;
  } catch {
  }
  if (S.readOnly) return;
  const norm = (x) => String(x || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/\s+/g, " ").trim();
  const have = /* @__PURE__ */ new Map();
  const fl = (x) => {
    const w = norm(x).replace(/[^A-Z ]/g, " ").split(/\s+/).filter(Boolean);
    return w.length ? w[0] + " " + w[w.length - 1] : "";
  };
  const haveFL = /* @__PURE__ */ new Map();
  for (const pe of S.people.values()) if (pe.type === "aniversario") {
    have.set(norm(pe.name) + "|" + pe.day + "|" + pe.month, pe);
    haveFL.set(fl(pe.name) + "|" + pe.day + "|" + pe.month, pe);
  }
  let added = 0;
  for (const [name, y, m, d] of LIST) {
    const k = norm(name) + "|" + d + "|" + m;
    const exact = have.get(k);
    const ex = exact || haveFL.get(fl(name) + "|" + d + "|" + m);
    if (ex) {
      if (y && !ex.year || exact && ex.name !== name) {
        if (y) ex.year = y;
        ex.name = name;
        S.people.set(ex.id, ex);
        Store.write(ex.id);
      }
      continue;
    }
    const pe = { id: "p_" + uid(), kind: "person", type: "aniversario", name, day: d, month: m, year: y || null, whatsapp: "", role: "", createdAt: Date.now(), source: G.source };
    S.people.set(pe.id, pe);
    Store.write(pe.id);
    have.set(k, pe);
    haveFL.set(fl(name) + "|" + d + "|" + m, pe);
    added++;
  }
  try {
    localStorage.setItem(KEY, String(Date.now()));
  } catch {
  }
  if (added) setTimeout(() => toast(`${added} aniversariantes da ${G.toastName} colocados na agenda (às 5h15, todo ano).`), 800);
}
export function seedQuartas2027() {
  // Escala de pregação: quartas 20h–21h, de 20/01/2027 a 20/12/2027, alternando Jd. Prudência e Santo Amaro
  const KEY = "seed-quartas-2027-v2";
  let v1 = false;
  try {
    if (localStorage.getItem(KEY)) return;
    v1 = !!localStorage.getItem("seed-quartas-2027-v1");
  } catch {
  }
  if (S.readOnly) return;
  const cats = ST().categories || [];
  const c = cats.find((x) => x.id === "trabalho") || cats[0] || {};
  const dd = escData();
  let added = 0, k = 0;
  for (let x = "2027-01-20"; x <= "2027-12-20"; x = addY(x, 7), k++) {
    const igreja = k % 2 === 0 ? "JD. PRUDÊNCIA" : "SANTO AMARO";
    const r = { tData: x.slice(8) + "/" + x.slice(5, 7), tHora: "20:00 às 21:00", tDia: ESC_DIA[3], tIgreja: igreja, tAcao: "PREGAR" };
    const title = `${igreja} - PREGAR`;
    const old = `PREGAÇÃO QUARTA-FEIRA · ${igreja}`;
    const ex = [...S.items.values()].find((i) => i.escala && i.date === x && (i.title === title || i.title === old));
    let id = ex && ex.id;
    if (ex && ex.title !== title) {
      ex.title = title;
      ex.updatedAt = Date.now();
      Store.write(ex.id);
    }
    if (!ex && v1) continue;
    if (!ex) {
      const it = blankItem({ date: x, start: "20:00", end: "21:00" });
      Object.assign(it, { title, escala: true, esc: { acao: "PREGAR", igreja }, category: c.id || it.category, reminder: 30, history: [{ at: Date.now(), text: "Criado pela Escala de pregação (quartas 2027)" }], updatedAt: Date.now() });
      S.items.set(it.id, it);
      Store.write(it.id);
      id = it.id;
      added++;
    }
    let rr = dd.rows.find((y) => y.itemId === id) || dd.rows.find((y) => y.date === x && y.type === "qua" && !y.itemId && !y.trId && !y.end);
    if (!rr) {
      rr = escNewRow("qua", x, dd, {});
      dd.rows.push(rr);
    }
    Object.assign(rr, r, { date: x, end: "", touched: true, itemId: id, trId: "" });
    escSync(rr);
  }
  dd.rows = escSort(dd.rows);
  ensureSettings().escala = dd;
  Store.write("settings");
  try {
    localStorage.setItem(KEY, String(Date.now()));
  } catch {
  }
  if (added) setTimeout(() => toast(`Escala de pregação: ${added} quartas-feiras colocadas na agenda (20h–21h, de 20/01 a 15/12/2027).`), 1200);
}
export function clearItinOnce() {
  // pedido do usuário (04/12/2026): limpar todo o Itinerário pastoral uma vez; a agenda não é mexida
  const KEY = "itin-clear-2026-12-04";
  try {
    if (localStorage.getItem(KEY)) return;
  } catch {
  }
  if (S.readOnly) return;
  const e = ensureSettings().escala;
  if (e && typeof e === "object") {
    e.rows = [];
    e.skip = [];
    Store.write("settings");
  }
  try {
    localStorage.setItem(KEY, String(Date.now()));
  } catch {
  }
}
export function seedSabados2027() {
  // Escala de pregação: sábados de 2027, 9h–12h. 1º SA pregar · 2º JP pregar · 3º SA pregar · 4º SA presença · 5º JP pregar
  const KEY = "seed-sabados-2027-v1";
  try {
    if (localStorage.getItem(KEY)) return;
  } catch {
  }
  if (S.readOnly) return;
  const cats = ST().categories || [];
  const c = cats.find((x) => x.id === "trabalho") || cats[0] || {};
  const PAT = [["SANTO AMARO", "PREGAR"], ["JD. PRUDÊNCIA", "PREGAR"], ["SANTO AMARO", "PREGAR"], ["SANTO AMARO", "PRESENÇA"], ["JD. PRUDÊNCIA", "PREGAR"]];
  const dd = escData();
  let added = 0;
  let x = "2027-01-01";
  while (dow(x) !== 6) x = addY(x, 1);
  for (; x <= "2027-12-31"; x = addY(x, 7)) {
    const [igreja, acao] = PAT[Math.floor((+x.slice(8) - 1) / 7)];
    const r = { tData: x.slice(8) + "/" + x.slice(5, 7), tHora: "09:00 às 12:00", tDia: ESC_DIA[6], tIgreja: igreja, tAcao: acao };
    const title = `${igreja} - ${acao}`;
    const ex = [...S.items.values()].find((i) => i.escala && i.date === x && i.title === title);
    let id = ex && ex.id;
    if (!ex) {
      const it = blankItem({ date: x, start: "09:00", end: "12:00" });
      Object.assign(it, { title, escala: true, esc: { acao, igreja }, category: c.id || it.category, reminder: 30, history: [{ at: Date.now(), text: "Criado pela Escala de pregação (sábados 2027)" }], updatedAt: Date.now() });
      delete it.color;
      S.items.set(it.id, it);
      Store.write(it.id);
      id = it.id;
      added++;
    }
    let rr = dd.rows.find((y) => y.itemId === id) || dd.rows.find((y) => y.date === x && y.type === "sab" && !y.itemId && !y.trId && !y.end);
    if (!rr) {
      rr = escNewRow("sab", x, dd, {});
      dd.rows.push(rr);
    }
    Object.assign(rr, r, { date: x, end: "", touched: true, itemId: id, trId: "" });
    escSync(rr);
  }
  dd.rows = escSort(dd.rows);
  ensureSettings().escala = dd;
  Store.write("settings");
  try {
    localStorage.setItem(KEY, String(Date.now()));
  } catch {
  }
  if (added) setTimeout(() => toast(`Escala de pregação: ${added} sábados de 2027 colocados na agenda (9h–12h).`), 1600);
}
export function migrateHolidays() {
  // feriados antigos (salvos como atividade) viram sombreado
  for (const it of [...S.items.values()]) {
    if (it.category !== "feriado" || !(String(it.id).startsWith("h_") || /^feriado/i.test(it.title || ""))) continue;
    const m = String(it.notes || "").match(/Feriado \(([^)]+)\)/);
    const hv = {
      id: "t_" + String(it.id).replace(/^h_/, ""),
      kind: "travel",
      holiday: true,
      holidayType: m ? m[1] : "Nacional",
      title: String(it.title || "").replace(/^Feriado:\s*/i, "") || "Feriado",
      date: it.date,
      start: it.start || "00:00",
      endDate: it.recur && it.recur.until ? it.recur.until : it.date,
      end: it.end || "23:59",
      notes: String(it.notes || "").replace(/^📅 Feriado \([^)]+\)\n?/, ""),
      createdAt: it.createdAt || Date.now(),
      updatedAt: Date.now()
    };
    S.travels.set(hv.id, hv);
    S.items.delete(it.id);
    try {
      Store.write(hv.id);
      Store.write(it.id);
    } catch {
    }
  }
}
export function occNotes(it, origDate, rec) {
  const ov = rec && it && it.overrides ? it.overrides[origDate] : null;
  return ov && typeof ov.notes === "string" ? ov.notes : it && it.notes || "";
}
export function applyNotes(it, origDate, val, scope) {
  if (scope === "one") {
    it.overrides = it.overrides || {};
    it.overrides[origDate] = { ...it.overrides[origDate] || {}, notes: val };
    return;
  }
  it.notes = val;
  for (const k of Object.keys(it.overrides || {})) {
    const ov = it.overrides[k];
    if (ov && "notes" in ov) {
      const n = { ...ov };
      delete n.notes;
      if (Object.keys(n).length) it.overrides[k] = n;
      else delete it.overrides[k];
    }
  }
}
export function noteScopeHTML(id) {
  return `<div class="note-scope" id="${id}" hidden><span>Aplicar esta anotação em:</span><label><input type="radio" name="${id}-r" value="all" checked> Todas as repetições</label><label><input type="radio" name="${id}-r" value="one"> Só neste dia</label></div>`;
}
export function openQuickNote(key) {
  if (!key) return;
  const o = findOcc(key);
  if (!o) return;
  const it = clone(S.items.get(o.id));
  if (!it) return;
  const ro = S.readOnly;
  const c = safeColor(colorOf(it));
  showModal(
    `<form id="qnoteform" novalidate>
    <div class="m-h">
      <span class="dot" style="--c:${c};width:14px;height:14px"></span>
      <div style="flex:1;min-width:0">
        <h2 style="font-size:17px;margin:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(it.title)}</h2>
        <span class="muted small num">${fmtDL(o.date)} · ${fmtH(o.start)}–${fmtH(o.end)}</span>
      </div>
    </div>
    <div class="m-b">
      ${richNotesFieldHTML(
      "qnote-txt",
      "📝 Anotação rápida",
      occNotes(it, o.origDate, o.rec),
      "Digite uma anotação rápida, observação, telefone ou lembrete para esta atividade…",
      ro
    )}
      ${o.rec && !ro ? noteScopeHTML("qn-scope") : ""}
    </div>
    <div class="m-f">
      <button type="button" class="btn btn-sm" data-act="qnote-full">Abrir detalhes completos</button>
      <span class="sp"></span>
      <button type="button" class="btn" data-close>Cancelar</button>
      ${ro ? "" : '<button type="submit" class="btn btn-primary">Salvar anotação</button>'}
    </div>
  </form>`,
    (w) => {
      bindRichNotes(w);
      const edEl = $("#qnote-txt", w);
      if (edEl) edEl.addEventListener("input", () => {
        const sc = $("#qn-scope", w);
        if (sc) sc.hidden = false;
      });
      if (edEl && !ro) {
        setTimeout(() => {
          edEl.focus();
        }, 40);
      }
      w.addEventListener("click", (e) => {
        const b = e.target.closest("button");
        if (!b) return;
        if (b.dataset.act === "qnote-full") {
          const prev = occNotes(it, o.origDate, o.rec);
          const curVal = edEl ? getRichNoteVal(edEl) : prev;
          if (!ro && curVal !== prev) {
            const sc = o.rec ? ($('input[name="qn-scope-r"]:checked', w) || {}).value || "all" : "all";
            applyNotes(it, o.origDate, curVal, sc);
            putItem(it);
          }
          closeModal(w);
          openEditor(o.key);
        }
      });
      $("#qnoteform", w).addEventListener("submit", (e) => {
        e.preventDefault();
        if (ro) {
          closeModal(w);
          return;
        }
        const val = edEl ? getRichNoteVal(edEl) : "";
        const sc = o.rec ? ($('input[name="qn-scope-r"]:checked', w) || {}).value || "all" : "all";
        applyNotes(it, o.origDate, val, sc);
        it.history = [...it.history || [], { at: Date.now(), text: val ? "Anotação rápida atualizada" : "Anotação removida" }].slice(-30);
        putItem(it);
        closeModal(w);
        render();
        toast(val ? "Anotação rápida salva!" : "Anotação removida.");
      });
    },
    { cls: "sm" }
  );
}
export let CH_KEYS = null;
export function churchOf(pe) {
  if (!pe || pe.type !== "aniversario") return "";
  if (!CH_KEYS) {
    const fl = (x) => {
      const w = String(x || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/[^A-Z ]/g, " ").split(/\s+/).filter(Boolean);
      return w.length ? w[0] + " " + w[w.length - 1] : "";
    };
    const map = /* @__PURE__ */ new Map();
    for (const g of MEMBER_GROUPS) for (const [n, y, m, dd] of g.list()) {
      const k = fl(n) + "|" + dd + "|" + m;
      const cur = map.get(k);
      if (!cur) map.set(k, g.label);
      else if (!cur.split(" · ").includes(g.label)) map.set(k, cur + " · " + g.label);
    }
    CH_KEYS = { fl, map };
  }
  return CH_KEYS.map.get(CH_KEYS.fl(pe.name) + "|" + pe.day + "|" + pe.month) || "";
}
export function openPeopleDay(d, type) {
  const list = peopleOn(d)[type] || [];
  const anySA = type === "aniversario" && list.some((pe) => churchOf(pe));
  const ttl = `${PTYPES[type].label} · ${fmtDL(d)}`;
  showModal(
    `<div class="m-h"><span class="dot" style="--c:${safeColor(
      cat(PTYPES[type].cat).color
    )};width:14px;height:14px"></span><h2>${esc(type === "aniversario" ? ttl.toLocaleUpperCase("pt-BR") : ttl)}</h2></div>
  <div class="m-b">${list.length ? `<ul class="simple plist">${list.map(
      (pe) => `<li><span><span class="pname">${esc(pe.name)}</span>${pe.role ? ` <span class="muted small">· ${esc(pe.role)}</span>` : ""}${pe.year && type === "aniversario" ? ` <span class="muted small">· nasceu em ${pad(pe.day)}/${pad(pe.month)}/${pe.year} · ${+d.slice(0, 4) - pe.year} anos</span>` : ""}</span>${anySA ? `<span class="pe-sa">${churchOf(pe).split(" · ").map(esc).join("<br>")}</span>` : ""}${(pe.files || []).length ? `<button type="button" class="btn btn-sm pe-doc" data-pe-doc="${esc(pe.id)}" title="Abrir ${esc(pe.files[0].name)}">${ic("doc", 15)} ${/\.pdf$/i.test(pe.files[0].name || "") || pe.files[0].type === "application/pdf" ? "PDF" : "Documento"}</button>` : ""}${waBtn(pe)}</li>`
    ).join("")}</ul>` : '<p class="muted">Ninguém nesta data.</p>'}</div>
  <div class="m-f"><button class="btn btn-sm" data-close data-tab="datas">Editar lista</button><span class="sp"></span><button class="btn" data-close>Fechar</button></div>`,
    (w) => {
      w.addEventListener("click", (e) => {
        const b = e.target.closest("[data-pe-doc]");
        if (!b) return;
        e.preventDefault();
        e.stopPropagation();
        const pe = S.people.get(b.dataset.peDoc);
        if (pe && pe.files && pe.files[0]) openViewer(pe.files[0]);
      });
    },
    { cls: anySA ? "md" : "sm" }
  );
}
export let DURS = [5, 10, 15, 30, 45, 60, ...Array.from({ length: 22 }, (_, i) => 90 + i * 30)];
export function durOptions(cur) {
  const has = DURS.includes(cur);
  return (has ? "" : `<option value="" selected>${cur > 0 ? fmtDur(cur) + " (personalizado)" : "Personalizado"}</option>`) + DURS.map((m) => `<option value="${m}" ${m === cur ? "selected" : ""}>${fmtDur(m)}</option>`).join("");
}
export function openEditor(key, preset = {}) {
  if (Date.now() - S.suppressClick < 350) return;
  if (key && !S.edForce) {
    const po = findOcc(key);
    if (po && !po.isSub && po.item.prayer) {
      openPrayer(key);
      return;
    }
    if (po && !po.isSub && po.item.rotina) {
      openRotina((po.origDate || po.date).slice(0, 7), false, key);
      return;
    }
    if (po && !po.isSub && po.item.project && !S.edForce) {
      openProjectForm({ id: po.item.id });
      return;
    }
    if (po && !po.isSub && po.item.escala) {
      openEscalaForm({ itemId: po.item.id, occ: po.rec ? po.origDate : "" });
      return;
    }
  }
  if (key && key.startsWith("sub:")) {
    const so = findOcc(key);
    if (!so) return;
    key = parentKey(so.item);
  }
  if (!key && S.readOnly) {
    toast("Esta agenda está disponível só para leitura.");
    return;
  }
  const o = key ? findOcc(key) : null;
  if (key && !o) return;
  const base = o ? clone(o.item) : blankItem(preset);
  const initTarget = base.goal && typeof base.goal === "object" ? Math.max(1, +base.goal.target || 5) : 5;
  const d = {
    title: base.title || "",
    tstyle: clone(base.tstyle || {}),
    date: o ? o.date : base.date,
    start: o ? o.start : base.start,
    end: o ? o.end : base.end,
    status: o ? o.status : base.status,
    category: base.category,
    color: base.color || "",
    priority: base.priority || "media",
    recur: clone(base.recur || { freq: "none" }),
    reminder: +base.reminder || 0,
    fixed: !!base.fixed,
    deadline: base.deadline || "",
    autoResched: base.autoResched !== false,
    notes: o && isRec(base) ? occNotes(base, o.origDate, true) : base.notes || "",
    goal: (() => {
      const g = base.goal && typeof base.goal === "object" ? base.goal : {};
      const planned = Array.isArray(g.dates) && g.dates.length > 0;
      return {
        enabled: !!g.enabled,
        name: g.name || "",
        total: planned ? g.dates.length : g.enabled ? initTarget : 0,
        perWeek: Array.isArray(g.days) ? g.days.length : 0,
        days: Array.isArray(g.days) ? g.days.slice() : [],
        until: g.until || "",
        target: initTarget,
        done: Math.max(0, Math.min(initTarget, +g.done || 0)),
        legacy: !!g.enabled && !planned
      };
    })(),
    subtasks: clone(base.subtasks || []),
    links: clone(base.links || []),
    files: clone(base.files || []),
    lastDay: o ? o.date : base.date,
    scope: "one"
  };
  const spanEdit = !!(o && base.span && base.recur && base.recur.freq === "daily" && base.recur.until);
  if (spanEdit) {
    // evento único de vários dias: edita o período inteiro
    d.date = base.date;
    d.lastDay = base.recur.until;
    d.start = base.start;
    d.end = base.end;
    d.recur = { freq: "none" };
  }
  const ed = {
    o,
    base,
    rec: !!o && o.rec,
    d,
    goalCustom: !GOAL_CHOICES.includes(initTarget),
    newUploads: [],
    removed: [],
    saved: false,
    pickMonth: "",
    spanEdit,
    spanStatus: d.status
  };
  if (spanEdit) ed.rec = false;
  ed.notes0 = d.notes;
  showModal(
    `<form id="edform" class="pform" novalidate>${editorInner(ed)}</form>`,
    (w) => bindEditor(w, ed),
    {
      onClose: () => {
        if (!ed.saved) ed.newUploads.forEach(maybeDeleteAsset);
      }
    }
  );
}
export function editorInner(ed) {
  const d = ed.d;
  const ro = S.readOnly;
  const catOpts = ST().categories.map((c) => `<option value="${esc(c.id)}" ${c.id === d.category ? "selected" : ""}>${esc(c.name)}</option>`).join("");
  const seg = (name, val, opts) => `<div class="seg" role="group">${opts.map(([v, l]) => `<button type="button" data-seg="${name}" data-val="${v}" aria-pressed="${v === val}">${l}</button>`).join("")}</div>`;
  const freq = d.recur.freq || "none";
  const days = [0, 1, 2, 3, 4, 5, 6].map((g) => `<label><input type="checkbox" data-wday="${g}" ${(d.recur.days || []).includes(g) ? "checked" : ""}>${WD[g]}</label>`).join("");
  const hist = (ed.base.history || []).slice().reverse().slice(0, 8);
  const isNew = !ed.o;
  const moved = ed.o && ed.o.status === "reagendada";
  const share = `<span class="share"><a class="btn btn-sm" data-share="wa" target="_blank" rel="noopener" href="https://wa.me/">${ic(
    "wa",
    16
  )} WhatsApp</a><a class="btn btn-sm" data-share="mail" target="_blank" rel="noopener" href="mailto:">${ic(
    "mail",
    16
  )} E-mail</a></span>`;
  return `<div class="m-h"><span class="dot" id="ed-dot" style="--c:${safeColor(
    (d.color || cat(d.category).color)
  )};width:14px;height:14px"></span><input class="title" id="ed-title" placeholder="Nome da atividade" value="${esc(
    d.title
  )}" ${isNew ? "autofocus" : ""} aria-label="Nome da atividade"><span class="tfmt"><button type="button" class="tfmt-btn" id="ed-tfmt" aria-haspopup="true" aria-expanded="false" title="Formatar o nome" aria-label="Formatar o nome">${ic("type", 17)}</button><div class="tfmt-pop" id="ed-tfmt-pop" hidden>${tfmtPopHTML(d.tstyle)}</div></span></div>
<div class="m-b">${ed.o && !ed.o.isSub ? planStatusHTML(S.items.get(ed.o.id)) : ""}
  ${isNew ? `<div class="seg kind-seg" role="group"><button type="button" aria-pressed="true">Atividade</button><button type="button" data-act="to-study" aria-pressed="false">Estudos</button><button type="button" data-act="to-travel" aria-pressed="false">Viagem</button><button type="button" data-act="to-ferias" aria-pressed="false">Férias</button><button type="button" data-act="to-reservado" aria-pressed="false">Reservado</button><button type="button" data-act="to-holiday" aria-pressed="false">Feriado</button><button type="button" data-act="to-projeto" aria-pressed="false">Projeto</button><button type="button" data-act="to-escala" aria-pressed="false">Escala de pregação</button></div>` : ed.o && !ed.o.isSub && !ro ? `<div class="escf-convbar"><button type="button" class="btn btn-sm" data-act="to-escala-conv" data-conv-kind="item" data-conv-id="${esc(ed.o.id)}">Mudar para Escala de pregação</button></div>` : ""}
  ${moved ? `<div class="info">Esta repetição não foi concluída e foi remarcada.${ed.base.overrides && ed.base.overrides[ed.o.origDate] && S.items.get(ed.base.overrides[ed.o.origDate].movedTo) ? ` <button type="button" class="btn btn-sm" data-act="open-moved">Abrir a nova data</button>` : ""}</div>` : ""}
  ${ed.o && !ed.o.isSub ? studySessionHTML(S.items.get(ed.o.id), ed.o.origDate) : ""}
  <section class="ed-sec"><h3 class="ed-h">Quando</h3>
  <div class="form-grid">
    <label class="field" for="ed-date">${ed.rec ? "Data deste dia" : ed.spanEdit ? "Primeiro dia" : "Data"}<input type="date" id="ed-date" value="${d.date}" required></label>
    ${ed.rec ? "" : `<label class="field" for="ed-lastday">Último dia<input type="date" id="ed-lastday" value="${esc(d.lastDay || d.date)}"></label>`}
  </div>
  <div class="row3" style="grid-template-columns:repeat(3,minmax(0,1fr))">
    <label class="field" for="ed-start">Início<input type="time" id="ed-start" value="${d.start}" step="300"></label>
    <label class="field" for="ed-end">Fim<input type="time" id="ed-end" value="${d.end}" step="300"></label>
    <label class="field" for="ed-dur">Tempo da atividade<select id="ed-dur">${durOptions(toMin(d.end) - toMin(d.start))}</select></label>
  </div>
  ${ed.rec ? `<div class="check" style="gap:14px"><label class="check"><input type="radio" name="scope" value="one" checked> Horário só neste dia</label><label class="check"><input type="radio" name="scope" value="series"> Horário em todas as repetições</label></div>` : ""}
  <div id="ed-conflict"></div>
  </section>
  <section class="ed-sec"><h3 class="ed-h">Classificação</h3>
  <div class="form-grid">
    <label class="field" for="ed-cat">Categoria<select id="ed-cat">${catOpts}</select></label>
    <div class="field">Prioridade${seg("priority", d.priority, [
    ["alta", "Alta"],
    ["media", "Média"],
    ["baixa", "Baixa"]
  ])}</div>
  </div>
  <div class="field">Status${seg("status", d.status === "reagendada" ? "" : d.status, [
    ["planejada", "Planejada"],
    ["concluida", "Concluída"],
    ["pendente", "Pendente"],
    ["cancelada", "Cancelada"]
  ])}</div>
  <div class="field">Cor da atividade<div class="color-pick">
    <button type="button" class="color-btn" id="ed-color-btn" aria-haspopup="true" aria-expanded="false"><span class="cur" style="--c:${safeColor(d.color || cat(d.category).color)}"></span><svg class="i" viewBox="0 0 24 24" style="width:16px;height:16px"><path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.6-.8 1.6-1.6 0-.5-.2-.8-.4-1.1-.3-.3-.4-.7-.4-1.1 0-.9.7-1.6 1.6-1.6H16a5 5 0 0 0 5-5c0-4.1-4-7.6-9-7.6z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10" cy="7.5" r="1"/><circle cx="14.5" cy="7.5" r="1"/></svg><span class="lbl">${d.color ? "Cor própria" : "Cor da categoria"}</span></button>
    <div class="palette pop" id="ed-palette" role="group" aria-label="Cor da atividade" hidden>
    <button type="button" class="sw auto" data-color="" aria-pressed="${!d.color}" title="Usar a cor da categoria" aria-label="Usar a cor da categoria" style="--c:${safeColor(cat(d.category).color)}"></button>
    ${ACT_PALETTE.map((c) => `<button type="button" class="sw" data-color="${c}" aria-pressed="${d.color === c}" style="--c:${c}" aria-label="Cor ${c}"></button>`).join("")}
    <label class="sw custom${d.color && !ACT_PALETTE.includes(d.color) ? " on" : ""}" title="Escolher qualquer outra cor"><input type="color" id="ed-color" value="${safeColor(d.color || cat(d.category).color)}" aria-label="Escolher qualquer outra cor"></label>
    </div>
  </div></div>
  </section>
  <section class="ed-sec"><h3 class="ed-h">Repetição e lembrete</h3>
  <div class="form-grid">
    <label class="field" for="ed-freq">Repetir<select id="ed-freq">${[
    ["none", "Não repete"],
    ["daily", "Todos os dias"],
    ["weekdays", "Dias úteis (seg a sex)"],
    ["weekly", "Toda semana"],
    ["monthly", "Todo mês"],
    ["custom", "Dias escolhidos no calendário"]
  ].map(([v, l]) => `<option value="${v}" ${v === freq ? "selected" : ""}>${l}</option>`).join("")}</select></label>
    <label class="field" for="ed-rem">Lembrete<select id="ed-rem">${REMINDERS.map(
    ([v, l]) => `<option value="${v}" ${v === d.reminder ? "selected" : ""}>${l}</option>`
  ).join("")}</select></label>
  </div>
  <div id="ed-recur" ${freq === "none" || freq === "custom" ? "hidden" : ""} class="form-grid">
    <div class="field" id="ed-days" ${freq === "weekly" ? "" : "hidden"}>Dias da semana<div class="days">${days}</div></div>
    <label class="field" for="ed-until" id="ed-untilwrap" ${freq === "custom" ? "hidden" : ""}>Repetir até (opcional)<input type="date" id="ed-until" value="${esc(d.recur.until || "")}"></label>
  </div>
  <div class="field" id="ed-cal" ${freq === "custom" ? "" : "hidden"}>Clique nos dias em que a atividade acontece<div class="pick-wrap" id="ed-pick"></div></div>
  ${ed.o && !ed.o.isSub && S.items.has(ed.o.id) && isRec(S.items.get(ed.o.id)) ? occBtnsHTML(ed.o.id) : ""}
  <div class="form-grid">
    <label class="check"><input type="checkbox" id="ed-fixed" ${d.fixed ? "checked" : ""}> Tem prazo fixo</label>
    <label class="field" for="ed-deadline" id="ed-dlwrap" ${d.fixed ? "" : "hidden"}>Prazo final<input type="date" id="ed-deadline" value="${esc(d.deadline)}"></label>
  </div>
  <label class="check"><input type="checkbox" id="ed-auto" ${d.autoResched ? "checked" : ""}> Se não for concluída, remarcar para a próxima semana</label>
  </section>
  <div class="sect sect-subs"><h3>Subtarefas</h3><div class="subs" id="ed-subs"></div>${ro ? "" : `<div class="addlink" style="grid-template-columns:1fr auto"><input class="inp" id="sub-new" placeholder="Nova subtarefa (Enter adiciona)" aria-label="Nova subtarefa"><button type="button" class="btn btn-sm" data-act="addsub">Adicionar</button></div>`}</div>
  <section class="ed-sec"><h3 class="ed-h">Metas</h3><div class="sect goal-sect" id="ed-goal-sect">${goalHTML(ed)}</div></section>
  <section class="ed-sec"><h3 class="ed-h">Anotações</h3>${richNotesFieldHTML("ed-notes", "", d.notes || "", "Pauta, detalhes, o que levar…", ro)}${ed.rec && !ro ? noteScopeHTML("ed-nscope") : ""}</section>
  <div class="sect" id="ed-att-sect"><h3>Anexos</h3><div id="ed-att"></div>
    ${!ro ? `<div class="actions att-btn-row">
            <label class="btn btn-sm">${ic("pdf", 15)} PDF<input type="file" id="ed-file" multiple hidden accept="application/pdf,.pdf"></label>
            <label class="btn btn-sm">${ic("audio", 15)} Áudio<input type="file" id="ed-file4" multiple hidden accept="audio/*,.mp3,.m4a,.wav,.ogg,.aac,.opus,.flac"></label>
            <button type="button" class="btn btn-sm" id="btn-rec-audio" data-act="rec-audio">${ic("mic", 15)} <span>Gravar áudio</span></button>
            <label class="btn btn-sm">${ic("img", 15)} Fotos<input type="file" id="ed-file2" multiple hidden accept="image/*"></label>
            <label class="btn btn-sm">${ic("video", 15)} Vídeo<input type="file" id="ed-file3" multiple hidden accept="video/*,.mp4,.mov,.webm,.m4v"></label>
            <label class="btn btn-sm">${ic("doc", 15)} Outros arquivos<input type="file" id="ed-file5" multiple hidden accept="*/*"></label>
          </div>` : ""}
    <div class="addlink"><input class="inp" id="ln-url" placeholder="Link do YouTube, site, reunião…" aria-label="Endereço do link"><input class="inp" id="ln-label" placeholder="Nome (opcional)" aria-label="Nome do link"><button type="button" class="btn btn-sm" data-act="addlink">Adicionar</button></div>
  </div>
  ${hist.length ? `<div class="sect"><h3>Histórico</h3><ul class="hist">${hist.map((h) => `<li>${esc(h.text)} <span class="num">· ${new Date(h.at).toLocaleDateString("pt-BR")}</span></li>`).join("")}</ul></div>` : ""}
  <div class="err-msg" id="ed-err" role="alert"></div>
</div>
<div class="m-f">${!isNew && !ro ? `<button type="button" class="btn btn-danger btn-sm" data-act="del">Apagar</button>` : ""}${!isNew ? `<button type="button" class="btn btn-sm" data-act="copy-ed">${ic("copy", 16)} Copiar</button>` : ""}${share}<span class="sp"></span><button type="button" class="btn" data-close>Cancelar</button>${ro ? "" : `<button type="submit" class="btn btn-primary">${isNew ? "Criar atividade" : "Salvar"}</button>`}</div>`;
}
export let isYT = (u) => isYouTubeUrl(u);
export let GOAL_CHOICES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 14, 15, 20, 21, 25, 30, 40, 42, 50, 60, 90, 100];
export function goalOptionsHTML(cur, isCustom) {
  const val = Math.max(1, +cur || 5);
  const customSelected = isCustom || !GOAL_CHOICES.includes(val);
  return GOAL_CHOICES.map(
    (n) => `<option value="${n}" ${!customSelected && n === val ? "selected" : ""}>${n} ${plural(
      n,
      "vez até terminar",
      "vezes até terminar"
    )}</option>`
  ).join("") + `<option value="other" ${customSelected ? "selected" : ""}>Outro (digitar quantidade em número…)</option>`;
}
export function goalHTML(ed) {
  const d = ed.d;
  const g = d.goal || {};
  const ro = S.readOnly ? "disabled" : "";
  if (!g.enabled) {
    return `<div class="goal-bar"><button type="button" class="btn btn-sm goal-toggle-btn" data-act="toggle-goal" ${ro}>${ic("target", 14)}<span>Criar meta</span></button></div>`;
  }
  const total = +g.total || 0;
  const pw = +g.perWeek || 0;
  const pwOpts = `<option value="" ${pw ? "" : "selected"} disabled>Escolha</option>` + [1, 2, 3, 4, 5, 6, 7].map((n) => `<option value="${n}" ${n === pw ? "selected" : ""}>${n}x por semana</option>`).join("");
  return `<div class="goal-panel gl">
    <label class="field">Nome da meta<input id="ed-gl-name" class="inp" value="${esc(g.name || "")}" placeholder="Ex.: Treinar 50 vezes" maxlength="80" ${ro}></label>
    <label class="field">Quantas vezes você quer fazer?<input id="ed-gl-total" class="inp" type="number" min="1" max="999" inputmode="numeric" value="${total || ""}" placeholder="Ex.: 50" ${ro}></label>
    <div id="ed-gl-follow" ${total ? "" : "hidden"}>
      <div class="gl-row">
        <label class="field">Quantas vezes na semana?<select id="ed-gl-pw" class="inp" ${ro}>${pwOpts}</select></label>
        <label class="field">Limite final<input id="ed-gl-until" type="date" value="${esc(g.until || "")}" ${ro}></label>
      </div>
      <div class="field">Em quais dias<div class="gl-days" id="ed-gl-days">${goalDaysHTML(g.days || [])}</div></div>
      <div id="ed-gl-sum" class="gl-sum"></div>
      <div id="ed-gl-board"></div>
    </div>
    ${ro ? "" : `<div class="goal-actions-row"><span class="sp"></span><button type="button" class="btn btn-sm btn-danger" data-act="goal-off">Desativar meta</button></div>`}
  </div>`;
}

export function subsHTML(ed) {
  const ro = S.readOnly;
  const subs = ed.d.subtasks;
  const n = subs.length;
  const dis = ro ? "disabled" : "";
  if (!n) {
    return "";
  }
  return subs.map(
    (x, i) => `<div class="sub ${x.done ? "done" : ""}"><input type="checkbox" data-sub-done="${i}" ${x.done ? "checked" : ""} ${dis} aria-label="Feita"><span class="subno">${i + 1}/${n}</span><input class="inp sub-txt" data-sub-text="${i}" value="${esc(
      x.text
    )}" ${ro ? "readonly" : ""} aria-label="Subtarefa ${i + 1}"><input type="date" class="inp sub-date" data-sub-date="${i}" value="${esc(
      x.date || ""
    )}" ${dis} aria-label="Dia da subtarefa ${i + 1}"><input type="time" class="inp sub-time" data-sub-start="${i}" value="${esc(
      x.start || ""
    )}" step="300" ${dis} aria-label="Hora da subtarefa ${i + 1}"><select class="inp sub-dur" data-sub-dur="${i}" ${dis} aria-label="Tempo da subtarefa ${i + 1}">${durOptions(+x.dur || 30)}</select><a class="sh" data-share="wa" data-subi="${i}" href="https://wa.me/" target="_blank" rel="noopener" title="Enviar pelo WhatsApp">${ic(
      "wa",
      16
    )}</a><a class="sh" data-share="mail" data-subi="${i}" href="mailto:" target="_blank" rel="noopener" title="Enviar por e-mail">${ic(
      "mail",
      16
    )}</a>${ro ? "" : `<button type="button" data-rm-sub="${i}" aria-label="Remover subtarefa ${i + 1}">✕</button>`}</div>`
  ).join("");
}
export function attHTML(ed) {
  const d = ed.d;
  const size = (n) => n > 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB";
  const files = d.files.map((f, i) => {
    const cls = classifyFile(f);
    const actLabel = cls.category === "audio" ? "▶ Ouvir" : cls.category === "video" ? "▶ Assistir" : cls.category === "word" || cls.category === "excel" || cls.category === "ppt" || cls.category === "file" ? "Abrir / Baixar" : "Abrir";
    return `<div class="att">
      <span class="k" style="background:color-mix(in srgb, ${cls.color} 15%, var(--soft));color:${cls.color};border:1px solid color-mix(in srgb, ${cls.color} 32%, transparent);display:inline-flex;align-items:center;gap:4px">
        ${ic(cls.icon, 13)} ${esc(cls.badge)}
      </span>
      <span class="nm" title="${esc(f.name)}" style="cursor:pointer" data-view-file="${i}">${esc(f.name)}</span>
      <span class="muted small num">${size(f.size || 0)}</span>
      <button type="button" class="btn btn-sm btn-primary" data-view-file="${i}">${actLabel}</button>
      ${S.readOnly ? "" : `<button type="button" class="btn btn-sm btn-danger" data-rm-file="${i}" aria-label="Remover ${esc(
      f.name
    )}">Remover</button>`}
    </div>`;
  }).join("");
  const links = d.links.map((l, i) => {
    const yt = isYT(l.url);
    return `<div class="att">
      <span class="k" style="${yt ? "background:rgba(225,29,72,0.14);color:#E11D48;border:1px solid rgba(225,29,72,0.3);display:inline-flex;align-items:center;gap:4px" : ""}">${yt ? `${ic("yt", 14)} YouTube` : "Link"}</span>
      ${yt ? `<span class="nm" style="cursor:pointer;color:var(--accent);font-weight:600" data-play-yt="${i}" title="Clique para assistir dentro do sistema">${esc(
      l.label || "Vídeo do YouTube"
    )}</span>
            <button type="button" class="btn btn-sm btn-primary" data-play-yt="${i}">▶ Assistir</button>` : `<a class="nm" href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label || l.url)}</a>`}
      ${S.readOnly ? "" : `<button type="button" class="btn btn-sm btn-danger" data-rm-link="${i}">Remover</button>`}
    </div>`;
  }).join("");
  return files + links || "";
}
export function gcalLink(title, date, start, end, details) {
  const f = (dt, tm) => dt.replace(/-/g, "") + "T" + tm.replace(":", "") + "00";
  let tz = "America/Sao_Paulo";
  try {
    tz = Intl.DateTimeFormat().resolvedOptions().timeZone || tz;
  } catch {
  }
  return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(
    title
  )}&dates=${f(date, start)}/${f(date, end)}&details=${encodeURIComponent(details || "")}&ctz=${encodeURIComponent(tz)}`;
}
export function normRecur(r, date) {
  const freq = r.freq || "none";
  if (freq === "none") return { freq: "none" };
  if (freq === "custom") {
    const dates = [...new Set((r.dates || []).filter(validY))];
    dates.sort();
    return { freq, days: [], dates, until: dates[dates.length - 1] || date };
  }
  return { freq, days: freq === "weekly" ? r.days && r.days.length ? r.days : [dow(date)] : [], until: r.until || "" };
}
export function bindEditor(w, ed) {
  const d = ed.d;
  const f = $("#edform", w);
  if (ed.o) notesToTop(w);
  if (ed.base && ed.base.study && Array.isArray(ed.base.study.revs)) f.classList.add("is-study-ed");
  {
    const tp = $("#ed-st-topic", w);
    if (tp) {
      const saveTp = () => setStudyTopic(tp.dataset.stId, tp.dataset.stS0, tp.value.trim());
      tp.addEventListener("change", saveTp);
      tp.addEventListener("blur", saveTp);
      tp.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          tp.blur();
        }
      });
    }
    w.addEventListener("click", (e) => {
      const b = e.target.closest(".st-rv-sq[data-revdone]");
      if (!b) return;
      e.preventDefault();
      e.stopPropagation();
      const [rid, rs0, rri] = b.dataset.revdone.split("|");
      askRevRate(b, rid, rs0, +rri, () => {
        const box = $("#ed-st-revs", w);
        if (box) {
          const tmp = document.createElement("div");
          tmp.innerHTML = studySessionHTML(S.items.get(rid), rs0);
          box.replaceWith($("#ed-st-revs", tmp));
          const sm = $("#ed-st-sum", w), sm2 = $("#ed-st-sum", tmp);
          if (sm && sm2) sm.replaceWith(sm2);
        }
        render();
      });
    }, true);
    w.addEventListener("click", (e) => {
      const qa = e.target.closest("[data-stq-add], [data-stq-del]");
      if (!qa) return;
      e.preventDefault();
      const box = $("#ed-st-qs", w);
      if (!box) return;
      const rows = readStudyQs(box);
      if (qa.dataset.stqAdd !== void 0) rows.push({ q: "", a: "" });
      else rows.splice(+qa.dataset.stqDel, 1);
      setStudyQs(box.dataset.stId, box.dataset.stS0, rows.filter((x, i) => x.q || x.a || i === rows.length - 1 && qa.dataset.stqAdd !== void 0));
      box.innerHTML = studyQsRows(rows);
      const last = box.querySelectorAll("[data-stq-q]");
      if (qa.dataset.stqAdd !== void 0 && last.length) last[last.length - 1].focus();
    });
    w.addEventListener("change", (e) => {
      const box = e.target.closest("#ed-st-qs");
      if (!box) return;
      setStudyQs(box.dataset.stId, box.dataset.stS0, readStudyQs(box).filter((x) => x.q || x.a));
    });
  }
  {
    const btn = $("#ed-tfmt", w);
    const pop = $("#ed-tfmt-pop", w);
    const tin = $("#ed-title", w);
    const preview = () => {
      const ts = d.tstyle || {};
      tin.style.fontFamily = tFamily(ts.font);
      tin.style.textTransform = ts.upper ? "uppercase" : "";
      if (ts.bold) tin.style.setProperty("font-weight", "700", "important");
      else tin.style.removeProperty("font-weight");
      const col = (ts.align || "tl")[1];
      tin.style.textAlign = col === "c" ? "center" : col === "r" ? "right" : "";
      btn.classList.toggle("is-on", !!cleanTStyle(ts));
    };
    const setOpen = (v) => {
      pop.hidden = !v;
      btn.setAttribute("aria-expanded", String(v));
    };
    preview();
    if (S.readOnly) btn.disabled = true;
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      setOpen(pop.hidden);
    });
    const offTf = (e) => {
      if (!pop.isConnected) {
        document.removeEventListener("mousedown", offTf, true);
        return;
      }
      if (!pop.contains(e.target) && !btn.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", offTf, true);
    pop.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      e.preventDefault();
      e.stopPropagation();
      const ts = d.tstyle = d.tstyle || {};
      if (b.dataset.tfAl) {
        ts.align = b.dataset.tfAl;
        pop.querySelectorAll("[data-tf-al]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      } else if (b.dataset.tf === "reset") {
        d.tstyle = {};
        pop.innerHTML = tfmtPopHTML(d.tstyle);
      } else if (b.dataset.tf) {
        ts[b.dataset.tf] = !ts[b.dataset.tf];
        b.setAttribute("aria-pressed", String(!!ts[b.dataset.tf]));
      }
      preview();
    });
    pop.addEventListener("change", (e) => {
      e.stopPropagation();
      const ts = d.tstyle = d.tstyle || {};
      if (e.target.matches("[data-tf-font]")) ts.font = e.target.value;
      if (e.target.matches("[data-tf-size]")) ts.size = +e.target.value || 0;
      preview();
    });
    pop.addEventListener("input", (e) => e.stopPropagation());
    pop.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpen(false);
        btn.focus();
      }
    });
  }
  const paintColor = () => {
    const col = safeColor(d.color || cat(d.category).color);
    const dot = $("#ed-dot", w);
    if (dot) dot.style.setProperty("--c", col);
    $$(".palette [data-color]", w).forEach((x) => x.setAttribute("aria-pressed", String((x.dataset.color || "") === (d.color || ""))));
    const auto = $(".palette .sw.auto", w);
    if (auto) auto.style.setProperty("--c", safeColor(cat(d.category).color));
    const cust = $(".palette .sw.custom", w);
    if (cust) cust.classList.toggle("on", !!d.color && !ACT_PALETTE.includes(d.color));
    const cur = $("#ed-color-btn .cur", w);
    if (cur) cur.style.setProperty("--c", col);
    const lbl = $("#ed-color-btn .lbl", w);
    if (lbl) lbl.textContent = d.color ? "Cor própria" : "Cor da categoria";
  };
  const palPop = () => $("#ed-palette", w);
  const setPal = (open) => {
    const p = palPop();
    const btn = $("#ed-color-btn", w);
    if (!p || !btn) return;
    p.hidden = !open;
    btn.setAttribute("aria-expanded", String(open));
  };
  w.addEventListener("click", (e) => {
    if (e.target.closest("#ed-color-btn")) {
      const p = palPop();
      setPal(p && p.hidden);
      return;
    }
    const sw = e.target.closest(".palette [data-color]");
    if (sw) {
      d.color = sw.dataset.color || "";
      paintColor();
      setPal(false);
      return;
    }
    if (!e.target.closest(".color-pick")) setPal(false);
  });
  w.addEventListener("input", (e) => {
    if (e.target.id !== "ed-color") return;
    d.color = safeColor(e.target.value);
    paintColor();
  });
  bindRichNotes(w, (id, val) => {
    if (id === "ed-notes") {
      d.notes = val;
      const nsc = $("#ed-nscope", w);
      if (nsc) nsc.hidden = false;
    }
  });
  const refreshAtt = () => {
    $("#ed-att", w).innerHTML = attHTML(ed);
  };
  const refreshConflict = () => {
    const box = $("#ed-conflict", w);
    if (!d.date || !d.start || !d.end) {
      box.innerHTML = "";
      return;
    }
    const c = overlaps({ key: ed.o ? ed.o.key : "__new", start: d.start, end: d.end }, activeOn(d.date));
    box.innerHTML = c.length ? `<div class="info bad">Conflito de horário com ${c.map((x) => `“${esc(x.item.title)}” (${fmtH(x.start)}–${fmtH(x.end)})`).join(", ")}.</div>` : "";
  };
  const refreshSubs = () => {
    $("#ed-subs", w).innerHTML = subsHTML(ed);
  };
  const goalStart = () => {
    const bg = ed.base && ed.base.goal;
    if (ed.o && bg && Array.isArray(bg.dates) && bg.dates.length && d.date === ed.o.date) return bg.dates[0];
    return d.date;
  };
  const refreshGoalLive = () => {
    const g = d.goal || {};
    const sum = $("#ed-gl-sum", w);
    const board = $("#ed-gl-board", w);
    if (!g.enabled || !sum || !board) return;
    const total = +g.total || 0;
    if (!total) {
      sum.textContent = "";
      board.innerHTML = "";
      return;
    }
    if (!(g.days || []).length) {
      sum.className = "gl-sum";
      sum.textContent = "Escolha quantas vezes na semana.";
      board.innerHTML = "";
      return;
    }
    const plan = goalPlan(goalStart(), g.days, total, g.until);
    const names = g.days.map((x) => GOAL_WDN[x]).join(", ");
    if (!plan.dates.length) {
      sum.className = "gl-sum bad";
      sum.textContent = "O limite final precisa ser depois da data da atividade.";
      board.innerHTML = "";
      return;
    }
    if (!validY(g.until)) {
      sum.className = "gl-sum";
      sum.innerHTML = `${total} vezes · ${g.days.length}x por semana (${esc(names)}) · terminaria em <b>${fmtD(plan.dates[plan.dates.length - 1])}</b>. Escolha o limite final.`;
    } else if (!plan.fits) {
      sum.className = "gl-sum bad";
      sum.textContent = `Até ${fmtD(g.until)} cabem só ${plan.dates.length} de ${total} vezes com ${g.days.length}x por semana. Aumente as vezes na semana ou o limite final.`;
    } else {
      sum.className = "gl-sum";
      sum.innerHTML = `${total} vezes · ${g.days.length}x por semana (${esc(names)}) · de ${fmtD(plan.dates[0])} a ${fmtD(plan.dates[plan.dates.length - 1])} · limite ${fmtD(g.until)}`;
    }
    const saved = ed.o ? S.items.get(ed.o.id) : null;
    const ov = saved && saved.overrides || {};
    const savedDates = saved && saved.goal && saved.goal.dates || [];
    const cells = plan.dates.map((dt, i) => ({ i, date: dt, done: savedDates.includes(dt) && !!(ov[dt] && ov[dt].status === "concluida") }));
    board.innerHTML = goalCellsHTML(cells, saved && savedDates.length ? saved.id : "");
  };
  const refreshGoal = () => {
    const box = $("#ed-goal-sect", w);
    if (box) box.innerHTML = goalHTML(ed);
    refreshGoalLive();
  };
  setTimeout(refreshGoalLive, 0);
  f.addEventListener("input", (e) => {
    const t = e.target;
    const g = d.goal;
    if (!g || !g.enabled) return;
    if (t.id === "ed-gl-name") g.name = t.value;
    else if (t.id === "ed-gl-total") {
      g.total = Math.max(0, Math.min(999, parseInt(t.value, 10) || 0));
      const fw = $("#ed-gl-follow", w);
      if (fw) fw.hidden = !g.total;
      g.legacy = false;
    } else if (t.id === "ed-gl-pw") {
      g.perWeek = +t.value || 0;
      g.days = goalDefaultDays(d.date, g.perWeek);
      $("#ed-gl-days", w).innerHTML = goalDaysHTML(g.days);
      g.legacy = false;
    } else if (t.id === "ed-gl-until") g.until = t.value;
    else if (t.id !== "ed-date") return;
    refreshGoalLive();
  });
  f.addEventListener("click", (e) => {
    const g = d.goal;
    const dayBtn = e.target.closest("[data-gl-day]");
    if (dayBtn && g && g.enabled) {
      e.preventDefault();
      const v = +dayBtn.dataset.glDay;
      g.days = g.days.includes(v) ? g.days.filter((x) => x !== v) : [...g.days, v].sort((a, b) => a - b);
      g.perWeek = g.days.length;
      g.legacy = false;
      dayBtn.setAttribute("aria-pressed", String(g.days.includes(v)));
      const sel = $("#ed-gl-pw", w);
      if (sel) sel.value = g.perWeek ? String(g.perWeek) : "";
      refreshGoalLive();
      return;
    }
    const cell = e.target.closest("[data-gl-cell]");
    if (cell) {
      e.preventDefault();
      if (!cell.dataset.glCell) {
        toast("Salve a atividade para começar a marcar as vezes feitas.");
        return;
      }
      if (toggleGoalCell(cell.dataset.glCell, cell.dataset.glDate, +cell.dataset.glI)) {
        refreshGoalLive();
        render();
      }
    }
  });
  refreshSubs();
  const addSub = () => {
    const inp = $("#sub-new", w);
    const v = inp.value.trim();
    if (!v) return;
    d.subtasks.push({ id: uid(), text: v.slice(0, 160), done: false, date: "", start: "", dur: 30 });
    inp.value = "";
    refreshSubs();
    inp.focus();
  };
  f.addEventListener("keydown", (e) => {
    const t = e.target;
    if (e.key === "Enter" && (t.id === "sub-new" || t.id === "ed-goal-custom" || t.dataset.subText !== void 0 || t.id === "ln-url" || t.id === "ln-label")) {
      e.preventDefault();
      if (t.id === "sub-new") addSub();
      else if (t.id === "ed-goal-custom") t.blur();
      else if (t.id.startsWith("ln-")) $("[data-act=addlink]", w).click();
    }
  });
  ed.pickMonth = ed.pickMonth || (d.date || todayY()).slice(0, 8) + "01";
  const refreshPick = () => {
    const box = $("#ed-pick", w);
    if (!box) return;
    const m0 = ed.pickMonth;
    const c = parse(m0);
    const start = weekStart(m0);
    const sel2 = new Set(d.recur.dates || []);
    const t0 = todayY();
    let cells = "";
    for (let i = 0; i < 42; i++) {
      const x = addY(start, i);
      const out = parse(x).getMonth() !== c.getMonth();
      cells += `<button type="button" class="${out ? "out" : ""} ${x === t0 ? "today" : ""}" data-pick="${x}" aria-pressed="${sel2.has(x)}" aria-label="${fmtDL(x)}" ${out ? 'tabindex="-1"' : ""}>${parse(x).getDate()}</button>`;
    }
    const n = sel2.size;
    const list = [...sel2].sort();
    box.innerHTML = `<div class="pick-h"><button type="button" data-pickmove="-1" aria-label="Mês anterior">${ic(
      "left",
      16
    )}</button><span>${MONTHS[c.getMonth()]} ${c.getFullYear()}</span><button type="button" data-pickmove="1" aria-label="Próximo mês">${ic(
      "right",
      16
    )}</button></div>
    <div class="pick">${WD.map((x) => `<span>${x[0]}</span>`).join("")}${cells}</div>
    <p class="note" style="margin:0">${n ? `${n} ${plural(n, "dia escolhido", "dias escolhidos")}: ${list.slice(0, 8).map(fmtD).join(", ")}${n > 8 ? "…" : ""}` : "Nenhum dia escolhido ainda."} ${n ? '<button type="button" class="btn btn-sm" data-act="pick-clear">Limpar</button>' : ""}</p>`;
  };
  refreshPick();
  const shareText = () => {
    const plain = noteToPlain(d.notes);
    return `Olá! Você tem uma atividade ${d.date === todayY() ? "hoje" : "em " + fmtDW(d.date)}.
Atividade: ${d.title || "(sem nome)"}
Horário: ${fmtH(d.start)} às ${fmtH(d.end)}${plain ? "\nAnotações: " + plain.slice(0, 300) : ""}`;
  };
  const subText = (x) => {
    const i = d.subtasks.indexOf(x);
    return `Olá! Subtarefa ${i + 1}/${d.subtasks.length} da atividade “${d.title || "(sem nome)"}”.
Subtarefa: ${x.text}${x.date ? `
Dia: ${fmtDW(x.date)}` : ""}${x.start ? `
Horário: ${fmtH(x.start)} às ${fmtH(fromMin(Math.min(1439, toMin(x.start) + (+x.dur || 30))))}` : ""}`;
  };
  const setHref = (e) => {
    const t = e.target;
    const a = t.closest && t.closest("[data-share]");
    if (!a) return;
    const kind = a.dataset.share;
    const sub = a.dataset.subi !== void 0 ? d.subtasks[+a.dataset.subi] : null;
    if (sub) {
      const txt2 = subText(sub);
      a.href = kind === "wa" ? "https://wa.me/?text=" + encodeURIComponent(txt2) : kind === "mail" ? `mailto:?subject=${encodeURIComponent("Subtarefa: " + sub.text)}&body=${encodeURIComponent(txt2)}` : gcalLink(
        `${sub.text} (${d.title})`,
        sub.date || d.date,
        sub.start || d.start,
        fromMin(Math.min(1439, toMin(sub.start || d.start) + (+sub.dur || 30))),
        txt2
      );
      return;
    }
    const txt = shareText();
    a.href = kind === "wa" ? "https://wa.me/?text=" + encodeURIComponent(txt) : kind === "mail" ? `mailto:?subject=${encodeURIComponent("Agenda: " + (d.title || "atividade"))}&body=${encodeURIComponent(txt)}` : gcalLink(d.title || "Atividade", d.date, d.start, d.end, txt);
  };
  w.addEventListener("pointerdown", setHref, true);
  w.addEventListener("focusin", setHref);
  w.addEventListener("mouseover", setHref);
  const syncDur = () => {
    const sel2 = $("#ed-dur", w);
    if (sel2) sel2.innerHTML = durOptions(toMin(d.end) - toMin(d.start));
  };
  refreshAtt();
  refreshConflict();
  f.addEventListener("input", (e) => {
    const t = e.target;
    if (t.id === "ed-title") {
      d.title = t.value;
      if (d.goal?.enabled) refreshGoal();
    } else if (t.id === "ed-date") {
      const span0 = d.lastDay && d.date && d.lastDay > d.date ? dayDiff(d.date, d.lastDay) : 0;
      d.date = t.value;
      const ld = $("#ed-lastday", w);
      if (ld && validY(t.value)) {
        d.lastDay = span0 ? addY(t.value, span0) : (d.lastDay && d.lastDay >= t.value ? d.lastDay : t.value);
        ld.value = d.lastDay;
      }
      refreshConflict();
    } else if (t.id === "ed-lastday") {
      d.lastDay = t.value;
    } else if (t.id === "ed-start") {
      const dur = toMin(d.end) - toMin(d.start);
      d.start = t.value;
      if (dur > 0 && t.value) {
        d.end = fromMin(Math.min(1439, toMin(t.value) + dur));
        $("#ed-end", w).value = d.end;
      }
      syncDur();
      refreshConflict();
    } else if (t.id === "ed-end") {
      d.end = t.value;
      syncDur();
      refreshConflict();
    } else if (t.id === "ed-notes") d.notes = t.value;
    else if (t.dataset.subText !== void 0) {
      const x = d.subtasks[+t.dataset.subText];
      if (x) x.text = t.value;
    } else if (t.id === "ed-until") d.recur.until = t.value;
    else if (t.id === "ed-deadline") d.deadline = t.value;
    else if (t.id === "ed-goal-custom") {
      const raw = parseInt(t.value, 10);
      if (!isNaN(raw) && raw >= 1) {
        const targetVal = Math.min(9999, raw);
        const doneVal = Math.min(targetVal, Math.max(0, +d.goal?.done || 0));
        d.goal = { enabled: true, target: targetVal, done: doneVal };
        const rem = Math.max(0, targetVal - doneVal);
        const pct = Math.min(100, Math.round(doneVal / targetVal * 100));
        const pill = $(".goal-pill-mini", w);
        if (pill) pill.textContent = `${doneVal}/${targetVal}`;
        const hint = $(".goal-hint", w);
        if (hint) {
          hint.textContent = doneVal >= targetVal ? "🎉 Meta concluída! Todas as repetições foram cumpridas." : `Meta ativa: ${doneVal} ${plural(doneVal, "feita", "feitas")} · ${plural(rem, "falta", "faltam")} ${rem} para concluir`;
        }
        const stats = $("#ed-goal-stats", w);
        if (stats) {
          stats.innerHTML = `<div class="goal-stat-card is-done">
            <span class="goal-stat-lbl">Já feitas</span>
            <b class="goal-stat-val num">${doneVal}</b>
            <small>${plural(doneVal, "vez cumprida", "vezes cumpridas")}</small>
          </div>
          <div class="goal-stat-card is-rem">
            <span class="goal-stat-lbl">Faltam fazer</span>
            <b class="goal-stat-val num">${rem}</b>
            <small>${rem === 0 ? "meta 100% atingida!" : plural(rem, "vez restante", "vezes restantes")}</small>
          </div>
          <div class="goal-stat-card is-total">
            <span class="goal-stat-lbl">Total da meta</span>
            <b class="goal-stat-val num">${doneVal}/${targetVal}</b>
            <small>${pct}% concluído</small>
          </div>`;
        }
        const fill = $(".goal-progress-fill", w);
        if (fill) {
          fill.style.width = `${pct}%`;
          fill.classList.toggle("is-complete", doneVal >= targetVal);
        }
        const incBtn = $('[data-act="goal-inc"]', w);
        if (incBtn) incBtn.disabled = doneVal >= targetVal;
      }
    }
  });
  f.addEventListener("change", (e) => {
    const t = e.target;
    if (t.id === "ed-dur") {
      if (t.value) {
        d.end = fromMin(Math.min(1439, toMin(d.start) + +t.value));
        $("#ed-end", w).value = d.end;
        if (toMin(d.start) + +t.value > 1439) toast("A atividade termina às 23h59 para não passar da meia-noite.");
        syncDur();
        refreshConflict();
      }
    } else if (t.id === "ed-cat") {
      d.category = t.value;
      paintColor();
    } else if (t.id === "ed-rem") d.reminder = +t.value;
    else if (t.id === "ed-freq") {
      d.recur.freq = t.value;
      $("#ed-recur", w).hidden = t.value === "none" || t.value === "custom";
      $("#ed-days", w).hidden = t.value !== "weekly";
      $("#ed-cal", w).hidden = t.value !== "custom";
      $("#ed-untilwrap", w).hidden = t.value === "custom";
      if (t.value === "custom") {
        if (!(d.recur.dates || []).length) d.recur.dates = [d.date];
        refreshPick();
      }
      if (t.value === "weekly" && !(d.recur.days || []).length) {
        d.recur.days = [dow(d.date)];
        $$("[data-wday]", w).forEach((x) => x.checked = +x.dataset.wday === dow(d.date));
      }
      d.autoResched = t.value === "none";
      $("#ed-auto", w).checked = d.autoResched;
    } else if (t.dataset.wday !== void 0) {
      const g = +t.dataset.wday;
      const s = new Set(d.recur.days || []);
      t.checked ? s.add(g) : s.delete(g);
      d.recur.days = [...s];
    } else if (t.id === "ed-fixed") {
      d.fixed = t.checked;
      $("#ed-dlwrap", w).hidden = !t.checked;
      if (t.checked && !d.deadline) {
        d.deadline = d.date;
        $("#ed-deadline", w).value = d.date;
      }
    } else if (t.id === "ed-auto") d.autoResched = t.checked;
    else if (t.id === "ed-goal-target") {
      if (t.value === "other") {
        ed.goalCustom = true;
        refreshGoal();
        const customInp = $("#ed-goal-custom", w);
        if (customInp) {
          customInp.focus();
          customInp.select();
        }
      } else {
        ed.goalCustom = false;
        const targetVal = Math.max(1, +t.value || 1);
        d.goal = {
          enabled: true,
          target: targetVal,
          done: Math.min(targetVal, Math.max(0, +d.goal?.done || 0))
        };
        refreshGoal();
      }
    } else if (t.id === "ed-goal-custom") {
      const targetVal = Math.min(9999, Math.max(1, parseInt(t.value, 10) || 1));
      ed.goalCustom = true;
      d.goal = {
        enabled: true,
        target: targetVal,
        done: Math.min(targetVal, Math.max(0, +d.goal?.done || 0))
      };
      refreshGoal();
    } else if (t.name === "scope") d.scope = t.value;
    else if (t.id === "ed-file" || t.id === "ed-file2" || t.id === "ed-file3" || t.id === "ed-file4" || t.id === "ed-file5") {
      if (t.files) uploadFiles(t.files, ed, refreshAtt).then(() => t.value = "");
    } else if (t.dataset.subDate !== void 0) {
      const x = d.subtasks[+t.dataset.subDate];
      if (x) {
        x.date = t.value;
        if (t.value && !x.start) {
          x.start = d.start;
          x.dur = x.dur || 30;
          refreshSubs();
        }
      }
    } else if (t.dataset.subStart !== void 0) {
      const x = d.subtasks[+t.dataset.subStart];
      if (x) {
        x.start = validT(t.value) || "";
        if (x.start && !x.date) {
          x.date = d.date;
          refreshSubs();
        }
      }
    } else if (t.dataset.subDur !== void 0) {
      const x = d.subtasks[+t.dataset.subDur];
      if (x && t.value) x.dur = +t.value;
    } else if (t.dataset.subDone !== void 0) {
      const x = d.subtasks[+t.dataset.subDone];
      if (x) {
        x.done = t.checked;
        t.closest(".sub")?.classList.toggle("done", t.checked);
      }
    }
  });
  w.addEventListener("click", async (e) => {
    const b = e.target.closest("button, [data-close]");
    if (!b) return;
    if (b.dataset.pick) {
      const set = new Set(d.recur.dates || []);
      set.has(b.dataset.pick) ? set.delete(b.dataset.pick) : set.add(b.dataset.pick);
      d.recur.dates = [...set].sort();
      refreshPick();
      return;
    }
    if (b.dataset.pickmove) {
      const c = parse(ed.pickMonth);
      ed.pickMonth = ymd(new Date(c.getFullYear(), c.getMonth() + +b.dataset.pickmove, 1));
      refreshPick();
      return;
    }
    if (b.dataset.act === "pick-clear") {
      d.recur.dates = [];
      refreshPick();
      return;
    }
    if (b.dataset.seg) {
      const prevVal = d[b.dataset.seg];
      d[b.dataset.seg] = b.dataset.val;
      $$(`[data-seg="${b.dataset.seg}"]`, w).forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      if (b.dataset.seg === "status" && d.goal && d.goal.enabled && b.dataset.val !== prevVal) {
        const gt = Math.max(1, +d.goal.target || 1);
        let gd = Math.max(0, +d.goal.done || 0);
        if (b.dataset.val === "concluida" && prevVal !== "concluida") {
          gd = Math.min(gt, gd + 1);
        } else if (prevVal === "concluida" && b.dataset.val !== "concluida") {
          gd = Math.max(0, gd - 1);
        }
        d.goal = { ...d.goal, target: gt, done: gd };
        refreshGoal();
      }
    } else if (b.dataset.act === "toggle-goal") {
      const g0 = d.goal || {};
      d.goal = { ...g0, enabled: !g0.enabled, name: g0.name || "", total: g0.total || 0, perWeek: g0.perWeek || 0, days: g0.days || [], until: g0.until || "" };
      refreshGoal();
      const nm = $("#ed-gl-name", w);
      if (nm && d.goal.enabled) nm.focus();
    } else if (b.dataset.act === "goal-inc") {
      if (d.goal && d.goal.enabled) {
        const gt = Math.max(1, +d.goal.target || 1);
        const gd = Math.min(gt, Math.max(0, +d.goal.done || 0) + 1);
        d.goal = { ...d.goal, target: gt, done: gd };
        refreshGoal();
      }
    } else if (b.dataset.act === "goal-dec") {
      if (d.goal && d.goal.enabled) {
        const gt = Math.max(1, +d.goal.target || 1);
        const gd = Math.max(0, (+d.goal.done || 0) - 1);
        d.goal = { ...d.goal, target: gt, done: gd };
        refreshGoal();
      }
    } else if (b.dataset.act === "goal-reset") {
      if (d.goal && d.goal.enabled) {
        d.goal = { ...d.goal, done: 0 };
        refreshGoal();
      }
    } else if (b.dataset.act === "goal-off") {
      d.goal = { ...d.goal || { target: 5, done: 0 }, enabled: false };
      refreshGoal();
    } else if (b.dataset.viewFile !== void 0) openViewer(d.files[+b.dataset.viewFile]);
    else if (b.dataset.playYt !== void 0) {
      const ln = d.links[+b.dataset.playYt];
      if (ln) openYouTubeViewer(ln.url, ln.label);
    } else if (b.dataset.act === "rec-audio") {
      toggleAudioRecording(b, ed, refreshAtt);
    } else if (b.dataset.rmFile !== void 0) {
      const [x] = d.files.splice(+b.dataset.rmFile, 1);
      if (x) ed.removed.push(x.id);
      refreshAtt();
    } else if (b.dataset.rmLink !== void 0) {
      d.links.splice(+b.dataset.rmLink, 1);
      refreshAtt();
    } else if (b.dataset.act === "addlink") {
      let url = $("#ln-url", w).value.trim();
      const label = $("#ln-label", w).value.trim();
      if (!url) return;
      if (!/^https?:\/\//i.test(url)) url = "https://" + url;
      try {
        new URL(url);
      } catch {
        toast("Esse link não parece válido.");
        return;
      }
      d.links.push({ url, label });
      $("#ln-url", w).value = "";
      $("#ln-label", w).value = "";
      refreshAtt();
    } else if (b.dataset.act === "del") deleteFromEditor(ed, w);
    else if (b.dataset.act === "addsub") addSub();
    else if (b.dataset.rmSub !== void 0) {
      d.subtasks.splice(+b.dataset.rmSub, 1);
      refreshSubs();
    } else if (b.dataset.act === "to-study") {
      const p = {
        date: d.date,
        start: d.start,
        end: d.end,
        title: d.title,
        notes: d.notes
      };
      closeModal(w);
      openStudy(null, p);
    } else if (b.dataset.act === "to-travel") {
      const p = { date: d.date, start: d.start, title: d.title };
      closeModal(w);
      openTravel(null, p);
    } else if (b.dataset.act === "to-holiday") {
      const p = { date: d.date, start: d.start, end: d.end, title: d.title, notes: d.notes };
      closeModal(w);
      openHoliday(null, p);
    } else if (b.dataset.act === "copy-ed") {
      const o = findOcc(ed.o.key);
      if (o) {
        closeModal(w);
        copyOcc(o, null);
      }
    } else if (b.dataset.act === "open-moved") {
      const nid = ed.base.overrides[ed.o.origDate].movedTo;
      closeModal(w);
      openEditor(nid);
    }
  });
  const attSect = $("#ed-att-sect", w);
  if (attSect && !S.readOnly) {
    attSect.addEventListener("dragover", (e) => {
      e.preventDefault();
      attSect.classList.add("is-dragover");
    });
    attSect.addEventListener("dragleave", () => {
      attSect.classList.remove("is-dragover");
    });
    attSect.addEventListener("drop", (e) => {
      e.preventDefault();
      attSect.classList.remove("is-dragover");
      if (e.dataTransfer?.files?.length) {
        uploadFiles(e.dataTransfer.files, ed, refreshAtt);
      }
    });
  }
  f.addEventListener("submit", (e) => {
    e.preventDefault();
    saveEditor(ed, w);
  });
}
export let activeRecorder = null;
export async function toggleAudioRecording(btn, ed, refresh) {
  if (activeRecorder && activeRecorder.recorder.state === "recording") {
    activeRecorder.recorder.stop();
    return;
  }
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    toast('Gravação de áudio não suportada neste navegador. Use "Anexar áudio".', "warn");
    return;
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const mimeCandidates = ["audio/mp4", "audio/webm;codecs=opus", "audio/webm", "audio/ogg"];
    const supportedMime = mimeCandidates.find((m) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported?.(m)) || "";
    const recorder = supportedMime ? new MediaRecorder(stream, { mimeType: supportedMime }) : new MediaRecorder(stream);
    const chunks = [];
    activeRecorder = { recorder, stream, chunks };
    btn.classList.add("btn-danger");
    const span = btn.querySelector("span");
    if (span) span.textContent = "⏹ Parar e salvar áudio";
    toast("🎙️ Gravando áudio… Clique novamente no botão para finalizar e anexar.");
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };
    recorder.onstop = async () => {
      stream.getTracks().forEach((tr) => tr.stop());
      activeRecorder = null;
      btn.classList.remove("btn-danger");
      if (span) span.textContent = "Gravar áudio";
      if (!chunks.length) return;
      const finalMime = recorder.mimeType || supportedMime || "audio/mp4";
      const ext = finalMime.includes("mp4") || finalMime.includes("aac") ? "m4a" : finalMime.includes("ogg") ? "ogg" : "webm";
      const blob = new Blob(chunks, { type: finalMime });
      const stamp = (/* @__PURE__ */ new Date()).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }).replace(":", "h");
      const name = `Audio-${stamp}.${ext}`;
      toast(`Salvando “${name}”…`);
      try {
        const r = await FileStore.put(blob, name);
        ed.d.files.push({ ...r, name, type: finalMime, size: blob.size });
        ed.newUploads.push(r.id);
        refresh();
        toast(`“${name}” gravado e anexado!`);
      } catch {
        toast("Não foi possível salvar o áudio gravado.", "warn");
      }
    };
    recorder.start();
  } catch {
    toast("Permissão de microfone negada ou indisponível.", "warn");
  }
}
export async function uploadFiles(list, ed, refresh) {
  const m = FileStore.mode();
  for (const orig of [...list]) {
    const name = orig.name;
    let file = orig;
    const resolvedType = inferMimeType(name, orig.type);
    if (resolvedType.startsWith("image/") && orig.size > 1.8 * 1048576 && !/\.svg$/i.test(name)) {
      try {
        file = await compressImage(orig);
      } catch {
        file = orig;
      }
    }
    const lim = FileStore.limit(m);
    if (file.size > lim) {
      toast(`“${name}” passa de ${Math.round(lim / 1048576)} MB. Para vídeos longos, recomendamos colar o link do YouTube ou Drive.`, "warn");
      continue;
    }
    toast(`Anexando “${name}”…`);
    try {
      const r = await FileStore.put(file, name);
      ed.d.files.push({ ...r, name, type: inferMimeType(name, file.type || resolvedType), size: file.size });
      ed.newUploads.push(r.id);
      refresh();
      toast(`“${name}” anexado com sucesso.`);
    } catch {
      toast(`Não foi possível anexar “${name}”.`, "warn");
    }
  }
}
export function saveEditor(ed, w) {
  const d = ed.d;
  const err = $("#ed-err", w);
  if (!d.title.trim()) {
    err.textContent = "Dê um nome à atividade.";
    $("#ed-title", w).focus();
    return;
  }
  if (!validY(d.date) || !validT(d.start) || !validT(d.end)) {
    err.textContent = "Preencha data, início e fim.";
    return;
  }
  if (toMin(d.end) <= toMin(d.start)) {
    err.textContent = "O fim precisa ser depois do início.";
    return;
  }
  if (d.recur.freq !== "custom" && d.recur.until && d.recur.until < d.date) {
    err.textContent = "A data final da repetição precisa ser depois do início.";
    return;
  }
  if (d.recur.freq === "custom" && !(d.recur.dates || []).length) {
    err.textContent = "Escolha no calendário pelo menos um dia para repetir.";
    return;
  }
  try {
    if (+d.reminder && "Notification" in window && Notification.permission === "default") {
      Notification.requestPermission().catch(() => {
      });
    }
  } catch {
  }
  let goalPlanRes = null;
  const gd0 = d.goal || {};
  if (gd0.enabled && !(gd0.legacy && !(gd0.days || []).length)) {
    const bg = ed.base && ed.base.goal;
    const gStart = ed.o && bg && Array.isArray(bg.dates) && bg.dates.length && d.date === ed.o.date ? bg.dates[0] : d.date;
    if (!String(gd0.name || "").trim()) {
      err.textContent = "Escreva o nome da meta.";
      $("#ed-gl-name", w)?.focus();
      return;
    }
    if (!(+gd0.total >= 1)) {
      err.textContent = "Diga quantas vezes você quer fazer.";
      $("#ed-gl-total", w)?.focus();
      return;
    }
    if (!(gd0.days || []).length) {
      err.textContent = "Escolha quantas vezes na semana a meta deve ser agendada.";
      $("#ed-gl-pw", w)?.focus();
      return;
    }
    if (!validY(gd0.until)) {
      err.textContent = "Escolha o limite final da meta.";
      $("#ed-gl-until", w)?.focus();
      return;
    }
    goalPlanRes = goalPlan(gStart, gd0.days, +gd0.total, gd0.until);
    if (!goalPlanRes.fits) {
      err.textContent = goalPlanRes.dates.length ? `Até ${fmtD(gd0.until)} cabem só ${goalPlanRes.dates.length} de ${gd0.total} vezes. Aumente as vezes na semana ou o limite final.` : "O limite final precisa ser depois da data da atividade.";
      return;
    }
  }
  const isNew = !ed.o;
  const it = isNew ? ed.base : clone(S.items.get(ed.o.id));
  if (!it) {
    closeModal(w);
    return;
  }
  const edNotesEl = $("#ed-notes", w);
  if (edNotesEl) d.notes = getRichNoteVal(edNotesEl);
  const wasRec = isRec(it);
  const hist = [];
  Object.assign(it, {
    subtasks: d.subtasks.filter((x) => String(x.text || "").trim()),
    title: d.title.trim(),
    tstyle: cleanTStyle(d.tstyle),
    category: d.category,
    color: d.color || "",
    priority: d.priority,
    reminder: +d.reminder || 0,
    fixed: d.fixed,
    deadline: d.fixed ? d.deadline : "",
    autoResched: d.autoResched,
    goal: goalPlanRes ? {
      enabled: true,
      name: String(gd0.name).trim(),
      target: goalPlanRes.dates.length,
      perWeek: gd0.days.length,
      days: gd0.days.slice().sort((a, b) => a - b),
      until: gd0.until,
      dates: goalPlanRes.dates,
      done: 0
    } : gd0.enabled ? {
      enabled: true,
      name: String(gd0.name || "").trim(),
      target: Math.max(1, +gd0.total || +gd0.target || 1),
      done: Math.max(0, Math.min(Math.max(1, +gd0.total || +gd0.target || 1), +gd0.done || 0))
    } : { enabled: false, target: 5, done: 0 },
    links: d.links,
    files: d.files
  });
  const lastDay = !ed.rec && validY(d.lastDay) ? d.lastDay : d.date;
  if (lastDay < d.date) {
    err.textContent = "O último dia precisa ser igual ou depois da data.";
    return;
  }
  const multi = lastDay > d.date;
  if (multi && d.recur.freq !== "none") {
    err.textContent = "Um evento de vários dias não se repete. Em “Repetir”, escolha “Não repete”, ou deixe o último dia igual à data.";
    return;
  }
  if (multi || ed.spanEdit) {
    if (multi) {
      // evento único que passa por vários dias: uma faixa só ligando todos os dias
      const prevOv = it.overrides || {};
      const ov = {};
      for (let x = d.date; x <= lastDay; x = addY(x, 1)) {
        if (ed.spanEdit && d.status === ed.spanStatus) {
          if (prevOv[x] && prevOv[x].status) ov[x] = { status: prevOv[x].status };
        } else if (d.status && d.status !== "planejada" && d.status !== "reagendada") ov[x] = { status: d.status };
      }
      Object.assign(it, { date: d.date, start: d.start, end: d.end, status: "planejada", recur: { freq: "daily", days: [], until: lastDay }, overrides: ov, span: true });
      hist.push(isNew ? `Criada de ${fmtDW(d.date)} a ${fmtDW(lastDay)}` : `Período: ${fmtDW(d.date)} a ${fmtDW(lastDay)}, ${fmtH(d.start)}–${fmtH(d.end)}`);
    } else {
      Object.assign(it, { date: d.date, start: d.start, end: d.end, status: d.status && d.status !== "reagendada" ? d.status : "planejada", recur: normRecur(d.recur, d.date), overrides: {}, span: false });
      if (it.recur.freq === "custom") it.date = it.recur.dates[0];
      hist.push("Passou a ser de um dia só");
    }
  } else if (isNew) {
    Object.assign(it, {
      date: d.date,
      start: d.start,
      end: d.end,
      status: d.status || "planejada",
      recur: normRecur(d.recur, d.date)
    });
    if (it.recur.freq === "custom") it.date = it.recur.dates[0];
    if (isRec(it) && d.status && d.status !== "planejada") it.overrides = { [d.date]: { status: d.status } };
    hist.push("Criada");
  } else if (wasRec) {
    const o = ed.o;
    const newRecur = normRecur(d.recur, it.date);
    if (newRecur.freq === "none") {
      Object.assign(it, {
        date: d.date,
        start: d.start,
        end: d.end,
        status: d.status === "reagendada" ? "planejada" : d.status,
        recur: newRecur,
        overrides: {}
      });
      hist.push("Deixou de repetir");
    } else {
      it.recur = newRecur;
      it.overrides = it.overrides || {};
      if (newRecur.freq === "custom") it.date = newRecur.dates[0];
      const ov = { ...it.overrides[o.origDate] || {} };
      if (d.scope === "series") {
        if (d.start !== it.start || d.end !== it.end) hist.push(`Horário da série alterado para ${fmtH(d.start)}–${fmtH(d.end)}`);
        it.start = d.start;
        it.end = d.end;
        delete ov.start;
        delete ov.end;
      } else if (d.start !== o.start || d.end !== o.end) {
        ov.start = d.start;
        ov.end = d.end;
        hist.push(`${fmtD(o.origDate)}: horário alterado para ${fmtH(d.start)}–${fmtH(d.end)}`);
      }
      if (d.date !== o.date) {
        ov.date = d.date;
        hist.push(`${fmtD(o.origDate)}: movida para ${fmtDW(d.date)}`);
      }
      if (d.status && d.status !== o.status) {
        ov.status = d.status;
        hist.push(`${fmtD(o.origDate)}: marcada como ${STATUS[d.status].toLowerCase()}`);
      }
      if (Object.keys(ov).length) it.overrides[o.origDate] = ov;
    }
  } else {
    if (d.status && d.status !== it.status) hist.push(`Marcada como ${STATUS[d.status].toLowerCase()}`);
    if (d.date !== it.date || d.start !== it.start || d.end !== it.end) {
      hist.push(`Horário alterado para ${fmtDW(d.date)} ${fmtH(d.start)}–${fmtH(d.end)}`);
      it.kept = false;
    }
    Object.assign(it, {
      date: d.date,
      start: d.start,
      end: d.end,
      status: d.status || it.status,
      recur: normRecur(d.recur, d.date)
    });
    if (isRec(it)) it.overrides = {};
    if (it.recur.freq === "custom") it.date = it.recur.dates[0];
  }
  if (d.notes !== ed.notes0) {
    const nsc = ed.rec ? ($('input[name="ed-nscope-r"]:checked', w) || {}).value || "all" : "all";
    applyNotes(it, ed.o && ed.rec ? ed.o.origDate : it.date, d.notes, nsc);
  }
  if (goalPlanRes) {
    const ds = goalPlanRes.dates;
    const ov0 = it.overrides || {};
    const keep = {};
    ds.forEach((x) => {
      if (ov0[x]) keep[x] = ov0[x];
    });
    if (isNew && d.status === "concluida") keep[ds[0]] = { status: "concluida" };
    const bg = ed.base && ed.base.goal;
    const changed = !bg || !Array.isArray(bg.dates) || bg.dates.join() !== ds.join();
    Object.assign(it, { date: ds[0], start: d.start, end: d.end, status: "planejada", recur: { freq: "custom", days: [], until: "", dates: ds }, overrides: keep, span: false });
    it.goal.done = goalStats(it).done;
    if (changed) hist.push(`Meta “${it.goal.name}”: ${ds.length} vezes, ${it.goal.perWeek}x por semana, até ${fmtD(it.goal.until)}`);
  }
  if (hist.length) {
    it.history = [...it.history || [], ...hist.map((text) => ({ at: Date.now(), text }))].slice(-30);
  }
  ed.saved = true;
  putItem(it);
  ed.removed.forEach(maybeDeleteAsset);
  closeModal(w);
  render();
  toast(isNew ? `“${it.title}” criada para ${fmtDW(d.date)}, ${fmtH(d.start)}.` : "Alterações salvas.");
  warnConflicts(d.date, d.start, d.end, ed.o ? ed.o.key : it.id);
}
export function deleteSeriesFrom(id, from) {
  const it0 = S.items.get(id);
  if (!it0) return null;
  if (from <= it0.date) {
    delItem(id);
    return "all";
  }
  const it = clone(it0);
  const r = { ...it.recur || {} };
  if (r.freq === "custom") {
    r.dates = (r.dates || []).filter((x) => x < from);
    if (!r.dates.length) {
      delItem(id);
      return "all";
    }
    if (it.goal && Array.isArray(it.goal.dates)) {
      it.goal = { ...it.goal, dates: it.goal.dates.filter((x) => x < from) };
      it.goal.target = it.goal.dates.length;
    }
  } else {
    const prev = addY(from, -1);
    if (!r.until || r.until > prev) r.until = prev;
  }
  it.recur = r;
  for (const k of Object.keys(it.overrides || {})) if (k >= from) delete it.overrides[k];
  it.history = [...it.history || [], { at: Date.now(), text: `Repetições apagadas a partir de ${fmtD(from)}` }].slice(-30);
  putItem(it);
  return "from";
}
export async function deleteFromEditor(ed, w) {
  const o = ed.o;
  if (o.rec) {
    const v = await ask("Apagar atividade que se repete", `“${o.item.title}” se repete. O que você quer apagar?`, [
      { label: "Cancelar", value: null },
      { label: "Somente este dia", value: "one" },
      { label: "Todas deste dia em diante", value: "from", kind: "btn-danger" }
    ]);
    if (!v) return;
    if (v === "from") {
      const res = deleteSeriesFrom(o.id, o.origDate);
      ed.saved = true;
      closeModal(w);
      render();
      toast(res === "all" ? "Atividade apagada (todas as repetições)." : `Repetições apagadas de ${fmtDW(o.origDate)} em diante. Os dias anteriores continuam. ⌘+Z desfaz.`);
      return;
    }
    if (v === "one") {
      const it = clone(S.items.get(o.id));
      if (it) {
        it.overrides = it.overrides || {};
        it.overrides[o.origDate] = { ...it.overrides[o.origDate] || {}, deleted: true };
        it.history = [...it.history || [], { at: Date.now(), text: `${fmtD(o.origDate)}: apagada` }].slice(-30);
        putItem(it);
      }
    } else delItem(o.id);
  } else {
    const v = await ask("Apagar atividade", `Apagar “${o.item.title}” e seus anexos? Isso não pode ser desfeito.`, [
      { label: "Cancelar", value: null },
      { label: "Apagar", value: "yes", kind: "btn-danger" }
    ]);
    if (!v) return;
    delItem(o.id);
  }
  ed.saved = true;
  closeModal(w);
  render();
  toast("Atividade apagada.");
}
export function formatFileSize(n) {
  if (!n || n <= 0) return "";
  return n > 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB";
}
export function openYouTubeViewer(url, label) {
  const ytId = extractYouTubeId(url);
  if (!ytId) {
    window.open(url, "_blank", "noopener");
    return;
  }
  const title = label || "Vídeo do YouTube";
  const embedUrl = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(ytId)}?autoplay=1&rel=0&playsinline=1`;
  showModal(
    `<div class="viewer-h">
    <div style="display:flex;align-items:center;gap:8px;min-width:0">
      <span class="k" style="background:rgba(225,29,72,0.15);color:#E11D48;padding:3px 8px;border-radius:6px;font-size:12px;font-weight:700;display:inline-flex;align-items:center;gap:4px">
        ${ic("yt", 14)} YouTube
      </span>
      <b style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(title)}</b>
    </div>
    <div style="display:flex;gap:6px;flex-shrink:0">
      <a class="btn btn-sm" href="${esc(url)}" target="_blank" rel="noopener">Abrir no YouTube ↗</a>
      <button class="btn btn-sm" data-close>Fechar</button>
    </div>
  </div>
  <div class="viewer-b" style="padding:16px;display:flex;flex-direction:column;align-items:center;justify-content:center;background:#090b12">
    <div style="width:100%;max-width:860px;aspect-ratio:16/9;border-radius:14px;overflow:hidden;box-shadow:0 16px 40px rgba(0,0,0,0.5);background:#000">
      <iframe
        src="${embedUrl}"
        title="${esc(title)}"
        style="width:100%;height:100%;border:0"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
        allowfullscreen
      ></iframe>
    </div>
  </div>`,
    null,
    { cls: "viewer" }
  );
}
export function openViewer(f) {
  if (!f) return;
  let objUrl = null;
  const cls = classifyFile(f);
  const sizeStr = formatFileSize(f.size || 0);
  showModal(
    `<div class="viewer-h">
    <div style="display:flex;align-items:center;gap:8px;min-width:0">
      <span class="k" style="background:color-mix(in srgb, ${cls.color} 15%, var(--soft));color:${cls.color};padding:3px 8px;border-radius:6px;font-size:12px;font-weight:700;display:inline-flex;align-items:center;gap:4px;flex-shrink:0">
        ${ic(cls.icon, 14)} ${esc(cls.badge)}
      </span>
      <b style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(f.name)}</b>
      ${sizeStr ? `<span class="muted small num" style="flex-shrink:0">(${sizeStr})</span>` : ""}
    </div>
    <div style="display:flex;gap:6px;flex-shrink:0">
      <button class="btn btn-sm" data-act="fdl">${ic("dl", 16)} Baixar</button>
      <button class="btn btn-sm" data-close>Fechar</button>
    </div>
  </div>
  <div class="viewer-b" id="vb"><p class="muted">Carregando…</p></div>`,
    async (w) => {
      const box = $("#vb", w);
      let cachedBlob = await FileStore.localBlob(f.id);
      const handleDownload = async () => {
        try {
          const b = cachedBlob || await FileStore.blob(f);
          cachedBlob = b;
          triggerBrowserDownload(f.name, b);
        } catch {
          window.open(FileStore.streamUrl(f, true), "_blank", "noopener");
        }
      };
      w.addEventListener("click", (e) => {
        if (e.target.closest("[data-act=fdl]")) {
          handleDownload();
        }
      });
      if (cls.category === "audio") {
        const audioSrc = cachedBlob ? objUrl = URL.createObjectURL(cachedBlob) : FileStore.streamUrl(f);
        box.innerHTML = `<div style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;padding:36px 20px;width:100%;max-width:520px;margin:0 auto;text-align:center">
        <div style="width:72px;height:72px;border-radius:22px;background:linear-gradient(135deg,#8B5CF6,#2A4CDB);color:#fff;display:grid;place-items:center;box-shadow:0 12px 28px rgba(139,92,246,0.35)">
          ${ic("audio", 34)}
        </div>
        <div>
          <div style="font-weight:700;font-size:16px;color:var(--ink);word-break:break-word">${esc(f.name)}</div>
          <div class="muted small" style="margin-top:4px">Player de Áudio Integrado${sizeStr ? ` · ${sizeStr}` : ""}</div>
        </div>
        <audio src="${audioSrc}" controls autoplay preload="metadata" style="width:100%;height:44px;border-radius:10px"></audio>
      </div>`;
        const audioEl = box.querySelector("audio");
        if (audioEl && !cachedBlob) {
          audioEl.addEventListener("error", async () => {
            try {
              cachedBlob = await FileStore.blob(f);
              objUrl = URL.createObjectURL(cachedBlob);
              audioEl.src = objUrl;
              audioEl.play().catch(() => {
              });
            } catch {
            }
          }, { once: true });
        }
        return;
      }
      if (cls.category === "video") {
        const videoSrc = cachedBlob ? objUrl = URL.createObjectURL(cachedBlob) : FileStore.streamUrl(f);
        box.innerHTML = `<div style="display:flex;flex-direction:column;align-items:center;justify-content:center;width:100%;padding:8px">
        <video src="${videoSrc}" controls autoplay playsinline preload="metadata" style="max-width:100%;max-height:72vh;border-radius:12px;background:#000;box-shadow:0 14px 36px rgba(0,0,0,0.4)"></video>
      </div>`;
        const videoEl = box.querySelector("video");
        if (videoEl && !cachedBlob) {
          videoEl.addEventListener("error", async () => {
            try {
              cachedBlob = await FileStore.blob(f);
              objUrl = URL.createObjectURL(cachedBlob);
              videoEl.src = objUrl;
              videoEl.play().catch(() => {
              });
            } catch {
            }
          }, { once: true });
        }
        return;
      }
      let blob;
      try {
        blob = cachedBlob || await FileStore.blob(f);
        cachedBlob = blob;
      } catch {
        box.innerHTML = `<p class="muted">Não foi possível carregar este arquivo.</p>`;
        return;
      }
      objUrl = URL.createObjectURL(blob);
      if (cls.category === "image") {
        box.innerHTML = `<img src="${objUrl}" alt="${esc(f.name)}" style="max-width:100%;max-height:75vh;border-radius:10px;object-fit:contain">`;
      } else if (cls.category === "pdf") {
        try {
          await renderPdf(blob, box);
        } catch {
          box.innerHTML = `<iframe src="${objUrl}" title="${esc(f.name)}" style="width:100%;height:75vh;border:0"></iframe>`;
        }
      } else if (/\.csv$/i.test(f.name)) {
        try {
          const text = await blob.text();
          const lines = text.split(/\r?\n/).filter((l) => l.trim()).slice(0, 100);
          const sep = lines[0]?.includes(";") ? ";" : ",";
          const tableRows = lines.map((line, rIdx) => {
            const cols = line.split(sep);
            const tag = rIdx === 0 ? "th" : "td";
            return `<tr>${cols.map((c) => `<${tag} style="padding:7px 10px;border:1px solid var(--line);text-align:left;font-size:13px">${esc(c.replace(/^"|"$/g, ""))}</${tag}>`).join("")}</tr>`;
          }).join("");
          box.innerHTML = `<div style="width:100%;padding:12px;overflow:auto">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;gap:8px;flex-wrap:wrap">
            <span class="muted small">Pré-visualização da planilha CSV (${lines.length} linhas exibidas)</span>
            <button type="button" class="btn btn-sm btn-primary" data-act="fdl">${ic("dl", 15)} Abrir no Excel / Numbers</button>
          </div>
          <table style="width:100%;border-collapse:collapse;background:var(--surface);border-radius:8px;overflow:hidden">${tableRows}</table>
        </div>`;
        } catch {
          box.innerHTML = `<p class="muted">Use o botão Baixar para abrir a planilha no Excel.</p>`;
        }
      } else if (cls.category === "text") {
        const pre = document.createElement("pre");
        pre.style.cssText = "width:100%;padding:16px;margin:0;white-space:pre-wrap;word-break:break-word;font-size:13.5px;line-height:1.5";
        pre.textContent = await blob.text();
        box.innerHTML = "";
        box.appendChild(pre);
      } else {
        const appHint = cls.category === "word" ? "Microsoft Word, Apple Pages ou Editor de Documentos" : cls.category === "excel" ? "Microsoft Excel, Apple Numbers ou Planilhas" : cls.category === "ppt" ? "PowerPoint, Apple Keynote ou Apresentações" : "aplicativo padrão do seu dispositivo";
        box.innerHTML = `<div style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:40px 20px;text-align:center;max-width:460px;margin:0 auto">
        <div style="width:68px;height:68px;border-radius:20px;background:color-mix(in srgb, ${cls.color} 16%, var(--soft));color:${cls.color};display:grid;place-items:center;border:1px solid color-mix(in srgb, ${cls.color} 35%, transparent)">
          ${ic(cls.icon, 32)}
        </div>
        <div>
          <div style="font-weight:700;font-size:16px;color:var(--ink);word-break:break-word">${esc(f.name)}</div>
          <div class="muted small" style="margin-top:6px;line-height:1.45">
            ${esc(cls.label)}${sizeStr ? ` (${sizeStr})` : ""}. Clique abaixo para abrir diretamente no <b>${appHint}</b> do seu MacBook, iPad, iPhone ou computador.
          </div>
        </div>
        <button type="button" class="btn btn-primary" data-act="fdl" style="padding:10px 18px;font-size:14px">
          ${ic("dl", 17)} Abrir / Baixar ${esc(cls.badge)}
        </button>
      </div>`;
      }
    },
    {
      cls: "viewer",
      onClose: () => {
        if (objUrl) URL.revokeObjectURL(objUrl);
      }
    }
  );
}
export function openActivityAttachment(key, filterKind = "all") {
  const o = findOcc(key);
  const it = o ? o.item : S.items.get(String(key).split("@")[0]);
  if (!it) return;
  const files = it.files || [];
  const links = it.links || [];
  if (filterKind === "yt") {
    const ytLinks = links.filter((l) => isYouTubeUrl(l.url));
    if (ytLinks.length === 1) {
      openYouTubeViewer(ytLinks[0].url, ytLinks[0].label || it.title);
      return;
    }
  } else if (filterKind === "link") {
    const webLinks = links.filter((l) => !isYouTubeUrl(l.url));
    if (webLinks.length === 1) {
      window.open(webLinks[0].url, "_blank", "noopener");
      return;
    }
  } else if (filterKind !== "all") {
    const matched = files.filter((f) => {
      const c = classifyFile(f).category;
      if (filterKind === "doc") return c === "word" || c === "excel" || c === "ppt" || c === "text" || c === "file";
      return c === filterKind;
    });
    if (matched.length === 1) {
      openViewer(matched[0]);
      return;
    }
  }
  if (files.length === 1 && links.length === 0) {
    openViewer(files[0]);
    return;
  }
  if (files.length === 0 && links.length === 1) {
    if (isYouTubeUrl(links[0].url)) openYouTubeViewer(links[0].url, links[0].label || it.title);
    else window.open(links[0].url, "_blank", "noopener");
    return;
  }
  const fileRows = files.map((f, i) => {
    const cls = classifyFile(f);
    const act = cls.category === "audio" ? "▶ Ouvir" : cls.category === "video" ? "▶ Assistir" : "Abrir";
    return `<div class="att" style="padding:8px 10px;border:1px solid var(--line);border-radius:10px;background:var(--surface)">
      <span class="k" style="background:color-mix(in srgb, ${cls.color} 15%, var(--soft));color:${cls.color};display:inline-flex;align-items:center;gap:4px">
        ${ic(cls.icon, 13)} ${esc(cls.badge)}
      </span>
      <span class="nm" style="cursor:pointer;font-weight:600" data-open-f="${i}">${esc(f.name)}</span>
      <span class="muted small num">${formatFileSize(f.size || 0)}</span>
      <button type="button" class="btn btn-sm btn-primary" data-open-f="${i}">${act}</button>
    </div>`;
  }).join("");
  const linkRows = links.map((l, i) => {
    const yt = isYouTubeUrl(l.url);
    return `<div class="att" style="padding:8px 10px;border:1px solid var(--line);border-radius:10px;background:var(--surface)">
      <span class="k" style="${yt ? "background:rgba(225,29,72,0.15);color:#E11D48" : ""};display:inline-flex;align-items:center;gap:4px">
        ${yt ? `${ic("yt", 14)} YouTube` : "Link"}
      </span>
      ${yt ? `<span class="nm" style="cursor:pointer;font-weight:600" data-open-yt="${i}">${esc(l.label || "Vídeo do YouTube")}</span>
             <button type="button" class="btn btn-sm btn-primary" data-open-yt="${i}">▶ Assistir</button>` : `<a class="nm" href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label || l.url)}</a>
             <a class="btn btn-sm" href="${esc(l.url)}" target="_blank" rel="noopener">Abrir ↗</a>`}
    </div>`;
  }).join("");
  showModal(
    `<div class="m-h">
    <span class="dot" style="--c:${safeColor(colorOf(it))};width:14px;height:14px"></span>
    <h2>Anexos de “${esc(it.title)}”</h2>
  </div>
  <div class="m-b" style="display:flex;flex-direction:column;gap:8px">
    ${fileRows}${linkRows}
  </div>
  <div class="m-f">
    <button type="button" class="btn btn-sm" data-act="edit-full">Editar atividade</button>
    <span class="sp"></span>
    <button type="button" class="btn" data-close>Fechar</button>
  </div>`,
    (w) => {
      w.addEventListener("click", (e) => {
        const b = e.target.closest('[data-open-f], [data-open-yt], [data-act="edit-full"]');
        if (!b) return;
        if (b.dataset.openF !== void 0) {
          openViewer(files[+b.dataset.openF]);
        } else if (b.dataset.openYt !== void 0) {
          const ln = links[+b.dataset.openYt];
          if (ln) openYouTubeViewer(ln.url, ln.label || it.title);
        } else if (b.dataset.act === "edit-full") {
          closeModal(w);
          openEditor(key);
        }
      });
    },
    { cls: "sm" }
  );
}
export function openResched(key) {
  const sg = suggestAll().find((x) => x.o.key === key);
  if (!sg) return;
  const o = sg.o;
  const dur0 = Math.max(5, toMin(o.end) - toMin(o.start));
  const v = { date: sg.date || addY(todayY(), 1), start: sg.start || o.start, dur: dur0 };
  showModal(
    `<form id="rsform" novalidate><div class="m-h"><span class="dot" style="--c:${safeColor(
      colorOf(o.item)
    )};width:14px;height:14px"></span><h2>Remarcar “${esc(o.item.title)}”</h2></div>
  <div class="m-b">
    <p class="muted" style="margin:0">Era ${fmtDL(o.date)}, ${fmtH(o.start)}–${fmtH(o.end)}.${o.item.fixed && o.item.deadline ? ` Prazo fixo: ${fmtD(o.item.deadline)}.` : ""}</p>
    ${sg.conflict ? `<div class="info bad">${esc(sg.conflict)}</div>` : `<div class="info">Sugestão da agenda: ${fmtDL(sg.date)}, ${fmtH(sg.start)}. Você pode trocar.</div>`}
    <div class="form-grid" style="grid-template-columns:1.3fr 1fr 1fr"><label class="field" for="rs-date">Nova data<input type="date" id="rs-date" value="${v.date}"></label><label class="field" for="rs-start">Início<input type="time" id="rs-start" value="${v.start}" step="300"></label><label class="field" for="rs-dur">Tempo<select id="rs-dur">${durOptions(v.dur)}</select></label></div>
    <div id="rs-free"></div><div id="rs-conf"></div><div class="err-msg" id="rs-err" role="alert"></div>
  </div>
  <div class="m-f"><span class="sp"></span><button type="button" class="btn" data-close>Cancelar</button><button type="submit" class="btn btn-primary">Confirmar remarcação</button></div></form>`,
    (w) => {
      const upd = () => {
        const d = validY($("#rs-date", w).value);
        const st = validT($("#rs-start", w).value);
        const free = $("#rs-free", w);
        const conf = $("#rs-conf", w);
        if (!d) {
          free.innerHTML = "";
          conf.innerHTML = "";
          return;
        }
        const stt = ST();
        const ws = toMin(stt.workStart);
        const we = toMin(stt.workEnd);
        const busy = activeOn(d).filter((x) => x.key !== o.key).map((x) => [toMin(x.start), toMin(x.end)]).concat(travelSegs(d).map((x) => [x.s, x.e])).sort((a, b) => a[0] - b[0]);
        const gaps = [];
        let cur = ws;
        for (const [a, b] of busy) {
          if (a > cur) gaps.push([cur, Math.min(a, we)]);
          cur = Math.max(cur, b);
          if (cur >= we) break;
        }
        if (cur < we) gaps.push([cur, we]);
        const ok = gaps.filter(([a, b]) => b - a >= v.dur);
        free.innerHTML = `<p class="note" style="margin:0">Horários livres em ${fmtDW(d)} (${stt.workStart}–${stt.workEnd}): ${ok.length ? ok.map(
          ([a, b]) => `<button type="button" class="btn btn-sm" data-rs-pick="${fromMin(a)}">${fmtH(fromMin(a))}–${fmtH(
            fromMin(b)
          )}</button>`
        ).join(" ") : "nenhum com esse tempo."}</p>`;
        if (st) {
          const c = overlaps(
            { key: o.key, start: st, end: fromMin(Math.min(1439, toMin(st) + v.dur)) },
            activeOn(d).filter((x) => x.id !== o.id)
          );
          conf.innerHTML = c.length ? `<div class="info bad">Conflita com ${c.map((x) => `“${esc(x.item.title)}” (${fmtH(x.start)}–${fmtH(x.end)})`).join(", ")}.</div>` : "";
        }
      };
      upd();
      w.addEventListener("input", upd);
      w.addEventListener("change", (e) => {
        const t = e.target;
        if (t.id === "rs-dur" && t.value) v.dur = +t.value;
        upd();
      });
      w.addEventListener("click", (e) => {
        const b = e.target.closest("[data-rs-pick]");
        if (b) {
          $("#rs-start", w).value = b.dataset.rsPick;
          upd();
        }
      });
      $("#rsform", w).addEventListener("submit", (e) => {
        e.preventDefault();
        const d = validY($("#rs-date", w).value);
        const st = validT($("#rs-start", w).value);
        const err = $("#rs-err", w);
        if (!d || !st) {
          err.textContent = "Escolha a nova data e o horário.";
          return;
        }
        if (d < todayY()) {
          err.textContent = "Escolha uma data de hoje em diante.";
          return;
        }
        const s2 = { o, date: d, start: st, end: fromMin(Math.min(1439, toMin(st) + v.dur)) };
        const nid = applySug(s2);
        closeModal(w);
        render();
        toast(`“${o.item.title}” remarcada para ${fmtDW(d)}, ${fmtH(st)}.`);
        if (nid) warnConflicts(d, s2.start, s2.end, nid);
      });
    },
    {}
  );
}
export async function seed() {
  if (S.readOnly) return;
  if (S.items.size) {
    const v = await ask(
      "Restaurar modelo da agenda",
      "Deseja restaurar as atividades do modelo da semana na sua agenda?",
      [
        { label: "Cancelar", value: null },
        { label: "Restaurar modelo", value: "y", kind: "btn-primary" }
      ]
    );
    if (!v) return;
  }
  const model = buildModelData2();
  S.settings = model.settings;
  Store.write("settings");
  for (const it of model.items) putItem(it);
  S.cursor = todayY();
  S.tab = "agenda";
  render();
  toast("Atividades do modelo carregadas com sucesso!");
}
export async function copyText(t) {
  try {
    await navigator.clipboard.writeText(t);
    toast("Resumo copiado.");
  } catch {
    showModal(
      `<div class="m-h"><h2>Copie o resumo</h2></div><div class="m-b"><textarea class="inp" rows="9" readonly style="width:100%">${esc(
        t
      )}</textarea></div><div class="m-f"><span class="sp"></span><button class="btn" data-close>Fechar</button></div>`,
      (w) => {
        const a = $("textarea", w);
        a.focus();
        a.select();
      },
      { cls: "sm" }
    );
  }
}
export function openNotifHistory() {
  let filter = "all";
  const getList = () => {
    if (filter === "unread") return S.notifs.filter((n) => !n.read);
    if (filter === "read") return S.notifs.filter((n) => n.read);
    return S.notifs;
  };
  const renderContent = (w) => {
    const list = getList();
    const box = $("#notif-hist-list", w);
    const subTitle = $("#notif-hist-sub", w);
    if (subTitle) {
      subTitle.textContent = `${S.notifs.length} ${plural(S.notifs.length, "notificação registrada", "notificações registradas")}`;
    }
    if (!box) return;
    if (!list.length) {
      box.innerHTML = `<div style="text-align:center;padding:36px 16px;color:var(--muted)">
      <svg class="i" viewBox="0 0 24 24" style="width:36px;height:36px;margin:0 auto 10px;opacity:0.4;display:block">
        <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" />
      </svg>
      <p style="margin:0;font-weight:600;font-size:14px">Nenhuma notificação encontrada</p>
      <p style="margin:4px 0 0;font-size:12.5px">${filter === "unread" ? "Você não possui notificações pendentes." : "Seu histórico está limpo."}</p>
    </div>`;
      return;
    }
    box.innerHTML = list.map((n) => {
      const d = new Date(n.at);
      const dateStr = d.toLocaleString("pt-BR", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
      });
      const isReminder = n.type === "reminder" || (n.title || "").toLowerCase().includes("lembrete");
      return `<div class="nrow ${n.read ? "" : "unread"}" style="display:flex;align-items:flex-start;gap:12px;padding:12px 14px;border-bottom:1px solid var(--line);background:${n.read ? "transparent" : "rgba(79, 70, 229, 0.05)"};position:relative;">
        <div style="flex:none;margin-top:2px;">
          <span style="display:inline-grid;place-items:center;width:28px;height:28px;border-radius:8px;background:${n.read ? "var(--soft)" : "rgba(79, 70, 229, 0.15)"};color:${n.read ? "var(--muted)" : "var(--accent)"};font-size:14px">
            ${isReminder ? "🔔" : "📌"}
          </span>
        </div>
        <div style="flex:1;min-width:0">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:3px">
            <span style="font-weight:700;font-size:13.5px;color:var(--ink)">${esc(n.title)}</span>
            ${!n.read ? '<span style="flex:none;font-size:10px;font-weight:700;padding:1.5px 6px;border-radius:10px;background:#EC4899;color:#fff">Pendente</span>' : ""}
          </div>
          <div style="font-size:13px;color:var(--ink);line-height:1.45;word-break:break-word">${esc(n.body)}</div>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:6px">
            <span class="muted small num" style="font-size:11.5px">${dateStr}</span>
            ${!n.read ? `<button type="button" class="btn btn-sm" data-mark-one="${n.id}" style="height:24px;padding:0 8px;font-size:11px">Marcar como lida</button>` : ""}
          </div>
        </div>
      </div>`;
    }).join("");
  };
  showModal(
    `<div class="m-h" style="display:flex;align-items:center;gap:10px;">
    <svg class="i" viewBox="0 0 24 24" style="width:20px;height:20px;color:var(--accent)"><path d="M12 8v4l3 3m6-3a9 9 0 1 1-18 0 9 9 0 0 1 18 0z"/></svg>
    <div>
      <h2 style="font-size:17px;margin:0;font-weight:700">Histórico de Notificações</h2>
      <span class="muted small" id="notif-hist-sub">${S.notifs.length} ${plural(S.notifs.length, "notificação registrada", "notificações registradas")}</span>
    </div>
  </div>
  <div class="m-b" style="padding:0">
    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 14px;border-bottom:1px solid var(--line);background:var(--bg);flex-wrap:wrap">
      <div class="seg" role="group">
        <button type="button" data-hist-filter="all" aria-pressed="true">Todas (${S.notifs.length})</button>
        <button type="button" data-hist-filter="unread" aria-pressed="false">Pendentes (${S.notifs.filter((n) => !n.read).length})</button>
        <button type="button" data-hist-filter="read" aria-pressed="false">Lidas</button>
      </div>
      <div style="display:flex;gap:6px">
        ${S.notifs.some((n) => !n.read) ? '<button type="button" class="btn btn-sm" data-act="hist-readall">Marcar todas lidas</button>' : ""}
        ${S.notifs.length ? '<button type="button" class="btn btn-sm btn-danger" data-act="hist-clear">Limpar histórico</button>' : ""}
      </div>
    </div>
    <div id="notif-hist-list" style="max-height:55vh;overflow-y:auto"></div>
  </div>
  <div class="m-f">
    <span class="sp"></span>
    <button type="button" class="btn btn-primary" data-close>Fechar</button>
  </div>`,
    (w) => {
      renderContent(w);
      w.addEventListener("click", async (e) => {
        const b = e.target.closest("button");
        if (!b) return;
        if (b.dataset.histFilter) {
          filter = b.dataset.histFilter;
          $$("[data-hist-filter]", w).forEach((btn) => btn.setAttribute("aria-pressed", String(btn === b)));
          renderContent(w);
          return;
        }
        if (b.dataset.markOne) {
          const id = b.dataset.markOne;
          const notif = S.notifs.find((n) => n.id === id);
          if (notif) {
            notif.read = true;
            Store.write("notifs");
            updateHeader();
            renderContent(w);
          }
          return;
        }
        if (b.dataset.act === "hist-readall") {
          S.notifs = S.notifs.map((n) => ({ ...n, read: true }));
          Store.write("notifs");
          updateHeader();
          renderContent(w);
          toast("Todas as notificações foram marcadas como lidas.");
          return;
        }
        if (b.dataset.act === "hist-clear") {
          const ok = await ask("Limpar notificações", "Deseja apagar todo o histórico de notificações?", [
            { label: "Cancelar", value: null },
            { label: "Apagar tudo", value: "y", kind: "btn-danger" }
          ]);
          if (!ok) return;
          S.notifs = [];
          Store.write("notifs");
          updateHeader();
          renderContent(w);
          toast("Histórico de notificações limpo.");
          return;
        }
      });
    }
  );
}
