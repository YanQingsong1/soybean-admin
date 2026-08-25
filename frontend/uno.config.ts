import { defineConfig } from '@unocss/vite';
import transformerDirectives from '@unocss/transformer-directives';
import transformerVariantGroup from '@unocss/transformer-variant-group';
import presetWind3 from '@unocss/preset-wind3';
import type { Theme } from '@unocss/preset-uno';
import { presetSoybeanAdmin } from '@sa/uno-preset';
import { themeVars } from './src/theme/vars';

export default defineConfig<Theme>({
  content: {
    pipeline: {
      exclude: ['node_modules', 'dist']
    }
  },
  theme: {
    ...themeVars,
    fontSize: {
      'icon-xs': '0.875rem',
      'icon-small': '1rem',
      icon: '1.125rem',
      'icon-large': '1.5rem',
      'icon-xl': '2rem'
    }
  },
  shortcuts: {
    'card-wrapper': 'relative rd-24px bg-white/80 backdrop-blur-20px border border-white/60 shadow-sm dark:bg-[rgba(44,44,46,0.7)] dark:border-white/10',
    'glass-card': 'relative rd-24px bg-white/80 backdrop-blur-20px border border-white/60 dark:bg-[rgba(44,44,46,0.7)] dark:border-white/10',
    'btn-primary': 'rd-full bg-[#0071e3] text-white px-6 py-2 font-medium transition-all hover:brightness-110 hover:scale-[1.02] active:scale-[0.98]',
    'btn-secondary': 'rd-full bg-[#E5E5EA] text-[#1d1d1f] px-6 py-2 font-medium transition-all hover:bg-[#d8d8de] hover:scale-[1.02] active:scale-[0.98] dark:bg-white/10 dark:text-white',
    'hairline-b': 'border-b border-black/10 dark:border-white/10',
    'aurora-bg': 'relative isolate flex flex-col'
  },
  transformers: [transformerDirectives(), transformerVariantGroup()],
  presets: [presetWind3({ dark: 'class' }), presetSoybeanAdmin()]
});
