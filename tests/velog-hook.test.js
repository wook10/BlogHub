import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const code = readFileSync(new URL('../src/velog-hook.js', import.meta.url), 'utf8');
const GRAPHQL = 'https://v3.velog.io/graphql';

// velog 페이지가 보내는 요청 하나를 흉내 내고, 훅이 알린 소식을 돌려준다.
async function run(url, init, response) {
  const sent = [];
  const window = { fetch: async () => response, postMessage: ({ source, ...msg }) => sent.push({ ...msg }) };
  vm.runInNewContext(code, { window, location: { origin: 'https://velog.io' }, Request });
  assert.equal(await window.fetch(url, init), response);
  assert.equal(response.bodyUsed, false); // velog가 읽을 응답은 남아 있어야 한다
  return sent;
}
const gql = (op, input) => ({ method: 'POST', body: JSON.stringify({ query: `mutation ($input: X!) { ${op}(input: $input) { id } }`, variables: { input } }) });
const ok = (data) => new Response(JSON.stringify({ data }));

test('출간·수정·삭제만 글 id와 함께 알린다', async () => {
  assert.deepEqual(await run(GRAPHQL, gql('writePost', { is_temp: false }), ok({ writePost: { id: 'a' } })), [{ op: 'publish', id: 'a' }]);
  assert.deepEqual(await run(GRAPHQL, gql('editPost', { id: 'b', is_temp: false }), ok({ editPost: { id: 'b' } })), [{ op: 'publish', id: 'b' }]);
  assert.deepEqual(await run('https://v3.velog.io/api/posts/v3/c', { method: 'DELETE' }, new Response(null, { status: 204 })), [{ op: 'remove', id: 'c' }]);
});

test('임시저장, 실패한 요청, 다른 요청은 알리지 않는다', async () => {
  assert.deepEqual(await run(GRAPHQL, gql('writePost', { is_temp: true }), ok({ writePost: { id: 'a' } })), []);
  assert.deepEqual(await run(GRAPHQL, gql('writePost', { is_temp: false }), ok(null)), []);
  assert.deepEqual(await run(GRAPHQL, gql('likePost', {}), ok({ likePost: { id: 'a' } })), []);
  assert.deepEqual(await run('https://v3.velog.io/api/posts/v3/c', { method: 'DELETE' }, new Response('{}', { status: 403 })), []);
  assert.deepEqual(await run('https://v3.velog.io/api/posts/v3/c/history', { method: 'POST', body: '{}' }, new Response('{}')), []);
});
