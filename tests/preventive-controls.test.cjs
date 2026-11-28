'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {preventiveControls}=require('../lib/trends.js');
test('groups only explicit technical tags and preserves original lessons, not inferred causes',()=>{
 const edition={items:[{name:'Vendor A',type:'breach',tags:['CI/CD','identidad','CI/CD'],lesson:'Review access'},{name:'Vendor B',type:'watch',tags:[],lesson:'Cloud IAM mentioned in lesson'},{name:'Vendor C',type:'exploit',tags:['GitHub'],lesson:'Review workflow'}]};
 const before=JSON.stringify(edition),report=preventiveControls(edition);
 assert.equal(report.total,3);assert.deepEqual(report.rows.map(r=>r.key),['delivery','identity']);
 assert.deepEqual(report.rows[0].refs.map(r=>r.index),[0,2]);
 assert.equal(report.rows[0].refs[0].lesson,'Review access');assert.match(report.rows[0].check,/workflows/);
 assert.deepEqual(report.unclassified.map(r=>r.index),[1]);assert.equal(JSON.stringify(edition),before);
});
test('empty edition has no suggested groups or invented cases',()=>assert.deepEqual(preventiveControls({items:[]}),{total:0,rows:[],unclassified:[]}));
