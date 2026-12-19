import {it, describe, expect} from 'vitest'
import { walkUrl } from '../src/core/share'
import { plan } from '../src/core/planner/plan'
import { toRequest,initialForm } from '../src/ui/planningState'
import { readWalk,restoreSession,writeWalk, WALK_KEY, type WalkSession } from '../src/storage/walkSession'
import {fixture,ist} from './helpers'

const now=ist('2026-10-05','10:00')
function sample(): WalkSession {
  const ds=fixture()
  const choice=plan(ds,toRequest(initialForm(ds)),now).plans[0]
  return {plan:choice,startName:ds.starts[0].name,startedAtMs:now.getTime(),adjustSec:0}
}
function store(){
  const data=new Map<string,string>()
  return {
    getItem:(key:string)=>data.get(key)??null,
    setItem:(key:string,value:string)=>{data.set(key,value)},
    removeItem:(key:string)=>{data.delete(key)},
  }
}

describe('active walk recovery',()=>{
  it('reads legacy full plans, only writes timer fields, and explicitly ends the walk',()=>{
    const data=sample()
    const tab=store()
    const restored=restoreSession(JSON.stringify(data),now.getTime())
    expect(restored?.plan.id).toEqual(data.plan.id)
    expect(restored?.plan.startNodeId).toBe(fixture().starts[0].nodeId)
    expect(writeWalk(data,tab)).toBe(true)
    const raw=tab.getItem(WALK_KEY)!
    expect(raw).not.toContain('edgeIds')
    expect(raw).not.toContain('spendHighInr')
    expect(readWalk(tab,now.getTime())).toMatchObject({session:restored,ignored:false,unavailable:false})
    expect(writeWalk(null,tab)).toBe(true)
    expect(tab.getItem(WALK_KEY)).toBeNull()
  })

  it('stores the provider ID and time without a listing title or price',()=>{
    const original=sample()
    const plan={...original.plan,name:'Walk to Test Cafe',visits:[
      {name:'Test Cafe',placeId:'g_ABC',arriveOffsetSec:60,dwellSec:60,price:135},
    ]}
    const tab=store()
    expect(writeWalk({...original,plan},tab)).toBe(true)
    const raw=tab.getItem(WALK_KEY)!
    expect(raw).toContain('g_ABC')
    expect(raw).not.toContain('Test Cafe')
    expect(raw).not.toContain('price')
    expect(restoreSession(raw,now.getTime())?.plan.visits[0].name).toBe('Stop 1')
  })

  it.each([
    {startedAtMs:now.getTime()+1000},
    {startedAtMs:now.getTime()-6*3600_000},
    {finishedAtMs:now.getTime()-1000},
    {adjustSec:1e20},
    {legFloor:-1}, {legFloor:2.5},{legFloor:28}, {datasetVersion:[]}, {startName:{}},
  ])('rejects impossible state %j',patch=>{
    expect(restoreSession(JSON.stringify({...sample(),...patch}),now.getTime())).toBeNull()
  })

  it.each([
    {startNodeId:[]}, {visits:[null]}, {visits:[{}]}, {visits:Array(7).fill({})},
    {id:'g:a....'}, {name:{}}, {bufferSec:50000}, {totalSec:-10}, {availableSec:0},
    {visits:[{name:'stop',placeId:'id',dwellSec:10,arriveOffsetSec:-2}]},
    {visits:[{name:'stop',placeId:'id',dwellSec:8000,arriveOffsetSec:60}]},
    {visits:[{name:'one',placeId:'a',dwellSec:40,arriveOffsetSec:60},{name:'two',placeId:'b',dwellSec:40,arriveOffsetSec:70}]},
  ])('rejects a damaged plan %j without overwriting it',patch=>{
    const original=sample()
    const raw=JSON.stringify({...original,plan:{...original.plan,...patch}})
    const tab=store()
    tab.setItem(WALK_KEY,raw)
    expect(readWalk(tab,now.getTime())).toMatchObject({session:null,ignored:true})
    expect(tab.getItem(WALK_KEY)).toBe(raw)
  })

  it('handles malformed, oversized, or inaccessible storage',()=>{
    expect(restoreSession('{',now.getTime())).toBeNull()
    expect(restoreSession('x'.repeat(200000),now.getTime())).toBeNull()
    const denied=()=>{throw Error('Blocked')}
    const tab={getItem:denied,setItem:denied,removeItem:denied}
    expect(readWalk(tab).unavailable).toBe(true)
    expect(writeWalk(sample(),tab)).toBe(false)
    expect(writeWalk(null,tab)).toBe(false)
    expect(readWalk(null).unavailable).toBe(true)
    expect(writeWalk(sample(),null)).toBe(false)
  })
})

it('shares only the base path, dataset and route fragment',()=>{
  const url=new URL('https://example.test/campus-loops/?invite=private&data=fixture&color=red')
  expect(walkUrl(url,'#walk')).toBe('https://example.test/campus-loops/?data=fixture#walk')
  url.search='?invite=private'
  expect(walkUrl(url,'#walk')).toBe('https://example.test/campus-loops/#walk')
})
