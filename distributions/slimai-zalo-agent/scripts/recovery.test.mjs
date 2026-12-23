import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { attachRecovery } from './listener-recovery.mjs';
import { classifyFriendError } from './friend-error.mjs';
function fixture(){const listener=new EventEmitter(),timers=new Map(),updates=[],finished=[],starts=[];let id=0;
  listener.start=options=>starts.push(options);
  const controller=attachRecovery(listener,{update:value=>updates.push(value),finish:(...args)=>finished.push(args),schedule:(fn,ms)=>{timers.set(++id,{fn,ms});return id;},cancel:key=>timers.delete(key),now:()=>0});
  const runRetry=()=>{const entry=[...timers].find(([,t])=>t.ms<60000);assert.ok(entry);timers.delete(entry[0]);entry[1].fn();};
  return{listener,timers,updates,finished,starts,controller,runRetry};}
test('1006 schedules one bounded reconnect; only protocol key makes it ready',()=>{const f=fixture();f.controller.start();f.listener.emit('disconnected',1006);f.listener.emit('closed',1006);f.listener.emit('closed',1006);assert.equal([...f.timers.values()].filter(t=>t.ms<60000).length,1);f.runRetry();assert.equal(f.starts.length,2);assert.ok(f.starts.every(o=>o.retryOnClose===false));f.listener.emit('connected');assert.equal(f.updates.at(-1).status,'socket_open');f.listener.emit('cipher_key','synthetic');assert.equal(f.updates.at(-1).ready,true);assert.equal(f.finished.length,0);f.controller.dispose();assert.equal(f.timers.size,0);});
test('three unsuccessful reconnects stop, rather than looping or restarting authentication',()=>{const f=fixture();for(let n=0;n<3;n++){f.listener.emit('closed',1006);f.runRetry();}f.listener.emit('closed',1006);assert.equal(f.starts.length,3);assert.equal(f.finished.length,1);assert.equal(f.timers.size,0);});
test('duplicate/kicked/manual/unknown closures never reconnect; disposal cancels a pending retry',()=>{for(const code of [3000,3003,1000,4002]){const f=fixture();f.listener.emit('closed',code);assert.equal(f.timers.size,0);assert.equal(f.finished.length,1);assert.equal(f.starts.length,0);}const f=fixture();f.listener.emit('closed',1006);f.controller.dispose();f.listener.emit('closed',1006);assert.equal(f.timers.size,0);});
test('only exact code231 source-refusal is recipient scoped; unknown and account failures stay stopped',()=>{assert.equal(classifyFriendError({code:231,message:'Block friend request from phone number'}).recipientOnly,true);for(const e of [{code:231,message:'Unknown restriction'},{code:251,message:'Không thể nhận kết bạn'},{code:120,message:'Account restriction'},{message:'Timeout'}])assert.equal(classifyFriendError(e).recipientOnly,false);});
test('socket-open without protocol key expires instead of remaining healthy forever',()=>{const f=fixture();f.controller.start();f.listener.emit('connected');assert.equal(f.updates.at(-1).ready,false);const timeout=[...f.timers.values()].find(t=>t.ms===30000);assert.ok(timeout);timeout.fn();assert.equal(f.finished.length,1);assert.equal(f.timers.size,0);});
