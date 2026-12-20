import { removeE2eAccounts } from './support';

export default async function globalTeardown(): Promise<void> {
  await removeE2eAccounts();
}
