const fs=require('fs'),vm=require('vm');
module.exports=(...f)=>{const c=vm.createContext({console,Math});vm.runInContext(f.map(x=>fs.readFileSync(__dirname+'/../'+x,'utf8')).join('\n')+'\n;this.X={'+['CATS','WORDS','withArticle','fits','arguable','deal','fitPlan','fogFor','roundsFor','FOG','GHOSTS','QUESTIONS','LINES'].map(k=>`get ${k}(){return ${k}}`).join(',')+'}',c);return c.X};
