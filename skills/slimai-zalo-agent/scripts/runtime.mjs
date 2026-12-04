import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, isAbsolute } from 'node:path';
import { pathToFileURL } from 'node:url';

const defaultRoot=join(process.env.LOCALAPPDATA || homedir(), 'SlimAI', 'ZaloAgent');
export const dataRoot = process.env.SLIMAI_ZALO_DATA || readJson(join(defaultRoot,'client-binding.json'),null)?.stateRoot || defaultRoot;
export function readJson(path, fallback) {
  try { return JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, '')); }
  catch (e) { if (e.code === 'ENOENT' && fallback !== undefined) return fallback; throw e; }
}
export async function loginClient() {
  process.env.ZALO_JSON_MODE = '1';
  if(!process.env.SLIMAI_ZALO_CLIENT){const binding=readJson(join(dataRoot,'client-binding.json'),null)||readJson(join(defaultRoot,'client-binding.json'),null);if(binding?.clientModule)process.env.SLIMAI_ZALO_CLIENT=binding.clientModule;}
  if (process.env.SLIMAI_ZALO_CLIENT) {
    if (!isAbsolute(process.env.SLIMAI_ZALO_CLIENT)) throw Error('SLIMAI_ZALO_CLIENT phải là đường dẫn tuyệt đối tới core/zalo-client.js đã được người dùng chọn.');
    const client = await import(pathToFileURL(process.env.SLIMAI_ZALO_CLIENT).href);
    if (!client.isLoggedIn()) await client.autoLogin(true);
    return { api: client.getApi(), ownId: String(client.getOwnId()) };
  }
  const installation = readJson(join(dataRoot, 'installation.json'));
  process.env.SLIMAI_ZALO_HOME = join(dataRoot, 'auth');
  const client = await import(pathToFileURL(join(installation.runtime, 'src/core/zalo-client.js')).href);
  await client.autoLogin(true);
  return { api: client.getApi(), ownId: String(client.getOwnId()) };
}
