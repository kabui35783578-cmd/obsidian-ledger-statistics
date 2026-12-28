const test = require('node:test');
const assert = require('node:assert/strict');
const {queryLedger,requestSpendingReport,normalizeReportCaches} = require('../dist/report-ai.cjs');
const R = require('../dist/report.cjs'), core = require('../dist/core.cjs');
const {RequestGate} = require('../dist/request-gate.cjs');
const now = new Date(2026,9,20,12);
function snapshot(){
  const files=[];
  for(let n=1;n<=20;n++){
    const day='2026-10-'+String(n).padStart(2,'0');
    files.push(core.parseLedgerFile('private/'+day+'.md','---\ndate: '+day+'\ntotal: 15.00\n---\n# 今日消费记录\n- 10:00｜餐饮｜￥10.00 (咖啡)\n- 12:00｜交通｜￥5.00 (公交)'));
  }
  return R.buildReportSnapshot(files,{...R.defaultReportPreferences(now),mode:'custom',customRange:{start:'2026-10-11',end:'2026-10-20'}},now,[],[]);
}
const config={endpoint:'https://example.test/v1',model:'mock',apiKey:''};
const query={queries:[{op:'compare',match:'咖啡'}]};
const article=(text='本期 {{Q1.A_amount}}')=>({title:'消费',summary:'',paragraphs:[{heading:'咖啡',text,evidence_ids:['Q1']}]});
function mock(t,answers) {
  const calls=[];
  global.__ledgerTestRequest=req=>{
    const messages=JSON.parse(req.body).messages; calls.push(messages);
    assert.ok(answers.length);
    const answer=answers.shift();
    return {status:200,json:{choices:[{message:{content:JSON.stringify(answer)}}]}};
  };
  t.after(()=>delete global.__ledgerTestRequest);
  return calls;
}
test('range, pagination, literal matches and no file contents outside the snapshot',()=>{
  const s=snapshot(), run=q=>queryLedger(s,q,'Q1').result;
  const a=run({op:'details',match:'咖啡'}),b=run({op:'details',match:'咖啡',page:2});
  assert.equal(a.sections[0].items.length,8);assert.equal(b.sections[0].items.length,2);
  assert.equal(b.sections[0].more,false);
  assert.doesNotMatch(JSON.stringify(a),/private|\.md|raw|path/);
  assert.equal(run({op:'stats',match:'.*'}).facts.A_count.value,0);
  for(const q of [{op:'write'},{op:'stats',path:'x'},{op:'details',period:{start:'2026-09-01',end:'2026-12-20'}},{op:'stats',period:{start:'2026-10-31',end:'2026-10-33'}},{op:'details',page:-1},{op:'compare',min:60,max:50},{op:'history',match:'|'}]) assert.throws(()=>run(q));
});
test('compare, exclude, history, association, rhythm, category and largest record use local math',()=>{
  const s=snapshot(),run=q=>queryLedger(s,q,'Q1').result.facts;
  assert.equal(run({op:'compare',exclude:'公交',excludeTop:1}).A_amount.value,90);
  assert.equal(run({op:'compare',period:{start:'2026-10-11',end:'2026-10-12'}}).delta.value,-120);
  assert.equal(run({op:'association',match:'咖啡',with:'公交'}).both.value,10);
  assert.equal(run({op:'history',max:5}).B_amount.value,50);
  assert.equal(run({op:'categories'}).A_1_amount.value,100);
  assert.equal(run({op:'outliers'}).A_rest_amount.value,140);
  const a=run({op:'rhythm'});assert.equal(a.A_weekday_amount.value+a.A_weekend_amount.value,150);
  s.comparable=false; assert.equal(run({op:'compare'}).delta,undefined);
});
test('new evidence survives frozen cache, unused query stays private',async t=>{
  const s=snapshot(),calls=mock(t,[query,{queries:[{op:'stats',category:'交通'}]},article()]);
  const report=await requestSpendingReport(config,s);
  assert.equal(report.paragraphs[0].text,'本期 100.00元');
  assert.equal(report.investigation.rounds,2);
  assert.equal(JSON.parse(calls[1].at(-1).content).results[0].facts.A_count.value,10);
  const [cache]=normalizeReportCaches([{configuration:'test',fingerprint:s.fingerprint,report,snapshot:s,generatedAt:'now'}]);
  assert.equal(cache.snapshot.evidence.find(e=>e.id==='Q1').recordIds.length,20);
  assert.ok(!s.evidence.some(e=>e.id==='Q2'));
});
test('invalid amount and wrong evidence force correction then basic fallback without adding citations',async t=>{
  const s=snapshot(),n=s.evidence.length;
  const calls=mock(t,[query,article('¥9999'),article('{{Q2.A_amount}}'),{title:'基础',summary:'回退'}]);
  const r=await requestSpendingReport(config,s);
  assert.equal(calls.length,4);assert.equal(r.investigation.mode,'basic');assert.equal(s.evidence.length,n);
  assert.equal(calls.at(-1).length,2);
});
test('five batches max, unsupported or repeated calls fall back',async t=>{
  for(const batches of [[query,query],[{queries:[{op:'shell'}]}],[{queries:Array(5).fill({op:'stats'})}],Array.from({length:6},(_,min)=>({queries:[{op:'stats',min}]}))]){
    const calls=mock(t,[...batches,{summary:'基础'}]);
    const r=await requestSpendingReport(config,snapshot());
    assert.equal(calls.length,batches.length+1);assert.ok(r.investigation.rounds<=5);
    assert.equal(r.investigation.mode,'basic');
  }
});
test('abort between rounds never retries or saves partial evidence',async t=>{
  const s=snapshot(),controller=new AbortController(),calls=mock(t,[query]);
  await assert.rejects(requestSpendingReport(config,s,controller.signal,new RequestGate(),()=>{if(calls.length)controller.abort()}),/取消/);
  assert.equal(calls.length,1);assert.ok(!s.evidence.some(e=>e.id==='Q1'));
});
test('the live investigation and fallback send separate, compatible prompts',async t=>{
  const calls=mock(t,[query,query,{summary:'基础报告'}]);
  const report=await requestSpendingReport(config,snapshot());
  assert.equal(report.investigation.mode,'basic');
  const deep=calls[0][0].content, basic=calls[2][0].content;
  assert.match(deep,/首轮必须输出查询/);
  assert.match(deep,/每段都要引用/);
  assert.match(deep,/实际金额差/);
  assert.match(deep,/不要重复写单位/);
  assert.doesNotMatch(deep,/没有合适引用可以省略|普通文字或Markdown|计算差额或比例|交付可复现代码|真实看板|本次为基础报告/);
  assert.match(basic,/本次为基础报告/);
  assert.doesNotMatch(basic,/首轮必须输出查询|\{\{Q1|"queries"/);
  assert.equal(calls[1][0].content,deep);
});
test('a correction includes the rejected draft and resolves original and queried facts',async t=>{
  const corrected=article('本期 {{overview.current_amount}}，咖啡 {{Q1.A_amount}}');
  corrected.paragraphs[0].evidence_ids.push('overview');
  const calls=mock(t,[query,article('错误数字 9999元'),corrected]);
  const report=await requestSpendingReport(config,snapshot());
  assert.equal(calls[2].at(-2).role,'assistant');
  assert.match(calls[2].at(-2).content,/9999元/);
  assert.match(calls[2].at(-1).content,/不再查询/);
  assert.equal(report.paragraphs[0].text,'本期 150.00元，咖啡 100.00元');
});
test('unresolved first round placeholders do not become a visible basic report',async t=>{
  mock(t,[article(),{summary:'无占位符'}]);
  const report=await requestSpendingReport(config,snapshot());
  assert.equal(report.summary,'无占位符');
});
