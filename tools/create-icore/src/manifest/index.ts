import type { Manifest, Unit } from './types.js';

const EMPTY: Unit = { libDirs: [], deps: {}, tsPaths: {} };

/** Server deps of the GraphQL surface; versions equal the root package.json (drift guard). */
const GRAPHQL_SERVER: Unit = {
  libDirs: [],
  deps: {
    '@apollo/server': '^5.5.2',
    '@as-integrations/express5': '^1.1.2',
    '@nestjs/apollo': '^14.2.2',
    '@nestjs/graphql': '^14.2.2',
    graphql: '^16.15.0',
  },
  tsPaths: {},
};

export const MANIFEST = {
  auth: {
    supabase: {
      libDirs: ['libs/auth-strategies/supabase'],
      deps: { '@supabase/supabase-js': '^2.106.2' },
      tsPaths: { '@icore/auth-supabase': ['libs/auth-strategies/supabase/src/index.ts'] },
      nestModule: {
        importFrom: '@icore/auth-supabase',
        symbol: 'SupabaseAuthModule',
        into: 'auth',
      },
      appTests: [
        'apps/microservices/auth/src/app/__tests__/auth.controller.supabase.integration.unit.test.ts',
        'apps/microservices/auth/src/app/__tests__/auth.controller.signup-confirmation.unit.test.ts',
        'apps/microservices/auth/src/app/__tests__/auth.controller.password-reset.unit.test.ts',
      ],
    },
    firebase: {
      libDirs: ['libs/auth-strategies/firebase'],
      deps: {},
      tsPaths: { '@icore/auth-firebase': ['libs/auth-strategies/firebase/src/index.ts'] },
      nestModule: {
        importFrom: '@icore/auth-firebase',
        symbol: 'FirebaseAuthModule',
        into: 'auth',
      },
      appTests: [
        'apps/microservices/auth/src/app/__tests__/auth.controller.firebase.integration.unit.test.ts',
      ],
    },
    mongodb: {
      libDirs: ['libs/auth-strategies/mongodb'],
      deps: { mongoose: '^9.6.3' },
      tsPaths: { '@icore/auth-mongodb': ['libs/auth-strategies/mongodb/src/index.ts'] },
      nestModule: { importFrom: '@icore/auth-mongodb', symbol: 'MongoDbAuthModule', into: 'auth' },
    },
    postgres: {
      libDirs: ['libs/auth-strategies/postgres'],
      deps: { postgres: '^3', bcrypt: '^6', jsonwebtoken: '^9' },
      tsPaths: { '@icore/auth-postgres': ['libs/auth-strategies/postgres/src/index.ts'] },
      nestModule: {
        importFrom: '@icore/auth-postgres',
        symbol: 'PostgresAuthModule',
        into: 'auth',
      },
      appTests: [
        'apps/microservices/auth/src/app/__tests__/auth.controller.postgres.integration.unit.test.ts',
      ],
    },
  },
  storage: {
    supabase: {
      libDirs: ['libs/storage-strategies/supabase'],
      deps: { '@supabase/supabase-js': '^2.106.2' },
      tsPaths: { '@icore/storage-supabase': ['libs/storage-strategies/supabase/src/index.ts'] },
      nestModule: {
        importFrom: '@icore/storage-supabase',
        symbol: 'SupabaseStorageModule',
        into: 'upload',
      },
    },
    firebase: {
      libDirs: ['libs/storage-strategies/firebase'],
      deps: {},
      tsPaths: { '@icore/storage-firebase': ['libs/storage-strategies/firebase/src/index.ts'] },
      nestModule: {
        importFrom: '@icore/storage-firebase',
        symbol: 'FirebaseStorageModule',
        into: 'upload',
      },
    },
    cloudinary: {
      libDirs: ['libs/storage-strategies/cloudinary'],
      deps: { cloudinary: '^2.10.0' },
      tsPaths: { '@icore/storage-cloudinary': ['libs/storage-strategies/cloudinary/src/index.ts'] },
      nestModule: {
        importFrom: '@icore/storage-cloudinary',
        symbol: 'CloudinaryStorageModule',
        into: 'upload',
      },
    },
    minio: {
      libDirs: ['libs/storage-strategies/minio'],
      deps: { minio: '^8.0.6' },
      tsPaths: { '@icore/storage-minio': ['libs/storage-strategies/minio/src/index.ts'] },
      nestModule: {
        importFrom: '@icore/storage-minio',
        symbol: 'MinioStorageModule',
        into: 'upload',
      },
    },
    r2: {
      libDirs: ['libs/storage-strategies/r2'],
      deps: {
        '@aws-sdk/client-s3': '^3.1153.0',
        '@aws-sdk/s3-request-presigner': '^3.1153.0',
      },
      tsPaths: { '@icore/storage-r2': ['libs/storage-strategies/r2/src/index.ts'] },
      nestModule: {
        importFrom: '@icore/storage-r2',
        symbol: 'R2StorageModule',
        into: 'upload',
      },
    },
    mongodb: {
      libDirs: ['libs/storage-strategies/mongodb'],
      deps: { mongoose: '^9.6.3' },
      tsPaths: { '@icore/storage-mongodb': ['libs/storage-strategies/mongodb/src/index.ts'] },
      nestModule: {
        importFrom: '@icore/storage-mongodb',
        symbol: 'MongoDbStorageModule',
        into: 'upload',
      },
    },
  },
  db: {
    supabase: {
      libDirs: ['libs/db-strategies/supabase'],
      deps: { '@supabase/supabase-js': '^2.106.2' },
      tsPaths: { '@icore/db-supabase': ['libs/db-strategies/supabase/src/index.ts'] },
      nestModule: { importFrom: '@icore/db-supabase', symbol: 'SupabaseDbModule', into: 'notes' },
    },
    firebase: {
      libDirs: ['libs/db-strategies/firestore'],
      deps: {},
      tsPaths: { '@icore/db-firestore': ['libs/db-strategies/firestore/src/index.ts'] },
      nestModule: { importFrom: '@icore/db-firestore', symbol: 'FirestoreDbModule', into: 'notes' },
    },
    mongodb: {
      libDirs: ['libs/db-strategies/mongodb'],
      deps: { mongoose: '^9.6.3' },
      tsPaths: { '@icore/db-mongodb': ['libs/db-strategies/mongodb/src/index.ts'] },
      nestModule: { importFrom: '@icore/db-mongodb', symbol: 'MongoDbDbModule', into: 'notes' },
    },
    postgres: {
      libDirs: ['libs/db-strategies/postgres'],
      deps: { postgres: '^3' },
      tsPaths: { '@icore/db-postgres': ['libs/db-strategies/postgres/src/index.ts'] },
      nestModule: {
        importFrom: '@icore/db-postgres',
        symbol: 'PostgresDbModule',
        into: 'notes',
      },
    },
    sqlite: {
      libDirs: ['libs/db-strategies/sqlite'],
      deps: { 'better-sqlite3': '^13.0.3', '@types/better-sqlite3': '^9.6.0' },
      tsPaths: { '@icore/db-sqlite': ['libs/db-strategies/sqlite/src/index.ts'] },
      nestModule: {
        importFrom: '@icore/db-sqlite',
        symbol: 'SqliteDbModule',
        into: 'notes',
      },
    },
    d1: {
      libDirs: ['libs/db-strategies/d1'],
      deps: {},
      tsPaths: { '@icore/db-d1': ['libs/db-strategies/d1/src/index.ts'] },
      nestModule: { importFrom: '@icore/db-d1', symbol: 'D1DbModule', into: 'notes' },
    },
  },
  feature: {
    notes: {
      libDirs: [
        'apps/microservices/notes',
        'apps/microservices/notes-e2e',
        'libs/notes-client',
        'libs/db-strategies',
        'apps/api/src/app/notes',
        'apps/client/src/components/notes',
        'apps/client/src/routes/_dashboard/notes.tsx',
        'apps/client/src/queries/notes.ts',
        'Dockerfile.ms-notes',
      ],
      deps: { '@icore/notes-client': '*', '@casl/ability': '^7.0.0' },
      tsPaths: { '@icore/notes-client': ['libs/notes-client/src/index.ts'] },
      gatewayModule: { importFrom: './notes/notes.module', symbol: 'NotesModule' },
      gatewayService: { name: 'notes', prefix: 'NOTES' },
      clientNav: { route: '/notes', labelKey: 'nav.notes', iconName: 'notes' },
      toolFiles: ['tools/remove-notes.mjs'],
      dockerService: 'notes',
    },
    payment: {
      libDirs: [
        'apps/microservices/payment',
        'apps/microservices/payment-e2e',
        'libs/payment-client',
        'apps/api/src/app/payment',
        'Dockerfile.ms-payment',
      ],
      deps: { '@icore/payment-client': '*', '@idevconn/payment': '^1.2.0' },
      tsPaths: { '@icore/payment-client': ['libs/payment-client/src/index.ts'] },
      gatewayModule: { importFrom: './payment/payment.module', symbol: 'PaymentModule' },
      gatewayService: { name: 'payment', prefix: 'PAYMENT' },
      dockerService: 'payment',
    },
    jobs: {
      libDirs: [
        'apps/microservices/jobs',
        'libs/jobs-client',
        'apps/api/src/app/admin',
        'Dockerfile.ms-jobs',
      ],
      deps: {
        '@icore/jobs-client': '*',
        // Exact, identical versions: @bull-board/express pins @bull-board/api
        // exactly, so a range lets the package manager nest a second copy and
        // ExpressAdapter stops matching IServerAdapter (TS2322).
        '@bull-board/api': '9.11.0',
        '@bull-board/express': '9.11.0',
        '@bull-board/ui': '9.11.0',
      },
      tsPaths: { '@icore/jobs-client': ['libs/jobs-client/src/index.ts'] },
      gatewayModule: { importFrom: './admin/admin.module', symbol: 'AdminModule' },
      dockerService: 'jobs',
    },
    ai: {
      libDirs: [
        'apps/microservices/ai-orchestrator',
        'apps/microservices/ai-orchestrator-e2e',
        'libs/ai-client',
        'apps/api/src/app/ai',
        'Dockerfile.ms-ai',
      ],
      deps: { '@icore/ai-client': '*', '@idevconn/llm-router': '^0.12.1' },
      tsPaths: { '@icore/ai-client': ['libs/ai-client/src/index.ts'] },
      gatewayModule: { importFrom: './ai/ai.module', symbol: 'AiModule' },
      gatewayService: { name: 'ai', prefix: 'AI' },
      dockerService: 'ai',
    },
  },
  ui: { shadcn: EMPTY, antd: EMPTY, mui: EMPTY, none: EMPTY },
  api: { rest: EMPTY, graphql: GRAPHQL_SERVER, both: GRAPHQL_SERVER },
  apiClient: {
    libDirs: [],
    deps: {
      '@graphql-codegen/cli': '^8.0.0',
      '@graphql-codegen/typescript-operations': '^7.0.3',
      '@graphql-typed-document-node/core': '^3.2.0',
      graphql: '^16.15.0',
      'vite-plugin-graphql-loader': '^6.0.0',
    },
    tsPaths: {},
  },
  transport: {
    tcp: EMPTY,
    redis: EMPTY,
    nats: EMPTY,
    mqtt: EMPTY,
    rmq: EMPTY,
    kafka: EMPTY,
    local: EMPTY,
  },
  host: {
    cloudflare: {
      // The Worker app and nothing else: the Durable Object stores, the `local` transport and the
      // D1 binding all live in libs that other units already ship.
      libDirs: ['apps/worker'],
      deps: {},
      tsPaths: {},
    },
  },
  architecture: {
    monolith: {
      // The Node host that runs the gateway and the microservices in one process; only
      // `--architecture=monolith` ships it (and its image). Everything it imports is shipped by
      // other units.
      libDirs: ['apps/monolith', 'Dockerfile.monolith'],
      deps: {},
      tsPaths: {},
    },
  },
  shared: {
    firebaseAdmin: {
      libDirs: ['libs/firebase-admin'],
      deps: { 'firebase-admin': '^13.10.0' },
      tsPaths: { '@icore/firebase-admin': ['libs/firebase-admin/src/index.ts'] },
    },
  },
} satisfies Manifest;
