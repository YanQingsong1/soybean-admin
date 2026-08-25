<script setup lang="tsx">
import { NAvatar, NButton, NPopconfirm, NTag } from 'naive-ui';
import { enableStatusRecord } from '@/constants/business';
import { deleteUser, fetchGetProvinceList, fetchGetUserList } from '@/service/api';
import { useAppStore } from '@/store/modules/app';
import { useAuthStore } from '@/store/modules/auth';
import { useTable, useTableOperate } from '@/hooks/common/table';
import { $t } from '@/locales';
import { onMounted, ref } from 'vue';
import UserOperateDrawer from './modules/user-operate-drawer.vue';
import UserSearch from './modules/user-search.vue';

const appStore = useAppStore();
const authStore = useAuthStore();

/** 省区 code -> 中文名 */
const provinceNameMap = ref<Map<string, string>>(new Map());

async function loadProvinceDict() {
  const { data, error } = await fetchGetProvinceList();
  if (!error && Array.isArray(data)) {
    const map = new Map<string, string>();
    for (const p of data) if (p.code) map.set(p.code, p.name || p.code);
    provinceNameMap.value = map;
  }
}
onMounted(loadProvinceDict);

/** 把省区编码数组渲染为 tag 列表 */
function renderProvinces(codes: string[]) {
  const list = Array.isArray(codes) ? codes : [];
  if (!list.length) return <span style="color:#8a8a8e">-</span>;
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', justifyContent: 'center' }}>
      {list.map(c => {
        const label = provinceNameMap.value.get(c) || c;
        return <NTag key={c} size="small" bordered type="info">{label}</NTag>;
      })}
    </div>
  );
}

const {
  columns,
  columnChecks,
  data,
  getData,
  getDataByPage,
  loading,
  mobilePagination,
  searchParams,
  resetSearchParams
} = useTable({
  apiFn: fetchGetUserList,
  showTotal: true,
  apiParams: {
    current: 1,
    size: 10,
    status: null,
    username: null,
    nickName: null,
    phoneNumber: null,
    email: null,
    province: null
  },
  columns: () => [
    {
      type: 'selection',
      align: 'center',
      width: 48
    },
    {
      key: 'index',
      title: $t('common.index'),
      align: 'center',
      width: 64
    },
    {
      key: 'username',
      title: $t('page.manage.user.userName'),
      align: 'center',
      minWidth: 100
    },
    {
      key: 'avatar',
      title: $t('page.manage.user.avatar'),
      align: 'center',
      width: 80,
      render: row => (row.avatar ? <NAvatar round src={row.avatar} /> : <NAvatar round>{row.nickName?.slice(0, 1) || row.username?.slice(0, 1) || 'U'}</NAvatar>)
    },
    {
      key: 'nickName',
      title: $t('page.manage.user.nickName'),
      align: 'center',
      minWidth: 100
    },
    {
      key: 'provinces',
      title: '省区权限',
      align: 'center',
      minWidth: 220,
      render: row => renderProvinces(row.provinces)
    },
    {
      key: 'roles',
      title: '角色',
      align: 'center',
      minWidth: 160,
      render: row => {
        const roles = row.roles;
        if (!roles || roles.length === 0) return <span style="color:#8a8a8e">-</span>;
        return (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', justifyContent: 'center' }}>
            {roles.map((r: { id: string; name: string; code: string }) => (
              <NTag key={r.id} size="small" bordered type="warning">{r.name} ({r.code})</NTag>
            ))}
          </div>
        );
      }
    },
    {
      key: 'activeProvince',
      title: '激活省区',
      align: 'center',
      width: 110,
      render: row => {
        const p = row.activeProvince || row.province;
        const label = p ? (provinceNameMap.value.get(p) || p) : '-';
        return <NTag size="small" type="success" bordered>{label}</NTag>;
      }
    },
    {
      key: 'phoneNumber',
      title: $t('page.manage.user.phone'),
      align: 'center',
      minWidth: 120
    },
    {
      key: 'email',
      title: $t('page.manage.user.email'),
      align: 'center',
      minWidth: 160
    },
    {
      key: 'status',
      title: $t('common.status'),
      align: 'center',
      width: 90,
      render: row => {
        if (row.status == null) {
          return '-';
        }
        const tagMap: Record<Api.Common.EnableStatus, NaiveUI.ThemeColor> = {
          ENABLED: 'success',
          DISABLED: 'warning'
        };
        const label = $t(enableStatusRecord[row.status] || row.status);
        return <NTag size="small" type={tagMap[row.status] || 'default'} bordered>{label}</NTag>;
      }
    },
    {
      key: 'createdAt',
      title: $t('page.manage.user.createTime'),
      align: 'center',
      width: 160
    },
    {
      key: 'handle',
      title: $t('common.operate'),
      align: 'center',
      width: 160,
      fixed: 'right',
      render: row => (
        <div style={{ display: 'flex', gap: '8px', justifyContent: 'center' }}>
          <NButton size="small" type="primary" quaternary onClick={() => handleEdit(row.id)}>{$t('common.edit')}</NButton>
          <NPopconfirm onPositiveClick={() => handleDelete(row)}>
            {{
              trigger: () => <NButton size="small" type="error" quaternary>{$t('common.delete')}</NButton>,
              default: () => $t('common.confirmDelete')
            }}
          </NPopconfirm>
        </div>
      )
    }
  ]
});

const { checkedRowKeys, drawerVisible, operateType, editingData, handleAdd, handleEdit, handleDelete, handleBatchDelete } = useTableOperate(data);

/**
 * 抽屉保存成功后的回调：
 * 1. 刷新用户管理列表；
 * 2. 如果编辑/新增的正好是当前登录账号自己（用户 ID 匹配），也立即再拉一次 getUserInfo，
 *    让 Header 里的省区下拉马上看到新分配的省区，不需要用户退出重登或刷新页面。
 */
async function onDrawerSubmitted() {
  await getDataByPage();
  const currentUserId = authStore.userInfo?.userId;
  const editingUserId = (editingData.value as any)?.id;
  const isSelf = currentUserId && editingUserId && currentUserId === editingUserId;
  // 新增用户时，若用户马上会用该账号登录，走 header 的 localStorage / getUserInfo 初始化即可；
  // 这里只处理"管理员给自己加了省区"的场景。
  if (isSelf) {
    try {
      await authStore.getUserInfo();
    } catch (e) {
      // 忽略：下拉在展开时会再兜底调用一次
    }
  }
}
</script>

<template>
  <div class="min-h-500px flex-col-stretch gap-16px overflow-hidden lt-sm:overflow-auto">
    <UserSearch v-model:model="searchParams" @reset="resetSearchParams" @search="getDataByPage" />
    <NCard :title="$t('page.manage.user.title')" :bordered="false" size="small" class="sm:flex-1-hidden card-wrapper">
      <template #header-extra>
        <TableHeaderOperation
          v-model:columns="columnChecks"
          :disabled-delete="checkedRowKeys.length === 0"
          :loading="loading"
          @add="handleAdd"
          @delete="handleBatchDelete"
          @refresh="getData"
        />
      </template>
      <NDataTable
        v-model:checked-row-keys="checkedRowKeys"
        :columns="columns"
        :data="data"
        size="small"
        :flex-height="!appStore.isMobile"
        :scroll-x="1200"
        :loading="loading"
        remote
        :row-key="row => row.id"
        :pagination="mobilePagination"
        class="sm:h-full"
      />
      <UserOperateDrawer
        v-model:visible="drawerVisible"
        :operate-type="operateType"
        :row-data="editingData"
        @submitted="onDrawerSubmitted"
      />
    </NCard>
  </div>
</template>

<style scoped></style>
