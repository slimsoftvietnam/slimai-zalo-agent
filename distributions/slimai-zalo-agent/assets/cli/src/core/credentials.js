/**
 * Per-account Windows DPAPI credential storage, bound to the current Windows user.
 * Legacy sessions migrate in place only after encryption and read-back verification.
 */

import { createCredentialStore } from './credential-vault.js';
import { join } from "path";
import { homedir } from "os";

export const CONFIG_DIR = process.env.SLIMAI_ZALO_HOME || join(homedir(), ".slimai", "zalo", "auth");
export const CREDENTIALS_DIR = join(CONFIG_DIR, "credentials");

const vault=createCredentialStore(CREDENTIALS_DIR);

/**
 * Save credentials for a specific account.
 * @param {string} ownId
 * @param {object} creds - {imei, cookie, userAgent, language?}
 * @returns {string} File path
 */
export function saveCredentials(ownId, creds) {
    return vault.save(ownId,creds);
}

/**
 * Load credentials for a specific account.
 * @param {string} ownId
 * @returns {object|null}
 */
export function loadCredentials(ownId) {
    return vault.load(ownId);
}

/**
 * Delete credentials for a specific account.
 * @param {string} ownId
 * @returns {boolean}
 */
export function deleteCredentials(ownId) {
    return vault.remove(ownId);
}
export const inspectCredentials=ownId=>vault.inspect(ownId);
