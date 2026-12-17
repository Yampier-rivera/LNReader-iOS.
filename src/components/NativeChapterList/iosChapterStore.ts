import type { ChapterRow } from '@modules/nitro-chapter-list';

type State = {
  rows: (ChapterRow | undefined)[];
  selected: ReadonlySet<number>;
  downloading: ReadonlySet<number>;
  highlighted?: number;
};
let sequence = 0;
const registry = new Map<string, IOSChapterStore>();

export class IOSChapterStore {
  readonly id = `chapter-list-ios-${++sequence}`;
  private state: State = {
    rows: [],
    selected: new Set(),
    downloading: new Set(),
  };
  private listeners = new Set<() => void>();

  register = () => {
    registry.set(this.id, this);
  };
  unregister = () => {
    registry.delete(this.id);
  };
  getSnapshot = () => this.state;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  private update(patch: Partial<State>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach(listener => listener());
  }
  reset(total: number) {
    this.update({
      rows: Array.from({ length: Math.max(0, total) }, () => undefined),
    });
  }
  setRows(start: number, rows: ChapterRow[]) {
    const all = this.state.rows.slice();
    rows.forEach((row, i) => {
      all[start + i] = row;
    });
    this.update({ rows: all });
  }
  updateRows(rows: ChapterRow[]) {
    const updates = new Map(rows.map(row => [row.id, row]));
    this.update({
      rows: this.state.rows.map(row =>
        row ? (updates.get(row.id) ?? row) : undefined,
      ),
    });
  }
  setSelected(ids: number[]) {
    this.update({ selected: new Set(ids) });
  }
  setDownloading(ids: number[]) {
    this.update({ downloading: new Set(ids) });
  }
  setHighlighted(highlighted?: number) {
    this.update({ highlighted });
  }
}

export const createIOSChapterStore = () => {
  const store = new IOSChapterStore();
  store.register();
  return store;
};

export const getIOSChapterStore = (id: string) => {
  const store = registry.get(id);
  if (!store) throw new Error('Missing chapter list store: ' + id);
  return store;
};
