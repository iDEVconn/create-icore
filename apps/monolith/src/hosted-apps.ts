// The monolith hosts these microservices' own modules in the gateway's process. This is the ONLY
// file that imports a microservice's source; `create-icore` rewrites it for a project with fewer
// features. `start.ts` reads the list and never names a service itself.
import type { Type } from '@nestjs/common';
import { AppModule as AuthMsModule } from '../../microservices/auth/src/app/app.module';
import { AppModule as UploadMsModule } from '../../microservices/upload/src/app/app.module';
import { AppModule as NotesMsModule } from '../../microservices/notes/src/app/app.module';

/** The microservices started next to the gateway; `<PREFIX>_TRANSPORT=local` wires each to it. */
export const MICROSERVICES: { prefix: string; module: Type<unknown> }[] = [
  { prefix: 'AUTH', module: AuthMsModule },
  { prefix: 'UPLOAD', module: UploadMsModule },
  { prefix: 'NOTES', module: NotesMsModule },
];
