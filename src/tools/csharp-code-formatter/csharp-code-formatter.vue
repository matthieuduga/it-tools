<script setup lang="ts">
import type { CSharpAction } from './csharp-code-formatter.service';
import { processCSharp } from './csharp-code-formatter.service';
import { useCopy } from '@/composable/copy';

const { t } = useI18n();

const codeInput = useStorage('csharp-code-formatter--input', '');
const action = useStorage<CSharpAction>('csharp-code-formatter--action', 'beautify');
const removeComments = useStorage('csharp-code-formatter--remove-comments', false);
const removeRegions = useStorage('csharp-code-formatter--remove-regions', false);
const indentSize = useStorage('csharp-code-formatter--indent-size', 4);

const debouncedInput = refDebounced(codeInput, 300);
const result = computed(() => processCSharp(debouncedInput.value, {
  action: action.value,
  removeComments: removeComments.value,
  removeRegions: removeRegions.value,
  indentSize: indentSize.value,
}));
const { copy } = useCopy({ source: result, text: t('tools.csharp-code-formatter.copied') });

const actionOptions = computed<{ label: string; value: CSharpAction }[]>(() => [
  { label: t('tools.csharp-code-formatter.actionBeautify'), value: 'beautify' },
  { label: t('tools.csharp-code-formatter.actionMinify'), value: 'minify' },
  { label: t('tools.csharp-code-formatter.actionNone'), value: 'none' },
]);
const indentOptions = [
  { label: '2', value: 2 },
  { label: '4', value: 4 },
];
</script>

<template>
  <c-card :title="t('tools.csharp-code-formatter.cardTitle')">
    <div flex flex-col gap-4>
      <c-input-text
        v-model:value="codeInput"
        :label="t('tools.csharp-code-formatter.input')"

        rows="10"

        raw-text multiline monospace
        test-id="csharp-input"
      />

      <div>
        <c-buttons-select
          v-model:value="action"
          :label="t('tools.csharp-code-formatter.action')"
          :options="actionOptions"
        />
        <div class="mt-2 text-xs op-60">
          {{ t('tools.csharp-code-formatter.actionHint') }}
        </div>
      </div>

      <div flex flex-wrap gap-6>
        <n-form-item :label="t('tools.csharp-code-formatter.removeComments')" label-placement="left" :show-feedback="false">
          <n-switch v-model:value="removeComments" data-test-id="remove-comments" />
        </n-form-item>
        <n-form-item :label="t('tools.csharp-code-formatter.removeRegions')" label-placement="left" :show-feedback="false">
          <n-switch v-model:value="removeRegions" data-test-id="remove-regions" />
        </n-form-item>
        <c-select
          v-if="action === 'beautify'"
          v-model:value="indentSize"
          :label="t('tools.csharp-code-formatter.indentSize')"
          :options="indentOptions"
          min-w-40
        />
      </div>

      <div>
        <c-input-text
          :value="result"
          :label="t('tools.csharp-code-formatter.output')"
          multiline
          rows="10"
          monospace
          readonly
          test-id="csharp-output"
        />
        <div mt-3 flex justify-center>
          <c-button @click="copy()">
            {{ t('tools.csharp-code-formatter.copy') }}
          </c-button>
        </div>
      </div>
    </div>
  </c-card>
</template>
