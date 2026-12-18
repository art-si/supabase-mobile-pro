import assert from 'node:assert/strict'
import test from 'node:test'
import { selectPackage, packageQueries } from '../workspace-package.mjs'

const plan = {version:1, targets:{android:['mdm','fms','tms-driver'], ios:['platform'], harmony:[]}}
test('packages include only requested full clients and lookup pages for the target', () => {
  assert.deepEqual(selectPackage(plan,'android'), {target:'android', clients:['mdm','tms-driver'], queries:['fms']})
  assert.deepEqual(selectPackage(plan,'ios').clients,['platform'])
  assert.deepEqual(selectPackage(plan,'harmony').clients,[])
  const original=[{code:'fms',features:['expense']},{code:'hr',permission:'hr:view',features:['jobs']}]
  assert.deepEqual(packageQueries(original,['fms']),[original[0],{code:'hr',permission:'hr:view'}])
  assert.ok(original[1].features)
})
test('untrusted plans cannot inject client paths, targets or secrets', () => {
  for(const android of [['../tms'],['note'],['mdm','mdm'],['unknown'],null,'mdm',[{}]]) {
    assert.throws(()=>selectPackage({...plan,targets:{...plan.targets,android}},'android'))
  }
  assert.throws(()=>selectPackage({...plan,key:'credential'},'android'))
  assert.throws(()=>selectPackage(plan,'../pages'))
  assert.throws(()=>selectPackage({...plan,version:0},'ios'))
})
