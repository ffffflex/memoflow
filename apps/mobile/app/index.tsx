import { useEffect, useRef, useState } from "react";
import { Alert, AppState, Image, Linking, ScrollView, Text, TextInput, Pressable, View, useColorScheme, KeyboardAvoidingView, Platform } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { Session } from "@supabase/supabase-js";
import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import * as Picker from "expo-document-picker";
import { File } from "expo-file-system";
import NetInfo from "@react-native-community/netinfo";
import { reminderEnabled, replaceReminders, setReminderEnabled } from "../reminders";
import { db, tables, type Table, type Row } from "../data";
import { localDateKey, occursOnDate, getPreviousOccurrences, type RecurringPlan } from "../../../lib/recurring-plans";
import { parseLeetCodePlan, resolvePlanDates } from "../../../lib/leetcode-plan-parser";

type Data = Partial<Record<Table, Row[]>>;
type Editor = { table: Table; row: Row; fields: string[] };
const forms: Partial<Record<Table, string[]>> = {
  tasks: ["title", "description", "start_date", "end_date", "task_type", "category", "time"],
  projects: ["title", "description", "start_date", "end_date", "category"],
  memos: ["title", "content"],
  leetcode_problems: ["problem_number", "title", "difficulty", "topic", "planned_date"],
  recurring_plans: ["title", "description", "category", "start_date", "recurrence_type", "interval_value", "weekdays", "day_of_month", "end_date"],
  user_preferences: ["language", "theme"],
};
const labels = {
  zh: ["今日", "日历", "新建", "项目", "更多", "所有任务", "备忘录", "周期计划", "刷题计划", "剪切板", "回收站", "设置"],
  en: ["Today", "Calendar", "Create", "Projects", "More", "All Tasks", "Memos", "Recurring Plans", "LeetCode", "Clipboard", "Trash", "Settings"],
  es: ["Hoy", "Calendario", "Crear", "Proyectos", "Más", "Tareas", "Notas", "Planes recurrentes", "LeetCode", "Portapapeles", "Papelera", "Ajustes"],
};
const sections: Partial<Record<number, Table>> = { 3: "projects", 5: "tasks", 6: "memos", 7: "recurring_plans", 8: "leetcode_problems", 11: "user_preferences" };

export default function MemoFlow() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [date, setDate] = useState(() => localDateKey(new Date()));
  const [selectedDate, setSelectedDate] = useState("");
  const [page, setPage] = useState(0);
  const [data, setData] = useState<Data>({});
  const [editor, setEditor] = useState<Editor | null>(null);
  const [project, setProject] = useState("");
  const [clip, setClip] = useState<string | null>(null);
  const [importText, setImportText] = useState<string | null>(null);
  const [image, setImage] = useState("");
  const [busy, setBusy] = useState(false);
  const operation = useRef(false);
  const user = session?.user.id;
  const scheme = useColorScheme();
  const [reminders, setReminders] = useState(false);
  const [reminderError, setReminderError] = useState(false);

  useEffect(() => {
    let live = true;
    if (user) void reminderEnabled(user).then(value => {
      if (live) setReminders(value === "yes");
    }).catch(() => { if (live) setReminderError(true); });
    return () => { live = false; };
  }, [user]);

  useEffect(() => {
    if (!db) return;
    const { data: { subscription } } = db.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      setReady(true);
    });
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function sync() {
      clearTimeout(timer);
      const now = new Date();
      setDate(localDateKey(now));
      const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1);
      timer = setTimeout(sync, next.getTime() - now.getTime());
    }
    function active(state: string | null | undefined) {
      if (state === "active") {
        sync();
        void db?.auth.startAutoRefresh();
      } else void db?.auth.stopAutoRefresh();
    }
    sync();
    active(AppState.currentState);
    const listener = AppState.addEventListener("change", active);
    return () => { clearTimeout(timer); listener.remove(); void db?.auth.stopAutoRefresh(); };
  }, []);

  useEffect(() => {
    if (!user || !db) return;
    const client = db;
    let live = true;
    let revision = 0;
    async function refresh() {
      const version = ++revision;
      const results = await Promise.all(tables.map(table => client.from(table).select("*").eq("user_id", user)
        .order(table === "user_preferences" || table === "clipboards" ? "user_id" : "created_at", { ascending: false })));
      if (!live || version !== revision) return;
      setData(previous => {
        const next = { ...previous };
        results.forEach(({ data: rows, error }, i) => {
          if (!error) next[tables[i]] = rows as Row[];
        });
        return next;
      });
    }
    const channel = client.channel("mobile-" + user);
    for (const table of tables) {
      channel.on("postgres_changes", { event: "*", schema: "public", table, filter: "user_id=eq." + user }, () => void refresh());
    }
    channel.subscribe(status => { if (status === "SUBSCRIBED") void refresh(); });
    void refresh();
    const listener = AppState.addEventListener("change", state => { if (state === "active") void refresh(); });
    const network = NetInfo.addEventListener(state => { if (state.isConnected) void refresh(); });
    // Also recover writes on tables that are outside the Realtime publication.
    const poll = setInterval(() => { if (AppState.currentState === "active") void refresh(); }, 30000);
    return () => { live = false; listener.remove(); network(); clearInterval(poll); void client.removeChannel(channel); };
  }, [user]);

  const prefs = data.user_preferences?.[0];
  const language = prefs?.language === "es" ? "es" : prefs?.language === "en" ? "en" : "zh";
  const t = labels[language];
  const theme = String(prefs?.theme ?? "system");
  const dark = theme === "dark" || (theme === "system" && scheme === "dark");
  const accent = dark ? "#c4b5fd" : ({ warm: "#9a4705", blue: "#1d4ed8", purple: "#6d28d9" }[theme] ?? "#334155");
  const foreground = dark ? "#f8fafc" : "#0f172a";
  const surface = dark ? "#1e293b" : "#ffffff";
  const background = dark ? "#0f172a" : ({ white: "#fff", warm: "#f8f2e8", blue: "#edf4ff", purple: "#f3efff" }[theme] ?? "#f6f7fb");
  const card = { backgroundColor: surface, borderRadius: 20, padding: 16, gap: 8 } as const;
  const txt = (value: unknown, size = 16) => <Text style={{ color: foreground, fontSize: size }}>{String(value ?? "")}</Text>;
  const button = (label: string, action: () => void, danger = false) => (
    <Pressable accessibilityRole="button" disabled={busy} onPress={() => {
      void Haptics.selectionAsync().catch(() => undefined);
      action();
    }} style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 10, borderRadius: 12, borderWidth: 1, borderColor: danger ? "#dc2626" : accent }}>
      <Text style={{ color: danger ? (dark ? "#fca5a5" : "#b91c1c") : accent }}>{label}</Text>
    </Pressable>
  );
  const input = (value: string, change: (value: string) => void, placeholder: string, multiline = false, secure = false) => (
    <TextInput value={value} onChangeText={change} placeholder={placeholder} placeholderTextColor={dark ? "#cbd5e1" : "#64748b"}
      autoCapitalize="none" secureTextEntry={secure} multiline={multiline}
      style={{ color: foreground, backgroundColor: surface, borderColor: accent, borderWidth: 1, borderRadius: 12, padding: 12, minHeight: multiline ? 100 : 44 }} />
  );
  function run(action: () => Promise<void>) {
    if (operation.current) return;
    operation.current = true;
    setBusy(true);
    void action().catch(() => Alert.alert("MemoFlow", language === "zh" ? "操作失败，请检查连接和输入后重试。" : language === "es" ? "No se pudo completar. Revisa la conexión y los datos." : "Could not complete the action. Check your connection and input."))
      .finally(() => { operation.current = false; setBusy(false); });
  }

  async function write(table: Table, row: Row, id?: string, remove = false) {
    if (!db || !user) return;
    const relation = db.from(table);
    const request = remove ? relation.delete().eq("id", id).eq("user_id", user)
      : id ? relation.update(row).eq("id", id).eq("user_id", user)
      : table === "clipboards" || table === "user_preferences"
        ? relation.upsert({ ...row, user_id: user }, { onConflict: "user_id" })
        : relation.insert({ ...row, user_id: user });
    const { data: saved, error } = await request.select().single();
    if (error) throw error;
    setData(previous => {
      const rows = previous[table] ?? [];
      const result = saved as Row;
      const same = (item: Row) => result.id ? item.id === result.id : item.user_id === user;
      return { ...previous, [table]: remove ? rows.filter(item => !same(item))
        : rows.some(same) ? rows.map(item => same(item) ? result : item) : [result, ...rows] };
    });
  }

  function open(table: Table, row?: Row, extra: Row = {}) {
    const fields = forms[table] ?? ["content"];
    const defaults: Row = { start_date: date, end_date: date, planned_date: date, task_type: "multi_day",
      category: "study", recurrence_type: "interval_days", interval_value: 2, difficulty: "easy", language, theme };
    setEditor({ table, fields, row: { ...Object.fromEntries(fields.map(field => [field, row ? row[field] ?? "" : defaults[field] ?? ""])), ...extra, id: row?.id ?? null } });
  }
  const tasks = (data.tasks ?? []).filter(row => !row.deleted_at);
  const projects = (data.projects ?? []).filter(row => !row.deleted_at);
  const todayTasks = tasks.filter(row => row.completed
    ? row.completed_at === date && (row.task_type === "long_term" || (String(row.start_date) <= date && date <= String(row.end_date)))
    : String(row.start_date) <= date && (row.task_type === "long_term" || date <= String(row.end_date)));
  const problems = data.leetcode_problems ?? [];
  const plans = data.recurring_plans ?? [];
  const completions = data.recurring_plan_completions ?? [];
  const adjustments = (data.recurring_plan_adjustments ?? []).map(row => ({
    id: String(row.id), planId: String(row.plan_id), effectiveDate: String(row.effective_date), shiftDays: Number(row.shift_days), createdAt: String(row.created_at),
  }));
  const planModel = (row: Row): RecurringPlan => ({
    id: String(row.id), title: String(row.title), description: String(row.description ?? ""), category: row.category as RecurringPlan["category"],
    startDate: String(row.start_date), endDate: row.end_date ? String(row.end_date) : null,
    recurrenceType: row.recurrence_type as RecurringPlan["recurrenceType"], intervalValue: Number(row.interval_value),
    weekdays: Array.isArray(row.weekdays) ? row.weekdays : [], dayOfMonth: row.day_of_month ? Number(row.day_of_month) : null, active: Boolean(row.active),
  });
  const todayProblems = problems.filter(row => row.planned_date === date);
  // Schedule generic summaries so private titles never appear on the lock screen.
  const reminderSchedule = JSON.stringify(reminders && user ? Array.from({ length: 7 }, (_, offset) => {
    const when = new Date(date + "T09:00:00");
    when.setDate(when.getDate() + offset);
    const day = localDateKey(when);
    const count = tasks.filter(row => !row.completed && String(row.start_date) <= day &&
      (row.task_type === "long_term" || day <= String(row.end_date))).length
      + plans.filter(row => row.active && occursOnDate(planModel(row), day, adjustments)
        && !completions.some(item => item.plan_id === row.id && item.occurrence_date === day)).length;
    return { time: when.getTime(), count };
  }) : []);
  useEffect(() => {
    if (!user || !reminders) return;
    void replaceReminders((JSON.parse(reminderSchedule) as { time: number; count: number }[])
      .map(day => ({ date: new Date(day.time), count: day.count }))).catch(() => setReminderError(true));
  }, [reminders, reminderSchedule, user]);
  const editLabel = language === "zh" ? "编辑" : language === "es" ? "Editar" : "Edit";
  const saveLabel = language === "zh" ? "保存" : language === "es" ? "Guardar" : "Save";
  const taskRow = (row: Row, table: "tasks" | "leetcode_problems" = "tasks") => (
    <View key={String(row.id)} style={card}>
      {button((row.completed ? "✓ " : "○ ") + row.title, () => run(() => write(table, {
        completed: !row.completed, completed_at: row.completed ? null : table === "tasks" ? date : new Date().toISOString(), updated_at: new Date().toISOString(),
      }, String(row.id))))}
      {txt(row.description ?? row.planned_date)}
      {button(editLabel, () => open(table, row))}
      {table === "tasks" && button(t[10], () => run(() => write(table, { deleted_at: new Date().toISOString(), updated_at: new Date().toISOString() }, String(row.id))), true)}
    </View>
  );
  const planRow = (row: Row, history = false) => {
    const completed = completions.find(item => item.plan_id === row.id && item.occurrence_date === date);
    return <View key={String(row.id)} style={card}>
      {txt(row.title, 19)}
      {history ? <>
        {button(editLabel, () => open("recurring_plans", row))}
        {button(row.active ? "Ⅱ" : "▶", () => run(() => write("recurring_plans", { active: !row.active }, String(row.id))))}
        {getPreviousOccurrences(planModel(row), date, 12, adjustments).map(day =>
          <Text key={day} style={{ color: foreground }}>{day} {completions.some(item => item.plan_id === row.id && item.occurrence_date === day) ? "✓" : "—"}</Text>)}
      </> : <>
        {button(completed ? "✓" : "○", () => run(() => completed
          ? write("recurring_plan_completions", {}, String(completed.id), true)
          : write("recurring_plan_completions", { plan_id: row.id, occurrence_date: date })))}
        {!completed && row.recurrence_type === "interval_days" && button(language === "zh" ? "顺延一天" : language === "es" ? "Posponer 1 día" : "Delay 1 day",
          () => run(() => write("recurring_plan_adjustments", { plan_id: row.id, effective_date: date, shift_days: 1 })))}
      </>}
    </View>;
  };
  const account = (register: boolean) => run(async () => {
    if (!db) return;
    const credentials = { email: email.trim(), password };
    const { error, data: auth } = register ? await db.auth.signUp(credentials) : await db.auth.signInWithPassword(credentials);
    if (error) throw error;
    setPassword("");
    if (register && !auth.session) Alert.alert("MemoFlow", language === "zh" ? "请查收确认邮件，然后登录。" : "Confirm your email, then sign in.");
  });
  const currentProject = projects.find(row => row.id === project);
  const calendarDate = selectedDate || date;
  const month = new Date(calendarDate.slice(0, 7) + "-01T12:00:00");
  const monthDays = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  function moveMonth(offset: number) {
    setSelectedDate(localDateKey(new Date(month.getFullYear(), month.getMonth() + offset, 1, 12)));
  }
  function navigate(next: number) { setPage(next); setEditor(null); setProject(""); setImage(""); setImportText(null); }
  const heading = !session ? "MemoFlow" : String(currentProject?.title ?? t[page]);
  return <SafeAreaView style={{ flex: 1, backgroundColor: background }}>
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 18, gap: 12 }}>
        {txt(heading, 30)}
        {busy && txt("…")}
        {!db ? txt("Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY.") : !ready ? txt("…") : !session ? <>
          {input(email, setEmail, "Email")}{input(password, setPassword, "Password", false, true)}
          {button(language === "zh" ? "登录" : language === "es" ? "Entrar" : "Sign in", () => account(false))}
          {button(language === "zh" ? "注册" : language === "es" ? "Registrarse" : "Register", () => account(true))}
        </> : editor ? <>
          {editor.fields.map(field => <View key={field}>{txt(field, 13)}{input(String(editor.row[field] ?? ""), value =>
            setEditor({ ...editor, row: { ...editor.row, [field]: value } }), field, field === "content" || field === "description")}</View>)}
          {button(saveLabel, () => run(async () => {
            const { id, ...row } = editor.row;
            for (const key of ["problem_number", "interval_value", "day_of_month"]) {
              if (key in row) row[key] = row[key] === "" ? null : Number(row[key]);
            }
            if ("weekdays" in row) row.weekdays = String(row.weekdays).split(",").filter(Boolean).map(Number);
            if (row.task_type === "long_term" || row.end_date === "") row.end_date = null;
            if (row.time === "") row.time = null;
            if (!id && editor.table === "tasks") row.all_day = !row.time;
            if (id || editor.table === "user_preferences") row.updated_at = new Date().toISOString();
            await write(editor.table, row, id ? String(id) : undefined);
            setEditor(null);
          }))}
          {button("←", () => setEditor(null))}
        </> : <>
          {page === 0 && <>
            {txt(date)}
            <View style={card}>{txt(t[5] + " · " + todayTasks.filter(row => row.completed).length + "/" + todayTasks.length, 20)}</View>
            {todayTasks.map(row => taskRow(row))}
            <View style={card}>{txt(t[8] + " · " + todayProblems.filter(row => row.completed).length + "/" + todayProblems.length, 20)}</View>
            {todayProblems.map(row => taskRow(row, "leetcode_problems"))}
            {txt(t[7], 20)}
            {plans.filter(row => row.active && occursOnDate(planModel(row), date, adjustments)).map(row => planRow(row))}
          </>}
          {page === 1 && <>
            <View style={card}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                {button("‹", () => moveMonth(-1))}
                {button(calendarDate.slice(0, 7), () => setSelectedDate(""))}
                {button("›", () => moveMonth(1))}
              </View>
              <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
                {Array.from({ length: month.getDay() + monthDays }, (_, i) => {
                  const day = i - month.getDay() + 1;
                  const dayKey = calendarDate.slice(0, 7) + "-" + String(day).padStart(2, "0");
                  return <View key={i} style={{ width: "14.28%", padding: 1 }}>
                    {day > 0 && button((dayKey === calendarDate ? "•" : "") + day, () => setSelectedDate(dayKey))}
                  </View>;
                })}
              </View>
            </View>
            {txt(calendarDate)}
            {tasks.filter(row => row.task_type === "long_term" ? row.completed ? row.completed_at === (selectedDate || date)
              : (selectedDate || date) === date && String(row.start_date) <= date
              : String(row.start_date) <= (selectedDate || date) && (selectedDate || date) <= String(row.end_date)).map(row => taskRow(row))}
            {projects.filter(row => String(row.start_date) <= (selectedDate || date) && (selectedDate || date) <= String(row.end_date))
              .map(row => <View key={String(row.id)} style={card}>{txt(row.title)}</View>)}
          </>}
          {page === 2 && [5, 3, 6, 7, 8].map(index => <View key={index}>{button(t[index], () => {
            navigate(index);
            open(sections[index]!);
          })}</View>)}
          {page === 4 && t.slice(5).map((label, index) => <View key={label}>{button(label, () => navigate(index + 5))}</View>)}
          {page === 5 && [...tasks].sort((a, b) => Number(a.completed) - Number(b.completed)).map(row => taskRow(row))}
          {page === 6 && (data.memos ?? []).map(row => <View key={String(row.id)} style={card}>{txt(row.title, 20)}{txt(row.content)}{button(editLabel, () => open("memos", row))}
            {button(language === "zh" ? "删除" : language === "es" ? "Eliminar" : "Delete", () => {
              Alert.alert(String(row.title), language === "zh" ? "永久删除？" : language === "es" ? "¿Eliminar definitivamente?" : "Delete permanently?", [
                { text: language === "zh" ? "取消" : language === "es" ? "Cancelar" : "Cancel", style: "cancel" },
                { text: language === "zh" ? "删除" : language === "es" ? "Eliminar" : "Delete", style: "destructive", onPress: () => run(() => write("memos", {}, String(row.id), true)) },
              ]);
            }, true)}
          </View>)}
          {page === 7 && plans.map(row => planRow(row, true))}
          {page === 8 && <>
            {txt(problems.filter(row => row.completed).length + "/" + problems.length)}
            {button("Import plan", () => setImportText(""))}
            {button("CSV / TXT", () => run(async () => {
              const picked = await Picker.getDocumentAsync({ copyToCacheDirectory: true });
              if (!picked.canceled) {
                const file = new File(picked.assets[0].uri);
                try { setImportText(await file.text()); } finally { file.delete(); }
              }
            }))}
            {importText !== null && <>
              {input(importText, setImportText, "2026-12-06\n1. Two Sum", true)}
              {button(saveLabel, () => run(async () => {
                const plan = parseLeetCodePlan(importText);
                const rows = resolvePlanDates(plan.problems, date, 3).map(problem => ({
                  user_id: user, planned_date: problem.plannedDate, problem_number: problem.problemNumber,
                  title: problem.title || "LeetCode " + problem.problemNumber,
                  difficulty: "easy", topic: problem.topic ?? "",
                }));
                if (!db || !rows.length) throw new Error();
                const { data: saved, error } = await db.from("leetcode_problems").insert(rows).select();
                if (error) throw error;
                setData(old => ({ ...old, leetcode_problems: [...saved as Row[], ...(old.leetcode_problems ?? []).filter(row => !saved.some(item => item.id === row.id))] }));
                setImportText(null);
              }))}
            </>}
            {problems.map(row => taskRow(row, "leetcode_problems"))}
          </>}
          {page === 9 && <>
            {input(clip ?? String(data.clipboards?.[0]?.content ?? ""), setClip, t[9], true)}
            {button("↓ " + t[9], () => run(async () => setClip(await Clipboard.getStringAsync())))}
            {button("↑ " + t[9], () => run(async () => { await Clipboard.setStringAsync(clip ?? String(data.clipboards?.[0]?.content ?? "")); }))}
            {button(saveLabel, () => run(async () => { await write("clipboards", { content: clip ?? String(data.clipboards?.[0]?.content ?? ""), updated_at: new Date().toISOString() }); setClip(null); }))}
            {button(language === "zh" ? "清空" : language === "es" ? "Vaciar" : "Clear", () => run(async () => {
              await write("clipboards", { content: "", updated_at: new Date().toISOString() });
              setClip(null);
            }), true)}
          </>}
          {page === 10 && (["tasks", "projects"] as const).flatMap(table => (data[table] ?? []).filter(row => row.deleted_at).map(row =>
            <View key={table + row.id} style={card}>{txt(row.title)}{button(language === "zh" ? "恢复" : language === "es" ? "Restaurar" : "Restore",
              () => run(() => write(table, { deleted_at: null, updated_at: new Date().toISOString() }, String(row.id))))}</View>))}
          {page === 11 && <>
            {button((reminders ? "✓ " : "○ ") + (language === "zh" ? "本地提醒" : language === "es" ? "Recordatorios" : "Local reminders"), () => run(async () => {
              if (!user) return;
              await setReminderEnabled(user, !reminders);
              if (reminders) await replaceReminders([]);
              setReminders(!reminders);
              setReminderError(false);
            }))}
            {reminderError && txt(language === "zh" ? "提醒同步失败" : "Reminder sync failed")}
            {(["zh", "en", "es"] as const).map((value, i) => <View key={value}>{button(["中文", "English", "Español"][i], () => run(() => write("user_preferences", { language: value, theme, updated_at: new Date().toISOString() })))}</View>)}
            {["system", "default", "white", "dark", "warm", "blue", "purple"].map(value => <View key={value}>{button(value, () => run(() => write("user_preferences", { language, theme: value, updated_at: new Date().toISOString() })))}</View>)}
            {button(language === "zh" ? "退出登录" : language === "es" ? "Cerrar sesión" : "Sign out", () => run(async () => {
              if (!db) return;
              if (reminders) await replaceReminders([]);
              const { error } = await db.auth.signOut();
              if (error) throw error;
              setData({}); setClip(null); setReminders(false); navigate(0);
            }))}
          </>}
          {page === 3 && (currentProject ? <>
            {button("←", () => setProject(""))}
            {txt(currentProject.description)}
            {button(editLabel, () => open("projects", currentProject))}
            {button(t[10], () => run(async () => { await write("projects", { deleted_at: new Date().toISOString(), updated_at: new Date().toISOString() }, project); setProject(""); }), true)}
            {button("+ " + t[5], () => open("tasks", undefined, { project_id: project }))}
            {tasks.filter(row => row.project_id === project).map(row => taskRow(row))}
            {button("+ " + t[6], () => open("project_items", undefined, { project_id: project, item_type: "text" }))}
            {button("+ File", () => run(async () => {
              if (!db) return;
              const picked = await Picker.getDocumentAsync({ copyToCacheDirectory: true });
              if (picked.canceled) return;
              const asset = picked.assets[0];
              const file = new File(asset.uri);
              try {
                const path = user + "/" + project + "/" + Date.now() + "-" + asset.name.replace(/[^a-zA-Z0-9._-]/g, "_");
                const bucket = db.storage.from("project-files");
                const contentType = asset.mimeType ?? "application/octet-stream";
                const { error } = await bucket.upload(path, await file.arrayBuffer(), { contentType });
                if (error) throw error;
                try {
                  await write("project_items", { project_id: project, item_type: "file", file_name: asset.name,
                    file_path: path, file_type: contentType, file_size: asset.size ?? file.size });
                } catch (error) {
                  await bucket.remove([path]);
                  throw error;
                }
              } finally { file.delete(); }
            }))}
            {(data.project_items ?? []).filter(row => row.project_id === project).map(row => <View key={String(row.id)} style={card}>
              {row.item_type === "text" ? txt(row.content) : button(String(row.file_name), () => run(async () => {
                if (!db) return;
                const { data: link, error } = await db.storage.from("project-files").createSignedUrl(String(row.file_path), 120);
                if (error) throw error;
                if (String(row.file_type).startsWith("image/")) setImage(link.signedUrl);
                else await Linking.openURL(link.signedUrl);
              }))}
            </View>)}
            {!!image && <Image source={{ uri: image }} alt="Attachment preview" resizeMode="contain" style={{ width: "100%", height: 320 }} />}
          </> : projects.map(row => <View key={String(row.id)} style={card}>{button(String(row.title), () => setProject(String(row.id)))}</View>))}
        </>}
      </ScrollView>
      {session && <View style={{ flexDirection: "row", justifyContent: "space-around", padding: 8, backgroundColor: surface }}>
        {t.slice(0, 5).map((label, i) => <View key={label}>{button(i === 2 ? "+" : label, () => navigate(i))}</View>)}
      </View>}
    </KeyboardAvoidingView>
  </SafeAreaView>;
}
