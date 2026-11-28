'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {controlChecklist,caseHash}=require('../lib/trends.js');
const item={name:'Vendor\n[x] fake',type:'watch',date:'2026-11-27',incident:'Unknown',vector:'Unknown',impact:'Unknown',lesson:'Review',tags:['CI/CD','identidad'],sources:[['Source','https://example.org/report']]};
const edition={id:'2026-11-27',period:'Week',pattern:'Pattern',action:'Action',items:[item,{...item,name:'Other',tags:[]}]};
test('checklist exports pending checks, responsibility placeholders and original evidence',()=>{
 const before=JSON.stringify(edition),s=controlChecklist(edition,true);
 assert.equal(s.match(/^\[ \]/gm).length,2);
 assert.doesNotMatch(s,/^\[x\]/m);
 for(const value of ['Responsable:','Evidencia de comprobación:','Lección original: Review','https://example.org/report',caseHash(edition,0),'Fichas sin área asignada','Other'])assert.ok(s.includes(value),value);
 assert.equal(JSON.stringify(edition),before);
});
test('local checklist excludes published references and empty edition has no controls',()=>{
 const local=controlChecklist(edition,false);
 assert.match(local,/publicación no acreditada/);assert.doesNotMatch(local,/#case=/);
 const empty=controlChecklist({...edition,items:[]},true);assert.match(empty,/Sin fichas/);assert.doesNotMatch(empty,/^\[ \]/m);
 assert.throws(()=>controlChecklist({...edition,items:[{...item,sources:[['bad','javascript:alert(1)']]}]},true));
});
