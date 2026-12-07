// @ts-nocheck
import { jsPDF } from 'jspdf';

export { jsPDF };

export function setZoom(z: number) {
  ZOOM = z;
  PPH = Math.round(PPH0 * ZOOM);
  QH = PPH / 4;
}

export let HOUR_START = 4;
export let HOUR_END = 24;
export let PPH0 = 80;
export let ZOOM_MIN = 0.35;
export let ZOOM_MAX = 1.8;
export let ZOOM = (() => {
  try {
    const z = parseFloat(localStorage.getItem("agenda-grade-zoom"));
    return z >= ZOOM_MIN && z <= ZOOM_MAX ? z : 1;
  } catch {
    return 1;
  }
})();
export let PPH = Math.round(PPH0 * ZOOM);
export let QH = PPH / 4;
export let WD = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
export let WD_LONG = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];
export let MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
export let STATUS = {
  planejada: "Planejada",
  concluida: "Concluída",
  pendente: "Pendente",
  cancelada: "Cancelada",
  reagendada: "Remarcada"
};
export let PRIO = {
  alta: { label: "Alta", w: 0 },
  media: { label: "Média", w: 1 },
  baixa: { label: "Baixa", w: 2 }
};
export let REMINDERS = [
  [0, "Sem lembrete"],
  [10, "10 min antes"],
  [30, "30 min antes"],
  [60, "1 hora antes"],
  [1440, "1 dia antes"]
];
export let LSK = "agenda-inteligente-v1";
export let WD_EN = ["SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"];
export let MONTHS_EN = ["JANUARY", "FEBRUARY", "MARCH", "APRIL", "MAY", "JUNE", "JULY", "AUGUST", "SEPTEMBER", "OCTOBER", "NOVEMBER", "DECEMBER"];
export let ICON = {
  agenda: '<rect x="3" y="4.5" width="18" height="16" rx="3"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/>',
  pend: '<path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v4h4M12 8v4l3 2"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M21 20H3"/>',
  ai: '<path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M18.5 15.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  left: '<path d="m15 18-6-6 6-6"/>',
  right: '<path d="m9 18 6-6-6-6"/>',
  note: '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 12h7M9 16h5"/>',
  check: '<rect x="3.5" y="3.5" width="17" height="17" rx="2"/><path d="m8 12 3 3 5-6"/>',
  yt: '<rect x="2.5" y="5.5" width="19" height="13" rx="3"/><path d="m10 9 5 3-5 3z"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3.5 6.5 8.5 7 8.5-7"/>',
  type: '<path d="M4 7V5h11v2"/><path d="M9.5 5v14"/><path d="M7.5 19h4"/><path d="M14 12h7"/><path d="M17.5 12v7"/><path d="M16 19h3"/>',
  refresh: '<path d="M20 11a8 8 0 0 0-14.7-4.4L3 9"/><path d="M3 4v5h5"/><path d="M4 13a8 8 0 0 0 14.7 4.4L21 15"/><path d="M21 20v-5h-5"/>',
  trash: '<path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1 13h10l1-13"/><path d="M10 11v6M14 11v6"/>',
  gcal: '<rect x="3" y="4.5" width="18" height="16" rx="2"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4M12 12.5v5M9.5 15h5"/>',
  cake: '<path d="M4 21h16M5 21v-7a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v7M5 16c1.5 1 3 1 4.5 0s3-1 4.5 0 3 1 5 0M12 12V8M12 5.5c.8-.8.8-1.7 0-2.5-.8.8-.8 1.7 0 2.5z"/>',
  clip: '<path d="m21 11.5-8.6 8.6a5 5 0 0 1-7.1-7.1l8.6-8.6a3.3 3.3 0 0 1 4.7 4.7l-8.6 8.6a1.7 1.7 0 0 1-2.4-2.4l7.9-7.9"/>',
  rep: '<path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/>',
  wa: '<path d="M3.5 20.5l1.3-4.2A8.5 8.5 0 1 1 8 19.3z"/><path d="M9 8.5c0 3.5 3 6.5 6.5 6.5l1-1.6-2-1-1 .8a5 5 0 0 1-2.2-2.2l.8-1-1-2z"/>',
  dl: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  unlock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.6-1.7"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  pdf: '<path d="M6 2h8l5 5v15H6z"/><path d="M14 2v5h5M8 14h8M8 17.5h5"/>',
  audio: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
  mic: '<rect x="9" y="2" width="6" height="11" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v5M8 22h8"/>',
  video: '<rect x="2.5" y="5.5" width="13.5" height="13" rx="2"/><path d="m16 10.2 5.5-3.2v10l-5.5-3.2z"/>',
  img: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9" r="1.5"/><path d="m21 15-4.5-4.5L7 20"/>',
  doc: '<path d="M6 2h8l5 5v15H6z"/><path d="M14 2v5h5M8 12h8M8 15.5h8M8 19h5"/>',
  xls: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18"/>',
  play: '<polygon points="6 4 20 12 6 20 6 4"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/>'
};
export function classifyFile(f) {
  const name = String(f?.name || "").toLowerCase();
  const type = String(f?.type || "").toLowerCase();
  if (type.includes("pdf") || /\.pdf$/i.test(name)) {
    return { category: "pdf", badge: "PDF", label: "Documento PDF", icon: "pdf", color: "#E11D48" };
  }
  if (type.startsWith("audio/") || /\.(mp3|m4a|wav|ogg|oga|aac|opus|flac|weba)$/i.test(name)) {
    return { category: "audio", badge: "Áudio", label: "Áudio", icon: "audio", color: "#8B5CF6" };
  }
  if (type.startsWith("video/") || /\.(mp4|m4v|mov|webm|avi|mkv|3gp)$/i.test(name)) {
    return { category: "video", badge: "Vídeo", label: "Vídeo", icon: "video", color: "#2563EB" };
  }
  if (type.startsWith("image/") || /\.(jpe?g|png|webp|gif|svg|heic|bmp)$/i.test(name)) {
    return { category: "image", badge: "Foto", label: "Imagem", icon: "img", color: "#059669" };
  }
  if (type.includes("word") || type.includes("officedocument.wordprocessingml") || /\.(docx?|rtf|odt|pages)$/i.test(name)) {
    return { category: "word", badge: "Word", label: "Documento Word", icon: "doc", color: "#1D4ED8" };
  }
  if (type.includes("excel") || type.includes("spreadsheetml") || type.includes("csv") || /\.(xlsx?|csv|ods|numbers)$/i.test(name)) {
    return { category: "excel", badge: "Excel", label: "Planilha Excel", icon: "xls", color: "#15803D" };
  }
  if (type.includes("powerpoint") || type.includes("presentationml") || /\.(pptx?|odp|key)$/i.test(name)) {
    return { category: "ppt", badge: "Slides", label: "Apresentação", icon: "doc", color: "#C2410C" };
  }
  if (type.startsWith("text/") || /\.(txt|md|json|xml|log)$/i.test(name)) {
    return { category: "text", badge: "Texto", label: "Arquivo de Texto", icon: "note", color: "#475569" };
  }
  const ext = (name.split(".").pop() || "").toUpperCase().slice(0, 5);
  return {
    category: "file",
    badge: ext || "Arq",
    label: "Documento / Arquivo",
    icon: "clip",
    color: "#6366F1"
  };
}
export function extractYouTubeId(url) {
  if (!url) return null;
  const raw = String(url).trim();
  const m = raw.match(/(?:youtube\.com\/(?:watch\?.*v=|embed\/|shorts\/|live\/|v\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/i) || raw.match(/^([A-Za-z0-9_-]{11})$/);
  return m ? m[1] : null;
}
export function isYouTubeUrl(url) {
  return Boolean(extractYouTubeId(url)) || /^https?:\/\/(www\.|m\.)?(youtube\.com|youtu\.be)\//i.test(url || "");
}
export let ic = (n, s) => `<svg class="i" viewBox="0 0 24 24"${s ? ` style="width:${s}px;height:${s}px"` : ""}>${ICON[n] || ""}</svg>`;
export let pad = (n) => String(n).padStart(2, "0");
export let ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export let parse = (s) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};
export let addY = (s, n) => {
  const d = parse(s);
  d.setDate(d.getDate() + n);
  return ymd(d);
};
export let dow = (s) => parse(s).getDay();
export let weekStart = (s) => addY(s, -dow(s));
export let toMin = (t) => {
  const [h, m] = String(t || "0:0").split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
};
export let fromMin = (m) => {
  m = Math.max(0, Math.min(1439, Math.round(m)));
  return pad(Math.floor(m / 60)) + ":" + pad(m % 60);
};
export let todayY = () => ymd(/* @__PURE__ */ new Date());
export let nowMin = () => {
  const d = /* @__PURE__ */ new Date();
  return d.getHours() * 60 + d.getMinutes();
};
export let dayDiff = (a, b) => Math.round((parse(b).getTime() - parse(a).getTime()) / 864e5);
export let esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] || c);
export let fmtD = (s) => {
  const d = parse(s);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
};
export let fmtDW = (s) => `${WD[dow(s)].toLowerCase()} ${fmtD(s)}`;
export let fmtDL = (s) => {
  const d = parse(s);
  return `${WD_LONG[d.getDay()]}, ${d.getDate()} de ${MONTHS[d.getMonth()]}`;
};
export let fmtH = (t) => {
  const [h, m] = String(t).split(":");
  return m === "00" ? `${+h}h` : `${+h}h${m}`;
};
export let uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
export let clone = (o) => JSON.parse(JSON.stringify(o ?? null));
export let validY = (s) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
export let validT = (s) => typeof s === "string" && /^\d{1,2}:\d{2}$/.test(s) ? fromMin(toMin(s)) : null;
export let safeColor = (c) => /^#[0-9a-f]{6}$/i.test(c || "") ? c : "#7A8199";
export let plural = (n, s, p) => n === 1 ? s : p;
export let fmtFull = (s) => `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}`;
export function weekNo(d) {
  const ws = weekStart(d);
  const Y = parse(addY(ws, 6)).getFullYear();
  return Math.floor(dayDiff(weekStart(`${Y}-01-01`), ws) / 7) + 1;
}
export function fmtDur(m) {
  const h = Math.floor(m / 60);
  const r = m % 60;
  return h ? r ? `${h}h${pad(r)}` : `${h}h` : `${r} min`;
}
export function noteToPlain(s) {
  const raw = String(s || "");
  if (!raw) return "";
  if (!/<[a-z][\s\S]*>/i.test(raw)) return raw;
  const withBreaks = raw.replace(/<\/(div|p|li|h[1-6])>/gi, "\n").replace(/<br\s*\/?>/gi, "\n").replace(/<li>/gi, "• ");
  const tmp = typeof document !== "undefined" ? document.createElement("div") : null;
  if (tmp) {
    tmp.innerHTML = withBreaks;
    return (tmp.textContent || tmp.innerText || "").replace(/\n{3,}/g, "\n\n").trim();
  }
  return withBreaks.replace(/<[^>]+>/g, "").trim();
}
export function noteToHtml(s) {
  const raw = String(s || "");
  if (!raw.trim()) return "";
  if (/<(b|strong|i|em|u|s|strike|del|ul|ol|li|div|p|br|span)\b/i.test(raw)) {
    return raw;
  }
  return esc(raw).replace(/\r?\n/g, "<br>");
}
export function triggerBrowserDownload(filename, data) {
  let blob;
  if (data instanceof Blob) blob = data;
  else if (data instanceof ArrayBuffer) blob = new Blob([data], { type: "application/pdf" });
  else blob = new Blob([data], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4e3);
}
