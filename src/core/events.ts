// A tiny event bus so systems (giant, audio, stats) can react without knowing each other.
type Handler = (data: any) => void;
const map = new Map<string, Set<Handler>>();
export const on = (name: string, h: Handler) => { if (!map.has(name)) map.set(name, new Set()); map.get(name)!.add(h); };
export const emit = (name: string, data?: any) => { map.get(name)?.forEach(h => h(data)); };
