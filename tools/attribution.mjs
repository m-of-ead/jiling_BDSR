// 以研究记录与原始著录为输入，按编号重建鉴定档案和可查表格。
export function build(d,a){
 const {opinions,sources,versions,additional}=a
 const {works,sales,parts,mparts,history,leads3,links}=d
 const out={},objects=[],byId=new Map(),refs=new Map(sources.map(s=>[s.id,s])),notes=new Set()
 const fail=(ok,why)=>{if(!ok)throw Error(why)}
 const http=x=>/^https?:\/\/[^\s]+$/.test(x)
 const set=arr=>Array.from(new Set(arr))
 const list=arr=>set(arr.filter(Boolean)).join(' / ')
 const csv=(file,header,rows)=>{
   let enc=x=>{let s=String(x??'');if(/^[=+\-@]/.test(s))s="'"+s
   return /[",\n\r]/.test(s)?'"'+s.replaceAll('"','""')+'"':s}
   out[file]='\uFEFF'+[header.split('|'),...rows].map(r=>{fail(r.length===header.split('|').length,file+'列数');return r.map(enc).join(',')}).join('\n')+'\n'
 }
 const pad=x=>String(x).padStart(2,'0')
 const anchor=id=>'entry-'+id.replaceAll('/','-').toLowerCase()
 const add=(id,title,kind,where,source,credit,match='',parent='',index='',link='')=>{
   fail(id&&!byId.has(id)&&title&&http(source),'主键或来源 '+id)
   const o={id,title,kind,where,source,credit,match,parent,index,link,direct:[],related:[],children:[]}
   if(parent){fail(byId.has(parent),'缺上级 '+id);byId.get(parent).children.push(id)}
   objects.push(o);byId.set(id,o)
 }
 const meta=x=>list([x.date||x.creation_date,x.format,x.dimensions])
 const knownChannels=new Set(['书信转引','公报','匿名采访','学术转述','手稿节录','拍卖图录转引','拍卖图录转述','拍卖方论证','拍卖方转述','本人回述','署名研究','署名评论','转载异议','馆方录跋','馆方改定','馆方转引','馆方辨伪'])
 const decision=new Set(['质疑','肯定','支持','重审','否定','保留','改归','倾向另归'])
 const isScope=x=>['书目','版本','装配','范围','断代','受书人','著录','印鉴','作者','名号','仿者'].includes(x)
 fail(sources.length===refs.size,'文献编号重复')
 for(let x of sources)fail(http(x.url)&&(!x.additional||http(x.additional))&&x.title&&x.level&&x.note,'文献缺项 '+x.id)
 for(let w of works)add(w.id,w.title,'作品',list([w.city,w.institution,w.accession||w.catalogue_ref]),w.source_url,w.attribution,meta(w),'',list([w.coverage,w.source_type,w.candidates&&'比对 '+w.candidates]),w.preview)
 for(let x of sales)add(x.id,x.title,'拍品',list([x.sale_date,x.house,x.lot&&'拍号 '+x.lot,x.sale]),x.source_url,x.attribution,meta(x),'',list([x.source_type,x.group_id]),x.preview)
 for(let x of parts)add(x.part_id,x.title,'馆藏分件',x.accession||x.parent_id,x.source_url,'',meta(x),x.parent_id,'',x.preview)
 for(let x of mparts)add(x.object_id+'-'+pad(x.leaf),x.title,'市场分件',x.object_id+' 第'+x.leaf+'开',x.source_url,'',list([x.dimensions,x.seal]),x.auction_id)
 for(let x of additional)add(x.id,x.title,'研究分件',x.parent,refs.get(x.source).url,'','',x.parent)
 for(let x of leads3)add(x.id,x.title,'原库线索',list([x.institution,x.accession]),x.source_url,'',meta(x),'',x.type)
 for(let x of versions)add(x.id,x.title,'文献对照本',x.identity,refs.get(x.source).url,'','','','不并入存世计数')
 for(let r of history)fail(byId.has(r.auction_id),'市场个案悬空 '+r.object_id)
 for(let v of opinions){
   fail(/^A[0-9]{3,}$/.test(v.id)&&!notes.has(v.id)&&isScope(v.axis)&&v.targets.length&&v.refs.length&&[v.speaker,v.opinion,v.channel,v.locator,v.basis,v.detail,v.caution,v.group].every(x=>x?.trim()),'意见缺项 '+v.id)
   notes.add(v.id)
   fail(set(v.targets).length===v.targets.length,'重复适用对象 '+v.id)
   for(let key of v.refs)fail(refs.has(key),'文献缺失 '+v.id+' '+key)
   fail(v.axis!=='作者'||(knownChannels.has(v.channel)&&decision.has(v.opinion)&&!['仅核目录','书目与综述','图录所引书目','书目及局部转引','图录比对'].includes(refs.get(v.refs[0]).level)),'不得从书目推定作者 '+v.id)
   for(let id of v.targets){
     let o=byId.get(id);fail(o,'未知对象 '+id)
     o.direct.push(v)
     if(o.parent)byId.get(o.parent).related.push(v)
   }
 }
 const authors=v=>v.filter(n=>n.axis==='作者')
 const state=o=>{
   let a=authors(o.direct),b=authors(o.related)
   const has=xs=>a.some(n=>xs.includes(n.opinion))
   const yes=has(['肯定','支持']),no=has(['否定','改归','质疑','保留','倾向另归'])
   if(yes&&no)return '有分歧或改判'
   if(no)return has(['改归'])?'馆方另归':has(['否定'])?'有否定意见':'有保留或质疑'
   if(yes)return '有支持意见'
   if(a.length)return '有重审记录'
   if(b.length)return '仅分件有作者意见'
   if(o.kind==='文献对照本')return '对照材料'
   if(o.direct.length||o.related.length)return '有研究线索'
   if(o.credit==='传款')return '来源标传'
   if(o.credit==='存疑')return '原表标为存疑'
   if(o.credit==='合创')return '合册或合作待分'
   if(o.kind==='原库线索')return '原库候选'
   return '未录专项意见'
 }
 function next(o){
   if(o.direct.length)return list(o.direct.map(x=>x.caution))
   if(o.related.length)return '先读对应分件，勿将局部意见推至整件。'
   if(o.parent)return '核页序、图版和母件装配，不继承总件意见。'
   if(o.credit==='传款'||o.credit==='存疑')return '核原目录保留措辞，查改定人、初刊及后续意见。'
   if(o.credit==='合创')return '先分手、分段、核题跋及合裱时间。'
   if(o.kind==='拍品')return '先核拍卖原页与图版、拍号、递藏及同物重拍。'
   if(o.kind==='原库线索')return '核原录、藏所和实物对应，暂不进入主表。'
   if(o.index.includes('待比对'))return '与主表所列候选逐图核对。'
   if(o.index.includes('历史')||o.index.includes('待馆'))return '先核当前藏所、馆号与旧著录是否同件。'
   if(o.index.includes('图录索引'))return '按卷次和图号找到原图与图录说明，再核旧题、款印。'
   return '查馆方图版、原款与鉴定文献，寻找可定位到此本的原话。'
 }
 for(let o of objects){
    o.related=set(o.related);o.status=state(o);o.todo=next(o)
    o.peers=links.filter(l=>l.from_id===o.id||l.to_id===o.id).map(l=>l.relation+' '+(l.from_id===o.id?l.to_id:l.from_id))
    o.cases=history.filter(h=>h.auction_id===o.id).map(h=>h.object_id)
 }
 const w=objects.filter(o=>o.kind==='作品'),s=objects.filter(o=>o.kind==='拍品'),p=objects.filter(o=>o.parent),v=objects.filter(o=>['原库线索','文献对照本'].includes(o.kind))
 function stat(rows){return {records:rows.length,directAuthor:rows.filter(o=>authors(o.direct).length).length,childOnly:rows.filter(o=>!authors(o.direct).length&&authors(o.related).length).length,otherOnly:rows.filter(o=>!authors(o.direct).length&&!authors(o.related).length&&(o.direct.length||o.related.length)).length,none:rows.filter(o=>!o.direct.length&&!o.related.length).length}}
 const freq=(arr,fn)=>Object.fromEntries(set(arr.map(fn)).sort().map(k=>[k,arr.filter(x=>fn(x)===k).length]))
 const stats={works:stat(w),lots:stat(s),parts:stat(p),queue:stat(v.filter(x=>x.kind==='原库线索')),comparisons:stat(v.filter(x=>x.kind==='文献对照本')),sources:sources.length,statements:opinions.length,byAxis:freq(opinions,n=>n.axis),authorChannels:freq(authors(opinions),n=>n.channel),authorGroups:set(authors(opinions).map(n=>n.group)).length,byResearcher:{}}
 for(let name of ['王方宇','钟银兰','杨仁恺']){
   let qs=opinions.filter(n=>n.speaker.split(/、|（/).some(t=>t===name)),a=authors(qs)
   stats.byResearcher[name]={statements:qs.length,author:a.length,groups:set(a.map(n=>n.group)).length,channels:freq(a,n=>n.channel)}
 }
 for(let [k,a] of Object.entries({works:w,lots:s,components:p,comparison:v})){
   csv(k+'.csv','对象编号|题名|类别|馆号或场次|年代形制与尺寸线索|原表归属标记|主表范围或分组|上级编号|复核进度|直接作者意见条数|直接意见编号含非鉴真项|仅属分件的意见编号|意见摘要含非鉴真项|版本核查或限制|关联对象|出处|原有预览路径',a.map(o=>[o.id,o.title,o.kind,o.where,o.match,o.credit,o.index,o.parent,o.status,authors(o.direct).length,o.direct.map(n=>n.id).join(' '),o.related.map(n=>n.id).join(' '),o.direct.map(n=>n.speaker+'（'+n.axis+'）'+n.detail).join(' / '),o.todo,list([...o.peers,...o.cases]),o.source,o.link]))
 }
 csv('opinions.csv','意见编号|适用编号以空格分隔|只适用于所列版本或局部|发言人或机构|议题|意见类别|证据性质|文献编号|原文位置|版本识别|意见摘要|限制|同源组|首要出处',opinions.map(n=>[n.id,n.targets.join(' '),n.targets.map(i=>byId.get(i).title).join(' / '),n.speaker,n.axis,n.opinion,n.channel,n.refs.join(' '),n.locator,n.basis,n.detail,n.caution,n.group,refs.get(n.refs[0]).url]))
 csv('sources.csv','文献编号|作者或机构|题名|版本或位置|实际阅读层级|核对说明|阅读页|辅助出处|相关意见编号',sources.map(r=>[r.id,r.author,r.title,r.edition,r.level,r.note,r.url,r.additional,opinions.filter(n=>n.refs.includes(r.id)).map(n=>n.id).join(' ')]))
 out['coverage.json']=JSON.stringify(stats,null,2)+'\n'
 const clean=x=>String(x).replaceAll('|','／').replaceAll('\n',' ')
 function tag(id){return '['+id+'](opinions.md#'+id.toLowerCase()+')'}
 const sections=[['works',w,75],['lots',s,80],['components',p,75],['comparison',v,60]]
 const pages=new Map()
 for(let [name,rows,batch] of sections)rows.forEach((o,i)=>pages.set(o.id,name+'-'+pad(Math.floor(i/batch)+1)+'.md#'+anchor(o.id)))
 fail(new Set(pages.values()).size===objects.length,'档案链接冲突')
 function card(o){return '['+o.id+' '+clean(o.title)+']('+pages.get(o.id)+')'}
 for(let o of objects)o.path='authentication/'+pages.get(o.id)
 // 四张主表导出时追加鉴定字段，保留来源的原始归名。
 function attach(rows,id=x=>x.id){
   return rows.map(x=>{
     let o=byId.get(id(x));fail(o,'找不到鉴定档案 '+id(x))
     return {...x,research_status:o.status,author_refs:authors(o.direct).map(n=>n.id).join(' '),
       other_refs:o.direct.filter(n=>n.axis!=='作者').map(n=>n.id).join(' '),
       child_refs:o.related.map(n=>n.id).join(' '),dossier:o.path}
   })
 }
 const rev=new Map((d.review||[]).map(r=>[r.id,r]))
 const bins=new Map()
 for(const item of works){
    const key=[item.country,item.city,item.institution].join('\t')
    if(!bins.has(key))bins.set(key,[])
    bins.get(key).push(byId.get(item.id))
 }
 csv('by_institution.csv','国家或地区|城市|机构或藏所|作品著录数|有本条作者意见|仅分件有作者意见|只有其他材料|未录专项材料|有材料的作品编号',Array.from(bins,([key,rows])=>[...key.split('\t'),...Object.values(stat(rows)),rows.filter(o=>o.direct.length||o.related.length).map(o=>o.id).join(' ')]).sort((x,y)=>y[3]-x[3]))
 const top='[档案说明](README.md) · [全部对象](browse.md) · [按研究者查](experts.md) · [按作品查](active.md) · [全部文献](sources.csv)\n\n'
 let overview='# 已有研究材料的作品与拍品\n\n'+top+'“本条”包括对来源著录单位的判断。“分件”仅涉及下属页、屏或段。表中同时列出用于核实版本、年份等的线索。点击题名可查馆号、拍号和图版，点击意见编号可查原文位置及限制。\n\n'
 for(const [name,rows] of [['作品著录',w],['上拍记录',s],['册页与局部',p],['另列线索与文献对照本',v]]){
    let items=rows.filter(o=>o.direct.length||o.related.length)
    overview+='## '+name+' · '+items.length+' 条\n\n| 对象 | 进度 | 本条材料 | 分件材料 |\n| --- | --- | --- | --- |\n'+items.map(o=>'| '+card(o)+' | '+o.status+' | '+(o.direct.map(n=>tag(n.id)+' '+n.axis).join(' · ')||'—')+' | '+(o.related.map(n=>tag(n.id)).join(' · ')||'—')+' |').join('\n')+'\n\n'
 }
 out['active.md']=overview
 let scholars='# 按研究者追查鉴定意见\n\n'+top+'分列本人著述、后人转述和仅有的书目。材料行数含联名、未决的异本线索和同一人的意见变化。各行不得相加计算独立票数。每一条的限制与出处见 A 编号。\n\n'
 for(let name of Object.keys(stats.byResearcher)){
    let items=opinions.filter(n=>n.speaker.split(/、|（/).includes(name))
    scholars+='## '+name+'\n\n'
    for(let r of sources.filter(x=>x.author.includes(name)))scholars+='- ['+r.id+' '+r.title+']('+r.url+')　'+r.edition+'（'+r.level+'）。'+r.note+(r.additional?' [辅助出处]('+r.additional+')':'')+'\n'
    scholars+='\n| 材料 | 对象 | 议题与证据性质 | 内容和限制 |\n| --- | --- | --- | --- |\n'+items.map(n=>'| '+tag(n.id)+' | '+n.targets.map(k=>card(byId.get(k))).join(' · ')+' | '+n.axis+' · '+n.channel+' | '+clean(n.detail+n.caution)+' |').join('\n')+'\n\n'
 }
 out['experts.md']=scholars
 let md='# 逐条意见与文献定位\n\n[回到鉴定档案](README.md) · [作品](works.csv) · [拍品](lots.csv) · [分件](components.csv) · [文献](sources.csv)\n\n下文是对实际读到的材料所作的摘要。“作者”表示这条材料确实涉及作者判断。请结合证据性质、适用版本和同源组阅读。\n\n'
 for(let n of opinions){
    md+='## '+n.id+'\n\n**'+n.speaker+' · '+n.axis+' · '+n.opinion+'**　'+n.channel+'　｜　'+n.group+'\n\n'+n.targets.map(i=>{let r=byId.get(i);return card(r)+'　[原始条目]('+r.source+')'}).join(' · ')+'\n\n'+n.basis.replace(/。$/,'')+'。'+n.detail+'\n\n'+n.caution+'\n\n'+n.locator+'　｜　'+n.refs.map(k=>'['+k+' '+refs.get(k).title+']('+refs.get(k).url+')').join(' · ')+'\n\n'
 }
 out['opinions.md']=md
 let menu='# 按编号查作品、拍品与分件\n\n[鉴定档案](README.md) · [意见原文定位](opinions.md) · [所有来源](sources.csv)\n\n点击编号进入单件档案。同物重拍或同册分售的记录分别保留，不作跨件继承。\n\n'
 for(let [name,rows,batch] of sections){
    menu+='## '+({works:'作品著录',lots:'上拍记录',components:'册页与局部',comparison:'候选及文献对照本'})[name]+'\n\n'
    for(let i=0;i<rows.length;i+=batch){
       let dir=name+'-'+pad(i/batch+1)+'.md',group=rows.slice(i,i+batch)
       menu+=group.map(o=>'- '+card(o)+'　'+o.status).join('\n')+'\n\n'
       out[dir]='# '+group[0].id+' 至 '+group.at(-1).id+'\n\n[全部编号](browse.md) · [复核规则](README.md) · [意见明细](opinions.csv)\n\n'+group.map(o=>{
          let l=['<a id="'+anchor(o.id)+'"></a>','### '+o.id+'　'+o.title,'['+clean(o.where||o.kind)+']('+o.source+')'+(o.link?' · [预览](../'+o.link+')':'')+'　'+clean(o.match),'**'+o.status+'**　'+list([o.credit&&'原表标记「'+o.credit+'」',o.index,o.parent&&'母件 '+o.parent,...o.cases,...o.peers])]
          if(rev.has(o.id))l.push('[台北十件复核](../data/taipei_review.csv)　'+rev.get(o.id).status+'。'+rev.get(o.id).identification+' '+rev.get(o.id).recommendation)
          if(o.parent)l.push('所属档案　'+card(byId.get(o.parent)))
          if(o.children.length)l.push('分件　'+o.children.map(id=>'['+id+']('+pages.get(id)+')').join(' · '))
          if(o.direct.length)l.push(o.direct.map(n=>'- '+tag(n.id)+'　'+n.speaker+'（'+n.axis+'，'+n.channel+'）　'+n.detail+' '+n.caution).join('\n'))
          else l.push(o.todo)
          if(o.related.length)l.push('只适用于下属分件的意见　'+o.related.map(n=>tag(n.id)).join(' · '))
          return l.join('\n\n')
       }).join('\n\n')+'\n'
    }
 }
 out['browse.md']=menu.replaceAll('\n| ','\n')
 out['index.json']='[\n'+objects.map(o=>JSON.stringify({...o,direct:o.direct.map(n=>n.id),related:o.related.map(n=>n.id)})).join(',\n')+'\n]\n'
 return {out,stats,objects,attach}
}
