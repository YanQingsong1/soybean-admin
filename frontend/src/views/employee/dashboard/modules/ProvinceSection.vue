<script setup lang="ts">
import ProvinceCard from './ProvinceCard.vue';
import { NGrid, NGridItem } from 'naive-ui';

interface CardData {
  completion: number;
  target: number;
  basic: number;
  numerator?: number;
  denominator?: number;
  supervisors?: number;
  managers?: number;
  color: string;
}

interface Props {
  title: string;
  items: {
    all: CardData;
    network: CardData;
    operation: CardData;
  };
  tooltips?: {
    all?: string;
    network?: string;
    operation?: string;
  };
  isReserveTeam?: boolean;
}

defineProps<Props>();
</script>

<template>
  <div class="province-section">
    <h3 class="section-subtitle">{{ title }}</h3>
    <NGrid cols="3" x-gap="16" y-gap="16" responsive="screen">
      <NGridItem>
        <ProvinceCard
          title="所有"
          :tooltip="tooltips?.all || ''"
          :data="items.all"
          :is-reserve-team="isReserveTeam"
        />
      </NGridItem>
      <NGridItem>
        <ProvinceCard
          title="网管"
          :tooltip="tooltips?.network || ''"
          :data="items.network"
          :is-reserve-team="isReserveTeam"
        />
      </NGridItem>
      <NGridItem>
        <ProvinceCard
          title="营运"
          :tooltip="tooltips?.operation || ''"
          :data="items.operation"
          :is-reserve-team="isReserveTeam"
        />
      </NGridItem>
    </NGrid>
  </div>
</template>

<style scoped>
.province-section {
  margin-bottom: 32px;
}

.section-subtitle {
  font-size: 18px;
  font-weight: 600;
  color: #1d1d1f;
  margin-bottom: 18px;
  padding-left: 8px;
  border-left: 4px solid #0071e3;
}
:global(html.dark) .section-subtitle {
  color: #fff;
}
</style>
