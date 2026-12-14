const base = { width: 17, height: 17, viewBox: "0 0 20 20", fill: "none", stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;

export function EditIcon() {
  return <svg {...base}><path d="M4 16l.8-3.4L13.6 3.8a1.6 1.6 0 0 1 2.3 0l.3.3a1.6 1.6 0 0 1 0 2.3L7.4 15.2 4 16z" /><path d="M12.2 5.2l2.6 2.6" /></svg>;
}

export function CloseIcon() {
  return <svg {...base}><path d="M5 5l10 10M15 5L5 15" /></svg>;
}

export function CheckIcon() {
  return <svg {...base} width={12} height={12} strokeWidth={2.4}><path d="M4 10.5l4 4 8-9" /></svg>;
}

export function ChevronIcon({ back = false }: { back?: boolean }) {
  return <svg {...base}><path d={back ? "M12 4.5L6.5 10l5.5 5.5" : "M8 4.5l5.5 5.5L8 15.5"} /></svg>;
}
