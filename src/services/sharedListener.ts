/**
 * Um listener por coleção, repartido entre todas as telas.
 * Quando a última tela sai, o listener ainda fica aberto por alguns minutos:
 * voltar para a página não relê a coleção inteira.
 */
const KEEP_ALIVE_MS = 5 * 60 * 1000;

interface Entry {
  subscribers: Set<(rows: any[]) => void>;
  rows?: any[];
  stop: () => void;
  timer?: ReturnType<typeof setTimeout>;
}

const entries = new Map<string, Entry>();

export function sharedListener<T>(
  key: string,
  start: (next: (rows: T[]) => void, fail: (error: Error) => void) => () => void,
  callback: (rows: T[]) => void
): () => void {
  let entry = entries.get(key);
  if (!entry) {
    const created: Entry = { subscribers: new Set(), stop: () => {} };
    entries.set(key, created);
    created.stop = start(
      (rows) => {
        created.rows = rows;
        // cada tela recebe a sua cópia: um .sort() em uma não mexe nas outras
        created.subscribers.forEach((fn) => fn([...rows]));
      },
      (error) => {
        if (import.meta.env.DEV) console.error(`Listener "${key}" falhou:`, error);
        if (entries.get(key) === created) entries.delete(key);
      }
    );
    entry = created;
  }

  const current = entry;
  if (current.timer) clearTimeout(current.timer);
  const subscriber = (rows: any[]) => callback(rows as T[]);
  current.subscribers.add(subscriber);
  if (current.rows) subscriber([...current.rows]);

  return () => {
    current.subscribers.delete(subscriber);
    if (current.subscribers.size > 0 || entries.get(key) !== current) return;
    current.timer = setTimeout(() => {
      current.stop();
      entries.delete(key);
    }, KEEP_ALIVE_MS);
  };
}

/** Fecha tudo (logout ou troca de painel). */
export function closeSharedListeners() {
  entries.forEach((e) => {
    if (e.timer) clearTimeout(e.timer);
    e.stop();
  });
  entries.clear();
}
