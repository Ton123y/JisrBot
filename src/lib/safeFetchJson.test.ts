import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFriendlyHttpError,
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

test('normalizeClientErrorMessage and buildFriendlyHttpError return friendly Arabic messages', () => {
  assert.ok(
    normalizeClientErrorMessage(new SyntaxError(`Unexpected token 'T', "The page c"... is not valid JSON`)).includes(
      'استجابة غير مكتملة'
    )
  );
  assert.ok(buildFriendlyHttpError(413).includes('كبير جداً'));
  assert.ok(buildFriendlyHttpError(404).includes('غير متاحة'));
  assert.ok(buildFriendlyHttpError(502).includes('يعيد التشغيل'));
});
