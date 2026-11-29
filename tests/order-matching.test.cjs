// === Profile matching regressions from 5.docx: empty sections never mean all ===
const ts = require('typescript');
require.extensions['.ts'] = (mod, filename) => mod._compile(ts.transpileModule(require('fs').readFileSync(filename, 'utf8'), {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText, filename);
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {matchesOrderProfile} = require('../lib/order-matching.ts');
const order = {direction:'rd',stage:'RD',objectType:'commercial',sections:['АР','КР']};
const profile = entries => ({role:'designer',directionSpecializations:entries});
const entry = (sections, direction='rd', objectType='capital_building') => ({direction,objectType,sections});

test('new executor with no selected sections has no matches', () => {
  assert.equal(matchesOrderProfile(order,{role:'designer',executorCategories:['designer']}),false);
  assert.equal(matchesOrderProfile(order,profile([entry([])])),false);
  assert.equal(matchesOrderProfile(order,null),false);
});
test('match requires a shared section in the same direction and object type', () => {
  assert.equal(matchesOrderProfile(order,profile([entry(['АР'])])),true);
  assert.equal(matchesOrderProfile(order,profile([entry(['ОВ'])])),false);
  assert.equal(matchesOrderProfile(order,profile([entry(['АР'],'pd')])),false);
  assert.equal(matchesOrderProfile(order,profile([entry(['АР'],'rd','linear_object')])),false);
});
test('sections from different specialization entries cannot combine into a match', () => {
  assert.equal(matchesOrderProfile(order,profile([entry([]),entry(['АР'],'pd')])),false);
});
test('linear and legacy profiles retain exact matching without an empty fallback', () => {
  assert.equal(matchesOrderProfile({...order,objectType:'linear'},profile([entry(['АР'])])),false);
  assert.equal(matchesOrderProfile({...order,objectType:'linear'},profile([entry(['АР'],'rd','linear_object')])),true);
  assert.equal(matchesOrderProfile({...order,direction:undefined},{role:'designer',executorCategories:['designer'],specializations:['АР']}),true);
  assert.equal(matchesOrderProfile(order,{role:'designer',executorCategories:['designer'],specializations:['АР'],directionSpecializations:[]}),false);
});
