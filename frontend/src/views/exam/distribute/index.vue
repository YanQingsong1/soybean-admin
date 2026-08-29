<script setup lang="ts">
import { ref, computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { NMessageProvider, NInput, NButton } from 'naive-ui';
import { verifyDistribute } from '@/service/api/assessment';

defineOptions({ name: 'ExamDistribute' });

const route = useRoute();
const router = useRouter();

const token = computed(() => String(route.query.token || ''));
const name = ref('');
const employeeId = ref('');
const verifying = ref(false);
const errorMsg = ref('');

async function handleVerify() {
  errorMsg.value = '';
  if (!token.value) {
    errorMsg.value = '考试链接缺少 token，请联系管理员';
    return;
  }
  if (!name.value.trim() || !employeeId.value.trim()) {
    errorMsg.value = '请输入姓名和工号';
    return;
  }
  verifying.value = true;
  const res = await verifyDistribute({
    token: token.value,
    name: name.value.trim(),
    employeeId: employeeId.value.trim()
  });
  verifying.value = false;
  if (res.error) {
    errorMsg.value = res.response?.data?.message || '验证失败，请确认姓名与工号';
    return;
  }
  const data = (res.data as any) as Api.Assessment.VerifyDistributeResult;
  if (data?.ok === false) {
    errorMsg.value = data.message || '验证失败';
    return;
  }
  if (data?.examToken) {
    // 验证通过，跳转到考试房间，复用 exam/room 的答题/交卷逻辑
    router.replace({ name: 'exam_room', query: { token: data.examToken } });
  }
}
</script>

<template>
  <NMessageProvider>
    <div class="distribute-page">
      <div class="verify-wrap">
        <div class="verify-hero">
          <div class="hero-icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <polyline points="14 2 14 8 20 8" />
              <path d="M9 15l2 2 4-4" />
            </svg>
          </div>
          <h1 class="hero-title">在线考试</h1>
          <p class="hero-sub">请确认身份后开始答题</p>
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
            确认并开始考试
          </NButton>

          <div v-if="errorMsg" class="verify-error">{{ errorMsg }}</div>
        </div>

        <div class="verify-foot">仅限本人参加，提交后自动计入发展档案</div>
      </div>
    </div>
  </NMessageProvider>
</template>

<style scoped lang="scss">
.distribute-page {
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
  background: linear-gradient(135deg, #7c3aed 0%, #a855f7 100%);
  display: flex;
  align-items: center;
  justify-content: center;
  color: #fff;
  box-shadow: 0 8px 24px rgba(124, 58, 237, 0.3);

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

@media (min-width: 640px) {
  .verify-wrap {
    padding-top: 64px;
  }
}
</style>
