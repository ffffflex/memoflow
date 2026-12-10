/* eslint-disable react-hooks/refs, react-hooks/purity -- Render helpers construct native controls. Their callbacks access refs and clocks only after a user event. */
import { useEffect, useRef, useState, type ComponentRef } from "react";
import { ActionSheetIOS, Alert, AppState, Image, Linking, ScrollView, Text, TextInput, Pressable, View, useColorScheme, KeyboardAvoidingView, Keyboard, Modal, Platform, type TextInputProps } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { Session } from "@supabase/supabase-js";
import * as Clipboard from "expo-clipboard";
import * as SecureStore from "expo-secure-store";
import * as Haptics from "expo-haptics";
import * as Picker from "expo-document-picker";
import { File } from "expo-file-system";
import NetInfo from "@react-native-community/netinfo";
import { reminderEnabled, replaceReminders, setReminderEnabled } from "../reminders";
import { db, tables, type Table, type Row } from "../data";
import { tasksForToday, mergeSavedRow } from "../task-logic";
import { useLocalSearchParams } from "expo-router";
import { parseProductAction } from "../../../lib/product-actions";

// Metro resolves this static image reference into a native asset identifier.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const brandImage = require("../assets/brand-horizontal.png");
import { localDateKey, occursOnDate, getPreviousOccurrences, type RecurringPlan } from "../../../lib/recurring-plans";
import { parseLeetCodePlan, resolvePlanDates } from "../../../lib/leetcode-plan-parser";

type Data = Partial<Record<Table, Row[]>>;
type Editor = { owner?: string; table: Table; row: Row; fields: string[] };
const forms: Partial<Record<Table, string[]>> = {
  tasks: ["title", "description", "start_date", "end_date", "task_type", "category", "time"],
  projects: ["title", "description", "start_date", "end_date", "category", "progress"],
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

export default function FlexFlow() {
  const { open: shortcut } = useLocalSearchParams<{ open?: string }>();
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [email, setEmail] = useState("");
  const [registering, setRegistering] = useState(false);
  const [password, setPassword] = useState("");
  const [date, setDate] = useState(() => localDateKey(new Date()));
  const [selectedDate, setSelectedDate] = useState("");
  const [page, setPage] = useState(0);
  const [data, setData] = useState<Data>({});
  const [editor, setEditor] = useState<Editor | null>(null);
  const [usedShortcut, setUsedShortcut] = useState<string>();
  const [project, setProject] = useState("");
  const [clip, setClip] = useState<string | null>(null);
  const clipVersion = useRef<Row | null | undefined>(undefined);
  const [importText, setImportText] = useState<string | null>(null);
  const [importDate, setImportDate] = useState("");
  const [dailyLimit, setDailyLimit] = useState("3");
  const [preview, setPreview] = useState<Row[] | null>(null);
  const [offline, setOffline] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const emptyColors = { background: "", accent: "" };
  const [colorDraft, setColorDraft] = useState<{ owner?: string; colors: typeof emptyColors }>({ colors: emptyColors });
  const [image, setImage] = useState("");
  const [busy, setBusy] = useState(false);
  const operation = useRef(false);
  const pendingCompletions = useRef(new Set<string>());
  const invalidateRead = useRef<() => void>(() => undefined);
  const user = session?.user.id;
  const scheme = useColorScheme();
  const custom = colorDraft.owner === user ? colorDraft.colors : emptyColors;
  function setCustom(value: typeof emptyColors | ((current: typeof emptyColors) => typeof emptyColors)) {
    setColorDraft(previous => ({
      owner: user,
      colors: typeof value === "function" ? value(previous.owner === user ? previous.colors : emptyColors) : value,
    }));
  }
  useEffect(() => {
    if (!user) return;
    let live = true;
    void SecureStore.getItemAsync("colors." + user).then(raw => {
      if (!live || !raw) return;
      const stored = JSON.parse(raw);
      const colors = {
        background: typeof stored?.background === "string" ? stored.background : "",
        accent: typeof stored?.accent === "string" ? stored.accent : "",
      };
      setColorDraft(previous => previous.owner === user ? previous : { owner: user, colors });
    }).catch(() => undefined);
    return () => { live = false; };
  }, [user]);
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
    invalidateRead.current = () => { revision++; };
    async function refresh() {
      const version = ++revision;
      const results = await Promise.all(tables.map(table => client.from(table).select("*").eq("user_id", user)
        .order(table === "user_preferences" || table === "clipboards" ? "user_id" : "created_at", { ascending: false })));
      if (!live || version !== revision) return;
      setLoadError(results.some(result => !!result.error));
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
    const network = NetInfo.addEventListener(state => {
      setOffline(state.isConnected === false || state.isInternetReachable === false);
      if (state.isConnected) void refresh();
    });
    // Also recover writes on tables that are outside the Realtime publication.
    const poll = setInterval(() => { if (AppState.currentState === "active") void refresh(); }, 30000);
    return () => { live = false; listener.remove(); network(); clearInterval(poll); void client.removeChannel(channel); };
  }, [user]);

  const prefs = data.user_preferences?.[0];
  const language = prefs?.language === "es" ? "es" : prefs?.language === "en" ? "en" : "zh";
  const t = labels[language];
  const theme = String(prefs?.theme ?? "system");
  const dark = theme === "dark" || (theme === "system" && scheme === "dark");
  const hex = (value: string) => /^#[0-9a-f]{6}$/i.test(value);
  const accent = hex(custom.accent) ? custom.accent : dark ? "#c4b5fd" : ({ warm: "#9a4705", blue: "#1d4ed8", purple: "#6d28d9" }[theme] ?? "#334155");
  const foreground = dark ? "#f8fafc" : "#0f172a";
  const surface = dark ? "#1e293b" : "#ffffff";
  const background = hex(custom.background) ? custom.background : dark ? "#0f172a" : ({ white: "#fff", warm: "#f8f2e8", blue: "#edf4ff", purple: "#f3efff" }[theme] ?? "#f6f7fb");
  const divider = dark ? "#334155" : "#dbe2ea";
  const muted = dark ? "#bac6d5" : "#526175";
  function inkFor(color: string) {
    const [r, g, b] = [1, 3, 5].map(offset => {
      const channel = parseInt(color.slice(offset, offset + 2), 16) / 255;
      return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? "#000000" : "#ffffff";
  }
  const accentInk = inkFor(accent);
  const card = { backgroundColor: surface, borderRadius: 12, padding: 14, gap: 8 } as const;
  const txt = (value: unknown, size = 16) => <Text style={{ color: foreground, fontSize: size }}>{String(value ?? "")}</Text>;
  const button = (label: string, action: () => void, danger = false) => (
    <Pressable accessibilityRole="button" disabled={busy} onPress={action}
      style={({ pressed }) => ({ minHeight: 44, justifyContent: "center", paddingHorizontal: 12, borderRadius: 8,
        backgroundColor: pressed ? divider : surface, borderWidth: 1, borderColor: danger ? "#dc2626" : divider })}>
      <Text style={{ color: danger ? (dark ? "#fca5a5" : "#b91c1c") : foreground }}>{label}</Text>
    </Pressable>
  );
  const input = (value: string, change: (value: string) => void, placeholder: string, multiline = false, secure = false, options?: Pick<TextInputProps, "keyboardType" | "autoComplete">) => (
    <TextInput {...options} value={value} onChangeText={change} placeholder={placeholder} accessibilityLabel={placeholder} textAlignVertical={multiline ? "top" : "center"} placeholderTextColor={dark ? "#cbd5e1" : "#64748b"}
      autoCapitalize="none" secureTextEntry={secure} multiline={multiline}
      style={{ color: foreground, backgroundColor: surface, borderColor: divider, borderWidth: 1, borderRadius: 8, padding: 12, minHeight: multiline ? 100 : 44 }} />
  );
  function run(action: () => Promise<void>) {
    if (operation.current) return;
    operation.current = true;
    setBusy(true);
    void action().catch(() => Alert.alert("FlexFlow", language === "zh" ? "操作失败，请检查连接和输入后重试。" : language === "es" ? "No se pudo completar. Revisa la conexión y los datos." : "Could not complete the action. Check your connection and input."))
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
    invalidateRead.current();
    setData(previous => {
      const rows = previous[table] ?? [];
      const result = saved as Row;
      const same = (item: Row) => result.id ? item.id === result.id : item.user_id === user;
      return { ...previous, [table]: remove ? rows.filter(item => !same(item)) : mergeSavedRow(rows, result, same) };
    });
  }

  function editClipboard(content: string) {
    if (clipVersion.current === undefined) clipVersion.current = data.clipboards?.[0] ?? null;
    setClip(content);
  }

  async function saveClipboard(content: string, clear = false) {
    if (!db || !user) return;
    const previous = clear || clipVersion.current === undefined ? data.clipboards?.[0] : clipVersion.current;
    if (!previous) {
      const { data: saved, error } = await db.from("clipboards").insert({
        user_id: user, content, updated_at: new Date().toISOString(),
      }).select().single();
      if (error) throw error;
      invalidateRead.current();
      setData(old => ({ ...old, clipboards: [saved as Row] }));
      return;
    }
    const { data: saved, error } = await db.from("clipboards").update({
      content, updated_at: new Date(Math.max(Date.now(), Date.parse(String(previous.updated_at)) + 1)).toISOString(),
    }).eq("user_id", user).eq("updated_at", previous.updated_at).select().maybeSingle();
    if (error || !saved) throw error ?? new Error("Clipboard changed");
    invalidateRead.current();
    setData(old => ({ ...old, clipboards: [saved as Row] }));
  }

  async function purge(table: "tasks" | "projects", id: string) {
    if (!db || !(data[table] ?? []).some(row => row.id === id && row.deleted_at)) throw new Error();
    const { data: removed, error } = table === "tasks"
      ? await db.rpc("delete_own_task", { p_task_id: id })
      : await db.rpc("delete_own_project", { p_project_id: id });
    if (error || !removed) throw error ?? new Error();
    invalidateRead.current();
    setData(old => ({ ...old, [table]: (old[table] ?? []).filter(row => row.id !== id) }));
  }

  function open(table: Table, row?: Row, extra: Row = {}) {
    const fields = forms[table] ?? ["content"];
    const defaults: Row = { start_date: date, end_date: date, planned_date: date, task_type: "multi_day",
      category: "study", recurrence_type: "interval_days", interval_value: 2, difficulty: "easy", progress: 0, language, theme };
    const assignment: Row = table === "tasks" ? { project_id: row?.project_id ?? null } : {};
    setEditor({ owner: user, table, fields, row: { ...Object.fromEntries(fields.map(field => [field, row ? row[field] ?? "" : defaults[field] ?? ""])), ...assignment, ...extra, id: row?.id ?? null } });
  }
  const action = parseProductAction(shortcut);
  if (user && action && action !== usedShortcut) {
    setUsedShortcut(action);
    setEditor(null);
    setProject("");
    if (action === "today") setPage(0);
    if (action === "leetcode") setPage(8);
    if (action === "recurring") setPage(7);
    if (action === "clipboard") setPage(9);
    if (action === "new-task" || action === "new-memo") {
      setPage(action === "new-task" ? 5 : 6);
      open(action === "new-task" ? "tasks" : "memos");
    }
  }
  const tasks = (data.tasks ?? []).filter(row => !row.deleted_at);
  const projects = (data.projects ?? []).filter(row => !row.deleted_at);
  const todayTasks = tasksForToday(tasks, date);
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
  const tr = (zh: string, en: string, es: string) => ({ zh, en, es })[language];
  const deleteLabel = tr("永久删除", "Delete permanently", "Eliminar definitivamente");
  function confirmDelete(label: string, action: () => Promise<void>) {
    Alert.alert(label, tr("此操作无法撤销。", "This action cannot be undone.", "Esta acción no se puede deshacer."), [
      { text: tr("取消", "Cancel", "Cancelar"), style: "cancel" },
      { text: label, style: "destructive", onPress: () => run(action) },
    ]);
  }
  const fieldLabels: Record<string, [string, string, string]> = {
    title: ["标题", "Title", "Título"], description: ["说明", "Description", "Descripción"],
    content: ["正文", "Content", "Contenido"], start_date: ["开始日期", "Start date", "Fecha de inicio"],
    end_date: ["结束日期", "End date", "Fecha de fin"], time: ["时间", "Time", "Hora"],
    category: ["类别", "Category", "Categoría"], task_type: ["任务类型", "Task type", "Tipo de tarea"],
    progress: ["进度", "Progress", "Progreso"], planned_date: ["计划日期", "Planned date", "Fecha prevista"],
    problem_number: ["题号", "Problem number", "Número de problema"], difficulty: ["难度", "Difficulty", "Dificultad"],
    topic: ["主题", "Topic", "Tema"], recurrence_type: ["重复方式", "Recurrence", "Repetición"],
    interval_value: ["间隔", "Interval", "Intervalo"], weekdays: ["星期", "Weekdays", "Días de la semana"],
    day_of_month: ["每月日期", "Day of month", "Día del mes"],
  };
  const saveLabel = language === "zh" ? "保存" : language === "es" ? "Guardar" : "Save";
  const taskRow = (row: Row, table: "tasks" | "leetcode_problems" = "tasks") => {
    const detail = String(row.description || row.planned_date || row.start_date || "");
    const removeLabel = table === "tasks" ? t[10] : deleteLabel;
    const remove = () => table === "tasks"
      ? run(() => write(table, { deleted_at: new Date().toISOString(), updated_at: new Date().toISOString() }, String(row.id)))
      : confirmDelete(deleteLabel, () => write(table, {}, String(row.id), true));
    const showActions = () => {
      const cancel = tr("取消", "Cancel", "Cancelar");
      if (Platform.OS === "ios") {
        ActionSheetIOS.showActionSheetWithOptions({ options: [cancel, editLabel, removeLabel], cancelButtonIndex: 0,
          destructiveButtonIndex: 2 }, index => { if (index === 1) open(table, row); if (index === 2) remove(); });
      } else {
        Alert.alert(String(row.title), undefined, [{ text: cancel, style: "cancel" },
          { text: editLabel, onPress: () => open(table, row) }, { text: removeLabel, style: "destructive", onPress: remove }]);
      }
    };
    return (
      <View key={String(row.id)} style={{ flexDirection: "row", alignItems: "center", backgroundColor: surface,
        paddingHorizontal: 10, borderBottomColor: divider, borderBottomWidth: 1 }}>
        <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: Boolean(row.completed), disabled: busy }}
          accessibilityLabel={String(row.title)} disabled={busy} onLongPress={showActions} onPress={() => {
            const id = String(row.id);
            const key = [user, table, id].join(":");
            if (!user || pendingCompletions.current.has(key)) return;
            pendingCompletions.current.add(key);
            const update = {
              completed: !row.completed,
              completed_at: row.completed ? null : table === "tasks" ? date : new Date().toISOString(),
              updated_at: new Date().toISOString(),
            };
            invalidateRead.current();
            setData(old => ({ ...old, [table]: (old[table] ?? []).map(item => item.id === row.id ? { ...item, ...update } : item) }));
            void Haptics.selectionAsync().catch(() => undefined);
            void write(table, update, id).catch(() => {
              setData(old => ({ ...old, [table]: (old[table] ?? []).map(item => item.id === row.id && item.updated_at === update.updated_at ? row : item) }));
              Alert.alert("FlexFlow", tr("未能保存任务状态。", "Could not save task status.", "No se pudo guardar el estado."));
            }).finally(() => pendingCompletions.current.delete(key));
          }}
          style={({ pressed }) => ({ flex: 1, minHeight: 52, flexDirection: "row", alignItems: "center", gap: 10,
            paddingVertical: 7, opacity: pressed ? 0.72 : 1 })}>
          <View style={{ width: 21, height: 21, borderRadius: 6, borderWidth: 1, borderColor: row.completed ? accent : muted,
            backgroundColor: row.completed ? accent : surface, alignItems: "center", justifyContent: "center" }}>
            {!!row.completed && <Text style={{ color: accentInk, fontWeight: "700" }}>✓</Text>}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 16, fontWeight: "600", color: row.completed ? muted : foreground,
              textDecorationLine: row.completed ? "line-through" : "none" }}>{String(row.title)}</Text>
            {!!detail && <Text numberOfLines={2} style={{ fontSize: 13, color: muted }}>{detail}</Text>}
          </View>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={tr("任务操作", "Task actions", "Acciones de tarea")} disabled={busy}
          onPress={showActions} style={{ minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" }}>
          <Text style={{ color: muted, fontSize: 20 }}>···</Text>
        </Pressable>
      </View>
    );
  };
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
    if (register && !auth.session) Alert.alert("FlexFlow", language === "zh" ? "请查收确认邮件，然后登录。" : "Confirm your email, then sign in.");
  });
  const currentProject = projects.find(row => row.id === project);
  const calendarDate = selectedDate || date;
  const month = new Date(calendarDate.slice(0, 7) + "-01T12:00:00");
  const monthDays = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  function moveMonth(offset: number) {
    setSelectedDate(localDateKey(new Date(month.getFullYear(), month.getMonth() + offset, 1, 12)));
  }
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  function navigate(next: number) { Keyboard.dismiss(); scroller.current?.scrollTo({ y: 0, animated: false }); setPage(next); setEditor(null); setProject(""); setImage(""); setImportText(null); setPreview(null); }
  const heading = !session ? "FlexFlow" : String(currentProject?.title ?? t[page]);
  return <SafeAreaView style={{ flex: 1, backgroundColor: background }}>
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView ref={scroller} keyboardShouldPersistTaps="handled" keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"} contentContainerStyle={{ padding: 16, gap: 10, flexGrow: 1 }}>
        {!session && <Image source={brandImage} alt="FlexFlow"
          resizeMode="contain" style={{ width: 200, height: 64, backgroundColor: "#fff", borderRadius: 12 }} />}
        <Text accessibilityRole="header" style={{ color: inkFor(background), fontWeight: "700", fontSize: 29, letterSpacing: -0.6 }}>
          {heading}
        </Text>
        {busy && txt("…")}
        {offline && txt(tr("离线 · 显示已加载的数据", "Offline · showing loaded data", "Sin conexión · mostrando datos cargados"))}
        {loadError && txt(tr("部分数据同步失败", "Some data could not sync", "No se pudieron sincronizar algunos datos"))}
        {!db ? txt("Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY.") : !ready ? txt("…") : !session ? <>
          <View style={{ flexDirection: "row", gap: 8 }}>
            {[false, true].map(mode => (
              <Pressable key={String(mode)} accessibilityRole="button" accessibilityState={{ selected: registering === mode }}
                onPress={() => setRegistering(mode)} style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 12,
                  borderRadius: 8, backgroundColor: registering === mode ? accent : surface }}>
                <Text style={{ color: registering === mode ? accentInk : foreground, fontWeight: "600" }}>
                  {mode ? tr("注册", "Register", "Registrarse") : tr("登录", "Sign in", "Entrar")}
                </Text>
              </Pressable>
            ))}
          </View>
          {input(email, setEmail, tr("邮箱", "Email", "Correo"), false, false, { keyboardType: "email-address", autoComplete: "email" })}
          {input(password, setPassword, tr("密码", "Password", "Contraseña"), false, true, { autoComplete: registering ? "new-password" : "current-password" })}
          {button(registering ? tr("创建账户", "Create account", "Crear cuenta") : tr("继续", "Continue", "Continuar"),
            () => { Keyboard.dismiss(); account(registering); })}
        </> : <>
          {page === 0 && <>
            <Text style={{ color: inkFor(background), fontSize: 14 }}>{date}</Text>
            <View style={card}>
              {txt(t[5] + " · " + todayTasks.filter(row => row.completed).length + "/" + todayTasks.length, 17)}
              <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100,
                now: todayTasks.length ? Math.round(todayTasks.filter(row => row.completed).length * 100 / todayTasks.length) : 0 }}
                style={{ height: 4, backgroundColor: divider, borderRadius: 2 }}>
                <View style={{ height: 4, backgroundColor: accent, borderRadius: 2,
                  width: `${todayTasks.length ? todayTasks.filter(row => row.completed).length * 100 / todayTasks.length : 0}%` }} />
              </View>
            </View>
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
                    {day > 0 && <Pressable accessibilityRole="button" accessibilityLabel={dayKey}
                      accessibilityState={{ selected: dayKey === calendarDate }} onPress={() => setSelectedDate(dayKey)}
                      style={({ pressed }) => ({ minHeight: 44, borderRadius: 8, alignItems: "center", justifyContent: "center",
                        backgroundColor: dayKey === calendarDate ? accent : pressed ? divider : surface })}>
                      <Text style={{ color: dayKey === calendarDate ? accentInk : foreground, fontVariant: ["tabular-nums"],
                        fontWeight: dayKey === date ? "700" : "400" }}>{day}</Text>
                    </Pressable>}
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
          {page === 6 && (data.memos ?? []).map(row => <View key={String(row.id)} style={card}>{txt(row.title, 18)}
            <Text numberOfLines={5} style={{ color: muted, fontSize: 15, lineHeight: 21 }}>{String(row.content ?? "")}</Text>
            {button(editLabel, () => open("memos", row))}
            {button(tr("复制", "Copy", "Copiar"), () => run(async () => { await Clipboard.setStringAsync(String(row.content ?? "")); }))}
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
            {button(tr("导入计划", "Import plan", "Importar plan"), () => { setImportText(""); setPreview(null); })}
            {button(tr("选择文本文件", "Choose text file", "Elegir archivo de texto"), () => run(async () => {
              const picked = await Picker.getDocumentAsync({ copyToCacheDirectory: true });
              if (!picked.canceled) {
                const file = new File(picked.assets[0].uri);
                try { setImportText(await file.text()); setPreview(null); } finally { file.delete(); }
              }
            }))}
            {importText !== null && <>
              {input(importText, value => { setImportText(value); setPreview(null); }, "1. Two Sum", true)}
              {txt(tr("开始日期", "Start date", "Fecha de inicio"))}
              {input(importDate || date, value => { setImportDate(value); setPreview(null); }, "YYYY-MM-DD")}
              {txt(tr("每日题数", "Problems per day", "Problemas por día"))}
              {input(dailyLimit, value => { setDailyLimit(value); setPreview(null); }, "3")}
              {button(tr("预览", "Preview", "Vista previa"), () => {
                const plan = parseLeetCodePlan(importText);
                const start = importDate || date;
                const limit = Number(dailyLimit);
                const parsedDate = new Date(start + "T12:00:00");
                if (!plan.problems.length || !/^\d{4}-\d{2}-\d{2}$/.test(start) || localDateKey(parsedDate) !== start || !Number.isInteger(limit) || limit < 1 || limit > 100) {
                  Alert.alert(tr("未识别到题目，或日期、每日题数无效", "No problems recognized, or invalid date or daily limit", "Sin problemas reconocidos, o fecha o límite inválido"));
                  return;
                }
                const seen = new Set(problems.map(row => row.problem_number + ":" + row.planned_date));
                const resolved = resolvePlanDates(plan.problems, start, limit);
                const rows = resolved.filter(problem => {
                  const key = problem.problemNumber + ":" + problem.plannedDate;
                  if (seen.has(key)) return false;
                  seen.add(key);
                  return true;
                }).map(problem => ({
                  user_id: user, planned_date: problem.plannedDate, problem_number: problem.problemNumber,
                  title: problem.title || "LeetCode " + problem.problemNumber,
                  difficulty: "easy", topic: problem.topic ?? "",
                }));
                setPreview(rows as Row[]);
                if (rows.length !== resolved.length) Alert.alert(tr("已跳过重复题目", "Duplicate entries skipped", "Se omitieron los duplicados"));
              })}
              {preview?.map(row => <View style={card} key={row.problem_number + ":" + row.planned_date}>{txt(row.planned_date + " · " + row.title)}</View>)}
              {!!preview?.length && button(saveLabel, () => run(async () => {
                if (!db) throw new Error();
                const { data: saved, error } = await db.from("leetcode_problems").insert(preview).select();
                if (error) throw error;
                invalidateRead.current();
                setData(old => ({ ...old, leetcode_problems: [...saved as Row[], ...(old.leetcode_problems ?? []).filter(row => !saved.some(item => item.id === row.id))] }));
                setImportText(null);
                setPreview(null);
              }))}
            </>}
            {problems.map(row => taskRow(row, "leetcode_problems"))}
          </>}
          {page === 9 && <>
            {input(clip ?? String(data.clipboards?.[0]?.content ?? ""), editClipboard, t[9], true)}
            {button("↓ " + t[9], () => run(async () => editClipboard(await Clipboard.getStringAsync())))}
            {button("↑ " + t[9], () => run(async () => { await Clipboard.setStringAsync(clip ?? String(data.clipboards?.[0]?.content ?? "")); }))}
            {button(saveLabel, () => run(async () => { await saveClipboard(clip ?? String(data.clipboards?.[0]?.content ?? "")); clipVersion.current = undefined; setClip(null); }))}
            {clip !== null && button(tr("放弃草稿", "Discard draft", "Descartar borrador"), () => { clipVersion.current = undefined; setClip(null); })}
            {button(language === "zh" ? "清空" : language === "es" ? "Vaciar" : "Clear", () => run(async () => {
              await saveClipboard("", true);
              clipVersion.current = undefined;
              setClip(null);
            }), true)}
          </>}
          {page === 10 && <>
            {(["tasks", "projects"] as const).flatMap(table => (data[table] ?? []).filter(row => row.deleted_at).map(row =>
              <View key={table + row.id} style={card}>{txt(row.title)}{button(tr("恢复", "Restore", "Restaurar"),
                () => run(() => write(table, { deleted_at: null, updated_at: new Date().toISOString() }, String(row.id))))}
                {button(deleteLabel, () => confirmDelete(deleteLabel, () => purge(table, String(row.id))), true)}
              </View>))}
            {(["tasks", "projects"] as const).some(table => data[table]?.some(row => row.deleted_at)) &&
              button(tr("清空回收站", "Empty trash", "Vaciar papelera"), () => confirmDelete(tr("清空回收站", "Empty trash", "Vaciar papelera"), async () => {
                let succeeded = 0;
                let failed = 0;
                for (const table of ["tasks", "projects"] as const) {
                  for (const row of data[table] ?? []) {
                    if (!row.deleted_at) continue;
                    try { await purge(table, String(row.id)); succeeded++; } catch { failed++; }
                  }
                }
                Alert.alert("FlexFlow", tr(`成功 ${succeeded}，失败 ${failed}`, `Deleted ${succeeded}, failed ${failed}`, `Eliminados ${succeeded}, fallidos ${failed}`));
              }), true)}
          </>}
          {page === 11 && <>
            <View style={card}>{txt(tr("本机配色", "Device colors", "Colores del dispositivo"), 19)}</View>
            {input(custom.background, value => setCustom(old => ({ ...old, background: value })), tr("背景 #RRGGBB", "Background #RRGGBB", "Fondo #RRGGBB"))}
            {input(custom.accent, value => setCustom(old => ({ ...old, accent: value })), tr("按钮 #RRGGBB", "Buttons #RRGGBB", "Botones #RRGGBB"))}
            {button(tr("保存本机配色", "Save device colors", "Guardar colores del dispositivo"), () => run(async () => {
              if (!user || Object.values(custom).some(value => value && !hex(value))) throw new Error();
              await SecureStore.setItemAsync("colors." + user, JSON.stringify(custom));
            }))}
            {button(tr("恢复本机配色", "Reset device colors", "Restablecer colores"), () => run(async () => {
              if (!user) return;
              await SecureStore.deleteItemAsync("colors." + user);
              setCustom({ background: "", accent: "" });
            }))}
            {button((reminders ? "✓ " : "○ ") + (language === "zh" ? "本地提醒" : language === "es" ? "Recordatorios" : "Local reminders"), () => run(async () => {
              if (!user) return;
              await setReminderEnabled(user, !reminders);
              if (reminders) await replaceReminders([]);
              setReminders(!reminders);
              setReminderError(false);
            }))}
            {reminderError && txt(language === "zh" ? "提醒同步失败" : "Reminder sync failed")}
            {(["zh", "en", "es"] as const).map((value, i) => <View key={value}>{button(["中文", "English", "Español"][i], () => run(() => write("user_preferences", { language: value, theme, updated_at: new Date().toISOString() })))}</View>)}
            <View style={card}>
              {txt(tr("外观", "Appearance", "Apariencia"), 19)}
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {[
                  ["system", tr("跟随系统", "System", "Sistema")], ["default", tr("默认", "Default", "Predeterminado")],
                  ["white", tr("白色", "White", "Blanco")], ["dark", tr("深色", "Dark", "Oscuro")],
                  ["warm", tr("暖色", "Warm", "Cálido")], ["blue", tr("蓝色", "Blue", "Azul")],
                  ["purple", tr("紫色", "Purple", "Morado")],
                ].map(([value, label]) => (
                  <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected: theme === value, disabled: busy }}
                    disabled={busy} onPress={() => run(() => write("user_preferences", { language, theme: value, updated_at: new Date().toISOString() }))}
                    style={{ paddingHorizontal: 10, minHeight: 44, justifyContent: "center", borderRadius: 8,
                      borderWidth: 1, borderColor: divider, backgroundColor: theme === value ? accent : surface }}>
                    <Text style={{ color: theme === value ? accentInk : foreground }}>{label}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
            {button(language === "zh" ? "退出登录" : language === "es" ? "Cerrar sesión" : "Sign out", () => run(async () => {
              if (!db) return;
              if (reminders) await replaceReminders([]);
              const { error } = await db.auth.signOut();
              if (error) throw error;
              clipVersion.current = undefined;
              setData({}); setClip(null); setColorDraft({ colors: emptyColors }); setReminders(false); navigate(0);
            }))}
          </>}
          {page === 3 && (currentProject ? <>
            {button("←", () => setProject(""))}
            {txt(currentProject.description)}
            {button(editLabel, () => open("projects", currentProject))}
            {button(currentProject.completed ? tr("重新打开", "Reopen", "Reabrir") : tr("完成项目", "Complete project", "Completar proyecto"), () => run(() => write("projects", {
              completed: !currentProject.completed, progress: currentProject.completed ? 0 : 100, updated_at: new Date().toISOString(),
            }, project)))}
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
              {button(deleteLabel, () => confirmDelete(deleteLabel, async () => {
                if (!db) return;
                if (row.item_type === "file") {
                  const { error } = await db.storage.from("project-files").remove([String(row.file_path)]);
                  if (error) throw error;
                }
                await write("project_items", {}, String(row.id), true);
                setImage("");
              }), true)}
            </View>)}
            {!!image && <Image source={{ uri: image }} alt="Attachment preview" resizeMode="contain" style={{ width: "100%", height: 320 }} />}
          </> : projects.map(row => <View key={String(row.id)} style={card}>{button(String(row.title), () => setProject(String(row.id)))}</View>))}
        </>}
      </ScrollView>
      {ready && user && editor?.owner === user && <Modal visible animationType="none" presentationStyle={Platform.OS === "ios" ? "pageSheet" : "fullScreen"}
        onRequestClose={() => { Keyboard.dismiss(); setEditor(null); }}>
        <SafeAreaView style={{ flex: 1, backgroundColor: surface }}>
          <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
            <View style={{ paddingHorizontal: 16, paddingVertical: 8, borderBottomColor: divider, borderBottomWidth: 1,
              flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
              <Text accessibilityRole="header" style={{ flex: 1, color: foreground, fontSize: 20, fontWeight: "700" }}>
                {editor.row.id ? editLabel : t[2]}
              </Text>
              {button(tr("取消", "Cancel", "Cancelar"), () => { Keyboard.dismiss(); setEditor(null); })}
            </View>
            <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
              contentContainerStyle={{ padding: 16, gap: 10 }}>
          {editor.table === "tasks" && <View style={card}>
            {txt(tr("所属项目", "Project assignment", "Proyecto asignado"))}
            {button((!editor.row.project_id ? "✓ " : "") + tr("无项目", "No project", "Sin proyecto"), () =>
              setEditor({ ...editor, row: { ...editor.row, project_id: null } }))}
            {projects.map(row => <View key={String(row.id)}>{button((editor.row.project_id === row.id ? "✓ " : "") + row.title, () =>
              setEditor({ ...editor, row: { ...editor.row, project_id: row.id } }))}</View>)}
          </View>}
              {editor.fields.map(field => {
                const label = fieldLabels[field] ? tr(...fieldLabels[field]) : field;
                return (
                  <View key={field}>
                    {txt(label, 13)}
                    {input(String(editor.row[field] ?? ""), value =>
                      setEditor({ ...editor, row: { ...editor.row, [field]: value } }), label,
                      field === "content" || field === "description")}
                  </View>
                );
              })}
            </ScrollView>
            <View style={{ paddingHorizontal: 16, paddingVertical: 8, borderTopColor: divider, borderTopWidth: 1 }}>
              {button(saveLabel, () => run(async () => {
                const { id, ...row } = editor.row;
                for (const key of ["problem_number", "interval_value", "day_of_month"]) {
                  if (key in row) row[key] = row[key] === "" ? null : Number(row[key]);
                }
                if ("progress" in row) {
                  const progress = Number(row.progress);
                  if (!Number.isInteger(progress) || progress < 0 || progress > 100) throw new Error();
                  row.progress = progress;
                  row.completed = progress === 100;
                }
                if ("weekdays" in row) row.weekdays = String(row.weekdays).split(",").filter(Boolean).map(Number);
                if (row.task_type === "long_term" || row.end_date === "") row.end_date = null;
                if (row.time === "") row.time = null;
                if (!id && editor.table === "tasks") row.all_day = !row.time;
                if (id || editor.table === "user_preferences") row.updated_at = new Date().toISOString();
                await write(editor.table, row, id ? String(id) : undefined);
                setEditor(null);
              }))}
            </View>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>}
      {session && <View accessibilityRole="tablist" style={{ flexDirection: "row", paddingHorizontal: 6,
        paddingVertical: 4, backgroundColor: surface, borderTopColor: divider, borderTopWidth: 1 }}>
        {t.slice(0, 5).map((label, index) => {
          const selected = index === page || (index === 4 && page > 4);
          return <Pressable key={label} accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected }}
            onPress={() => navigate(index)} style={({ pressed }) => ({ flex: 1, minHeight: 48, alignItems: "center",
              justifyContent: "center", borderRadius: 8, backgroundColor: index === 2 ? accent : selected || pressed ? divider : surface })}>
            <Text style={{ color: index === 2 ? accentInk : selected ? foreground : muted,
              fontSize: index === 2 ? 23 : 12, fontWeight: selected ? "700" : "500", textAlign: "center" }}>
              {index === 2 ? "+" : label}
            </Text>
          </Pressable>;
        })}
      </View>}
    </KeyboardAvoidingView>
  </SafeAreaView>;
}
