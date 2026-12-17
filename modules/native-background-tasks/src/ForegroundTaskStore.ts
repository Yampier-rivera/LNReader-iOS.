import type {
  NativeBackgroundTaskRecord,
  NativeBackgroundTasksModule,
} from './NativeBackgroundTasksModule';

type Runner = (record: NativeBackgroundTaskRecord) => Promise<void>;
type Options = {
  load: () => NativeBackgroundTaskRecord[];
  save: (records: NativeBackgroundTaskRecord[]) => void;
  isActive: () => boolean;
  defer: (callback: () => void) => void;
  makeId: () => string;
  report: (title: string, message: string) => void;
};

/** Serial, persistent in-process queue. It does not claim iOS background execution. */
export class ForegroundTaskStore implements NativeBackgroundTasksModule {
  private records: NativeBackgroundTaskRecord[];
  private runner?: Runner;
  private activeId?: string;
  private scheduled = false;

  constructor(private readonly options: Options) {
    // A terminated app cannot know whether the previous operation completed.
    // Require an explicit resume and retain the last download checkpoint.
    this.records = options.load().map(record => ({
      ...record,
      state: 'paused',
    }));
    this.persist();
  }

  private persist() {
    this.options.save(this.records);
  }

  private edit(id: string, patch: Partial<NativeBackgroundTaskRecord>) {
    this.records = this.records.map(record =>
      record.id === id
        ? { ...record, ...patch, updatedAt: Date.now() }
        : record,
    );
    this.persist();
  }

  private remove(id: string) {
    this.records = this.records.filter(record => record.id !== id);
    this.persist();
  }

  setForegroundRunner(runner: Runner) {
    this.runner = runner;
  }

  wake() {
    if (
      this.scheduled ||
      this.activeId ||
      !this.runner ||
      !this.options.isActive()
    ) {
      return;
    }
    if (!this.records.some(record => record.state === 'queued')) {
      return;
    }
    this.scheduled = true;
    this.options.defer(() => {
      this.scheduled = false;
      void this.runNext();
    });
  }

  private async runNext() {
    if (this.activeId || !this.runner || !this.options.isActive()) {
      return;
    }
    const record = this.records.find(item => item.state === 'queued');
    if (!record) return;
    this.activeId = record.id;
    this.edit(record.id, { state: 'running', attempt: record.attempt + 1 });
    try {
      await this.runner({ ...record, state: 'running' });
    } catch (error) {
      // The app queue normally calls fail itself; cover a rejected runner too.
      await this.fail(
        record.id,
        error instanceof Error ? error.message : String(error),
        false,
      );
    } finally {
      this.activeId = undefined;
      this.wake();
    }
  }

  async getTasks() {
    return this.records.map(
      ({ payload: _payload, checkpoint: _checkpoint, ...summary }) => summary,
    );
  }

  async getTask(id: string) {
    const record = this.records.find(item => item.id === id);
    return record ? { ...record } : null;
  }

  async enqueue(
    type: string,
    payload: string,
    title: string,
    description: string,
    allowsDuplicates: boolean,
    _queueName: string,
  ) {
    const existing = this.records.find(record => record.type === type);
    if (!allowsDuplicates && existing) return existing.id;
    const id = this.options.makeId();
    const now = Date.now();
    this.records.push({
      id,
      type,
      payload,
      title,
      description,
      state: 'queued',
      attempt: 0,
      createdAt: now,
      updatedAt: now,
    });
    this.persist();
    this.wake();
    return id;
  }

  async pause(id: string) {
    this.edit(id, { state: 'paused' });
  }

  async resume(id: string) {
    const record = this.records.find(item => item.id === id);
    if (!record || record.state !== 'paused') return;
    if (this.activeId === id) {
      throw new Error(
        'Wait for the paused task to finish its current operation before resuming.',
      );
    }
    this.edit(id, { state: 'queued' });
    this.wake();
  }

  async cancel(id: string) {
    this.remove(id);
  }

  async updateProgress(id: string, progress: number, progressText: string) {
    const record = this.records.find(item => item.id === id);
    if (record?.state === 'running') {
      // The live UI already receives progress. Persist only checkpoints/state.
      Object.assign(record, { progress, progressText, updatedAt: Date.now() });
    }
  }

  async updateCheckpoint(id: string, checkpoint: string) {
    if (this.records.some(record => record.id === id)) {
      this.edit(id, { checkpoint });
    }
  }

  async postWarning(_id: string, title: string, message: string) {
    this.options.report(title, message);
  }

  async complete(id: string, _completionText: string) {
    if (this.records.find(record => record.id === id)?.state === 'running') {
      this.remove(id);
    }
  }

  async fail(id: string, error: string, _shouldRetry: boolean) {
    const record = this.records.find(item => item.id === id);
    if (record && record.state !== 'paused') {
      this.remove(id);
      this.options.report(record.title, error);
    }
  }

  async scheduleLibraryUpdates() {
    throw new Error(
      'Automatic background updates are not available in the iOS preview. Use manual update.',
    );
  }

  async cancelLibraryUpdates() {}

  async scheduleAutomaticBackups() {
    throw new Error(
      'Automatic background backups are not available in the iOS preview. Use manual backup.',
    );
  }

  async cancelAutomaticBackups() {}
}
