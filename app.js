(()=>{

'use strict';
// Los datos se guardan localmente y se sincronizan con Supabase cuando hay sesión.
const KEY='mi-trayectoria-academica-v1';
const $=s=>document.querySelector(s);
const uid=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>{if(v===null||v===undefined||String(v).trim()==='')return null;const s=String(v).trim().replace(',','.');return /^[-+]?\d+(?:\.\d+)?$/.test(s)&&Number.isFinite(Number(s))?Number(s):NaN};
const same=(a,b)=>Math.abs(a-b)<1e-7;
const total=a=>a.reduce((s,x)=>s+x,0);
const blank=()=>({version:1,settings:{name:'',career:'',min:1,max:7,pass:4,decimals:1,round:'nearest',average:'simple'},years:[]});
const load=()=>{try{const s=localStorage.getItem(KEY);if(!s)return blank();const d=JSON.parse(s);validate(d);return d}catch(e){console.error('No se pudo leer el almacenamiento:',e);loadIssue=true;return blank()}};
let loadIssue=false,storageIssue=false,data=load(),view={type:'home'},dialogAction=null,toastTimer=null;
const year=id=>data.years.find(y=>y.id===id);
const semester=id=>{for(const y of data.years){const s=y.semesters.find(s=>s.id===id);if(s)return {y,s}}return {}};
const course=id=>{for(const y of data.years)for(const s of y.semesters){const c=s.courses.find(c=>c.id===id);if(c)return {y,s,c}}return {}};
function save(){if(real)return true;try{if(loadIssue){storageIssue=true;return false}localStorage.setItem(KEY,JSON.stringify(data));storageIssue=false;scheduleSync();return true}catch(e){storageIssue=true;toast('No se pudo guardar. Exporta un respaldo antes de cerrar.',true);return false}}
function saveStatus(){const t=real?'Simulación sin guardar':storageIssue||loadIssue?'No guardado · exporta respaldo':'Guardado en este navegador';const x=$('#save-status'),m=$('#mobile-save');if(x)x.textContent=t;if(m)m.textContent=real?'Simulación':storageIssue||loadIssue?'Sin guardar':'Guardado local'}
function toast(message,error=false){const el=$('#toast');el.textContent=message;el.className='toast show'+(error?' error':'');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.className='toast',4200)}
function navigate(type,id=null){if(real){data=real;real=null;}view={type,id};$('#sidebar').classList.remove('open');render();window.scrollTo({top:0,behavior:'instant'})}
const makeYear=name=>({id:uid(),name,semesters:[]});
const makeSem=(name,start='',end='')=>({id:uid(),name,start,end,courses:[]});
const makeCourse=(name,credits=1)=>({id:uid(),name,credits,pass:'',examId:'',exempt:'',examMin:'',nodes:[]});
const makeNode=(name='Evaluación',weight=0)=>({id:uid(),name,weight:String(weight),grade:'',recovery:'',useRecovery:false,children:[]});
function cloneStructure(c){const d=structuredClone(c),oldExam=c.examId;d.id=uid();delete d.closed;delete d.confirmed;delete d.done;delete d.requires;d.name=c.name+' (copia)';d.examId='';const walk=n=>{const old=n.id;n.id=uid();if(old===oldExam)d.examId=n.id;delete n.date;n.grade='';n.recovery='';n.useRecovery=false;n.children.forEach(walk)};d.nodes.forEach(walk);return d}
function findNode(nodes,id){for(const n of nodes){if(n.id===id)return {n,list:nodes};const result=findNode(n.children,id);if(result)return result}return null}
function weightSum(nodes){const w=nodes.map(n=>num(n.weight));return w.every(v=>v!==null&&Number.isFinite(v))?total(w):NaN}
function fmt(x,places=data.settings.decimals){return x===null||!Number.isFinite(x)?'—':Number(x).toLocaleString('es-CL',{minimumFractionDigits:places,maximumFractionDigits:places})}
function pct(x){return Number.isFinite(x)?Number(x.toFixed(4)).toLocaleString('es-CL')+'%':'—'}
function rounded(x){if(!Number.isFinite(x))return null;const f=10**data.settings.decimals;return (data.settings.round==='truncate'?Math.floor(x*f+1e-8):Math.round(x*f+1e-8))/f}
function validGrade(v){return v!==null&&Number.isFinite(v)&&v>=data.settings.min&&v<=data.settings.max}
function evaluateNode(n){
  if(n.children.length){return evaluateList(n.children,true)}
  const v=num(n.useRecovery?n.recovery:n.grade);
  if(v===null)return {ok:true,mass:0,contrib:0,complete:false,issues:[]};
  if(!validGrade(v))return {ok:false,mass:0,contrib:0,complete:false,issues:['Nota fuera de escala o no válida']};
  return {ok:true,mass:1,contrib:v,complete:true,issues:[]}
}
function evaluateList(nodes,strict=true){
  const issues=[];let mass=0,contrib=0;
  if(!nodes.length)return {ok:false,mass:0,contrib:0,complete:false,issues:['Agrega evaluaciones']};
  const w=nodes.map(n=>num(n.weight)),sum=weightSum(nodes);
  if(w.some(v=>v===null||!Number.isFinite(v)||v<0||v>100))issues.push('Hay ponderaciones no válidas');
  if(strict&&!same(sum,100))issues.push('Las ponderaciones deben sumar 100%');
  if(!Number.isFinite(sum)||sum<=0)issues.push('La ponderación total debe ser positiva');
  if(issues.length)return {ok:false,mass,contrib,complete:false,issues};
  nodes.forEach((n,i)=>{if(w[i]===0)return;const e=evaluateNode(n);if(!e.ok)issues.push((n.name||'Evaluación')+': '+e.issues.join('; '));mass+=e.mass*w[i]/sum;contrib+=e.contrib*w[i]/sum});
  return {ok:!issues.length,mass,contrib,complete:!issues.length&&same(mass,1),issues}
}
function courseResult(c){
  const all=evaluateList(c.nodes),pass=num(c.pass)??data.settings.pass;
  const exam=c.nodes.find(n=>n.id===c.examId);
  const pre=exam?evaluateList(c.nodes.filter(n=>n.id!==exam.id),false):null;
  const preAvg=pre?.ok&&pre.mass>0?pre.contrib/pre.mass:null;
  const preFinal=pre?.complete?rounded(preAvg):null;
  const ex=num(c.exempt),em=num(c.examMin),examCalc=exam?evaluateNode(exam):null;
  let issues=[...all.issues];
  if(!validGrade(pass))issues.push('Nota de aprobación inválida');
  if(c.examId&&!exam)issues.push('Selecciona un examen existente');
  if(ex!==null&&(!exam||!validGrade(ex)))issues.push('Eximición: selecciona un examen y una nota válida');
  if(em!==null&&(!exam||!validGrade(em)))issues.push('Mínimo de examen: selecciona un examen y una nota válida');
  if(exam&&mode(c)!=='never'&&num(exam.weight)===100)issues.push('Para eximirte necesitas notas de presentación con peso positivo');if(exam&&!(num(exam.weight)>0))issues.push('El examen debe tener ponderación positiva');
  const validConfig=issues.length===0;
  const conditions=exemptionRules(c,exam);
if(conditions.invalid)issues.push('Revisa los requisitos de eximición');
const rulesOK=validConfig&&!conditions.invalid;
const exempted=conditions.met&&rulesOK&&exam&&ex!==null&&pre?.complete&&preFinal>=ex;
  let final=null,status='En curso';
  if(exempted){final=preFinal;status=final>=pass?'Eximido / aprobado':'Eximido / reprobado'}
  else if(rulesOK&&all.complete){final=rounded(all.contrib);const emOK=em===null||(examCalc?.complete&&rounded(examCalc.contrib)>=em);status=final>=pass&&emOK?'Aprobado':'Reprobado'}
  else if(!rulesOK){status=c.nodes.length?'Revisar configuración':'Sin evaluaciones'}
  const provisional=validConfig&&all.mass>0?rounded(all.contrib/all.mass):null;
  const progress=validConfig?(exempted?1:all.mass):0;
  return {all,pass,exam,pre,preAvg,preFinal,ex,em,exempted,final,status,provisional,progress,validConfig:rulesOK,conditions,issues,examCalc}
}
function classStatus(status){return status.includes('reprobado')||status==='Reprobado'?'bad':status.includes('aprobado')||status==='Aprobado'?'good':status.includes('Revisar')?'warn':''}
function summary(courses){const completed=courses.map(c=>({c,r:courseResult(c)})).filter(x=>x.r.final!==null);let w=completed.map(x=>data.settings.average==='credits'?Number(x.c.credits):1),sum=total(w);
return {avg:sum?total(completed.map((x,i)=>x.r.final*w[i]))/sum:null,n:courses.length,done:completed.length,approved:completed.filter(x=>classStatus(x.r.status)==='good').length,credits:total(completed.filter(x=>classStatus(x.r.status)==='good').map(x=>Number(x.c.credits)||0))}}
const allCourses=()=>data.years.flatMap(y=>y.semesters.flatMap(s=>s.courses));
const dateLabel=s=>s.start||s.end?[(s.start||'').split('-').reverse().join('/'),(s.end||'').split('-').reverse().join('/')].filter(Boolean).join(' — '):'Sin fechas';
const action=(name,label,extra='',cls='')=>'<button type="button" class="btn '+cls+'" data-action="'+name+'" '+extra+'>'+label+'</button>';
const dId=id=>'data-id="'+esc(id)+'"';
const statusPill=r=>'<span class="pill '+classStatus(r.status)+'">'+esc(r.status)+'</span>';
function field(label,key,value,type='text',extra=''){return '<label class="field"><span>'+label+'</span><input '+(type==='number'?'type="text" inputmode="decimal" maxlength="40"':('type="'+type+'"'+(type==='text'?' maxlength="160"':'')))+' name="'+key+'" value="'+esc(value)+'" '+extra+'></label>'}
function renderHeader(crumb,title,sub='',actions=''){return '<header class="top"><div><p class="crumb">'+crumb+'</p><h1 class="title">'+esc(title)+'</h1><p class="sub">'+esc(sub)+'</p></div><div class="actions">'+actions+'</div></header>'}
function empty(title,copy,buttons){return '<div class="card empty"><div class="empty-icon">＋</div><h2>'+esc(title)+'</h2><p>'+esc(copy)+'</p><div class="actions">'+buttons+'</div></div>'}
function stats(courses){const s=summary(courses);return '<div class="stats"><div class="card stat feature"><small>Promedio general cerrado</small><strong>'+fmt(s.avg)+'</strong><small>'+(data.settings.average==='credits'?'Ponderado por créditos':'Promedio simple')+'</small></div><div class="card stat"><small>Asignaturas registradas</small><strong>'+s.n+'</strong><small>'+s.done+' con nota final</small></div><div class="card stat"><small>Asignaturas aprobadas</small><strong>'+s.approved+'</strong><small>Incluye eximiciones aprobadas</small></div><div class="card stat"><small>Créditos aprobados</small><strong>'+fmt(s.credits,0)+'</strong><small>De asignaturas cerradas</small></div></div>'}
function courseRow(c){const r=courseResult(c),g=r.final??r.provisional;return '<article class="rowcard"><div><h3>'+esc(c.name)+'</h3><p>'+esc(c.credits)+' créditos · '+c.nodes.length+' evaluaciones principales</p><div class="progress" style="width:min(180px,100%);margin-top:8px"><span style="width:'+Math.min(100,r.progress*100)+'%"></span></div></div><div class="right">'+statusPill(r)+'<div><div class="grade">'+fmt(g)+'</div><p style="text-align:right">'+(r.final!==null?'Final':r.provisional!==null?'Parcial':'')+'</p></div>'+action('course','Abrir',dId(c.id),'small')+'</div></article>'}
function semRow(s){const r=summary(s.courses);return '<article class="rowcard"><div><h3>'+esc(s.name)+'</h3><p>'+esc(dateLabel(s))+' · '+s.courses.length+' asignaturas</p></div><div class="right"><div><div class="grade">'+fmt(r.avg)+'</div><p>Promedio cerrado</p></div>'+action('semester','Abrir',dId(s.id),'small')+'</div></article>'}
function chart(){const items=data.years.flatMap(y=>y.semesters.map(s=>({label:y.name+' · '+s.name,avg:summary(s.courses).avg}))).filter(x=>x.avg!==null);return items.length?'<div class="bar-chart">'+items.map(x=>'<div class="chart-row"><span title="'+esc(x.label)+'">'+esc(x.label)+'</span><div class="progress"><span style="width:'+Math.max(0,Math.min(100,(x.avg-data.settings.min)/(data.settings.max-data.settings.min)*100))+'%"></span></div><strong>'+fmt(x.avg)+'</strong></div>').join('')+'</div><p class="smalltext">Escala: '+fmt(data.settings.min)+' a '+fmt(data.settings.max)+'. Solo promedios de asignaturas cerradas.</p>':'<p class="smalltext">Los promedios por semestre aparecerán cuando cierres tus primeras asignaturas.</p>'}
function renderSidebar(){
let active=(t,id)=>view.type===t&&(id===undefined||view.id===id)?' active':'';
const selectedYear=view.type==='year'?view.id:view.type==='semester'?semester(view.id).y?.id:view.type==='course'?course(view.id).y?.id:null;
const selectedSem=view.type==='semester'?view.id:view.type==='course'?course(view.id).s?.id:null;
$('#sidebar').innerHTML='<div class="brand"><span class="brandmark">m.</span><div><b>Mi trayectoria</b><small>'+esc(data.settings.career||'Gestión académica')+'</small></div></div>'+
'<button class="nav'+active('home')+'" data-action="home">⌂ &nbsp; Resumen</button><button class="nav'+active('stats')+'" data-action="stats">▥ &nbsp; Estadísticas</button><button class="nav" data-action="calendar">▦ &nbsp; Calendario</button><button class="nav" data-action="theme">◐ &nbsp; Cambiar tema</button><div id="cloudbadge" class="save-note"></div><div class="side-title">Años académicos</div>'+
data.years.map(y=>'<button class="nav year'+(selectedYear===y.id?' active':'')+'" data-action="year" '+dId(y.id)+'>▾ &nbsp; '+esc(y.name)+' <span class="mini">'+y.semesters.length+'</span></button>'+y.semesters.map(s=>'<button class="nav sem'+(selectedSem===s.id?' active':'')+'" data-action="semester" '+dId(s.id)+'>'+esc(s.name)+' <span class="mini">'+s.courses.length+'</span></button>').join('')).join('')+
'<button class="nav side-add" data-action="new-year">＋ &nbsp; Nuevo año</button><div class="side-bottom"><div class="side-title">Preferencias</div><button class="nav'+active('settings')+'" data-action="settings">⚙ &nbsp; Configuración y datos</button><p class="save-note" id="save-status"></p></div>';
saveStatus();cloudStatus()}
function renderHome(){
const cs=allCourses(),recent=data.years.flatMap(y=>y.semesters.map(s=>({y,s}))).slice(-3).reverse();
$('#main').innerHTML=renderHeader('Inicio','Tu trayectoria académica',data.settings.name?'Hola, '+data.settings.name+'. Organiza y consulta tus resultados.':'Organiza todas tus asignaturas en un solo lugar.',action('new-year','＋ Nuevo año','','primary'))+
(loadIssue?'<div class="notice bad">No se pudo leer el almacenamiento previo. No se sobrescribirá. Exporta datos nuevos si los introduces o restaura un respaldo desde Configuración.</div>':'')+
stats(cs)+(!data.years.length?empty('Crea tu primer año académico','Añade un año, luego un semestre y tus asignaturas. Sus calificaciones pueden tener tantos niveles de subevaluaciones como necesites.',action('new-year','Crear año','','primary')+action('demo','Cargar ejemplo de práctica')):'<div class="grid2"><section class="card"><div class="course-head"><h2>Últimos semestres</h2></div><div class="list" style="margin-top:14px">'+(recent.length?recent.map(({y,s})=>'<p class="kicker" style="margin:6px 0 0">'+esc(y.name)+'</p>'+semRow(s)).join(''):'<p class="smalltext">Crea un semestre en uno de tus años.</p>')+'</div></section><section class="card"><h2>Promedios por semestre</h2>'+chart()+'</section></div><div class="section-heading"><h2>Historial por año</h2></div><div class="list">'+data.years.map(y=>'<div class="card year-panel"><div class="section-heading"><div><h3>'+esc(y.name)+'</h3><p class="smalltext" style="margin:4px 0 0">'+y.semesters.length+' semestres · Promedio '+fmt(summary(y.semesters.flatMap(s=>s.courses)).avg)+'</p></div>'+action('year','Ver año',dId(y.id),'small')+'</div></div>').join('')+'</div>');
}
function renderYear(y){$('#main').innerHTML=renderHeader('Años académicos',y.name,'Consulta los resultados y semestres de este año.',action('edit-year','Editar',dId(y.id))+action('delete-year','Eliminar',dId(y.id),'danger')+action('new-sem','＋ Semestre',dId(y.id),'primary'))+stats(y.semesters.flatMap(s=>s.courses))+'<div class="section-heading"><h2>Semestres</h2></div>'+(y.semesters.length?'<div class="list">'+y.semesters.map(semRow).join('')+'</div>':empty('Sin semestres todavía','Define sus fechas y añade las asignaturas.',action('new-sem','Añadir semestre',dId(y.id),'primary')))}
function renderSemester(y,s){$('#main').innerHTML=renderHeader('<button class="button-link" data-action="year" '+dId(y.id)+'>'+esc(y.name)+'</button> / Semestres',s.name,dateLabel(s),action('edit-sem','Editar fechas y nombre',dId(s.id))+action('delete-sem','Eliminar',dId(s.id),'danger')+action('new-course','＋ Asignatura',dId(s.id),'primary'))+stats(s.courses)+'<div class="section-heading"><h2>Asignaturas</h2></div>'+(s.courses.length?'<div class="list">'+s.courses.map(courseRow).join('')+'</div>':empty('Añade una asignatura','Registra sus evaluaciones, ponderaciones, notas y subnotas.',action('new-course','Crear asignatura',dId(s.id),'primary')))}
function renderStats(){const cs=allCourses();$('#main').innerHTML=renderHeader('Estadísticas','Tu rendimiento','Indicadores de tus asignaturas con nota final.')+stats(cs)+'<section class="card"><h2>Promedio por semestre</h2>'+chart()+'</section><div class="section-heading"><h2>Historial de asignaturas</h2></div><div class="card table-wrap"><table class="simple-table"><thead><tr><th>Año</th><th>Semestre</th><th>Asignatura</th><th>Créditos</th><th>Nota final</th><th>Estado</th></tr></thead><tbody>'+data.years.flatMap(y=>y.semesters.flatMap(s=>s.courses.map(c=>{const r=courseResult(c);return '<tr><td>'+esc(y.name)+'</td><td>'+esc(s.name)+'</td><td><button class="button-link" data-action="course" '+dId(c.id)+'>'+esc(c.name)+'</button></td><td>'+esc(c.credits)+'</td><td>'+fmt(r.final)+'</td><td>'+statusPill(r)+'</td></tr>'}))).join('')+'</tbody></table>'+(cs.length?'':'<p class="smalltext">Aún no hay asignaturas.</p>')+'</div>'}
function renderSettings(){const s=data.settings;$('#main').innerHTML=renderHeader('Configuración','Personaliza tu sistema','Ajusta reglas generales, cambia el nombre de tu carrera y protege tus datos.')+
'<div class="grid2"><section class="card"><h2>Preferencias académicas</h2><form id="settings-form"><div class="fieldgrid">'+field('Tu nombre','name',s.name)+field('Carrera','career',s.career)+field('Nota mínima','min',s.min,'number','required')+field('Nota máxima','max',s.max,'number','required')+field('Aprobación por defecto','pass',s.pass,'number','required')+'<label class="field"><span>Decimales</span><select name="decimals">'+[0,1,2,3].map(n=>'<option value="'+n+'" '+(s.decimals===n?'selected':'')+'>'+n+'</option>').join('')+'</select></label><label class="field"><span>Redondeo de notas finales</span><select name="round"><option value="nearest" '+(s.round==='nearest'?'selected':'')+'>Al más cercano</option><option value="truncate" '+(s.round==='truncate'?'selected':'')+'>Truncamiento</option></select></label><label class="field"><span>Promedio de asignaturas</span><select name="average"><option value="simple" '+(s.average==='simple'?'selected':'')+'>Simple</option><option value="credits" '+(s.average==='credits'?'selected':'')+'>Por créditos</option></select></label></div><p class="smalltext">Las notas internas conservan todos sus decimales. Se aplica el redondeo elegido a la nota final, al promedio de presentación para eximición y a la nota compuesta del examen para su mínimo. Cambiar estas reglas recalcula todo el historial.</p><button class="btn primary" type="submit">Guardar preferencias</button></form></section>'+
'<section class="card"><h2>Respaldo de información</h2><p class="sub" style="margin-top:10px">Los datos permanecen en este navegador. No subas tus notas ni respaldos a GitHub.</p><div class="notice">Exporta un archivo JSON cada cierto tiempo y antes de actualizar la página, cambiar de dispositivo o borrar datos del navegador.</div><div class="actions">'+action('export','Exportar respaldo JSON','','primary')+action('import','Importar respaldo')+'</div><hr class="divider"><h3>Datos personales</h3><p class="smalltext">Importar un respaldo reemplaza todos los registros actuales. Borrar los datos también elimina el historial local.</p>'+action('reset','Borrar todos los datos','','danger')+'</section></div>'}
function weightBadge(nodes,id){const w=weightSum(nodes);return '<span id="'+id+'" class="weight '+(same(w,100)?'':'bad')+'">'+pct(w)+' / 100%</span>'}
function nodeHTML(n,depth,root=false,c){
const isGroup=n.children.length>0,e=evaluateNode(n),v=e.ok&&e.mass>0?e.contrib/e.mass:null,exam=root&&c.examId===n.id,recOpen=n.useRecovery||n.recovery!=='';
return '<div class="eval '+(isGroup?'group':'')+'" data-node="'+esc(n.id)+'"><div class="eval-head"><span class="eval-kind">'+(isGroup?'▾ EVALUACIÓN COMPUESTA':'• NOTA DIRECTA')+(exam?' · EXAMEN':'')+'</span><div class="actions">'+(!isGroup?action('split','＋ Subnotas',dId(n.id),'small'):action('add-child','＋ Subnota',dId(n.id),'small'))+action('delete-node','Eliminar',dId(n.id),'small danger')+'</div></div><div class="eval-fields">'+field('Nombre','name',n.name,'text','data-node-field="name" aria-label="Nombre de evaluación"')+field('Pond. (%)','weight',n.weight,'number','data-node-field="weight" aria-label="Ponderación de '+esc(n.name)+'"')+(isGroup?'<div class="field"><span>Calculada*</span><div class="calcbox" id="node-value-'+esc(n.id)+'">'+fmt(v,2)+'</div></div>':field('Nota','grade',n.grade,'number','data-node-field="grade" placeholder="Pendiente" aria-label="Nota de '+esc(n.name)+'"'))+'</div>'+
(!isGroup?'<details class="rec" '+(recOpen?'open':'')+'><summary>Recuperativa / reemplazo</summary><div class="fieldgrid">'+field('Nota de reemplazo','recovery',n.recovery,'number','data-node-field="recovery" placeholder="Pendiente"')+'<label class="check"><input type="checkbox" data-node-field="useRecovery" '+(n.useRecovery?'checked':'')+'> Usar nota de reemplazo</label></div></details>':'')+
'<div class="eval-error" id="node-error-'+esc(n.id)+'">'+esc(e.ok?'':e.issues.join(' · '))+'</div>'+
(isGroup?'<div class="nested">'+n.children.map(ch=>nodeHTML(ch,depth+1,false,c)).join('')+'</div><div class="group-footer">'+weightBadge(n.children,'weight-'+esc(n.id))+' '+action('add-child','＋ Agregar subnota',dId(n.id),'small')+'</div>':'')+'</div>'}
function renderCourse(y,s,c){
$('#main').innerHTML=renderHeader('<button class="button-link" data-action="year" '+dId(y.id)+'>'+esc(y.name)+'</button> / <button class="button-link" data-action="semester" '+dId(s.id)+'>'+esc(s.name)+'</button> / Asignatura',c.name,c.credits+' créditos',action('edit-course','Editar',dId(c.id))+action('duplicate-course','Duplicar estructura',dId(c.id))+action('delete-course','Eliminar',dId(c.id),'danger'))+
'<div class="detail-grid"><div class="course-main"><section class="card"><div class="course-head"><h2>Evaluaciones</h2>'+weightBadge(c.nodes,'root-weight')+'</div><p class="smalltext">Cada nivel debe sumar 100%. Puedes crear subnotas de cualquier evaluación, incluso dentro de otra subnota. Las notas vacías están pendientes. *Una nota compuesta incompleta muestra su promedio parcial.</p><div id="eval-tree">'+(c.nodes.length?c.nodes.map(n=>nodeHTML(n,0,true,c)).join(''):'<div class="notice">Todavía no tienes evaluaciones. Añade una evaluación directa o conviértela después en compuesta.</div>')+'</div><div style="margin-top:14px">'+action('add-root','＋ Agregar evaluación','','primary')+'</div></section><section class="card" style="margin-top:14px"><details class="details-settings" open><summary>PAF y reglas de aprobación</summary><div class="fieldgrid">'+field('Nota de aprobación (vacía = general)','pass',c.pass,'number','data-course-field="pass" placeholder="'+esc(data.settings.pass)+'"')+'<label class="field"><span>Evaluación que corresponde a la PAF</span><select data-course-field="examId"><option value="">Sin examen designado</option>'+c.nodes.map(n=>'<option value="'+esc(n.id)+'" '+(c.examId===n.id?'selected':'')+'>'+esc(n.name)+'</option>').join('')+'</select></label>'+field('Promedio mínimo para eximirse','exempt',c.exempt,'number','data-course-field="exempt" placeholder="Sin eximición"')+field('Mínimo de PAF para aprobar','examMin',c.examMin,'number','data-course-field="examMin" placeholder="Sin mínimo"')+'</div><p class="smalltext">Si alcanzas la nota de eximición tras completar las demás evaluaciones, la nota de presentación, normalizada sin examen, será tu final. El mínimo de examen se exige solo cuando no hay eximición.</p></details></section></div><div class="detail-side"><section class="card" id="result-card"></section><section class="card"><h2>Simular objetivo</h2><p class="smalltext">¿Qué promedio necesitas en todas las notas que faltan? El cálculo supone que las ponderaciones actuales no cambian.</p><label class="field select-target"><span>Nota final que quieres alcanzar</span><input id="target-input" inputmode="decimal" value="'+esc(c.pass||data.settings.pass)+'"></label><div id="target-result"></div><div id="exam-target-result"></div></section></div></div>';
enhance(c);addCourseExtras(c);refreshCourse(c)
}
function updateBadge(id,nodes){const e=document.getElementById(id);if(!e)return;const w=weightSum(nodes);e.textContent=pct(w)+' / 100%';e.classList.toggle('bad',!same(w,100))}
function refreshCourse(c){
const r=courseResult(c);updateBadge('root-weight',c.nodes);
function walk(n){const e=evaluateNode(n),err=document.getElementById('node-error-'+n.id),v=document.getElementById('node-value-'+n.id);if(err)err.textContent=e.ok?'':e.issues.join(' · ');if(v)v.textContent=fmt(e.ok&&e.mass>0?e.contrib/e.mass:null,2);if(n.children.length){updateBadge('weight-'+n.id,n.children);n.children.forEach(walk)}}
c.nodes.forEach(walk);
$('#result-card').innerHTML='<div class="course-head"><h2>Resultado</h2>'+statusPill(r)+'</div><p class="kicker" style="margin:16px 0 5px">'+(r.final!==null?'Nota final':r.provisional!==null?'Promedio parcial':'Nota final aún no disponible')+'</p><div class="summaryval">'+fmt(r.final??r.provisional)+'</div><div class="summaryrow"><span class="smalltext">Avance ponderado</span><strong>'+pct(r.progress*100)+'</strong></div><div class="progress"><span style="width:'+Math.min(100,r.progress*100)+'%"></span></div><div class="summaryrow"><span class="smalltext">Aprobación</span><strong>'+fmt(r.pass)+'</strong></div>'+
(r.exam?'<div class="summaryrow"><span class="smalltext">Presentación '+(r.pre?.complete?'completa':'parcial')+'</span><strong>'+fmt(r.pre?.complete?r.preFinal:r.pre?.ok?r.preAvg:null,r.pre?.complete?data.settings.decimals:2)+'</strong></div>'+(r.ex!==null?'<div class="summaryrow"><span class="smalltext">Eximición</span><strong>'+fmt(r.ex)+'</strong></div>':'')+(r.em!==null?'<div class="summaryrow"><span class="smalltext">Mínimo examen</span><strong>'+fmt(r.em)+'</strong></div>':''):'')+
(r.exempted?'<div class="notice">Eximición alcanzada. La presentación se utiliza como nota final.</div>':r.issues.length?'<div class="notice warn">'+r.issues.map(esc).join('<br>')+'</div>':r.final===null?'<p class="smalltext">El promedio parcial solo incluye las notas ingresadas, según su peso efectivo.</p>':'<p class="smalltext">Resultado final con el redondeo configurado.</p>');
updateTarget(c,r);updateExamTargets(c,r);showRules(c,r);saveStatus()
}
function updateTarget(c,r=courseResult(c)){const o=$('#target-result'),target=num($('#target-input')?.value);if(!o)return;if(!validGrade(target)){o.innerHTML='<div class="notice warn">Escribe una nota válida dentro de tu escala.</div>';return}
if(!r.validConfig){o.innerHTML='<div class="notice warn">Completa y corrige primero las ponderaciones.</div>';return}
if(r.final!==null){o.innerHTML='<div class="notice">'+(r.final>=target?'Ya alcanzaste esta nota.':'La asignatura ya está cerrada; su nota es '+fmt(r.final)+'.')+'</div>';return}
const remaining=1-r.all.mass;
const needed=(target-r.all.contrib)/remaining;const display=Math.ceil((needed-1e-9)*100)/100;
o.innerHTML=needed>data.settings.max+1e-7?'<div class="notice bad">No es posible alcanzar ese objetivo con las ponderaciones actuales sin eximición o cambios en las notas.</div>':'<div class="summaryval" style="font-size:34px">'+fmt(Math.max(data.settings.min,display),2)+'</div><p class="smalltext">'+(needed<=data.settings.min?'La nota mínima de la escala basta para el objetivo ponderado.':'Promedio ponderado necesario en el '+pct(remaining*100)+' pendiente.')+'</p>';
o.innerHTML+='<p class="smalltext">Estimación conservadora antes de redondear; no simula una futura eximición'+(r.em!==null?' ni garantiza el mínimo de examen':'')+'.</p>'
}
function updateExamTargets(c,r){
const el=$('#exam-target-result');if(!el)return;el.innerHTML='';
if(!r.validConfig||!r.exam||r.final!==null)return;
let rows=[];
if(r.ex!==null&&r.pre?.ok&&!r.pre.complete){
 const remaining=1-r.pre.mass,need=(r.ex-r.pre.contrib)/remaining;
 rows.push('<strong>Para eximirte</strong><p class="smalltext">'+(need>data.settings.max+1e-7?'El objetivo de presentación no es alcanzable con las notas actuales antes del redondeo.':'Promedio necesario en la presentación pendiente: '+fmt(Math.max(data.settings.min,Math.ceil((need-1e-9)*100)/100),2))+'.</p>');
}
if(r.pre?.complete&&r.examCalc?.ok&&!r.examCalc.complete&&!r.exempted){
 const ew=num(r.exam.weight)/100,ungraded=1-r.examCalc.mass;
 const rawNeed=(r.pass-r.all.contrib)/(ew*ungraded);
 const requirement=r.em===null?rawNeed:Math.max(rawNeed,(r.em-r.examCalc.contrib)/ungraded);
 rows.push('<strong>Para aprobar con examen</strong><p class="smalltext">'+(requirement>data.settings.max+1e-7?'No es posible llegar a los mínimos antes del redondeo.':'Promedio requerido en lo pendiente del examen: '+fmt(Math.max(data.settings.min,Math.ceil((requirement-1e-9)*100)/100),2))+'.</p>');
}
if(rows.length)el.innerHTML='<hr class="divider">'+rows.join('')+'<p class="smalltext">Valores conservadores, calculados antes del redondeo.</p>';
}
function render(){renderSidebar();if(view.type==='year'){const y=year(view.id);if(y)return renderYear(y)}if(view.type==='semester'){const {y,s}=semester(view.id);if(s)return renderSemester(y,s)}if(view.type==='course'){const {y,s,c}=course(view.id);if(c)return renderCourse(y,s,c)}if(view.type==='calendar')return calendar();if(view.type==='stats'){renderStats();advancedStats();return}if(view.type==='settings'){renderSettings();return cloudPanel()}view={type:'home'};renderHome();drawMap();homeExtras()}
// El respaldo es un documento JSON validado antes de reemplazar los datos existentes.
function validate(d){
  const fail=()=>{throw new Error('El archivo no tiene una estructura académica válida.')};
  const str=x=>typeof x==='string'&&x.length<=1000,ids=new Set(),id=x=>{if(!str(x)||!/^[-.a-zA-Z0-9_]+$/.test(x)||ids.has(x))fail();ids.add(x)};
  const finite=x=>typeof x==='number'&&Number.isFinite(x);
  if(!d||d.version!==1||!d.settings||!Array.isArray(d.years))fail();
  const s=d.settings;
  if(!str(s.name)||!str(s.career)||!finite(s.min)||!finite(s.max)||!finite(s.pass)||s.min<0||s.max>100||s.min>=s.max||s.pass<s.min||s.pass>s.max||![0,1,2,3].includes(s.decimals)||!['nearest','truncate'].includes(s.round)||!['simple','credits'].includes(s.average))fail();
  const date=x=>x===''||/^\d{4}-\d{2}-\d{2}$/.test(x);
  function node(n){if(!n||!str(n.name)||!str(n.weight)||!str(n.grade)||!str(n.recovery)||typeof n.useRecovery!=='boolean'||!Array.isArray(n.children))fail();id(n.id);n.children.forEach(node)}
  d.years.forEach(y=>{if(!y||!str(y.name)||!y.name.trim()||!Array.isArray(y.semesters))fail();id(y.id);y.semesters.forEach(s=>{if(!s||!str(s.name)||!s.name.trim()||!str(s.start)||!str(s.end)||!date(s.start)||!date(s.end)||(s.start&&s.end&&s.start>s.end)||!Array.isArray(s.courses))fail();id(s.id);s.courses.forEach(c=>{if(!c||!str(c.name)||!c.name.trim()||!finite(c.credits)||c.credits<=0||!str(c.pass)||!str(c.exempt)||!str(c.examMin)||!str(c.examId)||!Array.isArray(c.nodes))fail();id(c.id);if(c.requires!==undefined&&(!Array.isArray(c.requires)||!c.requires.every(str)))fail();
if(c.rule&&!['never','average','combined'].includes(c.rule))fail();
for(const k of ['eachMin','exceptions','extra','code'])if(c[k]!==undefined&&!str(c[k]))fail();
for(const k of ['done','closed','confirmed'])if(c[k]!==undefined&&typeof c[k]!=='boolean')fail();
c.nodes.forEach(node);if(c.examId&&!c.nodes.some(n=>n.id===c.examId))fail()})})});
  return true
}
function openDialog(title,copy,body,callback){
  $('#dialog-inner').innerHTML='<h2>'+esc(title)+'</h2><p>'+esc(copy)+'</p><div class="fieldgrid">'+body+'</div>';
  dialogAction=callback;$('#dialog').showModal()
}
function formData(form){return Object.fromEntries(new FormData(form).entries())}
function mustName(v){if(!v?.trim())throw Error('Ingresa un nombre.');return v.trim()}
function mustCredits(v){const n=num(v);if(n===null||!Number.isFinite(n)||n<=0)throw Error('Los créditos deben ser positivos.');return n}
function nextName(prefix,arr){return prefix+' '+(arr.length+1)}
function nextWeight(arr){const w=weightSum(arr);return Number.isFinite(w)?Math.max(0,100-w):0}
function yearDialog(y=null){
  openDialog(y?'Editar año':'Nuevo año académico','Puedes usar el año calendario o el nivel de tu carrera.',field('Nombre del año','name',y?.name??String(new Date().getFullYear()),'text','required maxlength="120"'),v=>{const name=mustName(v.name);if(y)y.name=name;else{y=makeYear(name);data.years.push(y)}save();navigate('year',y.id)})
}
function semDialog(y,s=null){
  openDialog(s?'Editar semestre':'Nuevo semestre','Las fechas son opcionales.',field('Nombre del semestre','name',s?.name??nextName('Semestre',y.semesters),'text','required maxlength="120"')+field('Fecha de inicio','start',s?.start??'','date')+field('Fecha de término','end',s?.end??'','date'),v=>{const name=mustName(v.name);if(v.start&&v.end&&v.start>v.end)throw Error('La fecha de término debe ser posterior o igual al inicio.');if(s)Object.assign(s,{name,start:v.start,end:v.end});else{s=makeSem(name,v.start,v.end);y.semesters.push(s)}save();navigate('semester',s.id)})
}
function courseDialog(s,c=null){
openDialog(c?'Editar asignatura':'Nueva asignatura','Los créditos son útiles si prefieres calcular promedios ponderados por créditos.',field('Nombre de la asignatura','name',c?.name??'','text','required maxlength="160"')+field('Créditos','credits',c?.credits??1,'number','required'),v=>{const name=mustName(v.name),credits=mustCredits(v.credits);if(c)Object.assign(c,{name,credits});else{c=makeCourse(name,credits);s.courses.push(c)}save();navigate('course',c.id)})
}
function duplicateDialog(c,s){
const options=data.years.flatMap(y=>y.semesters.map(x=>'<option value="'+esc(x.id)+'" '+(x.id===s.id?'selected':'')+'>'+esc(y.name+' · '+x.name)+'</option>')).join('');
openDialog('Duplicar estructura','Se copian las reglas y ponderaciones, pero no las notas.',field('Nombre','name',c.name+' (copia)','text','required maxlength="160"')+'<label class="field"><span>Semestre destino</span><select name="destination">'+options+'</select></label>',v=>{const {s:dest}=semester(v.destination);if(!dest)throw Error('Selecciona un semestre válido.');const copy=cloneStructure(c);copy.name=mustName(v.name);dest.courses.push(copy);save();navigate('course',copy.id)})
}
function removeNode(c,id){const found=findNode(c.nodes,id);if(!found)return;
if(!confirm('¿Eliminar "'+(found.n.name||'Evaluación')+'" y todas sus subnotas?'))return;
found.list.splice(found.list.indexOf(found.n),1);if(c.examId===id){c.examId='';c.exempt='';c.examMin='';c.rule='never'}
save();renderCourse(course(c.id).y,course(c.id).s,c)}
function demo(){
if(data.years.length&&!confirm('¿Añadir un año de ejemplo a tus datos actuales?'))return;
const y=makeYear('Ejemplo de práctica'),s=makeSem('Semestre de ejemplo'),c=makeCourse('Asignatura de ejemplo',5);
const a=makeNode('Evaluación 1',30),b=makeNode('Evaluación 2',40),ex=makeNode('Examen final',30);
const p=makeNode('Prueba escrita',80),t=makeNode('Taller',20),pres=makeNode('Presentación',60),preg=makeNode('Preguntas',40);
p.grade='5.5';t.grade='6.5';pres.grade='6.0';preg.grade='5.0';ex.grade='';
a.children.push(p,t);b.children.push(pres,preg);c.nodes.push(a,b,ex);c.examId=ex.id;c.exempt='5.8';
s.courses.push(c);y.semesters.push(s);data.years.push(y);save();navigate('course',c.id)
}
function exportData(){const file=new Blob([JSON.stringify(data,null,2)],{type:'application/json'});const url=URL.createObjectURL(file),a=document.createElement('a');a.href=url;a.download='mi-trayectoria-respaldo-'+new Date().toISOString().slice(0,10)+'.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),5000);toast('Respaldo generado. Guárdalo en un lugar seguro.')}
$('#dialog-form').addEventListener('submit',e=>{e.preventDefault();try{dialogAction(formData(e.currentTarget));$('#dialog').close();toast(real?'Cambio simulado.':storageIssue?'Cambio realizado, pero sin guardado local.':'Cambios guardados.',storageIssue)}catch(err){toast(err.message,true)}});
$('#cancel-dialog').addEventListener('click',()=>$('#dialog').close());
$('#menu-toggle').addEventListener('click',()=>$('#sidebar').classList.toggle('open'));
document.addEventListener('click',e=>{
const b=e.target.closest('[data-action]');
if(!b){if($('#sidebar').classList.contains('open')&&!e.target.closest('#sidebar,#menu-toggle'))$('#sidebar').classList.remove('open');return}
const a=b.dataset.action,id=b.dataset.id;
if(['home','year','semester','course','stats','settings','calendar'].includes(a)){navigate(a,id);return}
if(a==='new-year')return yearDialog();
if(a==='edit-year')return yearDialog(year(id));
if(a==='new-sem')return semDialog(year(id));
if(a==='edit-sem'){const {y,s}=semester(id);return semDialog(y,s)}
if(a==='new-course')return courseDialog(semester(id).s);
if(a==='edit-course'){const {s,c}=course(id);return courseDialog(s,c)}
if(a==='duplicate-course'){const {s,c}=course(id);return duplicateDialog(c,s)}
if(a==='delete-year'){const y=year(id);if(confirm('¿Eliminar "'+y.name+'" y todos sus semestres, asignaturas y notas?')){data.years=data.years.filter(x=>x.id!==id);save();navigate('home')}return}
if(a==='delete-sem'){const {y,s}=semester(id);if(confirm('¿Eliminar "'+s.name+'" con todas sus asignaturas y notas?')){y.semesters=y.semesters.filter(x=>x.id!==id);save();navigate('year',y.id)}return}
if(a==='delete-course'){const {s,c}=course(id);if(confirm('¿Eliminar "'+c.name+'" y sus notas?')){s.courses=s.courses.filter(x=>x.id!==id);save();navigate('semester',s.id)}return}
if(a==='export')return exportData();
if(a==='import'){ $('#import-file').click();return}
if(a==='reset'){if(confirm('¿Borrar todos los datos académicos de este navegador? Exporta antes un respaldo.')&&confirm('Esta acción no se puede deshacer sin respaldo. ¿Continuar?')){data=blank();loadIssue=false;save();navigate('home');toast('Datos eliminados.')}return}
if(a==='demo')return demo();
if(view.type!=='course')return;
const {y,s,c}=course(view.id);
if(a==='add-root'){c.nodes.push(makeNode(nextName('Evaluación',c.nodes),nextWeight(c.nodes)));save();renderCourse(y,s,c);return}
if(a==='delete-node')return removeNode(c,id);
const found=findNode(c.nodes,id);if(!found)return;
const n=found.n;
if(a==='split'){
  // Una nota directa pasa a estar compuesta. Si ya tenía nota, se conserva como la primera subnota.
  const first=makeNode(n.name+' · Componente 1',50),second=makeNode(n.name+' · Componente 2',50);
  Object.assign(first,{grade:n.grade,recovery:n.recovery,useRecovery:n.useRecovery});n.grade='';n.recovery='';n.useRecovery=false;n.children.push(first,second)
}else if(a==='add-child'){n.children.push(makeNode(nextName('Subnota',n.children),nextWeight(n.children)))}
else return;
save();renderCourse(y,s,c)
});
document.addEventListener('input',e=>{
  const t=e.target;if(t.id==='target-input'){const {c}=course(view.id);if(c)updateTarget(c);return}
  if(view.type!=='course')return;
  const {c}=course(view.id);if(!c)return;
  if(t.dataset.nodeField){
    const id=t.closest('[data-node]')?.dataset.node,entry=findNode(c.nodes,id);if(!entry)return;
    const field=t.dataset.nodeField;
    entry.n[field]=t.type==='checkbox'?t.checked:t.value;
    if(field==='name'){const option=[...document.querySelectorAll('[data-course-field="examId"] option')].find(o=>o.value===entry.n.id);if(option)option.textContent=t.value||'Evaluación'}
    save();refreshCourse(c)
  }else if(t.dataset.courseField){
    c[t.dataset.courseField]=t.value;if(t.dataset.courseField==='examId'&&!t.value){c.examMin='';c.exempt='';c.rule='never'}save();refreshCourse(c);
  }
});
document.addEventListener('change',e=>{
  if(view.type==='course'&&e.target.dataset.courseField==='examId'){const {c,y,s}=course(view.id);if(c){c.examId=e.target.value;save();renderCourse(y,s,c)}}
});
document.addEventListener('submit',e=>{
  if(e.target.id!=='settings-form')return;
  e.preventDefault();const v=formData(e.target),min=num(v.min),max=num(v.max),pass=num(v.pass);
  if(![min,max,pass].every(Number.isFinite)||min<0||max>100||min>=max||pass<min||pass>max){toast('Revisa la escala y la nota de aprobación (0 a 100, mínimo menor que máximo).',true);return}
  const has=allCourses().length>0;
  if(has&&(min!==data.settings.min||max!==data.settings.max||pass!==data.settings.pass||Number(v.decimals)!==data.settings.decimals||v.round!==data.settings.round)&&!confirm('Cambiar las reglas generales puede recalcular el historial. ¿Continuar?'))return;
  data.settings={name:v.name.trim().slice(0,120),career:v.career.trim().slice(0,160),min,max,pass,decimals:Number(v.decimals),round:v.round,average:v.average};
  save();render();toast(storageIssue?'No se pudo guardar.':'Configuración actualizada.',storageIssue)
});
$('#import-file').addEventListener('change',async e=>{
 const file=e.target.files[0];if(!file)return;
 try{if(file.size>25*1024*1024)throw Error('El respaldo es demasiado grande.');const d=JSON.parse(await file.text());validate(d);
 if(!confirm('Importar este respaldo reemplazará todos los datos actuales. ¿Continuar?'))return;
 data=d;loadIssue=false;save();navigate('home');toast(storageIssue?'Respaldo cargado sin guardado local.':'Respaldo restaurado.',storageIssue)
 }catch(err){toast('No se importó el respaldo: '+err.message,true)}finally{e.target.value=''}
});
let real=null;
const mode=c=>c.rule||(c.exempt?'average':'never');
function exemptionRules(c,exam){
 const messages=[];let invalid=false;
 if(!exam||mode(c)==='never')return {met:false,messages};
 if(!validGrade(num(c.exempt)))invalid=true;
 if(mode(c)==='combined'){
 const min=num(c.eachMin),allowed=num(c.exceptions??'0');
 if(!validGrade(min)||!Number.isInteger(allowed)||allowed<0)invalid=true;
 const tests=c.nodes.filter(n=>n!==exam&&num(n.weight)>0);
 const failed=tests.filter(n=>{const r=evaluateNode(n);return r.complete&&rounded(r.contrib)<min});
 if(failed.length>allowed)messages.push('Bajo el mínimo: '+failed.map(n=>n.name).join(', '));
 if(c.extra?.trim()&&!c.confirmed)messages.push('Falta confirmar '+c.extra);
 }
 return {met:!invalid&&!messages.length,invalid,messages}
}
const approved=c=>classStatus(courseResult(c).status)==='good';
const done=c=>c.done===true||!!(c.closed&&approved(c));
const cmd=(a,t,cl='')=>action(a,t,'',cl);
function enhance(c){
 const main=$('#main'),settings=$('.details-settings'),sel=$('[data-course-field=examId]');
 const row=document.createElement('div');row.className='actions toolrow';
 row.innerHTML=real?'<b>Simulación · Cambios temporales</b>'+cmd('discard','Salir y descartar','primary'):cmd('simulate','Simular notas')+cmd('close',c.closed?'Reabrir ramo':'Cerrar ramo','primary')+cmd('links','Prerrequisitos');
 row.insertAdjacentHTML('beforeend','<strong id="livegrade" aria-live="polite"></strong>');main.querySelector('.top').after(row);
 if(real){main.querySelector('.top .actions').hidden=true;main.querySelector('.top .actions').style.display='none'}
 sel.options[0].textContent='Sin PAF';
 settings.querySelector('.fieldgrid').insertAdjacentHTML('beforebegin','<div class="actions">'+(c.examId?cmd('unexam','Quitar designación de PAF','small'):cmd('newexam','＋ Crear PAF','small'))+'</div>');
 const has=!!c.examId;
 for(let k of ['exempt','examMin']){const label=settings.querySelector('[name='+k+']').closest('label');label.style.display=has&&(k!=='exempt'||mode(c)!=='never')?'grid':'none'}
 settings.querySelector('p').textContent=has?'El peso de la PAF se edita en Evaluaciones. Si te eximes, la presentación es tu nota final. El mínimo de PAF solo se exige si debes rendirla.':'Selecciona una evaluación existente o crea una PAF. Sin PAF, todas las evaluaciones cuentan para el promedio.';
 if(has){
 const m=mode(c);
 settings.querySelector('p').insertAdjacentHTML('beforebegin','<div class="fieldgrid"><label class="field full"><span>Eximición</span><select id="rule">'+[['never','PAF obligatoria'],['average','Por promedio de presentación'],['combined','Promedio y requisitos adicionales']].map(([v,t])=>'<option value="'+v+'" '+(m===v?'selected':'')+'>'+t+'</option>').join('')+'</select></label>'+(m==='combined'?field('Mínimo por evaluación principal','eachMin',c.eachMin??'4','number','data-course-field="eachMin"')+field('Cantidad permitida bajo el mínimo','exceptions',c.exceptions??'0','number','data-course-field="exceptions"')+field('Otro requisito opcional','extra',c.extra||'','text','data-course-field="extra" placeholder="Ej. asistencia mínima"')+'<label class="check"><input id="confirmed" type="checkbox" '+(c.confirmed?'checked':'')+'> Cumplo el requisito adicional</label>':'')+'</div>');
 $('#rule').onchange=e=>{c.rule=e.target.value;if(c.rule==='never')c.exempt='';else if(!c.exempt)c.exempt=String(data.settings.pass);c.eachMin??=String(data.settings.pass);c.exceptions??='0';save();render()};
 if($('#confirmed'))$('#confirmed').onchange=e=>{c.confirmed=e.target.checked;save();refreshCourse(c);scenario(c)}
 }
}
function showRules(c,r){
 $('#livegrade').textContent=(r.final!==null?'Final ': 'Parcial ')+fmt(r.final??r.provisional)+' · '+r.status;
 const messages=[...r.conditions.messages];
 if(r.exam&&mode(c)!=='never'&&!r.exempted){if(!r.pre?.complete)messages.push('Faltan notas de presentación.');else if(r.preFinal<r.ex)messages.push('Presentación inferior al mínimo para eximirse.')}
 if(c.closed)messages.push('Ramo cerrado. '+(approved(c)?'Aprobado.':'No habilita ramos por cierre automático.'));
 if(messages.length)$('#result-card').insertAdjacentHTML('beforeend','<div class="notice">'+messages.map(esc).join('<br>')+'</div>');
}
function requirements(c){const list=allCourses();return (c.requires||[]).map(id=>list.find(x=>x.id===id)).filter(Boolean)}
function depends(c,id,seen=new Set()){if(c.id===id)return true;if(seen.has(c.id))return false;seen.add(c.id);return requirements(c).some(q=>depends(q,id,seen))}
function links(c){
 const choices=data.years.flatMap(y=>y.semesters.flatMap(s=>s.courses.filter(q=>!depends(q,c.id)).map(q=>'<label class="check fullrow"><input type="checkbox" name="req" value="'+esc(q.id)+'" '+(c.requires?.includes(q.id)?'checked':'')+'>'+esc(y.name+' · '+s.name+' · '+q.name)+'</label>')));
 openDialog('Prerrequisitos de '+c.name,'Selecciona todos los ramos necesarios. Se excluyen las conexiones circulares.',field('Código opcional','code',c.code||'')+(choices.join('')||'<p class="fullrow">Agrega otros ramos para conectar.</p>'),v=>{c.code=v.code;c.requires=[...document.querySelectorAll('#dialog [name=req]:checked')].map(x=>x.value);save();render()})
}
function drawMap(){
 if(!data.years.length)return;
 const semesters=data.years.flatMap(y=>y.semesters.map(s=>({y,s}))),cs=allCourses();
 const box=document.createElement('section');box.className='card mapcard';
 box.innerHTML='<div class="course-head"><h2>Malla curricular</h2><b>'+cs.filter(done).length+' / '+cs.length+' aprobados</b></div><p class="smalltext">Desliza para recorrer los semestres. Marca ✓ para aprobar manualmente o abre el ramo para cerrar sus notas. Las flechas indican prerrequisitos.</p><div class="mapscroll"><div class="board"><svg class="wires" aria-hidden="true"></svg>'+semesters.map(({s,y})=>'<section class="term"><button class="button-link" data-action="semester" '+dId(s.id)+'>'+esc(y.name)+'<br>'+esc(s.name)+'</button>'+s.courses.map(c=>{
 const pending=requirements(c).filter(x=>!done(x)),ok=done(c);
 return '<article class="subject '+(ok?'passed':pending.length?'locked':'')+'" data-box="'+esc(c.id)+'"><label class="check"><input type="checkbox" aria-label="Aprobar '+esc(c.name)+'" data-tick="'+esc(c.id)+'" '+(ok?'checked':'')+'>'+esc(c.code|| (ok?'Aprobado':pending.length?'Bloqueado':'Disponible'))+'</label><button class="button-link subjectname" data-action="course" '+dId(c.id)+'>'+esc(c.name)+'</button>'+(pending.length&&!ok?'<small>Falta '+esc(pending.map(x=>x.name).join(', '))+'</small>':'')+'<div class="actions">'+action('connect','Conectar',dId(c.id),'small')+action('up','↑',dId(c.id)+' aria-label="Subir ramo"','small')+action('down','↓',dId(c.id)+' aria-label="Bajar ramo"','small')+'</div></article>'
 }).join('')+action('new-course','＋ Ramo',dId(s.id),'small')+'</section>').join('')+'</div></div>'+(!semesters.length?'<p>Abre el año para crear tu primer semestre.</p>':'')+'<div class="actions" style="margin-top:12px">'+action('new-sem','＋ Semestre en '+esc(data.years.at(-1).name),dId(data.years.at(-1).id),'small')+'</div>';
 $('#main .top').after(box);
 if(window.mapObserver)window.mapObserver.disconnect();
 window.mapObserver=new ResizeObserver(arrows);window.mapObserver.observe($('.board'));requestAnimationFrame(arrows)
}
function arrows(){
 const b=$('.board');if(!b)return;const svg=b.querySelector('svg'),rect=b.getBoundingClientRect(),pos=new Map();
 b.querySelectorAll('[data-box]').forEach(el=>{const r=el.getBoundingClientRect();pos.set(el.dataset.box,{x:r.left-rect.left,y:r.top-rect.top+r.height/2,w:r.width})});
 let paths='<defs><marker id="tip" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><path d="M0 0L6 3L0 6Z" fill="#377260"/></marker></defs>',i=0;
 for(const c of allCourses())for(const q of requirements(c)){
 const a=pos.get(q.id),z=pos.get(c.id);if(!a||!z)continue;
 const right=z.x>a.x,x=a.x+(right?a.w:0),end=z.x+(right?0:z.w),k=right?1:-1,mid=x+k*(12+i%4*4);
 let line=Math.abs(z.x-a.x)<265&&right?'H'+mid+'V'+z.y:'H'+mid+'V'+(6+i%6*4)+'H'+(end-k*12)+'V'+z.y;
 paths+='<path d="M'+x+' '+a.y+line+'H'+end+'" stroke="'+(done(q)?'#25845d':'#829d94')+'" stroke-width="1.6" fill="none" marker-end="url(#tip)"/>';i++
 }svg.innerHTML=paths
}
function keepMap(){const old=$('.mapscroll'),x=old?.scrollLeft,y=old?.scrollTop;save();render();if(old){$('.mapscroll').scrollLeft=x;$('.mapscroll').scrollTop=y}}
document.addEventListener('change',e=>{
 const id=e.target.dataset.tick;if(!id)return;const {c}=course(id);
 if(e.target.checked&&courseResult(c).status.toLowerCase().includes('reprobado')&&!confirm('La nota indica reprobación. ¿Marcar como aprobado solo en la malla?')){e.target.checked=false;return}if(!e.target.checked&&c.closed&&approved(c)){if(!confirm('Para quitar la aprobación automática se reabrirá el ramo. ¿Continuar?')){e.target.checked=true;return}c.closed=false}
 c.done=e.target.checked;keepMap()
});
document.addEventListener('input',e=>{
 if(view.type!=='course')return;
 const {c}=course(view.id);
 if(e.target.dataset.courseField==='extra'){c.confirmed=false;$('#confirmed').checked=false}
 if(c.closed&&((e.target.dataset.nodeField&&e.target.dataset.nodeField!=='date')||e.target.dataset.courseField||['rule','confirmed'].includes(e.target.id))){c.closed=false;const btn=$('[data-action=close]');if(btn)btn.textContent='Cerrar ramo';toast('Ramo reabierto por edición.')}
},true);
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-action]');if(!b)return;
 const a=b.dataset.action,id=b.dataset.id;
 if(real&&['new-year','edit-course','duplicate-course','delete-course','links','close'].includes(a)){e.stopImmediatePropagation();toast('Sal de la simulación primero.');return}
 if(['connect','up','down'].includes(a)){const {c,s}=course(id);if(a==='connect')return links(c);const i=s.courses.indexOf(c),j=i+(a==='up'?-1:1);if(s.courses[j]){[s.courses[i],s.courses[j]]=[s.courses[j],s.courses[i]];keepMap()}return}
 if(view.type!=='course')return;
 const {c}=course(view.id);
 if(['add-root','delete-node','split','add-child'].includes(a)&&c.closed){e.stopImmediatePropagation();toast('Reabre el ramo para cambiar su estructura.');return}
 if(a==='simulate'){real=data;data=structuredClone(data);course(view.id).c.closed=false;render();return}
 if(a==='discard'){data=real;real=null;render();return}
 if(a==='links')return links(c);
 if(a==='close'){if(!c.closed&&courseResult(c).final===null)return toast('Completa las notas y revisa las ponderaciones.',true);c.closed=!c.closed;c.done=false;save();render();return}
 if(a==='unexam'){c.closed=false;c.examId='';c.exempt='';c.examMin='';c.rule='never';save();render();return}
 if(a==='newexam')openDialog('Crear PAF','Si tus evaluaciones suman 100%, se ajustarán proporcionalmente para dejar espacio a la PAF. En otro caso, ajusta los pesos manualmente.',field('Peso de la PAF (%)','weight','30','number'),v=>{
 const w=num(v.weight);if(!(w>0&&w<=100))throw Error('Ingresa un porcentaje entre 0 y 100, mayor que cero.');
 if(same(weightSum(c.nodes),100)){let used=0;c.nodes.forEach((n,i)=>{const weight=i===c.nodes.length-1?100-w-used:num(n.weight)*(100-w)/100;n.weight=String(Math.max(0,+weight.toFixed(8)));used+=Number(n.weight)})}
 const n=makeNode('PAF',w);c.nodes.push(n);c.examId=n.id;c.rule='never';c.closed=false;save();render()})
},true);
// V3: autenticación y sincronización por revisión (CAS). Se conserva la clave V2.
let timer, busy=false, conflict=null, syncMsg='Sin conexión configurada', session=null;
const cfgKey=KEY+'-config',sessionKey=KEY+'-session-v3';
const read=(k,f=null)=>{try{return JSON.parse(localStorage.getItem(k)||'null')??f}catch{return f}};
let cfg=read(cfgKey,{}); session=read(sessionKey);
const sameData=(a,b)=>{const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;return JSON.stringify(canonical(a))===JSON.stringify(canonical(b))};
function metaKey(){return KEY+'-meta-'+cfg.url+'-'+session?.user?.id}
const snapshot=()=>structuredClone(real||data);
function cloudStatus(msg){if(msg)syncMsg=msg;for(const id of ['cloudbadge','cloudstatus']){const el=document.getElementById(id);if(el)el.textContent=syncMsg}}
function setSession(a){session={access_token:a.access_token,refresh_token:a.refresh_token,expires_at:Date.now()+a.expires_in*1000,user:a.user};localStorage.setItem(sessionKey,JSON.stringify(session))}
function validCfg(url,key){return /^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url)&&key.startsWith('sb_publishable_')}
async function api(path,opt={},auth=true){
 const headers={apikey:cfg.key,'Content-Type':'application/json',...(auth?{Authorization:'Bearer '+session.access_token}:{}),...(opt.headers||{})};
 const r=await fetch(cfg.url+path,{...opt,headers,cache:'no-store'});if(!r.ok)throw Error('HTTP '+r.status+' · Comprueba conexión, sesión y permisos.');return r.status===204?null:r.json()
}
async function token(){if(!session)throw Error('Inicia sesión.');if(Date.now()>session.expires_at-60000){try{setSession(await api('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:JSON.stringify({refresh_token:session.refresh_token})},false))}catch(e){cloudStatus('Sesión no renovada; datos locales conservados');throw e}}}
function recordMeta(revision,base){localStorage.setItem(metaKey(),JSON.stringify({revision,base,at:new Date().toISOString()}));cloudStatus('Nube · rev. '+revision+' · '+new Date().toLocaleTimeString('es-CL'))}
function setConflict(row){conflict=row||{revision:0,datos:null};cloudStatus('Conflicto · cambios locales conservados. Abre Configuración.');if(view.type==='settings')renderConflict()}
function localReplace(json){validate(json);localStorage.setItem(KEY+'-anterior',JSON.stringify(snapshot()));localStorage.setItem(KEY,JSON.stringify(json));data=structuredClone(json);loadIssue=storageIssue=false;real=null;render()}
function renderConflict(){const o=$('#conflict-box');if(!o)return;o.innerHTML=conflict?'<div class="notice warn">Hay versiones diferentes o no existe una copia remota. Exporta un respaldo antes de elegir. La copia local se conserva hasta que resuelvas.</div><div class="actions"><button class="btn" id="useRemote">Usar nube</button><button class="btn" id="useLocal">Conservar local en nube</button></div>':'';if(!conflict)return;$('#useRemote').onclick=()=>resolveConflict(false);$('#useLocal').onclick=()=>resolveConflict(true)}
async function resolveConflict(push){if(real||busy||!conflict||!confirm(push?'¿Subir la copia local y sustituir la versión remota?':'¿Sustituir la copia local por la versión remota?'))return;
 const row=conflict;if(!push&&!row.datos)return toast('No hay copia remota. Elige Conservar local en nube.',true);
 if(!push){if(loadIssue||storageIssue||!sameData(snapshot(),read(KEY,snapshot())))return toast('Exporta primero y recarga.',true);localReplace(row.datos);recordMeta(row.revision,row.datos);conflict=null;renderConflict();await syncNow();return}
 // Se adopta la revisión conocida como base, pero se comprueba de nuevo antes de escribir.
 recordMeta(row.revision,row.datos);conflict=null;renderConflict();await syncNow()
}
function scheduleSync(){if(!session||real||conflict||loadIssue||storageIssue)return;clearTimeout(timer);cloudStatus('Cambios pendientes · guardados en navegador');timer=setTimeout(syncNow,1200)}
async function syncNow(){
 if(!session||busy||real||conflict||loadIssue||storageIssue)return;
 if(!navigator.onLine){cloudStatus('Sin internet · cambios locales conservados');return}
 busy=true;const run=async()=>{
 try{await token();const local=snapshot(),base='/rest/v1/trayectoria',filter='?owner=eq.'+encodeURIComponent(session.user.id),[row]=await api(base+filter+'&select=revision,datos'),meta=read(metaKey());
 if(real||!sameData(local,snapshot()))return;
 if(!sameData(local,read(KEY,local)))return setConflict(row);validate(local);
 if(row)validate(row.datos);
 if(row&&sameData(local,row.datos)){recordMeta(row.revision,row.datos);return}
 if(!meta){if(!row){return setConflict(null)}else return setConflict(row)}
 const m=read(metaKey()),revision=row?.revision||0;
 if(revision!==m.revision){
  if(sameData(local,m.base)&&row){if(document.activeElement?.matches('input,select,textarea')||$('#dialog').open){cloudStatus('Nube actualizada · se descargará al salir del campo');return}localReplace(row.datos);recordMeta(revision,row.datos);return}
  return setConflict(row)
 }
 if(!row&&m.revision>0)return setConflict(row);
 if(row&&!sameData(row.datos,m.base))return setConflict(row);
 if(sameData(local,m.base))return;
 const next=revision+1,result=await api(base+(row?filter+'&revision=eq.'+revision:''),{method:row?'PATCH':'POST',headers:{Prefer:'return=representation'},body:JSON.stringify({owner:session.user.id,revision:next,datos:local})});
 if(!result?.length)return setConflict((await api(base+filter+'&select=revision,datos'))[0]);
 recordMeta(next,local);
 if(!sameData(local,snapshot()))scheduleSync()
 }catch(e){cloudStatus('Sin sincronizar · '+e.message)}};
 try{if(navigator.locks)await navigator.locks.request('trayectoria-sync-v3',{ifAvailable:true},async lock=>{if(lock)await run()});else await run()}finally{busy=false}
}
function cloudPanel(){
 $('#main').insertAdjacentHTML('beforeend','<section class="card" style="margin-top:16px"><h2>Cuenta y sincronización automática</h2><p class="smalltext">Los cambios se guardan en el dispositivo y se sincronizan si tienes sesión e internet. Usa una cuenta personal y exporta respaldos.</p><div class="fieldgrid">'+field('URL Supabase','url',cfg.url||'','url','id="cloudurl"')+field('Clave publicable','key',cfg.key||'','text','id="cloudkey" maxlength="300"')+field('Correo','email',session?.user?.email||'','email','id="cloudmail"')+field('Contraseña','pwd','','password','id="cloudpwd" autocomplete="current-password"')+'</div><div class="actions" style="margin-top:12px"><button class="btn primary" id="login">Iniciar sesión</button><button class="btn" id="logout">Cerrar sesión</button><button class="btn" id="syncnow">Sincronizar ahora</button><button class="btn" id="history">Respaldos históricos</button><button class="btn" id="persist">Solicitar almacenamiento persistente</button></div><p id="cloudstatus" role="status"></p><div id="conflict-box"></div><div id="history-list"></div></section>');
 cloudStatus(session?syncMsg:'Sin sesión · guardado local');renderConflict();
 $('#login').onclick=async()=>{if(session)return toast('Cierra la sesión anterior primero.');if(busy)return;const url=$('#cloudurl').value.trim().replace(/\/$/,''),key=$('#cloudkey').value.trim(),email=$('#cloudmail').value.trim(),password=$('#cloudpwd').value;if(!validCfg(url,key)||!email||!password)return toast('Completa los datos de conexión.',true);busy=true;try{cfg={url,key};setSession(await api('/auth/v1/token?grant_type=password',{method:'POST',body:JSON.stringify({email,password})},false));localStorage.setItem(cfgKey,JSON.stringify(cfg));$('#cloudpwd').value='';cloudStatus('Sesión iniciada');}catch(e){cloudStatus(e.message)}finally{busy=false}await syncNow()};
 $('#logout').onclick=async()=>{if(busy)return;try{if(session&&navigator.onLine)await api('/auth/v1/logout?scope=local',{method:'POST'})}catch{}session=null;conflict=null;localStorage.removeItem(sessionKey);clearTimeout(timer);cloudStatus('Sesión cerrada · copia local permanece');renderConflict();toast('Sesión cerrada')};
 $('#syncnow').onclick=syncNow;$('#history').onclick=historyPanel;$('#persist').onclick=async()=>{try{toast(await navigator.storage?.persist()?'Persistencia concedida.':'El navegador no concedió persistencia.')}catch{toast('No disponible aquí.',true)}};
}
async function historyPanel(){const el=$('#history-list');if(!session)return toast('Inicia sesión.');if(busy)return;busy=true;try{await token();const rows=await api('/rest/v1/trayectoria_historial?owner=eq.'+encodeURIComponent(session.user.id)+'&select=revision,creado,datos&order=revision.desc&limit=50');el.innerHTML='<h3>Últimas versiones</h3>'+rows.map((r,i)=>'<div class="rowcard"><div>Rev. '+r.revision+'<br>'+esc(new Date(r.creado).toLocaleString('es-CL'))+'</div><button class="btn" data-restore="'+i+'">Restaurar</button></div>').join('');el.querySelectorAll('[data-restore]').forEach(b=>b.onclick=()=>{if(conflict||loadIssue||busy||real)return toast('Resuelve primero el conflicto o recarga la página.',true);if(confirm('¿Restaurar como nueva versión? Exporta primero tu copia actual.')){localReplace(rows[+b.dataset.restore].datos);save();scheduleSync()}})}catch(e){el.textContent='No se pudo cargar historial. Ejecuta migracion_v3.sql. '+e.message}finally{busy=false}}
window.addEventListener('online',syncNow);window.addEventListener('offline',()=>cloudStatus('Sin internet · cambios locales conservados'));
window.addEventListener('storage',e=>{if(e.key===KEY&&!real){if(!sameData(data,read(KEY,data))){cloudStatus('Otra pestaña modificó los datos · recarga antes de editar');if(!busy){loadIssue=true;render()}}}if(e.key===sessionKey){session=read(sessionKey);conflict=null;cloudStatus('Sesión actualizada en otra pestaña')}});
setInterval(syncNow,20000);
const themeKey=KEY+'-theme';
function theme(){document.documentElement.dataset.theme=localStorage.getItem(themeKey)||'light'}
function walkNodes(nodes,fn,parent=''){for(const n of nodes){fn(n,parent);walkNodes(n.children,fn,n.name)}}
function addCourseExtras(c){
 for(const el of document.querySelectorAll('[data-node]')){
  const n=findNode(c.nodes,el.dataset.node).n;
  el.querySelector('.eval-fields').insertAdjacentHTML('afterend','<div style="margin-top:7px">'+field('Fecha de evaluación (opcional)','date',n.date||'','date','data-node-field="date"')+'</div>')
 }
 const side=$('.detail-side');side.insertAdjacentHTML('beforeend','<section class="card"><h3>Escenario por nota individual</h3><p class="smalltext">Selecciona la nota que quieres calcular y una nota supuesta para las demás pendientes.</p><div class="fieldgrid" id="scenario-fields"></div><div id="scenario-result"></div></section>');
 const options=[];walkNodes(c.nodes,n=>{if(!n.children.length)options.push('<option value="'+esc(n.id)+'">'+esc(n.name)+'</option>')});
 $('#scenario-fields').innerHTML='<label class="field full"><span>Evaluación</span><select id="scenario-id">'+options.join('')+'</select></label>'+field('Otras pendientes','other',data.settings.pass,'number','id="scenario-other"')+field('Objetivo final','goal',data.settings.pass,'number','id="scenario-goal"')+'<label class="field full"><span>Objetivo</span><select id="scenario-kind"><option value="pass">Aprobar y alcanzar nota</option><option value="exempt">Eximirse de PAF</option></select></label>';
 for(const el of $('#scenario-fields').querySelectorAll('input,select'))el.addEventListener('input',()=>scenario(c));scenario(c)
}
function scenario(c){
 const o=$('#scenario-result');if(!o)return;const id=$('#scenario-id').value,other=num($('#scenario-other').value),goal=num($('#scenario-goal').value),kind=$('#scenario-kind').value;
 if(!id||!validGrade(other)||(kind==='pass'&&!validGrade(goal))){o.textContent='Selecciona una evaluación y notas válidas.';return}
 const copy=structuredClone(c);walkNodes(copy.nodes,n=>{if(!n.children.length&&num(n.useRecovery?n.recovery:n.grade)===null)n[n.useRecovery?'recovery':'grade']=String(other)});
 const n=findNode(copy.nodes,id).n,step=0.1;let found=null;const min=data.settings.min,max=data.settings.max,values=[min];for(let x=Math.ceil(min*10)/10;x<=max+1e-9;x+=step)values.push(+x.toFixed(4));values.push(max);
 for(const g of values){n[n.useRecovery?'recovery':'grade']=String(g);const r=courseResult(copy);if(kind==='exempt'?r.exempted:r.final!==null&&r.final>=goal&&classStatus(r.status)==='good'){found=g;break}}
 o.innerHTML='<div class="notice '+(found===null?'warn':'')+'">'+(found===null?'No se alcanza el objetivo con estas suposiciones o faltan requisitos.':'Nota mínima simulada: <strong>'+fmt(found,1)+'</strong>')+'</div>'
}
let month=new Date();month.setDate(1);
function calendar(){
 const items=[];for(const c of allCourses())walkNodes(c.nodes,n=>{if(/^\d{4}-\d{2}-\d{2}$/.test(n.date||''))items.push({date:n.date,name:n.name,c})});
 items.sort((a,b)=>a.date.localeCompare(b.date));const y=month.getFullYear(),m=month.getMonth(),prefix=y+'-'+String(m+1).padStart(2,'0'),days=new Date(y,m+1,0).getDate(),offset=(new Date(y,m,1).getDay()+6)%7;
 $('#main').innerHTML=renderHeader('Calendario','Calendario académico','Fechas de pruebas, talleres, entregas y PAF.',cmd('cal-prev','← Mes')+cmd('cal-next','Mes →'))+'<section class="card"><h2>'+esc(month.toLocaleDateString('es-CL',{month:'long',year:'numeric'}))+'</h2><div class="calendar-grid">'+['L','M','X','J','V','S','D'].map(x=>'<b>'+x+'</b>').join('')+'<div></div>'.repeat(offset)+Array.from({length:days},(_,i)=>{const date=prefix+'-'+String(i+1).padStart(2,'0'),it=items.filter(x=>x.date===date);return '<div class="day"><b>'+(i+1)+'</b>'+it.map(x=>'<button class="button-link" data-action="course" '+dId(x.c.id)+' title="'+esc(x.c.name)+'">'+esc(x.name)+'</button>').join('')+'</div>'}).join('')+'</div></section><div class="section-heading"><h2>Evaluaciones programadas</h2></div><div class="list">'+(items.length?items.map(x=>'<div class="rowcard"><div><h3>'+esc(x.name)+'</h3><p>'+esc(x.date.split('-').reverse().join('/'))+' · '+esc(x.c.name)+'</p></div>'+action('course','Abrir',dId(x.c.id),'small')+'</div>').join(''):'<p>Ingresa fechas en las evaluaciones de cada asignatura.</p>')+'</div>'
}
function statusOf(c){return done(c)?'Aprobado':c.closed&&courseResult(c).status==='Reprobado'?'Reprobado':requirements(c).some(x=>!done(x))?'Bloqueado':c.nodes.length?'En curso':'Disponible'}
function homeExtras(){
 $('#main .top .actions').insertAdjacentHTML('beforeend',cmd('ucm','Añadir malla UCM')+cmd('xlsx','Exportar Excel'));
 const board=$('.board');if(!board)return;
 const terms=data.years.flatMap(y=>y.semesters);
 board.querySelectorAll('.term').forEach((el,i)=>{el.dataset.sem=terms[i].id;el.addEventListener('dragover',e=>e.preventDefault());el.addEventListener('drop',e=>{e.preventDefault();const id=e.dataTransfer.getData('text/plain'),target=e.target.closest('[data-box]')?.dataset.box;moveCourse(id,el.dataset.sem,target)})});
 board.querySelectorAll('[data-box]').forEach(el=>{const {c}=course(el.dataset.box);el.classList.add(statusOf(c)==='Reprobado'?'failed':'course-box');el.insertAdjacentHTML('beforeend','<small>'+esc(statusOf(c))+'</small>'+action('move','Mover',dId(c.id),'small')+'<button class="btn small drag-handle" draggable="true" title="Arrastra para mover el ramo">⠿ Arrastrar</button>');el.querySelector('.drag-handle').ondragstart=e=>{e.dataTransfer.setData('text/plain',c.id);e.dataTransfer.effectAllowed='move'};if(c.mapGap)el.style.marginTop=Math.min(300,Math.max(0,c.mapGap))+'px'})
 requestAnimationFrame(arrows)
}
function moveCourse(id,semesterId,target=null,gap=null){
 const {c,s}=course(id),dest=semester(semesterId).s;if(!c||!dest||target===id)return;
 if(s!==dest&&!confirm('¿Mover '+c.name+' a '+dest.name+' conservando notas y conexiones?'))return;
 s.courses.splice(s.courses.indexOf(c),1);let at=target?dest.courses.findIndex(x=>x.id===target):-1;dest.courses.splice(at<0?dest.courses.length:at,0,c);if(gap!==null)c.mapGap=gap;keepMap()
}
function moveDialog(c,s){
 const options=data.years.flatMap(y=>y.semesters.map(t=>'<option value="'+esc(t.id)+'" '+(t.id===s.id?'selected':'')+'>'+esc(y.name+' · '+t.name)+'</option>')).join('');
 openDialog('Mover '+c.name,'Selecciona semestre destino y separación vertical. Usa flechas para ordenar dentro de la columna.','<label class="field full"><span>Semestre</span><select name="destination">'+options+'</select></label>'+field('Separación arriba (px)','gap',c.mapGap||0,'number'),v=>{const gap=num(v.gap);if(!Number.isFinite(gap)||gap<0||gap>300)throw Error('Separación: 0 a 300.');moveCourse(c.id,v.destination,null,gap)})
}
function advancedStats(){
 const cs=allCourses(),credits=total(cs.map(c=>Number(c.credits)||0)),ac=total(cs.filter(done).map(c=>Number(c.credits)||0));
 $('#main .top .actions').insertAdjacentHTML('beforeend',cmd('xlsx','Exportar Excel','primary'));
 $('#main .top').insertAdjacentHTML('afterend','<section class="card" style="margin-bottom:16px"><h2>Avance curricular</h2><p>'+cs.filter(done).length+' / '+cs.length+' ramos aprobados · '+ac+' / '+credits+' créditos de la malla registrada</p><div class="progress"><span style="width:'+(cs.length?cs.filter(done).length/cs.length*100:0)+'%"></span></div><div class="bar-chart">'+['Aprobado','Reprobado','En curso','Disponible','Bloqueado'].map(st=>'<div class="chart-row"><span>'+st+'</span><div class="progress"><span style="width:'+(cs.length?cs.filter(c=>statusOf(c)===st).length/cs.length*100:0)+'%"></span></div><strong>'+cs.filter(c=>statusOf(c)===st).length+'</strong></div>').join('')+'</div><h3 style="margin-top:20px">Promedio por año</h3><div class="list">'+data.years.map(y=>'<div class="rowcard"><b>'+esc(y.name)+'</b><strong>'+fmt(summary(y.semesters.flatMap(s=>s.courses)).avg)+'</strong></div>').join('')+'</div></section>')
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-action]');if(!b)return;switch(b.dataset.action){case 'theme':localStorage.setItem(themeKey,document.documentElement.dataset.theme==='dark'?'light':'dark');theme();break;case 'cal-prev':month.setMonth(month.getMonth()-1);calendar();break;case 'cal-next':month.setMonth(month.getMonth()+1);calendar();break;case 'move':{const {c,s}=course(b.dataset.id);moveDialog(c,s);break}case 'ucm':ucmDialog();break;case 'xlsx':exportExcel();break}});
document.addEventListener('input',e=>{if(view.type==='course'&&(e.target.dataset.nodeField||e.target.dataset.courseField)){const {c}=course(view.id);if(c)scenario(c)}})
const UCM=[
[['IND-111','Álgebra I',6],['IND-112','Cálculo I',6],['IND-113','Com. e Ingeniería',5],['IND-114','Introducción Ingeniería',6],['IFG-100','Inglés I',3]],
[['IND-121','Álgebra Lineal',6],['IND-122','Cálculo II',7],['IND-123','Química',5],['IND-124','Computación I',6],['IFG-200','Inglés II',3]],
[['IND-213','Probabilidad y Estadística',4],['IND-211','Cálculo III',6],['IND-212','Física I',6],['IND-214','Computación II',6],['IFG-300','Inglés III',5]],
[['IND-223','Análisis Multivariado',6],['IND-221','Ecuaciones Diferenciales',6],['IND-222','Física II',6],['IND-334','Módulo Integración CC.BB.',3]],
[['IND-311','M. M. y Estocástico',5],['IND-313','Diseño y Dibujo en Tecnología',6],['IND-312','Termodinámica',6],['IND-314','Administración y RR.HH.',5],['MFG-114','Introducción a la Fe',3]],
[['IND-322','Logística',5],['IND-321','Electricidad Industrial y Automatización',5],['IND-324','Contabilidad y Finanzas',5],['IND-323','Economía',6],['IND-325','Base de Datos',4],['MFG-216','Ética y Cristianismo',5]],
[['IND-411','Investigación de Operaciones',6],['IND-412','Procesos Industriales',6],['IND-414','Emprendimiento y Creación de Empresas',3],['IND-413','Ingeniería Económica',5],['IND-415','Metodología de Investigación',5],['CFG-1','Certificación I CFG',5]],
[['IND-421','Gestión de Operaciones',6],['IND-422','Control de Gestión',5],['IND-423','Gestión Personal y Liderazgo',3],['IND-424','Creatividad y Desarrollo de Negocios',5],['IND-425','Módulo Integración Lic. (Práctica 1)',10],['CFG-2','Certificación II CFG',5]],
[['IND-511','Optimización',5],['IND-512','Gestión Ambiental y Sistemas',5],['IND-513','Formulación y Evaluación de Proyectos',7],['IND-514','Propiedad Intelectual',5],['IND-515','Marketing',6],['CFG-3','Certificación III CFG',5]],
[['IND-521','Gestión Estratégica Prod.',5],['IND-522','Electivo Ex. Tecnológico',5],['IND-523','Planificación Estratégica y Gestión Tecnológica',3],['IND-524','Gestión Tecnológica 4.0',4],['IND-525','Inteligencia Computacional y Sistemas',5]],
[['IND-612','Electivo Ex. Operaciones',5],['IND-611','Electivo G. Operaciones, Ingeniería, Tecnologías',5],['IND-613','Módulo Integrador Final (Práctica 2)',15]]
];
// Códigos ambiguos se distinguen con sufijos para edición; conexiones claras de la imagen.
const LINKS=[['IND-111','IND-121'],['IND-121','IND-213'],['IND-213','IND-223'],['IND-112','IND-122'],['IND-122','IND-211'],['IND-211','IND-221'],['IND-122','IND-212'],['IND-212','IND-222'],['IND-114','IND-124'],['IND-124','IND-214'],['IFG-100','IFG-200'],['IFG-200','IFG-300'],['IND-311','IND-322'],['IND-322','IND-411'],['IND-411','IND-421'],['IND-421','IND-511'],['IND-511','IND-521'],['IND-323','IND-413'],['IND-413','IND-424'],['IND-513','IND-522'],['IND-513','IND-523']];
function ucmDialog(){if(real)return;openDialog('Añadir malla UCM','Plantilla referencial de la imagen de Ingeniería Civil Industrial. Agrega nuevos años, sin sustituir los existentes. Revisa especialmente los códigos, créditos y prerrequisitos con tu malla oficial.',field('Año calendario de ingreso','start',new Date().getFullYear(),'number'),v=>{
 const start=num(v.start);if(!Number.isInteger(start)||start<1900||start>2200)throw Error('Año inválido');if(data.years.some(y=>y.template==='ucm'))throw Error('La plantilla ya se añadió. Edita los ramos existentes.');
 const map=new Map();let y;UCM.forEach((term,i)=>{if(i%2===0){y=makeYear(String(start+Math.floor(i/2))+' · UCM');y.template='ucm';data.years.push(y)}const s=makeSem('Semestre '+(i+1));y.semesters.push(s);term.forEach(([code,name,credits])=>{const c=makeCourse(name,credits);c.code=code;s.courses.push(c);map.set(code,c)})});for(const [a,b] of LINKS){if(map.has(a)&&map.has(b))(map.get(b).requires??=[]).push(map.get(a).id)}
 save();navigate('home');toast('Plantilla añadida. Revisa los prerrequisitos.')
})}
// Exportación XLSX real, sin dependencias ni solicitudes de red.
const xml=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c])).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'');
function downloadBlob(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),10000)}
function zipStore(files){const enc=new TextEncoder(),parts=[],center=[];let offset=0,cs=0;const bytes=(n,sz)=>{const b=new Uint8Array(sz),d=new DataView(b.buffer);sz===2?d.setUint16(0,n,true):d.setUint32(0,n>>>0,true);return b};const crc=b=>{let c=0xffffffff;for(const x of b){c^=x;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0)}return (c^0xffffffff)>>>0};for(const [name,content] of Object.entries(files)){const n=enc.encode(name),b=enc.encode(content),c=crc(b),h=[bytes(0x04034b50,4),bytes(20,2),bytes(0,2),bytes(0,2),bytes(0,2),bytes(0x21,2),bytes(c,4),bytes(b.length,4),bytes(b.length,4),bytes(n.length,2),bytes(0,2),n,b];parts.push(...h);const z=[bytes(0x02014b50,4),bytes(20,2),bytes(20,2),bytes(0,2),bytes(0,2),bytes(0,2),bytes(0x21,2),bytes(c,4),bytes(b.length,4),bytes(b.length,4),bytes(n.length,2),bytes(0,2),bytes(0,2),bytes(0,2),bytes(0,2),bytes(0,4),bytes(offset,4),n];center.push(...z);cs+=z.reduce((a,x)=>a+x.length,0);offset+=h.reduce((a,x)=>a+x.length,0)}const count=Object.keys(files).length;return new Blob([...parts,...center,bytes(0x06054b50,4),bytes(0,2),bytes(0,2),bytes(count,2),bytes(count,2),bytes(cs,4),bytes(offset,4),bytes(0,2)],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})}
function exportExcel(){
 const records=[['Año','Semestre','Código','Asignatura','Créditos','Nota final','Estado','Prerrequisitos']],notes=[['Año','Semestre','Asignatura','Evaluación','Grupo','Peso (%)','Nota','Recuperativa','Fecha']],periods=[['Año','Semestre','Promedio final','Ramos aprobados','Ramos registrados']];
 for(const y of data.years)for(const s of y.semesters){periods.push([y.name,s.name,summary(s.courses).avg,s.courses.filter(done).length,s.courses.length]);for(const c of s.courses){const r=courseResult(c);records.push([y.name,s.name,c.code||'',c.name,c.credits,r.final,statusOf(c),requirements(c).map(x=>x.name).join(', ')]);walkNodes(c.nodes,(n,parent)=>notes.push([y.name,s.name,c.name,n.name,parent,num(n.weight),n.children.length?evaluateNode(n).complete?evaluateNode(n).contrib:null:num(n.grade),num(n.recovery),n.date||'']))}}
 const sheets=[['Asignaturas',records],['Evaluaciones',notes],['Semestres',periods]],ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main',rel='http://schemas.openxmlformats.org/package/2006/relationships',office='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
 const files={'[Content_Types].xml':'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'+sheets.map((_,i)=>'<Override PartName="/xl/worksheets/sheet'+(i+1)+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('')+'</Types>','_rels/.rels':'<Relationships xmlns="'+rel+'"><Relationship Id="rId1" Type="'+office+'/officeDocument" Target="xl/workbook.xml"/></Relationships>','xl/workbook.xml':'<workbook xmlns="'+ns+'" xmlns:r="'+office+'"><sheets>'+sheets.map(([name],i)=>'<sheet name="'+name+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join('')+'</sheets></workbook>','xl/_rels/workbook.xml.rels':'<Relationships xmlns="'+rel+'">'+sheets.map((_,i)=>'<Relationship Id="rId'+(i+1)+'" Type="'+office+'/worksheet" Target="worksheets/sheet'+(i+1)+'.xml"/>').join('')+'</Relationships>'};
 sheets.forEach(([name,rows],i)=>{files['xl/worksheets/sheet'+(i+1)+'.xml']='<worksheet xmlns="'+ns+'"><sheetData>'+rows.map((row,j)=>'<row r="'+(j+1)+'">'+row.map((v,k)=>{const address=String.fromCharCode(65+k)+(j+1);return typeof v==='number'&&Number.isFinite(v)?'<c r="'+address+'"><v>'+v+'</v></c>':'<c r="'+address+'" t="inlineStr"><is><t xml:space="preserve">'+xml(v)+'</t></is></c>'}).join('')+'</row>').join('')+'</sheetData></worksheet>'});
 downloadBlob(zipStore(files),'Mi_Trayectoria.xlsx')
}
theme();render();if(!session)cloudStatus('Sin sesión · guardado local');if(session&&validCfg(cfg.url,cfg.key))syncNow();
if('serviceWorker' in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('./sw.js').catch(e=>console.warn('Modo offline no disponible',e));
})();
