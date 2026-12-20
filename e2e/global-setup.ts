import { removeE2eAccounts } from './support';

export default async function globalSetup(): Promise<void> {
  await removeE2eAccounts();
}
