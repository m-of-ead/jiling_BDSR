// 在仓库根目录运行 node tools/recount.mjs 。传入 --write 可由 JSON 重新导出表格。
import {build} from './attribution.mjs'
import {readFileSync, writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('../',import.meta.url)))
const read=key=>JSON.parse(readFileSync('data/json/'+key+'.json','utf8'))
const input={works:read('works'),sales:read('auctions'),links:read('relationships'),images:read('images'),parts:read('components'),redirects:read('redirects'),history:read('market_works'),mparts:read('market_components'),review:read('taipei_review'),leads3:read('review_queue_v3')}
const benchmarks=read('market_benchmarks')
const validate=({works,sales,parts,images,links,redirects,history,mparts,review,leads3})=>{
 const all=[...works,...sales],ids=new Set(all.map(x=>x.id)),wids=new Set(works.map(x=>x.id))
 const check=(b,m)=>{if(!b)throw new Error(m)}
 const unique=(list,fn,m)=>{let keys=list.map(fn);check(new Set(keys).size===keys.length,m)}
 const url=s=>/^https?:\/\//.test(s||'')
 check(ids.size===all.length&&all.every(x=>x.id&&x.title&&url(x.source_url)),'记录编号、题名或出处异常')
 unique(works.filter(x=>x.accession),x=>[x.institution,x.accession].join('|'),'同馆同号重复')
 unique(sales.filter(x=>x.lot),x=>[x.house,x.sale_date,x.sale,x.lot].join('|'),'同场同拍号重复')
 for(let w of works){
    check(w.city&&w.country&&w.institution,'藏所信息缺失 '+w.id)
    for(let c of w.candidates.split(' ').filter(Boolean))check(wids.has(c),'比对对象不存在 '+w.id)
 }
 for(let s of sales){
    check(/^[0-9]{4}(-[0-9]{2}){0,2}$/.test(s.sale_date)&&+s.sale_date.slice(0,4)===s.year,'拍卖日期异常 '+s.id)
    check(['成交','流拍','未公开','待核','撤拍'].includes(s.status),'状态异常 '+s.id)
    if(s.sale_date.length===10) check(new Date(s.sale_date).toISOString().slice(0,10)===s.sale_date,'非法日期 '+s.id)
    if(s.price!=null) check(s.price>0&&s.status==='成交'&&s.price_type&&s.currency,'价格与结果不符 '+s.id)
    if(s.reported_cny!=null) check(s.reported_cny>0&&s.status==='成交','折合金额错误 '+s.id)
    if(s.low!=null&&s.high!=null)check(s.low<=s.high,'估价倒置 '+s.id)
 }
 unique(parts,x=>x.part_id,'分件编号重复')
 unique(parts.filter(x=>x.accession),x=>[x.parent_id,x.accession].join('|'),'分件登记号重复')
 unique(redirects,x=>x.old_id,'旧编号重复')
 unique(history,x=>x.object_id,'市场研究编号重复')
 for(let x of redirects)check(!ids.has(x.old_id)&&wids.has(x.active_id)&&url(x.previous_source)&&url(x.main_source),'别名映射无效 '+x.old_id)
 unique(mparts,x=>[x.object_id,x.leaf].join("|"),"重复市场分件")
 for(let x of mparts)check(history.some(h=>h.object_id===x.object_id&&h.auction_id===x.auction_id),"未对应原册 "+x.object_id)
 for(let x of history)check(sales.some(s=>s.id===x.auction_id&&s.price===x.price&&s.currency===x.currency&&s.sale_date===x.sale_date)&&url(x.source_url),'拍卖数据不一致 '+x.auction_id)
 for(let x of parts)if(x.preview)check(images.some(i=>i.file===x.preview&&i.record_id===x.parent_id),'分件图版错误 '+x.part_id)
 for(let x of parts)check(wids.has(x.parent_id)&&url(x.source_url),'分件主记录不存在 '+x.parent_id)
 for(let x of links)check(ids.has(x.from_id)&&ids.has(x.to_id)&&url(x.evidence_url),'关联错误 '+x.group_id)
 for(let x of images)check((!x.record_id||ids.has(x.record_id))&&url(x.source_url),'图版来源或关联错误 '+x.caption)
 unique(review,x=>x.id,'台北审查编号重复')
 unique(leads3,x=>x.id,'查漏编号重复')
 const flagged=new Set(['明确质疑','鉴定意见分歧','同形异本待比'])
 for(let x of review){
   const w=works.find(y=>y.id===x.id)
   check(w&&w.institution==='台北故宫博物院'&&w.accession===x.accession&&w.source_url===x.source_url&&w.title===x.title,'台北审查与原目不符 '+x.id)
   check(x.identification&&x.evidence&&x.recommendation&&[x.reference_1,x.reference_2].every(s=>!s||url(s)),'台北审查缺证据 '+x.id)
   check(flagged.has(x.status)===(w.attribution==='存疑'),'争议标记不同步 '+x.id)
 }
 for(let x of leads3)check(!ids.has(x.id)&&url(x.source_url)&&x.type&&x.title,'待核线索已转正或缺出处 '+x.id)
 const stored=images.filter(x=>x.file)
 unique(stored,x=>x.file,'文件路径重复')
 unique(stored,x=>x.git_blob_sha,'图版内容重复')
 for(let r of all){
   const files=stored.filter(f=>f.record_id===r.id)
   check(files.length===r.image_count&&(!r.preview||files.some(f=>f.file===r.preview)),'图版计数或路径不符 '+r.id)
 }
 return {records:all.length,previews:stored.length}
}
const summarize=({works,sales,images,parts,links,redirects,history,mparts,review,leads3})=>{
const uniq=xs=>[...new Set(xs)], count=(xs,k,v)=>xs.filter(x=>x[k]===v).length;
function group(xs,keys){let a={};for(let o of xs){let vals=keys.map(k=>o[k]),t=JSON.stringify(vals);(a[t]??=[]).push(o)}return Object.values(a).map(rows=>[Object.fromEntries(keys.map(k=>[k,rows[0][k]])),rows])}
function geo(ks){return group(works,ks).map(([k,r])=>({...k,records:r.length,vol9:count(r,'coverage','第九卷'),additional:count(r,'coverage','补充著录'),to_compare:count(r,'coverage','待比对'),historical:count(r,'coverage','历史或权属待核'),image_metadata:count(r,'coverage','待馆核'),accession_known:r.filter(x=>x.accession).length,with_image:r.filter(x=>x.image_url).length,with_file:r.filter(x=>x.preview).length,combined:count(r,'attribution','合创'),attributed:count(r,'attribution','传款'),disputed:count(r,'attribution','存疑')})).sort((a,b)=>b.records-a.records||b.vol9-a.vol9)}
function market(ks){return group(sales,ks).map(([k,r])=>{let p=r.filter(o=>o.price!=null&&o.status==='成交').sort((a,b)=>a.price-b.price),l=p.length;let same=ks.includes('price_type');let m={...k,events:r.length,sold:count(r,'status','成交'),priced:l,reported_cny_only:r.filter(x=>x.reported_cny&&!x.price).length,unsold:count(r,'status','流拍'),withdrawn:count(r,'status','撤拍'),undisclosed:count(r,'status','未公开'),unverified:count(r,'status','待核')};if(same)Object.assign(m,{amount_sum:l?p.reduce((v,o)=>v+o.price,0):null,median:l?(p[Math.floor((l-1)/2)].price+p[Math.floor(l/2)].price)/2:null,high_price:p.at(-1)?.price??null,top_event:p.at(-1)?.id||'',top_title:p.at(-1)?.title||''});return m}).sort((a,b)=>ks.includes('year')?a.year-b.year||a.currency.localeCompare(b.currency):b.events-a.events)}
let base=works.filter(x=>x.coverage==='第九卷'),locations=geo(['country','city','institution']), countries=geo(['country']), cities=geo(['country','city']), currency=market(['currency']),prices=market(['currency','price_type','attribution']).filter(x=>x.priced),years=market(['year','currency']),houses=market(['house','currency'])
let stats={as_of:'2026-12-29',catalogue_records:works.length,volume_9:base.length,vol9_institutions:uniq(base.map(w=>w.institution)).length,vol9_cities:uniq(base.map(w=>w.city)).length,vol9_countries:uniq(base.map(w=>w.country)).length,institutions:locations.length,cities:cities.length,countries:countries.length,with_accession:works.filter(x=>x.accession).length,works_by_scope:Object.fromEntries(group(works,['coverage']).map(([k,r])=>[k.coverage,r.length])),works_by_attribution:Object.fromEntries(group(works,['attribution']).map(([k,r])=>[k.attribution,r.length])),auction_records:sales.length,auction_houses:uniq(sales.map(o=>o.house)).length,year_range:[sales[0].year,sales.at(-1).year],sale_status:Object.fromEntries(group(sales,['status']).map(([k,r])=>[k.status,r.length])),auction_attribution:Object.fromEntries(group(sales,['attribution']).map(([k,r])=>[k.attribution,r.length])),priced:sales.filter(x=>x.price).length,reported_cny_only:sales.filter(x=>x.reported_cny&&!x.price).length,hammer:sales.filter(x=>x.hammer).length,media_records:images.length,preview_files:images.filter(x=>x.file).length,matched_files:images.filter(x=>x.file&&x.record_id).length,objects_with_file:works.filter(x=>x.preview).length,lots_with_file:sales.filter(x=>x.preview).length,works_with_img:works.filter(x=>x.image_url).length,lots_with_img:sales.filter(x=>x.image_url).length,links:links.length,groups:uniq(links.map(x=>x.group_id)).length,parts:parts.length}
let by_year_price=market(['year','currency','price_type','attribution']).filter(x=>x.priced);
let by_city_market=market(['city','currency','city_evidence']);
let by_source=group(works,['source_type']).map(([k,r])=>({...k,records:r.length,accession_known:r.filter(o=>o.accession).length,with_image:r.filter(o=>o.image_url).length,with_file:r.filter(o=>o.preview).length})).sort((a,b)=>b.records-a.records);
let ranking=[];
for(let row of prices){let p=sales.filter(x=>x.status==='成交'&&x.price!=null&&x.currency===row.currency&&x.price_type===row.price_type&&x.attribution===row.attribution).sort((a,b)=>b.price-a.price);let rank=1;for(let j=0;j<p.length;j++){let x=p[j];if(j&&x.price!==p[j-1].price)rank=j+1;let {id,title,currency,price_type,attribution,price,hammer,house,sale_date,lot,source_url}=x;ranking.push({currency,price_type,attribution,rank,title,price,hammer,house,sale_date,lot,id,source_url})}}
stats.with_dimensions=works.filter(x=>x.dimensions).length;
stats.with_creation_date=works.filter(x=>x.date).length;
stats.with_format=works.filter(x=>x.format).length;
stats.component_parents=uniq(parts.map(x=>x.parent_id)).length;
stats.redirects=redirects.length;
stats.taipei_review=Object.fromEntries(group(review,['status']).map(([k,r])=>[k.status,r.length]));stats.review_queue_v3=leads3.length;stats.market_case_studies=history.length;stats.market_component_records=mparts.length;
stats.known_lot_numbers=sales.filter(x=>x.lot).length;
stats.exact_sale_dates=sales.filter(x=>x.sale_date.length===10).length;
stats.city_inferred=sales.filter(x=>x.city_evidence==='推定待核').length;
stats.price_types=Object.fromEntries(group(sales.filter(x=>x.price!=null),['price_type']).map(([k,r])=>[k.price_type,r.length]));
return {stats,locations,countries,cities,currency,prices,years,houses,by_year_price,by_city_market,by_source,ranking}
}
const csv=(rows,fields=Object.keys(rows[0]))=>{if(typeof fields==='string')fields=fields.split(' ');let escape=x=>{let v=String(x??'');if(/^[+=@]/.test(v))v="'"+v;return /[",\r\n]/.test(v)?'"'+v.replaceAll('"','""')+'"':v};return '\uFEFF'+fields.join(',')+'\n'+rows.map(r=>fields.map(k=>escape(r[k])).join(',')).join('\n')+'\n'}
const columns={
  "disputed":"作者存疑或异本待比",
  "credited_to":"馆方著录作者",
  "type":"暂不计入主表的原因",
  "identification":"版本识别",
  "evidence_basis":"证据性质",
  "recommendation":"引用建议",
  "reference_1":"参考一",
  "reference_2":"参考二",
"leaf":"拍品图录序号","seal":"印文线索",
"part_id":"分件编号",
"scope_note":"核对说明",
"old_id":"旧编号",
"active_id":"保留编号",
"previous_source":"旧出处",
"main_source":"主出处",
"associated_id":"对应主表编号",
"year_hint":"年款或年代",
"history":"递藏或出版",
"extra_url":"参照来源",
"object_id":"研究编号",
"former_collection":"历史藏所或藏家",
"place_status":"目前藏地",
"auction_id":"关联拍卖编号",
"material":"材质",
"volume":"著录位置",
"transcription":"异名与争议",
"evidence":"证据类型",
"action":"处理",

  "id": "记录编号",
  "title": "题名",
  "country": "国家或地区",
  "city": "城市",
  "institution": "著录藏所",
  "date": "创作年代",
  "accession": "馆藏号或标识",
  "format": "形制",
  "dimensions": "尺寸",
  "attribution": "作者归属标记",
  "coverage": "收录层次",
  "source_type": "来源类别",
  "source_url": "出处",
  "other_title": "异名或原文",
  "catalogue_ref": "图录位置",
  "candidates": "待比对编号",
  "note": "备注",
  "subject_hint": "题名初筛",
  "image_count": "已存预览数",
  "preview": "预览路径",
  "image_url": "图像链接",
  "creation_date": "创作年代",
  "sale_date": "拍卖日期",
  "house": "拍卖行",
  "sale": "场次",
  "lot": "拍品号",
  "currency": "原币",
  "price": "原币成交记录金额",
  "price_type": "价格口径",
  "low": "估价下限",
  "high": "估价上限",
  "status": "记录状态",
  "city_evidence": "城市依据",
  "year": "年份",
  "hammer": "落槌价",
  "reported_cny": "来源折算人民币",
  "group_id": "关系组",
  "parent_id": "主记录编号",
  "record_id": "关联编号",
  "caption": "图版说明",
  "file": "文件路径",
  "rights": "来源权利说明",
  "source_pixels": "来源尺寸像素",
  "git_blob_sha": "文件Git标识",
  "from_id": "记录甲",
  "to_id": "记录乙",
  "relation": "关系",
  "evidence_url": "证据链接",
  "notes": "说明",
  "records": "条数",
  "vol9": "第九卷",
  "additional": "补充著录",
  "to_compare": "待比对",
  "historical": "历史或权属待核",
  "image_metadata": "待馆核",
  "accession_known": "有馆藏号或标识",
  "with_image": "有图像链接",
  "with_file": "有预览文件",
  "combined": "合创",
  "attributed": "传款",
  "events": "拍卖记录",
  "sold": "成交",
  "priced": "有原币价",
  "reported_cny_only": "仅有人民币折算",
  "unsold": "流拍",
  "withdrawn": "撤拍",
  "undisclosed": "未公开",
  "unverified": "待核",
  "amount_sum": "原币金额合计",
  "median": "原币中位数",
  "high_price": "原币最高价",
  "top_event": "最高价记录编号",
  "top_title": "最高价题名",
  "series": "统计来源",
  "period": "统计期间",
  "scope": "样本范围",
  "offered": "上拍数",
  "amount": "报道金额",
  "chart_url": "原图链接",
  "rank": "组内名次"
}
const render=(D,R,B,A)=>{
let lab={...columns,research_status:'鉴定研究进度',author_refs:'本条作者意见编号',other_refs:'其他研究材料编号',child_refs:'仅属分件的材料编号',dossier:'鉴定档案路径'},files={}
for(let [name,content] of Object.entries(A.out))files['authentication/'+name]=content
function write(path,rows,sort,opts={}){let cols=sort?sort.split(' '):Object.keys(rows[0]);let header=cols.map(k=>opts[k]||lab[k]);if(header.includes(undefined)||new Set(header).size!=cols.length||rows.some(x=>Object.keys(x).some(k=>!cols.includes(k))))throw Error(path);files[path+'.csv']=csv(rows,cols).replace(cols.join(','),header.join(','));}
write('data/works',A.attach(D.works),'id title country city institution accession date format dimensions coverage attribution other_title catalogue_ref candidates source_type source_url note subject_hint image_count preview image_url research_status author_refs other_refs child_refs dossier')
write('data/auctions',A.attach(D.sales),'id title sale_date year house city sale lot currency price price_type hammer low high reported_cny status attribution creation_date format dimensions group_id source_type source_url note city_evidence subject_hint image_count preview image_url research_status author_refs other_refs child_refs dossier')
write('data/images',D.images)
write('data/taipei_review',D.review,null,{status:'复核结论',evidence:'鉴定意见及限制',source_url:'馆方原目'})
write('data/review_queue_v3',D.leads3,null,{city:'文献所涉城市',institution:'文献所涉藏所或出借人',country:'文献所涉国家或地区'})
write('data/relationships',D.links)
write('data/components',A.attach(D.parts,x=>x.part_id))
write('data/redirects',D.redirects)
write('data/market_works',D.history)
write('data/market_components',A.attach(D.mparts,x=>x.object_id+'-'+String(x.leaf).padStart(2,'0')))
write('data/market_benchmarks',B,null,{currency:'报道币种'})
for(let [k,v] of Object.entries({by_institution:'locations',by_country:'countries',by_city:'cities',price_by_basis:'prices',auction_by_currency:'currency',auction_by_year:'years',auction_by_house:'houses',price_by_year:'by_year_price',auction_by_city:'by_city_market',catalogue_sources:'by_source',prices_ranked:'ranking'}))write('stats/'+k,R[v])
for(let [k,v] of Object.entries({works:D.works,auctions:D.sales,images:D.images,components:D.parts,redirects:D.redirects,market_works:D.history,market_components:D.mparts,taipei_review:D.review,review_queue_v3:D.leads3,relationships:D.links,market_benchmarks:B})) files['data/json/'+k+'.json']='[\n'+v.map(x=>JSON.stringify(x)).join(',\n')+'\n]\n'
let {ranking,...summary}=R;files['stats/summary.json']=JSON.stringify({...summary,authentication:A.stats},null,2)+'\n'
return files}
const verification=validate(input)
for(const img of input.images.filter(x=>x.file)){
 const bytes=readFileSync(img.file)
 const actual=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex')
 if(actual!==img.git_blob_sha) throw Error('图版标识不符 '+img.file)
}
const summary=summarize(input)
const A=build(input,JSON.parse(readFileSync('authentication/research.json','utf8')))
const generated=render(input,summary,benchmarks,A)
for(const [path,value] of Object.entries(generated)) {
 if(path.startsWith('data/json/')) continue
 if(process.argv.includes('--write'))writeFileSync(path,value)
 else if (readFileSync(path,'utf8').replaceAll('\r\n','\n')!==value.replaceAll('\r\n','\n'))throw Error('需重建 '+path)
}
console.log({verification,summary:summary.stats,authentication:A.stats})
