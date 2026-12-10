"use client";
import Image from "next/image";

import {
  CSSProperties,
  FormEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import type { User } from "@supabase/supabase-js";

import AppearanceControls from "@/components/AppearanceControls";
import useAppearance from "@/hooks/useAppearance";
import { accentVariables, readableInk, readCloudTheme, type Appearance, type CloudTheme } from "@/lib/appearance";
import AuthPage from "@/components/AuthPage";
import LeetCodeCard, { type LeetCodeProblem, type NewLeetCodeProblem } from "@/components/LeetCodeCard";
import MemosPage, { type Memo } from "@/components/MemosPage";
import RecurringPlansPage, { RecurringTodayCard } from "@/components/RecurringPlans";
import type { AccentTone } from "@/components/PrimaryActionCard";
import ActionButton from "@/components/ActionButton";
import { occursOnDate, type NewRecurringPlan, type RecurringPlan, type RecurringPlanAdjustment, type RecurringPlanCompletion } from "@/lib/recurring-plans";
import { supabase } from "@/lib/supabase";
import useCurrentLocalDate from "@/hooks/useCurrentLocalDate";
import { parseProductAction } from "@/lib/product-actions";

type Language = "zh" | "en" | "es";

type Theme = CloudTheme;
type Preset = Exclude<Theme, "system">;

type Page =
  | "today"
  | "calendar"
  | "projects"
  | "projectDetail"
  | "tasks"
  | "recurring"
  | "memos"
  | "clipboard"
  | "trash"
  | "settings";

type CategoryName =
  | "study"
  | "work"
  | "project"
  | "health"
  | "life";

type TaskType = "multi_day" | "long_term";

type Task = {
  id: string;
  title: string;
  description: string;
  startDate: string;
  endDate: string | null;
  time: string;
  allDay: boolean;
  category: CategoryName;
  completed: boolean;
  completedAt: string | null;
  taskType: TaskType;
  projectId: string | null;
};

type Project = {
  id: string;
  title: string;
  description: string;
  startDate: string;
  endDate: string;
  category: CategoryName;
  completed: boolean;
  progress: number;
};

type ProjectContentItem = {
  id: string;
  projectId: string;
  itemType: "text" | "file";
  content: string;
  fileName: string;
  filePath: string;
  fileType: string;
  fileSize: number;
  createdAt: string;
};

type NewTask = Omit<Task, "id">;
type NewProject = Omit<Project, "id">;

type RealtimePayload = {
  eventType: "INSERT" | "UPDATE" | "DELETE";
  new: Record<string, unknown>;
  old: Record<string, unknown>;
};

const accentPalettes: Record<Preset, Record<string, string>> = {
  default: { "--accent": "#0f172a", "--accent-hover": "#1e293b", "--accent-soft": "rgba(15,23,42,.07)", "--accent-soft-hover": "rgba(15,23,42,.12)", "--accent-border": "rgba(15,23,42,.24)", "--accent-foreground": "#ffffff" },
  white: { "--accent": "#334155", "--accent-hover": "#1e293b", "--accent-soft": "rgba(51,65,85,.07)", "--accent-soft-hover": "rgba(51,65,85,.13)", "--accent-border": "rgba(51,65,85,.25)", "--accent-foreground": "#ffffff" },
  warm: { "--accent": "#c25f0a", "--accent-hover": "#9a4705", "--accent-soft": "rgba(194,95,10,.09)", "--accent-soft-hover": "rgba(194,95,10,.16)", "--accent-border": "rgba(194,95,10,.3)", "--accent-foreground": "#ffffff" },
  blue: { "--accent": "#2563eb", "--accent-hover": "#1d4ed8", "--accent-soft": "rgba(37,99,235,.08)", "--accent-soft-hover": "rgba(37,99,235,.15)", "--accent-border": "rgba(37,99,235,.3)", "--accent-foreground": "#ffffff" },
  purple: { "--accent": "#7c3aed", "--accent-hover": "#6d28d9", "--accent-soft": "rgba(124,58,237,.08)", "--accent-soft-hover": "rgba(124,58,237,.15)", "--accent-border": "rgba(124,58,237,.3)", "--accent-foreground": "#ffffff" },
  dark: { "--accent": "#e2e8f0", "--accent-hover": "#f8fafc", "--accent-soft": "rgba(226,232,240,.1)", "--accent-soft-hover": "rgba(226,232,240,.16)", "--accent-border": "rgba(226,232,240,.3)", "--accent-foreground": "#0f172a" },
};

const translations = {
  zh: {
    today: "今日",
    calendar: "日历",
    projects: "项目",
    allTasks: "所有任务",
    memos: "备忘录",
    recurringPlans: "周期计划",
    clipboard: "剪切板",
    trash: "回收站",
    restore: "恢复",
    permanentlyDelete: "永久删除",
    emptyTrash: "回收站为空",
    trashDescription: "删除的任务和项目会暂时保存在这里。",
    deletedItems: "已删除项目",
    taskType: "任务",
    projectType: "项目",
    settings: "设置",

    create: "新建",
    task: "任务",
    project: "项目",

    todaySubtitle: "把今天重要的事情处理掉。",
    todayTasks: "今日待办",
    ongoingProjects: "进行中的项目",
    todayProgress: "今日完成度",

    viewAll: "查看全部",
    viewProjects: "查看项目",

    unfinished: "个未完成",
    completed: "已完成",
    incomplete: "未完成",
    incompleteSection: "未完成",
    completedSection: "已完成",

    newTask: "新建任务",
    newProject: "新建项目",
    chooseCreateType: "你想创建什么？",

    taskDescription: "创建多天或长期的任务",
    projectDescription: "创建有开始和结束日期的长期项目",

    taskName: "任务名称",
    projectName: "项目名称",
    description: "描述",
    optional: "可选",

    multiDayTask: "多日任务",
    longTermTask: "长期任务",
    multiDayTaskDescription: "选择开始和结束日期；同一天即可作为普通单日任务",
    longTermTaskDescription: "没有结束日期，未完成时会自动出现在当天",

    date: "日期",
    startDate: "开始日期",
    endDate: "结束日期",
    time: "时间",
    allDay: "全天任务",

    category: "分类",
    belongProject: "所属项目",
    noProject: "不属于项目",
    subTasks: "子任务",
    noSubTasks: "还没有子任务",

    study: "学习",
    work: "工作",
    health: "健康",
    life: "生活",
    projectCategory: "项目",

    edit: "编辑",
    saveChanges: "保存修改",
    editTask: "编辑任务",
    editProject: "编辑项目",
    delete: "删除",
    cancel: "取消",
    createTask: "创建任务",
    createProject: "创建项目",

    schedule: "日程",
    longTermPlans: "长期计划",
    projectDetails: "项目详情",
    projectContent: "项目内容",
    addText: "添加文字",
    addAttachment: "添加附件",
    writeSomething: "写点什么...",
    noProjectContent: "还没有项目内容",
    textNote: "文字",
    attachment: "附件",
    openAttachment: "打开",
    downloadAttachment: "下载",
    uploading: "上传中...",
    saveText: "保存文字",
    backToProjects: "返回项目",

    everything: "全部",
    noTasks: "这里还没有任务",
    noTasksToday: "今天还没有任务",

    quickSpace: "快速空间",
    clipboardDescription: "随手粘贴一些临时需要保存的文字。",
    pasteHere: "在这里粘贴文字...",
    clear: "清空",
    copy: "复制",
    copied: "已复制",
    memosDescription: "快速保存你想随时查看的信息。",
    newMemo: "新建备忘录",
    newMemoDescription: "创建一条新的文字备忘录",
    noMemosHint: "创建第一条备忘录来保存重要信息。",
    memoTitle: "标题",
    memoContent: "内容",
    noMemos: "还没有备忘录",
    save: "保存",
    todaysLeetCode: "今日刷题",
    addProblem: "添加题目",
    viewProgress: "查看进度",
    problemNumber: "题号",
    title: "标题",
    difficulty: "难度",
    topic: "主题",
    plannedDate: "计划日期",
    easy: "简单",
    medium: "中等",
    hard: "困难",
    todayCompleted: "今日完成",
    weekCompleted: "本周完成",
    totalCompleted: "总完成",
    streak: "连续刷题",
    days: "天",
    topicBreakdown: "主题统计",
    noProblemsToday: "今天还没有安排题目",
    clipboardClearFailed: "清空失败，请检查网络后重试。",

    preferences: "偏好设置",
    language: "语言",
    appearance: "外观",
    background: "背景",

    defaultTheme: "默认",
    whiteTheme: "白色",
    warmTheme: "暖色",
    blueTheme: "蓝色",
    purpleTheme: "紫色",
    darkTheme: "深色",

    account: "账户",
    logout: "退出登录",
  },

  en: {
    today: "Today",
    calendar: "Calendar",
    projects: "Projects",
    allTasks: "All Tasks",
    memos: "Memos",
    recurringPlans: "Recurring Plans",
    clipboard: "Clipboard",
    trash: "Trash",
    restore: "Restore",
    permanentlyDelete: "Delete Permanently",
    emptyTrash: "Trash is empty",
    trashDescription: "Deleted tasks and projects are kept here temporarily.",
    deletedItems: "Deleted Items",
    taskType: "Task",
    projectType: "Project",
    settings: "Settings",

    create: "Create",
    task: "Task",
    project: "Project",

    todaySubtitle: "Focus on what matters today.",
    todayTasks: "Today's Tasks",
    ongoingProjects: "Ongoing Projects",
    todayProgress: "Today's Progress",

    viewAll: "View All",
    viewProjects: "View Projects",

    unfinished: "unfinished",
    completed: "Completed",
    incomplete: "Incomplete",
    incompleteSection: "Incomplete",
    completedSection: "Completed",

    newTask: "New Task",
    newProject: "New Project",
    chooseCreateType: "What would you like to create?",

    taskDescription: "Create a task for one day or multiple days",
    projectDescription: "Create a long-term project with a date range",

    taskName: "Task Name",
    projectName: "Project Name",
    description: "Description",
    optional: "Optional",

    multiDayTask: "Multi-day Task",
    longTermTask: "Long-term Task",
    multiDayTaskDescription: "Choose a start and end date; use the same date for a one-day task",
    longTermTaskDescription: "No end date. If unfinished, it automatically appears today",

    date: "Date",
    startDate: "Start Date",
    endDate: "End Date",
    time: "Time",
    allDay: "All-day Task",

    category: "Category",
    belongProject: "Project",
    noProject: "No Project",
    subTasks: "Subtasks",
    noSubTasks: "No subtasks yet",

    study: "Study",
    work: "Work",
    health: "Health",
    life: "Life",
    projectCategory: "Project",

    edit: "Edit",
    saveChanges: "Save Changes",
    editTask: "Edit Task",
    editProject: "Edit Project",
    delete: "Delete",
    cancel: "Cancel",
    createTask: "Create Task",
    createProject: "Create Project",

    schedule: "Schedule",
    longTermPlans: "Long-term Plans",
    projectDetails: "Project Details",
    projectContent: "Project Content",
    addText: "Add Text",
    addAttachment: "Add Attachment",
    writeSomething: "Write something...",
    noProjectContent: "No project content yet",
    textNote: "Text",
    attachment: "Attachment",
    openAttachment: "Open",
    downloadAttachment: "Download",
    uploading: "Uploading...",
    saveText: "Save Text",
    backToProjects: "Back to Projects",

    everything: "All",
    noTasks: "No tasks here yet",
    noTasksToday: "No tasks today",

    quickSpace: "Quick Space",
    clipboardDescription: "Paste temporary text here for quick access.",
    pasteHere: "Paste text here...",
    clear: "Clear",
    copy: "Copy",
    copied: "Copied",
    memosDescription: "Quickly save information you want to revisit anytime.",
    newMemo: "New Memo",
    newMemoDescription: "Create a new text memo",
    noMemosHint: "Create your first memo to save important information.",
    memoTitle: "Title",
    memoContent: "Content",
    noMemos: "No memos yet",
    save: "Save",
    todaysLeetCode: "Today's LeetCode",
    addProblem: "Add Problem",
    viewProgress: "View Progress",
    problemNumber: "Problem Number",
    title: "Title",
    difficulty: "Difficulty",
    topic: "Topic",
    plannedDate: "Planned Date",
    easy: "Easy",
    medium: "Medium",
    hard: "Hard",
    todayCompleted: "Completed Today",
    weekCompleted: "Completed This Week",
    totalCompleted: "Total Completed",
    streak: "Current Streak",
    days: "days",
    topicBreakdown: "Topic Breakdown",
    noProblemsToday: "No problems planned today",
    clipboardClearFailed: "Clear failed. Check your connection and try again.",

    preferences: "Preferences",
    language: "Language",
    appearance: "Appearance",
    background: "Background",

    defaultTheme: "Default",
    whiteTheme: "White",
    warmTheme: "Warm",
    blueTheme: "Blue",
    purpleTheme: "Purple",
    darkTheme: "Dark",

    account: "Account",
    logout: "Log Out",
  },

  es: {
    today: "Hoy",
    calendar: "Calendario",
    projects: "Proyectos",
    allTasks: "Todas las tareas",
    memos: "Notas",
    recurringPlans: "Planes recurrentes",
    clipboard: "Portapapeles",
    trash: "Papelera",
    restore: "Restaurar",
    permanentlyDelete: "Eliminar permanentemente",
    emptyTrash: "La papelera está vacía",
    trashDescription: "Las tareas y proyectos eliminados se guardan aquí temporalmente.",
    deletedItems: "Elementos eliminados",
    taskType: "Tarea",
    projectType: "Proyecto",
    settings: "Ajustes",

    create: "Crear",
    task: "Tarea",
    project: "Proyecto",

    todaySubtitle: "Concéntrate en lo importante de hoy.",
    todayTasks: "Tareas de hoy",
    ongoingProjects: "Proyectos en curso",
    todayProgress: "Progreso de hoy",

    viewAll: "Ver todo",
    viewProjects: "Ver proyectos",

    unfinished: "pendientes",
    completed: "Completado",
    incomplete: "Pendiente",
    incompleteSection: "Pendientes",
    completedSection: "Completadas",

    newTask: "Nueva tarea",
    newProject: "Nuevo proyecto",
    chooseCreateType: "¿Qué quieres crear?",

    taskDescription: "Crea una tarea para uno o varios días",
    projectDescription:
      "Crea un proyecto a largo plazo con fechas de inicio y fin",

    taskName: "Nombre de la tarea",
    projectName: "Nombre del proyecto",
    description: "Descripción",
    optional: "Opcional",

    multiDayTask: "Tarea de varios días",
    longTermTask: "Tarea a largo plazo",
    multiDayTaskDescription: "Elige fecha de inicio y fin; usa la misma fecha para una tarea de un día",
    longTermTaskDescription: "Sin fecha final. Si no se completa, aparece automáticamente hoy",

    date: "Fecha",
    startDate: "Fecha de inicio",
    endDate: "Fecha de finalización",
    time: "Hora",
    allDay: "Tarea de todo el día",

    category: "Categoría",
    belongProject: "Proyecto",
    noProject: "Sin proyecto",
    subTasks: "Subtareas",
    noSubTasks: "Todavía no hay subtareas",

    study: "Estudio",
    work: "Trabajo",
    health: "Salud",
    life: "Vida",
    projectCategory: "Proyecto",

    edit: "Editar",
    saveChanges: "Guardar cambios",
    editTask: "Editar tarea",
    editProject: "Editar proyecto",
    delete: "Eliminar",
    cancel: "Cancelar",
    createTask: "Crear tarea",
    createProject: "Crear proyecto",

    schedule: "Agenda",
    longTermPlans: "Planes a largo plazo",
    projectDetails: "Detalles del proyecto",
    projectContent: "Contenido del proyecto",
    addText: "Añadir texto",
    addAttachment: "Añadir archivo",
    writeSomething: "Escribe algo...",
    noProjectContent: "Todavía no hay contenido",
    textNote: "Texto",
    attachment: "Archivo",
    openAttachment: "Abrir",
    downloadAttachment: "Descargar",
    uploading: "Subiendo...",
    saveText: "Guardar texto",
    backToProjects: "Volver a proyectos",

    everything: "Todo",
    noTasks: "Todavía no hay tareas",
    noTasksToday: "No hay tareas para hoy",

    quickSpace: "Espacio rápido",
    clipboardDescription:
      "Pega aquí texto temporal para acceder rápidamente.",
    pasteHere: "Pega texto aquí...",
    clear: "Limpiar",
    copy: "Copiar",
    copied: "Copiado",
    memosDescription: "Guarda rápidamente información para consultarla cuando quieras.",
    newMemo: "Nueva nota",
    newMemoDescription: "Crea una nueva nota de texto",
    noMemosHint: "Crea tu primera nota para guardar información importante.",
    memoTitle: "Título",
    memoContent: "Contenido",
    noMemos: "Todavía no hay notas",
    save: "Guardar",
    todaysLeetCode: "LeetCode de hoy",
    addProblem: "Añadir problema",
    viewProgress: "Ver progreso",
    problemNumber: "Número del problema",
    title: "Título",
    difficulty: "Dificultad",
    topic: "Tema",
    plannedDate: "Fecha prevista",
    easy: "Fácil",
    medium: "Medio",
    hard: "Difícil",
    todayCompleted: "Completados hoy",
    weekCompleted: "Completados esta semana",
    totalCompleted: "Total completados",
    streak: "Racha actual",
    days: "días",
    topicBreakdown: "Desglose por tema",
    noProblemsToday: "No hay problemas previstos para hoy",
    clipboardClearFailed: "No se pudo limpiar. Comprueba la conexión e inténtalo de nuevo.",

    preferences: "Preferencias",
    language: "Idioma",
    appearance: "Apariencia",
    background: "Fondo",

    defaultTheme: "Predeterminado",
    whiteTheme: "Blanco",
    warmTheme: "Cálido",
    blueTheme: "Azul",
    purpleTheme: "Morado",
    darkTheme: "Oscuro",

    account: "Cuenta",
    logout: "Cerrar sesión",
  },
} as const;

const categoryStyles: Record<
  CategoryName,
  {
    bg: string;
    text: string;
  }
> = {
  study: {
    bg: "bg-blue-100",
    text: "text-blue-700",
  },
  work: {
    bg: "bg-orange-100",
    text: "text-orange-700",
  },
  project: {
    bg: "bg-purple-100",
    text: "text-purple-700",
  },
  health: {
    bg: "bg-green-100",
    text: "text-green-700",
  },
  life: {
    bg: "bg-yellow-100",
    text: "text-yellow-700",
  },
};

export default function Home() {
  const currentDate = useCurrentLocalDate();
  const [user, setUser] = useState<User | null>(null);
  const { appearance, updateAppearance, systemDark } = useAppearance(user?.id);
  const moreDialog = useRef<HTMLDialogElement>(null);
  const pendingTaskToggles = useRef(new Set<string>());
  const [authLoading, setAuthLoading] =
    useState(true);

  const [page, setPage] =
    useState<Page>("today");

  const [language, setLanguage] =
    useState<Language>("zh");

  const [theme, setTheme] =
    useState<Theme>("default");

  const [tasks, setTasks] =
    useState<Task[]>([]);

  const [projects, setProjects] =
    useState<Project[]>([]);

  const [trashedTasks, setTrashedTasks] =
    useState<Task[]>([]);

  const [trashedProjects, setTrashedProjects] =
    useState<Project[]>([]);

  const [clipboardText, setClipboardText] =
    useState("");

  const [memos, setMemos] = useState<Memo[]>([]);
  const [leetcodeProblems, setLeetcodeProblems] = useState<LeetCodeProblem[]>([]);
  const [recurringPlans, setRecurringPlans] = useState<RecurringPlan[]>([]);
  const [recurringCompletions, setRecurringCompletions] = useState<RecurringPlanCompletion[]>([]);
  const [recurringAdjustments, setRecurringAdjustments] = useState<RecurringPlanAdjustment[]>([]);

  const [cloudDataReady, setCloudDataReady] =
    useState(false);

  const clipboardSaveTimer =
    useRef<ReturnType<typeof setTimeout> | null>(null);
  const clipboardVersion = useRef("");
  const skipNextClipboardSave = useRef(false);

  const [createOpen, setCreateOpen] =
    useState(false);

  const [createType, setCreateType] =
    useState<"choose" | "task" | "project">(
      "choose"
    );

  const [editingTask, setEditingTask] =
    useState<Task | null>(null);

  const [editingProject, setEditingProject] =
    useState<Project | null>(null);

  const [selectedProjectId, setSelectedProjectId] =
    useState<string | null>(null);

  const [mobileMoreOpen, setMobileMoreOpen] =
    useState(false);

  const t = translations[language];

  useEffect(() => {
    function openShortcut() {
      if (!user) return;
      const url = new URL(window.location.href);
      const action = parseProductAction(url.searchParams.get("open"));
      if (!action) return;
      if (action === "new-task") {
        setCreateType("task");
        setCreateOpen(true);
      }
      if (action === "new-memo") setPage("memos");
      if (action === "recurring" || action === "clipboard") setPage(action);
      if (action === "today" || action === "leetcode") {
        setPage("today");
        if (action === "leetcode") requestAnimationFrame(() => document.getElementById("leetcode-today")?.scrollIntoView());
      }
      url.searchParams.delete("open");
      window.history.replaceState(window.history.state, "", url);
    }
    openShortcut();
    window.addEventListener("popstate", openShortcut);
    return () => window.removeEventListener("popstate", openShortcut);
  }, [user]);

  useEffect(() => {
    const loadUser = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      setUser(user);
      setAuthLoading(false);
    };

    loadUser();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        setUser(session?.user ?? null);
        setAuthLoading(false);
      }
    );

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!user) {
      // Reset all account-scoped state immediately when the auth session ends.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setTasks([]);
      setProjects([]);
      setTrashedTasks([]);
      setTrashedProjects([]);
      setClipboardText("");
      setMemos([]);
      setLeetcodeProblems([]);
      setRecurringPlans([]);
      setRecurringCompletions([]);
      setRecurringAdjustments([]);
      setLanguage("zh");
      setTheme("default");
      setCloudDataReady(false);
      return;
    }

    let cancelled = false;

    const loadData = async () => {
      setCloudDataReady(false);

      const [
        tasksResult,
        projectsResult,
        preferencesResult,
        clipboardResult,
        memosResult,
        leetcodeResult,
        recurringPlansResult,
        recurringCompletionsResult,
        recurringAdjustmentsResult,
      ] = await Promise.all([
        supabase
          .from("tasks")
          .select("*")
          .order("created_at", { ascending: false }),

        supabase
          .from("projects")
          .select("*")
          .order("created_at", { ascending: false }),

        supabase
          .from("user_preferences")
          .select("*")
          .eq("user_id", user.id)
          .maybeSingle(),

        supabase
          .from("clipboards")
          .select("*")
          .eq("user_id", user.id)
          .maybeSingle(),

        supabase
          .from("memos")
          .select("*")
          .eq("user_id", user.id)
          .order("updated_at", { ascending: false }),

        supabase
          .from("leetcode_problems")
          .select("*")
          .eq("user_id", user.id)
          .order("planned_date", { ascending: true })
          .order("created_at", { ascending: true }),

        supabase.from("recurring_plans").select("*").eq("user_id", user.id).order("created_at", { ascending: false }),
        supabase.from("recurring_plan_completions").select("*").eq("user_id", user.id).order("occurrence_date", { ascending: false }),
        supabase.from("recurring_plan_adjustments").select("*").eq("user_id", user.id).order("effective_date", { ascending: true }),
      ]);

      if (cancelled) return;

      if (tasksResult.error) {
        console.error("Failed to load tasks:", tasksResult.error);
      } else {
        const mappedTasks = (tasksResult.data ?? []).map((task) => ({
          id: task.id,
          title: task.title,
          description: task.description ?? "",
          startDate: task.start_date,
          endDate: task.end_date,
          time: task.time ?? "",
          allDay: task.all_day ?? false,
          category: task.category as CategoryName,
          completed: task.completed ?? false,
          completedAt: task.completed_at ?? null,
          taskType: (task.task_type ?? "multi_day") as TaskType,
          projectId: task.project_id ?? null,
          deletedAt: task.deleted_at ?? null,
        }));

        setTasks(
          mappedTasks
            .filter((task) => !task.deletedAt)
        );

        setTrashedTasks(
          mappedTasks
            .filter((task) => !!task.deletedAt)
        );
      }

      if (projectsResult.error) {
        console.error("Failed to load projects:", projectsResult.error);
      } else {
        const mappedProjects = (projectsResult.data ?? []).map((project) => ({
          id: project.id,
          title: project.title,
          description: project.description ?? "",
          startDate: project.start_date,
          endDate: project.end_date,
          category: project.category as CategoryName,
          completed: project.completed ?? false,
          progress: project.progress ?? 0,
          deletedAt: project.deleted_at ?? null,
        }));

        setProjects(
          mappedProjects
            .filter((project) => !project.deletedAt)
        );

        setTrashedProjects(
          mappedProjects
            .filter((project) => !!project.deletedAt)
        );
      }

      if (preferencesResult.error) {
        console.error(
          "Failed to load preferences:",
          preferencesResult.error
        );
      } else if (preferencesResult.data) {
        setLanguage(
          (preferencesResult.data.language ?? "zh") as Language
        );
        setTheme(
          readCloudTheme(preferencesResult.data.theme)
        );
      } else {
        const { error } = await supabase
          .from("user_preferences")
          .insert({
            user_id: user.id,
            language: "zh",
            theme: "default",
          });

        if (error) {
          console.error(
            "Failed to create preferences:",
            error
          );
        }
      }

      if (clipboardResult.error) {
        console.error(
          "Failed to load clipboard:",
          clipboardResult.error
        );
      } else if (clipboardResult.data) {
        clipboardVersion.current = clipboardResult.data.updated_at ?? "";
        setClipboardText(
          clipboardResult.data.content ?? ""
        );
      } else {
        const { error } = await supabase
          .from("clipboards")
          .insert({
            user_id: user.id,
            content: "",
          });

        if (error) {
          console.error(
            "Failed to create clipboard:",
            error
          );
        }
      }

      if (memosResult.error) {
        console.error("Failed to load memos:", memosResult.error);
      } else {
        setMemos((memosResult.data ?? []).map(mapMemoRow));
      }

      if (leetcodeResult.error) {
        console.error("Failed to load LeetCode problems:", leetcodeResult.error);
      } else {
        setLeetcodeProblems((leetcodeResult.data ?? []).map(mapLeetCodeRow));
      }

      if (recurringPlansResult.error) console.error("Failed to load recurring plans:", recurringPlansResult.error);
      else setRecurringPlans((recurringPlansResult.data ?? []).map(mapRecurringPlanRow));
      if (recurringCompletionsResult.error) console.error("Failed to load recurring completions:", recurringCompletionsResult.error);
      else setRecurringCompletions((recurringCompletionsResult.data ?? []).map(mapRecurringCompletionRow));
      if (recurringAdjustmentsResult.error) console.error("Failed to load recurring adjustments:", recurringAdjustmentsResult.error);
      else setRecurringAdjustments((recurringAdjustmentsResult.data ?? []).map(mapRecurringAdjustmentRow));

      if (!cancelled) {
        setCloudDataReady(true);
      }
    };

    loadData();

    return () => {
      cancelled = true;
    };
  }, [user]);

  useEffect(() => {
    if (!user || !cloudDataReady) {
      return;
    }

    if (skipNextClipboardSave.current) {
      skipNextClipboardSave.current = false;
      return;
    }

    if (clipboardSaveTimer.current) {
      clearTimeout(clipboardSaveTimer.current);
    }

    clipboardSaveTimer.current = setTimeout(async () => {
      const writeVersion = new Date().toISOString();
      clipboardVersion.current = writeVersion;
      const { error } = await supabase
        .from("clipboards")
        .update({ content: clipboardText, updated_at: writeVersion })
        .eq("user_id", user.id)
        .lte("updated_at", writeVersion);

      if (error) {
        console.error(
          "Failed to save clipboard:",
          error
        );
      }
    }, 500);

    return () => {
      if (clipboardSaveTimer.current) {
        clearTimeout(clipboardSaveTimer.current);
      }
    };
  }, [clipboardText, user, cloudDataReady]);

  const changeLanguage = async (
    nextLanguage: Language
  ) => {
    setLanguage(nextLanguage);

    if (!user) return;

    const { error } = await supabase
      .from("user_preferences")
      .upsert(
        {
          user_id: user.id,
          language: nextLanguage,
          theme,
          updated_at: new Date().toISOString(),
        },
        {
          onConflict: "user_id",
        }
      );

    if (error) {
      console.error(
        "Failed to save language:",
        error
      );
    }
  };

  const changeTheme = async (
    nextTheme: Theme
  ) => {
    setTheme(nextTheme);

    if (!user) return;

    const { error } = await supabase
      .from("user_preferences")
      .upsert(
        {
          user_id: user.id,
          language,
          theme: nextTheme,
          updated_at: new Date().toISOString(),
        },
        {
          onConflict: "user_id",
        }
      );

    if (error) {
      console.error(
        "Failed to save theme:",
        error
      );
    }
  };


  useEffect(() => {
    if (!user || !cloudDataReady) {
      return;
    }

    const mapTask = (row: Record<string, unknown>): Task => ({
      id: String(row.id),
      title: String(row.title ?? ""),
      description: String(row.description ?? ""),
      startDate: String(row.start_date ?? ""),
      endDate: row.end_date ? String(row.end_date) : null,
      time: String(row.time ?? ""),
      allDay: Boolean(row.all_day),
      category: row.category as CategoryName,
      completed: Boolean(row.completed),
      completedAt: row.completed_at ? String(row.completed_at) : null,
      taskType: (row.task_type ?? "multi_day") as TaskType,
      projectId: row.project_id ? String(row.project_id) : null,
    });

    const mapProject = (row: Record<string, unknown>): Project => ({
      id: String(row.id),
      title: String(row.title ?? ""),
      description: String(row.description ?? ""),
      startDate: String(row.start_date ?? ""),
      endDate: String(row.end_date ?? ""),
      category: row.category as CategoryName,
      completed: Boolean(row.completed),
      progress: Number(row.progress ?? 0),
    });

    const handleTaskChange = (payload: RealtimePayload) => {
      const row = payload.new;
      const task = mapTask(row);
      const deleted = Boolean(row.deleted_at);

      if (deleted) {
        setTasks((current) =>
          current.filter((item) => item.id !== task.id)
        );
        setTrashedTasks((current) => [
          task,
          ...current.filter((item) => item.id !== task.id),
        ]);
      } else {
        setTrashedTasks((current) =>
          current.filter((item) => item.id !== task.id)
        );
        setTasks((current) =>
          current.some((item) => item.id === task.id)
            ? current.map((item) => item.id === task.id ? task : item)
            : [task, ...current]
        );
      }
    };

    const handleProjectChange = (payload: RealtimePayload) => {
      const row = payload.new;
      const project = mapProject(row);
      const deleted = Boolean(row.deleted_at);

      if (deleted) {
        setProjects((current) =>
          current.filter((item) => item.id !== project.id)
        );
        setTrashedProjects((current) => [
          project,
          ...current.filter((item) => item.id !== project.id),
        ]);
      } else {
        setTrashedProjects((current) =>
          current.filter((item) => item.id !== project.id)
        );
        setProjects((current) => [
          project,
          ...current.filter((item) => item.id !== project.id),
        ]);
      }
    };

    const handleClipboardChange = (payload: RealtimePayload) => {
      const row = payload.new;
      const incomingVersion = String(row.updated_at ?? "");
      if (incomingVersion && incomingVersion < clipboardVersion.current) return;
      clipboardVersion.current = incomingVersion;
      setClipboardText(String(row.content ?? ""));
    };

    const handleMemoChange = (payload: RealtimePayload) => {
      const row = (payload.new?.id ? payload.new : payload.old) as Record<string, unknown>;
      const id = String(row.id);
      if (payload.eventType === "DELETE") {
        setMemos((current) => current.filter((memo) => memo.id !== id));
        return;
      }
      const memo = mapMemoRow(row);
      setMemos((current) => [memo, ...current.filter((item) => item.id !== memo.id)].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)));
    };

    const handleLeetCodeChange = (payload: RealtimePayload) => {
      const row = (payload.new?.id ? payload.new : payload.old) as Record<string, unknown>;
      const id = String(row.id);
      if (payload.eventType === "DELETE") {
        setLeetcodeProblems((current) => current.filter((problem) => problem.id !== id));
        return;
      }
      const problem = mapLeetCodeRow(row);
      setLeetcodeProblems((current) => [problem, ...current.filter((item) => item.id !== problem.id)]);
    };

    const handleRecurringPlanChange = (payload: RealtimePayload) => {
      const plan = mapRecurringPlanRow(payload.new);
      setRecurringPlans((current) => [plan, ...current.filter((item) => item.id !== plan.id)]);
    };

    const handleRecurringCompletionChange = (payload: RealtimePayload) => {
      const completion = mapRecurringCompletionRow(payload.new);
      setRecurringCompletions((current) => [completion, ...current.filter((item) => item.id !== completion.id)]);
    };

    const handleRecurringAdjustmentChange = (payload: RealtimePayload) => {
      const adjustment = mapRecurringAdjustmentRow(payload.new);
      setRecurringAdjustments((current) => [adjustment, ...current.filter((item) => item.id !== adjustment.id)]);
    };

    const handlePreferencesChange = (payload: RealtimePayload) => {
      const row = payload.new;

      if (row.language) {
        setLanguage(row.language as Language);
      }

      if (row.theme) {
        setTheme(readCloudTheme(row.theme));
      }
    };

    const channel = supabase
      .channel(`memoflow-sync-${user.id}`)

      // Task INSERT / UPDATE only.
      // DELETE cannot be combined with a column filter in Postgres Changes.
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "tasks",
          filter: `user_id=eq.${user.id}`,
        },
        handleTaskChange
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "tasks",
          filter: `user_id=eq.${user.id}`,
        },
        handleTaskChange
      )

      // Project INSERT / UPDATE
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "projects",
          filter: `user_id=eq.${user.id}`,
        },
        handleProjectChange
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "projects",
          filter: `user_id=eq.${user.id}`,
        },
        handleProjectChange
      )

      // Clipboard INSERT / UPDATE
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "clipboards",
          filter: `user_id=eq.${user.id}`,
        },
        handleClipboardChange
      )

      .on("postgres_changes", { event: "INSERT", schema: "public", table: "memos", filter: `user_id=eq.${user.id}` }, handleMemoChange)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "memos", filter: `user_id=eq.${user.id}` }, handleMemoChange)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "leetcode_problems", filter: `user_id=eq.${user.id}` }, handleLeetCodeChange)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "leetcode_problems", filter: `user_id=eq.${user.id}` }, handleLeetCodeChange)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "recurring_plans", filter: `user_id=eq.${user.id}` }, handleRecurringPlanChange)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "recurring_plans", filter: `user_id=eq.${user.id}` }, handleRecurringPlanChange)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "recurring_plan_completions", filter: `user_id=eq.${user.id}` }, handleRecurringCompletionChange)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "recurring_plan_adjustments", filter: `user_id=eq.${user.id}` }, handleRecurringAdjustmentChange)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "clipboards",
          filter: `user_id=eq.${user.id}`,
        },
        handleClipboardChange
      )

      // Preferences INSERT / UPDATE
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "user_preferences",
          filter: `user_id=eq.${user.id}`,
        },
        handlePreferencesChange
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "user_preferences",
          filter: `user_id=eq.${user.id}`,
        },
        handlePreferencesChange
      )
      .subscribe((status, err) => {
        if (status === "CHANNEL_ERROR") {
          console.warn(
            "FlexFlow realtime unavailable. Cloud saving still works.",
            err
          );
        }
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user, cloudDataReady]);

  const isDark = appearance.mode === "system" ? systemDark : appearance.mode === "preset" ? theme === "dark" || (theme === "system" && systemDark) : appearance.mode === "dark";
  const effectiveTheme = isDark ? "dark" : theme === "dark" || theme === "system" ? "default" : theme;
  const backgrounds: Record<Preset, string> = {
    default: "#f6f7fb", white: "#ffffff", warm: "#f8f2e8",
    blue: "#edf4ff", purple: "#f3efff", dark: "#020617",
  };
  const accentTone = effectiveTheme === "warm" ? "amber" : effectiveTheme === "blue" ? "blue" : effectiveTheme === "purple" ? "violet" : "slate";
  const background = appearance.background || backgrounds[effectiveTheme];
  const palette = accentPalettes[effectiveTheme];

  const todayTasks = useMemo(() => {
    return tasks.filter((task) => {
      // A task completed today remains in Today's list so that
      // Today's progress can correctly show values such as 1/3.
      // Tasks completed on an earlier day do not carry into today.
      if (task.taskType === "long_term") {
        if (task.completed) {
          return task.completedAt === currentDate;
        }

        return task.startDate <= currentDate;
      }

      const scheduledToday =
        task.startDate <= currentDate &&
        !!task.endDate &&
        task.endDate >= currentDate;

      if (!scheduledToday) {
        return false;
      }

      if (task.completed) {
        return task.completedAt === currentDate;
      }

      return true;
    });
  }, [tasks, currentDate]);

  const clearClipboard = async () => {
    if (!user) return;
    const previousText = clipboardText;
    if (clipboardSaveTimer.current) {
      clearTimeout(clipboardSaveTimer.current);
      clipboardSaveTimer.current = null;
    }
    skipNextClipboardSave.current = clipboardText !== "";
    const writeVersion = new Date().toISOString();
    clipboardVersion.current = writeVersion;
    setClipboardText("");

    const { error } = await supabase
      .from("clipboards")
      .update({ content: "", updated_at: writeVersion })
      .eq("user_id", user.id)
      .lte("updated_at", writeVersion);

    if (error) {
      console.error("Failed to clear clipboard:", error);
      clipboardVersion.current = "";
      skipNextClipboardSave.current = true;
      setClipboardText(previousText);
      alert(t.clipboardClearFailed);
    }
  };

  const createMemo = async (title: string, content: string) => {
    if (!user) return false;
    const { data, error } = await supabase.from("memos").insert({ user_id: user.id, title, content }).select().single();
    if (error) { console.error("Failed to create memo:", error); alert(error.message); return false; }
    const memo = mapMemoRow(data);
    setMemos((current) => [memo, ...current.filter((item) => item.id !== memo.id)]);
    return true;
  };

  const updateMemo = async (id: string, title: string, content: string) => {
    if (!user) return false;
    const updatedAt = new Date().toISOString();
    const { data, error } = await supabase.from("memos").update({ title, content, updated_at: updatedAt }).eq("id", id).eq("user_id", user.id).select().single();
    if (error) { console.error("Failed to update memo:", error); alert(error.message); return false; }
    const memo = mapMemoRow(data);
    setMemos((current) => [memo, ...current.filter((item) => item.id !== id)]);
    return true;
  };

  const deleteMemo = async (id: string) => {
    if (!user) return;
    const { error } = await supabase.from("memos").delete().eq("id", id).eq("user_id", user.id);
    if (error) { console.error("Failed to delete memo:", error); alert(error.message); return; }
    setMemos((current) => current.filter((memo) => memo.id !== id));
  };

  const createLeetCodeProblem = async (problem: NewLeetCodeProblem) => {
    if (!user) return false;
    const { data, error } = await supabase.from("leetcode_problems").insert({
      user_id: user.id,
      problem_number: problem.problemNumber,
      title: problem.title,
      difficulty: problem.difficulty,
      topic: problem.topic,
      planned_date: problem.plannedDate,
    }).select().single();
    if (error) { console.error("Failed to create LeetCode problem:", error); alert(error.message); return false; }
    const created = mapLeetCodeRow(data);
    setLeetcodeProblems((current) => [created, ...current.filter((item) => item.id !== created.id)]);
    return true;
  };

  const importLeetCodeProblems = async (problemsToImport: NewLeetCodeProblem[]) => {
    if (!user || problemsToImport.length === 0) return false;
    const { data, error } = await supabase.from("leetcode_problems").insert(
      problemsToImport.map((problem) => ({
        user_id: user.id,
        problem_number: problem.problemNumber,
        title: problem.title,
        difficulty: problem.difficulty,
        topic: problem.topic,
        planned_date: problem.plannedDate,
      })),
    ).select();
    if (error) { console.error("Failed to import LeetCode plan:", error); alert(error.message); return false; }
    const imported = (data ?? []).map(mapLeetCodeRow);
    setLeetcodeProblems((current) => [...imported, ...current.filter((item) => !imported.some((created) => created.id === item.id))]);
    return true;
  };

  const updateLeetCodeProblem = async (id: string, problem: NewLeetCodeProblem) => {
    if (!user) return false;
    const { data, error } = await supabase.from("leetcode_problems").update({
      problem_number: problem.problemNumber,
      title: problem.title,
      difficulty: problem.difficulty,
      topic: problem.topic,
      planned_date: problem.plannedDate,
      updated_at: new Date().toISOString(),
    }).eq("id", id).eq("user_id", user.id).select().single();
    if (error) { console.error("Failed to update LeetCode problem:", error); alert(error.message); return false; }
    const updated = mapLeetCodeRow(data);
    setLeetcodeProblems((current) => current.map((item) => item.id === id ? updated : item));
    return true;
  };

  const deleteLeetCodeProblem = async (id: string) => {
    if (!user) return;
    const { error } = await supabase.from("leetcode_problems").delete().eq("id", id).eq("user_id", user.id);
    if (error) { console.error("Failed to delete LeetCode problem:", error); alert(error.message); return; }
    setLeetcodeProblems((current) => current.filter((problem) => problem.id !== id));
  };

  const toggleLeetCodeProblem = async (problem: LeetCodeProblem) => {
    if (!user) return;
    const completed = !problem.completed;
    const completedAt = completed ? new Date().toISOString() : null;
    const { error } = await supabase.from("leetcode_problems").update({ completed, completed_at: completedAt, updated_at: new Date().toISOString() }).eq("id", problem.id).eq("user_id", user.id);
    if (error) { console.error("Failed to update LeetCode problem:", error); alert(error.message); return; }
    setLeetcodeProblems((current) => current.map((item) => item.id === problem.id ? { ...item, completed, completedAt } : item));
  };

  const recurringPlanFields = (plan: NewRecurringPlan) => ({ title: plan.title, description: plan.description, category: plan.category, start_date: plan.startDate, recurrence_type: plan.recurrenceType, interval_value: plan.intervalValue, weekdays: plan.weekdays, day_of_month: plan.dayOfMonth, end_date: plan.endDate, active: plan.active });
  const createRecurringPlan = async (plan: NewRecurringPlan) => {
    if (!user) return false;
    const { data, error } = await supabase.from("recurring_plans").insert({ user_id: user.id, ...recurringPlanFields(plan) }).select().single();
    if (error) { console.error("Failed to create recurring plan:", error); alert(error.message); return false; }
    const created = mapRecurringPlanRow(data); setRecurringPlans((current) => [created, ...current.filter((item) => item.id !== created.id)]); return true;
  };
  const updateRecurringPlan = async (id: string, plan: NewRecurringPlan) => {
    if (!user) return false;
    const { data, error } = await supabase.from("recurring_plans").update({ ...recurringPlanFields(plan), updated_at: new Date().toISOString() }).eq("id", id).eq("user_id", user.id).select().single();
    if (error) { console.error("Failed to update recurring plan:", error); alert(error.message); return false; }
    const updated = mapRecurringPlanRow(data); setRecurringPlans((current) => current.map((item) => item.id === id ? updated : item)); return true;
  };
  const toggleRecurringPlanActive = async (plan: RecurringPlan) => { await updateRecurringPlan(plan.id, { ...plan, active: !plan.active }); };
  const deleteRecurringPlan = async (id: string) => {
    if (!user) return; const { error } = await supabase.from("recurring_plans").delete().eq("id", id).eq("user_id", user.id);
    if (error) { console.error("Failed to delete recurring plan:", error); alert(error.message); return; }
    setRecurringPlans((current) => current.filter((item) => item.id !== id)); setRecurringCompletions((current) => current.filter((item) => item.planId !== id)); setRecurringAdjustments((current) => current.filter((item) => item.planId !== id));
  };
  const toggleRecurringOccurrence = async (plan: RecurringPlan, date: string) => {
    if (!user) return; const existing = recurringCompletions.find((item) => item.planId === plan.id && item.occurrenceDate === date);
    if (existing) { const { error } = await supabase.from("recurring_plan_completions").delete().eq("id", existing.id).eq("user_id", user.id); if (error) { alert(error.message); return; } setRecurringCompletions((current) => current.filter((item) => item.id !== existing.id)); return; }
    const { data, error } = await supabase.from("recurring_plan_completions").insert({ user_id: user.id, plan_id: plan.id, occurrence_date: date }).select().single();
    if (error) { alert(error.message); return; } const created = mapRecurringCompletionRow(data); setRecurringCompletions((current) => [created, ...current.filter((item) => item.id !== created.id)]);
  };
  const delayRecurringPlan = async (plan: RecurringPlan, date: string) => {
    if (!user || plan.recurrenceType !== "interval_days") return false;
    const planAdjustments = recurringAdjustments.filter((item) => item.planId === plan.id);
    if (!occursOnDate(plan, date, planAdjustments)) return false;
    const alreadyCompleted = recurringCompletions.some((item) => item.planId === plan.id && item.occurrenceDate === date);
    if (alreadyCompleted) return false;
    const { data, error } = await supabase.from("recurring_plan_adjustments").insert({
      user_id: user.id,
      plan_id: plan.id,
      effective_date: date,
      shift_days: 1,
    }).select().single();
    if (error) { console.error("Failed to delay recurring plan:", error); alert(error.message); return false; }
    const created = mapRecurringAdjustmentRow(data);
    setRecurringAdjustments((current) => [created, ...current.filter((item) => item.id !== created.id)]);
    return true;
  };

  const openCreate = () => {
    setCreateType("choose");
    setCreateOpen(true);
  };

  const closeCreate = () => {
    setCreateOpen(false);
    setCreateType("choose");
  };

  const openProjectDetail = (project: Project) => {
    setSelectedProjectId(project.id);
    setPage("projectDetail");
  };

  const selectedProject =
    selectedProjectId
      ? projects.find(
          (project) => project.id === selectedProjectId
        ) ?? null
      : null;

  const toggleTask = async (id: string) => {
    if (!user) return;

    const task = tasks.find((item) => item.id === id);
    if (!task) return;

    const pending = pendingTaskToggles.current;
    const requestKey = `${user.id}:${id}`;
    if (pending.has(requestKey)) return;
    pending.add(requestKey);
    const completed = !task.completed;
    const completedAt = completed ? currentDate : null;
    setTasks((current) => current.map((item) => item.id === id ? { ...item, completed, completedAt } : item));

    try {
      const { error } = await supabase.from("tasks")
        .update({ completed, completed_at: completedAt, updated_at: new Date().toISOString() })
        .eq("id", id)
        .eq("user_id", user.id);
      if (error) throw error;
    } catch (error) {
      console.error("Failed to update task:", error);
      setTasks((current) => current.map((item) => item.id === id && item.completed === completed && item.completedAt === completedAt
        ? { ...item, completed: task.completed, completedAt: task.completedAt }
        : item));
    } finally {
      pending.delete(requestKey);
    }
  };

  const toggleProject = async (id: string) => {
    if (!user) return;

    const project = projects.find((item) => item.id === id);
    if (!project) return;

    const completed = !project.completed;
    const progress = completed ? 100 : 0;

    const { error } = await supabase
      .from("projects")
      .update({
        completed,
        progress,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .eq("user_id", user.id);

    if (error) {
      console.error("Failed to update project:", error);
      return;
    }

    setProjects((current) =>
      current.map((item) =>
        item.id === id ? { ...item, completed, progress } : item
      )
    );
  };

  const updateTask = async (
    id: string,
    changes: NewTask
  ) => {
    if (!user) return;

    const { error } = await supabase
      .from("tasks")
      .update({
        title: changes.title,
        description: changes.description,
        start_date: changes.startDate,
        end_date:
          changes.taskType === "long_term"
            ? null
            : changes.endDate,
        time: changes.time || null,
        all_day: changes.allDay,
        category: changes.category,
        completed: changes.completed,
        completed_at: changes.completedAt,
        task_type: changes.taskType,
        project_id: changes.projectId,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .eq("user_id", user.id);

    if (error) {
      console.error("Failed to update task:", error);
      return;
    }

    setTasks((current) =>
      current.map((item) =>
        item.id === id
          ? {
              ...item,
              ...changes,
            }
          : item
      )
    );

    setEditingTask(null);
  };

  const updateProject = async (
    id: string,
    changes: NewProject
  ) => {
    if (!user) return;

    const { error } = await supabase
      .from("projects")
      .update({
        title: changes.title,
        description: changes.description,
        start_date: changes.startDate,
        end_date: changes.endDate,
        category: changes.category,
        completed: changes.completed,
        progress: changes.progress,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .eq("user_id", user.id);

    if (error) {
      console.error("Failed to update project:", error);
      return;
    }

    setProjects((current) =>
      current.map((item) =>
        item.id === id
          ? {
              ...item,
              ...changes,
            }
          : item
      )
    );

    setEditingProject(null);
  };

  const deleteTask = async (id: string) => {
    if (!user) return;

    const task = tasks.find((item) => item.id === id);
    if (!task) return;

    const { error } = await supabase
      .from("tasks")
      .update({
        deleted_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .eq("user_id", user.id);

    if (error) {
      console.error("Failed to move task to trash:", error);
      return;
    }

    setTasks((current) =>
      current.filter((item) => item.id !== id)
    );
    setTrashedTasks((current) => [task, ...current]);
  };

  const deleteProject = async (id: string) => {
    if (!user) return;

    const project = projects.find((item) => item.id === id);
    if (!project) return;

    const { error } = await supabase
      .from("projects")
      .update({
        deleted_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .eq("user_id", user.id);

    if (error) {
      console.error("Failed to move project to trash:", error);
      return;
    }

    setProjects((current) =>
      current.filter((item) => item.id !== id)
    );
    setTrashedProjects((current) => [project, ...current]);
  };

  const restoreTask = async (id: string) => {
    if (!user) return;

    const task = trashedTasks.find((item) => item.id === id);
    if (!task) return;

    const { error } = await supabase
      .from("tasks")
      .update({
        deleted_at: null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .eq("user_id", user.id);

    if (error) {
      console.error("Failed to restore task:", error);
      return;
    }

    setTrashedTasks((current) =>
      current.filter((item) => item.id !== id)
    );
    setTasks((current) => [task, ...current]);
  };

  const restoreProject = async (id: string) => {
    if (!user) return;

    const project = trashedProjects.find((item) => item.id === id);
    if (!project) return;

    const { error } = await supabase
      .from("projects")
      .update({
        deleted_at: null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .eq("user_id", user.id);

    if (error) {
      console.error("Failed to restore project:", error);
      return;
    }

    setTrashedProjects((current) =>
      current.filter((item) => item.id !== id)
    );
    setProjects((current) => [project, ...current]);
  };

  const permanentlyDeleteTask = async (id: string) => {
    if (!user) return;

    const { data, error } = await supabase.rpc(
      "delete_own_task",
      {
        p_task_id: id,
      }
    );

    if (error) {
      console.error("Failed to permanently delete task:", error);
      alert(`Delete failed: ${error.message}`);
      return;
    }

    if (!data) {
      alert("永久删除失败：没有找到属于当前账号的这条任务。");
      return;
    }

    setTrashedTasks((current) =>
      current.filter((item) => item.id !== id)
    );
  };

  const permanentlyDeleteProject = async (id: string) => {
    if (!user) return;

    const { data, error } = await supabase.rpc(
      "delete_own_project",
      {
        p_project_id: id,
      }
    );

    if (error) {
      console.error("Failed to permanently delete project:", error);
      alert(`Delete failed: ${error.message}`);
      return;
    }

    if (!data) {
      alert("永久删除失败：没有找到属于当前账号的这个项目。");
      return;
    }

    setTrashedProjects((current) =>
      current.filter((item) => item.id !== id)
    );
  };

  const logout = async () => {
    await supabase.auth.signOut();
  };

  if (authLoading) {
    return (
      <main className="min-h-dvh bg-[#f6f7fb]" aria-busy="true">
        <p role="status" className="fixed inset-x-0 top-8 text-center text-sm text-slate-600">Loading FlexFlow…</p>
      </main>
    );
  }

  if (!user) {
    return <AuthPage />;
  }

  return (
    <main
      style={{
        ...palette,
        ...(appearance.accent ? accentVariables(appearance.accent, isDark ? "#101927" : "#ffffff") : {}),
        backgroundColor: background,
        "--flow-canvas-ink": readableInk(background),
      } as CSSProperties}
      data-appearance={isDark ? "dark" : "light"}
      className={`flow-workspace min-h-screen ${
        isDark
          ? "text-white"
          : "text-slate-900"
      }`}
    >
      <div className="flex min-h-screen w-full">
        <aside
          className="flow-sidebar sticky top-0 hidden h-dvh w-56 shrink-0 flex-col overflow-hidden border-r px-3 py-5 lg:flex"
        >
          <div className="mb-7 flex items-center gap-2.5 px-2.5">
            <Image src="/flexflow.svg" alt="" width={29} height={29} unoptimized />
            <h1 className="text-[17px] font-semibold tracking-tight">FlexFlow</h1>
          </div>

          <nav aria-label="FlexFlow" className="min-h-0 flex-1 space-y-0.5 overflow-y-auto">
            <SidebarItem
              label={t.today}
              active={page === "today"}
              dark={isDark}
              onClick={() =>
                setPage("today")
              }
            />

            <SidebarItem
              label={t.calendar}
              active={page === "calendar"}
              dark={isDark}
              onClick={() =>
                setPage("calendar")
              }
            />

            <SidebarItem
              label={t.projects}
              active={page === "projects"}
              dark={isDark}
              onClick={() =>
                setPage("projects")
              }
            />

            <SidebarItem
              label={t.allTasks}
              active={page === "tasks"}
              dark={isDark}
              onClick={() =>
                setPage("tasks")
              }
            />

            <SidebarItem
              label={t.memos}
              active={page === "memos"}
              dark={isDark}
              onClick={() => setPage("memos")}
            />

            <SidebarItem label={t.recurringPlans} active={page === "recurring"} dark={isDark} onClick={() => setPage("recurring")} />

            <SidebarItem
              label={t.clipboard}
              active={page === "clipboard"}
              dark={isDark}
              onClick={() =>
                setPage("clipboard")
              }
            />
          </nav>

          <div className="mt-auto space-y-0.5 pt-3">
            <div
              className={`mb-3 border-t ${
                isDark
                  ? "border-slate-800"
                  : "border-slate-100"
              }`}
            />

            <SidebarItem
              label={t.trash}
              active={page === "trash"}
              dark={isDark}
              onClick={() =>
                setPage("trash")
              }
            />

            <SidebarItem
              label={t.settings}
              active={page === "settings"}
              dark={isDark}
              onClick={() =>
                setPage("settings")
              }
            />
          </div>
        </aside>

        <section className="min-w-0 flex-1 px-4 pt-6 pb-28 sm:px-7 lg:px-10 lg:pt-9 lg:pb-10">
          <div className="mx-auto max-w-6xl">
            {page === "today" && (
              <TodayPage
                t={t}
                language={language}
                currentDate={currentDate}
                tasks={todayTasks}
                projects={projects}
                toggleTask={toggleTask}
                deleteTask={deleteTask}
                deleteProject={deleteProject}
                editTask={setEditingTask}
                editProject={setEditingProject}
                openProject={openProjectDetail}
                onCreate={openCreate}
                onTasks={() =>
                  setPage("tasks")
                }
                onProjects={() =>
                  setPage("projects")
                }
                dark={isDark}
                accentTone={accentTone}
                leetcodeProblems={leetcodeProblems}
                onCreateLeetCode={createLeetCodeProblem}
                onBulkImportLeetCode={importLeetCodeProblems}
                onUpdateLeetCode={updateLeetCodeProblem}
                onDeleteLeetCode={deleteLeetCodeProblem}
                onToggleLeetCode={toggleLeetCodeProblem}
                recurringPlans={recurringPlans.filter((plan) => plan.active && occursOnDate(plan, currentDate, recurringAdjustments.filter((item) => item.planId === plan.id)))}
                recurringCompletions={recurringCompletions}
                onDelayRecurring={delayRecurringPlan}
                onToggleRecurring={toggleRecurringOccurrence}
                onOpenRecurring={() => setPage("recurring")}
              />
            )}

            {page === "calendar" && (
              <CalendarPage
                t={t}
                language={language}
                tasks={tasks}
                projects={projects}
                onCreate={openCreate}
                dark={isDark}
                currentDate={currentDate}
              />
            )}

            {page === "projects" && (
              <ProjectsPage
                t={t}
                language={language}
                projects={projects}
                tasks={tasks}
                toggleProject={
                  toggleProject
                }
                deleteProject={deleteProject}
                openProject={openProjectDetail}
                onCreate={openCreate}
                dark={isDark}
              />
            )}

            {page === "projectDetail" && selectedProject && (
              <ProjectDetailPage
                t={t}
                language={language}
                project={selectedProject}
                tasks={tasks.filter(
                  (task) => task.projectId === selectedProject.id
                )}
                user={user}
                dark={isDark}
                onBack={() =>
                  setPage("projects")
                }
                onEdit={() =>
                  setEditingProject(selectedProject)
                }
                onDelete={() =>
                  deleteProject(selectedProject.id).then(() => {
                    setSelectedProjectId(null);
                    setPage("projects");
                  })
                }
              />
            )}

            {page === "tasks" && (
              <TasksPage
                t={t}
                language={language}
                tasks={tasks}
                toggleTask={toggleTask}
                deleteTask={deleteTask}
                editTask={setEditingTask}
                onCreate={openCreate}
                dark={isDark}
              />
            )}

            {page === "clipboard" && (
              <ClipboardPage
                t={t}
                clipboardText={
                  clipboardText
                }
                setClipboardText={
                  setClipboardText
                }
                clearClipboard={clearClipboard}
                dark={isDark}
              />
            )}

            {page === "memos" && (
              <MemosPage
                labels={t}
                memos={memos}
                dark={isDark}
                locale={language === "zh" ? "zh-CN" : language === "es" ? "es-ES" : "en-US"}
                onCreate={createMemo}
                onUpdate={updateMemo}
                onDelete={deleteMemo}
                accentTone={accentTone}
              />
            )}

            {page === "recurring" && <RecurringPlansPage plans={recurringPlans} completions={recurringCompletions} adjustments={recurringAdjustments} language={language} today={currentDate} dark={isDark} accentTone={accentTone} onCreate={createRecurringPlan} onUpdate={updateRecurringPlan} onToggleActive={toggleRecurringPlanActive} onDelete={deleteRecurringPlan} />}

            {page === "trash" && (
              <TrashPage
                t={t}
                language={language}
                tasks={trashedTasks}
                projects={trashedProjects}
                restoreTask={restoreTask}
                restoreProject={restoreProject}
                permanentlyDeleteTask={permanentlyDeleteTask}
                permanentlyDeleteProject={permanentlyDeleteProject}
                dark={isDark}
              />
            )}

            {page === "settings" && (
              <SettingsPage
                t={t}
                language={language}
                theme={theme}
                setLanguage={
                  changeLanguage
                }
                setTheme={changeTheme}
                appearance={appearance}
                setAppearance={updateAppearance}
                background={backgrounds[effectiveTheme]}
                accent={palette["--accent"]}
                dark={isDark}
                user={user}
                logout={logout}
              />
            )}
          </div>
        </section>
      </div>

      <nav
        className="flow-mobile-nav fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 items-center border-t px-2 pt-1.5 lg:hidden"
      >
        <MobileButton
          label={t.today}
          active={page === "today"}
          onClick={() =>
            setPage("today")
          }
        />

        <MobileButton
          label={t.calendar}
          active={page === "calendar"}
          onClick={() =>
            setPage("calendar")
          }
        />

        <button
          onClick={openCreate}
          aria-label={t.create}
          className="accent-bg flow-press mx-auto flex h-11 w-11 items-center justify-center rounded-lg text-xl"
        >
          +
        </button>

        <MobileButton
          label={t.projects}
          active={page === "projects"}
          onClick={() =>
            setPage("projects")
          }
        />

        <MobileButton
          expanded={mobileMoreOpen}
          label={
            language === "zh"
              ? "更多"
              : language === "es"
                ? "Más"
                : "More"
          }
          active={
            page === "tasks" ||
            page === "memos" ||
            page === "recurring" ||
            page === "clipboard" ||
            page === "trash" ||
            page === "settings"
          }
          onClick={() => {
            moreDialog.current?.showModal();
            setMobileMoreOpen(true);
          }}
        />
      </nav>

      <dialog
        ref={moreDialog}
        id="mobile-more"
        aria-labelledby="mobile-more-title"
        className="flow-more-dialog flow-panel fixed inset-x-0 top-auto bottom-0 m-0 w-full max-w-none p-4 lg:hidden"
        onClose={() => setMobileMoreOpen(false)}
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
      >
        <div>
            <div className="mb-4 flex items-center justify-between">
              <h3 id="mobile-more-title" className="text-lg font-semibold">
                {language === "zh"
                  ? "更多"
                  : language === "es"
                    ? "Más"
                    : "More"}
              </h3>

              <button
                onClick={() =>
                  moreDialog.current?.close()
                }
                aria-label={language === "zh" ? "关闭" : language === "es" ? "Cerrar" : "Close"}
                className={`flex h-11 w-11 items-center justify-center rounded-full text-lg ${
                  isDark
                    ? "bg-slate-800"
                    : "bg-slate-100"
                }`}
              >
                ×
              </button>
            </div>

            <div className="space-y-2">
              <MobileMoreItem
                label={t.allTasks}
                onClick={() => {
                  setPage("tasks");
                  moreDialog.current?.close();
                }}
                dark={isDark}
              />

              <MobileMoreItem
                label={t.memos}
                onClick={() => {
                  setPage("memos");
                  moreDialog.current?.close();
                }}
                dark={isDark}
              />

              <MobileMoreItem label={t.recurringPlans} onClick={() => { setPage("recurring"); moreDialog.current?.close(); }} dark={isDark} />

              <MobileMoreItem
                label={t.clipboard}
                onClick={() => {
                  setPage("clipboard");
                  moreDialog.current?.close();
                }}
                dark={isDark}
              />

              <MobileMoreItem
                label={t.trash}
                onClick={() => {
                  setPage("trash");
                  moreDialog.current?.close();
                }}
                dark={isDark}
              />

              <MobileMoreItem
                label={t.settings}
                onClick={() => {
                  setPage("settings");
                  moreDialog.current?.close();
                }}
                dark={isDark}
              />
            </div>
        </div>
      </dialog>

      {createOpen && (
        <CreateModal
          t={t}
          currentDate={currentDate}
          projects={projects}
          type={createType}
          setType={setCreateType}
          onClose={closeCreate}
          onCreateTask={async (task) => {
            if (!user) return;

            const { data, error } = await supabase
              .from("tasks")
              .insert({
                user_id: user.id,
                title: task.title,
                description: task.description,
                start_date: task.startDate,
                end_date:
                  task.taskType === "long_term"
                    ? null
                    : task.endDate,
                time: task.time || null,
                all_day: task.allDay,
                category: task.category,
                completed: false,
                completed_at: null,
                task_type: task.taskType,
                project_id: task.projectId,
              })
              .select()
              .single();

            if (error) {
              console.error("Failed to create task:", error);
              return;
            }

            setTasks((current) => [
              {
                id: data.id,
                title: data.title,
                description: data.description ?? "",
                startDate: data.start_date,
                endDate: data.end_date ?? null,
                time: data.time ?? "",
                allDay: data.all_day ?? false,
                category: data.category as CategoryName,
                completed: data.completed ?? false,
                completedAt: data.completed_at ?? null,
                taskType: (data.task_type ?? "multi_day") as TaskType,
                projectId: data.project_id ?? null,
              },
              ...current,
            ]);

            closeCreate();
          }}
          onCreateProject={async (project) => {
            if (!user) return;

            const { data, error } = await supabase
              .from("projects")
              .insert({
                user_id: user.id,
                title: project.title,
                description: project.description,
                start_date: project.startDate,
                end_date: project.endDate,
                category: project.category,
                completed: false,
                progress: 0,
              })
              .select()
              .single();

            if (error) {
              console.error("Failed to create project:", error);
              return;
            }

            setProjects((current) => [
              {
                id: data.id,
                title: data.title,
                description: data.description ?? "",
                startDate: data.start_date,
                endDate: data.end_date,
                category: data.category as CategoryName,
                completed: data.completed ?? false,
                progress: data.progress ?? 0,
              },
              ...current,
            ]);

            closeCreate();
          }}
        />
      )}

      {editingTask && (
        <EditTaskModal
          t={t}
          task={editingTask}
          projects={projects}
          onClose={() => setEditingTask(null)}
          onSave={(changes) =>
            updateTask(editingTask.id, changes)
          }
        />
      )}

      {editingProject && (
        <EditProjectModal
          t={t}
          project={editingProject}
          onClose={() => setEditingProject(null)}
          onSave={(changes) =>
            updateProject(editingProject.id, changes)
          }
        />
      )}
    </main>
  );
}

function TodayPage({
  t,
  language,
  currentDate,
  tasks,
  projects,
  toggleTask,
  deleteTask,
  deleteProject,
  editTask,
  editProject,
  openProject,
  onCreate,
  onTasks,
  onProjects,
  dark,
  accentTone,
  leetcodeProblems,
  onCreateLeetCode,
  onBulkImportLeetCode,
  onUpdateLeetCode,
  onDeleteLeetCode,
  onToggleLeetCode,
  recurringPlans,
  recurringCompletions,
  onToggleRecurring,
  onDelayRecurring,
  onOpenRecurring,
}: {
  t: (typeof translations)[Language];
  language: Language;
  currentDate: string;
  tasks: Task[];
  projects: Project[];
  toggleTask: (id: string) => void | Promise<void>;
  deleteTask: (id: string) => void | Promise<void>;
  deleteProject: (id: string) => void | Promise<void>;
  editTask: (task: Task) => void;
  editProject: (project: Project) => void;
  openProject: (project: Project) => void;
  onCreate: () => void;
  onTasks: () => void;
  onProjects: () => void;
  dark: boolean;
  accentTone: AccentTone;
  leetcodeProblems: LeetCodeProblem[];
  onCreateLeetCode: (problem: NewLeetCodeProblem) => Promise<boolean>;
  onBulkImportLeetCode: (problems: NewLeetCodeProblem[]) => Promise<boolean>;
  onUpdateLeetCode: (id: string, problem: NewLeetCodeProblem) => Promise<boolean>;
  onDeleteLeetCode: (id: string) => Promise<void>;
  onToggleLeetCode: (problem: LeetCodeProblem) => Promise<void>;
  recurringPlans: RecurringPlan[];
  recurringCompletions: RecurringPlanCompletion[];
  onToggleRecurring: (plan: RecurringPlan, date: string) => Promise<void>;
  onDelayRecurring: (plan: RecurringPlan, date: string) => Promise<boolean>;
  onOpenRecurring: () => void;
}) {
  const completed =
    tasks.filter(
      (task) => task.completed
    ).length;

  const unfinished =
    tasks.length - completed;

  const percentage =
    tasks.length === 0
      ? 0
      : Math.round(
          (completed /
            tasks.length) *
            100
        );

  return (
    <>
      <header className="mb-6 flex items-center justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-slate-400">
            {formatFullDate(
              currentDate,
              language
            )}
          </p>

          <h2 className="mt-1 text-3xl font-semibold tracking-tight">
            {t.today}
          </h2>

        </div>

        <button
          onClick={onCreate}
          className="accent-bg flow-press min-h-11 rounded-lg px-4 text-sm font-semibold"
        >
          + {t.create}
        </button>
      </header>

      <div className="flow-today-grid grid items-start gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(240px,0.85fr)]">
        <section className="flow-progress min-w-0 px-1 pb-2 xl:col-start-2 xl:row-start-1">
            <p className="text-sm text-slate-400">
              {t.todayProgress}
            </p>

            <div className="mt-1 flex items-end justify-between">
              <p className="text-2xl font-semibold tabular-nums">
                {percentage}%
              </p>

              <p className="text-sm text-slate-400">
                {completed}/
                {tasks.length}
              </p>
            </div>

            <div role="progressbar" aria-label={t.todayProgress} aria-valuenow={percentage} className={`mt-3 h-1.5 overflow-hidden rounded-full ${dark ? "bg-slate-700" : "bg-slate-100"}`}>
              <div
                className="accent-fill h-full origin-left rounded-full"
                style={{
                  transform: `scaleX(${percentage / 100})`,
                }}
              />
            </div>
        </section>
        <div className="min-w-0 space-y-4 xl:col-start-1 xl:row-start-1 xl:row-span-2">
          <Card dark={dark}>
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold">
                  {t.todayTasks}
                </h3>

                <p className="mt-1 text-sm text-slate-400">
                  {unfinished}{" "}
                  {t.unfinished}
                </p>
              </div>

              <ActionButton label={t.viewAll} onClick={onTasks} tone={accentTone} dark={dark} />
            </div>

            <div className="space-y-3">
              {tasks.length === 0 ? (
                <EmptyState
                  text={
                    t.noTasksToday
                  }
                />
              ) : (
                tasks.map((task) => (
                  <TaskItem
                    key={task.id}
                    task={task}
                    t={t}
                    language={
                      language
                    }
                    toggleTask={
                      toggleTask
                    }
                    deleteTask={
                      deleteTask
                    }
                    editTask={
                      editTask
                    }
                    dark={dark}
                  />
                ))
              )}
            </div>
          </Card>

          <div id="leetcode-today"><LeetCodeCard
            problems={leetcodeProblems}
            labels={t}
            language={language}
            today={currentDate}
            dark={dark}
            accentTone={accentTone}
            onCreate={onCreateLeetCode}
            onBulkImport={onBulkImportLeetCode}
            onUpdate={onUpdateLeetCode}
            onDelete={onDeleteLeetCode}
            onToggle={onToggleLeetCode}
          /></div>

          <RecurringTodayCard plans={recurringPlans} completions={recurringCompletions} language={language} today={currentDate} dark={dark} accentTone={accentTone} onToggle={onToggleRecurring} onDelay={onDelayRecurring} onOpen={onOpenRecurring} />

          <Card dark={dark}>
            <div className="mb-6 flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold">
                  {
                    t.ongoingProjects
                  }
                </h3>

              </div>

              <ActionButton label={t.viewProjects} onClick={onProjects} tone={accentTone} dark={dark} />
            </div>

        <div className="min-w-0 space-y-4">
              {projects
                .filter(
                  (project) =>
                    !project.completed
                )
                .map((project) => (
                  <div
                    key={project.id}
                    className="flex items-start gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="mb-2 flex flex-wrap items-center gap-2">
                        <button
                          onClick={() =>
                            openProject(project)
                          }
                          className={`block text-left text-base font-bold hover:underline ${
                            dark
                              ? "text-white"
                              : "text-slate-900"
                          }`}
                        >
                          {project.title || "Untitled Project"}
                        </button>

                        <span
                          className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                            categoryStyles[project.category].bg
                          } ${
                            categoryStyles[project.category].text
                          }`}
                        >
                          {getCategoryName(
                            project.category,
                            t
                          )}
                        </span>
                      </div>

                      <div className="mb-3 flex items-center justify-between gap-3">
                        <p className="text-xs text-slate-400">
                          {formatDateRange(
                            project.startDate,
                            project.endDate,
                            language
                          )}
                        </p>

                        <span className="shrink-0 text-sm font-semibold text-slate-500">
                          {project.progress}%
                        </span>
                      </div>

                      <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="accent-fill h-full rounded-full"
                          style={{
                            width: `${project.progress}%`,
                          }}
                        />
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        onClick={() =>
                          editProject(project)
                        }
                        className="accent-text accent-hover flex h-9 w-9 items-center justify-center rounded-xl transition"
                        title={t.edit}
                      >
                        ✎
                      </button>

                      <button
                        onClick={() =>
                          deleteProject(
                            project.id
                          )
                        }
                        className="flex h-9 w-9 items-center justify-center rounded-xl text-lg text-slate-400 transition hover:bg-red-50 hover:text-red-500"
                        title={t.delete}
                      >
                        ×
                      </button>
                    </div>
                  </div>
                ))}
            </div>
          </Card>
        </div>
        <div className="min-w-0 xl:col-start-2 xl:row-start-2">
          <Card dark={dark}>
            <SmallCalendar
              key={currentDate}
              language={language}
              currentDate={currentDate}
            />
          </Card>


        </div>
      </div>
    </>
  );
}

function TasksPage({
  t,
  language,
  tasks,
  toggleTask,
  deleteTask,
  editTask,
  onCreate,
  dark,
}: {
  t: (typeof translations)[Language];
  language: Language;
  tasks: Task[];
  toggleTask: (id: string) => void | Promise<void>;
  deleteTask: (id: string) => void | Promise<void>;
  editTask: (task: Task) => void;
  onCreate: () => void;
  dark: boolean;
}) {
  const incompleteTasks = tasks
    .map((task, index) => ({ task, index }))
    .filter(({ task }) => !task.completed)
    .sort((a, b) => a.task.startDate.localeCompare(b.task.startDate) || a.index - b.index)
    .map(({ task }) => task);
  const completedTasks = tasks
    .map((task, index) => ({ task, index }))
    .filter(({ task }) => task.completed)
    .sort((a, b) => (b.task.completedAt ?? "").localeCompare(a.task.completedAt ?? "") || a.index - b.index)
    .map(({ task }) => task);
  const renderTask = (task: Task) => <TaskItem key={task.id} task={task} t={t} language={language} toggleTask={toggleTask} deleteTask={deleteTask} editTask={editTask} dark={dark} />;

  return (
    <>
      <PageHeader
        title={t.allTasks}
        subtitle={t.everything}
        action={onCreate}
        actionText={t.create}
      />

      <Card dark={dark}>
        <div className="space-y-7">
          {tasks.length === 0 ? (
            <EmptyState
              text={t.noTasks}
            />
          ) : <>
            <section><div className={`mb-3 flex items-center gap-3 border-b pb-2 ${dark ? "border-slate-700" : "border-slate-100"}`}><h3 className="text-sm font-semibold text-slate-500">{t.incompleteSection}</h3><span className="text-xs text-slate-400">{incompleteTasks.length}</span></div><div className="space-y-3">{incompleteTasks.map(renderTask)}</div></section>
            <section><div className={`mb-3 flex items-center gap-3 border-b pb-2 ${dark ? "border-slate-700" : "border-slate-100"}`}><h3 className="text-sm font-semibold text-slate-500">{t.completedSection}</h3><span className="text-xs text-slate-400">{completedTasks.length}</span></div><div className="space-y-3">{completedTasks.map(renderTask)}</div></section>
          </>}
        </div>
      </Card>
    </>
  );
}

function ProjectsPage({
  t,
  language,
  projects,
  tasks,
  toggleProject,
  deleteProject,
  openProject,
  onCreate,
  dark,
}: {
  t: (typeof translations)[Language];
  language: Language;
  projects: Project[];
  tasks: Task[];
  toggleProject: (
    id: string
  ) => void | Promise<void>;
  deleteProject: (
    id: string
  ) => void | Promise<void>;
  openProject: (project: Project) => void;
  onCreate: () => void;
  dark: boolean;
}) {
  return (
    <>
      <PageHeader
        title={t.projects}
        subtitle={
          t.longTermPlans
        }
        action={onCreate}
        actionText={t.create}
      />

      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {projects.map(
          (project) => (
            <Card
              dark={dark}
              key={project.id}
            >
              <div className="mb-5 flex items-start justify-between">
                <div>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-medium ${
                      categoryStyles[project.category].bg
                    } ${
                      categoryStyles[project.category].text
                    }`}
                  >
                    {getCategoryName(
                      project.category,
                      t
                    )}
                  </span>

                  <button
                    onClick={() =>
                      openProject(project)
                    }
                    className="mt-4 block text-left text-lg font-semibold hover:underline"
                  >
                    {project.title}
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() =>
                      toggleProject(
                        project.id
                      )
                    }
                    className={`flex h-7 w-7 items-center justify-center rounded-full border-2 ${
                      project.completed
                        ? "accent-bg accent-border"
                        : "border-slate-300"
                    }`}
                    title={t.completed}
                  >
                    {project.completed
                      ? "✓"
                      : ""}
                  </button>

                  <button
                    onClick={() =>
                      deleteProject(
                        project.id
                      )
                    }
                    className="flex h-8 w-8 items-center justify-center rounded-xl text-lg text-slate-400 transition hover:bg-red-50 hover:text-red-500"
                    title={t.delete ?? "Delete"}
                  >
                    ×
                  </button>
                </div>
              </div>

              <ProjectItem
                project={project}
                language={language}
                tasks={tasks.filter(
                  (task) => task.projectId === project.id
                )}
                t={t}
              />
            </Card>
          )
        )}
      </div>
    </>
  );
}

function ProjectDetailPage({
  t,
  language,
  project,
  tasks,
  user,
  dark,
  onBack,
  onEdit,
  onDelete,
}: {
  t: (typeof translations)[Language];
  language: Language;
  project: Project;
  tasks: Task[];
  user: User;
  dark: boolean;
  onBack: () => void;
  onEdit: () => void;
  onDelete: () => void | Promise<void>;
}) {
  const [items, setItems] =
    useState<ProjectContentItem[]>([]);
  const [loading, setLoading] =
    useState(true);
  const [textOpen, setTextOpen] =
    useState(false);
  const [textValue, setTextValue] =
    useState("");
  const [savingText, setSavingText] =
    useState(false);
  const [uploading, setUploading] =
    useState(false);

  const completedTasks =
    tasks.filter((task) => task.completed).length;

  const calculatedProgress =
    tasks.length > 0
      ? Math.round(
          (completedTasks / tasks.length) * 100
        )
      : project.progress;

  useEffect(() => {
    let cancelled = false;

    const loadItems = async () => {
      setLoading(true);

      const { data, error } = await supabase
        .from("project_items")
        .select("*")
        .eq("project_id", project.id)
        .eq("user_id", user.id)
        .order("created_at", {
          ascending: false,
        });

      if (cancelled) return;

      if (error) {
        console.error(
          "Failed to load project items:",
          error
        );
        setLoading(false);
        return;
      }

      setItems(
        (data ?? []).map((item) => ({
          id: item.id,
          projectId: item.project_id,
          itemType: item.item_type,
          content: item.content ?? "",
          fileName: item.file_name ?? "",
          filePath: item.file_path ?? "",
          fileType: item.file_type ?? "",
          fileSize: Number(item.file_size ?? 0),
          createdAt: item.created_at,
        }))
      );

      setLoading(false);
    };

    loadItems();

    return () => {
      cancelled = true;
    };
  }, [project.id, user.id]);

  const addText = async () => {
    const content = textValue.trim();

    if (!content || savingText) {
      return;
    }

    setSavingText(true);

    const { data, error } = await supabase
      .from("project_items")
      .insert({
        project_id: project.id,
        user_id: user.id,
        item_type: "text",
        content,
      })
      .select()
      .single();

    setSavingText(false);

    if (error) {
      console.error(
        "Failed to add project text:",
        error
      );
      alert(error.message);
      return;
    }

    setItems((current) => [
      {
        id: data.id,
        projectId: data.project_id,
        itemType: "text",
        content: data.content ?? "",
        fileName: "",
        filePath: "",
        fileType: "",
        fileSize: 0,
        createdAt: data.created_at,
      },
      ...current,
    ]);

    setTextValue("");
    setTextOpen(false);
  };

  const uploadAttachment = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file =
      event.target.files?.[0];

    event.target.value = "";

    if (!file || uploading) {
      return;
    }

    setUploading(true);

    const safeName = file.name
      .replace(/[^a-zA-Z0-9._-]/g, "_");

    const path =
      `${user.id}/${project.id}/${crypto.randomUUID()}-${safeName}`;

    const { error: uploadError } =
      await supabase.storage
        .from("project-files")
        .upload(path, file, {
          upsert: false,
          contentType:
            file.type ||
            "application/octet-stream",
        });

    if (uploadError) {
      setUploading(false);
      console.error(
        "Failed to upload attachment:",
        uploadError
      );
      alert(uploadError.message);
      return;
    }

    const { data, error } = await supabase
      .from("project_items")
      .insert({
        project_id: project.id,
        user_id: user.id,
        item_type: "file",
        file_name: file.name,
        file_path: path,
        file_type:
          file.type ||
          "application/octet-stream",
        file_size: file.size,
      })
      .select()
      .single();

    if (error) {
      await supabase.storage
        .from("project-files")
        .remove([path]);

      setUploading(false);
      console.error(
        "Failed to save attachment metadata:",
        error
      );
      alert(error.message);
      return;
    }

    setItems((current) => [
      {
        id: data.id,
        projectId: data.project_id,
        itemType: "file",
        content: "",
        fileName: data.file_name ?? file.name,
        filePath: data.file_path ?? path,
        fileType:
          data.file_type ??
          file.type ??
          "",
        fileSize:
          Number(
            data.file_size ??
              file.size
          ),
        createdAt: data.created_at,
      },
      ...current,
    ]);

    setUploading(false);
  };

  const openFile = async (
    item: ProjectContentItem,
    download: boolean
  ) => {
    const { data, error } =
      await supabase.storage
        .from("project-files")
        .createSignedUrl(
          item.filePath,
          60,
          download
            ? {
                download:
                  item.fileName || true,
              }
            : undefined
        );

    if (error) {
      console.error(
        "Failed to open attachment:",
        error
      );
      alert(error.message);
      return;
    }

    window.open(
      data.signedUrl,
      "_blank",
      "noopener,noreferrer"
    );
  };

  const deleteItem = async (
    item: ProjectContentItem
  ) => {
    if (item.itemType === "file" && item.filePath) {
      const { error: storageError } =
        await supabase.storage
          .from("project-files")
          .remove([item.filePath]);

      if (storageError) {
        console.error(
          "Failed to remove project file:",
          storageError
        );
        alert(storageError.message);
        return;
      }
    }

    const { error } = await supabase
      .from("project_items")
      .delete()
      .eq("id", item.id)
      .eq("user_id", user.id);

    if (error) {
      console.error(
        "Failed to delete project item:",
        error
      );
      alert(error.message);
      return;
    }

    setItems((current) =>
      current.filter(
        (currentItem) =>
          currentItem.id !== item.id
      )
    );
  };

  return (
    <>
      <header className="mb-8">
        <button
          onClick={onBack}
          className="mb-5 text-sm font-medium text-slate-400 hover:text-slate-600"
        >
          ← {t.backToProjects}
        </button>

        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-start">
          <div className="min-w-0">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <span
                className={`rounded-full px-3 py-1 text-xs font-medium ${
                  categoryStyles[project.category].bg
                } ${
                  categoryStyles[project.category].text
                }`}
              >
                {getCategoryName(
                  project.category,
                  t
                )}
              </span>

              <span className="text-xs text-slate-400">
                {formatDateRange(
                  project.startDate,
                  project.endDate,
                  language
                )}
              </span>
            </div>

            <h2 className="text-3xl font-bold md:text-4xl">
              {project.title}
            </h2>

            {project.description && (
              <p className="mt-3 max-w-3xl whitespace-pre-wrap text-sm leading-6 text-slate-400">
                {project.description}
              </p>
            )}
          </div>

          <div className="flex shrink-0 gap-2">
            <button
              onClick={onEdit}
              className={`rounded-2xl border px-4 py-2.5 text-sm font-medium ${
                dark
                  ? "border-slate-700 hover:bg-slate-800"
                  : "border-slate-200 hover:bg-white"
              }`}
            >
              ✎ {t.edit}
            </button>

            <button
              onClick={onDelete}
              className="rounded-2xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-medium text-red-600 hover:bg-red-100"
            >
              × {t.delete}
            </button>
          </div>
        </div>
      </header>

      <div className="grid gap-6 xl:grid-cols-[1fr_0.38fr]">
        <div className="space-y-6">
          <Card dark={dark}>
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-xl font-semibold">
                  {t.projectContent}
                </h3>

                <p className="mt-1 text-sm text-slate-400">
                  {items.length}
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() =>
                    setTextOpen(
                      (current) => !current
                    )
                  }
                  className="accent-soft rounded-2xl border px-4 py-2.5 text-sm font-medium"
                >
                  + {t.addText}
                </button>

                <label className="accent-bg cursor-pointer rounded-2xl px-4 py-2.5 text-sm font-medium">
                  {uploading
                    ? t.uploading
                    : `+ ${t.addAttachment}`}

                  <input
                    type="file"
                    disabled={uploading}
                    onChange={uploadAttachment}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            {textOpen && (
              <div className="mb-6 rounded-2xl border border-slate-200 p-4">
                <textarea
                  autoFocus
                  value={textValue}
                  onChange={(event) =>
                    setTextValue(
                      event.target.value
                    )
                  }
                  placeholder={t.writeSomething}
                  className={`min-h-32 w-full resize-y bg-transparent outline-none ${
                    dark
                      ? "text-white"
                      : "text-slate-800"
                  }`}
                />

                <div className="mt-3 flex justify-end gap-2">
                  <button
                    onClick={() => {
                      setTextOpen(false);
                      setTextValue("");
                    }}
                    className="rounded-xl px-4 py-2 text-sm text-slate-400"
                  >
                    {t.cancel}
                  </button>

                  <button
                    onClick={addText}
                    disabled={
                      !textValue.trim() ||
                      savingText
                    }
                    className="accent-bg rounded-xl px-4 py-2 text-sm font-medium disabled:opacity-30"
                  >
                    {t.saveText}
                  </button>
                </div>
              </div>
            )}

            {loading ? (
              <p className="py-10 text-center text-sm text-slate-400">
                Loading...
              </p>
            ) : items.length === 0 ? (
              <EmptyState
                text={t.noProjectContent}
              />
            ) : (
              <div className="space-y-3">
                {items.map((item) => (
                  <div
                    key={item.id}
                    className={`rounded-2xl border p-4 ${
                      dark
                        ? "border-slate-700"
                        : "border-slate-100"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium text-slate-400">
                          {item.itemType === "text"
                            ? `📝 ${t.textNote}`
                            : `📎 ${t.attachment}`}
                        </p>

                        {item.itemType === "text" ? (
                          <p className="mt-3 whitespace-pre-wrap text-sm leading-6">
                            {item.content}
                          </p>
                        ) : (
                          <div className="mt-3">
                            {item.fileType.startsWith("image/") && (
                              <ProjectImagePreview
                                filePath={item.filePath}
                                fileName={item.fileName}
                              />
                            )}

                            <p className="mt-3 truncate font-medium">
                              {item.fileName}
                            </p>

                            <p className="mt-1 text-xs text-slate-400">
                              {formatFileSize(
                                item.fileSize
                              )}
                              {item.fileType
                                ? ` · ${item.fileType}`
                                : ""}
                            </p>

                            <div className="mt-3 flex flex-wrap gap-2">
                              <button
                                onClick={() =>
                                  openFile(
                                    item,
                                    false
                                  )
                                }
                                className="accent-soft rounded-xl border px-3 py-2 text-xs font-medium"
                              >
                                {t.openAttachment}
                              </button>

                              <button
                                onClick={() =>
                                  openFile(
                                    item,
                                    true
                                  )
                                }
                                className="accent-soft rounded-xl border px-3 py-2 text-xs font-medium"
                              >
                                {t.downloadAttachment}
                              </button>
                            </div>
                          </div>
                        )}

                        <p className="mt-3 text-[11px] text-slate-400">
                          {formatProjectItemDate(
                            item.createdAt,
                            language
                          )}
                        </p>
                      </div>

                      <button
                        onClick={() =>
                          deleteItem(item)
                        }
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-lg text-slate-400 hover:bg-red-50 hover:text-red-500"
                        title={t.delete}
                      >
                        ×
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <Card dark={dark}>
            <div className="mb-4 flex items-end justify-between">
              <div>
                <p className="text-sm text-slate-400">
                  {t.todayProgress}
                </p>

                <p className="mt-1 text-3xl font-bold">
                  {calculatedProgress}%
                </p>
              </div>

              <p className="text-sm text-slate-400">
                {completedTasks}/{tasks.length}
              </p>
            </div>

            <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
              <div
                className="accent-fill h-full rounded-full"
                style={{
                  width: `${calculatedProgress}%`,
                }}
              />
            </div>
          </Card>

          <Card dark={dark}>
            <h3 className="mb-4 text-lg font-semibold">
              {t.subTasks}
            </h3>

            {tasks.length === 0 ? (
              <p className="text-sm text-slate-400">
                {t.noSubTasks}
              </p>
            ) : (
              <div className="space-y-3">
                {tasks.map((task) => (
                  <div
                    key={task.id}
                    className="flex items-center gap-3"
                  >
                    <div
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                        task.completed
                          ? "accent-bg accent-border text-xs"
                          : "border-slate-300"
                      }`}
                    >
                      {task.completed
                        ? "✓"
                        : ""}
                    </div>

                    <div className="min-w-0">
                      <p
                        className={`truncate text-sm ${
                          task.completed
                            ? "text-slate-400 line-through"
                            : ""
                        }`}
                      >
                        {task.title}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}

function ProjectImagePreview({
  filePath,
  fileName,
}: {
  filePath: string;
  fileName: string;
}) {
  const [url, setUrl] =
    useState<string | null>(null);

  const [failed, setFailed] =
    useState(false);

  useEffect(() => {
    let cancelled = false;

    const loadPreview = async () => {
      const { data, error } =
        await supabase.storage
          .from("project-files")
          .createSignedUrl(
            filePath,
            60 * 60
          );

      if (cancelled) {
        return;
      }

      if (error) {
        console.error(
          "Failed to load image preview:",
          error
        );
        setFailed(true);
        return;
      }

      setUrl(data.signedUrl);
    };

    loadPreview();

    return () => {
      cancelled = true;
    };
  }, [filePath]);

  if (failed) {
    return (
      <div className="flex min-h-32 items-center justify-center rounded-2xl bg-slate-100 px-4 py-8 text-center text-xs text-slate-400">
        Image preview unavailable
      </div>
    );
  }

  if (!url) {
    return (
      <div className="flex min-h-32 animate-pulse items-center justify-center rounded-2xl bg-slate-100 text-xs text-slate-400">
        Loading image...
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() =>
        window.open(
          url,
          "_blank",
          "noopener,noreferrer"
        )
      }
      className="block w-full overflow-hidden rounded-2xl bg-slate-100"
      title={fileName}
    >
      <Image
        src={url}
        alt={fileName}
        width={1}
        height={1}
        unoptimized
        className="h-auto max-h-[520px] w-full object-contain"
        loading="lazy"
      />
    </button>
  );
}

function CalendarPage({
  t,
  language,
  tasks,
  projects,
  onCreate,
  dark,
  currentDate,
}: {
  t: (typeof translations)[Language];
  language: Language;
  tasks: Task[];
  projects: Project[];
  onCreate: () => void;
  dark: boolean;
  currentDate: string;
}) {
  return (
    <>
      <PageHeader
        title={t.calendar}
        subtitle={t.schedule}
        action={onCreate}
        actionText={t.create}
      />

      <Card dark={dark}>
        <div
          className="max-h-[calc(100vh-210px)] overflow-y-scroll overscroll-contain pr-2"
          style={{ scrollbarGutter: "stable" }}
        >
          <DynamicCalendar
            key={currentDate}
            tasks={tasks}
            projects={projects}
            language={language}
            dark={dark}
            currentDate={currentDate}
          />
        </div>
      </Card>
    </>
  );
}

function ClipboardPage({
  t,
  clipboardText,
  setClipboardText,
  clearClipboard,
  dark,
}: {
  t: (typeof translations)[Language];
  clipboardText: string;
  setClipboardText: (
    value: string
  ) => void;
  clearClipboard: () => Promise<void>;
  dark: boolean;
}) {
  const [copied, setCopied] =
    useState(false);

  const copyText = async () => {
    if (!clipboardText.trim()) {
      return;
    }

    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(
          clipboardText
        );
      } else {
        throw new Error("Clipboard API unavailable");
      }
    } catch {
      // Fallback for Safari/PWA or browsers that block Clipboard API.
      const helper = document.createElement("textarea");
      helper.value = clipboardText;
      helper.setAttribute("readonly", "");
      helper.style.position = "fixed";
      helper.style.opacity = "0";
      document.body.appendChild(helper);
      helper.select();
      document.execCommand("copy");
      document.body.removeChild(helper);
    }

    setCopied(true);

    setTimeout(
      () => setCopied(false),
      1500
    );
  };

  return (
    <>
      <PageHeader
        title={t.clipboard}
        subtitle={
          t.clipboardDescription
        }
      />

      <Card dark={dark}>
        <textarea
          value={clipboardText}
          onChange={(event) =>
            setClipboardText(
              event.target.value
            )
          }
          aria-label={t.clipboard}
          placeholder={t.pasteHere}
          className={`h-[50dvh] min-h-48 w-full resize-none overflow-y-auto bg-transparent outline-none ${
            dark
              ? "text-white"
              : "text-slate-700"
          }`}
        />

        <div className="mt-5 flex justify-end gap-2 border-t border-slate-200 pt-5">
          <button
            onClick={clearClipboard}
            className="flow-press flow-danger min-h-11 border border-red-200 px-4 text-sm text-red-600 hover:bg-red-50"
          >
            {t.clear}
          </button>

          <button
            onClick={copyText}
            className="accent-bg flow-press min-h-11 px-4 text-sm font-medium"
          >
            {copied
              ? t.copied
              : t.copy}
          </button>
        </div>
      </Card>
    </>
  );
}


function TrashPage({
  t,
  language,
  tasks,
  projects,
  restoreTask,
  restoreProject,
  permanentlyDeleteTask,
  permanentlyDeleteProject,
  dark,
}: {
  t: (typeof translations)[Language];
  language: Language;
  tasks: Task[];
  projects: Project[];
  restoreTask: (id: string) => void | Promise<void>;
  restoreProject: (id: string) => void | Promise<void>;
  permanentlyDeleteTask: (id: string) => void | Promise<void>;
  permanentlyDeleteProject: (id: string) => void | Promise<void>;
  dark: boolean;
}) {
  const empty = tasks.length === 0 && projects.length === 0;

  return (
    <>
      <PageHeader
        title={t.trash}
        subtitle={t.trashDescription}
      />

      {empty ? (
        <Card dark={dark}>
          <EmptyState text={t.emptyTrash} />
        </Card>
      ) : (
        <div className="space-y-6">
          {tasks.length > 0 && (
            <Card dark={dark}>
              <h3 className="mb-5 text-lg font-semibold">
                {t.taskType}
              </h3>

              <div className="space-y-3">
                {tasks.map((task) => {
                  const style = categoryStyles[task.category];

                  return (
                    <div
                      key={task.id}
                      className={`rounded-2xl border p-4 ${
                        dark
                          ? "border-slate-700"
                          : "border-slate-100"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div className="min-w-0 flex-1">
                          <p className="font-medium">
                            {task.title}
                          </p>

                          <div className="mt-2 flex flex-wrap gap-2">
                            <span className="text-xs text-slate-400">
                              {formatDateRange(
                                task.startDate,
                                task.endDate,
                                language
                              )}
                            </span>

                            <span
                              className={`rounded-full px-2.5 py-1 text-xs ${style.bg} ${style.text}`}
                            >
                              {getCategoryName(task.category, t)}
                            </span>
                          </div>
                        </div>

                        <div className="flex shrink-0 flex-wrap justify-end gap-2">
                          <button
                            onClick={() => restoreTask(task.id)}
                            className="accent-soft rounded-xl border px-3 py-2 text-xs font-medium transition"
                          >
                            {t.restore}
                          </button>

                          <button
                            onClick={() =>
                              permanentlyDeleteTask(task.id)
                            }
                            className="rounded-xl bg-red-50 px-3 py-2 text-xs font-medium text-red-600 transition hover:bg-red-100"
                          >
                            {t.permanentlyDelete}
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
          )}

          {projects.length > 0 && (
            <Card dark={dark}>
              <h3 className="mb-5 text-lg font-semibold">
                {t.projectType}
              </h3>

              <div className="space-y-3">
                {projects.map((project) => (
                  <div
                    key={project.id}
                    className={`rounded-2xl border p-4 ${
                      dark
                        ? "border-slate-700"
                        : "border-slate-100"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0 flex-1">
                        <p className="font-medium">
                          {project.title}
                        </p>

                        <p className="mt-2 text-xs text-slate-400">
                          {formatDateRange(
                            project.startDate,
                            project.endDate,
                            language
                          )}
                        </p>
                      </div>

                      <div className="flex shrink-0 flex-wrap justify-end gap-2">
                        <button
                          onClick={() => restoreProject(project.id)}
                          className="accent-soft rounded-xl border px-3 py-2 text-xs font-medium transition"
                        >
                          {t.restore}
                        </button>

                        <button
                          onClick={() =>
                            permanentlyDeleteProject(project.id)
                          }
                          className="rounded-xl bg-red-50 px-3 py-2 text-xs font-medium text-red-600 transition hover:bg-red-100"
                        >
                          {t.permanentlyDelete}
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      )}
    </>
  );
}

function SettingsPage({
  t,
  language,
  theme,
  setLanguage,
  setTheme,
  appearance,
  setAppearance,
  background,
  accent,
  dark,
  user,
  logout,
}: {
  t: (typeof translations)[Language];
  language: Language;
  theme: Theme;
  setLanguage: (
    language: Language
  ) => void | Promise<void>;
  setTheme: (
    theme: Theme
  ) => void | Promise<void>;
  appearance: Appearance;
  setAppearance: (value: Appearance) => void;
  background: string;
  accent: string;
  dark: boolean;
  user: User;
  logout: () => Promise<void>;
}) {
  const themes: {
    value: Theme;
    label: string;
    preview: string;
  }[] = [
    {
      value: "default",
      label: t.defaultTheme,
      preview: "bg-[#f6f7fb]",
    },
    {
      value: "white",
      label: t.whiteTheme,
      preview: "bg-white",
    },
    {
      value: "warm",
      label: t.warmTheme,
      preview: "bg-[#f8f2e8]",
    },
    {
      value: "blue",
      label: t.blueTheme,
      preview: "bg-[#edf4ff]",
    },
    {
      value: "purple",
      label: t.purpleTheme,
      preview: "bg-[#f3efff]",
    },
    {
      value: "dark",
      label: t.darkTheme,
      preview: "bg-slate-900",
    },
  ];

  return (
    <div className="max-w-3xl">
      <PageHeader
        title={t.settings}
      />

      <div className="space-y-6">
        <Card dark={dark}>
          <h3 className="text-lg font-semibold">
            {t.language}
          </h3>

          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            {[
              ["zh", "中文"],
              ["en", "English"],
              ["es", "Español"],
            ].map(([value, label]) => (
              <button
                key={value}
                onClick={() =>
                  setLanguage(
                    value as Language
                  )
                }
                aria-pressed={language === value}
                className={`flow-press border px-4 py-3 ${
                  language === value
                    ? "accent-bg accent-border"
                    : "border-slate-200"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </Card>

        <Card dark={dark}>
          <h3 className="text-lg font-semibold">
            {t.appearance}
          </h3>

          <p className="mt-1 text-sm text-slate-400">
            {t.background}
          </p>

          <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {themes.map(
              (item) => (
                <button
                  key={item.value}
                  onClick={() =>
                    setTheme(
                      item.value
                    )
                  }
                  aria-pressed={theme === item.value}
                  className={`flow-press flex items-center gap-3 border p-3 ${
                    theme === item.value
                      ? "accent-border accent-soft"
                      : "border-slate-200"
                  }`}
                >
                  <div
                    className={`h-8 w-8 rounded-md border ${item.preview}`}
                  />

                  <span>
                    {item.label}
                  </span>
                </button>
              )
            )}
          </div>
          <AppearanceControls language={language} appearance={appearance} background={background}
            accent={accent} onChange={setAppearance} />
        </Card>

        <Card dark={dark}>
          <h3 className="text-lg font-semibold">
            {t.account}
          </h3>

          <p className="mt-2 text-sm text-slate-400">
            {user.email}
          </p>

          <button
            onClick={logout}
            className="mt-5 rounded-2xl border border-red-200 bg-red-50 px-5 py-3 text-sm font-medium text-red-600 transition hover:bg-red-100"
          >
            {t.logout}
          </button>
        </Card>
      </div>
    </div>
  );
}

function CreateModal({
  t,
  currentDate,
  projects,
  type,
  setType,
  onClose,
  onCreateTask,
  onCreateProject,
}: {
  t: (typeof translations)[Language];
  currentDate: string;
  projects: Project[];
  type: "choose" | "task" | "project";
  setType: (
    type: "choose" | "task" | "project"
  ) => void;
  onClose: () => void;
  onCreateTask: (
    task: NewTask
  ) => void | Promise<void>;
  onCreateProject: (
    project: NewProject
  ) => void | Promise<void>;
}) {
  return (
    <div
      onMouseDown={onClose}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/30 p-0 backdrop-blur-sm sm:items-center sm:p-6"
    >
      <div
        onMouseDown={(event) =>
          event.stopPropagation()
        }
        className="max-h-[88vh] w-full overflow-y-scroll overscroll-contain rounded-t-[32px] bg-white p-6 text-slate-900 shadow-2xl sm:max-w-lg sm:rounded-[32px]"
        style={{ scrollbarGutter: "stable" }}
      >
        {type === "choose" && (
          <>
            <div className="mb-6 flex items-center justify-between">
              <div>
                <p className="text-sm text-slate-400">
                  {t.create}
                </p>

                <h3 className="text-2xl font-bold">
                  {t.chooseCreateType}
                </h3>
              </div>

              <button
                onClick={onClose}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-xl"
              >
                ×
              </button>
            </div>

            <div className="space-y-3">
              <button
                onClick={() =>
                  setType("task")
                }
                className="w-full rounded-2xl border border-slate-200 p-5 text-left transition hover:border-slate-400"
              >
                <p className="font-semibold">
                  ✓ {t.newTask}
                </p>

                <p className="mt-1 text-sm text-slate-400">
                  {
                    t.taskDescription
                  }
                </p>
              </button>

              <button
                onClick={() =>
                  setType("project")
                }
                className="w-full rounded-2xl border border-slate-200 p-5 text-left transition hover:border-slate-400"
              >
                <p className="font-semibold">
                  ◇ {t.newProject}
                </p>

                <p className="mt-1 text-sm text-slate-400">
                  {
                    t.projectDescription
                  }
                </p>
              </button>
            </div>
          </>
        )}

        {type === "task" && (
          <TaskForm
            t={t}
            currentDate={currentDate}
            projects={projects}
            onBack={() =>
              setType("choose")
            }
            onCreate={
              onCreateTask
            }
          />
        )}

        {type === "project" && (
          <ProjectForm
            t={t}
            currentDate={currentDate}
            onBack={() =>
              setType("choose")
            }
            onCreate={
              onCreateProject
            }
          />
        )}
      </div>
    </div>
  );
}

function TaskForm({
  t,
  currentDate,
  projects,
  onBack,
  onCreate,
}: {
  t: (typeof translations)[Language];
  currentDate: string;
  projects: Project[];
  onBack: () => void;
  onCreate: (
    task: NewTask
  ) => void | Promise<void>;
}) {
  const [title, setTitle] =
    useState("");

  const [description, setDescription] =
    useState("");

  const [taskType, setTaskType] =
    useState<TaskType>("multi_day");

  const [startDate, setStartDate] =
    useState(currentDate);

  const [endDate, setEndDate] =
    useState(currentDate);

  const [time, setTime] =
    useState("");

  const [allDay, setAllDay] =
    useState(false);

  const [category, setCategory] =
    useState<CategoryName>("study");

  const [projectId, setProjectId] =
    useState<string | null>(null);

  const submit = (
    event: FormEvent
  ) => {
    event.preventDefault();

    if (!title.trim()) {
      return;
    }

    onCreate({
      title: title.trim(),
      description: description.trim(),
      startDate,
      endDate:
        taskType === "long_term"
          ? null
          : endDate,
      time: allDay ? "" : time,
      allDay,
      category,
      completed: false,
      completedAt: null,
      taskType,
      projectId,
    });
  };

  return (
    <form onSubmit={submit}>
      <ModalHeader
        title={t.newTask}
        onBack={onBack}
      />

      <div className="space-y-5">
        <input
          autoFocus
          value={title}
          onChange={(event) =>
            setTitle(event.target.value)
          }
          placeholder={t.taskName}
          className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 outline-none"
        />

        <textarea
          value={description}
          onChange={(event) =>
            setDescription(event.target.value)
          }
          placeholder={`${t.description} (${t.optional})`}
          className="min-h-24 w-full resize-none rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 outline-none"
        />

        <div className="grid grid-cols-2 gap-2 rounded-2xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() =>
              setTaskType("multi_day")
            }
            className={`rounded-xl px-3 py-2.5 text-sm ${
              taskType === "multi_day"
                ? "bg-white font-medium shadow-sm"
                : "text-slate-500"
            }`}
          >
            {t.multiDayTask}
          </button>

          <button
            type="button"
            onClick={() =>
              setTaskType("long_term")
            }
            className={`rounded-xl px-3 py-2.5 text-sm ${
              taskType === "long_term"
                ? "bg-white font-medium shadow-sm"
                : "text-slate-500"
            }`}
          >
            {t.longTermTask}
          </button>
        </div>

        <p className="rounded-2xl bg-slate-50 px-4 py-3 text-xs leading-5 text-slate-400">
          {taskType === "long_term"
            ? t.longTermTaskDescription
            : t.multiDayTaskDescription}
        </p>

        <label className="block">
          <span className="mb-2 block text-sm text-slate-500">
            {t.startDate}
          </span>

          <input
            type="date"
            value={startDate}
            onChange={(event) => {
              const value =
                event.target.value;

              setStartDate(value);

              if (endDate < value) {
                setEndDate(value);
              }
            }}
            className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3"
          />
        </label>

        {taskType === "multi_day" && (
          <label className="block">
            <span className="mb-2 block text-sm text-slate-500">
              {t.endDate}
            </span>

            <input
              type="date"
              min={startDate}
              value={endDate}
              onChange={(event) =>
                setEndDate(
                  event.target.value
                )
              }
              className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3"
            />
          </label>
        )}

        <label className="block">
          <span className="mb-2 block text-sm text-slate-500">
            {t.time}
          </span>

          <input
            type="time"
            value={time}
            disabled={allDay}
            onChange={(event) =>
              setTime(event.target.value)
            }
            className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 disabled:opacity-40"
          />
        </label>

        <label className="flex items-center justify-between rounded-2xl bg-slate-50 px-4 py-3">
          <span>{t.allDay}</span>

          <input
            type="checkbox"
            checked={allDay}
            onChange={(event) =>
              setAllDay(
                event.target.checked
              )
            }
          />
        </label>

        <CategoryPicker
          t={t}
          value={category}
          setValue={setCategory}
        />

        <ProjectPicker
          t={t}
          projects={projects}
          value={projectId}
          setValue={setProjectId}
        />
      </div>

      <ModalActions
        cancel={t.cancel}
        submit={t.createTask}
        onCancel={onBack}
        disabled={!title.trim()}
      />
    </form>
  );
}

function ProjectForm({
  t,
  currentDate,
  onBack,
  onCreate,
}: {
  t: (typeof translations)[Language];
  currentDate: string;
  onBack: () => void;
  onCreate: (
    project: NewProject
  ) => void | Promise<void>;
}) {
  const [title, setTitle] =
    useState("");

  const [
    description,
    setDescription,
  ] = useState("");

  const [
    startDate,
    setStartDate,
  ] = useState(currentDate);

  const [endDate, setEndDate] =
    useState(currentDate);

  const [category, setCategory] =
    useState<CategoryName>(
      "project"
    );

  const submit = (
    event: FormEvent
  ) => {
    event.preventDefault();

    if (!title.trim()) {
      return;
    }

    onCreate({
      title: title.trim(),
      description:
        description.trim(),
      startDate,
      endDate,
      category,
      completed: false,
      progress: 0,
    });
  };

  return (
    <form onSubmit={submit}>
      <ModalHeader
        title={t.newProject}
        onBack={onBack}
      />

      <div className="space-y-5">
        <input
          autoFocus
          value={title}
          onChange={(event) =>
            setTitle(
              event.target.value
            )
          }
          placeholder={
            t.projectName
          }
          className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 outline-none"
        />

        <textarea
          value={description}
          onChange={(event) =>
            setDescription(
              event.target.value
            )
          }
          placeholder={`${t.description} (${t.optional})`}
          className="min-h-24 w-full resize-none rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 outline-none"
        />

        <label className="block">
          <span className="mb-2 block text-sm text-slate-500">
            {t.startDate}
          </span>

          <input
            type="date"
            value={startDate}
            onChange={(event) =>
              setStartDate(
                event.target.value
              )
            }
            className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3"
          />
        </label>

        <label className="block">
          <span className="mb-2 block text-sm text-slate-500">
            {t.endDate}
          </span>

          <input
            type="date"
            min={startDate}
            value={endDate}
            onChange={(event) =>
              setEndDate(
                event.target.value
              )
            }
            className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3"
          />
        </label>

        <CategoryPicker
          t={t}
          value={category}
          setValue={setCategory}
        />
      </div>

      <ModalActions
        cancel={t.cancel}
        submit={
          t.createProject
        }
        onCancel={onBack}
        disabled={
          !title.trim()
        }
      />
    </form>
  );
}

function EditTaskModal({
  t,
  task,
  projects,
  onClose,
  onSave,
}: {
  t: (typeof translations)[Language];
  task: Task;
  projects: Project[];
  onClose: () => void;
  onSave: (changes: NewTask) => void | Promise<void>;
}) {
  const [title, setTitle] =
    useState(task.title);

  const [description, setDescription] =
    useState(task.description);

  const [taskType, setTaskType] =
    useState<TaskType>(task.taskType);

  const [startDate, setStartDate] =
    useState(task.startDate);

  const [endDate, setEndDate] =
    useState(task.endDate ?? task.startDate);

  const [time, setTime] =
    useState(task.time);

  const [allDay, setAllDay] =
    useState(task.allDay);

  const [category, setCategory] =
    useState<CategoryName>(task.category);

  const [projectId, setProjectId] =
    useState<string | null>(task.projectId);

  const [saving, setSaving] =
    useState(false);

  const submit = async (
    event: FormEvent
  ) => {
    event.preventDefault();

    if (!title.trim() || saving) {
      return;
    }

    setSaving(true);

    try {
      await onSave({
        title: title.trim(),
        description: description.trim(),
        startDate,
        endDate:
          taskType === "long_term"
            ? null
            : endDate,
        time: allDay ? "" : time,
        allDay,
        category,
        completed: task.completed,
        completedAt: task.completedAt,
        taskType,
        projectId,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      onMouseDown={onClose}
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/30 p-0 backdrop-blur-sm sm:items-center sm:p-6"
    >
      <form
        onSubmit={submit}
        onMouseDown={(event) =>
          event.stopPropagation()
        }
        className="max-h-[88vh] w-full overflow-y-scroll overscroll-contain rounded-t-[32px] bg-white p-6 text-slate-900 shadow-2xl sm:max-w-lg sm:rounded-[32px]"
        style={{ scrollbarGutter: "stable" }}
      >
        <div className="mb-6 flex items-center justify-between">
          <h3 className="text-2xl font-bold">
            {t.editTask}
          </h3>

          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-xl"
          >
            ×
          </button>
        </div>

        <div className="space-y-5">
          <input
            autoFocus
            value={title}
            onChange={(event) =>
              setTitle(event.target.value)
            }
            placeholder={t.taskName}
            className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 outline-none"
          />

          <textarea
            value={description}
            onChange={(event) =>
              setDescription(
                event.target.value
              )
            }
            placeholder={`${t.description} (${t.optional})`}
            className="min-h-24 w-full resize-none rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 outline-none"
          />

          <div className="grid grid-cols-2 gap-2 rounded-2xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() =>
                setTaskType("multi_day")
              }
              className={`rounded-xl px-3 py-2.5 text-sm ${
                taskType === "multi_day"
                  ? "bg-white font-medium shadow-sm"
                  : "text-slate-500"
              }`}
            >
              {t.multiDayTask}
            </button>

            <button
              type="button"
              onClick={() =>
                setTaskType("long_term")
              }
              className={`rounded-xl px-3 py-2.5 text-sm ${
                taskType === "long_term"
                  ? "bg-white font-medium shadow-sm"
                  : "text-slate-500"
              }`}
            >
              {t.longTermTask}
            </button>
          </div>

          <p className="rounded-2xl bg-slate-50 px-4 py-3 text-xs leading-5 text-slate-400">
            {taskType === "long_term"
              ? t.longTermTaskDescription
              : t.multiDayTaskDescription}
          </p>

          <label className="block">
            <span className="mb-2 block text-sm text-slate-500">
              {t.startDate}
            </span>

            <input
              type="date"
              value={startDate}
              onChange={(event) => {
                const value =
                  event.target.value;

                setStartDate(value);

                if (endDate < value) {
                  setEndDate(value);
                }
              }}
              className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3"
            />
          </label>

          {taskType === "multi_day" && (
            <label className="block">
              <span className="mb-2 block text-sm text-slate-500">
                {t.endDate}
              </span>

              <input
                type="date"
                min={startDate}
                value={endDate}
                onChange={(event) =>
                  setEndDate(
                    event.target.value
                  )
                }
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3"
              />
            </label>
          )}

          <label className="block">
            <span className="mb-2 block text-sm text-slate-500">
              {t.time}
            </span>

            <input
              type="time"
              value={time}
              disabled={allDay}
              onChange={(event) =>
                setTime(event.target.value)
              }
              className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 disabled:opacity-40"
            />
          </label>

          <label className="flex items-center justify-between rounded-2xl bg-slate-50 px-4 py-3">
            <span>{t.allDay}</span>

            <input
              type="checkbox"
              checked={allDay}
              onChange={(event) =>
                setAllDay(
                  event.target.checked
                )
              }
            />
          </label>

          <CategoryPicker
            t={t}
            value={category}
            setValue={setCategory}
          />

          <ProjectPicker
            t={t}
            projects={projects}
            value={projectId}
            setValue={setProjectId}
          />
        </div>

        <div className="mt-8 flex gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-2xl bg-slate-100 px-4 py-3 font-medium"
          >
            {t.cancel}
          </button>

          <button
            type="submit"
            disabled={!title.trim() || saving}
            className="accent-bg flex-[1.5] rounded-2xl px-4 py-3 font-medium disabled:opacity-30"
          >
            {t.saveChanges}
          </button>
        </div>
      </form>
    </div>
  );
}

function EditProjectModal({
  t,
  project,
  onClose,
  onSave,
}: {
  t: (typeof translations)[Language];
  project: Project;
  onClose: () => void;
  onSave: (changes: NewProject) => void | Promise<void>;
}) {
  const [title, setTitle] =
    useState(project.title);
  const [description, setDescription] =
    useState(project.description);
  const [startDate, setStartDate] =
    useState(project.startDate);
  const [endDate, setEndDate] =
    useState(project.endDate);
  const [category, setCategory] =
    useState<CategoryName>(project.category);
  const [progress, setProgress] =
    useState(project.progress);
  const [saving, setSaving] =
    useState(false);

  const submit = async (
    event: FormEvent
  ) => {
    event.preventDefault();

    if (!title.trim() || saving) {
      return;
    }

    setSaving(true);

    try {
      await onSave({
        title: title.trim(),
        description: description.trim(),
        startDate,
        endDate,
        category,
        completed:
          progress === 100
            ? true
            : project.completed && progress === 100,
        progress,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      onMouseDown={onClose}
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/30 p-0 backdrop-blur-sm sm:items-center sm:p-6"
    >
      <form
        onSubmit={submit}
        onMouseDown={(event) =>
          event.stopPropagation()
        }
        className="max-h-[88vh] w-full overflow-y-scroll overscroll-contain rounded-t-[32px] bg-white p-6 text-slate-900 shadow-2xl sm:max-w-lg sm:rounded-[32px]"
        style={{ scrollbarGutter: "stable" }}
      >
        <div className="mb-6 flex items-center justify-between">
          <h3 className="text-2xl font-bold">
            {t.editProject}
          </h3>

          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-xl"
          >
            ×
          </button>
        </div>

        <div className="space-y-5">
          <input
            autoFocus
            value={title}
            onChange={(event) =>
              setTitle(event.target.value)
            }
            placeholder={t.projectName}
            className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 outline-none"
          />

          <textarea
            value={description}
            onChange={(event) =>
              setDescription(event.target.value)
            }
            placeholder={`${t.description} (${t.optional})`}
            className="min-h-24 w-full resize-none rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 outline-none"
          />

          <label className="block">
            <span className="mb-2 block text-sm text-slate-500">
              {t.startDate}
            </span>

            <input
              type="date"
              value={startDate}
              onChange={(event) => {
                const value =
                  event.target.value;
                setStartDate(value);

                if (endDate < value) {
                  setEndDate(value);
                }
              }}
              className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3"
            />
          </label>

          <label className="block">
            <span className="mb-2 block text-sm text-slate-500">
              {t.endDate}
            </span>

            <input
              type="date"
              min={startDate}
              value={endDate}
              onChange={(event) =>
                setEndDate(event.target.value)
              }
              className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3"
            />
          </label>

          <CategoryPicker
            t={t}
            value={category}
            setValue={setCategory}
          />

          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-sm text-slate-500">
                {t.todayProgress}
              </span>

              <span className="text-sm font-semibold">
                {progress}%
              </span>
            </div>

            <input
              type="range"
              min="0"
              max="100"
              step="5"
              value={progress}
              onChange={(event) =>
                setProgress(
                  Number(event.target.value)
                )
              }
              className="accent-check w-full"
            />
          </div>
        </div>

        <div className="mt-8 flex gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-2xl bg-slate-100 px-4 py-3 font-medium"
          >
            {t.cancel}
          </button>

          <button
            type="submit"
            disabled={!title.trim() || saving}
            className="accent-bg flex-[1.5] rounded-2xl px-4 py-3 font-medium disabled:opacity-30"
          >
            {t.saveChanges}
          </button>
        </div>
      </form>
    </div>
  );
}

function ProjectPicker({
  t,
  projects,
  value,
  setValue,
}: {
  t: (typeof translations)[Language];
  projects: Project[];
  value: string | null;
  setValue: (value: string | null) => void;
}) {
  return (
    <label className="block">
      <span className="mb-2 block text-sm text-slate-500">
        {t.belongProject}
      </span>

      <select
        value={value ?? ""}
        onChange={(event) =>
          setValue(
            event.target.value
              ? event.target.value
              : null
          )
        }
        className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 outline-none"
      >
        <option value="">
          {t.noProject}
        </option>

        {projects
          .filter((project) => !project.completed)
          .map((project) => (
            <option
              key={project.id}
              value={project.id}
            >
              {project.title}
            </option>
          ))}
      </select>
    </label>
  );
}

function CategoryPicker({
  t,
  value,
  setValue,
}: {
  t: (typeof translations)[Language];
  value: CategoryName;
  setValue: (
    value: CategoryName
  ) => void;
}) {
  const items: {
    value: CategoryName;
    label: string;
  }[] = [
    {
      value: "study",
      label: t.study,
    },
    {
      value: "work",
      label: t.work,
    },
    {
      value: "project",
      label:
        t.projectCategory,
    },
    {
      value: "health",
      label: t.health,
    },
    {
      value: "life",
      label: t.life,
    },
  ];

  return (
    <div>
      <p className="mb-3 text-sm text-slate-500">
        {t.category}
      </p>

      <div className="flex flex-wrap gap-2">
        {items.map(
          (item) => {
            const style =
              categoryStyles[
                item.value
              ];

            return (
              <button
                type="button"
                key={item.value}
                onClick={() =>
                  setValue(
                    item.value
                  )
                }
                className={`rounded-full px-4 py-2 text-sm ${
                  value ===
                  item.value
                    ? `${style.bg} ${style.text}`
                    : "bg-slate-100 text-slate-500"
                }`}
              >
                {item.label}
              </button>
            );
          }
        )}
      </div>
    </div>
  );
}

function TaskItem({
  task,
  t,
  language,
  toggleTask,
  deleteTask,
  editTask,
  dark,
}: {
  task: Task;
  t: (typeof translations)[Language];
  language: Language;
  toggleTask: (
    id: string
  ) => void | Promise<void>;
  deleteTask: (
    id: string
  ) => void | Promise<void>;
  editTask: (task: Task) => void;
  dark: boolean;
}) {
  const style =
    categoryStyles[
      task.category
    ];

  return (
    <div
      className={`flex w-full items-center gap-2 flow-task-row border-b py-1 transition-colors ${
        dark
          ? "border-slate-800 hover:bg-slate-800/40"
          : "border-slate-100 hover:bg-slate-50/70"
      }`}
    >
      <button
        onClick={() =>
          toggleTask(task.id)
        }
        aria-pressed={task.completed}
        className="flex min-h-11 min-w-0 flex-1 items-center gap-3 px-2 py-1 text-left"
      >
        <div
          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border text-xs ${
            task.completed
              ? "accent-bg accent-border"
              : "border-slate-300"
          }`}
        >
          {task.completed
            ? "✓"
            : ""}
        </div>

        <div className="min-w-0 flex-1">
          <p
            className={`font-medium ${
              task.completed
                ? "text-slate-400 line-through"
                : ""
            }`}
          >
            {task.title}
          </p>

          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="text-xs text-slate-400">
              {formatDateRange(
                task.startDate,
                task.endDate,
                language
              )}
            </span>

            {task.time && (
              <span className="text-xs text-slate-400">
                {task.time}
              </span>
            )}

            <span
              className={`rounded px-1.5 py-0.5 text-xs ${style.bg} ${style.text}`}
            >
              {getCategoryName(
                task.category,
                t
              )}
            </span>
          </div>
        </div>
      </button>

      <div className="flex shrink-0 items-center gap-1">
        <button
          onClick={() =>
            editTask(task)
          }
          className="accent-text accent-hover flex h-11 w-11 sm:h-9 sm:w-9 items-center justify-center rounded-xl transition"
          aria-label={t.edit}
          title={t.edit}
        >
          ✎
        </button>

        <button
          onClick={() =>
            deleteTask(task.id)
          }
          className="flex h-11 w-11 sm:h-9 sm:w-9 items-center justify-center rounded-xl text-lg text-slate-400 transition hover:bg-red-50 hover:text-red-500"
          aria-label={t.delete}
          title={t.delete}
        >
          ×
        </button>
      </div>
    </div>
  );
}

function ProjectItem({
  project,
  language,
  tasks = [],
  t,
}: {
  project: Project;
  language: Language;
  tasks?: Task[];
  t?: (typeof translations)[Language];
}) {
  const completedTasks =
    tasks.filter((task) => task.completed).length;

  const automaticProgress =
    tasks.length > 0
      ? Math.round(
          (completedTasks / tasks.length) * 100
        )
      : project.progress;

  return (
    <div>
      <div className="mb-3 flex justify-between">
        <p className="text-xs text-slate-400">
          {formatDateRange(
            project.startDate,
            project.endDate,
            language
          )}
        </p>

        <span className="text-sm font-semibold text-slate-500">
          {automaticProgress}%
        </span>
      </div>

      <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
        <div
          className="accent-fill h-full rounded-full"
          style={{
            width: `${automaticProgress}%`,
          }}
        />
      </div>

      {t && (
        <div className="mt-5">
          <p className="mb-2 text-xs font-medium text-slate-400">
            {t.subTasks}
          </p>

          {tasks.length === 0 ? (
            <p className="text-xs text-slate-400">
              {t.noSubTasks}
            </p>
          ) : (
            <div className="space-y-2">
              {tasks.slice(0, 5).map((task) => (
                <div
                  key={task.id}
                  className="flex items-center gap-2 text-sm"
                >
                  <span
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                      task.completed
                        ? "accent-bg accent-border text-[10px]"
                        : "border-slate-300"
                    }`}
                  >
                    {task.completed ? "✓" : ""}
                  </span>

                  <span
                    className={
                      task.completed
                        ? "text-slate-400 line-through"
                        : ""
                    }
                  >
                    {task.title}
                  </span>
                </div>
              ))}

              {tasks.length > 5 && (
                <p className="text-xs text-slate-400">
                  +{tasks.length - 5}
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function SmallCalendar({
  language,
  currentDate,
}: {
  language: Language;
  currentDate: string;
}) {
  const [month, setMonth] = useState(() => startOfMonth(new Date(`${currentDate}T12:00:00`)));
  const days = createMonthCalendar(month);
  const previous = language === "zh" ? "上个月" : language === "es" ? "Mes anterior" : "Previous month";
  const next = language === "zh" ? "下个月" : language === "es" ? "Mes siguiente" : "Next month";

  return (
    <>
      <div className="mb-5 flex items-center justify-between">
        <button
          aria-label={previous}
          onClick={() =>
            setMonth((current) =>
              addMonths(current, -1)
            )
          }
          className="accent-soft flex h-9 w-9 items-center justify-center rounded-xl text-xl transition"
        >
          ‹
        </button>

        <p className="font-semibold">
          {formatMonthTitle(month, language)}
        </p>

        <button
          aria-label={next}
          onClick={() =>
            setMonth((current) =>
              addMonths(current, 1)
            )
          }
          className="accent-soft flex h-9 w-9 items-center justify-center rounded-xl text-xl transition"
        >
          ›
        </button>
      </div>

      <div className="grid grid-cols-7 text-center text-xs text-slate-400">
        {getWeekdayLabels(language, true).map((day, index) => (
          <div
            key={`${day}-${index}`}
            className="py-2"
          >
            {day}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1">
        {days.map((dayInfo, index) => {
          const isToday =
            dayInfo.dateString === currentDate;

          const label = formatFullDate(dayInfo.dateString, language);
          if (dayInfo.currentMonth) {
            return (
              <span key={dayInfo.dateString} aria-label={label} aria-current={isToday ? "date" : undefined}
                className={`flex min-h-9 items-center justify-center rounded-lg text-sm ${isToday ? "accent-bg font-semibold" : ""}`}>
                {dayInfo.day}
              </span>
            );
          }
          return (
            <button key={dayInfo.dateString} type="button" aria-label={label}
              onClick={() => setMonth(startOfMonth(dayInfo.date))}
              className="flow-calendar-adjacent accent-hover flex min-h-9 items-center justify-center rounded-lg text-sm">
              {dayInfo.day}
            </button>
          );
        })}
      </div>
    </>
  );
}

function DynamicCalendar({
  tasks,
  projects,
  language,
  dark,
  currentDate,
}: {
  tasks: Task[];
  projects: Project[];
  language: Language;
  dark: boolean;
  currentDate: string;
}) {
  const [month, setMonth] = useState(() => startOfMonth(new Date(`${currentDate}T12:00:00`)));
  const days = createMonthCalendar(month);

  return (
    <>
      <div className="mb-7 flex items-center justify-between">
        <button
          onClick={() =>
            setMonth((current) =>
              addMonths(current, -1)
            )
          }
          className="accent-soft rounded-xl px-4 py-2 text-xl transition"
        >
          ‹
        </button>

        <div className="text-center">
          <h3 className="text-xl font-semibold">
            {formatMonthTitle(month, language)}
          </h3>

          <button
            onClick={() =>
              setMonth(startOfMonth(new Date(`${currentDate}T12:00:00`)))
            }
            className="accent-text mt-1 text-xs font-medium"
          >
            {language === "zh"
              ? "今天"
              : language === "es"
                ? "Hoy"
                : "Today"}
          </button>
        </div>

        <button
          onClick={() =>
            setMonth((current) =>
              addMonths(current, 1)
            )
          }
          className="accent-soft rounded-xl px-4 py-2 text-xl transition"
        >
          ›
        </button>
      </div>

      <div className="grid grid-cols-7 border-b border-slate-100 pb-3 text-center text-xs text-slate-400">
        {getWeekdayLabels(language, false).map((day) => (
          <div key={day}>{day}</div>
        ))}
      </div>

      <div className="grid grid-cols-7">
        {days.map((dayInfo, index) => {
          const date = dayInfo.dateString;

          const dayTasks = tasks.filter(
            (task) => {
              if (
                task.taskType === "long_term"
              ) {
                if (task.completed) {
                  return (
                    !!task.completedAt &&
                    task.completedAt === date
                  );
                }

                return (
                  task.startDate <= currentDate &&
                  date === currentDate
                );
              }

              return (
                task.startDate <= date &&
                !!task.endDate &&
                task.endDate >= date
              );
            }
          );

          const dayProjects = projects.filter(
            (project) =>
              project.startDate <= date &&
              project.endDate >= date
          );

          const isToday = date === currentDate;

          return (
            <div
              key={index}
              className={`min-h-[110px] border-b border-r p-2 md:min-h-[140px] ${
                dark
                  ? "border-slate-800"
                  : "border-slate-100"
              } ${
                dayInfo.currentMonth
                  ? ""
                  : dark
                    ? "bg-slate-950/30"
                    : "bg-slate-50/60"
              }`}
            >
              <div
                className={`mb-2 flex h-8 w-8 items-center justify-center rounded-full text-sm ${
                  isToday
                    ? "accent-bg font-semibold"
                    : dayInfo.currentMonth
                      ? ""
                      : "text-slate-300"
                }`}
              >
                {dayInfo.day}
              </div>

              <div className="space-y-1">
                {dayProjects.map((project) => {
                  const style =
                    categoryStyles[
                      project.category
                    ];

                  return (
                    <div
                      key={`project-${project.id}`}
                      className={`truncate rounded-md px-2 py-1 text-[10px] font-medium ${style.bg} ${style.text}`}
                      title={project.title}
                    >
                      ◇ {project.title}
                    </div>
                  );
                })}

                {dayTasks.map((task) => {
                  const style =
                    categoryStyles[
                      task.category
                    ];

                  return (
                    <div
                      key={`task-${task.id}`}
                      className={`truncate rounded-md px-2 py-1 text-[10px] ${style.bg} ${style.text}`}
                      title={task.title}
                    >
                      {task.completed ? "✓ " : ""}
                      {task.title}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}

function SidebarItem({
  label,
  active = false,
  onClick,
  dark: _dark,
}: {
  label: string;
  active?: boolean;
  onClick?: () => void;
  dark: boolean;
}) {
  void _dark;
  return (
    <button
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className="flow-nav-item w-full rounded-lg px-3 text-left text-sm font-medium"
    >
      {label}
    </button>
  );
}

function MobileButton({
  label,
  active,
  onClick,
  expanded,
}: {
  label: string;
  active: boolean;
  expanded?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      aria-current={expanded === undefined && active ? "page" : undefined}
      aria-expanded={expanded}
      aria-controls={expanded ? "mobile-more" : undefined}
      data-selected={active || undefined}
      className="flow-nav-item min-w-0 rounded-md px-1 text-xs font-medium"
    >
      {label}
    </button>
  );
}

function MobileMoreItem({
  label,
  onClick,
  dark,
}: {
  label: string;
  onClick: () => void;
  dark: boolean;
}) {
  void dark;
  return (
    <button
      onClick={onClick}
      className={`flex w-full items-center justify-between rounded-2xl px-4 py-4 text-left text-sm font-medium transition ${
        "accent-soft"
      }`}
    >
      <span>{label}</span>
      <span className="text-slate-400">›</span>
    </button>
  );
}

function Card({
  children,
  dark,
}: {
  children: React.ReactNode;
  dark: boolean;
}) {
  return (
    <section
      className={`flow-panel p-4 sm:p-5 ${
        dark
          ? "bg-slate-900"
          : "bg-white"
      }`}
    >
      {children}
    </section>
  );
}

function PageHeader({
  title,
  subtitle,
  action,
  actionText,
}: {
  title: string;
  subtitle?: string;
  action?: () => void;
  actionText?: string;
}) {
  return (
    <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <div>
        {subtitle && (
          <p className="text-sm text-slate-400">
            {subtitle}
          </p>
        )}

        <h2 className="text-3xl font-semibold tracking-tight">
          {title}
        </h2>
      </div>

      {action && (
        <button
          onClick={action}
          className="accent-bg flow-press min-h-11 px-4 text-sm font-semibold"
        >
          + {actionText}
        </button>
      )}
    </header>
  );
}

function ModalHeader({
  title,
  onBack,
}: {
  title: string;
  onBack: () => void;
}) {
  return (
    <div className="mb-6 flex items-center gap-3">
      <button
        type="button"
        onClick={onBack}
        className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100"
      >
        ‹
      </button>

      <h3 className="text-2xl font-bold">
        {title}
      </h3>
    </div>
  );
}

function ModalActions({
  cancel,
  submit,
  onCancel,
  disabled,
}: {
  cancel: string;
  submit: string;
  onCancel: () => void;
  disabled: boolean;
}) {
  return (
    <div className="mt-8 flex gap-3">
      <button
        type="button"
        onClick={onCancel}
        className="flex-1 rounded-2xl bg-slate-100 px-4 py-3 font-medium"
      >
        {cancel}
      </button>

      <button
        type="submit"
        disabled={disabled}
        className="accent-bg flex-[1.5] rounded-2xl px-4 py-3 font-medium disabled:opacity-30"
      >
        {submit}
      </button>
    </div>
  );
}

function EmptyState({
  text,
}: {
  text: string;
}) {
  return (
    <div className="px-2 py-4 text-sm text-slate-400">
      {text}
    </div>
  );
}

function getCategoryName(
  category: CategoryName,
  t: (typeof translations)[Language]
) {
  if (category === "study") {
    return t.study;
  }

  if (category === "work") {
    return t.work;
  }

  if (category === "project") {
    return t.projectCategory;
  }

  if (category === "health") {
    return t.health;
  }

  return t.life;
}

function mapMemoRow(row: Record<string, unknown>): Memo {
  return {
    id: String(row.id),
    title: String(row.title ?? ""),
    content: String(row.content ?? ""),
    createdAt: String(row.created_at ?? ""),
    updatedAt: String(row.updated_at ?? row.created_at ?? ""),
  };
}

function mapLeetCodeRow(row: Record<string, unknown>): LeetCodeProblem {
  const difficulty = row.difficulty === "medium" || row.difficulty === "hard" ? row.difficulty : "easy";
  return {
    id: String(row.id),
    problemNumber: Number(row.problem_number),
    title: String(row.title ?? ""),
    difficulty,
    topic: String(row.topic ?? ""),
    plannedDate: String(row.planned_date ?? ""),
    completed: Boolean(row.completed),
    completedAt: row.completed_at ? String(row.completed_at) : null,
  };
}

function mapRecurringPlanRow(row: Record<string, unknown>): RecurringPlan {
  return { id: String(row.id), title: String(row.title ?? ""), description: String(row.description ?? ""), category: row.category as RecurringPlan["category"], startDate: String(row.start_date ?? ""), recurrenceType: row.recurrence_type as RecurringPlan["recurrenceType"], intervalValue: Number(row.interval_value ?? 1), weekdays: Array.isArray(row.weekdays) ? row.weekdays.map(Number) : [], dayOfMonth: row.day_of_month == null ? null : Number(row.day_of_month), endDate: row.end_date ? String(row.end_date) : null, active: Boolean(row.active) };
}

function mapRecurringCompletionRow(row: Record<string, unknown>): RecurringPlanCompletion {
  return { id: String(row.id), planId: String(row.plan_id), occurrenceDate: String(row.occurrence_date ?? ""), completedAt: String(row.completed_at ?? "") };
}

function mapRecurringAdjustmentRow(row: Record<string, unknown>): RecurringPlanAdjustment {
  return { id: String(row.id), planId: String(row.plan_id), effectiveDate: String(row.effective_date ?? ""), shiftDays: Number(row.shift_days ?? 1), createdAt: String(row.created_at ?? "") };
}

function getLocalDateString(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function startOfMonth(date: Date) {
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    1,
    12,
    0,
    0
  );
}

function addMonths(date: Date, amount: number) {
  return new Date(
    date.getFullYear(),
    date.getMonth() + amount,
    1,
    12,
    0,
    0
  );
}

function createMonthCalendar(month: Date) {
  const year = month.getFullYear();
  const monthIndex = month.getMonth();

  // Monday-first calendar.
  const firstWeekday =
    (new Date(year, monthIndex, 1, 12).getDay() + 6) % 7;

  const startDate = new Date(
    year,
    monthIndex,
    1 - firstWeekday,
    12
  );

  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(startDate);
    date.setDate(startDate.getDate() + index);

    return {
      date,
      dateString: getLocalDateString(date),
      day: date.getDate(),
      currentMonth: date.getMonth() === monthIndex,
    };
  });
}

function formatMonthTitle(
  date: Date,
  language: Language
) {
  const locale =
    language === "zh"
      ? "zh-CN"
      : language === "es"
        ? "es-ES"
        : "en-US";

  return new Intl.DateTimeFormat(locale, {
    year: "numeric",
    month: "long",
  }).format(date);
}

function getWeekdayLabels(
  language: Language,
  short: boolean
) {
  if (short) {
    if (language === "zh") {
      return ["一", "二", "三", "四", "五", "六", "日"];
    }

    if (language === "es") {
      return ["L", "M", "X", "J", "V", "S", "D"];
    }

    return ["M", "T", "W", "T", "F", "S", "S"];
  }

  if (language === "zh") {
    return ["周一", "周二", "周三", "周四", "周五", "周六", "周日"];
  }

  if (language === "es") {
    return ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
  }

  return ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
}

function formatFileSize(bytes: number) {
  if (!bytes) {
    return "0 B";
  }

  const units = [
    "B",
    "KB",
    "MB",
    "GB",
  ];

  const index = Math.min(
    Math.floor(
      Math.log(bytes) /
        Math.log(1024)
    ),
    units.length - 1
  );

  const value =
    bytes /
    Math.pow(
      1024,
      index
    );

  return `${value.toFixed(
    index === 0 ? 0 : 1
  )} ${units[index]}`;
}

function formatProjectItemDate(
  value: string,
  language: Language
) {
  const locale =
    language === "zh"
      ? "zh-CN"
      : language === "es"
        ? "es-ES"
        : "en-US";

  return new Intl.DateTimeFormat(
    locale,
    {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }
  ).format(
    new Date(value)
  );
}

function formatDateRange(
  start: string,
  end: string | null,
  language: Language
) {
  if (!end) {
    return `${formatShortDate(
      start,
      language
    )} → ∞`;
  }

  if (start === end) {
    return formatShortDate(
      start,
      language
    );
  }

  return `${formatShortDate(
    start,
    language
  )} → ${formatShortDate(
    end,
    language
  )}`;
}

function formatShortDate(
  date: string,
  language: Language
) {
  const locale =
    language === "zh"
      ? "zh-CN"
      : language === "es"
        ? "es-ES"
        : "en-US";

  return new Intl.DateTimeFormat(
    locale,
    {
      month: "short",
      day: "numeric",
    }
  ).format(
    new Date(
      `${date}T12:00:00`
    )
  );
}

function formatFullDate(
  date: string,
  language: Language
) {
  const locale =
    language === "zh"
      ? "zh-CN"
      : language === "es"
        ? "es-ES"
        : "en-US";

  return new Intl.DateTimeFormat(
    locale,
    {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
    }
  ).format(
    new Date(
      `${date}T12:00:00`
    )
  );
}
