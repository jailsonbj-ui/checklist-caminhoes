"use strict";
/* ============================================================
   Checklist de Caminhões — Brambila
   Frontend vanilla + Supabase (Auth, Postgres, Storage).
   Login: o usuário digita só "usuário" e senha; internamente o
   e-mail no Supabase Auth é usuario@checklist.local.
   Sem config válida do Supabase, roda em MODO DEMO (localStorage)
   para testar as telas — dados ficam só neste aparelho.
   ============================================================ */

const CFG = window.APP_CONFIG || {};
const DEMO = !CFG.SUPABASE_URL || CFG.SUPABASE_URL.includes("SEU-PROJETO");
const sb = DEMO ? null : window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY);

const $app = document.getElementById("app");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : "id-" + Date.now() + "-" + Math.random().toString(16).slice(2));
const fmtDate = (iso) => iso ? new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";
const emailFor = (username) => username.includes("@") ? username.trim().toLowerCase() : username.trim().toLowerCase() + "@checklist.local";
const TIPO_LABEL = { entrada: "Entrada", rotina: "Rotina", saida: "Saída" };
const STATUS_LABEL = { ok: "OK", avaria: "Avaria", faltando: "Faltando", na: "N/A", apto: "Apto", inapto: "Inapto", registrado: "Registrado" };
// v2: tipo de resposta definido pelo ADM na criação do item.
const RESPONSE_LABEL = {
  confirmacao: "Confirmação (OK / avaria / faltando / N-A)",
  numero: "Quantidade (número)",
  data: "Data (validade)",
  aptidao: "Aptidão (apto / inapto)",
  foto: "Só foto (sem pergunta)",
};
const PHOTO_MODE_LABEL = {
  sem_foto: "Sem foto",
  opcional: "Foto opcional",
  obrigatoria: "Foto obrigatória (sempre)",
  obrigatoria_problema: "Foto obrigatória em problema",
};
// Aceita itens da v1 (sem os campos novos) e completa os padrões.
function normalizeItem(item) {
  const response_type = RESPONSE_LABEL[item.response_type] ? item.response_type : "confirmacao";
  let photo_mode = PHOTO_MODE_LABEL[item.photo_mode] ? item.photo_mode : null;
  if (!photo_mode) photo_mode = item.photo_required_on_problem ? "obrigatoria_problema" : "opcional";
  if (response_type === "foto") photo_mode = "obrigatoria";
  return {
    ...item,
    response_type,
    photo_mode,
    photo_required_on_problem: photo_mode === "obrigatoria_problema",
    expected_quantity: item.expected_quantity == null || item.expected_quantity === "" ? null : Number(item.expected_quantity),
    expiry_alert_days: item.expiry_alert_days == null ? 30 : Number(item.expiry_alert_days),
  };
}
const fmtDateOnly = (iso) => {
  if (!iso) return "—";
  const [y, m, d] = String(iso).slice(0, 10).split("-");
  return d ? `${d}/${m}/${y}` : String(iso);
};

const SEED_ITEMS = [
  ["Documento do veículo (CRLV)","Documentos",1,["entrada","saida"],0],
  ["Documento da carreta","Documentos",1,["entrada","saida"],0],
  ["Cartão / tacógrafo e disco ou fita","Documentos",1,["entrada","rotina","saida"],0],
  ["Extintor de incêndio (validade e lacre)","Segurança",1,["entrada","rotina","saida"],1],
  ["Triângulo de sinalização","Segurança",1,["entrada","saida"],0],
  ["Macaco e chave de roda","Ferramentas",1,["entrada","saida"],0],
  ["Estepe cavalo (calibragem e estado)","Pneus",1,["entrada","rotina","saida"],1],
  ["Estepe carreta (calibragem e estado)","Pneus",1,["entrada","rotina","saida"],1],
  ["Pneus dianteiros (sulco e avarias)","Pneus",1,["entrada","rotina","saida"],1],
  ["Pneus tração (sulco e avarias)","Pneus",1,["entrada","rotina","saida"],1],
  ["Pneus carreta (sulco e avarias)","Pneus",1,["entrada","rotina","saida"],1],
  ["Faróis, lanternas e setas","Elétrica",1,["entrada","rotina","saida"],0],
  ["Luzes da carreta e chicote elétrico","Elétrica",1,["entrada","rotina","saida"],0],
  ["Freios e mangueiras de ar","Mecânica",1,["entrada","rotina","saida"],1],
  ["Quinta roda e pino rei (trava e graxa)","Mecânica",1,["entrada","rotina","saida"],1],
  ["Pés de apoio da carreta (manivela)","Mecânica",0,["entrada","saida"],0],
  ["Para-lamas e para-choques","Carroceria",0,["entrada","saida"],1],
  ["Lataria e pintura (amassados/riscos)","Carroceria",0,["entrada","saida"],1],
  ["Para-brisa e vidros","Cabine",0,["entrada","saida"],1],
  ["Retrovisores","Cabine",1,["entrada","rotina","saida"],0],
  ["Cinto de segurança","Segurança",1,["entrada","rotina","saida"],0],
  ["Buzina","Elétrica",0,["entrada","rotina","saida"],0],
  ["Limpador de para-brisa e água","Cabine",0,["entrada","rotina","saida"],0],
  ["Nível de óleo do motor","Mecânica",1,["entrada","rotina","saida"],0],
  ["Nível de água / arrefecimento","Mecânica",1,["entrada","rotina","saida"],0],
  ["Vazamentos (óleo, ar, combustível)","Mecânica",1,["entrada","rotina","saida"],1],
  ["Cintas, catracas e lonas","Acessórios",0,["entrada","saida"],0],
  ["Caixa de ferramentas e itens avulsos","Ferramentas",0,["entrada","saida"],0],
  ["Placas legíveis e lacres","Documentos",1,["entrada","saida"],1],
  ["Limpeza interna da cabine","Cabine",0,["entrada","saida"],1],
  ["Chave reserva","Acessórios",0,["entrada","saida"],0],
].map(([name, category, critical, types, photo], i) => normalizeItem({
  id: "seed-" + (i + 1), name, category, critical: !!critical, types,
  photo_required_on_problem: !!photo, active: true, sort_order: i + 1,
  response_type: "confirmacao", expected_quantity: null, expiry_alert_days: 30,
}));

/* ---------------- Camada de dados ----------------
   Interface única para Supabase e modo demo. */
const demoDB = {
  load() {
    try {
      const db = JSON.parse(localStorage.getItem("checklist-demo")) || null;
      if (db?.items) db.items = db.items.map(normalizeItem); // migra dados demo da v1
      return db;
    } catch { return null; }
  },
  save(db) { localStorage.setItem("checklist-demo", JSON.stringify(db)); },
  fresh() {
    return { users: [], drivers: [], vehicles: [], assignments: [], items: structuredClone(SEED_ITEMS), checklists: [], answers: [], session: null };
  },
};

/* ---- v6: helpers puros (alertas, busca, agrupamento) ---- */
const normalizeText = (v) => String(v ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
// Divergência = algo piorou/está com problema (regularização "ok" sozinha não conta).
function hasDivergence(c) {
  if (!c) return false;
  if (c.alert_level === "critico" || c.alert_level === "atencao") return true;
  return (c.analysis?.divergencias || []).some((d) => d.nivel === "critico" || d.nivel === "atencao");
}
const isUnreadAlert = (c) => hasDivergence(c) && !c.admin_seen_at;
function matchesSearch(c, query, driverNameFn, plateFn) {
  const q = normalizeText(query);
  if (!q) return true;
  return normalizeText(driverNameFn(c.driver_id)).includes(q)
    || normalizeText(plateFn(c.vehicle_id)).includes(q)
    || normalizeText(plateFn(c.vehicle_id)).replace(/[^a-z0-9]/g, "").includes(q.replace(/[^a-z0-9]/g, ""));
}
function monthKey(c) { return String(c.created_at || "").slice(0, 7); } // AAAA-MM
function monthLabel(key) {
  const [y, m] = String(key).split("-");
  const nomes = ["janeiro","fevereiro","março","abril","maio","junho","julho","agosto","setembro","outubro","novembro","dezembro"];
  return m ? `${nomes[Number(m) - 1]} de ${y}` : key;
}
// Agrupa checklists em "subpastas" por placa, motorista ou mês.
function groupReports(checklists, groupBy, driverNameFn, plateFn) {
  const map = new Map();
  for (const c of checklists) {
    const key = groupBy === "motorista" ? c.driver_id : groupBy === "mes" ? monthKey(c) : c.vehicle_id;
    const label = groupBy === "motorista" ? driverNameFn(c.driver_id)
      : groupBy === "mes" ? monthLabel(key) : plateFn(c.vehicle_id);
    if (!map.has(key)) map.set(key, { key, label, items: [], unread: 0, divergencias: 0 });
    const g = map.get(key);
    g.items.push(c);
    if (hasDivergence(c)) g.divergencias++;
    if (isUnreadAlert(c)) g.unread++;
  }
  return [...map.values()].sort((a, b) =>
    groupBy === "mes" ? String(b.key).localeCompare(String(a.key)) : a.label.localeCompare(b.label, "pt-BR"));
}
function filterReports(checklists, f, driverNameFn, plateFn) {
  return checklists.filter((c) =>
    matchesSearch(c, f.search, driverNameFn, plateFn) &&
    (!f.type || c.type === f.type) &&
    (!f.alert || (f.alert === "divergencia" ? hasDivergence(c) : c.alert_level === f.alert)) &&
    (!f.from || String(c.created_at).slice(0, 10) >= f.from) &&
    (!f.to || String(c.created_at).slice(0, 10) <= f.to));
}

let S = {
  profile: null,          // {role, name, username, driver_id}
  tab: null,
  drivers: [], vehicles: [], assignments: [], items: [], checklists: [],
  message: null, error: null,
  filters: { search: "", type: "", alert: "", from: "", to: "" },
  reportGroup: "placa",   // placa | motorista | mes
  reportFolder: null,     // chave da subpasta aberta (null = lista de pastas)
  form: null,             // checklist em preenchimento
  knownChecklistIds: null, // p/ detectar checklist novo no polling do ADM
  pollTimer: null,
};

const DB = {
  async login(username, password) {
    if (DEMO) {
      const db = demoDB.load() || demoDB.fresh();
      const user = db.users.find((u) => u.username === username.trim().toLowerCase());
      if (!user || user.password !== password) throw new Error("Usuário ou senha incorretos.");
      db.session = user.username; demoDB.save(db);
      return { role: user.role, name: user.name, username: user.username, driver_id: user.driver_id || null };
    }
    const { data, error } = await sb.auth.signInWithPassword({ email: emailFor(username), password });
    if (error) throw new Error("Usuário ou senha incorretos.");
    const { data: profile, error: pErr } = await sb.from("profiles").select("*").eq("id", data.user.id).single();
    if (pErr || !profile) throw new Error("Usuário sem perfil cadastrado. Fale com o ADM.");
    return profile;
  },
  async restoreSession() {
    if (DEMO) {
      const db = demoDB.load(); if (!db?.session) return null;
      const user = db.users.find((u) => u.username === db.session);
      return user ? { role: user.role, name: user.name, username: user.username, driver_id: user.driver_id || null } : null;
    }
    const { data } = await sb.auth.getSession();
    if (!data.session) return null;
    const { data: profile } = await sb.from("profiles").select("*").eq("id", data.session.user.id).single();
    return profile || null;
  },
  async logout() {
    if (DEMO) { const db = demoDB.load(); if (db) { db.session = null; demoDB.save(db); } return; }
    await sb.auth.signOut();
  },
  async createAdminDemo(name, username, password) {
    const db = demoDB.load() || demoDB.fresh();
    if (db.users.some((u) => u.username === username)) throw new Error("Já existe um usuário com esse login.");
    db.users.push({ name, username, password, role: "admin" });
    db.session = username; demoDB.save(db);
    return { role: "admin", name, username, driver_id: null };
  },
  async loadAll() {
    if (DEMO) {
      const db = demoDB.load() || demoDB.fresh();
      S.drivers = db.drivers; S.vehicles = db.vehicles; S.assignments = db.assignments;
      S.items = db.items; S.checklists = [...db.checklists].sort((a, b) => b.created_at.localeCompare(a.created_at));
      return;
    }
    const [drivers, vehicles, assignments, items, checklists] = await Promise.all([
      sb.from("drivers").select("*").order("name"),
      sb.from("vehicles").select("*").order("plate"),
      sb.from("assignments").select("*").order("started_at", { ascending: false }),
      sb.from("checklist_items").select("*").order("sort_order"),
      sb.from("checklists").select("*").order("created_at", { ascending: false }).limit(300),
    ]);
    for (const r of [drivers, vehicles, assignments, items, checklists]) if (r.error) throw r.error;
    S.drivers = drivers.data; S.vehicles = vehicles.data; S.assignments = assignments.data;
    S.items = items.data.map(normalizeItem); S.checklists = checklists.data;
  },
  async createDriver({ name, username, password, phone }) {
    username = username.trim().toLowerCase();
    if (DEMO) {
      const db = demoDB.load() || demoDB.fresh();
      if (db.users.some((u) => u.username === username)) throw new Error("Já existe um usuário com esse login.");
      const driver = { id: uid(), name, username, email: emailFor(username), phone: phone || null, active: true, created_at: new Date().toISOString() };
      db.drivers.push(driver);
      db.users.push({ name, username, password, role: "driver", driver_id: driver.id });
      demoDB.save(db); return driver;
    }
    // Criação de usuário exige service_role: passa pela Edge Function.
    const { data, error } = await sb.functions.invoke("create-driver-user", {
      body: { action: "create", name, username, password, phone },
    });
    if (error) throw new Error(await fnError(error));
    if (data?.error) throw new Error(data.error);
    return data.driver;
  },
  async resetDriverPassword(username, password) {
    if (DEMO) {
      const db = demoDB.load(); const u = db.users.find((x) => x.username === username);
      if (!u) throw new Error("Motorista não encontrado.");
      u.password = password; demoDB.save(db); return;
    }
    const { data, error } = await sb.functions.invoke("create-driver-user", {
      body: { action: "reset_password", username, password },
    });
    if (error) throw new Error(await fnError(error));
    if (data?.error) throw new Error(data.error);
  },
  async saveVehicle(vehicle) {
    if (DEMO) {
      const db = demoDB.load();
      if (vehicle.id) Object.assign(db.vehicles.find((v) => v.id === vehicle.id), vehicle);
      else db.vehicles.push({ ...vehicle, id: uid(), active: true, created_at: new Date().toISOString() });
      demoDB.save(db); return;
    }
    const { error } = vehicle.id
      ? await sb.from("vehicles").update(vehicle).eq("id", vehicle.id)
      : await sb.from("vehicles").insert(vehicle);
    if (error) throw error;
  },
  async saveAssignment(driver_id, vehicle_id) {
    if (DEMO) {
      const db = demoDB.load();
      db.assignments.forEach((a) => { if (a.active && (a.driver_id === driver_id || a.vehicle_id === vehicle_id)) { a.active = false; a.ended_at = new Date().toISOString(); } });
      db.assignments.push({ id: uid(), driver_id, vehicle_id, started_at: new Date().toISOString(), ended_at: null, active: true });
      demoDB.save(db); return;
    }
    // Encerra embarques ativos do motorista ou da placa antes de criar o novo
    await sb.from("assignments").update({ active: false, ended_at: new Date().toISOString() })
      .eq("active", true).or(`driver_id.eq.${driver_id},vehicle_id.eq.${vehicle_id}`);
    const { error } = await sb.from("assignments").insert({ driver_id, vehicle_id });
    if (error) throw error;
  },
  async endAssignment(id) {
    if (DEMO) {
      const db = demoDB.load();
      const a = db.assignments.find((x) => x.id === id);
      if (a) { a.active = false; a.ended_at = new Date().toISOString(); }
      demoDB.save(db); return;
    }
    const { error } = await sb.from("assignments")
      .update({ active: false, ended_at: new Date().toISOString() }).eq("id", id);
    if (error) throw error;
  },
  async saveItem(item) {
    item = normalizeItem(item);
    if (DEMO) {
      const db = demoDB.load();
      const existing = item.id && db.items.find((i) => i.id === item.id);
      if (existing) Object.assign(existing, item);
      else db.items.push({ ...item, id: uid(), active: true, sort_order: item.sort_order || db.items.length + 1 });
      demoDB.save(db); return;
    }
    const payload = { ...item }; delete payload.id; delete payload.created_at;
    const { error } = item.id && !String(item.id).startsWith("seed-")
      ? await sb.from("checklist_items").update(payload).eq("id", item.id)
      : await sb.from("checklist_items").insert(payload);
    if (error) throw error;
  },
  // Salva a nova ordem (ids na sequência desejada), renumerando sort_order 1..n.
  async reorderItems(orderedIds) {
    if (DEMO) {
      const db = demoDB.load();
      orderedIds.forEach((id, idx) => {
        const it = db.items.find((i) => i.id === id);
        if (it) it.sort_order = idx + 1;
      });
      demoDB.save(db); return;
    }
    const results = await Promise.all(orderedIds.map((id, idx) =>
      sb.from("checklist_items").update({ sort_order: idx + 1 }).eq("id", id)));
    const failed = results.find((r) => r.error);
    if (failed) throw failed.error;
  },
  async deleteItem(id) {
    if (DEMO) {
      const db = demoDB.load(); db.items = db.items.filter((i) => i.id !== id); demoDB.save(db); return;
    }
    const { error } = await sb.from("checklist_items").update({ active: false }).eq("id", id);
    if (error) throw error;
  },
  async getAnswers(checklistId) {
    if (DEMO) return (demoDB.load()?.answers || [])
      .filter((a) => a.checklist_id === checklistId)
      .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
    const { data, error } = await sb.from("checklist_answers").select("*")
      .eq("checklist_id", checklistId).order("sort_order");
    if (error) throw error;
    return data;
  },
  async uploadPhoto(file, checklistId, itemId) {
    if (DEMO) {
      return await new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(r.result); // data URL só no modo demo
        r.onerror = reject; r.readAsDataURL(file);
      });
    }
    const path = `${checklistId}/${itemId}-${Date.now()}.jpg`;
    const { error } = await sb.storage.from("checklist-photos").upload(path, file, { contentType: file.type || "image/jpeg" });
    if (error) throw error;
    return path;
  },
  async photoUrl(path) {
    if (!path) return null;
    if (DEMO || path.startsWith("data:")) return path;
    const { data } = await sb.storage.from("checklist-photos").createSignedUrl(path, 3600);
    return data?.signedUrl || null;
  },
  // v3: as fotos sobem ANTES do insert das respostas e o photo_path já
  // vai gravado no insert. Antes era insert -> upload -> UPDATE, e o
  // UPDATE batia na RLS (sem policy de update p/ motorista): afetava
  // 0 linhas em silêncio e o relatório mostrava "Sem foto".
  // Se uma foto falhar, o checklist é salvo mesmo assim e o item
  // entra em photoFailures para avisar o motorista na tela.
  async saveChecklistWithPhotos(checklist, answers) {
    const photoFailures = [];
    if (DEMO) {
      for (const a of answers) {
        if (a._photoFile) {
          try { a.photo_path = await DB.uploadPhoto(a._photoFile, checklist.id, a._itemId); }
          catch (e) { a.photo_path = null; photoFailures.push(a.item_name); }
        }
      }
      const db = demoDB.load();
      db.checklists.push(checklist);
      answers.forEach((a) => {
        const { _photoFile, _itemId, ...row } = a;
        db.answers.push({ ...row, id: uid(), checklist_id: checklist.id });
      });
      demoDB.save(db);
      return { saved: checklist, photoFailures };
    }
    const { data, error } = await sb.from("checklists").insert(checklist).select().single();
    if (error) throw error;
    for (const a of answers) {
      if (a._photoFile) {
        try { a.photo_path = await DB.uploadPhoto(a._photoFile, data.id, a._itemId); }
        catch (e) { a.photo_path = null; photoFailures.push(a.item_name); }
      }
    }
    const rows = answers.map((a) => {
      const { _photoFile, _itemId, ...row } = a;
      return { ...row, checklist_id: data.id };
    });
    const { data: inserted, error: aErr } = await sb.from("checklist_answers")
      .insert(rows).select("item_name, sort_order, photo_path");
    if (aErr) throw aErr;
    // Confere o que o banco realmente gravou: foto esperada sem
    // photo_path no retorno = falha, nunca silêncio.
    for (const a of answers) {
      if (a.photo_path) {
        const row = (inserted || []).find((r) => r.sort_order === a.sort_order);
        if (!row || row.photo_path !== a.photo_path) photoFailures.push(a.item_name);
      }
    }
    return { saved: data, photoFailures };
  },
  // v6: leitura dos alertas de divergência (só ADM; coluna admin_seen_at).
  async markAlertRead(id) {
    const seenAt = new Date().toISOString();
    if (DEMO) {
      const db = demoDB.load();
      const c = db.checklists.find((x) => x.id === id);
      if (c) c.admin_seen_at = seenAt;
      demoDB.save(db); return seenAt;
    }
    const { error } = await sb.from("checklists").update({ admin_seen_at: seenAt }).eq("id", id);
    if (error) throw error;
    return seenAt;
  },
  async markAllAlertsRead(ids) {
    const seenAt = new Date().toISOString();
    if (DEMO) {
      const db = demoDB.load();
      db.checklists.forEach((c) => { if (ids.includes(c.id)) c.admin_seen_at = seenAt; });
      demoDB.save(db); return seenAt;
    }
    if (!ids.length) return seenAt;
    const { error } = await sb.from("checklists").update({ admin_seen_at: seenAt }).in("id", ids);
    if (error) throw error;
    return seenAt;
  },
  async updateChecklistAnalysis(id, patch) {
    if (DEMO) {
      const db = demoDB.load();
      Object.assign(db.checklists.find((c) => c.id === id), patch);
      demoDB.save(db); return;
    }
    await sb.from("checklists").update(patch).eq("id", id);
  },
};

async function fnError(error) {
  try {
    const body = await error.context?.json();
    if (body?.error) return body.error;
  } catch { /* ignora */ }
  return "Falha ao chamar a função de criação de usuário. Confira se a Edge Function create-driver-user foi publicada (ver README).";
}

/* ---------------- Análise de divergências ----------------
   Lógica determinística: compara item a item com o checklist de
   referência e classifica o alerta. PONTO DE EXTENSÃO PARA IA
   GENERATIVA: depois de salvar, envie {atual, referencia, divergencias}
   para uma Edge Function que chama o modelo de IA e grave o texto
   retornado em analysis.ai_summary (ver README, seção "IA generativa").
   A análise determinística continua valendo como base auditável. */
function analyzeChecklist(current, currentAnswers, reference, referenceAnswers) {
  const divergencias = [];
  const refByName = new Map((referenceAnswers || []).map((a) => [a.item_name, a]));
  let criticos = 0, atencoes = 0;
  const hoje = current.created_at ? new Date(current.created_at) : new Date();
  hoje.setHours(0, 0, 0, 0);

  const add = (item, nivel, descricao) => {
    if (nivel === "critico") criticos++;
    else if (nivel === "atencao") atencoes++;
    divergencias.push({ item, nivel, descricao });
  };
  const nivelProblema = (ans) => ans.critical ? "critico" : "atencao";

  for (const ans of currentAnswers) {
    const ref = refByName.get(ans.item_name);
    const tipo = ans.response_type || "confirmacao";

    if (tipo === "numero") {
      const valor = ans.value_number == null ? null : Number(ans.value_number);
      const ideal = ans.expected_quantity == null ? null : Number(ans.expected_quantity);
      const refValor = ref?.value_number == null ? null : Number(ref.value_number);
      if (valor != null && ideal != null && valor < ideal) {
        add(ans.item_name, nivelProblema(ans),
          `Quantidade ${valor} abaixo do ideal ${ideal} (faltam ${ideal - valor})` +
          (refValor != null ? `; no checklist anterior eram ${refValor}.` : "."));
      } else if (valor != null && refValor != null && valor < refValor) {
        add(ans.item_name, "atencao",
          `Quantidade caiu de ${refValor} para ${valor} em relação ao checklist anterior` +
          (ideal != null ? ` (ideal: ${ideal}).` : "."));
      } else if (valor != null && ideal != null && valor >= ideal && refValor != null && refValor < ideal) {
        add(ans.item_name, "ok", `Regularizado: quantidade voltou a ${valor} (ideal: ${ideal}).`);
      }
      continue;
    }

    if (tipo === "data") {
      if (!ans.value_date) continue;
      const validade = new Date(String(ans.value_date).slice(0, 10) + "T00:00:00");
      const dias = Math.round((validade - hoje) / 86400000);
      const alertaDias = ans.expiry_alert_days == null ? 30 : Number(ans.expiry_alert_days);
      const refValidade = ref?.value_date ? new Date(String(ref.value_date).slice(0, 10) + "T00:00:00") : null;
      if (dias < 0) {
        add(ans.item_name, nivelProblema(ans),
          `Vencido em ${fmtDateOnly(ans.value_date)} (${Math.abs(dias)} dia(s) atrás).`);
      } else if (dias <= alertaDias) {
        add(ans.item_name, "atencao",
          `Vence em ${fmtDateOnly(ans.value_date)} (em ${dias} dia(s)) — programar renovação.`);
      } else if (refValidade && refValidade < hoje) {
        add(ans.item_name, "ok", `Regularizado: nova validade ${fmtDateOnly(ans.value_date)}.`);
      }
      continue;
    }

    if (tipo === "aptidao") {
      if (ans.status === "inapto") {
        add(ans.item_name, nivelProblema(ans),
          ref?.status === "apto"
            ? "Estava apto no checklist anterior e agora está INAPTO."
            : ref?.status === "inapto"
              ? "Continua INAPTO (já estava inapto no anterior)."
              : `Registrado como INAPTO${ans.critical ? " (item crítico)" : ""}.`);
      } else if (ans.status === "apto" && ref?.status === "inapto") {
        add(ans.item_name, "ok", "Regularizado: estava inapto e agora está apto.");
      }
      continue;
    }

    if (tipo === "foto") {
      // Item só de foto: a foto fica registrada para comparação visual no
      // histórico. Só vira divergência se, por algum motivo, vier sem foto.
      if (!ans.photo_path && !ans._photoFile) {
        add(ans.item_name, nivelProblema(ans), "Item de foto enviado sem foto.");
      }
      continue;
    }

    // confirmacao (comportamento da v1)
    const problema = ans.status === "faltando" || ans.status === "avaria";
    if (problema) {
      const eraOk = !ref || ref.status === "ok" || ref.status === "na";
      add(ans.item_name, nivelProblema(ans),
        ref
          ? (eraOk
              ? `Estava ${STATUS_LABEL[ref.status]} no checklist anterior e agora está ${STATUS_LABEL[ans.status].toLowerCase()}.`
              : `Continua ${STATUS_LABEL[ans.status].toLowerCase()} (já estava ${STATUS_LABEL[ref.status].toLowerCase()} no anterior).`)
          : `Registrado como ${STATUS_LABEL[ans.status].toLowerCase()}${ans.critical ? " (item crítico)" : ""}.`);
    } else if (ref && (ref.status === "faltando" || ref.status === "avaria") && ans.status === "ok") {
      add(ans.item_name, "ok", `Regularizado: estava ${STATUS_LABEL[ref.status].toLowerCase()} e agora está OK.`);
    }
  }

  if (reference && current.km != null && reference.km != null && Number(current.km) < Number(reference.km)) {
    add("Quilometragem", "atencao",
      `Km atual (${current.km}) menor que o do checklist anterior (${reference.km}). Conferir lançamento.`);
  }

  const alert = criticos > 0 ? "critico" : atencoes > 0 ? "atencao" : "ok";
  const resumo = !reference
    ? (alert === "ok" ? "Primeiro checklist registrado desta placa, sem problemas apontados."
       : `Primeiro checklist registrado desta placa, com ${criticos} item(ns) crítico(s) e ${atencoes} ponto(s) de atenção.`)
    : alert === "critico"
      ? `Divergência crítica em relação ao checklist de ${TIPO_LABEL[reference.type].toLowerCase()} de ${fmtDate(reference.created_at)}: ${criticos} item(ns) crítico(s) com problema.`
      : alert === "atencao"
        ? `Pontos de atenção em relação ao checklist de ${TIPO_LABEL[reference.type].toLowerCase()} de ${fmtDate(reference.created_at)}.`
        : `Sem divergências relevantes em relação ao checklist de ${TIPO_LABEL[reference.type].toLowerCase()} de ${fmtDate(reference.created_at)}.`;

  const recomendacoes = [];
  if (criticos > 0) recomendacoes.push("Não liberar o veículo até repor/reparar os itens críticos e registrar novo checklist.");
  if (current.type === "saida" && criticos > 0) recomendacoes.push("Conferir com o motorista a origem das divergências antes de encerrar o embarque.");
  if (divergencias.some((d) => /Vence em/.test(d.descricao))) recomendacoes.push("Programar a renovação dos itens vencendo.");
  if (divergencias.some((d) => /abaixo do ideal/.test(d.descricao))) recomendacoes.push("Repor as quantidades abaixo do ideal.");
  if (atencoes > 0 && criticos === 0) recomendacoes.push("Programar manutenção/reposição dos itens de atenção na próxima parada.");
  if (alert === "ok") recomendacoes.push("Nenhuma ação necessária.");

  return { alert_level: alert, analysis: { resumo, divergencias, recomendacoes, gerado_em: new Date().toISOString() } };
}

function findReference(checklist) {
  const anteriores = S.checklists
    .filter((c) => c.vehicle_id === checklist.vehicle_id && c.id !== checklist.id)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  if (checklist.type === "saida" && checklist.assignment_id) {
    const entrada = anteriores.find((c) => c.type === "entrada" && c.assignment_id === checklist.assignment_id);
    if (entrada) return entrada;
  }
  return anteriores[0] || null;
}

/* ---------------- Helpers de exibição ---------------- */
const driverName = (id) => S.drivers.find((d) => d.id === id)?.name || "—";
const vehiclePlate = (id) => S.vehicles.find((v) => v.id === id)?.plate || "—";
const activeAssignmentForDriver = (driverId) => S.assignments.find((a) => a.active && a.driver_id === driverId);
const alertBadge = (level) => level
  ? `<span class="badge badge-${level}">${{ critico: "CRÍTICO", atencao: "ATENÇÃO", ok: "OK" }[level]}</span>` : "";

function shell(content) {
  const isAdmin = S.profile.role === "admin";
  const unread = isAdmin ? S.checklists.filter(isUnreadAlert).length : 0;
  const tabs = isAdmin
    ? [["painel", "Painel"], ["alertas", `Alertas${unread ? ` (${unread})` : ""}`], ["motoristas", "Motoristas"], ["placas", "Placas"], ["embarques", "Embarques"], ["itens", "Itens"], ["historico", "Relatórios"]]
    : [["checklist", "Checklist"], ["meu-historico", "Meus envios"]];
  $app.innerHTML = `
    ${DEMO ? '<div class="demo-banner">MODO DEMO — dados salvos só neste aparelho. Configure o Supabase no config.js para valer.</div>' : ""}
    <header class="top">
      <span class="brand"><img src="assets/logo.png" alt="Brambila"></span>
      <h1>Checklist<span class="brand-sub">de caminhões</span></h1>
      <div class="who">${esc(S.profile.name)}<br>${isAdmin ? "ADM" : "Motorista"} · <a href="#" id="logout" class="logout">Sair</a></div>
    </header>
    <main>
      ${S.error ? `<div class="error">${esc(S.error)}</div>` : ""}
      ${S.message ? `<div class="success">${esc(S.message)}</div>` : ""}
      ${content}
    </main>
    <nav class="tabs">${tabs.map(([id, label]) =>
      `<button data-tab="${id}" class="${S.tab === id ? "active" : ""}">${label}</button>`).join("")}
    </nav>`;
  document.getElementById("logout").onclick = async (e) => {
    e.preventDefault(); stopAdminPolling(); await DB.logout(); S.profile = null; S.form = null; renderLogin();
  };
  $app.querySelectorAll("[data-tab]").forEach((b) => b.onclick = () => { S.tab = b.dataset.tab; S.error = S.message = null; render(); });
}

function render() {
  if (!S.profile) return renderLogin();
  const views = {
    painel: viewPainel, alertas: viewAlertas, motoristas: viewMotoristas, placas: viewPlacas,
    embarques: viewEmbarques, itens: viewItens, historico: viewHistorico,
    checklist: viewChecklist, "meu-historico": viewMeuHistorico,
  };
  (views[S.tab] || viewPainel)();
}

async function refresh(tab) {
  try { await DB.loadAll(); } catch (e) { S.error = "Erro ao carregar dados: " + (e.message || e); }
  if (S.knownChecklistIds === null) S.knownChecklistIds = new Set(S.checklists.map((c) => c.id));
  if (tab) S.tab = tab;
  render();
  if (S.profile?.role === "admin") startAdminPolling();
}

/* ---------------- v6: alertas de divergência (só ADM) ---------------- */
async function markAlertAsRead(id) {
  const c = S.checklists.find((x) => x.id === id);
  if (!c || !isUnreadAlert(c)) return;
  c.admin_seen_at = new Date().toISOString(); // otimista; banco confirma abaixo
  document.getElementById("card-" + id)?.classList.remove("card-unread");
  try { c.admin_seen_at = await DB.markAlertRead(id); }
  catch (e) { /* sem a migration-v4 a coluna não existe: mantém só nesta sessão */ }
  updateAlertBadge();
}
function updateAlertBadge() {
  const unread = S.checklists.filter(isUnreadAlert).length;
  const btn = $app.querySelector('[data-tab="alertas"]');
  if (btn) btn.textContent = `Alertas${unread ? ` (${unread})` : ""}`;
}
function notifyAdmin(c) {
  const divs = (c.analysis?.divergencias || []).filter((d) => d.nivel !== "ok");
  const titulo = c.alert_level === "critico" ? "🔴 Divergência crítica no checklist" : "🟠 Divergência no checklist";
  const corpo = `${vehiclePlate(c.vehicle_id)} · ${driverName(c.driver_id)} · ${TIPO_LABEL[c.type]}`
    + (divs.length ? ` — ${divs[0].item}: ${divs[0].descricao}` : "");
  if ("Notification" in window && Notification.permission === "granted") {
    try {
      const n = new Notification(titulo, { body: corpo, icon: "assets/icon-192.png", tag: "checklist-" + c.id });
      n.onclick = () => { window.focus(); S.tab = "alertas"; render(); n.close(); };
    } catch (e) { /* navegador sem suporte: fica o aviso na tela */ }
  }
  S.message = `${titulo}: ${corpo}`;
}
// Enquanto o ADM estiver logado, verifica a cada 60s se chegou
// checklist novo com divergência e avisa (tela + notificação).
// Com o app fechado não há aviso: isso exigiria push com servidor.
function startAdminPolling() {
  if (S.pollTimer || S.profile?.role !== "admin") return;
  S.pollTimer = setInterval(async () => {
    if (S.profile?.role !== "admin") return stopAdminPolling();
    try {
      const known = S.knownChecklistIds || new Set();
      await DB.loadAll();
      const novos = S.checklists.filter((c) => !known.has(c.id));
      S.knownChecklistIds = new Set(S.checklists.map((c) => c.id));
      const comDivergencia = novos.filter(hasDivergence);
      if (comDivergencia.length) {
        comDivergencia.forEach(notifyAdmin);
        render();
      } else if (novos.length && ["painel", "alertas", "historico"].includes(S.tab)
                 && !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)) {
        render();
      } else {
        updateAlertBadge();
      }
    } catch (e) { /* sem rede: tenta de novo no próximo ciclo */ }
  }, 60000);
}
function stopAdminPolling() {
  if (S.pollTimer) clearInterval(S.pollTimer);
  S.pollTimer = null;
  S.knownChecklistIds = null;
}
function notificationButtonHtml() {
  if (!("Notification" in window)) return "";
  if (Notification.permission === "granted")
    return `<p class="muted">🔔 Avisos neste aparelho: <strong>ativados</strong>. Você é avisado quando chegar checklist com divergência e o app estiver aberto.</p>`;
  if (Notification.permission === "denied")
    return `<p class="muted">🔕 Avisos bloqueados neste aparelho. Para ativar, libere as notificações deste site nas configurações do navegador.</p>`;
  return `<button class="btn-secondary btn-small" id="enable-notifications">🔔 Ativar avisos neste aparelho</button>
    <p class="muted">Avisa neste aparelho quando chegar checklist com divergência, enquanto o app estiver aberto.</p>`;
}
function bindNotificationButton() {
  const b = document.getElementById("enable-notifications");
  if (b) b.onclick = async () => {
    try { await Notification.requestPermission(); } catch (e) { /* ignora */ }
    render();
  };
}

function viewAlertas() {
  const alertas = S.checklists.filter(hasDivergence);
  const naoLidos = alertas.filter(isUnreadAlert);
  shell(`
    <div class="card"><h2>🔔 Alertas de divergência</h2>
      <p class="muted">Checklists com diferença em relação ao anterior (item que piorou, quantidade que caiu,
      km menor, validade vencendo/vencida, inapto…). Só o ADM vê esta tela.</p>
      <p><strong>${naoLidos.length}</strong> não lido(s) de ${alertas.length} alerta(s) no total.</p>
      ${notificationButtonHtml()}
      ${naoLidos.length ? `<button class="btn-secondary btn-small" id="mark-all-read">Marcar todos como lidos</button>` : ""}
    </div>
    ${alertas.map(checklistCard).join("") || '<div class="card muted">Nenhum checklist com divergência até agora. 🎉</div>'}
  `);
  bindNotificationButton();
  const all = document.getElementById("mark-all-read");
  if (all) all.onclick = async () => {
    const ids = naoLidos.map((c) => c.id);
    naoLidos.forEach((c) => { c.admin_seen_at = new Date().toISOString(); });
    try { await DB.markAllAlertsRead(ids); } catch (e) { /* ver markAlertAsRead */ }
    S.message = "Todos os alertas marcados como lidos.";
    render();
  };
  bindChecklistCards();
}

function checklistCard(c) {
  const divs = c.analysis?.divergencias || [];
  const unread = S.profile?.role === "admin" && isUnreadAlert(c);
  return `<div class="card${unread ? " card-unread" : ""}" id="card-${c.id}">
    <div class="row" style="align-items:center">
      <div class="grow" style="flex:2">
        <strong>${esc(vehiclePlate(c.vehicle_id))}</strong>
        <span class="badge badge-tipo">${TIPO_LABEL[c.type]}</span> ${alertBadge(c.alert_level)}${unread ? ' <span class="badge badge-novo">NOVO</span>' : ""}
        <div class="muted">${esc(driverName(c.driver_id))} · ${fmtDate(c.created_at)}${c.km != null ? ` · ${esc(c.km)} km` : ""}${c.fuel_level ? ` · combustível: ${esc(c.fuel_level)}` : ""}</div>
      </div>
    </div>
    ${c.analysis?.resumo ? `<p style="margin:.6rem 0 0">${esc(c.analysis.resumo)}</p>` : ""}
    ${divs.length ? `<ul class="divergencias">${divs.map((d) =>
      `<li>${alertBadge(d.nivel)} <strong>${esc(d.item)}</strong> — ${esc(d.descricao)}</li>`).join("")}</ul>` : ""}
    ${c.analysis?.recomendacoes?.length ? `<p class="muted"><strong>Recomendação:</strong> ${esc(c.analysis.recomendacoes.join(" "))}</p>` : ""}
    ${c.notes ? `<p class="muted"><strong>Obs. do motorista:</strong> ${esc(c.notes)}</p>` : ""}
    <div class="row card-actions">
      <button class="btn-secondary btn-small" data-pdf="${c.id}">⬇ Exportar PDF</button>
    </div>
    <details data-checklist="${c.id}"><summary>📷 Ver itens e fotos do relatório</summary><div id="answers-${c.id}" class="muted">Carregando…</div></details>
  </div>`;
}

function bindChecklistCards() {
  bindAnswerDetails();
  $app.querySelectorAll("[data-pdf]").forEach((b) => b.onclick = () => exportChecklistPdf(b.dataset.pdf));
}

function bindAnswerDetails() {
  $app.querySelectorAll("details").forEach((det) => {
    det.addEventListener("toggle", async () => {
      if (!det.open) return;
      // ADM abriu o relatório de um alerta: marca como lido.
      if (S.profile?.role === "admin" && det.dataset.checklist) markAlertAsRead(det.dataset.checklist);
      const box = det.querySelector("[id^='answers-']");
      if (!box || box.dataset.loaded) return;
      box.dataset.loaded = "1";
      const id = box.id.replace("answers-", "");
      try {
        const answers = await DB.getAnswers(id);
        const withUrl = await Promise.all(answers.map(async (a) => ({
          a, url: a.photo_path ? await DB.photoUrl(a.photo_path) : null,
        })));
        const fotos = withUrl.filter((x) => x.url);
        const gallery = fotos.length ? `
          <h4 class="gallery-title">📷 Fotos do relatório (${fotos.length})</h4>
          <div class="photo-gallery">${fotos.map(({ a, url }) => `
            <figure>
              <a href="${esc(url)}" target="_blank" rel="noopener">
                <img src="${esc(url)}" alt="Foto: ${esc(a.item_name)}" loading="lazy">
              </a>
              <figcaption>${a.sort_order ? `${a.sort_order}. ` : ""}${esc(a.item_name)}</figcaption>
            </figure>`).join("")}
          </div>
          <p class="muted">Toque numa foto para ampliar.</p>` : "";
        const rows = withUrl.map(({ a, url }) => {
          const tipo = a.response_type || "confirmacao";
          let badge;
          if (tipo === "numero") {
            const abaixo = a.expected_quantity != null && Number(a.value_number) < Number(a.expected_quantity);
            badge = `<span class="badge ${abaixo ? (a.critical ? "badge-critico" : "badge-atencao") : "badge-ok"}">Qtd: ${esc(a.value_number ?? "—")}${a.expected_quantity != null ? ` / ideal ${esc(a.expected_quantity)}` : ""}</span>`;
          } else if (tipo === "data") {
            const dias = a.value_date ? Math.round((new Date(String(a.value_date).slice(0, 10) + "T00:00:00") - new Date(new Date().toDateString())) / 86400000) : null;
            const alertaDias = a.expiry_alert_days == null ? 30 : Number(a.expiry_alert_days);
            badge = `<span class="badge ${dias != null && dias < 0 ? (a.critical ? "badge-critico" : "badge-atencao") : dias != null && dias <= alertaDias ? "badge-atencao" : "badge-ok"}">Validade: ${fmtDateOnly(a.value_date)}</span>`;
          } else if (tipo === "aptidao") {
            badge = `<span class="badge ${a.status === "apto" ? "badge-ok" : a.critical ? "badge-critico" : "badge-atencao"}">${STATUS_LABEL[a.status] || esc(a.status)}</span>`;
          } else if (tipo === "foto") {
            badge = `<span class="badge ${url ? "badge-ok" : "badge-atencao"}">${url ? "📷 Foto registrada" : a.photo_path ? "Foto não carregou" : "Sem foto"}</span>`;
          } else {
            badge = `<span class="badge ${a.status === "ok" ? "badge-ok" : a.status === "faltando" ? "badge-critico" : a.status === "avaria" ? "badge-atencao" : "badge-tipo"}">${STATUS_LABEL[a.status] || esc(a.status)}</span>`;
          }
          return `<div class="list-item"><div class="grow">
            <span class="title">${a.sort_order ? `<span class="item-num">${a.sort_order}</span> ` : ""}${esc(a.item_name)}</span>${a.critical ? ' <span class="crit">CRÍTICO</span>' : ""}
            ${a.note ? `<div class="muted">${esc(a.note)}</div>` : ""}
            ${url ? `<a href="${esc(url)}" target="_blank" rel="noopener"><img class="photo-preview" src="${esc(url)}" alt="Foto do item" loading="lazy"></a>` : ""}
          </div>${badge}</div>`;
        });
        box.innerHTML = gallery + (rows.join("") || "Sem itens.");
      } catch (e) { box.textContent = "Erro ao carregar itens."; }
    });
  });
}

/* ---------------- Login ---------------- */
function renderLogin() {
  const demoHasAdmin = DEMO && (demoDB.load()?.users || []).some((u) => u.role === "admin");
  $app.innerHTML = `
    ${DEMO ? '<div class="demo-banner">MODO DEMO — dados salvos só neste aparelho.</div>' : ""}
    <div class="login-wrap">
      <div class="login-hero">
        <img class="logo-img" src="assets/logo.png" alt="Brambila">
        <h1>Checklist de Caminhões</h1>
        <p class="sub">Entrada · Rotina · Saída</p>
        <svg class="truck-art" viewBox="0 0 320 64" aria-hidden="true" focusable="false">
          <path d="M6 44h196V14H6z" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/>
          <path d="M202 44V24h34l22 12v8h-14" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/>
          <path d="M214 24v10h30" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/>
          <path d="M2 52h316" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-dasharray="14 10"/>
          <circle cx="52" cy="46" r="8" fill="#fff" stroke="currentColor" stroke-width="3"/>
          <circle cx="160" cy="46" r="8" fill="#fff" stroke="currentColor" stroke-width="3"/>
          <circle cx="232" cy="46" r="8" fill="#fff" stroke="currentColor" stroke-width="3"/>
        </svg>
      </div>
      <p class="sub login-sub">Entre com seu usuário e senha</p>
      <div class="card">
        ${S.error ? `<div class="error">${esc(S.error)}</div>` : ""}
        <label for="login-user">Usuário</label>
        <input id="login-user" autocomplete="username" autocapitalize="none" placeholder="ex.: joao.silva">
        <label for="login-pass">Senha</label>
        <input id="login-pass" type="password" autocomplete="current-password">
        <div style="height:.9rem"></div>
        <button class="btn" id="login-btn">Entrar</button>
      </div>
      ${DEMO && !demoHasAdmin ? `
      <div class="card">
        <h2>Primeiro acesso (demo)</h2>
        <p class="muted">Crie o usuário ADM para testar. Na versão com Supabase, o ADM é criado no painel do Supabase (ver README).</p>
        <label for="adm-name">Nome</label><input id="adm-name">
        <label for="adm-user">Usuário ADM</label><input id="adm-user" autocapitalize="none" placeholder="ex.: admin">
        <label for="adm-pass">Senha</label><input id="adm-pass" type="password">
        <div style="height:.9rem"></div>
        <button class="btn btn-secondary" id="adm-btn">Criar ADM e entrar</button>
      </div>` : ""}
    </div>`;
  const doLogin = async () => {
    S.error = null;
    try {
      S.profile = await DB.login(
        document.getElementById("login-user").value,
        document.getElementById("login-pass").value);
      // Motorista cai direto na aba do checklist; ADM, no painel.
      S.tab = S.profile.role === "admin" ? "painel" : "checklist";
      await refresh();
    } catch (e) { S.error = e.message; renderLogin(); }
  };
  document.getElementById("login-btn").onclick = doLogin;
  document.getElementById("login-pass").addEventListener("keydown", (e) => { if (e.key === "Enter") doLogin(); });
  const admBtn = document.getElementById("adm-btn");
  if (admBtn) admBtn.onclick = async () => {
    S.error = null;
    try {
      S.profile = await DB.createAdminDemo(
        document.getElementById("adm-name").value.trim(),
        document.getElementById("adm-user").value.trim().toLowerCase(),
        document.getElementById("adm-pass").value);
      S.tab = "painel";
      await refresh();
    } catch (e) { S.error = e.message; renderLogin(); }
  };
}

/* ---------------- ADM: painel ---------------- */
function viewPainel() {
  const ativos = S.assignments.filter((a) => a.active);
  const criticos = S.checklists.filter((c) => c.alert_level === "critico");
  shell(`
    <div class="card"><h2>Painel</h2>
      <div class="kpi-grid">
        <div class="kpi"><div class="n">${S.drivers.filter((d) => d.active).length}</div><div class="l">Motoristas</div></div>
        <div class="kpi"><div class="n">${ativos.length}</div><div class="l">Embarques ativos</div></div>
        <div class="kpi"><div class="n">${criticos.length}</div><div class="l">Alertas críticos</div></div>
      </div>
    </div>
    <div class="card"><h2>Embarques ativos</h2>
      ${ativos.length ? ativos.map((a) => `<div class="list-item"><div class="grow">
        <span class="title">${esc(driverName(a.driver_id))}</span> → <strong>${esc(vehiclePlate(a.vehicle_id))}</strong>
        <div class="muted">desde ${fmtDate(a.started_at)}</div></div></div>`).join("")
        : '<p class="muted">Nenhum embarque ativo. Cadastre motoristas e placas e faça o embarque.</p>'}
    </div>
    ${(() => { const naoLidos = S.checklists.filter(isUnreadAlert); return `
    <div class="card${naoLidos.length ? " card-unread" : ""}"><h2>🔔 Alertas de divergência</h2>
      ${naoLidos.length
        ? `<p><strong>${naoLidos.length} checklist(s) com divergência</strong> aguardando sua leitura.</p>
           <button class="btn" id="go-alerts">Ver alertas</button>`
        : '<p class="muted">Nenhum alerta novo. Você é avisado aqui quando um checklist vier com diferença do anterior.</p>'}
      ${notificationButtonHtml()}
    </div>`; })()}
    <h2 style="margin:.4rem 0 .8rem">Checklists recentes</h2>
    ${S.checklists.slice(0, 10).map(checklistCard).join("") || '<div class="card muted">Nenhum checklist enviado ainda.</div>'}
  `);
  bindNotificationButton();
  const go = document.getElementById("go-alerts");
  if (go) go.onclick = () => { S.tab = "alertas"; S.error = S.message = null; render(); };
  bindChecklistCards();
}

/* ---------------- ADM: motoristas ---------------- */
function viewMotoristas() {
  shell(`
    <div class="card"><h2>Novo motorista (cria login e senha)</h2>
      <label>Nome completo</label><input id="d-name">
      <div class="row">
        <div><label>Usuário (login)</label><input id="d-user" autocapitalize="none" placeholder="ex.: joao.silva"></div>
        <div><label>Senha inicial</label><input id="d-pass" type="text" placeholder="mín. 6 caracteres"></div>
      </div>
      <label>Telefone (opcional)</label><input id="d-phone" inputmode="tel">
      <div style="height:.9rem"></div>
      <button class="btn" id="d-create">Criar motorista</button>
      <p class="muted">Passe o usuário e a senha para o motorista. Ele entra pelo mesmo link e cai direto no checklist do caminhão embarcado.</p>
    </div>
    <div class="card"><h2>Motoristas cadastrados</h2>
      ${S.drivers.length ? S.drivers.map((d) => {
        const emb = activeAssignmentForDriver(d.id);
        return `<div class="list-item"><div class="grow">
          <span class="title">${esc(d.name)}</span>
          <div class="muted">login: <strong>${esc(d.username)}</strong>${d.phone ? " · " + esc(d.phone) : ""}${emb ? ` · embarcado na placa <strong>${esc(vehiclePlate(emb.vehicle_id))}</strong>` : " · sem embarque"}</div>
        </div>
        <button class="btn-secondary btn-small" data-reset="${esc(d.username)}">Redefinir senha</button></div>`;
      }).join("") : '<p class="muted">Nenhum motorista cadastrado.</p>'}
    </div>`);
  document.getElementById("d-create").onclick = async () => {
    S.error = S.message = null;
    try {
      const name = document.getElementById("d-name").value.trim();
      const username = document.getElementById("d-user").value.trim();
      const password = document.getElementById("d-pass").value;
      if (!name || !username || password.length < 6) throw new Error("Preencha nome, usuário e senha com pelo menos 6 caracteres.");
      await DB.createDriver({ name, username, password, phone: document.getElementById("d-phone").value.trim() });
      S.message = `Motorista ${name} criado. Login: ${username.toLowerCase()}`;
      await refresh("motoristas");
    } catch (e) { S.error = e.message; render(); }
  };
  $app.querySelectorAll("[data-reset]").forEach((b) => b.onclick = async () => {
    const nova = prompt(`Nova senha para ${b.dataset.reset} (mín. 6 caracteres):`);
    if (!nova) return;
    S.error = S.message = null;
    try {
      if (nova.length < 6) throw new Error("Senha muito curta.");
      await DB.resetDriverPassword(b.dataset.reset, nova);
      S.message = "Senha redefinida.";
    } catch (e) { S.error = e.message; }
    render();
  });
}

/* ---------------- ADM: placas ---------------- */
function viewPlacas() {
  shell(`
    <div class="card"><h2>Nova placa / veículo</h2>
      <div class="row">
        <div><label>Placa</label><input id="v-plate" autocapitalize="characters" placeholder="ABC1D23"></div>
        <div><label>Modelo</label><input id="v-model" placeholder="ex.: Scania R450 + carreta"></div>
      </div>
      <label>Tipo</label>
      <select id="v-type"><option>cavalo+carreta</option><option>cavalo</option><option>carreta</option><option>truck</option><option>outro</option></select>
      <div style="height:.9rem"></div>
      <button class="btn" id="v-create">Cadastrar placa</button>
    </div>
    <div class="card"><h2>Veículos</h2>
      ${S.vehicles.length ? S.vehicles.map((v) => {
        const emb = S.assignments.find((a) => a.active && a.vehicle_id === v.id);
        return `<div class="list-item"><div class="grow">
          <span class="title">${esc(v.plate)}</span> <span class="muted">${esc(v.model || "")} · ${esc(v.vehicle_type || "")}</span>
          <div class="muted">${emb ? "Motorista: " + esc(driverName(emb.driver_id)) : "Sem motorista embarcado"}</div>
        </div></div>`;
      }).join("") : '<p class="muted">Nenhum veículo cadastrado.</p>'}
    </div>`);
  document.getElementById("v-create").onclick = async () => {
    S.error = S.message = null;
    try {
      const plate = document.getElementById("v-plate").value.trim().toUpperCase();
      if (!plate) throw new Error("Informe a placa.");
      await DB.saveVehicle({ plate, model: document.getElementById("v-model").value.trim(), vehicle_type: document.getElementById("v-type").value });
      S.message = `Placa ${plate} cadastrada.`;
      await refresh("placas");
    } catch (e) { S.error = e.message?.includes("duplicate") ? "Essa placa já está cadastrada." : e.message; render(); }
  };
}

/* ---------------- ADM: embarques ---------------- */
function viewEmbarques() {
  const ativos = S.assignments.filter((a) => a.active);
  const encerrados = S.assignments.filter((a) => !a.active).slice(0, 20);
  shell(`
    <div class="card"><h2>Novo embarque</h2>
      <label>Motorista</label>
      <select id="a-driver">${S.drivers.filter((d) => d.active).map((d) => `<option value="${d.id}">${esc(d.name)} (${esc(d.username)})</option>`).join("")}</select>
      <label>Placa</label>
      <select id="a-vehicle">${S.vehicles.filter((v) => v.active).map((v) => `<option value="${v.id}">${esc(v.plate)}${v.model ? " — " + esc(v.model) : ""}</option>`).join("")}</select>
      <div style="height:.9rem"></div>
      <button class="btn" id="a-create">Embarcar motorista</button>
      <p class="muted">Se o motorista ou a placa já tiverem embarque ativo, ele é encerrado automaticamente.</p>
    </div>
    <div class="card"><h2>Embarques ativos</h2>
      ${ativos.length ? ativos.map((a) => `<div class="list-item"><div class="grow">
        <span class="title">${esc(driverName(a.driver_id))}</span> → <strong>${esc(vehiclePlate(a.vehicle_id))}</strong>
        <div class="muted">desde ${fmtDate(a.started_at)}</div></div>
        <button class="btn-danger btn-small" data-end="${a.id}">Encerrar</button></div>`).join("")
        : '<p class="muted">Nenhum embarque ativo.</p>'}
    </div>
    ${encerrados.length ? `<div class="card"><h2>Encerrados recentes</h2>
      ${encerrados.map((a) => `<div class="list-item"><div class="grow">
        ${esc(driverName(a.driver_id))} → <strong>${esc(vehiclePlate(a.vehicle_id))}</strong>
        <div class="muted">${fmtDate(a.started_at)} até ${fmtDate(a.ended_at)}</div></div></div>`).join("")}
    </div>` : ""}`);
  document.getElementById("a-create").onclick = async () => {
    S.error = S.message = null;
    try {
      const driver_id = document.getElementById("a-driver").value;
      const vehicle_id = document.getElementById("a-vehicle").value;
      if (!driver_id || !vehicle_id) throw new Error("Cadastre motorista e placa antes de embarcar.");
      await DB.saveAssignment(driver_id, vehicle_id);
      S.message = "Embarque feito. O motorista já vê esse caminhão ao entrar.";
      await refresh("embarques");
    } catch (e) { S.error = e.message; render(); }
  };
  $app.querySelectorAll("[data-end]").forEach((b) => b.onclick = async () => {
    if (!confirm("Encerrar este embarque?")) return;
    S.error = S.message = null;
    try { await DB.endAssignment(b.dataset.end); S.message = "Embarque encerrado."; await refresh("embarques"); }
    catch (e) { S.error = e.message; render(); }
  });
}

/* ---------------- ADM: itens ---------------- */
function itemDetailsLabel(i) {
  const parts = [esc(i.category), (i.types || []).map((t) => TIPO_LABEL[t]).join(", ")];
  parts.push(RESPONSE_LABEL[i.response_type].split(" (")[0]);
  if (i.response_type === "numero" && i.expected_quantity != null) parts.push(`ideal: ${i.expected_quantity}`);
  if (i.response_type === "data") parts.push(`alerta ${i.expiry_alert_days} dias antes`);
  if (i.response_type !== "foto") parts.push(PHOTO_MODE_LABEL[i.photo_mode].toLowerCase());
  return parts.join(" · ");
}

function viewItens(editing) {
  const items = S.items.filter((i) => i.active !== false)
    .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
  const e = editing ? normalizeItem(editing) : { response_type: "confirmacao", photo_mode: "opcional", expiry_alert_days: 30 };
  const posAtual = e.id ? items.findIndex((i) => i.id === e.id) + 1 : items.length + 1;
  shell(`
    <div class="card"><h2>${e.id ? "Editar item" : "Novo item do checklist"}</h2>
      <label>Nome do item (como aparece para o motorista)</label>
      <input id="i-name" value="${esc(e.name || "")}" placeholder="ex.: Cintas de amarração">
      <div class="row">
        <div><label>Categoria</label><input id="i-cat" value="${esc(e.category || "Geral")}"></div>
        <div><label>Posição na ordem</label>
          <input id="i-pos" type="number" min="1" max="${items.length + (e.id ? 0 : 1)}" value="${posAtual}">
          <div class="muted">1 = primeiro item que o motorista vê.</div></div>
      </div>
      <label>Como o motorista responde?</label>
      <select id="i-response">
        ${Object.entries(RESPONSE_LABEL).map(([k, v]) =>
          `<option value="${k}" ${e.response_type === k ? "selected" : ""}>${v}</option>`).join("")}
      </select>
      <div id="i-numero-row" ${e.response_type === "numero" ? "" : 'style="display:none"'}>
        <label>Quantidade ideal / esperada (opcional)</label>
        <input id="i-expected" type="number" min="0" step="any" inputmode="decimal"
          value="${e.expected_quantity ?? ""}" placeholder="ex.: 12 — deixe vazio para só registrar">
        <div class="muted">Se o motorista informar menos que o ideal, a análise aponta a discrepância.</div>
      </div>
      <div id="i-data-row" ${e.response_type === "data" ? "" : 'style="display:none"'}>
        <label>Avisar quantos dias antes do vencimento?</label>
        <input id="i-alert-days" type="number" min="0" step="1" inputmode="numeric" value="${e.expiry_alert_days ?? 30}">
        <div class="muted">Data vencida ou vencendo nesse prazo gera alerta para o ADM.</div>
      </div>
      <div id="i-photo-row" ${e.response_type === "foto" ? 'style="display:none"' : ""}>
        <label>Foto neste item</label>
        <select id="i-photo-mode">
          ${Object.entries(PHOTO_MODE_LABEL).map(([k, v]) =>
            `<option value="${k}" ${e.photo_mode === k ? "selected" : ""}>${v}</option>`).join("")}
        </select>
      </div>
      <p class="muted" id="i-foto-note" ${e.response_type === "foto" ? "" : 'style="display:none"'}>
        Item só de foto: o motorista não responde pergunta nenhuma, só fotografa — e o checklist não envia sem a foto.</p>
      <label>Crítico?</label>
      <select id="i-crit">
        <option value="0" ${!e.critical ? "selected" : ""}>Não</option>
        <option value="1" ${e.critical ? "selected" : ""}>Sim — alerta vermelho se der problema</option>
      </select>
      <label>Entra em quais checklists?</label>
      <div class="row">
        ${["entrada", "rotina", "saida"].map((t) => `<label style="font-weight:400"><input type="checkbox" class="i-type" value="${t}" style="width:auto" ${!e.types || e.types.includes(t) ? "checked" : ""}> ${TIPO_LABEL[t]}</label>`).join("")}
      </div>
      <div style="height:.9rem"></div>
      <div class="row">
        <button class="btn" id="i-save">${e.id ? "Salvar alterações" : "Adicionar item"}</button>
        ${e.id ? '<button class="btn-secondary" id="i-cancel">Cancelar</button>' : ""}
      </div>
    </div>
    <div class="card"><h2>Itens na ordem do motorista (${items.length})</h2>
      <p class="muted">Use as setas ↑ ↓ (ou arraste no computador) para mudar a sequência. O motorista segue exatamente esta ordem.</p>
      ${items.map((i, idx) => `<div class="list-item item-row" draggable="true" data-row="${i.id}">
        <span class="item-num">${idx + 1}</span>
        <div class="grow">
          <span class="title">${esc(i.name)}</span>${i.critical ? ' <span class="crit">CRÍTICO</span>' : ""}
          <div class="muted">${itemDetailsLabel(i)}</div>
        </div>
        <button class="btn-secondary btn-small btn-move" data-up="${i.id}" ${idx === 0 ? "disabled" : ""} aria-label="Subir">↑</button>
        <button class="btn-secondary btn-small btn-move" data-down="${i.id}" ${idx === items.length - 1 ? "disabled" : ""} aria-label="Descer">↓</button>
        <button class="btn-secondary btn-small" data-edit="${i.id}">Editar</button>
        <button class="btn-danger btn-small" data-del="${i.id}">Excluir</button></div>`).join("")}
    </div>`);

  const responseSel = document.getElementById("i-response");
  responseSel.onchange = () => {
    const t = responseSel.value;
    document.getElementById("i-numero-row").style.display = t === "numero" ? "" : "none";
    document.getElementById("i-data-row").style.display = t === "data" ? "" : "none";
    document.getElementById("i-photo-row").style.display = t === "foto" ? "none" : "";
    document.getElementById("i-foto-note").style.display = t === "foto" ? "" : "none";
  };

  const persistOrder = async (ordered) => {
    S.error = S.message = null;
    try {
      await DB.reorderItems(ordered.map((i) => i.id));
      S.message = "Ordem dos itens atualizada.";
      await refresh("itens");
    } catch (err) { S.error = err.message; render(); }
  };
  const move = (id, delta) => {
    const ordered = [...items];
    const idx = ordered.findIndex((i) => i.id === id);
    const alvo = idx + delta;
    if (idx < 0 || alvo < 0 || alvo >= ordered.length) return;
    [ordered[idx], ordered[alvo]] = [ordered[alvo], ordered[idx]];
    persistOrder(ordered);
  };
  $app.querySelectorAll("[data-up]").forEach((b) => b.onclick = () => move(b.dataset.up, -1));
  $app.querySelectorAll("[data-down]").forEach((b) => b.onclick = () => move(b.dataset.down, 1));

  // Arrastar e soltar (computador); no celular, as setas resolvem.
  let dragId = null;
  $app.querySelectorAll(".item-row").forEach((row) => {
    row.addEventListener("dragstart", () => { dragId = row.dataset.row; row.classList.add("dragging"); });
    row.addEventListener("dragend", () => row.classList.remove("dragging"));
    row.addEventListener("dragover", (ev) => { ev.preventDefault(); row.classList.add("drag-over"); });
    row.addEventListener("dragleave", () => row.classList.remove("drag-over"));
    row.addEventListener("drop", (ev) => {
      ev.preventDefault(); row.classList.remove("drag-over");
      if (!dragId || dragId === row.dataset.row) return;
      const ordered = [...items];
      const from = ordered.findIndex((i) => i.id === dragId);
      const to = ordered.findIndex((i) => i.id === row.dataset.row);
      const [moved] = ordered.splice(from, 1);
      ordered.splice(to, 0, moved);
      dragId = null;
      persistOrder(ordered);
    });
  });

  document.getElementById("i-save").onclick = async () => {
    S.error = S.message = null;
    try {
      const types = [...$app.querySelectorAll(".i-type:checked")].map((c) => c.value);
      const name = document.getElementById("i-name").value.trim();
      if (!name) throw new Error("Informe o nome do item.");
      if (!types.length) throw new Error("Marque pelo menos um tipo de checklist.");
      const response_type = responseSel.value;
      const expectedRaw = document.getElementById("i-expected").value;
      const expected_quantity = response_type === "numero" && expectedRaw !== "" ? Number(expectedRaw) : null;
      if (expected_quantity != null && (isNaN(expected_quantity) || expected_quantity < 0))
        throw new Error("Quantidade ideal inválida.");
      const expiry_alert_days = response_type === "data"
        ? Math.max(0, parseInt(document.getElementById("i-alert-days").value, 10) || 0) : 30;
      const pos = Math.min(Math.max(1, parseInt(document.getElementById("i-pos").value, 10) || items.length + 1),
        items.length + (e.id ? 0 : 1));

      await DB.saveItem({
        id: e.id || null, name,
        category: document.getElementById("i-cat").value.trim() || "Geral",
        critical: document.getElementById("i-crit").value === "1",
        types, active: true,
        response_type, expected_quantity, expiry_alert_days,
        photo_mode: response_type === "foto" ? "obrigatoria" : document.getElementById("i-photo-mode").value,
        sort_order: e.sort_order || items.length + 1,
      });

      // Aplica a posição escolhida reordenando a lista inteira.
      await DB.loadAll();
      const ordered = S.items.filter((i) => i.active !== false)
        .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
      const savedIdx = e.id
        ? ordered.findIndex((i) => i.id === e.id)
        : ordered.reduce((best, i, idx) => (i.name === name ? idx : best), ordered.length - 1);
      if (savedIdx >= 0 && savedIdx !== pos - 1) {
        const [moved] = ordered.splice(savedIdx, 1);
        ordered.splice(pos - 1, 0, moved);
      }
      await DB.reorderItems(ordered.map((i) => i.id));
      S.message = "Item salvo na posição " + pos + ".";
      await refresh("itens");
    } catch (err) { S.error = err.message; render(); }
  };
  const cancel = document.getElementById("i-cancel");
  if (cancel) cancel.onclick = () => viewItens();
  $app.querySelectorAll("[data-edit]").forEach((b) => b.onclick = () =>
    viewItens(S.items.find((i) => i.id === b.dataset.edit)));
  $app.querySelectorAll("[data-del]").forEach((b) => b.onclick = async () => {
    if (!confirm("Excluir este item do checklist?")) return;
    S.error = S.message = null;
    try {
      await DB.deleteItem(b.dataset.del);
      await DB.loadAll();
      const ordered = S.items.filter((i) => i.active !== false)
        .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
      await DB.reorderItems(ordered.map((i) => i.id));
      S.message = "Item excluído.";
      await refresh("itens");
    } catch (err) { S.error = err.message; render(); }
  });
}

/* ---------------- ADM: relatórios (subpastas + busca) ---------------- */
function viewHistorico() {
  const f = S.filters;
  const filtered = filterReports(S.checklists, f, driverName, vehiclePlate);
  const groups = groupReports(filtered, S.reportGroup, driverName, vehiclePlate);
  const folder = S.reportFolder != null ? groups.find((g) => String(g.key) === String(S.reportFolder)) : null;
  const groupBtn = (key, label) =>
    `<button data-group="${key}" class="${S.reportGroup === key ? "sel-ok" : ""}">${label}</button>`;
  shell(`
    <div class="card"><h2>Relatórios</h2>
      <label>Pesquisar por motorista ou placa</label>
      <input id="f-search" value="${esc(f.search)}" placeholder="ex.: joao ou AAA1A11" autocapitalize="none">
      <label>Organizar por</label>
      <div class="status-group" style="grid-template-columns:repeat(3,1fr)">
        ${groupBtn("placa", "🚛 Placa")}${groupBtn("motorista", "👤 Motorista")}${groupBtn("mes", "📅 Mês")}
      </div>
      <div class="filters" style="margin-top:.6rem">
        <div><label>Tipo</label><select id="f-type"><option value="">Todos</option>
          ${Object.entries(TIPO_LABEL).map(([k, v]) => `<option value="${k}" ${f.type === k ? "selected" : ""}>${v}</option>`).join("")}</select></div>
        <div><label>Alerta</label><select id="f-alert"><option value="">Todos</option>
          <option value="divergencia" ${f.alert === "divergencia" ? "selected" : ""}>Com divergência</option>
          <option value="critico" ${f.alert === "critico" ? "selected" : ""}>Crítico</option>
          <option value="atencao" ${f.alert === "atencao" ? "selected" : ""}>Atenção</option>
          <option value="ok" ${f.alert === "ok" ? "selected" : ""}>OK</option></select></div>
        <div><label>De</label><input id="f-from" type="date" value="${esc(f.from)}"></div>
        <div><label>Até</label><input id="f-to" type="date" value="${esc(f.to)}"></div>
      </div>
      <p class="muted">${filtered.length} relatório(s) encontrado(s)${folder ? ` na pasta <strong>${esc(folder.label)}</strong>` : ""}.</p>
      <div class="row">
        <button class="btn-secondary btn-small" id="export-list-pdf">⬇ Exportar lista em PDF</button>
        ${(f.search || f.type || f.alert || f.from || f.to) ? '<button class="btn-secondary btn-small" id="clear-filters">Limpar filtros</button>' : ""}
      </div>
    </div>
    ${folder ? `
      <button class="btn-secondary btn-small" id="folder-back" style="margin-bottom:.8rem">← Voltar às pastas</button>
      <h2 style="margin:.2rem 0 .8rem">📁 ${esc(folder.label)} <span class="muted">(${folder.items.length})</span></h2>
      ${folder.items.map(checklistCard).join("")}
    ` : `
      ${groups.length ? groups.map((g) => `
        <button class="folder-row" data-folder="${esc(g.key)}">
          <span class="folder-icon">📁</span>
          <span class="grow"><strong>${esc(g.label)}</strong>
            <span class="muted block">${g.items.length} relatório(s)${g.divergencias ? ` · ${g.divergencias} com divergência` : ""}</span></span>
          ${g.unread ? `<span class="badge badge-critico">${g.unread} novo(s)</span>` : ""}
          <span class="folder-arrow">›</span>
        </button>`).join("")
        : '<div class="card muted">Nada com esses filtros.</div>'}
    `}
  `);
  const search = document.getElementById("f-search");
  search.oninput = () => {
    S.filters.search = search.value;
    const pos = search.selectionStart;
    render();
    const again = document.getElementById("f-search");
    if (again) { again.focus(); again.setSelectionRange(pos, pos); }
  };
  for (const [id, key] of [["f-type", "type"], ["f-alert", "alert"], ["f-from", "from"], ["f-to", "to"]]) {
    document.getElementById(id).onchange = (e) => { S.filters[key] = e.target.value; render(); };
  }
  $app.querySelectorAll("[data-group]").forEach((b) => b.onclick = () => {
    S.reportGroup = b.dataset.group; S.reportFolder = null; render();
  });
  $app.querySelectorAll("[data-folder]").forEach((b) => b.onclick = () => {
    S.reportFolder = b.dataset.folder; render(); window.scrollTo(0, 0);
  });
  const back = document.getElementById("folder-back");
  if (back) back.onclick = () => { S.reportFolder = null; render(); };
  const clear = document.getElementById("clear-filters");
  if (clear) clear.onclick = () => {
    S.filters = { search: "", type: "", alert: "", from: "", to: "" }; render();
  };
  document.getElementById("export-list-pdf").onclick = () =>
    exportListPdf(folder ? folder.items : filtered, folder ? `Relatórios — ${folder.label}` : "Relatórios de checklist");
  bindChecklistCards();
}

/* ---------------- Exportar PDF (janela de impressão) ---------------- */
const answerValueText = (a) => {
  const tipo = a.response_type || "confirmacao";
  if (tipo === "numero") return `Qtd: ${a.value_number ?? "—"}${a.expected_quantity != null ? ` / ideal ${a.expected_quantity}` : ""}`;
  if (tipo === "data") return `Validade: ${fmtDateOnly(a.value_date)}`;
  if (tipo === "foto") return a.photo_path ? "Foto registrada" : "Sem foto";
  return STATUS_LABEL[a.status] || a.status || "—";
};
function printWindow(title, bodyHtml) {
  const win = window.open("", "_blank");
  if (!win) { S.error = "O navegador bloqueou a janela do PDF. Libere pop-ups deste site e tente de novo."; render(); return null; }
  const logoUrl = new URL("assets/logo.png", window.location.href).href;
  win.document.write(`<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8">
    <title>${esc(title)}</title>
    <style>
      @page { margin: 14mm; }
      * { box-sizing: border-box; }
      body { font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; color: #17251b; margin: 0; font-size: 13px; line-height: 1.45; }
      .head { display: flex; align-items: center; gap: 14px; border-bottom: 4px solid #f5c400; padding-bottom: 10px; margin-bottom: 14px; }
      .head img { height: 52px; }
      .head h1 { font-size: 19px; margin: 0; color: #004d22; }
      .head .sub { color: #54655a; font-weight: 700; text-transform: uppercase; letter-spacing: .1em; font-size: 11px; }
      h2 { font-size: 15px; color: #004d22; margin: 18px 0 8px; }
      .meta { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-bottom: 6px; }
      .meta div { background: #f0f7f1; border: 1px solid #cfe3d2; border-radius: 8px; padding: 8px 10px; }
      .meta .l { font-size: 10px; font-weight: 800; text-transform: uppercase; letter-spacing: .06em; color: #54655a; }
      .meta .v { font-weight: 800; font-size: 14px; }
      table { width: 100%; border-collapse: collapse; }
      th, td { border: 1px solid #d9e4da; padding: 6px 8px; text-align: left; vertical-align: top; }
      th { background: #006b2f; color: #fff; font-size: 11px; text-transform: uppercase; letter-spacing: .05em; }
      tr:nth-child(even) td { background: #f7faf7; }
      .badge { display: inline-block; padding: 1px 8px; border-radius: 999px; font-size: 11px; font-weight: 800; border: 1px solid #ccc; }
      .b-critico { background: #fee2e2; color: #7f1d1d; } .b-atencao { background: #fef3c7; color: #92400e; }
      .b-ok { background: #dcfce7; color: #14532d; } .b-tipo { background: #e6f2e8; color: #004d22; }
      ul.divs { margin: 6px 0; padding-left: 18px; } ul.divs li { margin: 4px 0; }
      .gallery { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
      .gallery figure { margin: 0; break-inside: avoid; }
      .gallery img { width: 100%; height: 170px; object-fit: cover; border-radius: 8px; border: 1px solid #d9e4da; }
      .gallery figcaption { font-size: 11px; font-weight: 700; margin-top: 3px; }
      .foot { margin-top: 22px; color: #54655a; font-size: 11px; border-top: 1px solid #d9e4da; padding-top: 8px; }
      tr, .meta div { break-inside: avoid; }
    </style></head><body>
    <div class="head"><img src="${logoUrl}" alt="Brambila">
      <div><h1>${esc(title)}</h1><div class="sub">Checklist de caminhões · Brambila</div></div></div>
    ${bodyHtml}
    <div class="foot">Gerado em ${fmtDate(new Date().toISOString())} pelo app Checklist Brambila.</div>
    </body></html>`);
  win.document.close();
  return win;
}
async function waitImages(win) {
  const imgs = [...win.document.images];
  await Promise.race([
    Promise.all(imgs.map((img) => img.complete ? null : new Promise((res) => {
      img.onload = res; img.onerror = res;
    }))),
    new Promise((res) => setTimeout(res, 8000)),
  ]);
}
async function exportChecklistPdf(id) {
  const c = S.checklists.find((x) => x.id === id);
  if (!c) return;
  // Abre a janela já no clique (evita bloqueio de pop-up) e preenche depois.
  const win = printWindow(`Relatório ${vehiclePlate(c.vehicle_id)} — ${TIPO_LABEL[c.type]}`, "<p>Carregando relatório…</p>");
  if (!win) return;
  try {
    const answers = await DB.getAnswers(id);
    const withUrl = await Promise.all(answers.map(async (a) => ({
      a, url: a.photo_path ? await DB.photoUrl(a.photo_path) : null,
    })));
    const fotos = withUrl.filter((x) => x.url);
    const divs = c.analysis?.divergencias || [];
    const body = `
      <div class="meta">
        <div><div class="l">Placa</div><div class="v">${esc(vehiclePlate(c.vehicle_id))}</div></div>
        <div><div class="l">Motorista</div><div class="v">${esc(driverName(c.driver_id))}</div></div>
        <div><div class="l">Tipo</div><div class="v">${TIPO_LABEL[c.type]}</div></div>
        <div><div class="l">Data e hora</div><div class="v">${fmtDate(c.created_at)}</div></div>
        <div><div class="l">Km</div><div class="v">${c.km != null ? esc(c.km) : "—"}</div></div>
        <div><div class="l">Combustível</div><div class="v">${esc(c.fuel_level || "—")}</div></div>
      </div>
      <p><span class="badge b-${c.alert_level || "tipo"}">${{ critico: "CRÍTICO", atencao: "ATENÇÃO", ok: "OK" }[c.alert_level] || "—"}</span>
      ${c.analysis?.resumo ? esc(c.analysis.resumo) : ""}</p>
      ${divs.length ? `<h2>Divergências em relação ao checklist anterior</h2>
        <ul class="divs">${divs.map((d) => `<li><span class="badge b-${d.nivel}">${{ critico: "CRÍTICO", atencao: "ATENÇÃO", ok: "OK" }[d.nivel]}</span>
          <strong>${esc(d.item)}</strong> — ${esc(d.descricao)}</li>`).join("")}</ul>` : ""}
      ${c.analysis?.recomendacoes?.length ? `<p><strong>Recomendação:</strong> ${esc(c.analysis.recomendacoes.join(" "))}</p>` : ""}
      ${c.notes ? `<p><strong>Obs. do motorista:</strong> ${esc(c.notes)}</p>` : ""}
      <h2>Itens conferidos</h2>
      <table><thead><tr><th>#</th><th>Item</th><th>Resposta</th><th>Observação</th></tr></thead>
      <tbody>${withUrl.map(({ a }) => `<tr>
        <td>${a.sort_order || ""}</td>
        <td><strong>${esc(a.item_name)}</strong>${a.critical ? ' <span class="badge b-critico">CRÍTICO</span>' : ""}</td>
        <td>${esc(answerValueText(a))}</td>
        <td>${esc(a.note || "")}</td></tr>`).join("")}</tbody></table>
      ${fotos.length ? `<h2>Fotos do relatório (${fotos.length})</h2>
        <div class="gallery">${fotos.map(({ a, url }) => `<figure>
          <img src="${esc(url)}" alt="Foto: ${esc(a.item_name)}">
          <figcaption>${a.sort_order ? `${a.sort_order}. ` : ""}${esc(a.item_name)}</figcaption></figure>`).join("")}</div>` : ""}
    `;
    win.document.body.innerHTML = win.document.body.innerHTML.replace("<p>Carregando relatório…</p>", body);
    await waitImages(win);
    win.focus(); win.print();
  } catch (e) {
    win.document.body.innerHTML += `<p>Erro ao gerar o relatório: ${esc(e.message || e)}</p>`;
  }
}
async function exportListPdf(list, title) {
  const win = printWindow(title, "<p>Carregando…</p>");
  if (!win) return;
  const body = `
    <p>${list.length} relatório(s).</p>
    <table><thead><tr><th>Data</th><th>Placa</th><th>Motorista</th><th>Tipo</th><th>Km</th><th>Alerta</th><th>Resumo</th></tr></thead>
    <tbody>${list.map((c) => `<tr>
      <td>${fmtDate(c.created_at)}</td><td><strong>${esc(vehiclePlate(c.vehicle_id))}</strong></td>
      <td>${esc(driverName(c.driver_id))}</td><td>${TIPO_LABEL[c.type]}</td>
      <td>${c.km != null ? esc(c.km) : "—"}</td>
      <td><span class="badge b-${c.alert_level || "tipo"}">${{ critico: "CRÍTICO", atencao: "ATENÇÃO", ok: "OK" }[c.alert_level] || "—"}</span></td>
      <td>${esc(c.analysis?.resumo || "")}</td></tr>`).join("")}</tbody></table>`;
  win.document.body.innerHTML = win.document.body.innerHTML.replace("<p>Carregando…</p>", body);
  await waitImages(win);
  win.focus(); win.print();
}


/* ---------------- Motorista: checklist ---------------- */
// Um item está "com problema" conforme o tipo (dispara nota/foto obrigatória).
function itemComProblema(item, ans) {
  if (!ans) return false;
  if (item.response_type === "numero")
    return item.expected_quantity != null && ans.value !== "" && ans.value != null &&
      Number(ans.value) < Number(item.expected_quantity);
  if (item.response_type === "data") {
    if (!ans.value) return false;
    const dias = Math.round((new Date(ans.value + "T00:00:00") - new Date(new Date().toDateString())) / 86400000);
    return dias <= (item.expiry_alert_days ?? 30);
  }
  if (item.response_type === "aptidao") return ans.status === "inapto";
  if (item.response_type === "foto") return false;
  return ans.status === "avaria" || ans.status === "faltando";
}
function itemRespondido(item, ans) {
  if (!ans) return false;
  if (item.response_type === "numero") return ans.value !== "" && ans.value != null && !isNaN(Number(ans.value));
  if (item.response_type === "data") return !!ans.value;
  if (item.response_type === "foto") return !!ans.photoFile;
  return !!ans.status; // confirmacao e aptidao
}
// A foto é exigida agora? (modo do item + estado da resposta)
function fotoExigida(item, ans) {
  if (item.response_type === "foto") return true;
  if (item.photo_mode === "obrigatoria") return true;
  if (item.photo_mode === "obrigatoria_problema") return itemComProblema(item, ans);
  return false;
}
function mostrarCampoFoto(item, ans) {
  if (item.photo_mode === "sem_foto" && item.response_type !== "foto") return false;
  if (item.photo_mode === "obrigatoria_problema") return itemComProblema(item, ans);
  return true; // opcional, obrigatoria e só-foto: campo sempre visível
}

/* ---------------- v7: modo guiado (item por item) ----------------
   Helpers puros de validação/resumo + rascunho local (localStorage)
   com fotos em IndexedDB, para não perder o checklist se fechar o app. */
// Valida UM item para avançar no modo guiado. Retorna mensagem ou null.
function validateStep(item, ans) {
  ans = ans || {};
  if (item.response_type === "numero") {
    if (ans.value === "" || ans.value == null || isNaN(Number(ans.value)))
      return `Informe a quantidade de "${item.name}" para avançar.`;
    if (Number(ans.value) < 0) return `Quantidade inválida em "${item.name}".`;
  } else if (item.response_type === "data") {
    if (!ans.value) return `Informe a data de validade de "${item.name}" para avançar.`;
  } else if (item.response_type === "foto") {
    if (!ans.photoFile) return `Tire a foto de "${item.name}" para avançar.`;
  } else if (!ans.status) {
    return item.response_type === "aptidao"
      ? `Marque Apto ou Inapto em "${item.name}" para avançar.`
      : `Escolha OK, Avaria, Faltando ou N/A em "${item.name}" para avançar.`;
  }
  if (fotoExigida(item, ans) && !ans.photoFile)
    return itemComProblema(item, ans)
      ? `Você marcou problema em "${item.name}": tire a foto do problema para avançar.`
      : `Foto obrigatória em "${item.name}": tire a foto para avançar.`;
  return null;
}
// Estado do item na revisão: pendente (falta resposta/foto), problema ou ok.
function itemState(item, ans) {
  if (validateStep(item, ans)) return "pendente";
  return itemComProblema(item, ans) ? "problema" : "ok";
}
function answerSummary(item, ans) {
  ans = ans || {};
  if (item.response_type === "numero")
    return ans.value === "" || ans.value == null ? "sem resposta"
      : `Quantidade: ${ans.value}${item.expected_quantity != null ? ` (ideal ${item.expected_quantity})` : ""}`;
  if (item.response_type === "data") return ans.value ? `Validade: ${fmtDateOnly(ans.value)}` : "sem resposta";
  if (item.response_type === "foto") return ans.photoFile ? "Foto registrada" : "sem foto";
  return ans.status ? (STATUS_LABEL[ans.status] || ans.status) : "sem resposta";
}
const guidedClampStep = (step, total) => Math.max(0, Math.min(step, Math.max(0, total - 1)));
// Instrução curta exibida no topo do item guiado.
function guidedInstruction(item) {
  if (item.response_type === "foto") return "Tire a foto deste item para continuar.";
  if (item.response_type === "numero")
    return item.expected_quantity != null
      ? `Conte e informe a quantidade. O ideal é ${item.expected_quantity}.`
      : "Conte e informe a quantidade.";
  if (item.response_type === "data") return "Informe a data de validade impressa no item.";
  if (item.response_type === "aptidao") return "Este item está apto ou inapto para rodar?";
  return "Confira o item no caminhão e marque como ele está.";
}

/* Rascunho: respostas/posição no localStorage; fotos (Blob) no IndexedDB. */
const draftKeyFor = (assignmentId, type) => `checklist-draft:${assignmentId}:${type}`;
function serializeDraft(form) {
  const answers = {};
  for (const [id, a] of Object.entries(form.answers || {})) {
    const { photoFile, photoUrl, ...rest } = a || {};
    answers[id] = { ...rest, hasPhoto: !!photoFile };
  }
  return { type: form.type, km: form.km, fuel: form.fuel, notes: form.notes,
    mode: form.mode, stage: form.stage, step: form.step, answers,
    savedAt: new Date().toISOString() };
}
function saveDraft(form) {
  if (!form?.assignmentId || !form.started) return;
  try { localStorage.setItem(draftKeyFor(form.assignmentId, form.type), JSON.stringify(serializeDraft(form))); }
  catch { /* armazenamento cheio: segue sem rascunho */ }
}
function loadDraft(assignmentId, type) {
  try {
    const d = JSON.parse(localStorage.getItem(draftKeyFor(assignmentId, type)));
    if (!d || !d.answers) return null;
    const temConteudo = Object.keys(d.answers).length > 0 || (d.step || 0) > 0;
    return temConteudo ? d : null;
  } catch { return null; }
}
function clearDraft(assignmentId, type) {
  try { localStorage.removeItem(draftKeyFor(assignmentId, type)); } catch { /* ok */ }
  idbDeletePrefix(draftKeyFor(assignmentId, type) + ":").catch(() => {});
}
/* IndexedDB mínimo para as fotos do rascunho (não estoura o localStorage). */
function idbOpen() {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) return reject(new Error("sem IndexedDB"));
    const req = indexedDB.open("checklist-brambila", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("draft-photos");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function idbPut(key, blob) {
  const db = await idbOpen();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("draft-photos", "readwrite");
    tx.objectStore("draft-photos").put(blob, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
async function idbGet(key) {
  const db = await idbOpen();
  return new Promise((resolve, reject) => {
    const req = db.transaction("draft-photos").objectStore("draft-photos").get(key);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}
async function idbDelete(key) {
  const db = await idbOpen();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("draft-photos", "readwrite");
    tx.objectStore("draft-photos").delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
async function idbDeletePrefix(prefix) {
  const db = await idbOpen();
  return new Promise((resolve, reject) => {
    const store = db.transaction("draft-photos", "readwrite").objectStore("draft-photos");
    const req = store.openCursor();
    req.onsuccess = () => {
      const cur = req.result;
      if (!cur) return resolve();
      if (String(cur.key).startsWith(prefix)) cur.delete();
      cur.continue();
    };
    req.onerror = () => reject(req.error);
  });
}
const modePref = () => { try { return localStorage.getItem("checklist-mode-pref") === "lista" ? "lista" : "guiado"; } catch { return "guiado"; } };
const saveModePref = (m) => { try { localStorage.setItem("checklist-mode-pref", m); } catch { /* ok */ } };


function viewChecklist() {
  const assignment = activeAssignmentForDriver(S.profile.driver_id);
  if (!assignment) {
    shell(`<div class="card"><h2>Nenhum caminhão embarcado</h2>
      <p class="muted">Você ainda não foi embarcado em nenhuma placa. Fale com o ADM para fazer seu embarque.</p></div>`);
    return;
  }
  const vehicle = S.vehicles.find((v) => v.id === assignment.vehicle_id);
  if (!S.form || S.form.assignmentId !== assignment.id) {
    const ultimo = S.checklists.find((c) => c.assignment_id === assignment.id);
    S.form = { assignmentId: assignment.id, type: ultimo ? "rotina" : "entrada",
      answers: {}, km: "", fuel: "", notes: "", mode: modePref(),
      stage: "inicio", step: 0, started: false, fromReview: false,
      stepError: null, startError: null, draftOffer: null, photosToRedo: 0 };
    S.form.draftOffer = loadDraft(assignment.id, S.form.type);
  }
  const form = S.form;
  const items = S.items
    .filter((i) => i.active !== false && (i.types || []).includes(form.type))
    .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
  form.step = guidedClampStep(form.step, items.length);
  const respondidos = items.filter((i) => itemRespondido(i, form.answers[i.id])).length;
  const pct = items.length ? Math.round((respondidos / items.length) * 100) : 0;

  /* ----- ações compartilhadas ----- */
  const setPhoto = (item, file) => {
    const prev = form.answers[item.id] || {};
    if (prev.photoUrl) URL.revokeObjectURL(prev.photoUrl);
    form.answers[item.id] = { ...prev, photoFile: file || null,
      photoName: file?.name || null,
      photoUrl: file ? URL.createObjectURL(file) : null, photoMissing: false };
    form.stepError = null;
    const key = draftKeyFor(assignment.id, form.type) + ":" + item.id;
    (file ? idbPut(key, file) : idbDelete(key)).catch(() => {});
    saveDraft(form);
  };
  const captureHeader = () => {
    const km = document.getElementById("c-km"), fuel = document.getElementById("c-fuel"),
      notes = document.getElementById("c-notes");
    if (km) form.km = km.value;
    if (fuel) form.fuel = fuel.value;
    if (notes) form.notes = notes.value;
  };
  const switchMode = (mode) => {
    captureHeader();
    form.mode = mode; saveModePref(mode); form.stepError = null;
    if (mode === "lista") form.stage = "lista";
    else { form.stage = "item"; const pend = items.findIndex((i) => validateStep(i, form.answers[i.id])); form.step = pend >= 0 ? pend : 0; }
    saveDraft(form); render();
  };
  const applyDraft = async (draft) => {
    form.type = draft.type; form.km = draft.km || ""; form.fuel = draft.fuel || "";
    form.notes = draft.notes || ""; form.mode = draft.mode === "lista" ? "lista" : "guiado";
    form.step = draft.step || 0; form.started = true; form.draftOffer = null;
    form.answers = {};
    let redo = 0;
    for (const [id, a] of Object.entries(draft.answers || {})) {
      const { hasPhoto, ...rest } = a;
      form.answers[id] = { ...rest };
      if (hasPhoto) {
        try {
          const blob = await idbGet(draftKeyFor(assignment.id, form.type) + ":" + id);
          if (blob) {
            const file = new File([blob], rest.photoName || "foto.jpg", { type: blob.type || "image/jpeg" });
            form.answers[id].photoFile = file;
            form.answers[id].photoUrl = URL.createObjectURL(file);
          } else { form.answers[id].photoMissing = true; redo++; }
        } catch { form.answers[id].photoMissing = true; redo++; }
      }
    }
    form.photosToRedo = redo;
    form.stage = form.mode === "lista" ? "lista" : (draft.stage === "revisao" ? "revisao" : "item");
    saveDraft(form); render();
  };

  /* ----- campos de um item (usados no guiado e na lista) ----- */
  const fotoField = (item, ans, grande) => mostrarCampoFoto(item, ans) ? `
    <div class="photo-box">
      <label>Foto ${fotoExigida(item, ans) ? "(obrigatória)" : "(opcional)"}</label>
      ${ans.photoUrl ? `<img class="photo-preview ${grande ? "photo-preview-big" : ""}" src="${ans.photoUrl}" alt="Foto de ${esc(item.name)}">` : ""}
      ${ans.photoMissing && !ans.photoFile ? `<div class="warn-text">⚠️ A foto deste item não foi recuperada do rascunho — tire de novo.</div>` : ""}
      <label class="btn ${grande ? "btn-camera" : "btn-secondary"} camera-label" for="photo-${item.id}">
        📷 ${ans.photoFile ? "Refazer / trocar foto" : "Tirar foto"}</label>
      <input class="photo-input" type="file" accept="image/*" capture="environment"
        id="photo-${item.id}" data-photo="${item.id}">
      ${ans.photoFile && !fotoExigida(item, ans)
        ? `<button type="button" class="btn-secondary btn-small" data-remove-photo="${item.id}">Remover foto</button>` : ""}
    </div>` : "";
  const notaField = (item, ans, placeholder) => `
    <label>Observação ${itemComProblema(item, ans) ? "(descreva o problema)" : "(opcional)"}</label>
    <input data-note="${item.id}" value="${esc(ans.note || "")}" placeholder="${placeholder}">`;

  const itemBody = (item, ans, grande) => {
    if (item.response_type === "numero") {
      const abaixo = itemComProblema(item, ans);
      return `
        <label>Quantidade${item.expected_quantity != null ? ` (ideal: ${item.expected_quantity})` : ""}</label>
        <div class="qty-row">
          ${grande ? `<button type="button" class="qty-btn" data-qty="-1" data-item="${item.id}" aria-label="Diminuir">−</button>` : ""}
          <input class="big-input" type="number" min="0" step="any" inputmode="decimal"
            data-value="${item.id}" value="${esc(ans.value ?? "")}" placeholder="Digite a quantidade">
          ${grande ? `<button type="button" class="qty-btn" data-qty="1" data-item="${item.id}" aria-label="Aumentar">+</button>` : ""}
        </div>
        ${abaixo ? `<div class="warn-text">⚠️ Abaixo do ideal (${item.expected_quantity}). Faltam ${item.expected_quantity - Number(ans.value)}.</div>` : ""}
        ${notaField(item, ans, "ex.: 2 cintas emprestadas para outro caminhão")}
        ${fotoField(item, ans, grande)}`;
    }
    if (item.response_type === "data") {
      const vencendo = itemComProblema(item, ans);
      return `
        <label>Data de validade</label>
        <input class="big-input" type="date" data-value="${item.id}" value="${esc(ans.value || "")}">
        ${vencendo ? `<div class="warn-text">⚠️ Vencida ou vencendo em até ${item.expiry_alert_days ?? 30} dias. O ADM será avisado.</div>` : ""}
        ${notaField(item, ans, "ex.: validade impressa no lacre")}
        ${fotoField(item, ans, grande)}`;
    }
    if (item.response_type === "aptidao") {
      return `
        <div class="status-group guided-status" style="grid-template-columns:1fr 1fr">
          <button data-item="${item.id}" data-status="apto" class="big-btn ${ans.status === "apto" ? "sel-ok" : ""}">✅ Apto</button>
          <button data-item="${item.id}" data-status="inapto" class="big-btn ${ans.status === "inapto" ? "sel-faltando" : ""}">⛔ Inapto</button>
        </div>
        ${ans.status === "inapto" ? notaField(item, ans, "ex.: pneu careca, freio baixo…") : ""}
        ${fotoField(item, ans, grande)}`;
    }
    if (item.response_type === "foto") {
      return `
        ${fotoField(item, ans, grande)}
        ${notaField(item, ans, "Observação (opcional)")}`;
    }
    const problema = itemComProblema(item, ans);
    return `
      <div class="status-group ${grande ? "guided-status" : ""}">
        ${["ok", "avaria", "faltando", "na"].map((k) =>
          `<button data-item="${item.id}" data-status="${k}" class="${ans.status === k ? "sel-" + k : ""}">${STATUS_LABEL[k]}</button>`).join("")}
      </div>
      ${problema ? notaField(item, ans, "ex.: faltando, quebrado, vencido…") : ""}
      ${fotoField(item, ans, grande)}`;
  };

  const bindItemControls = (onPhoto) => {
    $app.querySelectorAll("[data-status]").forEach((b) => b.onclick = () => {
      captureHeader();
      form.answers[b.dataset.item] = { ...(form.answers[b.dataset.item] || {}), status: b.dataset.status };
      form.stepError = null; saveDraft(form); render();
    });
    $app.querySelectorAll("[data-value]").forEach((inp) => {
      inp.oninput = () => {
        form.answers[inp.dataset.value] = { ...(form.answers[inp.dataset.value] || {}), value: inp.value };
        form.stepError = null; saveDraft(form);
      };
      inp.onchange = () => { captureHeader(); render(); };
    });
    $app.querySelectorAll("[data-qty]").forEach((b) => b.onclick = () => {
      const id = b.dataset.item, atual = Number(form.answers[id]?.value) || 0;
      const novo = Math.max(0, atual + Number(b.dataset.qty));
      form.answers[id] = { ...(form.answers[id] || {}), value: String(novo) };
      form.stepError = null; saveDraft(form); render();
    });
    $app.querySelectorAll("[data-note]").forEach((inp) => inp.oninput = () => {
      form.answers[inp.dataset.note] = { ...(form.answers[inp.dataset.note] || {}), note: inp.value };
      saveDraft(form);
    });
    $app.querySelectorAll("[data-photo]").forEach((inp) => inp.onchange = () => {
      captureHeader();
      const item = items.find((i) => i.id === inp.dataset.photo);
      const file = inp.files[0];
      if (item && file) setPhoto(item, file);
      render();
      if (onPhoto && item && file) onPhoto(item);
    });
    $app.querySelectorAll("[data-remove-photo]").forEach((b) => b.onclick = () => {
      const item = items.find((i) => i.id === b.dataset.removePhoto);
      if (item) setPhoto(item, null);
      render();
    });
  };

  const headerFields = () => `
    <div class="row">
      <div><label>Km atual</label><input id="c-km" inputmode="numeric" value="${esc(form.km)}" placeholder="ex.: 452310"></div>
      <div><label>Combustível</label><select id="c-fuel">
        ${["", "Cheio", "3/4", "1/2", "1/4", "Reserva"].map((o) =>
          `<option value="${o}" ${form.fuel === o ? "selected" : ""}>${o || "Selecione"}</option>`).join("")}
      </select></div>
    </div>`;

  /* ================= TELA INICIAL ================= */
  if (form.stage === "inicio") {
    const draft = form.draftOffer;
    shell(`
    <div class="card">
      <h2>Seu caminhão: ${esc(vehicle?.plate || "")}</h2>
      <p class="muted">${esc(S.profile.name || "")} · ${esc(vehicle?.model || "")} · embarcado desde ${fmtDate(assignment.started_at)}</p>
      ${draft ? `<div class="draft-box">
        <strong>📝 Rascunho encontrado</strong>
        <p class="muted">Checklist de ${TIPO_LABEL[draft.type].toLowerCase()} começado e não enviado
          (${Object.keys(draft.answers).length} item(ns) mexidos, salvo ${fmtDate(draft.savedAt)}).</p>
        <div class="row">
          <button class="btn" id="c-continue-draft">Continuar de onde parei</button>
          <button class="btn-secondary" id="c-discard-draft">Começar do zero</button>
        </div>
      </div>` : ""}
      <label>Tipo de checklist</label>
      <div class="status-group" style="grid-template-columns:repeat(3,1fr)">
        ${["entrada", "rotina", "saida"].map((t) =>
          `<button data-type="${t}" class="${form.type === t ? "sel-ok" : ""}">${TIPO_LABEL[t]}</button>`).join("")}
      </div>
      <p class="muted">${{ entrada: "Primeira vez neste veículo: registre o estado inicial completo.",
        rotina: "Conferência periódica do dia a dia.",
        saida: "Ao deixar o caminhão: será comparado com sua entrada." }[form.type]}</p>
      ${headerFields()}
      <label>Como quer preencher?</label>
      <div class="status-group" style="grid-template-columns:1fr 1fr">
        <button data-mode="guiado" class="${form.mode === "guiado" ? "sel-ok" : ""}">▶️ Guiado<br><small>um item por tela</small></button>
        <button data-mode="lista" class="${form.mode === "lista" ? "sel-ok" : ""}">📋 Ver todos<br><small>lista completa</small></button>
      </div>
      <p class="muted">${items.length} itens neste checklist, na ordem da volta ao redor do caminhão.</p>
      ${form.startError ? `<div class="error">${esc(form.startError)}</div>` : ""}
      <button class="btn btn-start" id="c-start">▶ Iniciar checklist de ${TIPO_LABEL[form.type].toLowerCase()}</button>
    </div>`);
    $app.querySelectorAll("[data-type]").forEach((b) => b.onclick = () => {
      captureHeader();
      form.type = b.dataset.type; form.answers = {}; form.step = 0; form.startError = null;
      form.draftOffer = loadDraft(assignment.id, form.type);
      render();
    });
    $app.querySelectorAll("[data-mode]").forEach((b) => b.onclick = () => {
      captureHeader(); form.mode = b.dataset.mode; saveModePref(form.mode); render();
    });
    const cont = document.getElementById("c-continue-draft");
    if (cont) cont.onclick = () => applyDraft(draft);
    const disc = document.getElementById("c-discard-draft");
    if (disc) disc.onclick = () => { clearDraft(assignment.id, form.type); form.draftOffer = null; render(); };
    document.getElementById("c-start").onclick = () => {
      captureHeader();
      if (!form.km) { form.startError = "Informe o km atual para iniciar."; return render(); }
      if (!items.length) { form.startError = "Nenhum item cadastrado para este tipo de checklist. Avise o ADM."; return render(); }
      form.startError = null; form.started = true; form.fromReview = false;
      const pend = items.findIndex((i) => validateStep(i, form.answers[i.id]));
      form.step = pend >= 0 ? pend : 0;
      form.stage = form.mode === "lista" ? "lista" : "item";
      saveDraft(form); render();
      window.scrollTo(0, 0);
    };
    return;
  }

  /* ================= MODO GUIADO: UM ITEM POR TELA ================= */
  if (form.stage === "item" && items.length) {
    const item = items[form.step];
    const ans = form.answers[item.id] || {};
    const ultimo = form.step === items.length - 1;
    shell(`
    <div class="guided-top">
      <div class="progress-label">Item ${form.step + 1} de ${items.length} · ${esc(vehicle?.plate || "")} · ${TIPO_LABEL[form.type]}</div>
      <div class="progress-bar"><div style="width:${Math.round(((form.step + 1) / items.length) * 100)}%"></div></div>
      <button class="link-btn" id="c-to-list">📋 Ver todos os itens</button>
    </div>
    <div class="card guided-card">
      <div class="guided-name"><span class="item-num">${form.step + 1}</span> ${esc(item.name)}${item.critical ? ' <span class="crit">CRÍTICO</span>' : ""}</div>
      <div class="cat">${esc(item.category)}</div>
      <p class="guided-instruction">${esc(guidedInstruction(item))}</p>
      ${itemBody(item, ans, true)}
      ${form.stepError ? `<div class="error">${esc(form.stepError)}</div>` : ""}
    </div>
    <div class="guided-nav">
      <button class="btn-secondary" id="c-prev">⬅ Voltar</button>
      <button class="btn" id="c-next">${form.fromReview ? "Salvar e voltar à revisão" : ultimo ? "Revisar checklist ➡" : "Avançar ➡"}</button>
    </div>`);
    let autoTimer = null;
    const advance = () => {
      captureHeader();
      const erro = validateStep(item, form.answers[item.id]);
      if (erro) { form.stepError = erro; saveDraft(form); render(); return; }
      form.stepError = null;
      if (form.fromReview) { form.fromReview = false; form.stage = "revisao"; }
      else if (ultimo) form.stage = "revisao";
      else form.step += 1;
      saveDraft(form); render(); window.scrollTo(0, 0);
    };
    bindItemControls((fotoItem) => {
      // Item só-foto: bateu a foto, avança sozinho (dá pra voltar).
      if (fotoItem.response_type === "foto" && fotoItem.id === item.id && !form.fromReview) {
        autoTimer = setTimeout(advance, 900);
      }
    });
    document.getElementById("c-to-list").onclick = () => { clearTimeout(autoTimer); switchMode("lista"); };
    document.getElementById("c-prev").onclick = () => {
      clearTimeout(autoTimer); captureHeader(); form.stepError = null;
      if (form.fromReview) { form.fromReview = false; form.stage = "revisao"; }
      else if (form.step === 0) form.stage = "inicio";
      else form.step -= 1;
      saveDraft(form); render(); window.scrollTo(0, 0);
    };
    document.getElementById("c-next").onclick = () => { clearTimeout(autoTimer); advance(); };
    return;
  }

  /* ================= REVISÃO (fim do guiado) ================= */
  if (form.stage === "revisao") {
    const estados = items.map((i) => itemState(i, form.answers[i.id]));
    const pendentes = estados.filter((e) => e === "pendente").length;
    const problemas = estados.filter((e) => e === "problema").length;
    shell(`
    <div class="card">
      <h2>Revisão — ${esc(vehicle?.plate || "")} · ${TIPO_LABEL[form.type]}</h2>
      <p class="muted">${respondidos} de ${items.length} itens respondidos
        ${problemas ? `· ⚠️ ${problemas} com problema` : ""}
        ${pendentes ? `· ❌ ${pendentes} pendente(s)` : "· ✅ tudo respondido"}</p>
      ${form.photosToRedo ? `<div class="warn-text">⚠️ ${form.photosToRedo} foto(s) do rascunho precisam ser refeitas (marcadas abaixo).</div>` : ""}
      ${headerFields()}
      <label>Observações gerais</label>
      <textarea id="c-notes" placeholder="Algo mais que o ADM precise saber?">${esc(form.notes)}</textarea>
    </div>
    <div class="card">
      ${items.map((item, idx) => {
        const ans = form.answers[item.id] || {};
        const estado = estados[idx];
        const icone = estado === "ok" ? "✅" : estado === "problema" ? "⚠️" : "❌";
        return `<button class="review-row review-${estado}" data-review-item="${idx}">
          <span class="review-icon">${icone}</span>
          <span class="grow"><strong>${idx + 1}. ${esc(item.name)}</strong>${item.critical ? ' <span class="crit">CRÍTICO</span>' : ""}
            <span class="muted block">${esc(answerSummary(item, ans))}${ans.photoFile ? " · 📷 foto" : ""}${ans.note ? " · " + esc(ans.note) : ""}</span></span>
          <span class="folder-arrow">›</span>
        </button>`;
      }).join("")}
      <p class="muted">Toque num item para voltar a ele e corrigir.</p>
      <button class="btn btn-start" id="c-send">Enviar checklist de ${TIPO_LABEL[form.type].toLowerCase()}</button>
      <div class="row" style="margin-top:.6rem">
        <button class="btn-secondary" id="c-back-items">⬅ Voltar aos itens</button>
        <button class="btn-secondary" id="c-to-list">📋 Ver todos</button>
      </div>
    </div>`);
    $app.querySelectorAll("[data-review-item]").forEach((b) => b.onclick = () => {
      captureHeader();
      form.step = Number(b.dataset.reviewItem); form.fromReview = true;
      form.stage = "item"; form.stepError = null; saveDraft(form); render(); window.scrollTo(0, 0);
    });
    document.getElementById("c-back-items").onclick = () => {
      captureHeader(); form.stage = "item"; form.step = items.length - 1;
      saveDraft(form); render(); window.scrollTo(0, 0);
    };
    document.getElementById("c-to-list").onclick = () => switchMode("lista");
    document.getElementById("c-send").onclick = () => submitChecklist(assignment, items);
    return;
  }

  /* ================= MODO LISTA (ver todos) ================= */
  shell(`
    <div class="card">
      <h2>Seu caminhão: ${esc(vehicle?.plate || "")} · ${TIPO_LABEL[form.type]}</h2>
      <p class="muted">${esc(vehicle?.model || "")} · embarcado desde ${fmtDate(assignment.started_at)}</p>
      <div class="row">
        <button class="btn-secondary" id="c-to-guided">▶️ Modo guiado (um item por tela)</button>
        <button class="btn-secondary" id="c-to-start">Trocar tipo / km</button>
      </div>
      ${headerFields()}
      <div class="progress-wrap">
        <div class="progress-label" id="c-progress-label">${respondidos} de ${items.length} itens respondidos</div>
        <div class="progress-bar"><div id="c-progress-fill" style="width:${pct}%"></div></div>
      </div>
    </div>
    ${items.map((item, idx) => {
      const ans = form.answers[item.id] || {};
      return `<div class="check-item">
        <div class="name"><span class="item-num">${idx + 1}</span> ${esc(item.name)}${item.critical ? ' <span class="crit">CRÍTICO</span>' : ""}
          <span class="muted" style="font-weight:400">· item ${idx + 1} de ${items.length}</span></div>
        <div class="cat">${esc(item.category)} · ${RESPONSE_LABEL[item.response_type].split(" (")[0]}${item.photo_mode === "obrigatoria" && item.response_type !== "foto" ? " · foto obrigatória" : item.photo_mode === "obrigatoria_problema" ? " · foto obrigatória se houver problema" : ""}</div>
        ${itemBody(item, ans, false)}
      </div>`;
    }).join("")}
    <div class="card">
      <label>Observações gerais</label>
      <textarea id="c-notes" placeholder="Algo mais que o ADM precise saber?">${esc(form.notes)}</textarea>
      <p class="muted" id="c-progress-label-2">${respondidos} de ${items.length} itens respondidos.</p>
      <button class="btn" id="c-send">Enviar checklist de ${TIPO_LABEL[form.type].toLowerCase()}</button>
    </div>`);

  const updateProgress = () => {
    const n = items.filter((i) => itemRespondido(i, form.answers[i.id])).length;
    const label = `${n} de ${items.length} itens respondidos`;
    const l1 = document.getElementById("c-progress-label");
    const l2 = document.getElementById("c-progress-label-2");
    const fill = document.getElementById("c-progress-fill");
    if (l1) l1.textContent = label;
    if (l2) l2.textContent = label + ".";
    if (fill) fill.style.width = (items.length ? Math.round((n / items.length) * 100) : 0) + "%";
  };
  bindItemControls(null);
  $app.querySelectorAll("[data-value]").forEach((inp) => {
    const orig = inp.oninput;
    inp.oninput = () => { orig(); updateProgress(); };
  });
  document.getElementById("c-to-guided").onclick = () => switchMode("guiado");
  document.getElementById("c-to-start").onclick = () => {
    captureHeader(); form.stage = "inicio"; saveDraft(form); render(); window.scrollTo(0, 0);
  };
  document.getElementById("c-send").onclick = () => submitChecklist(assignment, items);
}

async function submitChecklist(assignment, items) {
  const form = S.form;
  S.error = S.message = null;
  // No guiado/revisão os campos existem; na dúvida, usa o que já está no form.
  form.km = document.getElementById("c-km")?.value ?? form.km;
  form.fuel = document.getElementById("c-fuel")?.value ?? form.fuel;
  form.notes = document.getElementById("c-notes")?.value ?? form.notes;
  // Garante os valores digitados (número/data) mesmo sem sair do campo.
  $app.querySelectorAll("[data-value]").forEach((inp) => {
    form.answers[inp.dataset.value] = { ...(form.answers[inp.dataset.value] || {}), value: inp.value };
  });

  const faltam = items.filter((i) => !itemRespondido(i, form.answers[i.id]));
  if (faltam.length) {
    if (form.mode === "guiado") form.stage = "revisao";
    S.error = `Faltam ${faltam.length} item(ns) sem resposta: ${faltam.slice(0, 3).map((i) => i.name).join("; ")}${faltam.length > 3 ? "…" : ""}`;
    return render();
  }
  for (const item of items) {
    const ans = form.answers[item.id] || {};
    if (item.response_type === "numero" && Number(ans.value) < 0) {
      S.error = `Quantidade inválida no item "${item.name}".`; return render();
    }
    if (fotoExigida(item, ans) && !ans.photoFile) {
      S.error = item.response_type === "foto"
        ? `Tire a foto do item "${item.name}" para enviar.`
        : `Foto obrigatória no item "${item.name}".`;
      return render();
    }
  }
  if (!form.km) { S.error = "Informe o km atual."; return render(); }

  const btn = document.getElementById("c-send");
  btn.disabled = true; btn.textContent = "Enviando…";
  try {
    const checklist = {
      id: DEMO ? uid() : undefined,
      assignment_id: assignment.id,
      driver_id: S.profile.driver_id,
      vehicle_id: assignment.vehicle_id,
      type: form.type,
      km: Number(form.km),
      fuel_level: form.fuel || null,
      notes: form.notes || null,
      created_at: new Date().toISOString(),
    };
    const reference = findReference(checklist);
    const referenceAnswers = reference ? await DB.getAnswers(reference.id) : [];

    const answers = items.map((item, idx) => {
      const ans = form.answers[item.id] || {};
      const base = {
        item_id: DEMO || String(item.id).startsWith("seed-") ? null : item.id,
        item_name: item.name, category: item.category, critical: !!item.critical,
        response_type: item.response_type,
        expected_quantity: item.expected_quantity,
        expiry_alert_days: item.expiry_alert_days,
        photo_mode: item.photo_mode,
        sort_order: idx + 1,
        note: ans.note || null, photo_path: null,
        value_number: null, value_date: null, value_text: null,
        status: "registrado",
        _photoFile: ans.photoFile || null, _itemId: item.id,
      };
      if (item.response_type === "confirmacao" || item.response_type === "aptidao") base.status = ans.status;
      if (item.response_type === "numero") { base.value_number = Number(ans.value); base.value_text = String(ans.value); }
      if (item.response_type === "data") { base.value_date = ans.value; base.value_text = fmtDateOnly(ans.value); }
      if (item.response_type === "foto") base.value_text = "Foto registrada";
      return base;
    });
    const { alert_level, analysis } = analyzeChecklist(checklist, answers, reference, referenceAnswers);
    checklist.alert_level = alert_level;
    checklist.analysis = analysis;
    checklist.compared_checklist_id = reference?.id || null;
    if (!DEMO) delete checklist.created_at;

    const { photoFailures } = await DB.saveChecklistWithPhotos(checklist, answers);

    clearDraft(assignment.id, form.type); // enviado: rascunho não é mais necessário
    S.form = null;
    S.message = alert_level === "critico"
      ? "Checklist enviado com ALERTA CRÍTICO. O ADM foi sinalizado no painel — aguarde orientação antes de sair."
      : alert_level === "atencao"
        ? "Checklist enviado com pontos de atenção registrados."
        : "Checklist enviado, tudo OK. Boa viagem!";
    if (photoFailures.length) {
      S.error = `⚠️ O checklist foi salvo, mas ${photoFailures.length} foto(s) NÃO foram gravadas: `
        + photoFailures.join("; ")
        + ". Avise o ADM e, se ele pedir, envie um novo checklist com as fotos.";
    }
    await refresh("meu-historico");
  } catch (e) {
    S.error = "Erro ao enviar: " + (e.message || e);
    render();
  }
}

function viewMeuHistorico() {
  const meus = S.checklists.filter((c) => c.driver_id === S.profile.driver_id);
  shell(`
    <div class="card"><h2>Meus checklists enviados</h2>
      <p class="muted">${meus.length} envio(s). Checklist enviado não pode ser editado; se errou algo, envie um novo e avise o ADM.</p>
    </div>
    ${meus.map(checklistCard).join("") || '<div class="card muted">Você ainda não enviou nenhum checklist.</div>'}
  `);
  bindChecklistCards();
}

/* ---------------- Início ---------------- */
(async function init() {
  try {
    S.profile = await DB.restoreSession();
    if (S.profile) {
      S.tab = S.profile.role === "admin" ? "painel" : "checklist";
      await refresh();
      return;
    }
  } catch (e) { S.error = e.message; }
  renderLogin();
})();
