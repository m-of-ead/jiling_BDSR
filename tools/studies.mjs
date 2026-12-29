import {readFileSync,writeFileSync} from 'node:fs'
function make(s,a,index){
 const out={},ok=(b,why)=>{if(!b)throw Error(why)}
 const refs=new Map(a.sources.map(r=>[r.id,r])),opin=new Map(a.opinions.map(o=>[o.id,o]))
 const objects=new Map(index.map(o=>[o.id,o])),base=index.filter(o=>['作品','拍品'].includes(o.kind))
 const each=(str,cb)=>str.split(' ').filter(Boolean).map(cb).join(' ')
 const source=id=>{ok(refs.has(id),id);return '['+id+']('+refs.get(id).url+')'}
 const obj=id=>{ok(objects.has(id),id);return '['+id+'](../../'+objects.get(id).path+')'}
 const note=id=>{ok(opin.has(id),id);return '['+id+'](../opinions.md#'+id.toLowerCase()+')'}
 const csv=(name,h,data)=>{
   const head=h.split('|')
   const fmt=x=>{let t=String(x??'');if(/^[=+@-]/.test(t))t="'"+t;return /[",\n\r]/.test(t)?'"'+t.replaceAll('"','""')+'"':t}
   out[name+'.csv']='\uFEFF'+[head,...data].map(r=>{ok(head.length===r.length,name+JSON.stringify(r));return r.map(fmt).join(',')}).join('\n')+'\n'
 }
 const table=(head,rows)=>'| '+head.split('|').join(' | ')+' |\n|'+head.split('|').map(()=>' --- |').join('')+'\n'+rows.map(r=>'| '+r.join(' | ')+' |').join('\n')+'\n'
 const link=(title,url)=>'['+title+']('+url+')'
 const nav='[五项研究](README.md) · [全部档案](../browse.md) · [出处索引](../sources.csv)\n\n'
 const md=(path,title,content)=>{out[path+'.md']='# '+title+'\n\n'+nav+content.trim()+'\n'}
 const unique=(arr,j)=>new Set(arr.map(r=>r[j])).size===arr.length
 for(let k of ['vol','plates','seals','type','pairs','bench'])ok(unique(s[k],0),'编号重复 '+k)
 ok(s.vol.length===27 && s.plates.length>=39,'缺篇或缺图')
 for(let r of s.plates){each(r[2],obj);each(r[3],note);if(!r[2])ok(!r[3],'待查图不得移入结论')}
 csv('volume10','目录次序|作者|原题依目录|研究分类|实读范围不等同核读卷十|其他资料号|已知内容或核查任务|外部辅助索引',s.vol)
 md('volume10','卷十的27篇，按原目录追查',s.intro.vol+'\n\n'+table('次序|作者与原题|已查材料|判断范围或核查任务',s.vol.map(([i,n,t,topic,state,ids,h,u])=>[i,n+'《'+t+'》',topic+' · '+state+' '+each(ids,source)+(u?link('另见',u):''),h]))+'\n'+s.tail.vol)
 csv('wang_plates','王文图号待核序列|回引原刊页|对象或待排组|意见号|映射程度|图像线索|实读来源|原刊状况',s.plates)
 csv('wang_cases','意见号|对象|真实编号系统或定位|转述层次与判断|查图依据|文献号|另见扫描本',s.cases)
 md('wang','王方宇《八大山人书画的赝本》图版追查',s.intro.wang+'\n\n'+table('资料定位|对照对象|依据|核查说明',s.cases.map(([id,targets,where,result,text,ref,url])=>[url?link(where,url):where,each(targets,obj),note(id)+' '+source(ref),result+'。'+text]))+'\n'+s.tail.wang)
 for(let r of s.seals){obj(r[1]);ok(refs.has(r[7])||objects.has(r[7]),r[7]);ok(/^https:/.test(r[9]),r[9])}
 csv('seal_marks','记录号|对象|纪年层级|位置或题首|组内顺序|印文或花押|形制|出处|核对限制|图文链接',s.seals)
 ok(s.collation.length===9&&unique(s.collation,0),'九开比对缺项')
 for(let [i,sig,name] of s.collation)ok(s.seals.some(r=>r[1]==='D0256'&&r[3]===i+' '+sig&&r[5]===name),'九开印文不合 '+i)
 csv('liu_album','保利614开次|释款|钤印|佳士得1938候选开次|额外限制|如何区分',s.collation)
 csv('seal_types','图示号|印名或类型|形制|尺寸厘米|文献原起年|文献原止年|状态与修订|出处|图版',s.type)
 md('seals','分期用印对照与钟银兰研究',s.intro.seals+'\n\n'+table('图示|印名与形制|厘米|原列年代|适用限制',s.type.map(([id,t,f,size,y,z,c,ref,url])=>[link(id,url),t+' '+f,size||'未录',y?(y===z?y:y+'–'+z):'实物',c]))+'\n'+s.tail.seals)
 for(let r of s.pairs){obj(r[1]);obj(r[2]);each(r[8],source);each(r[9],note);ok(r[6].startsWith('https:')&&r[7].startsWith('https:'),r[0])}
 const album=s.pairs.filter(r=>r[0].startsWith('F'))
 ok(album.length===11&&unique(album,6)&&unique(album,7),'弗利尔两册图像重复或缺项')
 const small=url=>{let id=url.split('id=')[1].split('&')[0];return '[!['+id+']('+url+')]('+url.replace('max_h=100','max=1200')+')<br>'+link(id,url)}
 csv('image_pairs','对照号|原本或参照|仿本或另一局部|画面|关系|目检要点|参照图|对照图|资料|意见',s.pairs)
 md('zhang','张大千仿八大山人，哪些图可以成对看',s.intro.zhang+'\n\n'+table('对照|弗利尔原册|张氏仿册|先看哪一处',album.map(r=>[r[0]+' '+r[3],small(r[6]),small(r[7]),r[5]]))+'\n'+s.tail.zhang)
 let rank=new Map(s.bench.map(r=>[r[0],r]))
 ok(unique(s.bench,1),'同物重复计数')
 for(let [id,code,level,year,date,identity,history,study,notes,scope,url] of s.bench){
   let row=objects.get(id);ok(row&&base.includes(row)&&[date,identity,history,study,scope,url].every(Boolean),id)
   let ids=notes.split(' ');each(notes,note)
   ok(ids.every(n=>row.direct.includes(n)||row.related.includes(n)),id+'所引材料范围')
   let author=row.direct.map(n=>opin.get(n)).filter(n=>n.axis==='作者')
   ok(author.some(n=>ids.includes(n.id)&&['肯定','支持'].includes(n.opinion)&&['署名研究','署名评论','馆方辨伪'].includes(n.channel)),id+'缺具名支持')
   ok(![...author,...row.related.map(n=>opin.get(n)).filter(n=>n.axis==='作者')].some(n=>!['肯定','支持'].includes(n.opinion)),id+'存在异议须复审')
   ok(level==='区间参照'?year.includes('–'):/^\d{4}$/.test(year),id+'年代精度错误')
   if(level==='明确认可')ok(author.some(n=>ids.includes(n.id)&&n.opinion==='肯定'),id+'未有明确认可')
 }
 for(let id of Object.keys(s.hold))ok(!rank.has(id)&&base.includes(objects.get(id)),id)
 let review=base.map(o=>{
   let r=rank.get(o.id),reason=r?.[9]||s.hold[o.id]
   if(o.direct.some(n=>opin.get(n).axis==='作者'))ok(reason,o.id+'缺入选或暂缓理由')
   return [o.id,o.title,o.kind,o.where,o.credit,o.status,r?.[1]||'',r?.[2]||(reason?'暂缓':'尚未专审'),reason||o.todo,o.direct.join(' '),o.related.join(' '),o.source,o.path]
 })
 csv('screening','记录号|题名|原表|版本|来源原归属|证据状态|参照物号|筛查进度|适用范围或待补|本条材料|局部材料|原始来源|档案',review)
 csv('benchmarks','档案号|参照物号|研究层次|年份|纪年证据|版本识别|递藏节点或鉴藏痕迹|学术依据|意见号|适用范围和缺口|资料',s.bench)
 md('standards','哪几件能用来校验另一件作品',s.intro.bench+'\n\n'+s.bench.map(([id,code,level,year,date,identity,history,study,notes,scope,url])=>'## '+code+'　'+year+'　'+objects.get(id).title+'\n\n'+obj(id)+' · '+level+' · '+link('原始资料',url)+' · '+each(notes,note)+'\n\n'+identity+'。'+date+'。\n\n'+history+'\n\n'+study+'\n\n**适用范围**　'+scope).join('\n\n')+'\n\n'+s.tail.bench+'\n\n'+table('待核条目|题名|仍需解决',review.filter(r=>r[7]==='暂缓').map(r=>[obj(r[0]),r[1],r[8]])))
 const count=(arr,fn)=>arr.filter(fn).length
 const summary={unit:'研究参照物，限定证据适用范围',dated:count(s.bench,r=>r[2]!=='区间参照'),explicit:count(s.bench,r=>r[2]==='明确认可'),usedInStudy:count(s.bench,r=>r[2]==='研究采用'),periodOnly:count(s.bench,r=>r[2]==='区间参照'),records:review.length,held:count(review,r=>r[7]==='暂缓'),notYetReviewed:count(review,r=>r[7]==='尚未专审'),articles:s.vol.length,plateHints:count(s.plates,r=>r[2]),marks:s.seals.length,objectsWithMarks:new Set(s.seals.map(r=>r[1])).size,albumComparisons:album.length,worldwideTotal:null}
 ok(summary.records===summary.dated+summary.periodOnly+summary.held+summary.notYetReviewed,'筛查总计')
 out['summary.json']=JSON.stringify(summary,null,2)+'\n'
 return out
}
const path=file=>new URL('../authentication/'+file,import.meta.url)
const json=name=>JSON.parse(readFileSync(path(name+'.json'),'utf8'))
const data=make(json('studies/studies'),json('research'),json('index'))
for(const [name,content] of Object.entries(data)){
  const target=path('studies/'+name)
  if(process.argv.includes('--write'))writeFileSync(target,content)
  else if(readFileSync(target,'utf8')!==content)throw Error('需更新 '+name)
}
console.log('专题文件已校验',Object.keys(data).length,JSON.parse(data['summary.json']))
