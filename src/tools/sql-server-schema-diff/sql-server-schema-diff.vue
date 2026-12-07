<script setup lang="ts">
import type { ColumnProperty } from './sql-server-schema-diff.service';
import { compareSchemas, parseSqlServerSchema } from './sql-server-schema-diff.service';

const { t } = useI18n();

const scriptA = useStorage('sql-server-schema-diff--script-a', '');
const scriptB = useStorage('sql-server-schema-diff--script-b', '');
const debouncedA = refDebounced(scriptA, 300);
const debouncedB = refDebounced(scriptB, 300);

const parsedA = computed(() => parseSqlServerSchema(debouncedA.value));
const parsedB = computed(() => parseSqlServerSchema(debouncedB.value));
const comparison = computed(() => compareSchemas(parsedA.value, parsedB.value));
const hasInput = computed(() => scriptA.value.trim() !== '' || scriptB.value.trim() !== '');
const tablesWithDifferences = computed(() => comparison.value.tables.filter(table => table.differenceCount > 0));

function propertyLabel(property: ColumnProperty): string {
  return t(`tools.sql-server-schema-diff.properties.${property}`);
}
</script>

<template>
  <c-card :title="t('tools.sql-server-schema-diff.compareTitle')">
    <div class="grid grid-cols-1 gap-5 lg:grid-cols-2">
      <div>
        <c-input-text
          v-model:value="scriptA"
          :label="t('tools.sql-server-schema-diff.scriptA')"

          rows="8"

          raw-text multiline monospace
          test-id="script-a"
        />
        <div class="mt-1 text-xs op-60">
          {{ t('tools.sql-server-schema-diff.scriptAHint') }}
        </div>
        <n-alert v-if="scriptA.trim() && parsedA.tables.length === 0" class="mt-2" type="warning">
          {{ t('tools.sql-server-schema-diff.noTablesFound') }}
        </n-alert>
      </div>

      <div>
        <c-input-text
          v-model:value="scriptB"
          :label="t('tools.sql-server-schema-diff.scriptB')"
          multiline
          rows="8"
          monospace
          raw-text
          test-id="script-b"
        />
        <div class="mt-1 text-xs op-60">
          {{ t('tools.sql-server-schema-diff.scriptBHint') }}
        </div>
        <n-alert v-if="scriptB.trim() && parsedB.tables.length === 0" class="mt-2" type="warning">
          {{ t('tools.sql-server-schema-diff.noTablesFound') }}
        </n-alert>
      </div>

      <div class="flex flex-col gap-5 lg:col-span-2">
        <template v-if="hasInput">
          <n-alert v-if="comparison.differenceCount === 0" type="success">
            {{ t('tools.sql-server-schema-diff.noDifferences') }}
          </n-alert>
          <n-alert v-else type="info">
            {{ t('tools.sql-server-schema-diff.summary', { tables: comparison.tableCount, differences: comparison.differenceCount }) }}
          </n-alert>

          <n-alert v-if="comparison.tablesOnlyInA.length" type="warning">
            <div font-bold>
              {{ t('tools.sql-server-schema-diff.tablesOnlyInA') }}
            </div>
            <div v-for="table in comparison.tablesOnlyInA" :key="table.name" class="text-sm font-mono">
              − {{ table.name }}
            </div>
          </n-alert>

          <n-alert v-if="comparison.tablesOnlyInB.length" type="warning">
            <div font-bold>
              {{ t('tools.sql-server-schema-diff.tablesOnlyInB') }}
            </div>
            <div v-for="table in comparison.tablesOnlyInB" :key="table.name" class="text-sm font-mono">
              + {{ table.name }}
            </div>
          </n-alert>

          <n-collapse v-if="tablesWithDifferences.length">
            <n-collapse-item
              v-for="table in tablesWithDifferences"
              :key="table.name"
              :title="`${table.name} (${table.differenceCount})`"
            >
              <div flex flex-col gap-4>
                <section v-if="table.columnsOnlyInA.length || table.columnsOnlyInB.length">
                  <div font-bold>
                    {{ t('tools.sql-server-schema-diff.columns') }}
                  </div>
                  <div v-for="column in table.columnsOnlyInA" :key="column.name" class="text-sm text-red-500">
                    − {{ column.name }} <span class="op-70">{{ column.type }}</span>
                  </div>
                  <div v-for="column in table.columnsOnlyInB" :key="column.name" class="text-sm text-green-600">
                    + {{ column.name }} <span class="op-70">{{ column.type }}</span>
                  </div>
                </section>

                <section v-if="table.changedColumns.length">
                  <div font-bold>
                    {{ t('tools.sql-server-schema-diff.changedColumns') }}
                  </div>
                  <div v-for="column in table.changedColumns" :key="column.name">
                    <div class="font-medium font-mono">
                      {{ column.name }}
                    </div>
                    <div
                      v-for="change in column.changes"
                      :key="change.property"
                      class="ml-4 flex gap-2 text-sm"
                    >
                      <span class="w-40 shrink-0 op-60">{{ propertyLabel(change.property) }}</span>
                      <span class="break-all text-red-500">{{ change.valueA || '∅' }}</span>
                      <span>→</span>
                      <span class="break-all text-green-600">{{ change.valueB || '∅' }}</span>
                    </div>
                  </div>
                </section>

                <section v-if="table.constraints.length">
                  <div font-bold>
                    {{ t('tools.sql-server-schema-diff.constraints') }}
                  </div>
                  <div v-for="diff in table.constraints" :key="diff.key" class="text-sm">
                    <template v-if="!diff.b">
                      <span class="text-red-500">− {{ diff.a?.name }}</span>
                      <span class="font-mono op-70"> {{ diff.a?.definition }}</span>
                    </template>
                    <template v-else-if="!diff.a">
                      <span class="text-green-600">+ {{ diff.b?.name }}</span>
                      <span class="font-mono op-70"> {{ diff.b?.definition }}</span>
                    </template>
                    <template v-else>
                      <span class="font-medium">{{ diff.name }}</span>
                      <div class="ml-4">
                        <span class="break-all text-red-500 font-mono">{{ diff.a?.definition }}</span>
                        →
                        <span class="break-all text-green-600 font-mono">{{ diff.b?.definition }}</span>
                      </div>
                    </template>
                  </div>
                </section>

                <section v-if="table.indexes.length">
                  <div font-bold>
                    {{ t('tools.sql-server-schema-diff.indexes') }}
                  </div>
                  <div v-for="diff in table.indexes" :key="diff.key" class="text-sm">
                    <template v-if="!diff.b">
                      <span class="text-red-500">− {{ diff.a?.name }}</span>
                      <span class="font-mono op-70"> {{ diff.a?.definition }}</span>
                    </template>
                    <template v-else-if="!diff.a">
                      <span class="text-green-600">+ {{ diff.b?.name }}</span>
                      <span class="font-mono op-70"> {{ diff.b?.definition }}</span>
                    </template>
                    <template v-else>
                      <span class="font-medium">{{ diff.name }}</span>
                      <div class="ml-4">
                        <span class="break-all text-red-500 font-mono">{{ diff.a?.definition }}</span>
                        →
                        <span class="break-all text-green-600 font-mono">{{ diff.b?.definition }}</span>
                      </div>
                    </template>
                  </div>
                </section>
              </div>
            </n-collapse-item>
          </n-collapse>
        </template>
      </div>
    </div>
  </c-card>
</template>
