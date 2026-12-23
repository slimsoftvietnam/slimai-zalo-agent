import {readFileSync,readdirSync,lstatSync} from 'node:fs';
import {resolve,join,dirname,relative} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const manifest='checksums.sha256', expected=new Map();
for(const line of readFileSync(join(root,manifest),'utf8').split(/\r?\n/).filter(Boolean)){
 const m=/^([a-f0-9]{64})  (.+)$/.exec(line);
 if(!m||m[2].split('/').some(p=>!p||p==='..'||p==='.'))throw Error('Manifest không hợp lệ');
 if(expected.has(m[2]))throw Error('Manifest trùng');
 expected.set(m[2],m[1]);
}
function walk(dir){for(const name of readdirSync(dir)){const path=join(dir,name),rel=relative(root,path),st=lstatSync(path);
 if(st.isSymbolicLink())throw Error('Không chấp nhận liên kết: '+rel);
 if(st.isDirectory()){walk(path);continue;}
 if(rel===manifest)continue;
 if(createHash('sha256').update(readFileSync(path)).digest('hex')!==expected.get(rel))throw Error('Checksum sai: '+rel);
 expected.delete(rel);
}}
walk(root);if(expected.size)throw Error('Thiếu tệp trong gói');
console.log('Package checksum OK');
