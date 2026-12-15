#!/usr/bin/env node
// Fails when a migration creates a public table and no migration enables RLS on it.
// Supabase exposes every public table to the anon key through PostgREST unless RLS is on.
import { readdir, readFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const MIGRATIONS_DIR = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  'supabase',
  'migrations'
);

export function tablesMissingRls(sqlFiles) {
  const created = new Set();
  const secured = new Set();
  for (const sql of sqlFiles) {
    for (const m of sql.matchAll(
      /create\s+table\s+(?:if\s+not\s+exists\s+)?public\.([a-z_0-9]+)/gi
    )) {
      created.add(m[1].toLowerCase());
    }
    for (const m of sql.matchAll(
      /alter\s+table\s+(?:public\.)?([a-z_0-9]+)\s+enable\s+row\s+level\s+security/gi
    )) {
      secured.add(m[1].toLowerCase());
    }
  }
  return [...created].filter((t) => !secured.has(t)).sort();
}

const FUNCTION_NAME = /create\s+(?:or\s+replace\s+)?function\s+public\.([a-z_0-9]+)\s*\(/gi;

// The header of each function a migration creates: from its name to the start
// of its body, where language, security and search_path are declared.
function functionHeaders(sql) {
  const headers = [];
  for (const m of sql.matchAll(FUNCTION_NAME)) {
    const start = m.index ?? 0;
    const bodyStart = sql.indexOf('$$', start);
    headers.push({
      name: m[1].toLowerCase(),
      header: sql.slice(start, bodyStart === -1 ? undefined : bodyStart),
    });
  }
  return headers;
}

// Supabase's advisor flags a function whose search_path the caller controls.
export function functionsWithMutableSearchPath(sqlFiles) {
  const mutable = new Set();
  for (const sql of sqlFiles) {
    for (const { name, header } of functionHeaders(sql)) {
      if (/set\s+search_path/i.test(header)) mutable.delete(name);
      else mutable.add(name);
    }
    for (const m of sql.matchAll(
      /alter\s+function\s+public\.([a-z_0-9]+)\s*\([^)]*\)\s+set\s+search_path/gi
    )) {
      mutable.delete(m[1].toLowerCase());
    }
  }
  return [...mutable].sort();
}

// A security definer function runs as its owner. Unless execute is revoked
// from public, anon and authenticated, any client can call it through the API.
export function definerFunctionsOpenToClients(sqlFiles) {
  const open = new Set();
  for (const sql of sqlFiles) {
    for (const { name, header } of functionHeaders(sql)) {
      if (/security\s+definer/i.test(header)) open.add(name);
      else open.delete(name);
    }
    for (const m of sql.matchAll(
      /revoke\s+(?:all|execute)(?:\s+privileges)?\s+on\s+function\s+public\.([a-z_0-9]+)\s*\([^)]*\)\s+from\s+([^;]+);/gi
    )) {
      const roles = m[2]
        .toLowerCase()
        .split(',')
        .map((role) => role.trim());
      if (['public', 'anon', 'authenticated'].every((role) => roles.includes(role))) {
        open.delete(m[1].toLowerCase());
      }
    }
  }
  return [...open].sort();
}

async function main() {
  const files = (await readdir(MIGRATIONS_DIR)).filter((f) => f.endsWith('.sql')).sort();
  const sql = await Promise.all(files.map((f) => readFile(join(MIGRATIONS_DIR, f), 'utf8')));
  const missing = tablesMissingRls(sql);
  if (missing.length > 0) {
    console.error(`[rls-check] Public tables without row level security: ${missing.join(', ')}`);
    process.exit(1);
  }
  const mutable = functionsWithMutableSearchPath(sql);
  if (mutable.length > 0) {
    console.error(`[rls-check] Functions without a fixed search_path: ${mutable.join(', ')}`);
    process.exit(1);
  }
  const open = definerFunctionsOpenToClients(sql);
  if (open.length > 0) {
    console.error(
      `[rls-check] Security definer functions anon or authenticated can execute: ${open.join(', ')}`
    );
    process.exit(1);
  }
  console.log(`[rls-check] All ${files.length} migrations leave public tables with RLS on. ✓`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
