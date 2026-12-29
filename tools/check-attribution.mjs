// 在仓库根目录运行 node tools/check-attribution.mjs
import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
import {build} from './attribution.mjs'

const read=path=>JSON.parse(readFileSync(fileURLToPath(new URL('../'+path,import.meta.url)),'utf8'))
const load=k=>read('data/json/'+k+'.json')
const d={works:load('works'),sales:load('auctions'),parts:load('components'),mparts:load('market_components'),
  links:load('relationships'),leads3:load('review_queue_v3'),history:load('market_works'),review:load('taipei_review')}
const a=read('authentication/research.json')
const {out,objects,stats,attach}=build(d,a)
const row=id=>objects.find(o=>o.id===id)
const authors=id=>row(id).direct.filter(n=>n.axis==='作者')
const ids=id=>authors(id).map(n=>n.id)
for(let s of [stats.works,stats.lots,stats.parts,stats.queue,stats.comparisons]){
  assert.equal(s.records,s.directAuthor+s.childOnly+s.otherOnly+s.none)
}
assert.equal(stats.works.records,d.works.length)
assert.equal(stats.lots.records,d.sales.length)
assert.equal(stats.parts.records,d.parts.length+d.mparts.length+a.additional.length)
assert.equal(objects.length,JSON.parse(out['index.json']).length)
for(const o of objects){
  const [path,anchor]=o.path.split('#')
  assert.ok(out[path.slice('authentication/'.length)].includes('id="'+anchor+'"'),o.id)
}
assert.equal(row('Q004').status,'仅分件有作者意见')
assert.deepEqual(ids('Q034'),[])
assert.ok(ids('Q034-leaf09').includes('A013'))
assert.equal(row('C064').status,'有分歧或改判')
assert.ok(!ids('C064').includes('A084'))
assert.ok(ids('C055').includes('A077')&&!ids('C055').includes('A078'))
assert.ok(ids('D0256').includes('A031')&&ids('D0256').includes('A032'))
assert.ok(!ids('I0024').includes('A031')&&!ids('I0024').includes('A032'))
assert.equal(row('D0256-05').direct.some(n=>n.axis==='作者'),false)
assert.equal(authors('D0268').find(n=>n.id==='A050').speaker,'劳继雄')
assert.ok(!ids('D0268').includes('A051'))
assert.equal(new Set(authors('I0006').filter(n=>['A028','A029'].includes(n.id)).map(n=>n.group)).size,1)
assert.deepEqual(attach(d.works).map(x=>x.attribution),d.works.map(x=>x.attribution))
const bad=(id,patch,reason)=>{
  const changed=a.opinions.map(o=>o.id===id?{...o,...patch}:o)
  assert.throws(()=>build(d,{...a,opinions:changed}),reason)
}
bad('A001',{targets:['missing']},/未知对象/)
bad('A002',{id:'A001'},/意见缺项/)
bad('A003',{refs:['missing']},/文献缺失/)
bad('A078',{axis:'作者',opinion:'肯定',channel:'署名研究'},/不得从书目推定作者/)
bad('A051',{axis:'作者',opinion:'肯定'},/不得从书目推定作者/)
console.log('通过逐件档案、作者范围、同源组及异常输入测试',objects.length)
