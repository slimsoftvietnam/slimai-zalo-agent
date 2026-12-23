import test from 'node:test';
import assert from 'node:assert/strict';
import {protectWindows,unprotectWindows} from '../assets/cli/src/core/credential-vault.js';
test('macOS Keychain encrypts and authenticates a non-secret fixture',
 {skip:process.platform!=='darwin'||!process.env.SLIMAI_ZALO_KEYCHAIN_HELPER},()=>{
 const plain=Buffer.from('SlimAI macOS fixture');
 const encrypted=protectWindows(plain,'fixture');
 assert.notDeepEqual(encrypted,plain);
 assert.deepEqual(unprotectWindows(encrypted,'fixture'),plain);
 assert.throws(()=>unprotectWindows(encrypted,'different-account'));
});
