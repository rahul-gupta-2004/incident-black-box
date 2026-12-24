require('dotenv').config();
const { createApp } = require('./src/app');
const { createStore } = require('./src/store');

async function main() {
  const store = await createStore();
  const app = createApp(store);
  const port = Number(process.env.PORT) || 5000;
  app.listen(port, () => {
    console.log(`Incident Black Box API listening on http://localhost:${port}`);
    console.log(`Store mode: ${store.mode}`);
  });
}

main().catch((err) => {
  console.error('Failed to start server', err);
  process.exit(1);
});
