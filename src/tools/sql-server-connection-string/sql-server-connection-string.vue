<script setup lang="ts">
import type { EntraAuthMethod, SqlAuthMode, SqlConnectionOptions } from './sql-server-connection-string.service';
import { buildConnectionString, parseConnectionString, validateConnectionOptions } from './sql-server-connection-string.service';
import { useCopy } from '@/composable/copy';

const authMode = ref<SqlAuthMode>('windows');
const dataSource = ref('localhost');
const initialCatalog = ref('');
const userId = ref('');
const password = ref('');
const entraAuthMethod = ref<EntraAuthMethod>('Active Directory Default');
const encrypt = ref<'Optional' | 'Mandatory' | 'Strict'>('Mandatory');
const trustServerCertificate = ref(false);
const hostNameInCertificate = ref('');
const applicationName = ref('');
const applicationIntent = ref<'ReadWrite' | 'ReadOnly'>('ReadWrite');
const multiSubnetFailover = ref(false);
const connectTimeout = ref(15);
const commandTimeout = ref(30);
const pooling = ref(true);
const minPoolSize = ref(0);
const maxPoolSize = ref(100);
const multipleActiveResultSets = ref(false);
const packetSize = ref(8000);
const connectRetryCount = ref(1);
const connectRetryInterval = ref(10);

const options = computed<SqlConnectionOptions>(() => ({
  dataSource: dataSource.value,
  initialCatalog: initialCatalog.value,
  authMode: authMode.value,
  entraAuthMethod: entraAuthMethod.value,
  userId: userId.value,
  password: password.value,
  encrypt: encrypt.value,
  trustServerCertificate: trustServerCertificate.value,
  hostNameInCertificate: hostNameInCertificate.value,
  applicationName: applicationName.value,
  applicationIntent: applicationIntent.value,
  multiSubnetFailover: multiSubnetFailover.value,
  connectTimeout: connectTimeout.value,
  commandTimeout: commandTimeout.value,
  pooling: pooling.value,
  minPoolSize: minPoolSize.value,
  maxPoolSize: maxPoolSize.value,
  multipleActiveResultSets: multipleActiveResultSets.value,
  packetSize: packetSize.value,
  connectRetryCount: connectRetryCount.value,
  connectRetryInterval: connectRetryInterval.value,
}));

const connectionString = computed(() => buildConnectionString(options.value));
const builderWarnings = computed(() => validateConnectionOptions(options.value));
const { copy } = useCopy({ source: connectionString, text: 'Connection string copied to the clipboard' });

const decodeInput = ref('');
const parsed = computed(() => parseConnectionString(decodeInput.value));
const parsedAuthLabel = computed(() => {
  if (!parsed.value.authMode) {
    return '';
  }

  if (parsed.value.authenticationMethod) {
    return parsed.value.authenticationMethod;
  }

  return parsed.value.authMode === 'windows' ? 'Windows (Integrated Security)' : 'SQL login (User ID / Password)';
});

const authModeOptions: { label: string; value: SqlAuthMode }[] = [
  { label: 'Windows', value: 'windows' },
  { label: 'SQL login', value: 'sql' },
  { label: 'Entra ID', value: 'entra' },
];
const entraAuthMethods: EntraAuthMethod[] = [
  'Active Directory Default',
  'Active Directory Managed Identity',
  'Active Directory Interactive',
  'Active Directory Service Principal',
  'Active Directory Integrated',
  'Active Directory Workload Identity',
  'Active Directory Device Code Flow',
];
const encryptOptions = ['Optional', 'Mandatory', 'Strict'];
const applicationIntentOptions: { label: string; value: 'ReadWrite' | 'ReadOnly' }[] = [
  { label: 'ReadWrite', value: 'ReadWrite' },
  { label: 'ReadOnly', value: 'ReadOnly' },
];

const showUserId = computed(() => authMode.value === 'entra' && ['Active Directory Service Principal', 'Active Directory Managed Identity'].includes(entraAuthMethod.value));
const showPassword = computed(() => authMode.value === 'entra' && entraAuthMethod.value === 'Active Directory Service Principal');
</script>

<template>
  <c-card title="Build a connection string">
    <div flex flex-col gap-4>
      <c-input-text
        v-model:value="dataSource"
        label="Server / Data Source"
        placeholder="localhost,1433 or (localdb)\MSSQLLocalDB"
        raw-text
        test-id="data-source"
      />
      <c-input-text
        v-model:value="initialCatalog"
        label="Database / Initial Catalog"
        placeholder="MyDatabase"
        raw-text
        test-id="initial-catalog"
      />

      <c-buttons-select
        v-model:value="authMode"
        label="Authentication"
        :options="authModeOptions"
      />

      <template v-if="authMode === 'windows'">
        <div text-sm op-70>
          Uses the Windows identity of the process (Integrated Security=True). On a server this is the app pool or service account, not the user browsing the website.
        </div>
      </template>

      <template v-else-if="authMode === 'sql'">
        <div text-sm op-70>
          SQL login created on the server. Mixed mode authentication must be enabled on SQL Server.
        </div>
        <c-input-text v-model:value="userId" label="User ID" placeholder="sa" test-id="user-id" />
        <c-input-text v-model:value="password" label="Password" type="password" test-id="password" />
      </template>

      <template v-else>
        <c-select
          v-model:value="entraAuthMethod"
          label="Entra ID method"
          :options="entraAuthMethods"
        />
        <c-input-text
          v-if="showUserId"
          v-model:value="userId"
          :label="entraAuthMethod === 'Active Directory Managed Identity' ? 'User ID (client ID, optional)' : 'User ID (client ID)'"
          test-id="user-id"
        />
        <c-input-text
          v-if="showPassword"
          v-model:value="password"
          label="Client secret"
          type="password"
          test-id="password"
        />
      </template>

      <div grid grid-cols-2 gap-4>
        <c-select v-model:value="encrypt" label="Encrypt" :options="encryptOptions" />
        <n-form-item label="Trust server certificate" label-placement="left" :show-feedback="false">
          <n-switch v-model:value="trustServerCertificate" :disabled="encrypt === 'Strict'" />
        </n-form-item>
      </div>

      <c-input-text
        v-if="!trustServerCertificate"
        v-model:value="hostNameInCertificate"
        label="Host Name In Certificate (optional)"
        placeholder="sql.example.com"
        raw-text
      />

      <c-collapse title="Advanced options">
        <div flex flex-col gap-4>
          <c-input-text v-model:value="applicationName" label="Application Name" placeholder="MyApp" />

          <div grid grid-cols-2 gap-4>
            <n-form-item label="Connect timeout (s)" :show-feedback="false">
              <n-input-number v-model:value="connectTimeout" :min="0" w-full />
            </n-form-item>
            <n-form-item label="Command timeout (s)" :show-feedback="false">
              <n-input-number v-model:value="commandTimeout" :min="0" w-full />
            </n-form-item>
            <n-form-item label="Application Intent" :show-feedback="false">
              <c-select v-model:value="applicationIntent" :options="applicationIntentOptions" />
            </n-form-item>
            <n-form-item label="Packet size" :show-feedback="false">
              <n-input-number v-model:value="packetSize" :min="512" :max="32768" w-full />
            </n-form-item>
            <n-form-item label="Connect retry count" :show-feedback="false">
              <n-input-number v-model:value="connectRetryCount" :min="0" :max="255" w-full />
            </n-form-item>
            <n-form-item label="Connect retry interval (s)" :show-feedback="false">
              <n-input-number v-model:value="connectRetryInterval" :min="1" :max="60" w-full />
            </n-form-item>
          </div>

          <n-form-item label="Multi Subnet Failover" label-placement="left" :show-feedback="false">
            <n-switch v-model:value="multiSubnetFailover" />
          </n-form-item>
          <n-form-item label="Multiple Active Result Sets (MARS)" label-placement="left" :show-feedback="false">
            <n-switch v-model:value="multipleActiveResultSets" />
          </n-form-item>
          <n-form-item label="Pooling" label-placement="left" :show-feedback="false">
            <n-switch v-model:value="pooling" />
          </n-form-item>

          <div v-if="pooling" grid grid-cols-2 gap-4>
            <n-form-item label="Min pool size" :show-feedback="false">
              <n-input-number v-model:value="minPoolSize" :min="0" w-full />
            </n-form-item>
            <n-form-item label="Max pool size" :show-feedback="false">
              <n-input-number v-model:value="maxPoolSize" :min="1" w-full />
            </n-form-item>
          </div>
        </div>
      </c-collapse>

      <div>
        <c-input-text
          label="Connection string"
          :value="connectionString"

          rows="4"
          readonly multiline monospace
          test-id="connection-string"
        />
        <div mt-3 flex justify-center>
          <c-button @click="copy()">
            Copy connection string
          </c-button>
        </div>
      </div>

      <n-alert
        v-for="(warning, index) in builderWarnings"
        :key="index"
        :type="warning.type === 'error' ? 'error' : 'warning'"
      >
        {{ warning.message }}
      </n-alert>
    </div>
  </c-card>

  <c-card title="Decode a connection string">
    <div flex flex-col gap-4>
      <c-input-text
        v-model:value="decodeInput"
        multiline
        rows="4"
        placeholder="Server=localhost;Database=MyDb;Integrated Security=True;Encrypt=Mandatory"
        monospace
        raw-text
        test-id="decode-input"
      />

      <template v-if="parsed.entries.length">
        <div class="border border-gray-300 rounded dark:border-gray-600">
          <div
            v-for="(entry, index) in parsed.entries"
            :key="entry.key"
            class="flex gap-3 px-3 py-2 text-sm"
            :class="{ 'border-t border-gray-300 dark:border-gray-600': index > 0 }"
          >
            <div class="w-1/3 shrink-0 font-medium">
              {{ entry.key }}
            </div>
            <div class="break-all font-mono">
              {{ entry.value }}
            </div>
          </div>
        </div>

        <div v-if="parsed.authMode" text-sm>
          Detected authentication: <b>{{ parsedAuthLabel }}</b>
        </div>

        <n-alert
          v-for="(warning, index) in parsed.warnings"
          :key="index"
          :type="warning.type === 'error' ? 'error' : 'warning'"
        >
          {{ warning.message }}
        </n-alert>
      </template>

      <div v-else-if="decodeInput.trim()" op-70>
        No key=value pair found.
      </div>
    </div>
  </c-card>
</template>
