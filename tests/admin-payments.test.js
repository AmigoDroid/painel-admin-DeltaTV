import test from 'node:test';
import assert from 'node:assert/strict';
import {adminPageAllowed} from '../shared/permissions.js';
test('todo Admin paga a DeltaTV; só o superadmin vê os pagamentos de todos',()=>{
  const admin={id:'1',role:'admin',delegatedPermissions:[]},root={id:'2',role:'superadmin'},support={id:'3',role:'support'};
  assert.deepEqual([admin,root,support].map(u=>adminPageAllowed('pagar-deltatv',u)),[true,false,false]);
  assert.deepEqual([admin,root,support].map(u=>adminPageAllowed('admin-payments',u)),[false,true,false]);
  assert.deepEqual([admin,root,support].map(u=>adminPageAllowed('minhas-vendas',u)),[true,false,false]);
  assert.deepEqual([admin,root,support].map(u=>adminPageAllowed('balanco',u)),[true,true,false]);
  assert.deepEqual([admin,root,support].map(u=>adminPageAllowed('admin-sales',u)),[false,true,false]);
});
