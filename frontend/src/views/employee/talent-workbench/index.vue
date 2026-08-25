<script setup lang="ts">
import { NTabs, NTabPane } from 'naive-ui';
import TrainingTab from './modules/TrainingTab.vue';
import EliminationTab from './modules/EliminationTab.vue';
</script>

<template>
  <div class="fade-in-up p-16px">
    <NTabs type="line" animated>
      <NTabPane name="training" tab="育">
        <TrainingTab />
      </NTabPane>
      <NTabPane name="elimination" tab="汰">
        <EliminationTab />
      </NTabPane>
    </NTabs>
  </div>
</template>
