import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { Readable } from 'node:stream';
import { createRequire } from 'node:module';
import https from 'node:https';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const { checkForUpdate } = require('../dist/update-checker');
const { version } = require('../package.json');
const productPage = 'https://www.vberai.com/game-engines/cocos';
const base = 'https://api.vberai.com/api/v1/products/cocos-mcp-2x/';
const response = data => ({ success: true, data: { productCode: 'cocos-mcp-2x', ...data } });

function feed(t, ...responses) {
    const calls = [];
    t.mock.method(https, 'get', (url, options, handle) => {
        calls.push({ url, options });
        const request = new EventEmitter();
        const body = responses.shift();
        queueMicrotask(() => {
            if (body instanceof Error) {
                request.emit('error', body);
                request.emit('close');
                return;
            }
            const raw = typeof body === 'string' ? body : JSON.stringify(body ?? {});
            const message = Readable.from([Buffer.from(raw)]);
            message.statusCode = body?.statusCode ?? 200;
            message.once('close', () => request.emit('close'));
            handle(message);
        });
        return request;
    });
    return calls;
}

test('update checks use only public product endpoints and match localized notes by release', async t => {
    const url = 'https://www.vberai.com/zh-CN/game-engines/cocos';
    const calls = feed(t,
        response({ version: 'v1.10.0', releaseNotes: 'fallback', downloadUrl: url }),
        response({ changelog: [{ version: '1.9.9', releaseNotes: 'different release' },
            { version: '1.10.0', releaseNotes: '修复说明' }] }));
    assert.deepEqual(await checkForUpdate('zh'), {
        status: 'available', latestVersion: '1.10.0', changelog: '修复说明', downloadUrl: url
    });
    assert.deepEqual(calls, ['version?edition=standalone', 'changelog?edition=standalone&locale=zh-CN']
        .map(path => ({ url: base + path, options: { headers: { Accept: 'application/json' } } })));
});

test('manual checks suppress older release notes and download links without requesting history', async t => {
    const calls = feed(t, response({ version: '1.1.0', releaseNotes: 'outdated notes', downloadUrl: productPage }));
    assert.deepEqual(await checkForUpdate('zh', true), { status: 'current', latestVersion: '1.1.0' });
    assert.deepEqual(calls.map(item=>item.url),[base+'version?edition=standalone']);
});

test('same and older releases stay silent, manual checks can still read matching notes', async t => {
    const calls = feed(t, response({ version }), response({ version: '1.0.9' }), response({ version }),
        response({ changelog: [{ version, releaseNotes: 'notes' }] }));
    assert.deepEqual(await checkForUpdate('en'), {status:'current', latestVersion:version});
    assert.deepEqual(await checkForUpdate('en'), {status:'current', latestVersion:'1.0.9'});
    assert.equal(calls.length, 2);
    const manual = await checkForUpdate('fil', true);
    assert.deepEqual(manual, {status:'current', latestVersion:version, changelog:'notes'});
    assert.ok(calls.at(-1).url.endsWith('locale=fil'));
});

test('unavailable or mismatched logs fall back to the version notes and trusted product page', async t => {
    const newer = response({ version: '2.0.0', downloadUrl: 'https://example.invalid/update',
        releaseNotes: { 'zh-TW': '說明', 'en-US': 'English' } });
    const calls = feed(t, newer, new Error('offline'), newer,
        response({ changelog: [{ version: '1.0.0', releaseNotes: 'wrong notes' }] }));
    const result = await checkForUpdate('zh-TW');
    assert.equal(result.changelog, '說明');
    assert.equal(result.downloadUrl, productPage);
    assert.equal((await checkForUpdate('en&extra=bad')).changelog, 'English');
    assert.ok(calls.at(-1).url.endsWith('locale=en-US'));
});

test('network failures, redirects and invalid releases never report a successful check', async t => {
    const invalid = [new Error('offline'), new Error('ENOTFOUND'), new Error('ECONNREFUSED'),
        new Error('CERT_HAS_EXPIRED'), 'not JSON', { statusCode: 302 }, { statusCode: 503 }, { success: false },
        response({ version: '3.0.0', productCode: 'cocos-mcp' }), response({ version: '3.0.0-beta' }),
        response({ version: '2.0.0', releaseNotes: 'x'.repeat(512 * 1024) })];
    const calls = feed(t, ...invalid);
    for (const _ of invalid) assert.deepEqual(await checkForUpdate('en'), { status: 'error' });
    assert.equal(calls.length, invalid.length);
});

test('the download button cannot be redirected to an arbitrary URL by the feed', async () => {
    const open = require('../static/external-links');
    for (const address of ['file:///tmp/test', 'javascript:void(0)', 'http://www.vberai.com/game-engines/cocos',
        'https://www.vberai.com.example.org/game-engines/cocos', 'https://www.vberai.com@other.test/game-engines/cocos',
        productPage + '?next=https://example.org', 'https://www.vberai.com/other']) {
        assert.equal(open.downloadPage(address), productPage);
        await assert.rejects(open(address), /Unsupported/);
    }
});

test('automatic checks and skipped releases are local preferences preserved across language changes', t => {
    mkdirSync('.work', {recursive:true});
    const dir = mkdtempSync(join('.work', 'cocos-update-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const prefs = require('../static/panel-i18n');
    prefs.configureStorage(() => dir);
    assert.equal(prefs.savePreferences({ autoCheck: false, skippedVersion: '2.0.0' }), true);
    assert.equal(prefs.setLanguage('ja'), true);
    assert.deepEqual(prefs.readPreferences(), { language: 'ja', autoCheck: false, skippedVersion: '2.0.0' });
});

test('a pending 2.x update request never blocks the local IPC queue', async t => {
    const main = require('../dist/main');
    const previous = global.Editor;
    mkdirSync('.work',{recursive:true});
    const dir = mkdtempSync(join('.work','updates-ipc-'));
    global.Editor = { projectPath: join(process.cwd(),dir) };
    t.after(() => {
        main.unload();
        global.Editor=previous;
        rmSync(dir,{recursive:true,force:true});
    });
    const request=new EventEmitter();
    let calls=0;
    t.mock.method(https,'get',()=>{calls++;return request});
    const send=(key,...args)=>new Promise((resolve,reject)=>main.messages[key]({reply:(e,r)=>e?reject(e):resolve(r)},...args));
    main.load();
    assert.equal(calls,0);
    const pending=send('check-update','zh',false);
    let timer;
    try {
        const status=await Promise.race([send('get-server-status'),new Promise((_,reject)=>{
            timer=setTimeout(()=>reject(Error('status blocked by update check')),1000);
        })]);
        assert.equal(status.running,false);
        assert.equal(calls,1);
    } finally {
        clearTimeout(timer);
        request.emit('error',new Error('offline'));
        request.emit('close');
    }
    assert.deepEqual(await pending,{status:'error'});
});

test('an offline reply to a panel that has already closed is harmless',async t=>{
    feed(t,new Error('offline'));
    const main=require('../dist/main');
    const reply=t.mock.fn(()=>{throw Error('Panel closed')});
    await main.messages['check-update']({reply},'zh',false);
    assert.equal(reply.mock.calls.length,1);
    assert.deepEqual(reply.mock.calls[0].arguments,[null,{status:'error'}]);
});

test('a stalled request settles even if destroy emits nothing, then a manual retry succeeds', async t=>{
    t.mock.timers.enable({apis:['setTimeout']});
    const request=new EventEmitter();
    request.destroy=t.mock.fn();
    const get=t.mock.method(https,'get',()=>request);
    const pending=checkForUpdate('zh');
    t.mock.timers.tick(4999);
    assert.equal(request.destroy.mock.calls.length,0);
    t.mock.timers.tick(1);
    assert.deepEqual(await pending,{status:'error'});
    assert.equal(request.destroy.mock.calls.length,1);
    request.emit('error',Error('late network error'));
    assert.equal(get.mock.calls.length,1);
    get.mock.restore();
    feed(t,response({version}),response({changelog:[]}));
    assert.equal((await checkForUpdate('zh',true)).status,'current');
});

test('premature request close, interrupted body and a stalled body cannot hang update checks', async t=>{
    t.mock.timers.enable({apis:['setTimeout']});
    for(const signal of ['no-headers','aborted','close','timeout']){
        const request=new EventEmitter();
        request.destroy=t.mock.fn();
        const message=new EventEmitter();
        message.statusCode=200;
        const get=t.mock.method(https,'get',(_url,_options,handle)=>{
            if(signal!=='no-headers')handle(message);
            return request;
        });
        const pending=checkForUpdate('en',true);
        if(signal==='no-headers')request.emit('close');
        else {
            message.emit('data',Buffer.from('{"success":'));
            if(signal==='timeout')t.mock.timers.tick(5000);
            else message.emit(signal);
        }
        assert.deepEqual(await pending,{status:'error'});
        t.mock.timers.tick(5000);
        assert.equal(request.destroy.mock.calls.length,signal==='timeout'?1:0);
        assert.equal(get.mock.calls.length,1);
        get.mock.restore();
    }
});

test('a stalled changelog keeps the valid version and its bundled release notes', async t=>{
    t.mock.timers.enable({apis:['setTimeout']});
    const request=new EventEmitter();
    request.destroy=t.mock.fn();
    let started;
    const history=new Promise(resolve=>{started=resolve});
    const get=t.mock.method(https,'get',(url,options,handle)=>{
        if(url.includes('/changelog?')) {
            started();
            return request;
        }
        const data=response({version:'2.0.0',releaseNotes:'Offline fallback'});
        const message=Readable.from([Buffer.from(JSON.stringify(data))]);
        message.statusCode=200;
        handle(message);
        return new EventEmitter();
    });
    const pending=checkForUpdate('en');
    await history;
    t.mock.timers.tick(5000);
    assert.deepEqual(await pending,{status:'available',latestVersion:'2.0.0',
        changelog:'Offline fallback',downloadUrl:productPage});
    assert.equal(request.destroy.mock.calls.length,1);
    assert.equal(get.mock.calls.length,2);
});
