<script setup lang="ts">
import { useAppStore } from '@/store/modules/app';
import { $t } from '@/locales';
import HeaderBanner from './modules/header-banner.vue';
import CardData from './modules/card-data.vue';
import LineChart from './modules/line-chart.vue';
import PieChart from './modules/pie-chart.vue';
import ProjectNews from './modules/project-news.vue';
import CreativityBanner from './modules/creativity-banner.vue';

const appStore = useAppStore();
</script>

<template>
  <div class="bento-grid" :class="{ 'bento-grid--mobile': appStore.isMobile }">
    <div class="glass-card p-16px text-sm text-[#86868b] fade-in-up" style="grid-column: span 12">
      {{ $t('page.home.branchDesc') }}
    </div>

    <div class="fade-in-up" style="grid-column: span 12; --delay: 0.05s">
      <HeaderBanner />
    </div>

    <div class="fade-in-up" style="grid-column: span 12; --delay: 0.1s">
      <CardData />
    </div>

    <div class="fade-in-up bento-span-8" style="--delay: 0.15s">
      <NCard :bordered="false" class="card-wrapper h-full">
        <LineChart />
      </NCard>
    </div>
    <div class="fade-in-up bento-span-4" style="--delay: 0.2s">
      <NCard :bordered="false" class="card-wrapper h-full">
        <PieChart />
      </NCard>
    </div>

    <div class="fade-in-up bento-span-8" style="--delay: 0.25s">
      <ProjectNews />
    </div>
    <div class="fade-in-up bento-span-4" style="--delay: 0.3s">
      <CreativityBanner />
    </div>
  </div>
</template>

<style scoped>
.bento-grid {
  display: grid;
  grid-template-columns: repeat(12, 1fr);
  gap: 24px;
  width: 100%;
}

.bento-grid--mobile {
  grid-template-columns: 1fr;
  gap: 16px;
}

.bento-grid--mobile .bento-span-8,
.bento-grid--mobile .bento-span-4 {
  grid-column: span 1 !important;
}

@media (max-width: 768px) {
  .bento-span-8,
  .bento-span-4 {
    grid-column: span 12;
  }
}

.bento-span-8 {
  grid-column: span 8;
}

.bento-span-4 {
  grid-column: span 4;
}
</style>
