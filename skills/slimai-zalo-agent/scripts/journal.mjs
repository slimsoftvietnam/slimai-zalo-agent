import { openSync, closeSync, appendFileSync, fsyncSync, readFileSync, existsSync, writeFileSync, unlinkSync } from 'node:fs';
export const readLines = file => existsSync(file) ? readFileSync(file, 'utf8').split(/\r?\n/).filter(Boolean).map(JSON.parse) : [];
export function durableRecord(file, value) {
  const fd = openSync(file, 'a');
  try { appendFileSync(fd, JSON.stringify({ at: new Date().toISOString(), ...value }) + '\n'); fsyncSync(fd); }
  finally { closeSync(fd); }
}
export function acquireLock(file) {
  const fd = openSync(file, 'wx');
  try { writeFileSync(fd, JSON.stringify({ pid: process.pid, at: new Date().toISOString() })); fsyncSync(fd); }
  catch (e) { closeSync(fd); unlinkSync(file); throw e; }
  return () => { closeSync(fd); unlinkSync(file); };
}
export async function bounded(operation, milliseconds = 60000) {
  let timer;
  try { return await Promise.race([operation, new Promise((_, reject) => { timer = setTimeout(() => reject(Error('Timeout; kết quả chưa rõ, không tự thử lại.')), milliseconds); })]); }
  finally { clearTimeout(timer); }
}
