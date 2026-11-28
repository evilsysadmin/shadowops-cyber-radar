'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {caseNote,caseHash}=require('../lib/trends.js');
const item={name:'Example\nFake heading',type:'watch',date:'2026-11-27',incident:'Unknown',vector:'Unknown',impact:'Possible',lesson:'Check',tags:['web'],sources:[['Report','https://example.org/report']]};
const edition={id:'2026-11-27',period:'Semana',items:[item]};
test('individual case notes retain evidence, type and source dates without inventing facts',()=>{
 const before=JSON.stringify(edition),note=caseNote(edition,0,true);
 for(const value of ['Seguimiento / alerta','Fecha de fuente: 2026-11-27','Incidente: Unknown','Impacto: Possible','Lección: Check','https://example.org/report',caseHash(edition,0)])assert.ok(note.includes(value),value);
 assert.ok(!note.includes('\nFake heading'));assert.equal(JSON.stringify(edition),before);
});
test('local imports are labeled as unverified publication and cannot produce archive links',()=>{
 const local={period:'Local',items:[item]};
 const note=caseNote(local,0);
 assert.match(note,/publicación no acreditada/);assert.doesNotMatch(note,/#case=/);
 assert.throws(()=>caseNote(local,1));
 assert.throws(()=>caseNote({...local,items:[{...item,sources:[['Bad','javascript:alert(1)']]}]},0));
});
