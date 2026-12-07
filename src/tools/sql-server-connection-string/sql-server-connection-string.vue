<script setup lang="ts">
import type { EncryptOption, EntraAuthMethod, SqlAuthMode } from './sql-server-connection-string.service';
import { parseConnectionString, setConnectionStringValue } from './sql-server-connection-string.service';
import { useCopy } from '@/composable/copy';

const { t } = useI18n();

const connectionString = ref('Data Source=localhost;Integrated Security=True;Encrypt=Mandatory');
const parsed = computed(() => parseConnectionString(connectionString.value));

function getValue(key: string): string | undefined {
  return parsed.value.entries.find(entry => entry.key === key)?.value;
}

function setValue(key: string, value: string | undefined) {
  connectionString.value = setConnectionStringValue(connectionString.value, key, value);
}

function getBoolean(key: string): boolean {
  return ['true', 'yes'].includes((getValue(key) ?? '').toLowerCase());
}

function setBoolean(key: string, value: boolean) {
  setValue(key, value ? 'True' : undefined);
}

function getNumber(key: string, defaultValue: number): number {
  const raw = getValue(key);
  const value = Number(raw);

  return raw === undefined || Number.isNaN(value) ? defaultValue : value;
}

function setNumber(key: string, value: number | null, defaultValue: number) {
  setValue(key, value === null || value === defaultValue ? undefined : String(value));
}

function normalizeEncrypt(value: string | undefined): EncryptOption {
  switch ((value ?? '').toLowerCase()) {
    case 'false':
    case 'no':
    case 'optional':
      return 'Optional';
    case 'strict':
      return 'Strict';
    default:
      return 'Mandatory';
  }
}

const entraAuthMethods: EntraAuthMethod[] = [
  'Active Directory Default',
  'Active Directory Managed Identity',
  'Active Directory Interactive',
  'Active Directory Service Principal',
  'Active Directory Integrated',
  'Active Directory Workload Identity',
  'Active Directory Device Code Flow',
];

const dataSource = computed({
  get: () => getValue('Data Source') ?? '',
  set: value => setValue('Data Source', value),
});

const initialCatalog = computed({
  get: () => getValue('Initial Catalog') ?? '',
  set: value => setValue('Initial Catalog', value),
});

const userId = computed({
  get: () => getValue('User ID') ?? '',
  set: value => setValue('User ID', value),
});

const password = computed({
  get: () => getValue('Password') ?? '',
  set: value => setValue('Password', value),
});

const entraAuthMethod = computed<EntraAuthMethod>({
  get: () => {
    const value = getValue('Authentication');
    return (entraAuthMethods.includes(value as EntraAuthMethod) ? value : 'Active Directory Default') as EntraAuthMethod;
  },
  set: (method) => {
    let value = setConnectionStringValue(connectionString.value, 'Authentication', method);

    if (method !== 'Active Directory Service Principal') {
      value = setConnectionStringValue(value, 'Password', undefined);
    }

    if (!['Active Directory Service Principal', 'Active Directory Managed Identity'].includes(method)) {
      value = setConnectionStringValue(value, 'User ID', undefined);
    }

    connectionString.value = value;
  },
});

const authMode = computed<SqlAuthMode | undefined>({
  get: () => parsed.value.authMode,
  set: (mode) => {
    if (!mode) {
      return;
    }

    let value = connectionString.value;
    for (const key of ['Authentication', 'Integrated Security', 'User ID', 'Password']) {
      value = setConnectionStringValue(value, key, undefined);
    }

    if (mode === 'windows') {
      value = setConnectionStringValue(value, 'Integrated Security', 'True');
    }
    else if (mode === 'sql') {
      value = setConnectionStringValue(value, 'Authentication', 'Sql Password');
    }
    else {
      value = setConnectionStringValue(value, 'Authentication', entraAuthMethod.value);
    }

    connectionString.value = value;
  },
});

const encrypt = computed<EncryptOption>({
  get: () => normalizeEncrypt(getValue('Encrypt')),
  set: value => setValue('Encrypt', value),
});

const trustServerCertificate = computed({
  get: () => getBoolean('Trust Server Certificate'),
  set: value => setBoolean('Trust Server Certificate', value),
});

const hostNameInCertificate = computed({
  get: () => getValue('Host Name In Certificate') ?? '',
  set: value => setValue('Host Name In Certificate', value),
});

const applicationName = computed({
  get: () => getValue('Application Name') ?? '',
  set: value => setValue('Application Name', value),
});

const applicationIntent = computed<'ReadWrite' | 'ReadOnly'>({
  get: () => (getValue('Application Intent')?.toLowerCase() === 'readonly' ? 'ReadOnly' : 'ReadWrite'),
  set: value => setValue('Application Intent', value === 'ReadWrite' ? undefined : value),
});

const multiSubnetFailover = computed({
  get: () => getBoolean('Multi Subnet Failover'),
  set: value => setBoolean('Multi Subnet Failover', value),
});

const connectTimeout = computed<number | null>({
  get: () => getNumber('Connect Timeout', 15),
  set: (value: number | null) => setNumber('Connect Timeout', value, 15),
});

const commandTimeout = computed<number | null>({
  get: () => getNumber('Command Timeout', 30),
  set: (value: number | null) => setNumber('Command Timeout', value, 30),
});

const pooling = computed({
  get: () => (getValue('Pooling') === undefined ? true : getBoolean('Pooling')),
  set: value => setValue('Pooling', value ? undefined : 'False'),
});

const minPoolSize = computed<number | null>({
  get: () => getNumber('Min Pool Size', 0),
  set: (value: number | null) => setNumber('Min Pool Size', value, 0),
});

const maxPoolSize = computed<number | null>({
  get: () => getNumber('Max Pool Size', 100),
  set: (value: number | null) => setNumber('Max Pool Size', value, 100),
});

const multipleActiveResultSets = computed({
  get: () => getBoolean('Multiple Active Result Sets'),
  set: value => setBoolean('Multiple Active Result Sets', value),
});

const packetSize = computed<number | null>({
  get: () => getNumber('Packet Size', 8000),
  set: (value: number | null) => setNumber('Packet Size', value, 8000),
});

const connectRetryCount = computed<number | null>({
  get: () => getNumber('Connect Retry Count', 1),
  set: (value: number | null) => setNumber('Connect Retry Count', value, 1),
});

const connectRetryInterval = computed<number | null>({
  get: () => getNumber('Connect Retry Interval', 10),
  set: (value: number | null) => setNumber('Connect Retry Interval', value, 10),
});

const showUserId = computed(() => authMode.value === 'entra' && ['Active Directory Service Principal', 'Active Directory Managed Identity'].includes(entraAuthMethod.value));
const showPassword = computed(() => authMode.value === 'entra' && entraAuthMethod.value === 'Active Directory Service Principal');

const authModeOptions = computed<{ label: string; value: SqlAuthMode }[]>(() => [
  { label: t('tools.sql-server-connection-string.authWindows'), value: 'windows' },
  { label: t('tools.sql-server-connection-string.authSql'), value: 'sql' },
  { label: t('tools.sql-server-connection-string.authEntra'), value: 'entra' },
]);
const encryptOptions = ['Optional', 'Mandatory', 'Strict'];
const applicationIntentOptions: { label: string; value: 'ReadWrite' | 'ReadOnly' }[] = [
  { label: 'ReadWrite', value: 'ReadWrite' },
  { label: 'ReadOnly', value: 'ReadOnly' },
];

const { copy } = useCopy({ source: connectionString, text: t('tools.sql-server-connection-string.copied') });
</script>

<template>
  <c-card :title="t('tools.sql-server-connection-string.connectionString')">
    <div flex flex-col gap-5>
      <div>
        <c-input-text
          v-model:value="connectionString"

          rows="4"

          raw-text multiline monospace
          test-id="connection-string"
        />
        <div mt-3 flex justify-center>
          <c-button @click="copy()">
            {{ t('tools.sql-server-connection-string.copy') }}
          </c-button>
        </div>
      </div>

      <div>
        <c-buttons-select
          v-model:value="authMode"
          :label="t('tools.sql-server-connection-string.authentication')"
          :options="authModeOptions"
        />
        <div class="mt-2 text-xs op-60">
          <template v-if="authMode === 'windows'">
            {{ t('tools.sql-server-connection-string.windowsHint') }}
          </template>
          <template v-else-if="authMode === 'sql'">
            {{ t('tools.sql-server-connection-string.sqlHint') }}
          </template>
          <template v-else-if="authMode === 'entra'">
            {{ t('tools.sql-server-connection-string.entraHint') }}
          </template>
        </div>
      </div>

      <div>
        <c-input-text
          v-model:value="dataSource"
          :label="t('tools.sql-server-connection-string.server')"
          placeholder="localhost,1433"
          raw-text
          test-id="data-source"
        />
        <div class="mt-1 text-xs op-60">
          {{ t('tools.sql-server-connection-string.serverHint') }}
        </div>
      </div>

      <div>
        <c-input-text
          v-model:value="initialCatalog"
          :label="t('tools.sql-server-connection-string.database')"
          placeholder="MyDatabase"
          raw-text
          test-id="initial-catalog"
        />
        <div class="mt-1 text-xs op-60">
          {{ t('tools.sql-server-connection-string.databaseHint') }}
        </div>
      </div>

      <template v-if="authMode === 'sql'">
        <div>
          <c-input-text
            v-model:value="userId"
            :label="t('tools.sql-server-connection-string.userId')"
            placeholder="sa"
            test-id="user-id"
          />
          <div class="mt-1 text-xs op-60">
            {{ t('tools.sql-server-connection-string.userIdHint') }}
          </div>
        </div>
        <div>
          <c-input-text
            v-model:value="password"
            :label="t('tools.sql-server-connection-string.password')"
            type="password"
            test-id="password"
          />
          <div class="mt-1 text-xs op-60">
            {{ t('tools.sql-server-connection-string.passwordHint') }}
          </div>
        </div>
      </template>

      <template v-else-if="authMode === 'entra'">
        <div>
          <c-select
            v-model:value="entraAuthMethod"
            :label="t('tools.sql-server-connection-string.entraMethod')"
            :options="entraAuthMethods"
          />
          <div class="mt-1 text-xs op-60">
            {{ t('tools.sql-server-connection-string.entraMethodHint') }}
          </div>
        </div>
        <div v-if="showUserId">
          <c-input-text
            v-model:value="userId"
            :label="entraAuthMethod === 'Active Directory Managed Identity' ? t('tools.sql-server-connection-string.clientIdOptional') : t('tools.sql-server-connection-string.clientId')"
            test-id="user-id"
          />
          <div class="mt-1 text-xs op-60">
            {{ t('tools.sql-server-connection-string.clientIdHint') }}
          </div>
        </div>
        <div v-if="showPassword">
          <c-input-text
            v-model:value="password"
            :label="t('tools.sql-server-connection-string.clientSecret')"
            type="password"
            test-id="password"
          />
          <div class="mt-1 text-xs op-60">
            {{ t('tools.sql-server-connection-string.clientSecretHint') }}
          </div>
        </div>
      </template>

      <div>
        <c-select
          v-model:value="encrypt"
          :label="t('tools.sql-server-connection-string.encrypt')"
          :options="encryptOptions"
        />
        <div class="mt-1 text-xs op-60">
          {{ t('tools.sql-server-connection-string.encryptHint') }}
        </div>
      </div>

      <div>
        <n-form-item
          :label="t('tools.sql-server-connection-string.trustServerCertificate')"
          label-placement="left"
          :show-feedback="false"
        >
          <n-switch v-model:value="trustServerCertificate" :disabled="encrypt === 'Strict'" />
        </n-form-item>
        <div class="text-xs op-60 -mt-2">
          {{ t('tools.sql-server-connection-string.trustServerCertificateHint') }}
        </div>
      </div>

      <div v-if="!trustServerCertificate">
        <c-input-text
          v-model:value="hostNameInCertificate"
          :label="t('tools.sql-server-connection-string.hostNameInCertificate')"
          placeholder="sql.example.com"
          raw-text
        />
        <div class="mt-1 text-xs op-60">
          {{ t('tools.sql-server-connection-string.hostNameInCertificateHint') }}
        </div>
      </div>

      <c-collapse :title="t('tools.sql-server-connection-string.advancedOptions')">
        <div flex flex-col gap-5>
          <div>
            <c-input-text
              v-model:value="applicationName"
              :label="t('tools.sql-server-connection-string.applicationName')"
              placeholder="MyApp"
            />
            <div class="mt-1 text-xs op-60">
              {{ t('tools.sql-server-connection-string.applicationNameHint') }}
            </div>
          </div>

          <div grid grid-cols-2 gap-4>
            <div>
              <n-form-item :label="t('tools.sql-server-connection-string.connectTimeout')" :show-feedback="false">
                <n-input-number v-model:value="connectTimeout" :min="0" w-full />
              </n-form-item>
              <div class="text-xs op-60 -mt-2">
                {{ t('tools.sql-server-connection-string.connectTimeoutHint') }}
              </div>
            </div>
            <div>
              <n-form-item :label="t('tools.sql-server-connection-string.commandTimeout')" :show-feedback="false">
                <n-input-number v-model:value="commandTimeout" :min="0" w-full />
              </n-form-item>
              <div class="text-xs op-60 -mt-2">
                {{ t('tools.sql-server-connection-string.commandTimeoutHint') }}
              </div>
            </div>
            <div>
              <n-form-item :label="t('tools.sql-server-connection-string.applicationIntent')" :show-feedback="false">
                <c-select v-model:value="applicationIntent" :options="applicationIntentOptions" />
              </n-form-item>
              <div class="text-xs op-60 -mt-2">
                {{ t('tools.sql-server-connection-string.applicationIntentHint') }}
              </div>
            </div>
            <div>
              <n-form-item :label="t('tools.sql-server-connection-string.packetSize')" :show-feedback="false">
                <n-input-number v-model:value="packetSize" :min="512" :max="32768" w-full />
              </n-form-item>
              <div class="text-xs op-60 -mt-2">
                {{ t('tools.sql-server-connection-string.packetSizeHint') }}
              </div>
            </div>
            <div>
              <n-form-item :label="t('tools.sql-server-connection-string.connectRetryCount')" :show-feedback="false">
                <n-input-number v-model:value="connectRetryCount" :min="0" :max="255" w-full />
              </n-form-item>
              <div class="text-xs op-60 -mt-2">
                {{ t('tools.sql-server-connection-string.connectRetryCountHint') }}
              </div>
            </div>
            <div>
              <n-form-item :label="t('tools.sql-server-connection-string.connectRetryInterval')" :show-feedback="false">
                <n-input-number v-model:value="connectRetryInterval" :min="1" :max="60" w-full />
              </n-form-item>
              <div class="text-xs op-60 -mt-2">
                {{ t('tools.sql-server-connection-string.connectRetryIntervalHint') }}
              </div>
            </div>
          </div>

          <div>
            <n-form-item
              :label="t('tools.sql-server-connection-string.multiSubnetFailover')"
              label-placement="left"
              :show-feedback="false"
            >
              <n-switch v-model:value="multiSubnetFailover" />
            </n-form-item>
            <div class="text-xs op-60 -mt-2">
              {{ t('tools.sql-server-connection-string.multiSubnetFailoverHint') }}
            </div>
          </div>

          <div>
            <n-form-item
              :label="t('tools.sql-server-connection-string.mars')"
              label-placement="left"
              :show-feedback="false"
            >
              <n-switch v-model:value="multipleActiveResultSets" />
            </n-form-item>
            <div class="text-xs op-60 -mt-2">
              {{ t('tools.sql-server-connection-string.marsHint') }}
            </div>
          </div>

          <div>
            <n-form-item
              :label="t('tools.sql-server-connection-string.pooling')"
              label-placement="left"
              :show-feedback="false"
            >
              <n-switch v-model:value="pooling" />
            </n-form-item>
            <div class="text-xs op-60 -mt-2">
              {{ t('tools.sql-server-connection-string.poolingHint') }}
            </div>
          </div>

          <div v-if="pooling" grid grid-cols-2 gap-4>
            <div>
              <n-form-item :label="t('tools.sql-server-connection-string.minPoolSize')" :show-feedback="false">
                <n-input-number v-model:value="minPoolSize" :min="0" w-full />
              </n-form-item>
              <div class="text-xs op-60 -mt-2">
                {{ t('tools.sql-server-connection-string.minPoolSizeHint') }}
              </div>
            </div>
            <div>
              <n-form-item :label="t('tools.sql-server-connection-string.maxPoolSize')" :show-feedback="false">
                <n-input-number v-model:value="maxPoolSize" :min="1" w-full />
              </n-form-item>
              <div class="text-xs op-60 -mt-2">
                {{ t('tools.sql-server-connection-string.maxPoolSizeHint') }}
              </div>
            </div>
          </div>
        </div>
      </c-collapse>

      <n-alert
        v-for="(warning, index) in parsed.warnings"
        :key="index"
        :type="warning.type === 'error' ? 'error' : 'warning'"
      >
        {{ warning.message }}
      </n-alert>
    </div>
  </c-card>
</template>
