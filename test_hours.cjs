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
