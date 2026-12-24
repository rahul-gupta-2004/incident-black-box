const express = require('express');
const cors = require('cors');
const { createApiRouter } = require('./routes/api');

function createApp(store) {
  const app = express();
  app.use(cors());
  app.use(express.json());
  app.use('/api', createApiRouter(store));
  app.use((req, res) => res.status(404).json({ error: 'Route not found' }));
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    console.error(err);
    res.status(500).json({ error: 'Something went wrong on the server' });
  });
  return app;
}

module.exports = { createApp };
