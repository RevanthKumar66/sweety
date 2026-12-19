import { loadRootEnvFile } from '../config/env.js';
import { seedDevelopmentDatabase } from '../seed/demo.js';

loadRootEnvFile();

seedDevelopmentDatabase()
  .then((result) => {
    console.info(
      `Demo seed complete for ${result.email}. createdUser=${result.createdUser} insertedReadings=${result.insertedReadings}`,
    );
  })
  .catch((error: unknown) => {
    const message = error instanceof Error ? error.message : 'Demo seed failed.';
    console.error(message);
    process.exit(1);
  });
