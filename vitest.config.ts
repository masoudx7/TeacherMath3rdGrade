import { defineConfig } from 'vitest/config';
import path from 'path';

export default defineConfig({
  test: {
    environment: 'node',
    globals: true,
    include: ['tests/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: [
        'src/utils/safeTutorEngine.ts',
        'src/utils/subscriptionManager.ts',
        'src/utils/mistakeStore.ts',
        'src/utils/mistakeTracker.ts',
        'src/utils/trophyEngine.ts',
        'src/utils/offlineQuestionBank.ts',
        'src/services/questionBankService.ts',
        'src/services/userStore.ts',
      ],
    },
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
});
