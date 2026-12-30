import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFriendlyHttpError,
  fetchJsonWithRetry,
  normalizeClientErrorMessage,
  readJsonResponseSafe,
} from './safeFetchJson.ts';

test('readJsonResponseSafe parses valid JSON success and error payloads', async () => {
  const okResp = {
    ok: true,
    status: 200,
    text: async () => JSON.stringify({ replyText: 'أهلاً بيك!' }),
  };
  const okRes = await readJsonResponseSafe<{ replyText: string }>(okResp);
  assert.equal(okRes.ok, true);
  assert.equal(okRes.isJson, true);
  assert.equal(okRes.data?.replyText, 'أهلاً بيك!');
  assert.equal(okRes.errorMessage, undefined);

  const errResp = {
    ok: false,
    status: 500,
    text: async () => JSON.stringify({ error: 'خطأ مخصص من الخادم' }),
  };
  const errRes = await readJsonResponseSafe(errResp);
  assert.equal(errRes.ok, false);
  assert.equal(errRes.isJson, true);
  assert.equal(errRes.errorMessage, 'خطأ مخصص من الخادم');
});

test('readJsonResponseSafe handles plain-text/HTML proxy error responses without throwing JSON SyntaxError', async () => {
  const proxyResp = {
    ok: false,
    status: 504,
    text: async () => 'The page could not be displayed because a timeout occurred.',
  };
  const res = await readJsonResponseSafe(proxyResp, 'تعذر الاتصال بالمساعد الذكي.');
  assert.equal(res.ok, false);
  assert.equal(res.isJson, false);
  assert.equal(res.data, null);
  assert.ok(res.errorMessage?.includes('مهلة'));

  const okTextResp = {
    ok: true,
    status: 200,
    text: async () => 'The page could not be found',
  };
  const res2 = await readJsonResponseSafe(okTextResp, 'تعذر الاتصال بالمساعد الذكي.');
  assert.equal(res2.ok, false);
  assert.equal(res2.isJson, false);
  assert.equal(res2.errorMessage, 'تعذر الاتصال بالمساعد الذكي.');
});

test('fetchJsonWithRetry retries once on transient non-JSON 404 proxy error and succeeds', async () => {
  let calls = 0;
  const fakeFetch = (async () => {
    calls += 1;
    if (calls === 1) {
      return new Response('The page could not be found', { status: 404 });
    }
    return new Response(JSON.stringify({ replyText: 'تم بنجاح' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;

  const res = await fetchJsonWithRetry<{ replyText: string }>(
    '/api/ai/chat',
    { method: 'POST' },
    'خطأ افتراضي',
    5,
    fakeFetch
  );
  assert.equal(calls, 2);
  assert.equal(res.ok, true);
  assert.equal(res.data?.replyText, 'تم بنجاح');
});

test('normalizeClientErrorMessage and buildFriendlyHttpError return friendly Arabic messages', () => {
  assert.ok(
    normalizeClientErrorMessage(new SyntaxError(`Unexpected token 'T', "The page c"... is not valid JSON`)).includes(
      'استجابة غير مكتملة'
    )
  );
  assert.ok(buildFriendlyHttpError(413).includes('كبير جداً'));
  assert.ok(buildFriendlyHttpError(404).includes('غير مستجيب'));
  assert.ok(buildFriendlyHttpError(502).includes('يعيد التشغيل'));
});
