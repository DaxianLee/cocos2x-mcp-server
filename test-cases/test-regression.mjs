#!/usr/bin/env node
/**
 * 回归测试 — 确保已知正确行为不退步
 * 不需要编辑器，纯本地跑
 *
 * 冻结的基线值：每个断言都是"曾经正确的行为"，如果失败说明有退步
 *
 * 用法:
 *   node test-cases/test-regression.mjs
 */

import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';

const require = createRequire(import.meta.url);
const __dirname = dirname(fileURLToPath(import.meta.url));

let PASS = 0, FAIL = 0, TOTAL = 0;
function assert(cond, label, detail) {
    TOTAL++;
    if (cond) { PASS++; return; }
    FAIL++; console.log(`  REGRESSION: ${label}${detail ? ' -- ' + detail : ''}`);
}
function section(t) { console.log(`\n${'='.repeat(60)}\n  ${t}\n${'='.repeat(60)}`); }

// ============================================================
// R1. 工具数量基线（不能减少）
// ============================================================
section('R1. 工具数量基线');

const { CocosTools } = require(resolve(__dirname, '../dist/tools/cocos/cocos-tools'));
const cocosTools = new CocosTools();
const allToolDefs = cocosTools.getTools();

assert(allToolDefs.length >= 4, `工具数 >= 4（基线）`, `got ${allToolDefs.length}`);

// ============================================================
// R2. 核心工具必须存在
// ============================================================
section('R2. 核心工具存在性');

const toolNames = allToolDefs.map(t => t.name);
for (const expected of ['scene', 'node', 'component', 'prefab']) {
    assert(toolNames.includes(expected), `工具 ${expected} 存在`);
}

// ============================================================
// R3. 核心 action 必须存在
//     基线对齐实际 2.x handler enum 定义
// ============================================================
section('R3. 核心 action 存在性');

const toolDefMap = {};
for (const td of allToolDefs) {
    toolDefMap[td.name] = td;
}

const requiredActions = {
    'asset': ['set_image_import_type', 'set_image_sprite_frame'],
    'scene': ['get_info', 'hierarchy', 'save', 'open', 'list', 'create', 'is_ready'],
    'node': ['find', 'info', 'list', 'tree', 'create', 'delete', 'modify', 'move', 'duplicate'],
    'component': ['add', 'remove', 'list', 'info', 'set_property', 'click_event', 'batch_click_event'],
    'prefab': ['create', 'list', 'instantiate', 'unlink', 'delete'],
};

for (const [tool, actions] of Object.entries(requiredActions)) {
    const td = toolDefMap[tool];
    if (!td) {
        assert(false, `工具 ${tool} 不存在`);
        continue;
    }
    const toolActions = td.inputSchema?.properties?.action?.enum || [];
    for (const action of actions) {
        assert(toolActions.includes(action), `${tool}.${action} 存在`);
    }
}

// ============================================================
// R4. 工具描述质量
// ============================================================
section('R4. 工具描述质量');

for (const td of allToolDefs) {
    const descLen = (td.description || '').length;
    assert(descLen > 30, `${td.name} description > 30 字符`, `got ${descLen}`);
}

// ============================================================
// R5. 参数 schema 完整性
// ============================================================
section('R5. 参数 schema 完整性');

for (const td of allToolDefs) {
    assert(td.inputSchema?.properties?.action, `${td.name} 有 action 参数`);
    assert(td.inputSchema?.required?.length > 0, `${td.name} 有 required 定义`);
}

// ============================================================
// R6. 总 action 数基线
//     scene(7) + node(9) + component(7) + prefab(5) = 28 core
//     plus other handlers (view, editor, animation, etc.)
// ============================================================
section('R6. 总 action 数基线');

let totalActions = 0;
for (const td of allToolDefs) {
    totalActions += (td.inputSchema?.properties?.action?.enum || []).length;
}
assert(totalActions >= 28, `总 action 数 >= 28`, `got ${totalActions}`);

// ============================================================
// R7. Import failures and overlapping requests for the same Texture
// ============================================================
section('R7. Texture import identity and ordering');
{
    const url = 'db://assets/sample.png', uuid = 'stored-texture';
    const frame = { uuid: 'stored-frame', type: 'sprite-frame', url: url + '/sample', isSubAsset: true };
    const original = { type: 'sprite', uuid, importer: 'texture', wrapMode: 'repeat', subMetas: { sample: { uuid: frame.uuid } } };
    let meta = original;
    let frames = [frame];
    let failImport = true;
    const oldEditor = globalThis.Editor;
    globalThis.Editor = { assetdb: {
        assetInfo: () => ({ uuid, url, path: '/sample.png', type: 'texture', isSubAsset: false }),
        loadMetaByUuid: () => ({ type: meta.type, serialize: () => meta }),
        subAssetInfosByUuid: () => frames,
        saveMeta(id, settings, done) {
            assert(id === uuid, 'save by the original Texture UUID');
            queueMicrotask(() => {
                meta = JSON.parse(settings);
                // Simulate an importer that changes metadata but leaves a stale child.
                frames = meta.type === 'sprite' || failImport ? [frame] : [];
                failImport = false;
                done(null);
            });
        },
    } };
    try {
        const { AssetHandler } = require(resolve(__dirname, '../dist/tools/cocos/handlers/asset-handler'));
        const handler = new AssetHandler();
        const setType = importType => handler.execute({ action: 'set_image_import_type', url, importType });
        const failed = await setType('raw');
        assert(!failed.success && JSON.stringify(meta) === JSON.stringify(original), 'restore original settings on incomplete import');
        const [raw, sprite] = await Promise.all([setType('Raw'), setType('Sprite')]);
        assert(raw.success && raw.data.textureUuid === uuid && !raw.data.spriteFrames.length, 'Raw retains the Texture UUID');
        assert(sprite.success && sprite.data.previousImportType === 'raw' && meta.type === 'sprite', 'opposite writes complete in request order');
        assert(sprite.data?.spriteFrames[0]?.uuid === frame.uuid && meta.wrapMode === 'repeat', 'report AssetDB frame and retain sampler settings');
    } finally {
        if (oldEditor === undefined) delete globalThis.Editor;
        else globalThis.Editor = oldEditor;
    }
}

// ============================================================
// Summary
// ============================================================
section('SUMMARY -- Regression Tests');
console.log(`\n  Passed: ${PASS}`);
console.log(`  Failed: ${FAIL}`);
console.log(`  Total:  ${TOTAL}`);
console.log(`  Pass rate: ${(PASS / TOTAL * 100).toFixed(1)}%`);
console.log(FAIL === 0 ? '\n  NO REGRESSIONS!' : `\n  ${FAIL} REGRESSION(s) detected!`);
process.exit(FAIL > 0 ? 1 : 0);
