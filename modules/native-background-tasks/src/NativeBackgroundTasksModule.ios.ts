import { AppState } from 'react-native';
import { getMMKVObject, setMMKVObject } from '@utils/mmkv/mmkv';
import { showToast } from '@utils/showToast';
import type { NativeBackgroundTaskRecord } from './NativeBackgroundTasksModule';
import { ForegroundTaskStore } from './ForegroundTaskStore';

const STORAGE_KEY = 'IOS_FOREGROUND_TASK_RECORDS_V1';
const queue = new ForegroundTaskStore({
  load: () => getMMKVObject<NativeBackgroundTaskRecord[]>(STORAGE_KEY) ?? [],
  save: records => setMMKVObject(STORAGE_KEY, records),
  isActive: () => AppState.currentState === 'active',
  // Let enqueue resolve and the React-side queue replace its temporary id first.
  defer: callback => {
    setTimeout(callback, 0);
  },
  makeId: () => `ios-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  report: (title, message) => showToast(title, message),
});

AppState.addEventListener('change', state => {
  if (state === 'active') queue.wake();
});

export default queue;
export type {
  NativeBackgroundTaskRecord,
  NativeBackgroundTaskSummary,
} from './NativeBackgroundTasksModule';
