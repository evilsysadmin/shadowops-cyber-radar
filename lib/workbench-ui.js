'use strict';
(function(){
  const $=id=>document.getElementById(id);
  const labels={pending:'Pendiente',investigate:'Investigar',covered:'Ya cubierto',dismiss:'Descartar'};
  const reasons={new_cve:'CVE nuevo',historical_match:'Coincidencia histórica',covered_in_window:'Cubierto en el intervalo',unseen_source:'Fuente no vista'};
  let batch=null,rawQueue=null,decisions=new Map(),version=0,dirty=false;
  const storage={getItem:k=>window.localStorage.getItem(k),setItem:(k,v)=>window.localStorage.setItem(k,v),removeItem:k=>window.localStorage.removeItem(k)};
  function persist(){const ok=RadarSession.save(storage,rawQueue,decisions);dirty=!ok;$('persistence').textContent=ok?'Sesión guardada en este navegador.':'No se pudo guardar la sesión actual. Se conserva la última copia válida, si existe; exporta las decisiones antes de salir.';}
  function activate(queue,next,choices){rawQueue=queue;batch=next;decisions=choices;$('export').disabled=false;$('draft').disabled=false;$('clear').disabled=false;$('filter').value='all';$('reason').value='all';$('search').value='';render();}
  window.addEventListener('beforeunload',event=>{if(dirty){event.preventDefault();event.returnValue='';}});
  function node(tag,text){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;}
  function updateCounts(){
    const counts={pending:0,investigate:0,covered:0,dismiss:0};
    for(const c of batch.candidates)counts[decisions.get(c.id)||'pending']++;
    $('counts').textContent=batch.source+' · '+batch.from+' – '+batch.through+' · '+Object.entries(counts).map(([key,n])=>labels[key]+': '+n).join(' · ');
  }
  function render(){
    if(!batch)return;
    updateCounts();
    const filter=$('filter').value;
    const visible=RadarWorkbench.visibleCandidates(batch,decisions,{state:filter,reason:$('reason').value,query:$('search').value});
    $('visible').textContent=visible.length+' de '+batch.candidates.length+' candidatos';
    const cards=visible.map(c=>{
      const card=node('article');
      card.append(node('h2',c.name),node('p',c.title),node('p',c.summary),node('p',c.source+' · Fecha de fuente: '+c.day+' · Incidente: '+(c.incidentDate||'desconocido')),node('p','Propuesta: '+c.proposedType+' · '+reasons[c.reviewReason]));
      const d=c.details||{};
      if(d.requiredAction)card.append(node('p','Acción requerida por CISA: '+d.requiredAction));
      if(d.dueDate)card.append(node('p','Fecha límite CISA (organismos federales de EE. UU.): '+d.dueDate));
      if(d.ransomware)card.append(node('p','Uso en ransomware según KEV: '+(d.ransomware==='Known'?'Conocido':'Desconocido')));
      if(d.sourceKind)card.append(node('p','Tipo de fuente: '+({'affected-organization':'Organización afectada',vendor:'Fabricante',cert:'CERT / CSIRT'}[d.sourceKind])));
      const refs=node('p',c.references.length?'Referencias: '+c.references.map(r=>r.name+' ('+r.edition+')').join(', '):'Sin coincidencias editoriales');
      refs.className='meta';card.append(refs);
      for(const [label,url] of c.sources){const link=node('a',label);link.href=url;link.target='_blank';link.rel='noopener noreferrer';card.append(link,node('div'));}
      const label=node('label','Decisión · '+c.name+' ');
      const select=node('select');
      for(const [key,value] of Object.entries(labels)){const option=node('option',value);option.value=key;select.append(option);}
      select.value=decisions.get(c.id)||'pending';
      select.addEventListener('change',()=>{decisions.set(c.id,select.value);persist();if($('filter').value==='all')updateCounts();else render();});
      label.append(select);card.append(label);return card;
    });
    $('cards').replaceChildren(...(cards.length?cards:[node('p','No hay candidatos para este filtro.')]));
  }
  $('filter').addEventListener('change',render);
  $('reason').addEventListener('change',render);
  $('search').addEventListener('input',render);
  $('queue').addEventListener('change',async()=>{
    const f=$('queue').files[0],token=++version;
    if(!f)return;
    try{
      if(f.size>4*1024*1024)throw Error('Archivo demasiado grande');
      const queue=JSON.parse(await f.text());const next=RadarWorkbench.normalizeBatch(queue);
      if(token!==version)return;
      if((decisions.size||dirty)&&!window.confirm('¿Sustituir la cola y sus decisiones? Exporta primero si necesitas conservarlas.'))return;
      activate(queue,next,new Map());persist();$('notice').textContent='Cola cargada.';
    }catch(e){if(token===version)$('notice').textContent='No se ha cargado: '+e.message;}
    finally{if(token===version)$('queue').value='';}
  });
  $('clear').addEventListener('click',()=>{
    if(!window.confirm('¿Borrar esta sesión local y sus decisiones?'))return;
    if(!RadarSession.clear(storage)){$('persistence').textContent='No se pudo borrar la sesión local. Se conservan la cola y sus decisiones.';return;}
    ++version;rawQueue=null;batch=null;decisions=new Map();dirty=false;
    $('cards').replaceChildren();$('visible').textContent='';$('counts').textContent='Sin cola cargada.';$('export').disabled=true;$('draft').disabled=true;$('clear').disabled=true;
    $('persistence').textContent='Sesión local borrada.';$('notice').textContent='';
  });
  const restored=RadarSession.restore(storage);
  if(restored.status==='restored'){activate(restored.queue,restored.batch,restored.decisions);$('persistence').textContent='Sesión local recuperada (última copia guardada).';}
  else if(restored.status==='unavailable')$('persistence').textContent='No se pudo recuperar la sesión local; puedes importar una cola.';
  function download(report,prefix){
    const blob=new Blob([JSON.stringify(report,null,2)+'\n'],{type:'application/json'});
    if(prefix==='radar-borrador-'&&blob.size>8*1024*1024)throw Error('El borrador excede 8 MiB; reduce la selección.');
    const url=URL.createObjectURL(blob);
    const link=node('a');link.href=url;link.download=prefix+batch.through+'.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  $('export').addEventListener('click',()=>{if(batch)download(RadarWorkbench.decisionReport(batch,decisions),'radar-decisiones-');});
  $('draft').addEventListener('click',()=>{if(batch){try{const draft=RadarWorkbench.draftReport(batch,decisions);if(!draft.candidates.length){$('notice').textContent='Marca algún candidato como Investigar para preparar un borrador.';return;}download(draft,'radar-borrador-');$('notice').textContent='Borrador exportado; requiere verificación y redacción antes de publicar.';}catch(e){$('notice').textContent='No se ha exportado: '+e.message;}}});
})();
