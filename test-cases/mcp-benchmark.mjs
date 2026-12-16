#!/usr/bin/env node
/**
 * Cocos2xMCP 综合评分系统
 *
 * 针对 2.x 的 4 个核心工具进行评分。
 *
 * 用法:
 *   node test-cases/mcp-benchmark.mjs              # 运行评分
 *   node test-cases/mcp-benchmark.mjs --history     # 历史趋势
 *   node test-cases/mcp-benchmark.mjs --compare     # 对比最近两次
 */

import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import { dirname, resolve, join } from 'path';
import { existsSync, readFileSync, appendFileSync, mkdirSync } from 'fs';

const require = createRequire(import.meta.url);
const __dirname = dirname(fileURLToPath(import.meta.url));
const HISTORY_FILE = join(__dirname, 'result', 'benchmark-history.jsonl');

const args = process.argv.slice(2);
if (args.includes('--history')) { showHistory(); process.exit(0); }
if (args.includes('--compare')) { compareLatest(); process.exit(0); }

// ─── 加载 ────────────────────────────────────────
const { CocosTools } = require(resolve(__dirname, '../dist/tools/cocos/cocos-tools'));

const cocosTools = new CocosTools();
const allToolDefs = cocosTools.getTools();

let version = 'unknown';
try { version = JSON.parse(readFileSync(resolve(__dirname, '../package.json'), 'utf-8')).version; } catch {}

const score = { version, timestamp: new Date().toISOString(), total: 0, details: {}, toolScores: {} };

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
//  A. 工具体系完整性 (40分)
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
//   A1. 工具数量 ≥4=15, ≥3=10, ≥2=5
//   A2. 总 action 数 ≥30=15, ≥20=10, ≥10=5
//   A3. 每个工具有 description 且 >30 字符 = 10

console.log('\n  A. 工具体系完整性');

const toolCount = allToolDefs.length;
let totalActions = 0, toolsWithGoodDesc = 0;

for (const tool of allToolDefs) {
    const actions = tool.inputSchema?.properties?.action?.enum || [];
    const descLen = (tool.description || '').length;
    totalActions += actions.length;
    if (descLen > 30) toolsWithGoodDesc++;
}

const a1 = toolCount >= 4 ? 15 : toolCount >= 3 ? 10 : toolCount >= 2 ? 5 : 2;
const a2 = totalActions >= 30 ? 15 : totalActions >= 20 ? 10 : totalActions >= 10 ? 5 : 2;
const descQualityRate = toolsWithGoodDesc / toolCount;
const a3 = descQualityRate >= 0.95 ? 10 : descQualityRate >= 0.8 ? 7 : descQualityRate >= 0.6 ? 5 : 2;

score.details.A = { score: a1 + a2 + a3, max: 40, toolCount, totalActions, descQualityRate: +(descQualityRate * 100).toFixed(0) };
console.log(`     A1 工具数: ${toolCount} -> ${a1}/15`);
console.log(`     A2 总action: ${totalActions} -> ${a2}/15`);
console.log(`     A3 描述质量: ${(descQualityRate * 100).toFixed(0)}% -> ${a3}/10`);

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
//  B. 工具选择准确率 (35分)
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
//   20 个场景测试，验证每个场景对应的 tool + action 存在且参数定义正确

console.log('\n  B. 工具选择准确率 (20 场景)');

const answerKey = [
    { tool: 'scene', action: 'open', params: ['scenePath'] },
    { tool: 'scene', action: 'hierarchy', params: [] },
    { tool: 'scene', action: 'save', params: [] },
    { tool: 'node', action: 'create', params: ['name', 'parent'] },
    { tool: 'component', action: 'add', params: ['componentType'] },
    { tool: 'component', action: 'list', params: ['node'] },
    { tool: 'node', action: 'delete', params: ['node'] },
    { tool: 'node', action: 'move', params: ['node', 'targetParent'] },
    { tool: 'node', action: 'info', params: ['node'] },
    { tool: 'component', action: 'set_property', params: ['property', 'value'] },
    { tool: 'component', action: 'set_property', params: ['property', 'value'] },
    { tool: 'prefab', action: 'instantiate', params: ['prefabPath'] },
    { tool: 'prefab', action: 'create', params: ['node', 'prefabPath'] },
    { tool: 'scene', action: 'list', params: [] },
    { tool: 'scene', action: 'create', params: ['name'] },
    { tool: 'scene', action: 'is_ready', params: [] },
    { tool: 'node', action: 'find', params: ['node'] },
    { tool: 'node', action: 'tree', params: ['node'] },
    { tool: 'node', action: 'duplicate', params: ['node'] },
    { tool: 'component', action: 'batch_click_event', params: ['events'] },
];

const toolDefMap = {};
for (const td of allToolDefs) {
    toolDefMap[td.name] = td;
}

let toolActionPass = 0, paramPass = 0;
for (const ak of answerKey) {
    const td = toolDefMap[ak.tool];
    if (!td) continue;

    const actions = td.inputSchema?.properties?.action?.enum || [];
    if (ak.action === null || actions.includes(ak.action)) {
        toolActionPass++;
    }

    const schemaParams = Object.keys(td.inputSchema?.properties || {});
    const allParamsExist = ak.params.every(p => schemaParams.includes(p));
    if (allParamsExist) paramPass++;
}

const toolActionRate = toolActionPass / answerKey.length;
const paramRate = paramPass / answerKey.length;
const b1 = Math.round(toolActionRate * 20);
const b2 = Math.round(paramRate * 15);

score.details.B = { score: b1 + b2, max: 35, toolActionRate: +(toolActionRate*100).toFixed(0), paramRate: +(paramRate*100).toFixed(0), scenarios: answerKey.length };
console.log(`     B1 工具+action存在: ${toolActionPass}/${answerKey.length} (${(toolActionRate*100).toFixed(0)}%) -> ${b1}/20`);
console.log(`     B2 参数定义完整:    ${paramPass}/${answerKey.length} (${(paramRate*100).toFixed(0)}%) -> ${b2}/15`);

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
//  C. 系统健壮性 (25分)
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
//   C1. 每个工具 description > 100 字符 = 15
//   C2. 每个工具有 required 参数定义 = 10

console.log('\n  C. 系统健壮性');

let goodDescCount = 0, hasRequiredCount = 0;
for (const td of allToolDefs) {
    if ((td.description || '').length > 100) goodDescCount++;
    if (td.inputSchema?.required?.length > 0) hasRequiredCount++;
}

const c1 = Math.round((goodDescCount / toolCount) * 15);
const c2 = Math.round((hasRequiredCount / toolCount) * 10);

score.details.C = { score: c1 + c2, max: 25, goodDescRate: +(goodDescCount/toolCount*100).toFixed(0), hasRequiredRate: +(hasRequiredCount/toolCount*100).toFixed(0) };
console.log(`     C1 描述>100字: ${goodDescCount}/${toolCount} -> ${c1}/15`);
console.log(`     C2 有required: ${hasRequiredCount}/${toolCount} -> ${c2}/10`);

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
//  单工具评分
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
console.log('\n  单工具评分 (满分 10)');
console.log('  ' + '-'.repeat(56));
console.log('  Tool            | Actions | Params | Desc | Score');
console.log('  ' + '-'.repeat(56));

for (const td of allToolDefs) {
    const actions = td.inputSchema?.properties?.action?.enum || [];
    const params = Object.keys(td.inputSchema?.properties || {}).filter(k => k !== 'action');
    const descLen = (td.description || '').length;
    const desc = td.description || '';

    let ts = 0;

    // 1. Functionality (3 points)
    if (actions.length >= 10) ts += 3;
    else if (actions.length >= 5) ts += 2.5;
    else if (actions.length >= 2) ts += 2;
    else ts += 1;

    // 2. Description quality (4 points)
    ts += descLen >= 200 ? 2 : descLen >= 100 ? 1.5 : descLen >= 30 ? 1 : 0;
    ts += desc.includes('Example:') || desc.includes('example') || desc.includes('{action:') ? 1 : 0;
    ts += desc.includes('Note:') || desc.includes('NOT') || desc.includes('not ') ? 1 : 0;

    // 3. Discoverability (3 points)
    ts += desc.includes('Actions:') || desc.includes('actions:') ? 1 : 0;
    ts += desc.includes('cocos_') || desc.includes('(NOT') ? 1 : 0;
    ts += (td.inputSchema?.required?.length > 0) ? 1 : 0;

    ts = Math.min(10, Math.round(ts * 10) / 10);
    score.toolScores[td.name] = { score: ts, actions: actions.length, params: params.length, descLen };
    console.log(`  ${td.name.padEnd(16)} | ${String(actions.length).padStart(7)} | ${String(params.length).padStart(6)} | ${String(descLen).padStart(4)} | ${ts}/10`);
}

const avgToolScore = Object.values(score.toolScores).reduce((s, t) => s + t.score, 0) / Object.keys(score.toolScores).length;
console.log('  ' + '-'.repeat(56));
console.log(`  平均工具分: ${avgToolScore.toFixed(1)}/10`);

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
//  总分
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
score.total = Object.values(score.details).reduce((s, d) => s + d.score, 0);
const maxTotal = Object.values(score.details).reduce((s, d) => s + d.max, 0);
score.avgToolScore = +avgToolScore.toFixed(1);

const grade = score.total >= 90 ? 'S' : score.total >= 80 ? 'A' : score.total >= 70 ? 'B' : score.total >= 60 ? 'C' : 'D';

console.log('\n' + '='.repeat(60));
console.log(`  Cocos2xMCP BENCHMARK v${version} -- ${score.timestamp.substring(0, 10)}`);
console.log('='.repeat(60));
console.log(`\n  A. 工具体系:   ${String(score.details.A.score).padStart(2)}/${score.details.A.max}  ${bar(score.details.A.score, score.details.A.max)}`);
console.log(`  B. 工具选择:   ${String(score.details.B.score).padStart(2)}/${score.details.B.max}  ${bar(score.details.B.score, score.details.B.max)}`);
console.log(`  C. 健壮性:     ${String(score.details.C.score).padStart(2)}/${score.details.C.max}  ${bar(score.details.C.score, score.details.C.max)}`);
console.log(`  工具平均分:    ${avgToolScore.toFixed(1)}/10`);
console.log(`\n  总分: ${String(score.total).padStart(2)}/${maxTotal}  等级: ${grade}  ${bar(score.total, maxTotal)}\n`);

mkdirSync(dirname(HISTORY_FILE), { recursive: true });
appendFileSync(HISTORY_FILE, JSON.stringify(score) + '\n', 'utf-8');
console.log(`  ${HISTORY_FILE}`);
console.log(`  --history 查看趋势 | --compare 对比变化\n`);

// ━━━ 辅助 ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

function bar(val, max) {
    const pct = val / max;
    const filled = Math.round(pct * 10);
    return '#'.repeat(filled) + '.'.repeat(10 - filled);
}

function showHistory() {
    if (!existsSync(HISTORY_FILE)) { console.log('No history.'); return; }
    const lines = readFileSync(HISTORY_FILE, 'utf-8').trim().split('\n');
    console.log('\n  MCP Benchmark History\n');
    console.log('  Date       | Version  | A    B    C  | Total | Grade | ToolAvg');
    console.log('  ' + '-'.repeat(63));
    for (const line of lines) {
        try {
            const s = JSON.parse(line);
            const d = s.details;
            const date = s.timestamp.substring(0, 10);
            const grade = s.total >= 90 ? 'S' : s.total >= 80 ? 'A' : s.total >= 70 ? 'B' : s.total >= 60 ? 'C' : 'D';
            console.log(`  ${date} | ${(s.version||'?').padEnd(8)} | ${p(d.A)}  ${p(d.B)}  ${p(d.C)} | ${String(s.total).padStart(3)}   |   ${grade}   | ${(s.avgToolScore||0).toFixed(1)}`);
        } catch {}
    }
    console.log();
    function p(d) { return d ? `${String(d.score).padStart(2)}/${d.max}` : '  ?'; }
}

function compareLatest() {
    if (!existsSync(HISTORY_FILE)) { console.log('No history.'); return; }
    const lines = readFileSync(HISTORY_FILE, 'utf-8').trim().split('\n');
    if (lines.length < 2) { console.log('Need >=2 records.'); return; }
    const prev = JSON.parse(lines[lines.length - 2]);
    const curr = JSON.parse(lines[lines.length - 1]);
    console.log(`\n  Compare: v${prev.version} -> v${curr.version}\n`);
    const dims = { A: '工具体系', B: '工具选择', C: '健壮性  ' };
    for (const [k, name] of Object.entries(dims)) {
        const p = prev.details[k]?.score || 0, c = curr.details[k]?.score || 0;
        const d = c - p, a = d > 0 ? '+' : d < 0 ? '-' : '=';
        console.log(`  ${name}  ${String(p).padStart(2)} -> ${String(c).padStart(2)}  ${a}${d !== 0 ? Math.abs(d) : ''}`);
    }
    const td = curr.total - prev.total, ta = td > 0 ? '+' : td < 0 ? '-' : '=';
    console.log(`\n  总分      ${prev.total} -> ${curr.total}  ${ta}${td !== 0 ? Math.abs(td) : ''}\n`);
}
