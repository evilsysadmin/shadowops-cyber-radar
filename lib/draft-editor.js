'use strict';
(function(root){
 const {compileDraft}=typeof module==='object'&&module.exports?require('./compile-draft.js'):root.RadarDraftCompiler;
 const text=(s,max=5000)=>typeof s==='string'&&s.trim()&&s.length<=max;
 const date=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
 const fields=['name','type','publicationDate','incident','vector','impact','lesson','tags','additionalSources'];
 function source(s){if(!Array.isArray(s)||s.length!==2||!text(s[0],200)||!text(s[1],2048))throw Error('Fuente inválida');const u=new URL(s[1]);if(u.protocol!=='https:'||u.username||u.password)throw Error('Fuente HTTPS requerida');}
 function loadDraft(d){
  if(!d||d.schemaVersion!==1||d.kind!=='editorial-draft'||d.publicationReady!==false||!date(d.from)||!date(d.through)||d.from>d.through||!d.editorial||!Array.isArray(d.candidates)||!d.candidates.length||d.candidates.length>500)throw Error('Borrador inválido');
  for(const key of ['pattern','action'])if(d.editorial[key]!==null&&typeof d.editorial[key]!=='string')throw Error('Campo editorial inválido');
  const ids=new Set();
  for(const c of d.candidates){
   const e=c?.evidence,r=c?.review;
   if(!e||!r||!text(e.id,2200)||ids.has(e.id)||!text(e.name,401)||!text(e.title,500)||!text(e.summary)||!date(e.day)||e.day<d.from||e.day>d.through||e.decision!=='investigate'||!['CISA KEV','editor-curated disclosures'].includes(e.source)||!Array.isArray(e.sources)||!e.sources.length||e.sources.length>20||typeof r.verified!=='boolean')throw Error('Candidato inválido');
   ids.add(e.id);e.sources.forEach(source);
   for(const key of fields.filter(k=>!['tags','additionalSources'].includes(k)))if(r[key]!==null&&typeof r[key]!=='string')throw Error('Campo de revisión inválido');
   if(!Array.isArray(r.tags)||r.tags.length>40||!r.tags.every(t=>text(t,120))||!Array.isArray(r.additionalSources)||r.additionalSources.length>20)throw Error('Etiquetas o fuentes inválidas');
   r.additionalSources.forEach(source);
   if(r.verified)checkReview(d,c);
  }
  return JSON.parse(JSON.stringify(d));
 }
 function checkReview(d,c){
  // Use the publication compiler for a single candidate, without requiring the
  // remaining candidates or weekly editorial summary to be finished yet.
  compileDraft({schemaVersion:1,kind:'editorial-draft',publicationReady:false,
   from:d.from,through:d.through,editorial:{pattern:'Borrador',action:'Borrador'},
   candidates:[{evidence:c.evidence,review:{...c.review,verified:true}}]});
 }
 function updateReview(d,id,key,value){
  if(!fields.includes(key))throw Error('Campo no editable');
  const c=d.candidates.find(c=>c.evidence.id===id);if(!c)throw Error('Candidato inexistente');
  c.review[key]=value;c.review.verified=false;
 }
 function markVerified(d,id,checked){
  const c=d.candidates.find(c=>c.evidence.id===id);if(!c)throw Error('Candidato inexistente');
  if(checked)checkReview(d,c);c.review.verified=Boolean(checked);
 }
 const MAX_FILE_BYTES=8*1024*1024;
 function exportDraft(d){
  const raw=JSON.stringify(loadDraft(d),null,2)+'\n';
  if(new TextEncoder().encode(raw).length>MAX_FILE_BYTES)throw Error('El borrador excede 8 MiB; reduce su tamaño antes de exportar.');
  return raw;
 }
 const api={loadDraft,updateReview,markVerified,checkReview,exportDraft,MAX_FILE_BYTES};
 if(typeof module==='object'&&module.exports)module.exports=api;else root.RadarDraftEditor=api;
})(globalThis);
