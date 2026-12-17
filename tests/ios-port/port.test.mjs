import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, copyFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';

const root = resolve(process.env.LNREADER_SOURCE || process.argv[2] || 'LNReader-iOS');
const { ForegroundTaskStore } = await import(pathToFileURL(join(root, 'modules/native-background-tasks/src/ForegroundTaskStore.ts')));
const { createIOSChapterStore, getIOSChapterStore } = await import(pathToFileURL(join(root, 'src/components/NativeChapterList/iosChapterStore.ts')));
const tick = () => new Promise(resolve => setImmediate(resolve));
function harness(restored = [], initiallyActive = true) {
  let active = initiallyActive;
  let next = 0;
  let saved = structuredClone(restored);
  const warnings = [];
  const scheduled = [];
  const queue = new ForegroundTaskStore({
    load: () => structuredClone(saved),
    save: records => { saved = structuredClone(records); },
    isActive: () => active,
    defer: callback => scheduled.push(callback),
    makeId: () => 'test-' + ++next,
    report: (title, message) => warnings.push({ title, message }),
  });
  return { queue, warnings, scheduled, get saved() { return saved; }, active(value) { active = value; queue.wake(); }, async start() { scheduled.shift()?.(); await tick(); } };
}
const enqueue = (q, name = 'DOWNLOAD_CHAPTER', allowDuplicates = true) =>
  q.enqueue(name, JSON.stringify({ name }), 'title', 'desc', allowDuplicates, 'test');
test('single foreground lane; second task starts after first completes', async () => {
  const h = harness();
  const order = [];
  h.queue.setForegroundRunner(async record => { order.push(record.id); await h.queue.complete(record.id, 'done'); });
  const a = await enqueue(h.queue);
  const b = await enqueue(h.queue);
  assert.equal(h.scheduled.length, 1);
  await h.start();
  assert.deepEqual(order, [a]);
  await h.start();
  assert.deepEqual(order, [a, b]);
  assert.deepEqual(await h.queue.getTasks(), []);
});
test('queued tasks wait while application is inactive', async () => {
  const h = harness([], false);
  let ran = false;
  h.queue.setForegroundRunner(async record => { ran = true; await h.queue.complete(record.id, 'done'); });
  await enqueue(h.queue);
  assert.equal(h.scheduled.length, 0);
  h.active(true);
  await h.start();
  assert.equal(ran, true);
});
test('restores previous tasks paused with their checkpoint', async () => {
  const h = harness();
  const id = await enqueue(h.queue);
  await h.queue.updateCheckpoint(id, '{"nextIndex":4}');
  const restored = harness(h.saved);
  assert.equal((await restored.queue.getTask(id)).state, 'paused');
  assert.equal((await restored.queue.getTask(id)).checkpoint, '{"nextIndex":4}');
  restored.queue.setForegroundRunner(async record => {
    assert.equal(record.checkpoint, '{"nextIndex":4}');
    await restored.queue.complete(record.id, 'done');
  });
  await restored.queue.resume(id);
  await restored.start();
  assert.equal(await restored.queue.getTask(id), null);
});
test('pausing active task retains it and blocks concurrent resume', async () => {
  const h = harness();
  const id = await enqueue(h.queue);
  let finish;
  h.queue.setForegroundRunner(async record => {
    await new Promise(resolve => { finish = resolve; });
    await h.queue.updateCheckpoint(record.id, 'new');
    await h.queue.fail(record.id, 'interrupted', false);
  });
  h.queue.wake();
  await h.start();
  await h.queue.pause(id);
  await assert.rejects(h.queue.resume(id));
  finish();
  await tick();
  assert.equal((await h.queue.getTask(id)).state, 'paused');
  assert.equal((await h.queue.getTask(id)).checkpoint, 'new');
  assert.equal(h.warnings.length, 0);
});
test('cancel queued task; never executes it', async () => {
  const h = harness();
  let ran = false;
  h.queue.setForegroundRunner(async () => { ran = true; });
  const id = await enqueue(h.queue);
  await h.queue.cancel(id);
  await h.start();
  assert.equal(ran, false);
});
test('nonduplicate task returns original id', async () => {
  const h = harness();
  const one = await enqueue(h.queue, 'UPDATE_LIBRARY', false);
  const two = await enqueue(h.queue, 'UPDATE_LIBRARY', false);
  assert.equal(one, two);
  assert.equal((await h.queue.getTasks()).length, 1);
});
test('failed operation is removed and reported; scheduled iOS background jobs reject', async () => {
  const h = harness();
  h.queue.setForegroundRunner(async () => { throw new Error('network'); });
  const id = await enqueue(h.queue);
  await h.start();
  assert.equal(await h.queue.getTask(id), null);
  assert.equal(h.warnings[0].message, 'network');
  await assert.rejects(h.queue.scheduleLibraryUpdates(), /not available/);
  await assert.rejects(h.queue.scheduleAutomaticBackups(), /not available/);
});
test('chapter store supports placeholder batches, progress edits, selection and cleanup', () => {
  const store = createIOSChapterStore();
  const row = {id: 1, name:'A', numberText:'1', releaseText:'', scanlator:'', progress:0, unread:true, bookmarked:false, downloaded:false};
  let changes = 0;
  const unsubscribe = store.subscribe(() => changes++);
  store.reset(3);
  assert.deepEqual(store.getSnapshot().rows, [undefined, undefined, undefined]);
  store.setRows(1, [row]);
  store.updateRows([{...row, downloaded:true, progress:20}]);
  store.setSelected([1]);
  store.setHighlighted(1);
  store.setDownloading([1]);
  assert.equal(store.getSnapshot().rows[1].progress, 20);
  assert.equal(store.getSnapshot().rows[1].downloaded, true);
  assert.deepEqual([...store.getSnapshot().selected], [1]);
  assert.equal(store.getSnapshot().highlighted, 1);
  assert.equal(changes, 6);
  assert.equal(getIOSChapterStore(store.id), store);
  unsubscribe();
  store.unregister();
  assert.throws(() => getIOSChapterStore(store.id));
});
test('reader asset generator emits exact bytes and MIME data URLs', () => {
  const folder = mkdtempSync(join(tmpdir(), 'lnreader-ios-test-'));
  try {
    mkdirSync(join(folder, 'scripts'), {recursive:true});
    copyFileSync(join(root, 'scripts/generate-ios-reader-assets.cjs'), join(folder, 'scripts/generate-ios-reader-assets.cjs'));
    for (const dir of ['css','js','fonts']) mkdirSync(join(folder, 'assets/reader', dir), {recursive:true});
    const samples = {'css/index.css':'body{}','js/core.js':'const a = 1;','js/index.js':'const b = 2;','fonts/sample.ttf':Buffer.from([0,1,2,255])};
    for (const [name, bytes] of Object.entries(samples)) writeFileSync(join(folder,'assets/reader',name),bytes);
    execFileSync(process.execPath,[join(folder,'scripts/generate-ios-reader-assets.cjs')]);
    const urls = JSON.parse(readFileSync(join(folder,'src/generated/ios-reader-assets.json'),'utf8'));
    for (const [name,bytes] of Object.entries(samples)) assert.deepEqual(Buffer.from(urls[name].split(',')[1],'base64'),Buffer.from(bytes));
    assert.match(urls['fonts/sample.ttf'], /^data:font\/ttf;base64,/);
  } finally { rmSync(folder,{recursive:true,force:true}); }
});
