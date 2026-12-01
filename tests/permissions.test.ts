import { describe, expect, it } from 'vitest';
import { EXTRA_PERMISSIONS, assignableRoles, hasPermission, validPermissions, type AccessRole } from '@/lib/auth/permissions';
import { validateRole, validateUser, managementError } from '@/lib/admin/validation';

const role: AccessRole = {id:'40000000-0000-0000-0000-000000000001',name:'Manager',description:'',is_admin:false,all_locations:false,permissions:[],version:1};
const user = { id:'20000000-0000-0000-0000-000000000001',name:'Test',roleId:role.id,active:true,locationIds:[],version:1,reason:'Testwijziging' };
describe('permission decisions',()=>{
  it('does not grant permissions by a role name',()=>{
    expect(hasPermission(role,'cash.open')).toBe(false);
    expect(hasPermission({...role,permissions:['cash.open']},'cash.open')).toBe(true);
    expect(hasPermission({...role,is_admin:true},'cash.open')).toBe(true);
  });
  it('rejects unknown permission keys and missing module dependencies',()=>{
    expect(validPermissions(['users.manage'])).toBe(false);
    expect(validPermissions(['cash.review'])).toBe(false);
    expect(validPermissions(['cash.open','cash.review'])).toBe(true);
    expect(validPermissions([])).toBe(true);
  });
  it('validates user identifiers, reason and version before database access',()=>{
    expect(validateUser(user)).toBe(true);
    expect(validateUser({...user,reason:' '})).toBe(false);
    expect(validateUser({...user,version:-1})).toBe(false);
    expect(validateUser({...user,locationIds:['foreign']})).toBe(false);
  });
  it('validates role permissions and names',()=>{
    const change={id:role.id,name:'Avondteam',description:'',isAdmin:false,allLocations:false,permissions:['cash.open'],version:1,reason:'Nieuwe rol'};
    expect(validateRole(change)).toBe(true);
    expect(validateRole({...change,permissions:['unknown']})).toBe(false);
    expect(validateRole({...change,name:' '})).toBe(false);
  });
  it('gives actionable messages without echoing raw SQL errors',()=>{
    expect(managementError({code:'PT409'})).toContain('ander apparaat');
    expect(managementError({message:'LAST_ADMIN'})).toContain('minimaal één');
    expect(managementError({message:'raw sensitive SQL'})).not.toContain('raw sensitive SQL');
  });
});

describe('roles someone may give to a new account', () => {
  const base: AccessRole = { id: '', name: '', description: '', is_admin: false, all_locations: false, permissions: [], version: 1 };
  const boss: AccessRole = { ...base, id: 'boss', permissions: ['cash.open', 'cash.submit', 'cash.read_own', 'cash.read_all', 'cash.review', 'users.create'] };
  const employee = { ...base, id: 'employee', permissions: ['cash.open', 'cash.submit', 'cash.read_own'] };
  const kassa = { ...base, id: 'kassa', permissions: ['cash.open', 'cash.submit', 'cash.read_own', 'cash.shared_account'] };
  const manager = { ...base, id: 'manager', all_locations: true, permissions: ['cash.open', 'cash.reopen'] };
  const admin = { ...base, id: 'admin', is_admin: true };
  const roles = [employee, kassa, manager, admin];
  it('offers only non-admin roles within the creator’s own rights', () => {
    expect(assignableRoles(boss, roles).map((r) => r.id)).toEqual(['employee', 'kassa']);
    expect(assignableRoles({ ...boss, all_locations: true, permissions: [...boss.permissions, 'cash.reopen'] }, roles).map((r) => r.id)).toEqual(['employee', 'kassa', 'manager']);
  });
  it('offers nothing without the permission and everything to administrators', () => {
    expect(assignableRoles(employee, roles)).toEqual([]);
    expect(assignableRoles(admin, roles)).toHaveLength(4);
  });
  it('never offers users.create as a personal extra permission', () => {
    expect(EXTRA_PERMISSIONS.some((p) => (p.key as string) === 'users.create')).toBe(false);
    expect(validPermissions(['users.create'])).toBe(true);
  });
});
