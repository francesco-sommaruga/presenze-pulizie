// Run with node --test test_hours.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('custom_components/presenze_pulizie/panel.js','utf8');
const env = { HTMLElement:class {}, customElements:{get(){return true}},window:{} };
vm.runInNewContext(source, env);
const shift = {status:"Permesso", start:"14:00", end:"17:00", planned:180};
for (let a=14;a<17;a++) for(let b=a+1;b<=17;b++) {
  test("Permesso "+a+"–"+b,()=>{
    const row={...shift,note:"Nota\nPermesso "+a+":00–"+b+":00 ("+(b-a)+" h)"};
    assert.equal(env.worked(row),60*(3-b+a));
    assert.equal(env.leaveMinutes(row),60*(b-a));
    assert.equal(env.leaveInfo(row).note,"Nota");
  });
}
test("Dati preesistenti e altre causali",()=>{
  assert.equal(env.worked({...shift,end:"16:00"}),120);
  assert.equal(env.worked({...shift,status:"Presente"}),180);
  for(const status of ["Ferie","Prevista","Festività","Assente","Riposo"])
    assert.equal(env.worked({...shift,status}),0);
});
for (let a=14;a<17;a++) for(let b=a+1;b<=17;b++) {
  test("Lavoro "+a+"–"+b,()=>{
    const row={...shift,start:a+":00",end:b+":00"};
    const calc=env.attendance(row.start,row.end);
    row.note=calc.label;
    assert.equal(env.worked(row),60*(b-a));
    assert.equal(env.leaveMinutes(row),60*(3-b+a));
    assert.equal(env.leaveInfo(row).note,"");
  });
}
test("Turno 14–16: nota facoltativa, nessun doppio conteggio",()=>{
  const v={...shift,end:"16:00",note:""};
  const a=[{value:v},{value:{...v,note:"Permesso 16:00–17:00 (1 h)"}}];
  assert.equal(env.worked(env.equivalentDay(a)),120);
  assert.equal(env.leaveInfo(v).range,"16:00–17:00");
  assert.equal(env.equivalentDay([a[0],{value:{...v,site:"Altra"}}]),null);
  assert.equal(env.equivalentDay([a[0],{value:null}]),null);
  assert.equal(env.equivalentDay([a[0],{value:{...v,note:"Altro"}}]),null);
});
test("Orari non validi",()=>{
  for(const [a,b] of [["14:30","16:00"],["14:00","18:00"],["16:00","15:00"],["14:00","14:00"]])
    assert.throws(()=>env.attendance(a,b));
});
test("Un tocco esterno annulla solo se iniziato fuori",()=>{
  let closed=0;
  const dialog={close(){closed++},getBoundingClientRect:()=>({left:10,top:10,right:90,bottom:90})};
  env.closeOnBackdrop(dialog);
  const event=x=>({target:dialog,clientX:x,clientY:x});
  for(const [a,b] of [[15,15],[15,5],[5,15]]){dialog.onpointerdown(event(a));dialog.onclick(event(b))}
  assert.equal(closed,0);
  dialog.onpointerdown(event(5));dialog.onclick(event(5));assert.equal(closed,1);
});

test("Calendario compatto, permessi e mesi chiusi",()=>{
  assert.equal(env.calendarStatus({...shift,status:"Presente"}),"Lavorato");
  assert.equal(env.calendarStatus({...shift,end:"16:00"}),"P1 - 16-17");
  assert.equal(env.calendarStatus({...shift,end:"15:00"}),"P2 - 15-17");
  assert.equal(env.calendarStatus({...shift,start:"15:00",end:"16:00"}),"P2 - 14-15, 16-17");
  assert.equal(env.isClosed("2026-12-31","2027-01-01"),true);
  assert.equal(env.isClosed("2027-01-01","2027-01-02"),false);
});

test("Permessi storici con intervalli diversi restano in conflitto",()=>{
  const legacy=interval=>({value:{...shift,note:"Nota\nPermesso "+interval}});
  const first=legacy("14:00–15:00 (1 h)");
  for(const other of [legacy("14:00–16:00 (2 h)"),legacy("16:00–17:00 (1 h)"),
                      {value:{...shift,note:"Nota"}}]){
    assert.equal(env.equivalentDay([first,other]),null);
    assert.equal(env.equivalentDay([other,first]),null);
  }
  assert.equal(env.equivalentDay([first,legacy("14:00–15:00 (1 h)")]),first.value);
});
