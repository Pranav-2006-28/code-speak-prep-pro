// Generic localStorage-backed collection store.
// Mirrors what a REST/Mongo backend would expose so the UI never has to change.

export interface Identified {
  _id: string;
  createdAt?: string;
  updatedAt?: string;
}

function read<T>(key: string): T[] {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "[]") as T[];
  } catch {
    return [];
  }
}
function write<T>(key: string, rows: T[]) {
  localStorage.setItem(key, JSON.stringify(rows));
}

export function makeStore<T extends Identified>(key: string) {
  return {
    list(filter?: (row: T) => boolean): T[] {
      const rows = read<T>(key);
      return filter ? rows.filter(filter) : rows;
    },
    get(id: string): T | undefined {
      return read<T>(key).find((r) => r._id === id);
    },
    insert(row: Omit<T, "_id" | "createdAt" | "updatedAt"> & Partial<Identified>): T {
      const rows = read<T>(key);
      const now = new Date().toISOString();
      const full = {
        _id: row._id ?? crypto.randomUUID(),
        createdAt: row.createdAt ?? now,
        updatedAt: now,
        ...row,
      } as T;
      rows.push(full);
      write(key, rows);
      return full;
    },
    update(id: string, patch: Partial<T>): T | undefined {
      const rows = read<T>(key);
      const i = rows.findIndex((r) => r._id === id);
      if (i === -1) return undefined;
      rows[i] = { ...rows[i], ...patch, updatedAt: new Date().toISOString() };
      write(key, rows);
      return rows[i];
    },
    remove(id: string): boolean {
      const rows = read<T>(key);
      const next = rows.filter((r) => r._id !== id);
      if (next.length === rows.length) return false;
      write(key, next);
      return true;
    },
    bulkInsert(items: T[]): number {
      const rows = read<T>(key);
      const now = new Date().toISOString();
      const merged = [
        ...rows,
        ...items.map((it) => ({
          ...it,
          _id: it._id ?? crypto.randomUUID(),
          createdAt: it.createdAt ?? now,
          updatedAt: now,
        })),
      ];
      write(key, merged);
      return items.length;
    },
    clear() {
      write(key, []);
    },
  };
}