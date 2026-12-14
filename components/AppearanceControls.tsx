"use client";

import { useId, useState } from "react";
import { defaultAppearance, normalizeHex, type Appearance, type AppearanceMode } from "@/lib/appearance";

const copy = {
  zh: ["外观模式", "跟随预设", "浅色", "深色", "跟随系统", "页面背景", "强调色", "恢复默认", "请输入有效的 HEX 颜色", "自定义颜色保存在此设备。"],
  en: ["Appearance mode", "Use preset", "Light", "Dark", "System", "Page background", "Accent color", "Reset defaults", "Enter a valid HEX color", "Custom colors are saved on this device."],
  es: ["Modo de apariencia", "Usar preajuste", "Claro", "Oscuro", "Sistema", "Fondo de página", "Color de énfasis", "Restablecer", "Introduce un color HEX válido", "Los colores personalizados se guardan en este dispositivo."],
} as const;
const modes: AppearanceMode[] = ["preset", "light", "dark", "system"];

function ColorField({ label, value, fallback, error, onChange }: {
  label: string;
  value: string;
  fallback: string;
  error: string;
  onChange: (value: string) => void;
}) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const invalid = draft !== null && draft !== "" && !normalizeHex(draft);
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">{label}</label>
      <div className="flex items-center gap-2">
        <input
          aria-label={`${label} · picker`}
          className="flow-color-picker"
          type="color"
          value={value || fallback}
          onChange={(event) => { setDraft(null); onChange(event.target.value); }}
        />
        <input
          id={id}
          className="flow-hex min-w-0 flex-1"
          spellCheck={false}
          autoComplete="off"
          value={draft ?? (value || fallback)}
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? `${id}-error` : undefined}
          onChange={(event) => {
            const next = event.target.value;
            setDraft(next);
            if (!next || /^#?[\da-f]{6}$/i.test(next.trim())) onChange(normalizeHex(next));
          }}
          onBlur={() => {
            if (draft === null) return;
            if (!draft || normalizeHex(draft)) {
              onChange(normalizeHex(draft));
              setDraft(null);
            }
          }}
          onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }}
        />
      </div>
      {invalid && <p id={`${id}-error`} className="flow-danger mt-1 text-sm text-red-700">{error}</p>}
    </div>
  );
}

export default function AppearanceControls({ language, appearance, background, accent, onChange }: {
  language: keyof typeof copy;
  appearance: Appearance;
  background: string;
  accent: string;
  onChange: (value: Appearance) => void;
}) {
  const words = copy[language];
  const [resetCount, setResetCount] = useState(0);
  return (
    <div className="flow-appearance mt-5 space-y-4 border-t pt-4">
      <fieldset>
        <legend className="mb-2 text-sm font-medium">{words[0]}</legend>
        <div className="flex flex-wrap gap-2">
          {modes.map((mode, index) => (
            <button key={mode} type="button" aria-pressed={appearance.mode === mode}
              className={`flow-press min-h-11 border px-3 text-sm ${appearance.mode === mode ? "accent-soft" : "accent-hover border-slate-200"}`}
              onClick={() => onChange({ ...appearance, mode })}>
              {words[index + 1]}
            </button>
          ))}
        </div>
      </fieldset>
      <div key={resetCount} className="grid gap-4 sm:grid-cols-2">
        <ColorField label={words[5]} value={appearance.background} fallback={background} error={words[8]}
          onChange={(value) => onChange({ ...appearance, background: value })} />
        <ColorField label={words[6]} value={appearance.accent} fallback={accent} error={words[8]}
          onChange={(value) => onChange({ ...appearance, accent: value })} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-slate-500">{words[9]}</p>
        <button type="button" className="flow-press accent-hover min-h-11 px-3 text-sm"
          onClick={() => { onChange(defaultAppearance); setResetCount((count) => count + 1); }}>
          {words[7]}
        </button>
      </div>
    </div>
  );
}
