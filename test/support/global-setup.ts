import { execSync } from 'node:child_process';

export default function globalSetup() {
  execSync('yarn -s prisma migrate deploy', {
    env: {
      ...process.env,
      DATABASE_URL:
        'postgresql://shopeelytics:shopeelytics@localhost:5435/shopeelytics_test',
    },
    stdio: 'pipe',
  });
}
