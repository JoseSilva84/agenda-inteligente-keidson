// @ts-nocheck
import { toast as sonnerToast } from 'sonner';
import { api, getStoredAuth } from '../services/api';
import { esc, ic, pad, plural, todayY, triggerBrowserDownload, uid, validY } from './agendaHelpers';
import { S, ST, Store } from './agendaCore';
import { addPerson, putItem, render } from './agendaRenderers';
import { blankItem, closeModal, diffDaysY, showModal } from './agendaModals';

export function inferMimeType(name, fallbackType) {
  if (fallbackType && fallbackType !== "application/octet-stream") return fallbackType;
  const ext = String(name || "").toLowerCase().split(".").pop() || "";
  const map = {
    pdf: "application/pdf",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    png: "image/png",
    webp: "image/webp",
    gif: "image/gif",
    svg: "image/svg+xml",
    heic: "image/heic",
    mp4: "video/mp4",
    m4v: "video/mp4",
    mov: "video/quicktime",
    webm: "video/webm",
    avi: "video/x-msvideo",
    mkv: "video/x-matroska",
    mp3: "audio/mpeg",
    m4a: "audio/mp4",
    aac: "audio/aac",
    wav: "audio/wav",
    ogg: "audio/ogg",
    oga: "audio/ogg",
    opus: "audio/opus",
    flac: "audio/flac",
    doc: "application/msword",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    xls: "application/vnd.ms-excel",
    xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    csv: "text/csv",
    ppt: "application/vnd.ms-powerpoint",
    pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    txt: "text/plain",
    md: "text/markdown",
    json: "application/json",
    zip: "application/zip",
    rar: "application/vnd.rar"
  };
  return map[ext] || fallbackType || "application/octet-stream";
}
export let DEFAULT_SETTINGS = () => ({
  kind: "settings",
  mode: "confirm",
  workStart: "08:00",
  workEnd: "18:00",
  workDays: [1, 2, 3, 4, 5],
  categories: [
    { id: "trabalho", name: "Trabalho", color: "#2F5BEA" },
    { id: "estudos", name: "Estudos", color: "#8B5CF6" },
    { id: "saude", name: "Saúde", color: "#0E9F6E" },
    { id: "pessoal", name: "Pessoal", color: "#E8811A" },
    { id: "reunioes", name: "Reuniões", color: "#DB3F78" },
    { id: "feriado", name: "Feriado", color: "#1E3A8A" },
    { id: "aniversariantes", name: "Aniversariantes", color: "#E0A100" },
    { id: "diasprof", name: "Dias profissionais", color: "#0F8C8C" }
  ]
});
export let PASTOR_AVATAR_KEY = "agenda-pastor-avatar";
export function getPastorAvatar() {
  try {
    return localStorage.getItem(PASTOR_AVATAR_KEY) || "/pastor.jpg";
  } catch {
    return "/pastor.jpg";
  }
}
export function setPastorAvatar(dataUrl) {
  try {
    localStorage.setItem(PASTOR_AVATAR_KEY, dataUrl);
    window.dispatchEvent(new CustomEvent("pastor-avatar-changed", { detail: dataUrl }));
  } catch {
  }
}
export function resetPastorAvatar() {
  try {
    localStorage.removeItem(PASTOR_AVATAR_KEY);
    window.dispatchEvent(new CustomEvent("pastor-avatar-changed", { detail: "/pastor.jpg" }));
  } catch {
  }
}
export function normSettings(s) {
  const d = DEFAULT_SETTINGS();
  let cats = Array.isArray(s?.categories) && s.categories.length ? s.categories : d.categories;
  if (!s?.categoryDefaultsMigrated) {
    const existing = new Map(cats.map((c) => [c.id, c]));
    cats = [
      ...d.categories.map((c) => existing.get(c.id) || c),
      ...cats.filter((c) => !d.categories.some((base) => base.id === c.id))
    ];
  }
  if (!s?.specialCats || !cats.some((c) => c.id === "feriado")) {
    for (const k of d.categories.filter((c) => c.id === "aniversariantes" || c.id === "diasprof" || c.id === "feriado")) {
      if (!cats.some((c) => c.id === k.id)) cats = [...cats, k];
    }
  }
  return {
    ...d,
    ...s,
    mode: "confirm",
    specialCats: true,
    categoryDefaultsMigrated: true,
    kind: "settings",
    categories: cats,
    workDays: Array.isArray(s?.workDays) ? s.workDays : d.workDays
  };
}
export function toast(msg, kind) {
  if (kind === "warn") {
    sonnerToast.warning(msg);
  } else {
    sonnerToast(msg);
  }
}
export function browserNotify(title, body) {
  try {
    if ("Notification" in window && Notification.permission === "granted") {
      new Notification(title, { body, tag: title + body, requireInteraction: true });
    }
  } catch {
  }
}
export let audioCtx = null;
export function initAudio() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!audioCtx && Ctx) audioCtx = new Ctx();
    if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
  } catch {
  }
}
export function chime() {
  try {
    if (!audioCtx) return;
    const t = audioCtx.currentTime;
    [880, 1175, 880].forEach((f, i) => {
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.frequency.value = f;
      o.type = "sine";
      g.gain.setValueAtTime(1e-4, t + i * 0.22);
      g.gain.exponentialRampToValueAtTime(0.25, t + i * 0.22 + 0.02);
      g.gain.exponentialRampToValueAtTime(1e-4, t + i * 0.22 + 0.2);
      o.connect(g).connect(audioCtx.destination);
      o.start(t + i * 0.22);
      o.stop(t + i * 0.22 + 0.22);
    });
  } catch {
  }
}
export function blobToB64(b) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result).split(",")[1] || "");
    r.onerror = () => rej(r.error);
    r.readAsDataURL(b);
  });
}
export function b64ToBlob(b64, type) {
  const bin = atob(b64);
  const u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return new Blob([u], { type: type || "application/octet-stream" });
}
export function compressImage(file, max = 1800, q = 0.82) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * k);
      c.height = Math.round(img.height * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      c.toBlob((b) => b ? res(b) : rej(new Error("blob")), "image/jpeg", q);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      rej(new Error("img"));
    };
    img.src = url;
  });
}
export let FileStore = {
  idb: null,
  openIdb() {
    if (this.idb) return this.idb;
    this.idb = new Promise((res, rej) => {
      const r = indexedDB.open("agenda-arquivos", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("files");
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    return this.idb;
  },
  async idbOp(mode, fn) {
    const db = await this.openIdb();
    return new Promise((res, rej) => {
      const tx = db.transaction("files", mode);
      const req = fn(tx.objectStore("files"));
      tx.oncomplete = () => res(req && req.result);
      tx.onerror = () => rej(tx.error);
      tx.onabort = () => rej(tx.error);
    });
  },
  mode() {
    try {
      if (window.indexedDB) return "idb";
    } catch {
    }
    return "asset";
  },
  limit(_m) {
    return 50 * 1048576;
  },
  streamUrl(f, download = false) {
    const base = (api.defaults.baseURL || "/api").replace(/\/$/, "");
    const token = getStoredAuth().token || "";
    const q = new URLSearchParams();
    if (token) q.set("token", token);
    if (download) q.set("download", "1");
    return `${base}/agenda/files/${encodeURIComponent(f.id)}/stream?${q.toString()}`;
  },
  async localBlob(id) {
    try {
      const b = await this.idbOp("readonly", (st) => st.get(id));
      return b || null;
    } catch {
      return null;
    }
  },
  async put(file, customName) {
    const id = "fidb_" + uid();
    const fileName = customName || file.name || "arquivo";
    const mimeType = inferMimeType(fileName, file.type);
    try {
      await this.idbOp("readwrite", (st) => st.put(file, id));
    } catch {
    }
    if (file.size <= 50 * 1048576) {
      try {
        const dataBase64 = await blobToB64(file);
        await api.post(
          "/agenda/files",
          {
            id,
            name: fileName,
            mimeType,
            size: file.size,
            dataBase64
          },
          { timeout: 12e4 }
        );
      } catch {
      }
    }
    return { id, store: "idb" };
  },
  async blob(f) {
    const local = await this.localBlob(f.id);
    if (local) return local;
    const { data } = await api.get(`/agenda/files/${encodeURIComponent(f.id)}`, { timeout: 6e4 });
    if (data && data.dataBase64) {
      const blob = b64ToBlob(data.dataBase64, inferMimeType(f.name, data.mimeType || f.type));
      try {
        await this.idbOp("readwrite", (st) => st.put(blob, f.id));
      } catch {
      }
      return blob;
    }
    throw new Error("missing");
  },
  async del(id) {
    try {
      await this.idbOp("readwrite", (st) => st.delete(id));
    } catch {
    }
    try {
      await api.delete(`/agenda/files/${encodeURIComponent(id)}`);
    } catch {
    }
  }
};
export function loadScript(src) {
  return new Promise((res, rej) => {
    const sc = document.createElement("script");
    sc.src = src;
    sc.onload = () => res();
    sc.onerror = () => rej();
    document.head.appendChild(sc);
  });
}
export async function renderPdf(blob, box) {
  const w = window;
  if (!w.pdfjsLib) {
    await loadScript("https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js");
    w.pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
  }
  const pdf = await w.pdfjsLib.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise;
  box.innerHTML = "";
  box.className = "pdfpages";
  const width = Math.min(900, box.clientWidth - 24 || 800);
  for (let n = 1; n <= Math.min(pdf.numPages, 60); n++) {
    const page = await pdf.getPage(n);
    const v1 = page.getViewport({ scale: 1 });
    const vp = page.getViewport({ scale: width / v1.width * (window.devicePixelRatio || 1) });
    const c = document.createElement("canvas");
    c.width = vp.width;
    c.height = vp.height;
    c.style.width = width + "px";
    box.appendChild(c);
    await page.render({ canvasContext: c.getContext("2d"), viewport: vp }).promise;
  }
}
// ===== Importar compromissos e aniversários de um documento (PDF, Word, ODT, TXT…) =====
export let DOCIMP_ACCEPT = ".pdf,.docx,.doc,.odt,.rtf,.txt,.md,.csv,.html,.htm,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/msword,application/vnd.oasis.opendocument.text,text/plain";
export function pickDocImport(inline) {
  if (S.readOnly) {
    toast("Esta agenda está disponível só para leitura.");
    return;
  }
  const inp = document.createElement("input");
  inp.type = "file";
  inp.accept = DOCIMP_ACCEPT;
  inp.style.display = "none";
  inp.addEventListener("change", () => {
    const f = inp.files && inp.files[0];
    inp.remove();
    if (f) importDoc(f, inline);
  });
  document.body.appendChild(inp);
  inp.click();
}
export async function unzipEntry(buf, wanted) {
  const u8 = new Uint8Array(buf);
  const dv = new DataView(buf);
  let eocd = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 66e3); i--) {
    if (dv.getUint32(i, true) === 101010256) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("zip");
  const count = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const dec = new TextDecoder();
  for (let k = 0; k < count; k++) {
    if (dv.getUint32(p, true) !== 33639248) break;
    const method = dv.getUint16(p + 10, true);
    const csize = dv.getUint32(p + 20, true);
    const nlen = dv.getUint16(p + 28, true);
    const xlen = dv.getUint16(p + 30, true);
    const clen = dv.getUint16(p + 32, true);
    const off = dv.getUint32(p + 42, true);
    const name = dec.decode(u8.subarray(p + 46, p + 46 + nlen));
    p += 46 + nlen + xlen + clen;
    if (name !== wanted) continue;
    const lnl = dv.getUint16(off + 26, true);
    const lxl = dv.getUint16(off + 28, true);
    const data = u8.subarray(off + 30 + lnl + lxl, off + 30 + lnl + lxl + csize);
    if (method === 0) return dec.decode(data);
    if (method !== 8 || typeof DecompressionStream === "undefined") throw new Error("deflate");
    const ds = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    return await new Response(ds).text();
  }
  return null;
}
export function xmlToText(xml, para) {
  const s = xml.replace(para, "\n").replace(/<w:tab\/>|<text:tab\/>/g, "\t").replace(/<w:br\/>|<text:line-break\/>/g, "\n").replace(/<[^>]+>/g, "");
  const ta = document.createElement("textarea");
  ta.innerHTML = s;
  return ta.value;
}
export async function extractDocText(file) {
  const name = (file.name || "").toLowerCase();
  const ext = name.includes(".") ? name.split(".").pop() : "";
  const type = file.type || "";
  if (ext === "pdf" || type === "application/pdf") {
    const w = window;
    if (!w.pdfjsLib) {
      await loadScript("https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js");
      w.pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
    }
    const pdf = await w.pdfjsLib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
    let out = "";
    for (let n = 1; n <= Math.min(pdf.numPages, 40); n++) {
      const tc = await (await pdf.getPage(n)).getTextContent();
      let lastY = null;
      for (const it of tc.items) {
        const y = it.transform ? Math.round(it.transform[5]) : null;
        if (lastY !== null && y !== null && Math.abs(y - lastY) > 2 && !out.endsWith("\n")) out += "\n";
        out += it.str + (it.hasEOL ? "\n" : "");
        if (y !== null) lastY = y;
      }
      out += "\n";
    }
    return out;
  }
  if (ext === "docx" || type.includes("wordprocessingml")) {
    const xml = await unzipEntry(await file.arrayBuffer(), "word/document.xml");
    if (!xml) throw new Error("docx");
    return xmlToText(xml, /<\/w:p>/g);
  }
  if (ext === "odt" || type.includes("opendocument")) {
    const xml = await unzipEntry(await file.arrayBuffer(), "content.xml");
    if (!xml) throw new Error("odt");
    return xmlToText(xml, /<\/text:p>|<\/text:h>/g);
  }
  if (ext === "doc" || type === "application/msword") {
    const u8 = new Uint8Array(await file.arrayBuffer());
    const runs = [];
    const u16 = new TextDecoder("utf-16le").decode(u8.length % 2 ? u8.subarray(0, u8.length - 1) : u8);
    const lat = new TextDecoder("windows-1252").decode(u8);
    const re = /[A-Za-zÀ-ÿ0-9 .,:;\/\-()º°ªçÇ\t\r\n]{6,}/g;
    [u16, lat].forEach((t) => {
      let m;
      while (m = re.exec(t)) if (/[A-Za-zÀ-ÿ]{3}/.test(m[0])) runs.push(m[0].replace(/\r/g, "\n"));
    });
    return runs.join("\n");
  }
  if (ext === "rtf") {
    const t = await file.text();
    return t.replace(/\\par[d]?/g, "\n").replace(/\\'([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))).replace(/\\[a-z]+-?\d* ?/gi, "").replace(/[{}]/g, "");
  }
  if (ext === "html" || ext === "htm" || type === "text/html") {
    const doc = new DOMParser().parseFromString(await file.text(), "text/html");
    doc.querySelectorAll("br").forEach((b) => b.replaceWith("\n"));
    doc.querySelectorAll("p,div,li,tr,h1,h2,h3,h4").forEach((b) => b.append("\n"));
    return doc.body ? doc.body.textContent || "" : "";
  }
  if (type.startsWith("image/")) throw new Error("image");
  return await file.text();
}
export let DOC_MONTHS = { jan: 1, fev: 2, feb: 2, mar: 3, abr: 4, apr: 4, mai: 5, may: 5, jun: 6, jul: 7, ago: 8, aug: 8, set: 9, sep: 9, out: 10, oct: 10, nov: 11, dez: 12, dec: 12 };
export let DOC_DATE_RE = /(?<![\d\/.-])(\d{1,2})\s*[\/.-]\s*(\d{1,2})(?:\s*[\/.-]\s*(\d{4}|\d{2}))?(?![\d\/]|\.\d)|(?<!\d)(\d{1,2})(?:º|°)?\s*(?:de\s+)?(janeiro|fevereiro|março|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro|jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)\.?(?:\s*(?:de\s+)?(\d{4}))?(?![a-zçã])/gi;
export function docDates(line) {
  const out = [];
  DOC_DATE_RE.lastIndex = 0;
  let m;
  while (m = DOC_DATE_RE.exec(line)) {
    let d, mo, y;
    if (m[1]) {
      d = +m[1];
      mo = +m[2];
      y = m[3] ? +m[3] : null;
    } else {
      d = +m[4];
      mo = DOC_MONTHS[m[5].toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").slice(0, 3)];
      y = m[6] ? +m[6] : null;
    }
    if (!mo || mo > 12 || d < 1 || d > 31) continue;
    if (!m[1] && !y && !/\d/.test(m[0])) continue;
    if (m[1] && !m[3] && m[0].includes(".")) continue;
    out.push({ d, m: mo, y, idx: m.index, len: m[0].length, raw: m[0] });
  }
  return out;
}
export function docTime(line) {
  const m = /(?:às|as|a partir das|das|horário|hora|h\s*:)?\s*(?<![\d\/])([01]?\d|2[0-3])\s*(?:h|:|horas?)\s*([0-5]\d)?(?!\d)/i.exec(line);
  if (!m) return null;
  if (!/h|:/i.test(m[0])) return null;
  return `${pad(+m[1])}:${pad(m[2] ? +m[2] : 0)}`;
}
export function docFullYear(y, birth) {
  if (y == null) return null;
  if (y >= 100) return y;
  const cur = (/* @__PURE__ */ new Date()).getFullYear() % 100;
  return birth ? (y > cur ? 1900 + y : 2e3 + y) : 2e3 + y;
}
export function docRealDate(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}
export function docNextISO(d, mo) {
  const t = todayY();
  const y0 = +t.slice(0, 4);
  let iso = `${y0}-${pad(mo)}-${pad(d)}`;
  if (iso < t) iso = `${y0 + 1}-${pad(mo)}-${pad(d)}`;
  return iso;
}
export let DOC_BIRTH_RE = /(data\s+(?:de\s+)?nasc\w*|nascimento|nascid[oa]\s+(?:em|a|no dia)|dt\.?\s*(?:de\s+)?nasc\.?|d\.?\s?n\.?\s*[:\-]|anivers[áa]rio|date\s+of\s+birth|birth\s*date|birthday|dob\b)/i;
export let DOC_NAME_RE = /(?:^|\b)(nome(?:\s+(?:completo|civil|social|do\s*\(?a?\)?\s*(?:membro|aluno|aluna|paciente|candidato|colaborador|funcion[áa]rio|titular|irm[ãa]o?)\s*\(?a?\)?))?|name|full name|aluno\(?a?\)?|paciente|candidato\(?a?\)?|membro|requerente|aniversariante|titular|colaborador\(?a?\)?|funcion[áa]rio\(?a?\)?)\s*[:\-–]\s*(.+)$/im;
export let DOC_NAME_LABEL_RE = /^(nome(?:\s+completo)?|nome\s+do\s*\(?a?\)?\s*\w+\s*\(?a?\)?|name|full name|aniversariante)\s*[:\-–]?\s*$/i;
export let DOC_HEAD_RE = /curr[íi]culo|ficha|cadastro|formul[áa]rio|dados|documento|declara[çc][ãa]o|certid[ãa]o|igreja|minist[ée]rio|associa[çc][ãa]o|escola|col[ée]gio|secretaria|rep[úu]blica|governo|prefeitura|universidade|faculdade|relat[óo]rio|contrato|identidade|carteira|registro|endere[çc]o|filia[çc][ãa]o|naturalidade|nacionalidade|profiss[ãa]o|estado civil|observa/i;
export function looksName(t) {
  t = String(t || "").trim();
  if (!/^[A-Za-zÀ-ÿ'´`.\- ]{5,80}$/.test(t)) return false;
  const w = t.split(/\s+/).filter(Boolean);
  if (w.length < 2 || w.length > 7) return false;
  if (DOC_HEAD_RE.test(t)) return false;
  return w.every((x) => /^[A-ZÀ-Ý]/.test(x) || /^(d[aeo]s?|e)$/i.test(x));
}
export let DOC_SKIP_RE = /(emiss[ãa]o|expedi[çc][ãa]o|validade|v[áa]lido|cadastr|admiss[ãa]o|assinad|impress|gerado em|atualizado|vers[ãa]o|cpf|rg\b|cep\b|telefone|fone|celular)/i;
export let DOC_EVENT_RE = /(reuni[ãa]o|consulta|culto|evento|encontro|visita|prazo|entrega|audi[êe]ncia|casamento|batismo|aula|prova|exame|viagem|vencimento|confer[êe]ncia|semin[áa]rio|congresso|palestra|ensaio|retiro|acampamento|anivers|cerim[ôo]nia|treinamento|curso|apresenta[çc][ãa]o|in[íi]cio|t[ée]rmino|data|dia)/i;
export function cleanName(s) {
  return String(s || "").replace(/\s{2,}.*$/, "").replace(/\b(data|cpf|rg|nascimento|idade|telefone|e-?mail|sexo|estado civil|naturalidade)\b.*$/i, "").replace(/[;:|,–-]+\s*$/, "").trim().slice(0, 80);
}
export function findDocCandidates(text, fileName) {
  const lines = String(text || "").replace(/ /g, " ").split(/\n+/).map((l) => l.replace(/[ \t]+/g, " ").trim()).filter(Boolean);
  let name = "";
  for (let i = 0; i < lines.length && !name; i++) {
    const l = lines[i];
    if (DOC_NAME_LABEL_RE.test(l)) {
      const nx = cleanName(lines[i + 1] || "");
      if (looksName(nx) || /^[A-Za-zÀ-ÿ'´ ]{5,}$/.test(nx)) name = nx;
      continue;
    }
    const m = DOC_NAME_RE.exec(l);
    if (m) {
      const v = cleanName(m[2]);
      if (/[A-Za-zÀ-ÿ]{2}/.test(v) && !/\d{3}/.test(v)) name = v;
    }
  }
  let birth = null;
  const usedLines = /* @__PURE__ */ new Set();
  lines.forEach((l, i) => {
    if (birth) return;
    const bm = DOC_BIRTH_RE.exec(l);
    if (!bm) return;
    let ds = docDates(l.slice(bm.index));
    let li = i;
    if (!ds.length && lines[i + 1]) {
      ds = docDates(lines[i + 1]);
      li = i + 1;
    }
    if (!ds.length) return;
    const x = ds[0];
    birth = { day: x.d, month: x.m, year: docFullYear(x.y, true) };
    usedLines.add(li);
    usedLines.add(i);
    if (!name) {
      const before = l.slice(0, bm.index).replace(/[,;:–-]+\s*$/, "").trim();
      if (/^[A-Za-zÀ-ÿ'´ ]{5,}$/.test(before)) name = cleanName(before);
    }
  });
  if (!birth) {
    const yNow = (/* @__PURE__ */ new Date()).getFullYear();
    for (let i = 0; i < lines.length && !birth; i++) {
      if (DOC_SKIP_RE.test(lines[i]) && !/cpf|rg\b|telefone|fone|celular|cep\b/i.test(lines[i])) continue;
      for (const x of docDates(lines[i])) {
        const y = docFullYear(x.y, true);
        if (y && y <= yNow - 10 && y >= yNow - 110) {
          birth = { day: x.d, month: x.m, year: y };
          usedLines.add(i);
          break;
        }
      }
    }
  }
  if (birth && !name) {
    const bi = Math.min(...[...usedLines]);
    const near = isFinite(bi) ? lines.slice(Math.max(0, bi - 4), bi).reverse().map(cleanName).find(looksName) : null;
    const first = near || lines.map(cleanName).find(looksName);
    name = first ? cleanName(first) : String(fileName || "").replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim();
  }
  const events = [];
  const seen = /* @__PURE__ */ new Set();
  lines.forEach((l, i) => {
    if (usedLines.has(i) || DOC_BIRTH_RE.test(l)) return;
    const ds = docDates(l);
    if (!ds.length) return;
    ds.forEach((x) => {
      const y = docFullYear(x.y, false);
      const iso = y ? `${y}-${pad(x.m)}-${pad(x.d)}` : docNextISO(x.d, x.m);
      if (!validY(iso) || !docRealDate(iso)) return;
      if (y && y < (/* @__PURE__ */ new Date()).getFullYear() - 1) return;
      const tm = docTime(l.slice(x.idx + x.len)) || docTime(l) || (lines[i + 1] && !docDates(lines[i + 1]).length ? docTime(lines[i + 1]) : null);
      let title = (l.slice(0, x.idx) + " " + l.slice(x.idx + x.len)).replace(/(?:às|as|das|a partir das)?\s*([01]?\d|2[0-3])\s*(?:h|:)\s*([0-5]\d)?\s*(?:h|horas?)?/gi, " ").replace(/\s*\b(?:(?:marcad[oa]|agendad[oa]|previst[oa]|program?ad[oa]|confirmad[oa]|ser[áa]|acontece(?:r[áa])?)\s+)?(?:para\s+(?:o\s+dia|dia)?|no\s+dia|em|no|na|de|dia|data|para)?\s*[:\-–]?\s*$/i, "").replace(/^[\s:;,.–\-]+|[\s:;,.–\-]+$/g, "").replace(/\s{2,}/g, " ").trim();
      if (title.length < 3 && lines[i - 1] && !docDates(lines[i - 1]).length) title = lines[i - 1].trim();
      title = title.slice(0, 90) || "Compromisso";
      const key = iso + "|" + title.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      const skip = DOC_SKIP_RE.test(l);
      const looksEvent = !!tm || DOC_EVENT_RE.test(l);
      events.push({ title, date: iso, start: tm || "", on: !skip && looksEvent && iso >= todayY() });
    });
  });
  return { name, birth, events: events.slice(0, 40) };
}
export async function importDoc(file, inline) {
  if (S.readOnly) {
    toast("Esta agenda está disponível só para leitura.");
    return;
  }
  toast(`Lendo “${file.name}”…`);
  let text = "";
  try {
    text = await extractDocText(file);
  } catch (e) {
    toast(
      e && e.message === "image" ? "Imagens ainda não podem ser lidas. Envie o documento em PDF, Word ou texto." : String(file.name).toLowerCase().endsWith(".pdf") ? `Não consegui ler “${file.name}”. Para PDF, a agenda precisa de internet na primeira leitura; se o PDF for uma foto digitalizada, ele não tem texto para ler.` : `Não consegui ler “${file.name}”.`,
      "warn"
    );
    return;
  }
  if (!text.trim()) {
    toast(`“${file.name}” não tem texto que possa ser lido (pode ser uma imagem digitalizada).`, "warn");
    return;
  }
  const cands = findDocCandidates(text, file.name);
  if (inline && cands.birth && $("#pe-name")) {
    $("#pe-name").value = "";
    $("#pe-day").value = String(cands.birth.day);
    $("#pe-month").value = String(cands.birth.month);
    S.peDocFile = file;
    const tag = $("#pe-doc-tag");
    if (tag) {
      tag.textContent = file.name;
      tag.hidden = false;
    }
    toast(`Data encontrada: ${pad(cands.birth.day)}/${pad(cands.birth.month)}. Escreva o nome e clique em Adicionar.`);
    $("#pe-name").focus();
    if (cands.events.some((x) => x.on)) openDocImport(file, text, { ...cands, birth: null });
    return;
  }
  if (inline && !cands.birth) {
    toast(`Não encontrei data de nascimento em “${file.name}”.`, "warn");
    if (!cands.events.length) return;
  }
  openDocImport(file, text, cands);
}
export function openDocImport(file, text, c) {
  const months = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
  const b = c.birth;
  const dayOpts = (sel) => Array.from({ length: 31 }, (_, i) => `<option value="${i + 1}" ${i + 1 === sel ? "selected" : ""}>${i + 1}</option>`).join("");
  const monOpts = (sel) => months.map((m, i) => `<option value="${i + 1}" ${i + 1 === sel ? "selected" : ""}>${m}</option>`).join("");
  const nothing = !b && !c.events.length;
  const evRows = c.events.map(
    (e, i) => `<div class="di-row"><input type="checkbox" data-di-on="${i}" ${e.on ? "checked" : ""} aria-label="Incluir"><input class="inp" data-di-title="${i}" value="${esc(e.title)}" aria-label="Compromisso"><input class="inp" type="date" data-di-date="${i}" value="${e.date}" aria-label="Data"><input type="time" data-di-time="${i}" value="${e.start}" aria-label="Hora"></div>`
  ).join("");
  showModal(
    `<form id="docimpform" class="pform" novalidate>
    <div class="m-h">
      <span class="dot" style="--c:#1E3A8A;width:14px;height:14px"></span>
      <div class="title" style="border:0">Anexar doc</div>
    </div>
    <div class="m-b">
      <div class="di-file">${ic("doc", 16)}<span>${esc(file.name)}</span></div>
      ${nothing ? `<p class="muted" style="margin:0">Não encontrei datas neste documento.</p>` : ""}
      ${b ? `<section class="ed-sec"><h3 class="ed-h">Aniversário</h3>
        <label class="di-chk"><input type="checkbox" id="di-b-on" checked> Colocar na lista de aniversariantes</label>
        <div class="di-brow">
          <label class="field">Nome<input class="inp" id="di-b-name" value="" placeholder="Nome"></label>
          <label class="field">Dia<select class="inp" id="di-b-day">${dayOpts(b.day)}</select></label>
          <label class="field">Mês<select class="inp" id="di-b-month">${monOpts(b.month)}</select></label>
        </div>
      </section>` : ""}
      ${c.events.length ? `<section class="ed-sec"><h3 class="ed-h">Compromissos</h3>
        <div class="di-list">${evRows}</div>
        <label class="di-chk"><input type="checkbox" id="di-attach" checked> Anexar o documento aos compromissos</label>
      </section>` : ""}
      <details class="di-txt"><summary>Texto lido do documento</summary><pre>${esc(text.slice(0, 6e3))}</pre></details>
      <div class="err-msg" id="di-err" role="alert"></div>
    </div>
    <div class="m-f">
      <span class="sp"></span>
      <button type="button" class="btn" data-close>Cancelar</button>
      ${nothing ? "" : `<button type="submit" class="btn btn-primary">Colocar na agenda</button>`}
    </div>
  </form>`,
    (w) => {
      w.addEventListener("click", (e) => {
        if (e.target.closest("[data-close]")) {
          e.preventDefault();
          closeModal(w);
        }
      });
      $("#docimpform", w).addEventListener("submit", async (e) => {
        e.preventDefault();
        const err = $("#di-err", w);
        let nb = 0, ne = 0;
        let firstDate = null;
        if (b && $("#di-b-on", w).checked) {
          const nm = $("#di-b-name", w).value.trim();
          if (!nm) {
            err.textContent = "Escreva o nome do aniversariante.";
            return;
          }
          const day = +$("#di-b-day", w).value;
          const month = +$("#di-b-month", w).value;
          let pref = null;
          try {
            const r = await FileStore.put(file, file.name);
            pref = { ...r, name: file.name, type: inferMimeType(file.name, file.type), size: file.size };
          } catch {
            toast(`Não foi possível guardar “${file.name}” junto do aniversariante.`, "warn");
          }
          const dupPe = [...S.people.values()].find((p) => p.type === "aniversario" && +p.day === day && +p.month === month && p.name.trim().toLowerCase() === nm.toLowerCase());
          if (dupPe) {
            if (pref) {
              dupPe.files = [pref, ...(dupPe.files || []).filter((f) => f.name !== pref.name)];
              S.people.set(dupPe.id, dupPe);
              Store.write(dupPe.id);
            }
          } else {
            const pe = addPerson("aniversario", { name: nm, day, month });
            if (pe && pref) {
              pe.files = [pref];
              S.people.set(pe.id, pe);
              Store.write(pe.id);
            }
          }
          nb++;
          firstDate = docNextISO(day, month);
        }
        const chosen = c.events.map((ev, i) => ({
          on: $(`[data-di-on="${i}"]`, w).checked,
          title: $(`[data-di-title="${i}"]`, w).value.trim() || "Compromisso",
          date: $(`[data-di-date="${i}"]`, w).value,
          start: $(`[data-di-time="${i}"]`, w).value
        })).filter((x) => x.on && validY(x.date));
        let fileRef = null;
        if (chosen.length && $("#di-attach", w) && $("#di-attach", w).checked) {
          try {
            const r = await FileStore.put(file, file.name);
            fileRef = { ...r, name: file.name, type: inferMimeType(file.name, file.type), size: file.size };
          } catch {
            toast(`Não foi possível anexar “${file.name}”; os compromissos foram criados sem o anexo.`, "warn");
          }
        }
        for (const x of chosen) {
          const it = blankItem({ title: x.title, date: x.date, start: x.start || "09:00" });
          if (fileRef) it.files = [{ ...fileRef }];
          it.history = [{ at: Date.now(), text: `Importada do documento ${file.name}` }];
          putItem(it);
          ne++;
          if (!firstDate || x.date < firstDate) firstDate = x.date;
        }
        closeModal(w);
        if (!nb && !ne) {
          toast("Nada foi marcado.");
          return;
        }
        const parts = [];
        if (nb) parts.push("1 aniversário");
        if (ne) parts.push(`${ne} ${plural(ne, "compromisso", "compromissos")}`);
        toast(`${parts.join(" e ")} ${nb + ne > 1 ? "colocados" : "colocado"} na agenda.`);
        if (firstDate && S.tab === "agenda") S.cursor = firstDate;
        render();
      });
    },
    { cls: "di-modal" }
  );
}
document.addEventListener("dragover", (e) => {
  if (!e.dataTransfer || ![...e.dataTransfer.types || []].includes("Files")) return;
  if (document.querySelector("#modal-root .overlay")) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = "copy";
  document.body.classList.add("di-drop");
});
document.addEventListener("dragleave", (e) => {
  if (!e.relatedTarget) document.body.classList.remove("di-drop");
});
document.addEventListener("drop", (e) => {
  document.body.classList.remove("di-drop");
  if (!e.dataTransfer || !e.dataTransfer.files || !e.dataTransfer.files.length) return;
  if (document.querySelector("#modal-root .overlay")) return;
  e.preventDefault();
  importDoc(e.dataTransfer.files[0]);
});
export let stableStr = (v) => v == null ? null : JSON.stringify(
  v,
  (_k, x) => x && typeof x === "object" && !Array.isArray(x) ? Object.keys(x).sort().reduce((o, kk) => (o[kk] = x[kk], o), {}) : x
);

export let BK_LAST = "agenda-last-backup";
export function lastBackup() {
  try {
    return localStorage.getItem(BK_LAST) || "";
  } catch {
    return "";
  }
}
export function backupJSON() {
  return JSON.stringify(
    {
      app: "agenda-inteligente",
      version: 1,
      exportedAt: (/* @__PURE__ */ new Date()).toISOString(),
      settings: S.settings,
      items: [...S.items.values()],
      travels: [...S.travels.values()],
      people: [...S.people.values()]
    },
    null,
    2
  );
}
export function doBackup(auto) {
  const fn = `agenda-copia-${todayY()}.json`;
  triggerBrowserDownload(fn, backupJSON());
  try {
    localStorage.setItem(BK_LAST, todayY());
  } catch {
  }
  toast(auto ? `Cópia de segurança da semana salva na pasta Downloads (${fn}).` : "Cópia de segurança salva.");
  if (S.tab === "ajustes") render();
}
export let bkTimer = null;
export function autoBackupCheck() {
  if (bkTimer || S.readOnly) return;
  if (ST().autoBackup === false) return;
  if (!S.items.size && !S.people.size) return;
  const last = lastBackup();
  if (validY(last) && diffDaysY(last, todayY()) < 7) return;
  bkTimer = setTimeout(() => {
    bkTimer = null;
    doBackup(true);
  }, 2500);
}
