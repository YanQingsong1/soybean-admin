<script setup lang="ts">
import { ref } from 'vue';
import { NMessageProvider, NDialogProvider, NInput, NButton, NSpin } from 'naive-ui';
import { fetchVerifyProfile, fetchCollectDetail } from '@/service/api/development-profile-collect';
import CollectDetail from './modules/collect-detail.vue';

defineOptions({ name: 'DevelopmentProfileCollect' });

// 步骤：verify 确认身份 / detail 详情
const step = ref<'verify' | 'detail'>('verify');
const verifying = ref(false);
const loadingDetail = ref(false);
const errorMsg = ref('');

// 确认表单
const name = ref('');
const employeeId = ref('');

// 详情数据
const profile = ref<Api.DevelopmentProfile.Entry | null>(null);
const nodes = ref<Api.DevelopmentProfile.Node.Entry[]>([]);

async function handleVerify() {
  errorMsg.value = '';
  if (!name.value.trim() || !employeeId.value.trim()) {
    errorMsg.value = '请输入姓名和工号';
    return;
  }
  verifying.value = true;
  const { error, data } = await fetchVerifyProfile(name.value.trim(), employeeId.value.trim());
  verifying.value = false;
  if (error) {
    errorMsg.value = error.response?.data?.message || '未找到匹配的档案，请确认姓名与工号';
    return;
  }
  if (data) {
    await loadDetail(data.id);
  }
}

async function loadDetail(profileId: number) {
  loadingDetail.value = true;
  const { error, data } = await fetchCollectDetail(profileId);
  loadingDetail.value = false;
  if (error) {
    errorMsg.value = error.response?.data?.message || '加载档案失败';
    return;
  }
  if (data) {
    profile.value = data.profile;
    nodes.value = data.nodes || [];
    step.value = 'detail';
  }
}

function backToVerify() {
  step.value = 'verify';
  profile.value = null;
  nodes.value = [];
  errorMsg.value = '';
}
</script>

<template>
  <div class="collect-page">
    <NMessageProvider>
      <NDialogProvider>
        <!-- 确认身份页 -->
        <div v-if="step === 'verify'" class="verify-wrap">
        <div class="verify-hero">
          <div class="hero-icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
              <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
              <circle cx="9" cy="7" r="4" />
              <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
              <path d="M16 3.13a4 4 0 0 1 0 7.75" />
            </svg>
          </div>
          <h1 class="hero-title">新锐生发展档案</h1>
          <p class="hero-sub">信息收集</p>
        </div>

        <div class="verify-card">
          <div class="verify-hint">请输入您的姓名和工号以确认身份</div>

          <div class="verify-field">
            <label class="field-label">姓名</label>
            <NInput
              v-model:value="name"
              placeholder="请输入姓名"
              size="large"
              clearable
              @keyup.enter="handleVerify"
            />
          </div>

          <div class="verify-field">
            <label class="field-label">工号</label>
            <NInput
              v-model:value="employeeId"
              placeholder="请输入工号"
              size="large"
              clearable
              @keyup.enter="handleVerify"
            />
          </div>

          <NButton
            type="primary"
            size="large"
            block
            :loading="verifying"
            class="verify-btn"
            @click="handleVerify"
          >
            确认信息
          </NButton>

          <div v-if="errorMsg" class="verify-error">{{ errorMsg }}</div>
        </div>

        <div class="verify-foot">仅限新锐生本人填写</div>
      </div>

      <!-- 详情页 -->
      <NSpin v-else-if="loadingDetail" class="loading-spin" />
      <CollectDetail
        v-else-if="profile"
        :profile="profile"
        :nodes="nodes"
        @back="backToVerify"
      />
      </NDialogProvider>
    </NMessageProvider>
  </div>
</template>

<style scoped lang="scss">
.collect-page {
  height: 100%;
  background: linear-gradient(180deg, #eef4ff 0%, #f5f7fa 320px);
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
}

.verify-wrap {
  min-height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 48px 20px 24px;
}

.verify-hero {
  text-align: center;
  margin-bottom: 32px;
}

.hero-icon {
  width: 72px;
  height: 72px;
  margin: 0 auto 16px;
  border-radius: 20px;
  background: linear-gradient(135deg, #1e40af 0%, #3b82f6 100%);
  display: flex;
  align-items: center;
  justify-content: center;
  color: #fff;
  box-shadow: 0 8px 24px rgba(30, 64, 175, 0.3);

  svg {
    width: 38px;
    height: 38px;
  }
}

.hero-title {
  font-size: 22px;
  font-weight: 700;
  color: #1a2332;
  margin: 0 0 4px;
}

.hero-sub {
  font-size: 14px;
  color: #64748b;
  margin: 0;
}

.verify-card {
  width: 100%;
  max-width: 420px;
  background: #fff;
  border-radius: 16px;
  padding: 24px 20px;
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.06);
}

.verify-hint {
  font-size: 14px;
  color: #64748b;
  margin-bottom: 18px;
  text-align: center;
}

.verify-field {
  margin-bottom: 16px;
}

.field-label {
  display: block;
  font-size: 13px;
  color: #475569;
  margin-bottom: 6px;
  font-weight: 500;
}

.verify-btn {
  margin-top: 8px;
  border-radius: 10px;
  font-weight: 600;
}

.verify-error {
  margin-top: 12px;
  padding: 8px 12px;
  background: #fef2f2;
  border: 1px solid #fecaca;
  border-radius: 8px;
  color: #dc2626;
  font-size: 13px;
  text-align: center;
}

.verify-foot {
  margin-top: 24px;
  font-size: 12px;
  color: #cbd5e1;
}

.loading-spin {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 60vh;
}

@media (min-width: 640px) {
  .verify-wrap {
    padding-top: 64px;
  }
}
</style>
