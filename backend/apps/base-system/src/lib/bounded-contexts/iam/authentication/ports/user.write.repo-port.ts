import { User } from '../domain/user';

export interface UserWriteRepoPort {
  deleteUserRoleByRoleId(roleId: string): Promise<void>;

  deleteUserRoleByDomain(domain: string): Promise<void>;

  deleteUserRoleByUserId(userId: string): Promise<void>;

  deleteById(id: string): Promise<void>;

  save(role: User): Promise<void>;

  update(role: User): Promise<void>;

  /**
   * 给用户分配省区权限（多对多 sys_user_province）：
   *  - 先删后重建的事务方式
   *  - provinces 为空数组时，不做任何变更（update handler 里"未传表示不变"用）
   */
  assignProvinces(userId: string, provinces: string[]): Promise<void>;

  /**
   * 给用户分配角色（多对多 sys_user_role）：
   *  - 先删后重建的事务方式
   */
  assignRoles(userId: string, roleIds: string[]): Promise<void>;
}

