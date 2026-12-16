import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  definerFunctionsOpenToClients,
  functionsWithMutableSearchPath,
} from './check-migrations-rls.mjs';

const MIGRATIONS_DIR = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  'supabase',
  'migrations'
);

const TRIGGER_FN = `create or replace function public.touch()
returns trigger
language plpgsql
as $$ begin return new; end; $$;`;

const DEFINER_FN = `create or replace function public.on_signup()
returns trigger
language plpgsql
security definer
set search_path = public
as $$ begin return new; end; $$;`;

test('flags a function created without a search_path', () => {
  assert.deepEqual(functionsWithMutableSearchPath([TRIGGER_FN]), ['touch']);
});

test('a later alter function set search_path clears the finding', () => {
  const fix = "alter function public.touch() set search_path = '';";
  assert.deepEqual(functionsWithMutableSearchPath([TRIGGER_FN, fix]), []);
});

test('flags a security definer function clients can execute', () => {
  assert.deepEqual(definerFunctionsOpenToClients([DEFINER_FN]), ['on_signup']);
});

test('a revoke that leaves out authenticated does not clear the finding', () => {
  const partial = 'revoke all on function public.on_signup() from public, anon;';
  assert.deepEqual(definerFunctionsOpenToClients([DEFINER_FN, partial]), ['on_signup']);
});

test('revoking from public, anon and authenticated clears the finding', () => {
  const revoke = 'revoke all on function public.on_signup() from public, anon, authenticated;';
  assert.deepEqual(definerFunctionsOpenToClients([DEFINER_FN, revoke]), []);
});

test('a tagged dollar quote ends the header, so a later function cannot pin it', () => {
  const tagged = `create function public.tagged()
returns int
language sql
as $body$select 1$body$;
create function public.pinned()
returns int
language sql
set search_path = ''
as $$select 1$$;`;
  assert.deepEqual(functionsWithMutableSearchPath([tagged]), ['tagged']);
});

test('a tagged dollar quote with its own search_path is pinned', () => {
  const tagged = `create function public.tagged()
returns int
language sql
set search_path = ''
as $fn$select 1$fn$;`;
  assert.deepEqual(functionsWithMutableSearchPath([tagged]), []);
});

for (const unpin of [
  'alter function public.touch() set search_path to default;',
  'alter function public.touch() set search_path = default;',
  'alter function public.touch() reset search_path;',
  'alter function public.touch() reset all;',
]) {
  test(`"${unpin}" makes a pinned function mutable again`, () => {
    const pin = "alter function public.touch() set search_path = '';";
    assert.deepEqual(functionsWithMutableSearchPath([TRIGGER_FN, pin, unpin]), ['touch']);
  });
}

const REVOKE = 'revoke all on function public.on_signup() from public, anon, authenticated;';

for (const role of ['authenticated', 'anon', 'public']) {
  test(`a grant to ${role} after the revoke reopens a definer function`, () => {
    const grant = `grant execute on function public.on_signup() to ${role};`;
    assert.deepEqual(definerFunctionsOpenToClients([DEFINER_FN, REVOKE, grant]), ['on_signup']);
    assert.deepEqual(definerFunctionsOpenToClients([`${DEFINER_FN}\n${REVOKE}\n${grant}`]), [
      'on_signup',
    ]);
  });
}

test('a grant to service_role after the revoke keeps a definer function closed', () => {
  const grant = 'grant execute on function public.on_signup() to service_role;';
  assert.deepEqual(definerFunctionsOpenToClients([DEFINER_FN, REVOKE, grant]), []);
});

test('a grant on an invoker function raises no finding', () => {
  const grant = 'grant execute on function public.touch() to authenticated;';
  assert.deepEqual(definerFunctionsOpenToClients([TRIGGER_FN, grant]), []);
});

test('the repo migrations leave no finding', async () => {
  const files = (await readdir(MIGRATIONS_DIR)).filter((f) => f.endsWith('.sql')).sort();
  const sql = await Promise.all(files.map((f) => readFile(join(MIGRATIONS_DIR, f), 'utf8')));
  assert.deepEqual(functionsWithMutableSearchPath(sql), []);
  assert.deepEqual(definerFunctionsOpenToClients(sql), []);
});

test('without 0012 the repo migrations raise both findings', async () => {
  const files = (await readdir(MIGRATIONS_DIR))
    .filter((f) => f.endsWith('.sql') && !f.startsWith('0012_'))
    .sort();
  const sql = await Promise.all(files.map((f) => readFile(join(MIGRATIONS_DIR, f), 'utf8')));
  assert.deepEqual(functionsWithMutableSearchPath(sql), ['set_updated_at']);
  assert.deepEqual(definerFunctionsOpenToClients(sql), ['handle_new_user']);
});
