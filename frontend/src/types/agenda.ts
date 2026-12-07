export type ActivityStatus = 'planejada' | 'concluida' | 'pendente' | 'cancelada' | 'reagendada';
export type PriorityLevel = 'alta' | 'media' | 'baixa';
export type RecurrenceFreq = 'none' | 'daily' | 'weekdays' | 'weekly' | 'monthly' | 'custom';
export type ThemeMode = 'dark' | 'light' | 'misto' | 'system';

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: string;
  theme?: ThemeMode;
}

export interface Category {
  id: string;
  name: string;
  color: string;
}

export interface AgendaSettings {
  kind: 'settings';
  mode: 'confirm' | 'auto';
  workStart: string;
  workEnd: string;
  workDays: number[];
  categories: Category[];
  specialCats?: boolean;
  agFont?: number;
  autoBackup?: boolean;
  bdayMsgs?: Array<{ t: string; m: string }>;
  dayFiles?: Record<string, any>;
  escala?: any;
  fdView?: string;
  folders?: any[];
  ideias?: any[];
  nfCats?: string[];
  revPerDay?: number;
  rotina?: Record<string, any>;
  showDayFolders?: boolean;
  showRevs?: boolean;
  [key: string]: any;
}

export interface Subtask {
  id: string;
  text: string;
  done: boolean;
  date?: string;
  start?: string;
  dur?: number;
}

export interface ActivityGoal {
  enabled: boolean;
  name?: string;
  target: number;
  perWeek?: number;
  days?: number[];
  until?: string;
  dates?: string[];
  done: number;
}

export interface ActivityLink {
  url: string;
  label: string;
}

export interface AttachmentFile {
  id: string;
  name: string;
  type: string;
  size: number;
  store: 'asset' | 'idb' | 'db';
  url?: string;
  chunks?: number;
}

export interface HistoryEntry {
  at: number;
  text: string;
}

export interface RecurrenceRule {
  freq: RecurrenceFreq;
  days?: number[];
  until?: string;
  dates?: string[];
}

export interface ActivityOverride {
  date?: string;
  start?: string;
  end?: string;
  status?: ActivityStatus;
  notes?: string;
  deleted?: boolean;
  kept?: boolean;
  movedTo?: string;
}

export interface ActivityItem {
  id: string;
  kind: 'activity';
  title: string;
  date: string;
  start: string;
  end: string;
  status: ActivityStatus;
  category: string;
  color?: string;
  tstyle?: { font?: string; size?: number; upper?: boolean; bold?: boolean; align?: string };
  priority: PriorityLevel;
  recur: RecurrenceRule;
  reminder: number;
  fixed: boolean;
  deadline: string;
  autoResched: boolean;
  kept?: boolean;
  span?: boolean;
  notes: string;
  goal?: ActivityGoal;
  project?: { phases?: any[]; remindPhases?: boolean };
  study?: any;
  rotina?: boolean;
  prayer?: boolean;
  prayers?: Record<string, any>;
  redV1?: boolean;
  escala?: boolean;
  esc?: any;
  noItin?: boolean;
  subtasks?: Subtask[];
  links: ActivityLink[];
  files: AttachmentFile[];
  history: HistoryEntry[];
  overrides: Record<string, ActivityOverride>;
  origin?: { seriesId: string; date: string };
  rescheduledCount?: number;
  createdAt: number;
  updatedAt?: number;
  [key: string]: any;
}

export interface TravelItem {
  id: string;
  kind: 'travel';
  rtype?: 'viagem' | 'ferias' | 'reservado';
  slots?: Array<{ date: string; start: string; end: string }>;
  holiday?: boolean;
  holidayType?: string;
  hday?: string;
  escala?: boolean;
  esc?: any;
  noItin?: boolean;
  title: string;
  date: string;
  start: string;
  endDate: string;
  end: string;
  notes: string;
  createdAt?: number;
  updatedAt?: number;
  [key: string]: any;
}

export interface PersonItem {
  id: string;
  kind: 'person';
  type: 'aniversario' | 'profissional';
  name: string;
  day: number;
  month: number;
  year?: number | null;
  whatsapp: string;
  role: string;
  files?: AttachmentFile[];
  source?: string;
  createdAt: number;
  [key: string]: any;
}

export interface NotificationItem {
  id: string;
  at: number;
  title: string;
  body: string;
  type: string;
  read: boolean;
}

export interface Occurrence {
  key: string;
  id: string;
  item: ActivityItem;
  origDate?: string;
  date: string;
  start: string;
  end: string;
  status: ActivityStatus;
  rec: boolean;
  isSub?: boolean;
  sub?: Subtask;
  subNo?: number;
  n?: number;
  _lane?: number;
  _lanes?: number;
}

export interface PendingSuggestion {
  o: Occurrence;
  date?: string;
  start?: string;
  end?: string;
  conflict?: string;
}

export interface ProposalAction {
  tipo: 'mover' | 'criar' | 'status' | 'apagar';
  chave?: string;
  data?: string;
  inicio?: string;
  fim?: string;
  status?: ActivityStatus;
  titulo?: string;
  categoria?: string;
  prioridade?: PriorityLevel;
  desc: string;
}

export interface Proposal {
  id: string;
  resumo: string;
  acoes: ProposalAction[];
  state: 'open' | 'done' | 'discarded';
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  thinking?: boolean;
  status?: string;
  error?: string;
  proposals?: string[];
}
